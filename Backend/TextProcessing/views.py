from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny
from EmotionFusion.services.text_emotion_service import analyze_text_emotion


class EmotionAnalysisView(APIView):
    """Analyze emotion from chat text."""
    permission_classes = [AllowAny]  # Allow unauthenticated access
    
    def post(self, request):
        try:
            text = request.data.get("text", "")
            if not text.strip():
                return Response(
                    {"error": "Text is required"},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Use the actual emotion analysis service
            result = analyze_text_emotion(text)
            
            if result and "error" not in result:
                # Transform response to match frontend expectations
                response_data = {
                    "emotions": [
                        {
                            "label": result["emotion"],
                            "score": int(result["confidence"] * 100)  # Convert to percentage
                        }
                    ],
                    "top_emotion": result["emotion"].capitalize(),
                    "ai_response": f"I understand you're feeling {result['emotion']}. Tell me more about what's on your mind."
                }
                return Response(response_data, status=status.HTTP_200_OK)
            else:
                return Response(result, status=status.HTTP_200_OK)
        
        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

