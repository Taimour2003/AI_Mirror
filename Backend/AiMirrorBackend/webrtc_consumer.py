import json
import asyncio
import logging
from aiortc import RTCPeerConnection, RTCSessionDescription, RTCIceCandidate, MediaStreamTrack
from aiortc.contrib.media import MediaRecorder, MediaPlayer
from channels.generic.websocket import AsyncWebsocketConsumer
import av
import numpy as np
from openai import OpenAI
import tempfile
import os
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import torch

logger = logging.getLogger(__name__)

# Load RoBERTa sentiment analysis model
try:
    tokenizer = AutoTokenizer.from_pretrained("chrafay/my-roberta-model")
    sentiment_model = AutoModelForSequenceClassification.from_pretrained("chrafay/my-roberta-model")
    sentiment_model.eval()  # Set to evaluation mode
    logger.info("✅ RoBERTa sentiment model loaded successfully")
except Exception as e:
    tokenizer = None
    sentiment_model = None
    logger.error(f"❌ Failed to load RoBERTa model: {e}")

def analyze_sentiment(text):
    """Analyze sentiment of text using RoBERTa model"""
    if not tokenizer or not sentiment_model:
        return {"error": "Model not loaded"}
    
    try:
        # Tokenize input
        inputs = tokenizer(text, return_tensors="pt", truncation=True, max_length=512, padding=True)
        
        # Get prediction
        with torch.no_grad():
            outputs = sentiment_model(**inputs)
            logits = outputs.logits
            probabilities = torch.nn.functional.softmax(logits, dim=-1)
            predicted_class = torch.argmax(probabilities, dim=-1).item()
            confidence = probabilities[0][predicted_class].item()
        
        # Map class to label (adjust based on your model's classes)
        labels = ["negative", "neutral", "positive"]  # Common sentiment classes
        sentiment_label = labels[predicted_class] if predicted_class < len(labels) else f"class_{predicted_class}"
        
        return {
            "sentiment": sentiment_label,
            "confidence": round(confidence * 100, 2),
            "class_id": predicted_class
        }
    except Exception as e:
        logger.error(f"❌ Sentiment analysis error: {e}")
        return {"error": str(e)}


class AudioProcessor(MediaStreamTrack):
    """Custom audio track that processes audio and sends to OpenAI"""
    
    kind = "audio"
    
    def __init__(self, track, openai_client, websocket_consumer):
        super().__init__()
        self.track = track
        self.client = openai_client
        self.consumer = websocket_consumer
        self.audio_buffer = []
        self.last_audio_time = None
        self.is_processing = False
        self.frame_count = 0
        logger.info("🎤 AudioProcessor initialized")
        
    async def recv(self):
        """Receive audio frames and buffer them"""
        try:
            frame = await self.track.recv()
            
            # Buffer audio frames
            self.audio_buffer.append(frame)
            self.frame_count += 1
            self.last_audio_time = asyncio.get_event_loop().time()
            
            # Log first frame received
            if self.frame_count == 1:
                logger.info(f"🎉 FIRST AUDIO FRAME RECEIVED! Starting buffer...")
            
            # Log every 200 frames to reduce spam
            if self.frame_count % 200 == 0:
                logger.info(f"📊 Buffered {self.frame_count} audio frames (Buffer size: {len(self.audio_buffer)}, is_processing: {self.is_processing})")
            
            # Real-time processing: Process after 30 frames (~0.6 seconds) for faster response
            # This enables continuous streaming like Gemini models
            if len(self.audio_buffer) >= 30 and not self.is_processing:
                logger.info(f"⚡ Triggering REAL-TIME audio processing with {len(self.audio_buffer)} frames")
                # Create task and await it to ensure it runs
                asyncio.create_task(self._trigger_processing())
            elif len(self.audio_buffer) >= 30:
                logger.warning(f"⏭️ Buffer has {len(self.audio_buffer)} frames but already processing, skipping...")
            
            return frame
            
        except Exception as e:
            # MediaStreamError means track ended - this is normal, not an error
            error_type = type(e).__name__
            error_msg = str(e)
            
            if error_type == "MediaStreamError" or "ended" in error_msg.lower() or not error_msg:
                logger.info(f"🔚 Audio track ended gracefully after {self.frame_count} frames")
                # Process any remaining buffered frames before stopping
                if len(self.audio_buffer) > 0 and not self.is_processing:
                    logger.info(f"🎯 Processing final {len(self.audio_buffer)} buffered frames before shutdown")
                    await self.process_audio()
                return None  # Signal track ended - return None instead of raising StopIteration
            else:
                logger.error(f"❌ Error in recv(): {error_type}: {error_msg}")
                return None  # Return None on error to stop consumption
                raise
    
    async def _trigger_processing(self):
        """Helper to trigger processing and log task status"""
        try:
            logger.info(f"🚀 Starting processing task...")
            await self.process_audio()
            logger.info(f"✅ Processing task completed")
        except Exception as e:
            logger.error(f"❌ Processing task failed: {type(e).__name__}: {str(e)}")
            import traceback
            logger.error(f"Traceback:\n{traceback.format_exc()}")
    
    async def process_audio(self):
        """Process buffered audio in real-time streaming mode (like Gemini)"""
        if self.is_processing:
            logger.warning("⏭️ Already processing, skipping...")
            return
            
        self.is_processing = True
        
        logger.info(f"⚡ REAL-TIME: Starting audio processing (Buffer has {len(self.audio_buffer)} frames)")
        
        try:
            # Convert frames to audio file
            audio_frames = self.audio_buffer.copy()
            self.audio_buffer.clear()
            
            # Validate frames before processing
            if not audio_frames:
                logger.warning("⚠️ No audio frames to process")
                return
            
            logger.info(f"📊 Processing {len(audio_frames)} audio frames")
            
            # Send processing indicator immediately
            await self.consumer.send(text_data=json.dumps({
                "type": "processing_start",
                "timestamp": asyncio.get_event_loop().time()
            }))
            logger.info("📤 Sent processing_start indicator to frontend")
            
            # Save to temporary WAV file
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_file:
                tmp_path = tmp_file.name
            
            try:
                output = av.open(tmp_path, mode='w')
                # Use the native sample rate from WebRTC (48000 Hz)
                stream = output.add_stream('pcm_s16le', rate=48000, layout='mono')
                
                frame_count = 0
                for frame in audio_frames:
                    try:
                        for packet in stream.encode(frame):
                            output.mux(packet)
                        frame_count += 1
                    except Exception as frame_error:
                        logger.warning(f"⚠️ Skipping invalid frame: {frame_error}")
                        continue
                
                # Flush encoder
                for packet in stream.encode():
                    output.mux(packet)
                
                output.close()
                logger.info(f"✅ Encoded {frame_count}/{len(audio_frames)} frames successfully")
                
                # Log audio file info
                import wave
                with wave.open(tmp_path, 'rb') as wf:
                    duration = wf.getnframes() / float(wf.getframerate())
                    logger.info(f"⚡ Audio captured: {duration:.2f}s, {frame_count} frames")
                
                # Real-time mode: Process even short audio for continuous streaming
                # (Gemini-style - no minimum duration requirement)
                if duration < 0.3:
                    logger.info(f"⚡ Very short audio ({duration:.2f}s), attempting recognition...")
                
                # Use Google Speech Recognition (free, no API key needed)
                try:
                    import speech_recognition as sr
                    recognizer = sr.Recognizer()
                    
                    # Adjust for ambient noise and energy threshold
                    recognizer.energy_threshold = 300  # Lower threshold for quieter audio
                    recognizer.dynamic_energy_threshold = True
                    
                    with sr.AudioFile(tmp_path) as source:
                        # Adjust for ambient noise
                        recognizer.adjust_for_ambient_noise(source, duration=0.2)
                        audio_data = recognizer.record(source)
                        
                        # Try to recognize speech in real-time
                        text = recognizer.recognize_google(audio_data, language='en-US', show_all=False)
                        logger.info(f"⚡ REAL-TIME TRANSCRIPT: '{text}'")
                        
                        # Analyze sentiment using RoBERTa model (fast inference)
                        sentiment_result = analyze_sentiment(text)
                        logger.info(f"🎭 SENTIMENT: {sentiment_result.get('sentiment', 'N/A')} ({sentiment_result.get('confidence', 0)}%)")
                        
                        # Stream transcript immediately to frontend (Gemini-style)
                        await self.consumer.send(text_data=json.dumps({
                            "type": "transcript",
                            "text": text,
                            "sentiment": sentiment_result,
                            "is_partial": False,  # Mark as complete segment
                            "timestamp": asyncio.get_event_loop().time(),
                            "processing_time": duration
                        }))
                        
                        logger.info(f"✅ Transcript streamed to frontend in real-time")
                        
                        # NO AI RESPONSE GENERATION (as requested)
                        # Just process and stream the transcript
                        
                except ImportError:
                    logger.error("❌ SpeechRecognition not installed. Run: pip install SpeechRecognition")
                    await self.consumer.send(text_data=json.dumps({
                        "type": "error",
                        "message": "Speech recognition library not available"
                    }))
                except sr.UnknownValueError:
                    logger.info(f"🔇 No speech detected (duration: {duration:.2f}s) - silence or background noise")
                    # Don't send error for no speech - this is normal in real-time streaming
                except sr.RequestError as e:
                    logger.error(f"❌ Google Speech API error: {e}")
                    await self.consumer.send(text_data=json.dumps({
                        "type": "error",
                        "message": "Speech recognition service temporarily unavailable"
                    }))
                except Exception as e:
                    logger.warning(f"⚠️ Recognition error: {type(e).__name__}: {str(e) if str(e) else 'Unknown'}")
                
            except Exception as encode_error:
                logger.error(f"❌ Error encoding audio frames: {type(encode_error).__name__}: {str(encode_error)}")
                import traceback
                logger.error(f"Encoding traceback:\n{traceback.format_exc()}")
            finally:
                # Clean up temp file
                try:
                    os.unlink(tmp_path)
                except:
                    pass
                
        except Exception as e:
            logger.error(f"❌ Error processing audio: {type(e).__name__}: {str(e)}")
            import traceback
            logger.error(f"Traceback:\n{traceback.format_exc()}")
        finally:
            self.is_processing = False


class WebRTCConsumer(AsyncWebsocketConsumer):
    """WebRTC consumer that handles peer connections with audio/video processing"""
    
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.pc = None
        
        # Initialize OpenAI client only if API key is available
        try:
            self.openai_client = OpenAI()
            logger.info("✅ OpenAI client initialized")
        except Exception as e:
            self.openai_client = None
            logger.warning(f"⚠️ OpenAI client not initialized: {e}")
            
        self.room_group_name = "webrtc_room"
        
    async def connect(self):
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()
        logger.info(f"✅ WebRTC Consumer connected: {self.channel_name}")
        
    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
        
        if self.pc:
            await self.pc.close()
            self.pc = None
            
        logger.info(f"❌ WebRTC Consumer disconnected: {self.channel_name}")
    
    async def receive(self, text_data):
        """Handle WebRTC signaling messages"""
        try:
            message = json.loads(text_data)
            msg_type = message.get("type")
            
            if msg_type == "offer":
                await self.handle_offer(message)
            elif msg_type == "answer":
                await self.handle_answer(message)
            elif msg_type == "candidate":
                await self.handle_candidate(message)
            else:
                logger.warning(f"⚠️ Unknown message type: {msg_type}")
                
        except Exception as e:
            logger.error(f"❌ Error in receive: {e}")
    
    async def handle_offer(self, message):
        """Handle incoming WebRTC offer"""
        logger.info("📥 Received WebRTC offer")
        
        # Create peer connection if not exists
        if not self.pc:
            # Use empty ICE servers for localhost connections (host candidates only)
            from aiortc import RTCConfiguration
            config = RTCConfiguration(iceServers=[])
            self.pc = RTCPeerConnection(configuration=config)
            
            # Handle incoming tracks
            @self.pc.on("track")
            async def on_track(track):
                logger.info(f"📥 Received {track.kind} track (ID: {track.id})")
                
                if track.kind == "audio":
                    logger.info("🎤 Setting up audio processor for incoming audio track")
                    # Wrap audio track with processor
                    audio_processor = AudioProcessor(track, self.openai_client, self)
                    logger.info("✅ AudioProcessor created and ready to receive frames")
                    
                    # Start consuming audio frames
                    asyncio.create_task(self._consume_audio_track(audio_processor))
                    
                elif track.kind == "video":
                    logger.info("📹 Video track received (not processing)")
            
            # Handle ICE connection state
            @self.pc.on("connectionstatechange")
            async def on_connectionstatechange():
                logger.info(f"🔄 Connection state: {self.pc.connectionState}")
            
            @self.pc.on("iceconnectionstatechange")
            async def on_iceconnectionstatechange():
                logger.info(f"🧊 ICE connection state: {self.pc.iceConnectionState}")
        
        # Set remote description
        offer = RTCSessionDescription(
            sdp=message["offer"]["sdp"],
            type=message["offer"]["type"]
        )
        await self.pc.setRemoteDescription(offer)
        
        # Create answer
        answer = await self.pc.createAnswer()
        await self.pc.setLocalDescription(answer)
        
        # Send answer back
        await self.send(text_data=json.dumps({
            "type": "answer",
            "answer": {
                "sdp": self.pc.localDescription.sdp,
                "type": self.pc.localDescription.type
            }
        }))
        
        logger.info("📤 Sent WebRTC answer")
    
    async def _consume_audio_track(self, audio_processor):
        """Continuously consume audio frames from the processor"""
        logger.info("🎧 Starting to consume audio frames...")
        frame_count = 0
        try:
            while True:
                try:
                    frame = await audio_processor.recv()
                    # Check if track ended (recv returns None)
                    if frame is None:
                        logger.info(f"🔚 Audio track ended normally after {frame_count} frames")
                        break
                    frame_count += 1
                    # Frame is already being buffered in AudioProcessor.recv()
                    # Log every 100 frames to monitor activity
                    if frame_count % 100 == 0:
                        logger.info(f"📊 Consumed {frame_count} audio frames successfully")
                except asyncio.CancelledError:
                    logger.info(f"⏹️ Audio consumption cancelled after {frame_count} frames")
                    break
                except Exception as frame_error:
                    error_msg = str(frame_error)
                    # Check if track ended - this is normal, not an error
                    if "MediaStreamError" in str(type(frame_error).__name__) or \
                       "ended" in error_msg.lower() or \
                       "closed" in error_msg.lower() or \
                       not error_msg:  # Empty error means track ended
                        logger.info(f"🔚 Audio track ended after {frame_count} frames")
                        break
                    else:
                        logger.error(f"❌ Error receiving frame {frame_count}: {type(frame_error).__name__}: {error_msg}")
                        break
        except Exception as e:
            logger.error(f"❌ Error consuming audio track: {type(e).__name__}: {str(e)}")
        finally:
            logger.info(f"🏁 Audio consumption stopped. Total frames: {frame_count}")
    
    async def handle_answer(self, message):
        """Handle incoming WebRTC answer"""
        logger.info("📥 Received WebRTC answer")
        
        answer = RTCSessionDescription(
            sdp=message["answer"]["sdp"],
            type=message["answer"]["type"]
        )
        await self.pc.setRemoteDescription(answer)
    
    async def handle_candidate(self, message):
        """Handle incoming ICE candidate"""
        if not self.pc:
            logger.warning("⚠️ Received ICE candidate but no peer connection")
            return
        
        candidate_data = message.get("candidate")
        if candidate_data:
            try:
                # aiortc uses candidate_from_sdp internally
                # We need to manually parse the SDP candidate string
                sdp_line = candidate_data.get("candidate", "")
                if not sdp_line:
                    return
                
                # Parse candidate fields from the SDP line
                # Format: "candidate:foundation component protocol priority ip port typ type ..."
                parts = sdp_line.split()
                if len(parts) < 8:
                    logger.warning(f"⚠️ Invalid candidate format: {sdp_line}")
                    return
                
                # Extract candidate properties
                foundation = parts[0].split(":")[1]
                component = int(parts[1])
                protocol = parts[2].lower()
                priority = int(parts[3])
                ip = parts[4]
                port = int(parts[5])
                typ = parts[7]
                
                # Create RTCIceCandidate manually
                candidate = RTCIceCandidate(
                    component=component,
                    foundation=foundation,
                    ip=ip,
                    port=port,
                    priority=priority,
                    protocol=protocol,
                    type=typ,
                    sdpMid=candidate_data.get("sdpMid"),
                    sdpMLineIndex=candidate_data.get("sdpMLineIndex")
                )
                
                await self.pc.addIceCandidate(candidate)
                logger.info(f"🧊 Added ICE candidate: {typ} {ip}:{port}")
            except Exception as e:
                logger.error(f"❌ Error adding ICE candidate: {e}")
                logger.debug(f"Candidate SDP: {candidate_data.get('candidate', 'N/A')}")
    
    async def webrtc_message(self, event):
        """Relay WebRTC messages to client"""
        await self.send(text_data=json.dumps(event["message"]))
