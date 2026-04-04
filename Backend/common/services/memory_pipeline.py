import json
import logging
import re
import time
from typing import Dict, List, Any, Optional

from django.conf import settings
from django.db import transaction, connection
from django.utils import timezone

from openai import OpenAI
from asgiref.sync import sync_to_async

from EmotionFusion.services.text_emotion_service import analyze_text_emotion
from textProcessing.models import Message, Session, SessionSummary
from common.services.memory_store import get_memory_store

logger = logging.getLogger(__name__)


KEYWORDS = ["again", "always", "same", "every time"]


def transcribe_if_needed(content: str, input_type: str = "text") -> str:
    return content.strip() if content else ""


def detect_emotion(text: str) -> Dict[str, Any]:
    result = analyze_text_emotion(text)
    primary = result.get("emotion", "neutral")
    confidence = float(result.get("confidence", 0.0))
    return {
        "primary": primary,
        "scores": {primary: confidence},
    }


def save_message(
    session: Session,
    user_id: int,
    role: str,
    content: str,
    emotion: Optional[Dict[str, Any]] = None,
    rag_used: bool = False,
    input_type: str = "text",
    metadata: Optional[Dict[str, Any]] = None,
) -> Message:
    emotion_primary = None
    emotion_scores = None

    if role == "user" and emotion:
        emotion_primary = emotion.get("primary")
        emotion_scores = emotion.get("scores", {})

    return Message.objects.create(
        session=session,
        user_id=user_id,
        role=role,
        input_type=input_type,
        content=content,
        emotion_primary=emotion_primary,
        emotion_scores=emotion_scores,
        rag_used=rag_used,
        metadata=metadata or {},
    )


def _set_session_rag_summary_written(session_id: str, written: bool) -> None:
    """Persist RAG summary write status if the column exists on sessions table."""
    try:
        with connection.cursor() as cursor:
            columns = connection.introspection.get_table_description(cursor, "sessions")
            column_names = {col.name for col in columns}
            if "rag_summary_written" not in column_names:
                return

            cursor.execute(
                "UPDATE sessions SET rag_summary_written = %s WHERE id = %s",
                [bool(written), str(session_id)],
            )
    except Exception as error:
        logger.warning(
            "Unable to persist rag_summary_written for session %s: %s",
            session_id,
            error,
        )


def get_last_messages(session_id: str, limit: int = 10) -> List[Message]:
    recent = list(
        Message.objects.filter(session_id=session_id).order_by("-created_at", "-id")[
            :limit
        ]
    )
    recent.reverse()
    return recent


def _same_emotion_in_last_3(recent_messages: List[Message]) -> bool:
    user_messages = [
        item for item in recent_messages if item.role == "user" and item.emotion_primary
    ]
    last_three = user_messages[-3:]
    if len(last_three) < 3:
        return False
    first = last_three[0].emotion_primary
    return all(item.emotion_primary == first for item in last_three)


def should_trigger_rag(
    text: str, emotion: Dict[str, Any], recent_messages: List[Message]
) -> bool:
    max_score = max(emotion.get("scores", {}).values(), default=0.0)
    if max_score >= 0.6:
        print(f"💭 RAG checks passed! High emotional intensity ({max_score:.2f})")
        return True

    if _same_emotion_in_last_3(recent_messages):
        print("💭 RAG checks passed! Extended emotional state detected.")
        return True

    lowered = text.lower()
    for keyword in KEYWORDS:
        if keyword in lowered:
            print(f"💭 RAG checks passed! Trigger keyword detected: '{keyword}'")
            return True

    if len(recent_messages) >= 8:
        print("💭 RAG checks passed! Extended conversation detected (8+ messages).")
        return True

    return False


def retrieve_memories(
    user_id: int, text: str, emotion: Dict[str, Any], k: int = 3
) -> List[Dict[str, Any]]:
    print(f"🔍 Retrieving top {k} related memories from FAISS...")
    query = f"{text}\nPrimary emotion: {emotion.get('primary', 'neutral')}"
    memories = get_memory_store().search(query, user_id=user_id, k=k)
    if memories:
        print(f"✅ Found {len(memories)} relevant past memories in FAISS!")
    else:
        print("⚠️ No relevant memories found in FAISS.")
    return memories


def build_prompt(
    stm: List[Message], memories: List[Dict[str, Any]], user_input: str
) -> List[Dict[str, str]]:
    system_prompt = (
        "You are a mental health and psychology support assistant using therapy-informed communication. "
        "Answer the user's direct question first, then offer emotional support when relevant. "
        "Do not force a therapeutic frame for every message. "
        "Use plain, natural language, avoid canned empathy loops, and keep replies concise. "
        "When relevant past reflections are provided, use them as context and do not claim you have no memory. "
        "If no relevant past reflections are provided, be transparent that no prior context is available."
    )

    stm_lines = [f"{msg.role}: {msg.content}" for msg in stm]
    stm_block = "\n".join(stm_lines[-10:])

    memory_block = "\n".join([f"- {item['summary']}" for item in memories[:3]])

    if memory_block:
        context_block = (
            f"Conversation:\n{stm_block}\n\nRelevant past reflections:\n{memory_block}"
        )
    else:
        context_block = f"Conversation:\n{stm_block}"

    return [
        {"role": "system", "content": system_prompt},
        {"role": "system", "content": context_block},
        {"role": "user", "content": user_input},
    ]


def generate_response(
    prompt_messages: List[Dict[str, str]], emotion: Dict[str, Any]
) -> str:
    api_key = getattr(settings, "GROQ_API_KEY", "")
    model = "llama-3.3-70b-versatile"

    if not api_key:
        return "I want to help. Share a bit more detail and I will respond directly."

    try:
        client = OpenAI(base_url="https://api.groq.com/openai/v1", api_key=api_key)
        response = client.chat.completions.create(
            model=model,
            messages=prompt_messages,
            temperature=0.6,
            max_tokens=300,
        )
        message = response.choices[0].message.content or ""
        return message.strip() or "I'm here with you. Tell me more."
    except Exception as error:
        logger.warning("LLM response failed: %s", error)
        return "I hit a temporary issue. Try again in one sentence and I will give a direct answer."


def _serialize_summary(messages: List[Message]) -> str:
    return "\n".join([f"{msg.role}: {msg.content}" for msg in messages])


def summarize_session(messages: List[Message]) -> Dict[str, Any]:
    if not messages:
        return {
            "summary": "No conversation content was available for this session.",
            "dominant_emotion": "neutral",
            "emotion_summary": {"neutral": 1.0},
        }

    emotion_counts: Dict[str, float] = {}
    for message in messages:
        if message.role != "user":
            continue
        if message.emotion_scores:
            for key, value in message.emotion_scores.items():
                emotion_counts[key] = emotion_counts.get(key, 0.0) + float(value)
        elif message.emotion_primary:
            emotion_counts[message.emotion_primary] = (
                emotion_counts.get(message.emotion_primary, 0.0) + 1.0
            )

    if not emotion_counts:
        emotion_counts = {"neutral": 1.0}

    dominant = max(emotion_counts.items(), key=lambda item: item[1])[0]
    total = sum(emotion_counts.values()) or 1.0
    normalized = {
        key: round(value / total, 4)
        for key, value in sorted(
            emotion_counts.items(), key=lambda item: item[1], reverse=True
        )[:3]
    }

    transcript = _serialize_summary(messages)
    summary_prompt = [
        {
            "role": "system",
            "content": (
                "Summarize the user's emotional patterns from this session in 2-3 sentences. "
                "Be concise and clinically neutral."
            ),
        },
        {"role": "user", "content": transcript[:6000]},
    ]

    text_summary = generate_response(
        summary_prompt, {"primary": dominant, "scores": normalized}
    )

    return {
        "summary": text_summary,
        "dominant_emotion": dominant,
        "emotion_summary": normalized,
    }


def process_message(
    session: Session, user_id: int, content: str, input_type: str = "text"
) -> Dict[str, Any]:
    text = transcribe_if_needed(content, input_type=input_type)
    if not text:
        raise ValueError("Text is required")

    start = time.perf_counter()

    with transaction.atomic():
        emotion = detect_emotion(text)

        save_message(
            session=session,
            user_id=user_id,
            role="user",
            content=text,
            emotion=emotion,
            rag_used=False,
            input_type=input_type,
        )

        stm = get_last_messages(str(session.id), limit=10)

        # Always attempt retrieval for text chat so prior reflections are consistently available.
        memories = retrieve_memories(user_id=user_id, text=text, emotion=emotion, k=3)
        rag_used = len(memories) > 0

        prompt = build_prompt(stm=stm, memories=memories, user_input=text)
        assistant_text = generate_response(prompt, emotion)

        elapsed_ms = int((time.perf_counter() - start) * 1000)

        save_message(
            session=session,
            user_id=user_id,
            role="assistant",
            content=assistant_text,
            rag_used=rag_used,
            input_type="text",
            metadata={"response_time_ms": elapsed_ms},
        )

    return {
        "assistant_response": assistant_text,
        "emotion_primary": emotion.get("primary"),
        "emotion_scores": emotion.get("scores", {}),
        "rag_used": rag_used,
        "session_id": str(session.id),
    }


def end_session_and_embed(session: Session, user_id: int) -> Dict[str, Any]:
    if SessionSummary.objects.filter(session_id=session.id).exists():
        summary = SessionSummary.objects.get(session_id=session.id)

        vector_saved = False
        store = get_memory_store()
        if store.index is not None and getattr(store, "_faiss", None) is not None:
            vector_saved = any(
                str(item.get("session_id")) == str(session.id)
                for item in store.metadata.values()
            )

        if not vector_saved:
            vector_saved = get_memory_store().add_summary(
                summary_text=f"{summary.summary}\nDominant emotion: {summary.dominant_emotion}",
                metadata={
                    "user_id": user_id,
                    "session_id": str(session.id),
                    "summary": summary.summary,
                    "emotion": summary.dominant_emotion,
                    "created_at": timezone.now().isoformat(),
                },
            )

        if summary.embedded != bool(vector_saved):
            summary.embedded = bool(vector_saved)
            summary.save(update_fields=["embedded"])

        _set_session_rag_summary_written(str(session.id), bool(vector_saved))

        return {
            "session_id": str(session.id),
            "summary": summary.summary,
            "dominant_emotion": summary.dominant_emotion,
            "emotion_summary": summary.emotion_summary,
            "embedded": summary.embedded,
            "vector_saved": vector_saved,
            "rag_summary_written": bool(vector_saved),
        }

    messages = list(
        Message.objects.filter(session_id=session.id).order_by("created_at", "id")
    )
    summary_data = summarize_session(messages)

    session_summary = SessionSummary.objects.create(
        session=session,
        user_id=user_id,
        summary=summary_data["summary"],
        dominant_emotion=summary_data["dominant_emotion"],
        emotion_summary=summary_data["emotion_summary"],
        embedded=False,
    )

    vector_saved = get_memory_store().add_summary(
        summary_text=f"{session_summary.summary}\nDominant emotion: {session_summary.dominant_emotion}",
        metadata={
            "user_id": user_id,
            "session_id": str(session.id),
            "summary": session_summary.summary,
            "emotion": session_summary.dominant_emotion,
            "created_at": timezone.now().isoformat(),
        },
    )

    session_summary.embedded = bool(vector_saved)
    session_summary.save(update_fields=["embedded"])
    _set_session_rag_summary_written(str(session.id), bool(vector_saved))

    session.ended_at = timezone.now()
    session.save(update_fields=["ended_at"])

    return {
        "session_id": str(session.id),
        "summary": session_summary.summary,
        "dominant_emotion": session_summary.dominant_emotion,
        "emotion_summary": session_summary.emotion_summary,
        "embedded": session_summary.embedded,
        "vector_saved": bool(vector_saved),
        "rag_summary_written": bool(vector_saved),
    }


# ─── Async Wrappers for WebSockets (Voice/Video) ─────────────────────────────
save_message_async = sync_to_async(save_message, thread_sensitive=True)
get_last_messages_async = sync_to_async(get_last_messages, thread_sensitive=True)
should_trigger_rag_async = sync_to_async(should_trigger_rag, thread_sensitive=True)
retrieve_memories_async = sync_to_async(retrieve_memories, thread_sensitive=True)
end_session_and_embed_async = sync_to_async(
    end_session_and_embed, thread_sensitive=True
)
