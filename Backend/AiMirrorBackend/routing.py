from django.urls import re_path

from .consumers import VoiceCallConsumer # We will create this file next

websocket_urlpatterns = [
    # The URL matches the one used in the frontend: ws://127.0.0.1:8000/ws/voice/
    re_path(r'ws/voice/', VoiceCallConsumer.as_asgi()), 
]