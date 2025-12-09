from django.urls import re_path
from .consumers import EmotionConsumer, SignallingConsumer
from .webrtc_consumer import WebRTCConsumer

websocket_urlpatterns = [
    # The URL matches the one used in the frontend: ws://127.0.0.1:8000/ws/voice/
    # re_path(r'ws/voice/(?P<room_name>[\w-]+)/$', VoiceCallConsumer.as_asgi()), 
    re_path(r"ws/emotion/$", EmotionConsumer.as_asgi()),
    re_path(r"ws/signalling/$", WebRTCConsumer.as_asgi()),  # Changed to WebRTC consumer
]

