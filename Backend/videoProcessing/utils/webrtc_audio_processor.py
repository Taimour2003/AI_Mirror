import asyncio
import json
import logging
from aiortc.mediastreams import MediaStreamTrack
from videoProcessing.services.video_call_services import VideoCallPipelineService

logger = logging.getLogger(__name__)

class AudioProcessor(MediaStreamTrack):
    """Custom WebRTC audio track that processes audio chunks via Pipeline Service"""

    kind = "audio"

    def __init__(self, track, websocket_consumer):
        super().__init__()
        self.track = track
        self.consumer = websocket_consumer
        self.audio_buffer = []
        self.last_audio_time = None
        self.is_processing = False
        self.frame_count = 0
        self.silence_threshold = 0.8  # Process after 0.8 seconds of silence
        self.min_frames = 20          # Minimum frames before processing
        self.max_frames = 200         # Maximum buffer size before forcing process
        
        self.pipeline_service = VideoCallPipelineService()
        
        logger.info("🎤 AudioProcessor initialized with centralized pipeline")
        asyncio.create_task(self._silence_checker())

    async def _silence_checker(self):
        """Background task to check for silence and trigger processing"""
        while True:
            await asyncio.sleep(0.3)

            if (
                not self.is_processing
                and self.last_audio_time
                and len(self.audio_buffer) >= self.min_frames
            ):
                time_since_last_audio = (
                    asyncio.get_event_loop().time() - self.last_audio_time
                )

                if time_since_last_audio >= self.silence_threshold:
                    logger.info(
                        f"🔇 Detected {time_since_last_audio:.2f}s silence, processing {len(self.audio_buffer)} frames"
                    )
                    asyncio.create_task(self.process_audio())

    async def recv(self):
        """Receive audio frames and buffer them until silence"""
        frame = await self.track.recv()

        self.audio_buffer.append(frame)
        self.frame_count += 1
        self.last_audio_time = asyncio.get_event_loop().time()

        if self.frame_count % 100 == 0:
            logger.debug(
                f"📊 Buffered {self.frame_count} audio frames (Buffer: {len(self.audio_buffer)} frames)"
            )

        if len(self.audio_buffer) >= self.max_frames and not self.is_processing:
            logger.info(f"⚡ Buffer full ({len(self.audio_buffer)} frames), forcing processing")
            asyncio.create_task(self.process_audio())

        return frame

    async def process_audio(self):
        """Pass buffered frames to exactly replicate ML execution pipeline safely."""
        if self.is_processing:
            return

        if len(self.audio_buffer) < self.min_frames:
            return

        self.is_processing = True
        frames_to_process = len(self.audio_buffer)
        logger.info(f"🎤 Passing {frames_to_process} audio frames to PipelineService")

        try:
            # Send processing start indicator to frontend
            await self.consumer.send(text_data=json.dumps({"type": "processing_start"}))

            audio_frames = self.audio_buffer.copy()
            self.audio_buffer.clear()

            # The decoupled pipeline handles Saving, STT, ML inferencing, and Response Sending
            await self.pipeline_service.process_video_audio_pipeline(
                frames=audio_frames, 
                consumer=self.consumer
            )

        except Exception as e:
            logger.error(f"❌ Error executing video pipeline: {e}")
        finally:
            self.is_processing = False
