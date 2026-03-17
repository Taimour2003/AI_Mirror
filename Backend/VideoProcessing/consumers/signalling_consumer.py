"""
WebSocket consumer for WebRTC signaling.
Handles SDP offer/answer exchange and ICE candidate relay for video calls.
"""

from typing import Dict
import json

from channels.generic.websocket import AsyncWebsocketConsumer

from common.utils.logging_config import consumer_logger as logger
from common.utils.constants import HEARTBEAT_PING_MESSAGE, HEARTBEAT_PONG_MESSAGE


class SignallingConsumer(AsyncWebsocketConsumer):
    async def connect(self) -> None:
        self.room_group_name = "room1"
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()
        logger.info(f"Signalling WebSocket connected: {self.channel_name}")

    async def disconnect(self, close_code: int) -> None:
        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
        logger.info(
            f"Signalling WebSocket disconnected: {self.channel_name} (code: {close_code})"
        )

    async def receive(self, text_data: str) -> None:
        try:
            msg = json.loads(text_data)
            msg_type = msg.get("type")

            # Handle heartbeat/ping
            if msg_type == HEARTBEAT_PING_MESSAGE:
                await self.send(text_data=json.dumps({"type": HEARTBEAT_PONG_MESSAGE}))
                return

            # Log and validate signaling messages
            self._log_signaling_message(msg_type, msg)

            # Relay signaling messages to all peers in room
            await self.channel_layer.group_send(
                self.room_group_name, {"type": "signal.message", "message": msg}
            )

        except json.JSONDecodeError as e:
            logger.error(f"Invalid JSON in signalling receive: {e}")
        except Exception as e:
            logger.error(f"Error in signalling receive: {e}", exc_info=True)

    def _log_signaling_message(self, msg_type: str, msg: Dict) -> None:
        if msg_type == "offer":
            logger.info("Received OFFER from client")
            offer_sdp = msg.get("offer", {}).get("sdp", "")
            if "m=audio" in offer_sdp:
                logger.debug("Audio track detected in offer")
            else:
                logger.warning("No audio track in offer")
        elif msg_type == "answer":
            logger.info("Received ANSWER from client")
        elif msg_type == "candidate":
            logger.debug("Received ICE candidate")

    async def signal_message(self, event: Dict) -> None:
        await self.send(text_data=json.dumps(event["message"]))
