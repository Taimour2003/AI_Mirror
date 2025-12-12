from django.urls import re_path
from .consumers import EmotionConsumer, SignallingConsumer
from .webrtc_consumer import WebRTCConsumer

websocket_urlpatterns = [
    # VoiceCallConsumer disabled - requires OpenAI API key for AI responses
    # re_path(r'ws/voice_call/(?P<room_name>[\w-]+)/$', VoiceCallConsumer.as_asgi()),
    re_path(r"ws/emotion/$", EmotionConsumer.as_asgi()),
    re_path(r"ws/signalling/$", WebRTCConsumer.as_asgi()),
]

