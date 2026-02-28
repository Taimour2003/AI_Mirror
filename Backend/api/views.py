from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from .serializers import RegisterSerializer
import aiohttp
import asyncio
import re
from django.conf import settings
import logging

logger = logging.getLogger(__name__)

# ✅ Register new users and return JWT tokens
class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()

            # Generate JWT tokens for the new user
            refresh = RefreshToken.for_user(user)

            return Response({
                'detail': 'User created successfully',
                'user': {
                    'username': user.username,
                    'email': user.email,
                },
                'tokens': {
                    'refresh': str(refresh),
                    'access': str(refresh.access_token),
                }
            }, status=status.HTTP_201_CREATED)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ✅ Example of a protected endpoint (Next.js will test this)
class ProtectedView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        return Response({
            'detail': 'Authenticated successfully',
            'username': user.username,
            'email': user.email,
        })


# ✅ Health check endpoint for your frontend
class HelloView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({'message': 'Django backend connected successfully!'}, status=status.HTTP_200_OK)


# ✅ Generate AI response using OpenRouter API
async def generate_ai_response(user_text, emotion):
    """Generate AI response using OpenRouter API with DeepSeek model"""
    try:
        API_KEY = settings.OPENROUTER_API_KEY
        
        # Create emotion-aware system prompt
        emotion_prompts = {
            'joy': "You are an empathetic AI therapist. The user is feeling joyful. Respond warmly and encourage them to share more about what's making them happy. Keep it brief (2-3 sentences).",
            'sadness': "You are an empathetic AI therapist. The user is feeling sad. Respond with compassion and validation. Let them know they're not alone. Keep it brief (2-3 sentences).",
            'anger': "You are an empathetic AI therapist. The user is feeling angry or frustrated. Validate their feelings and help them process the anger constructively. Keep it brief (2-3 sentences).",
            'fear': "You are an empathetic AI therapist. The user is feeling anxious or fearful. Provide reassurance and support. Help them feel safe. Keep it brief (2-3 sentences).",
            'love': "You are an empathetic AI therapist. The user is expressing love or affection. Respond warmly and encourage them to embrace these positive feelings. Keep it brief (2-3 sentences).",
            'surprise': "You are an empathetic AI therapist. The user is surprised. Help them process this unexpected moment. Keep it brief (2-3 sentences).",
            'neutral': "You are an empathetic AI therapist. Respond supportively and ask how you can help. Keep it brief (2-3 sentences).",
            'nervousness': "You are an empathetic AI therapist. The user is feeling nervous. Provide reassurance and support. Help them feel safe. Keep it brief (2-3 sentences).",
            'admiration': "You are an empathetic AI therapist. The user is feeling admiration. Acknowledge their positive feelings and encourage them. Keep it brief (2-3 sentences).",
            'amusement': "You are an empathetic AI therapist. The user is amused. Share in their joy and encourage positivity. Keep it brief (2-3 sentences).",
            'annoyance': "You are an empathetic AI therapist. The user is annoyed. Validate their feelings and help them process constructively. Keep it brief (2-3 sentences).",
            'approval': "You are an empathetic AI therapist. The user is expressing approval. Acknowledge their positive feelings. Keep it brief (2-3 sentences).",
            'caring': "You are an empathetic AI therapist. The user is expressing care. Acknowledge their compassion warmly. Keep it brief (2-3 sentences).",
            'confusion': "You are an empathetic AI therapist. The user is confused. Help them clarify their thoughts supportively. Keep it brief (2-3 sentences).",
            'curiosity': "You are an empathetic AI therapist. The user is curious. Encourage their exploration and inquiry. Keep it brief (2-3 sentences).",
            'desire': "You are an empathetic AI therapist. The user is expressing desire. Acknowledge their wants supportively. Keep it brief (2-3 sentences).",
            'disappointment': "You are an empathetic AI therapist. The user is disappointed. Validate their feelings with compassion. Keep it brief (2-3 sentences).",
            'disapproval': "You are an empathetic AI therapist. The user disapproves of something. Acknowledge their perspective. Keep it brief (2-3 sentences).",
            'disgust': "You are an empathetic AI therapist. The user is disgusted. Validate their feelings and offer support. Keep it brief (2-3 sentences).",
            'embarrassment': "You are an empathetic AI therapist. The user is embarrassed. Offer reassurance and normalize their feelings. Keep it brief (2-3 sentences).",
            'excitement': "You are an empathetic AI therapist. The user is excited. Share in their enthusiasm warmly. Keep it brief (2-3 sentences).",
            'gratitude': "You are an empathetic AI therapist. The user is grateful. Acknowledge their appreciation warmly. Keep it brief (2-3 sentences).",
            'grief': "You are an empathetic AI therapist. The user is grieving. Offer deep compassion and support. Keep it brief (2-3 sentences).",
            'optimism': "You are an empathetic AI therapist. The user is optimistic. Encourage their positive outlook. Keep it brief (2-3 sentences).",
            'pride': "You are an empathetic AI therapist. The user is proud. Celebrate their achievement warmly. Keep it brief (2-3 sentences).",
            'realization': "You are an empathetic AI therapist. The user had a realization. Help them process this insight. Keep it brief (2-3 sentences).",
            'relief': "You are an empathetic AI therapist. The user is relieved. Share in their relief warmly. Keep it brief (2-3 sentences).",
            'remorse': "You are an empathetic AI therapist. The user feels remorse. Offer compassion and help them move forward. Keep it brief (2-3 sentences).",
        }
        
        system_prompt = emotion_prompts.get(emotion, emotion_prompts['neutral'])
        
        logger.info(f"🤖 Generating AI response for emotion: {emotion}")
        
        async with aiohttp.ClientSession() as session:
            payload = {
                "model": "deepseek/deepseek-r1",
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_text}
                ]
            }
            
            headers = {
                "Authorization": f"Bearer {API_KEY}",
                "Content-Type": "application/json",
                "X-Title": "AI-Mirror-App"
            }
            
            async with session.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers=headers,
                json=payload,
                timeout=aiohttp.ClientTimeout(total=15)
            ) as response:
                if response.status == 200:
                    data = await response.json()
                    ai_text = data["choices"][0]["message"]["content"]
                    # Strip DeepSeek R1 <think>...</think> reasoning tags
                    ai_text = re.sub(r'<think>.*?</think>', '', ai_text, flags=re.DOTALL).strip()
                    logger.info(f"✅ AI RESPONSE: '{ai_text}'")
                    return ai_text
                else:
                    error_text = await response.text()
                    logger.error(f"❌ OpenRouter API error {response.status}: {error_text}")
                    return "I'm here to support you. Tell me more about how you're feeling."
                    
    except Exception as e:
        logger.error(f"❌ AI generation error: {str(e)}")
        return "I'm listening. Please tell me more about what's on your mind."


# ✅ Text Emotion Analysis using RoBERTa
class TextEmotionAnalysisView(APIView):
    permission_classes = [permissions.AllowAny]

    # GoEmotions label mapping (28 emotions)
    GOEMOTIONS_LABELS = {
        'LABEL_0': 'admiration',
        'LABEL_1': 'amusement',
        'LABEL_2': 'anger',
        'LABEL_3': 'annoyance',
        'LABEL_4': 'approval',
        'LABEL_5': 'caring',
        'LABEL_6': 'confusion',
        'LABEL_7': 'curiosity',
        'LABEL_8': 'desire',
        'LABEL_9': 'disappointment',
        'LABEL_10': 'disapproval',
        'LABEL_11': 'disgust',
        'LABEL_12': 'embarrassment',
        'LABEL_13': 'excitement',
        'LABEL_14': 'fear',
        'LABEL_15': 'gratitude',
        'LABEL_16': 'grief',
        'LABEL_17': 'joy',
        'LABEL_18': 'love',
        'LABEL_19': 'nervousness',
        'LABEL_20': 'optimism',
        'LABEL_21': 'pride',
        'LABEL_22': 'realization',
        'LABEL_23': 'relief',
        'LABEL_24': 'remorse',
        'LABEL_25': 'sadness',
        'LABEL_26': 'surprise',
        'LABEL_27': 'neutral'
    }

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.pipeline = None

    def get_pipeline(self):
        """Lazy load the emotion analysis pipeline"""
        if self.pipeline is None:
            try:
                from transformers import pipeline
                # Use custom fine-tuned RoBERTa model on GoEmotions dataset
                self.pipeline = pipeline(
                    "text-classification",
                    model="chrafay/my-roberta-model",
                    return_all_scores=True
                )
            except Exception as e:
                print(f"Error loading emotion pipeline: {e}")
                self.pipeline = None
        return self.pipeline

    def post(self, request):
        text = request.data.get('text', '').strip()
        
        if not text:
            return Response(
                {'error': 'Text is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            pipeline = self.get_pipeline()
            
            if pipeline is None:
                return Response(
                    {'error': 'Emotion analysis model not available'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE
                )

            # Get emotion predictions
            results = pipeline(text)[0]
            
            # Sort by score and get top 5
            sorted_emotions = sorted(results, key=lambda x: x['score'], reverse=True)[:5]
            
            # Format response with mapped emotion names
            emotions = [
                {
                    'label': self.GOEMOTIONS_LABELS.get(emotion['label'], emotion['label']),
                    'score': round(emotion['score'] * 100, 2)  # Convert to percentage
                }
                for emotion in sorted_emotions
            ]
            
            # Generate AI response based on detected emotion
            top_emotion = emotions[0]['label'] if emotions else 'neutral'
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            ai_response = loop.run_until_complete(generate_ai_response(text, top_emotion))
            loop.close()

            return Response({
                'text': text,
                'emotions': emotions,
                'top_emotion': top_emotion,
                'ai_response': ai_response
            }, status=status.HTTP_200_OK)

        except Exception as e:
            return Response(
                {'error': f'Emotion analysis failed: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
