from django.urls import re_path
from textProcessing.consumers.emotion_consumer import EmotionConsumer
from videoProcessing.consumers.signalling_consumer import SignallingConsumer
from videoProcessing.consumers.webrtc_consumer import WebRTCConsumer
from voiceProcessing.consumers.voice_call_consumer import VoiceCallConsumer

websocket_urlpatterns = [
    # Voice call consumer - STT → LLM → TTS pipeline
    re_path(r"ws/voice_call/(?P<room_name>[\w-]+)/$", VoiceCallConsumer.as_asgi()),
    # Text emotion consumer - relays facial expression emotions
    re_path(r"ws/emotion/$", EmotionConsumer.as_asgi()),
    # WebRTC consumer - video call with sentiment analysis
    re_path(r"ws/signalling/$", WebRTCConsumer.as_asgi()),
]
