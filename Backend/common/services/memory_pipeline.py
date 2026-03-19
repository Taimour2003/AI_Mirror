import json
import logging
import re
import time
from typing import Dict, List, Any, Optional

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from openai import OpenAI
from asgiref.sync import sync_to_async

from EmotionFusion.services.text_emotion_service import analyze_text_emotion
from TextProcessing.models import Message, Session, SessionSummary
from common.services.memory_store import get_memory_store
from common.utils.prompts import get_psychology_scope_lock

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


def get_last_messages(session_id: str, limit: int = 15) -> List[Message]:
    recent = list(
        Message.objects.filter(session_id=session_id, is_summarized=False)
        .order_by("-created_at", "-id")[:limit]
    )
    recent.reverse()
    return recent


def _same_emotion_in_last_3(recent_messages: List[Message]) -> bool:
    user_messages = [item for item in recent_messages if item.role == "user" and item.emotion_primary]
    last_three = user_messages[-3:]
    if len(last_three) < 3:
        return False
    first = last_three[0].emotion_primary
    return all(item.emotion_primary == first for item in last_three)


def should_trigger_rag(text: str, emotion: Dict[str, Any], recent_messages: List[Message]) -> bool:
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


def retrieve_memories(user_id: int, text: str, emotion: Dict[str, Any], k: int = 3) -> List[Dict[str, Any]]:
    print(f"🔍 Retrieving top {k} related memories from FAISS...")
    query = f"{text}\nPrimary emotion: {emotion.get('primary', 'neutral')}"
    memories = get_memory_store().search(query, user_id=user_id, k=k)
    if memories:
        print(f"✅ Found {len(memories)} relevant past memories in FAISS!")
    else:
        print("⚠️ No relevant memories found in FAISS.")
    return memories


def build_prompt(stm: List[Message], memories: List[Dict[str, Any]], user_input: str, rolling_summary: Optional[str] = None) -> List[Dict[str, str]]:
    system_prompt = (
        "You are an empathetic AI assistant helping the user reflect on their emotions. "
        "Respond clearly, naturally, and concisely."
        + get_psychology_scope_lock()
    )

    stm_lines = [f"{msg.role}: {msg.content}" for msg in stm]
    stm_block = "\n".join(stm_lines[-10:])

    memory_block = "\n".join([f"- {item['summary']}" for item in memories[:3]])

    blocks = []
    if rolling_summary:
        blocks.append(f"Previous Conversation Summary:\n{rolling_summary}")
    
    blocks.append(f"Conversation:\n{stm_block}")

    if memory_block:
        blocks.append(f"Relevant past reflections:\n{memory_block}")

    context_block = "\n\n".join(blocks)

    return [
        {"role": "system", "content": system_prompt},
        {"role": "system", "content": context_block},
        {"role": "user", "content": user_input},
    ]


def generate_response(prompt_messages: List[Dict[str, str]], emotion: Dict[str, Any]) -> str:
    api_key = getattr(settings, "OPENROUTER_API_KEY", "")
    model = "openai/gpt-4o-mini"

    if not api_key:
        return (
            f"I can hear {emotion.get('primary', 'emotion')} coming through. "
            "Can you share a bit more about what triggered this feeling today?"
        )

    try:
        client = OpenAI(base_url="https://openrouter.ai/api/v1", api_key=api_key)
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
        return (
            f"It sounds like you're feeling {emotion.get('primary', 'something intense')}. "
            "I’m here to listen—what feels most difficult right now?"
        )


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
            emotion_counts[message.emotion_primary] = emotion_counts.get(message.emotion_primary, 0.0) + 1.0

    if not emotion_counts:
        emotion_counts = {"neutral": 1.0}

    dominant = max(emotion_counts.items(), key=lambda item: item[1])[0]
    total = sum(emotion_counts.values()) or 1.0
    normalized = {
        key: round(value / total, 4)
        for key, value in sorted(emotion_counts.items(), key=lambda item: item[1], reverse=True)[:3]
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

    text_summary = generate_response(summary_prompt, {"primary": dominant, "scores": normalized})

    return {
        "summary": text_summary,
        "dominant_emotion": dominant,
        "emotion_summary": normalized,
    }


def process_message(session: Session, user_id: int, content: str, input_type: str = "text") -> Dict[str, Any]:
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

        stm = get_last_messages(str(session.id), limit=15)
        
        rolling_summary_text = None
        summary_obj = SessionSummary.objects.filter(session_id=session.id).first()
        if summary_obj:
            rolling_summary_text = summary_obj.summary

        rag_used = should_trigger_rag(text, emotion, stm)
        memories: List[Dict[str, Any]] = []
        if rag_used:
            memories = retrieve_memories(user_id=user_id, text=text, emotion=emotion, k=3)

        prompt = build_prompt(stm=stm, memories=memories, user_input=text, rolling_summary=rolling_summary_text)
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

    stm_count = Message.objects.filter(session_id=session.id, is_summarized=False).count()
    if stm_count > 10:
        import threading
        threading.Thread(target=update_rolling_summary, args=(str(session.id), user_id)).start()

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

        if summary.embedded and not vector_saved:
            summary.embedded = False
            summary.save(update_fields=["embedded"])

        return {
            "session_id": str(session.id),
            "summary": summary.summary,
            "dominant_emotion": summary.dominant_emotion,
            "emotion_summary": summary.emotion_summary,
            "embedded": summary.embedded,
            "vector_saved": vector_saved,
        }

    messages = list(Message.objects.filter(session_id=session.id).order_by("created_at", "id"))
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

    session.ended_at = timezone.now()
    session.save(update_fields=["ended_at"])

    return {
        "session_id": str(session.id),
        "summary": session_summary.summary,
        "dominant_emotion": session_summary.dominant_emotion,
        "emotion_summary": session_summary.emotion_summary,
        "embedded": session_summary.embedded,
        "vector_saved": bool(vector_saved),
    }

def update_rolling_summary(session_id: str, user_id: int, flush_all: bool = False):
    from django.db import transaction
    
    unsummarized = list(Message.objects.filter(session_id=session_id, is_summarized=False).order_by("created_at", "id"))
    
    # Needs a threshold unless we are ending the session and flushing all messages
    if not flush_all and len(unsummarized) <= 6:
        return

    to_summarize = unsummarized if flush_all else unsummarized[:-4]
    if not to_summarize:
        return
    
    summary_obj = SessionSummary.objects.filter(session_id=session_id).first()
    existing_summary = summary_obj.summary if summary_obj else None

    transcript = _serialize_summary(to_summarize)
    system_instruction = (
        "Summarize the user's emotional patterns and key conversational points from this session block. "
        "Keep it concise (2-4 sentences) and clinically neutral. "
        "Retain important facts, names, and reasons for the user's emotion."
    )
    
    if existing_summary:
        content = f"Previous Summary:\n{existing_summary}\n\nNew Messages to incorporate:\n{transcript}"
        system_instruction += " Combine the Previous Summary with the New Messages to create a single updated summary."
    else:
        content = f"Messages to summarize:\n{transcript}"
    
    prompt = [
        {"role": "system", "content": system_instruction},
        {"role": "user", "content": content}
    ]
    
    emotion_counts = {}
    for msg in to_summarize:
        if msg.role == "user" and msg.emotion_primary:
            emotion_counts[msg.emotion_primary] = emotion_counts.get(msg.emotion_primary, 0) + 1
    dominant_emotion = max(emotion_counts.items(), key=lambda x: x[1])[0] if emotion_counts else "neutral"

    new_summary_text = generate_response(prompt, {"primary": dominant_emotion, "scores": {dominant_emotion: 1.0}})
    
    with transaction.atomic():
        if summary_obj:
            summary_obj.summary = new_summary_text
            summary_obj.dominant_emotion = dominant_emotion
            summary_obj.save(update_fields=["summary", "dominant_emotion"])
        else:
            summary_obj = SessionSummary.objects.create(
                session=Session.objects.get(id=session_id),
                user_id=user_id,
                summary=new_summary_text,
                dominant_emotion=dominant_emotion,
                emotion_summary={},
                embedded=False
            )
            
        vector_saved = get_memory_store().add_summary(
            summary_text=f"{new_summary_text}\nDominant emotion: {dominant_emotion}",
            metadata={
                "user_id": user_id,
                "session_id": str(session_id),
                "summary": new_summary_text,
                "emotion": dominant_emotion,
                "created_at": timezone.now().isoformat(),
            },
        )
        if vector_saved:
            summary_obj.embedded = True
            summary_obj.save(update_fields=["embedded"])
            
        message_ids = [msg.id for msg in to_summarize]
        Message.objects.filter(id__in=message_ids).update(is_summarized=True)

def get_rolling_summary(session_id: str) -> Optional[str]:
    summary_obj = SessionSummary.objects.filter(session_id=session_id).first()
    return summary_obj.summary if summary_obj else None

def get_unsummarized_count(session_id: str) -> int:
    return Message.objects.filter(session_id=session_id, is_summarized=False).count()

# ─── Async Wrappers for WebSockets (Voice/Video) ─────────────────────────────
save_message_async = sync_to_async(save_message, thread_sensitive=True)
get_last_messages_async = sync_to_async(get_last_messages, thread_sensitive=True)
should_trigger_rag_async = sync_to_async(should_trigger_rag, thread_sensitive=True)
retrieve_memories_async = sync_to_async(retrieve_memories, thread_sensitive=True)
end_session_and_embed_async = sync_to_async(end_session_and_embed, thread_sensitive=True)
update_rolling_summary_async = sync_to_async(update_rolling_summary, thread_sensitive=True)
get_rolling_summary_async = sync_to_async(get_rolling_summary, thread_sensitive=True)
get_unsummarized_count_async = sync_to_async(get_unsummarized_count, thread_sensitive=True)

