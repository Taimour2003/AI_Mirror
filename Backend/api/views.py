from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from .serializers import RegisterSerializer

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

            return Response({
                'text': text,
                'emotions': emotions,
                'top_emotion': emotions[0]['label'] if emotions else None
            }, status=status.HTTP_200_OK)

        except Exception as e:
            return Response(
                {'error': f'Emotion analysis failed: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
