from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .views import (
    RegisterView,
    ProtectedView,
    TextEmotionAnalysisView,
    HelloView,
    ResetPasswordView,
)

app_name = "api"

urlpatterns = [
    # Authentication endpoints
    path("register/", RegisterView.as_view(), name="register"),
    path("token/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("reset-password/", ResetPasswordView.as_view(), name="reset_password"),
    
    # Protected endpoint example
    path("protected/", ProtectedView.as_view(), name="protected"),
    
    # Emotion analysis
    path("emotion/", TextEmotionAnalysisView.as_view(), name="emotion_analysis"),
    
    # Health check
    path("hello/", HelloView.as_view(), name="hello"),
]
