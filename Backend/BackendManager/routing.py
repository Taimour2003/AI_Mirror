from django.urls import re_path
from TextProcessing.consumers.emotion_consumer import EmotionConsumer
from VideoProcessing.consumers.signalling_consumer import SignallingConsumer
from VideoProcessing.consumers.webrtc_consumer import WebRTCConsumer
from VoiceProcessing.consumers.voice_call_consumer import VoiceCallConsumer

websocket_urlpatterns = [
    # Voice call consumer - STT → LLM → TTS pipeline
    re_path(r"ws/voice_call/(?P<room_name>[\w-]+)/$", VoiceCallConsumer.as_asgi()),
    # Text emotion consumer - relays facial expression emotions
    re_path(r"ws/emotion/$", EmotionConsumer.as_asgi()),
    # WebRTC consumer - video call with sentiment analysis
    re_path(r"ws/signalling/$", WebRTCConsumer.as_asgi()),
]
