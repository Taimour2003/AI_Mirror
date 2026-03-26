"""
WebSocket consumer for text emotion detection.
Handles WebSocket connections for emotion data relay from frontend.
"""

from typing import Dict
import json

from channels.generic.websocket import AsyncWebsocketConsumer

from common.utils.logging_config import consumer_logger as logger
from common.utils.constants import HEARTBEAT_PING_MESSAGE, HEARTBEAT_PONG_MESSAGE


class EmotionConsumer(AsyncWebsocketConsumer):
    """
    WebSocket consumer for emotion data relay.

    Receives emotion data from frontend facial expression detection
    and broadcasts to channel layer for other consumers to use.
    """

    async def connect(self) -> None:
        """Handle WebSocket connection."""
        self.room_group_name = "global_emotions"

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

        logger.info(f"Emotion WebSocket connected: {self.channel_name}")

    async def disconnect(self, close_code: int) -> None:
        """Handle WebSocket disconnection."""
        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
        logger.info(
            f"Emotion WebSocket disconnected: {self.channel_name} (code: {close_code})"
        )

    async def receive(self, text_data: str) -> None:
        """Handle incoming emotion data or heartbeat messages."""
        try:
            data = json.loads(text_data)
            msg_type = data.get("type")

            # Handle heartbeat/ping
            if msg_type == HEARTBEAT_PING_MESSAGE:
                await self.send(text_data=json.dumps({"type": HEARTBEAT_PONG_MESSAGE}))
                return

            emotion = data.get("emotion")
            confidence = data.get("confidence", 0)

            if not emotion:
                return

            logger.debug(f"Face emotion received: {emotion} ({confidence}%)")

            # Broadcast to all consumers subscribed to global_emotions group
            # (VoiceCallConsumer and WebRTCConsumer will receive this via emotion_update handler)
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "emotion.update",    # maps to emotion_update() handler
                    "emotion": emotion,
                    "confidence": confidence,    # 0–100 scale from face-api.js
                    "source": "face",
                },
            )

        except json.JSONDecodeError as e:
            logger.error(f"Invalid JSON in emotion receive: {e}")
        except Exception as e:
            logger.error(f"Error in emotion receive: {e}", exc_info=True)

    async def emotion_update(self, event: dict) -> None:
        """Handle incoming emotion updates from channel layer."""
        # This consumer only receives from its frontend and sends to the group.
        # It doesn't need to send the group events back to its own frontend.
        pass
