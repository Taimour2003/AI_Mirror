# import json
# import asyncio
# import os
# import tempfile
# import base64
# from io import BytesIO
# from channels.generic.websocket import AsyncWebsocketConsumer
# from pydub import AudioSegment
# from openai import OpenAI

# VAD_SILENCE_THRESHOLD = 1.5  # seconds of silence before processing


# class VoiceCallConsumer(AsyncWebsocketConsumer):

#     def __init__(self, *args, **kwargs):
#         super().__init__(*args, **kwargs)

#         self.audio_data_buffer = []
#         self.is_processing_turn = False
#         self.conversation_history = []
#         self.video_frame_base64 = None
#         self.last_audio_time = None
#         self.vad_task = None

#         # OpenAI client
#         self.client = OpenAI()

#     async def connect(self):
#         self.room_name = "ai_voice_call"
#         self.room_group_name = "chat_%s" % self.room_name
#         await self.channel_layer.group_add(self.room_group_name, self.channel_name)
#         await self.accept()

#         print(f"WebSocket Connected: {self.channel_name}")
#         await self.send_text_message("AI Status: Connected. Awaiting audio chunks.")

#     async def receive(self, text_data=None, bytes_data=None):
#         """Handle incoming WebSocket messages"""
        
#         # Handle JSON messages (audio_data, video_frame, etc.)
#         if text_data:
#             try:
#                 data = json.loads(text_data)
#                 msg_type = data.get("type")
                
#                 if msg_type == "audio_data":
#                     # Decode base64 audio and add to buffer
#                     audio_base64 = data.get("audio")
#                     if audio_base64:
#                         audio_bytes = base64.b64decode(audio_base64)
#                         self.audio_data_buffer.append(audio_bytes)
#                         self.last_audio_time = asyncio.get_event_loop().time()
                        
#                         # Start VAD monitoring if not already running
#                         if not self.vad_task or self.vad_task.done():
#                             self.vad_task = asyncio.create_task(self.monitor_silence())
                
#                 elif msg_type == "video_frame":
#                     self.video_frame_base64 = data.get("frame")
                
#                 else:
#                     print("Unrecognized message type:", msg_type)
                    
#             except json.JSONDecodeError as e:
#                 print("Invalid JSON received:", e)
                
#         # Handle binary data (if you want to support direct binary in future)
#         elif bytes_data:
#             self.audio_data_buffer.append(bytes_data)
#             self.last_audio_time = asyncio.get_event_loop().time()
            
#             if not self.vad_task or self.vad_task.done():
#                 self.vad_task = asyncio.create_task(self.monitor_silence())

#     async def monitor_silence(self):
#         """Monitor for silence to detect end of turn"""
#         while True:
#             await asyncio.sleep(0.2)  # Check every 200ms
            
#             if self.is_processing_turn:
#                 return  # Stop monitoring during processing
            
#             if not self.audio_data_buffer:
#                 continue  # No audio yet
            
#             # Check if silence threshold exceeded
#             current_time = asyncio.get_event_loop().time()
#             if self.last_audio_time and (current_time - self.last_audio_time) > VAD_SILENCE_THRESHOLD:
#                 # Silence detected - process accumulated audio
#                 if len(self.audio_data_buffer) > 0:
#                     await self.process_audio_for_ai()
#                     return  # Exit monitoring after processing

#     async def process_audio_for_ai(self):
#         """Process accumulated audio through STT -> LLM -> TTS pipeline"""
#         if self.is_processing_turn:
#             return
            
#         self.is_processing_turn = True
        
#         # Safely copy and clear buffer
#         audio_chunks = list(self.audio_data_buffer)
#         self.audio_data_buffer.clear()
#         self.last_audio_time = None

#         try:
#             # 1) Speech-to-Text
#             transcript = await self._perform_stt(audio_chunks)
#             if not transcript or transcript == "...":
#                 print("No speech detected, skipping turn")
#                 self.is_processing_turn = False
#                 return
                
#             await self.send_text_message(f"User: {transcript}")

#             # 2) LLM Response
#             ai_response = await self._generate_llm_response(transcript)

#             # 3) Text-to-Speech
#             await self._perform_tts(ai_response)

#         except Exception as e:
#             print(f"Error in audio processing pipeline: {e}")
#             await self.send_text_message("AI Status: Error processing audio")
        
#         finally:
#             self.is_processing_turn = False
#             print("Turn complete. Ready for next audio.")

#     async def _perform_stt(self, audio_chunks):
#         """Convert speech to text using Whisper API"""
#         if not audio_chunks:
#             return "..."
        
#         # Combine all audio chunks
#         full_audio_blob = b"".join(audio_chunks)
#         temp_file_path = None

#         try:
#             # Load WAV data using pydub
#             audio = AudioSegment.from_file(BytesIO(full_audio_blob), format="wav")
            
#             # Check if audio is too short
#             if len(audio) < 100:  # Less than 100ms
#                 print("Audio too short, skipping")
#                 return "..."
            
#             # Export to temporary MP3 file for Whisper
#             with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
#                 audio.export(tmp.name, format="mp3")
#                 temp_file_path = tmp.name

#             # Transcribe using OpenAI Whisper (run in thread to avoid blocking)
#             def transcribe_sync():
#                 with open(temp_file_path, "rb") as audio_file:
#                     response = self.client.audio.transcriptions.create(
#                         model="whisper-1",
#                         file=audio_file,
#                         language="en"  # Optional: specify language
#                     )
#                     return response.text

#             transcript = await asyncio.to_thread(transcribe_sync)
#             print(f"STT Result: {transcript}")
#             return transcript.strip() if transcript else "..."

#         except Exception as e:
#             print(f"STT Error: {e}")
#             return "STT FAILED"

#         finally:
#             # Clean up temp file
#             if temp_file_path and os.path.exists(temp_file_path):
#                 try:
#                     os.remove(temp_file_path)
#                 except Exception as e:
#                     print(f"Error removing temp file: {e}")

#     async def _generate_llm_response(self, transcript):
#         """Generate AI response using GPT"""
#         # Add user message to history
#         self.conversation_history.append({"role": "user", "content": transcript})

#         # Keep conversation history manageable (last 20 messages)
#         if len(self.conversation_history) > 20:
#             self.conversation_history = self.conversation_history[-20:]

#         system_prompt = {
#             "role": "system",
#             "content": (
#                 "You are Zoe, a warm, natural conversational AI assistant. "
#                 "Keep responses concise and human-like (2-3 sentences max). "
#                 "No markdown formatting. Be friendly and engaging."
#             )
#         }

#         messages = [system_prompt] + self.conversation_history

#         def generate_sync():
#             response = self.client.chat.completions.create(
#                 model="gpt-4o",
#                 messages=messages,
#                 temperature=0.7,
#                 max_tokens=150  # Keep responses short
#             )
#             return response.choices[0].message.content

#         try:
#             ai_text = await asyncio.to_thread(generate_sync)
#             self.conversation_history.append({"role": "assistant", "content": ai_text})
#             print(f"LLM Response: {ai_text}")
#             return ai_text
            
#         except Exception as e:
#             print(f"LLM Error: {e}")
#             return "I'm having trouble thinking right now. Could you repeat that?"

#     async def _perform_tts(self, response_text):
#         """Convert text to speech and send to client"""
#         await self.send_text_message(f"AI: {response_text}")

#         def tts_sync():
#             response = self.client.audio.speech.create(
#                 model="tts-1",
#                 voice="alloy",
#                 input=response_text,
#                 response_format="mp3"
#             )
#             return response.content

#         try:
#             audio_bytes = await asyncio.to_thread(tts_sync)
            
#             # Validate MP3 data (check for MP3 header)
#             if len(audio_bytes) < 10:
#                 print(f"⚠️ Audio too short: {len(audio_bytes)} bytes")
#                 return
                
#             # Check for valid MP3 header (ID3 or MPEG sync)
#             header = audio_bytes[:3]
#             is_valid_mp3 = (header == b'ID3' or 
#                            (audio_bytes[0] == 0xFF and (audio_bytes[1] & 0xE0) == 0xE0))
            
#             if not is_valid_mp3:
#                 print(f"⚠️ Invalid MP3 header: {header.hex()}")
#             else:
#                 print(f"✅ Valid MP3: {len(audio_bytes)} bytes")
            
#             # Send complete audio file as base64
#             base64_audio = base64.b64encode(audio_bytes).decode('utf-8')
            
#             await self.send(text_data=json.dumps({
#                 "type": "tts_audio",
#                 "audio": base64_audio,
#                 "complete": True
#             }))
                
#             print(f"📤 TTS sent: {len(audio_bytes)} bytes, base64 length: {len(base64_audio)}")
            
#         except Exception as e:
#             print(f"❌ TTS Error: {e}")
#             import traceback
#             traceback.print_exc()
#             await self.send_text_message("AI Status: Error generating speech")

#     async def send_text_message(self, message):
#         """Send text message to client"""
#         await self.send(text_data=json.dumps({
#             "type": "ai_response",
#             "message": message
#         }))

#     async def disconnect(self, close_code):
#         """Handle WebSocket disconnection"""
#         print(f"WebSocket Disconnected: {self.channel_name} (code: {close_code})")
        
#         # Cancel VAD task if running
#         if self.vad_task and not self.vad_task.done():
#             self.vad_task.cancel()
        
#         await self.channel_layer.group_discard(self.room_group_name, self.channel_name)





import json
import asyncio
import os
import tempfile
import base64
from io import BytesIO
from channels.generic.websocket import AsyncWebsocketConsumer
from pydub import AudioSegment
from openai import OpenAI

VAD_SILENCE_THRESHOLD = 1.5  # seconds of silence before processing


class VoiceCallConsumer(AsyncWebsocketConsumer):

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        self.audio_data_buffer = []
        self.is_processing_turn = False
        self.conversation_history = []
        self.video_frame_base64 = None
        self.last_audio_time = None
        self.vad_task = None

        # OpenAI client
        self.client = OpenAI()

    async def connect(self):
        self.room_name = "ai_voice_call"
        self.room_group_name = "chat_%s" % self.room_name
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

        print(f"✅ WebSocket Connected: {self.channel_name}")
        await self.send_text_message("AI Status: Connected. Please speak to me!")

    async def receive(self, text_data=None, bytes_data=None):
        """Handle incoming WebSocket messages"""
        
        # Handle JSON messages (audio_data, video_frame, etc.)
        if text_data:
            try:
                data = json.loads(text_data)
                msg_type = data.get("type")
                
                if msg_type == "audio_data":
                    # Decode base64 audio and add to buffer
                    audio_base64 = data.get("audio")
                    if audio_base64:
                        audio_bytes = base64.b64decode(audio_base64)
                        self.audio_data_buffer.append(audio_bytes)
                        self.last_audio_time = asyncio.get_event_loop().time()
                        
                        print(f"📥 Received audio chunk: {len(audio_bytes)} bytes (Buffer size: {len(self.audio_data_buffer)})")
                        
                        # Start VAD monitoring if not already running
                        if not self.vad_task or self.vad_task.done():
                            self.vad_task = asyncio.create_task(self.monitor_silence())
                
                elif msg_type == "video_frame":
                    self.video_frame_base64 = data.get("frame")
                    print("📹 Received video frame")
                
                else:
                    print(f"❓ Unrecognized message type: {msg_type}")
                    
            except json.JSONDecodeError as e:
                print(f"❌ Invalid JSON received: {e}")
                
        # Handle binary data (if you want to support direct binary in future)
        elif bytes_data:
            self.audio_data_buffer.append(bytes_data)
            self.last_audio_time = asyncio.get_event_loop().time()
            print(f"📥 Received binary audio: {len(bytes_data)} bytes")
            
            if not self.vad_task or self.vad_task.done():
                self.vad_task = asyncio.create_task(self.monitor_silence())

    async def monitor_silence(self):
        """Monitor for silence to detect end of turn"""
        print("👂 Starting silence monitoring...")
        
        while True:
            await asyncio.sleep(0.2)  # Check every 200ms
            
            if self.is_processing_turn:
                print("⏸️ Processing in progress, stopping monitor")
                return  # Stop monitoring during processing
            
            if not self.audio_data_buffer:
                continue  # No audio yet
            
            # Check if silence threshold exceeded
            current_time = asyncio.get_event_loop().time()
            time_since_last = current_time - self.last_audio_time if self.last_audio_time else 0
            
            if self.last_audio_time and time_since_last > VAD_SILENCE_THRESHOLD:
                # Silence detected - process accumulated audio
                print(f"🔇 Silence detected ({time_since_last:.2f}s). Processing audio...")
                if len(self.audio_data_buffer) > 0:
                    await self.process_audio_for_ai()
                    return  # Exit monitoring after processing

    async def process_audio_for_ai(self):
        """Process accumulated audio through STT -> LLM -> TTS pipeline"""
        if self.is_processing_turn:
            print("⚠️ Already processing, skipping...")
            return
            
        self.is_processing_turn = True
        print(f"🎙️ Starting audio processing pipeline with {len(self.audio_data_buffer)} chunks")
        
        # Safely copy and clear buffer
        audio_chunks = list(self.audio_data_buffer)
        self.audio_data_buffer.clear()
        self.last_audio_time = None

        try:
            # 1) Speech-to-Text
            print("🔄 Step 1: Speech-to-Text...")
            transcript = await self._perform_stt(audio_chunks)
            
            if not transcript or transcript == "..." or transcript == "STT FAILED":
                print("⚠️ No valid speech detected, skipping turn")
                self.is_processing_turn = False
                return
            
            # Send transcript to client
            print(f"✅ TRANSCRIPT (Backend): '{transcript}'")
            await self.send_text_message(f"You said: {transcript}")

            # 2) LLM Response
            print("🔄 Step 2: Generating AI response...")
            ai_response = await self._generate_llm_response(transcript)
            print(f"✅ AI RESPONSE (Backend): '{ai_response}'")

            # 3) Text-to-Speech
            print("🔄 Step 3: Text-to-Speech...")
            await self._perform_tts(ai_response)

        except Exception as e:
            print(f"❌ Error in audio processing pipeline: {e}")
            import traceback
            traceback.print_exc()
            await self.send_text_message("AI Status: Error processing audio")
        
        finally:
            self.is_processing_turn = False
            print("✅ Turn complete. Ready for next audio.\n" + "="*60)

    async def _perform_stt(self, audio_chunks):
        """Convert speech to text using Whisper API"""
        if not audio_chunks:
            print("⚠️ No audio chunks to process")
            return "..."
        
        # Combine all audio chunks
        full_audio_blob = b"".join(audio_chunks)
        print(f"📊 Combined audio size: {len(full_audio_blob)} bytes")
        
        temp_file_path = None

        try:
            # Load WAV data using pydub
            audio = AudioSegment.from_file(BytesIO(full_audio_blob), format="wav")
            audio_duration_ms = len(audio)
            print(f"🎵 Audio duration: {audio_duration_ms}ms ({audio_duration_ms/1000:.2f}s)")
            
            # Check if audio is too short
            if audio_duration_ms < 100:  # Less than 100ms
                print("⚠️ Audio too short, skipping")
                return "..."
            
            # Export to temporary MP3 file for Whisper
            with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
                audio.export(tmp.name, format="mp3")
                temp_file_path = tmp.name
                print(f"💾 Exported to temp file: {temp_file_path}")

            # Transcribe using OpenAI Whisper (run in thread to avoid blocking)
            def transcribe_sync():
                with open(temp_file_path, "rb") as audio_file:
                    response = self.client.audio.transcriptions.create(
                        model="whisper-1",
                        file=audio_file,
                        language="en"  # Optional: specify language
                    )
                    return response.text

            print("🔄 Calling OpenAI Whisper API...")
            transcript = await asyncio.to_thread(transcribe_sync)
            
            # Clean and validate transcript
            transcript = transcript.strip() if transcript else "..."
            print(f"📝 Whisper returned: '{transcript}'")
            
            return transcript

        except Exception as e:
            print(f"❌ STT Error: {e}")
            import traceback
            traceback.print_exc()
            return "STT FAILED"

        finally:
            # Clean up temp file
            if temp_file_path and os.path.exists(temp_file_path):
                try:
                    os.remove(temp_file_path)
                    print(f"🗑️ Cleaned up temp file")
                except Exception as e:
                    print(f"⚠️ Error removing temp file: {e}")

    async def _generate_llm_response(self, transcript):
        """Generate AI response using GPT"""
        # Add user message to history
        self.conversation_history.append({"role": "user", "content": transcript})

        # Keep conversation history manageable (last 20 messages)
        if len(self.conversation_history) > 20:
            self.conversation_history = self.conversation_history[-20:]

        system_prompt = {
            "role": "system",
            "content": (
                "You are Zoe, a warm, natural conversational AI assistant. "
                "Keep responses concise and human-like (2-3 sentences max). "
                "No markdown formatting. Be friendly and engaging."
            )
        }

        messages = [system_prompt] + self.conversation_history

        def generate_sync():
            response = self.client.chat.completions.create(
                model="gpt-4o",
                messages=messages,
                temperature=0.7,
                max_tokens=150  # Keep responses short
            )
            return response.choices[0].message.content

        try:
            print("🔄 Calling OpenAI GPT API...")
            ai_text = await asyncio.to_thread(generate_sync)
            self.conversation_history.append({"role": "assistant", "content": ai_text})
            return ai_text
            
        except Exception as e:
            print(f"❌ LLM Error: {e}")
            import traceback
            traceback.print_exc()
            return "I'm having trouble thinking right now. Could you repeat that?"

    async def _perform_tts(self, response_text):
        """Convert text to speech and send to client"""
        # Send text response first
        await self.send_text_message(f"AI: {response_text}")

        def tts_sync():
            response = self.client.audio.speech.create(
                model="tts-1",
                voice="alloy",
                input=response_text,
                response_format="mp3"
            )
            return response.content

        try:
            print("🔄 Calling OpenAI TTS API...")
            audio_bytes = await asyncio.to_thread(tts_sync)
            
            # Validate audio data
            if not audio_bytes or len(audio_bytes) < 10:
                print(f"⚠️ Empty or invalid audio response from OpenAI")
                await self.send_text_message("AI Status: Empty audio received")
                return
                
            # Check for valid MP3 header
            header = audio_bytes[:3]
            is_valid_mp3 = (header == b'ID3' or 
                           (audio_bytes[0] == 0xFF and (audio_bytes[1] & 0xE0) == 0xE0))
            
            if not is_valid_mp3:
                print(f"⚠️ Invalid MP3 header: {header.hex()}")
                print(f"First 20 bytes: {audio_bytes[:20].hex()}")
            else:
                print(f"✅ Valid MP3 generated: {len(audio_bytes)} bytes")
            
            # Send complete audio file as base64
            base64_audio = base64.b64encode(audio_bytes).decode('utf-8')
            
            await self.send(text_data=json.dumps({
                "type": "tts_audio",
                "audio": base64_audio,
                "complete": True
            }))
                
            print(f"📤 TTS sent: {len(audio_bytes)} bytes → {len(base64_audio)} base64 chars")
            
        except Exception as e:
            print(f"❌ TTS Error: {e}")
            import traceback
            traceback.print_exc()
            await self.send_text_message("AI Status: Error generating speech")

    async def send_text_message(self, message):
        """Send text message to client"""
        await self.send(text_data=json.dumps({
            "type": "ai_response",
            "message": message
        }))

    async def disconnect(self, close_code):
        """Handle WebSocket disconnection"""
        print(f"❌ WebSocket Disconnected: {self.channel_name} (code: {close_code})")
        
        # Cancel VAD task if running
        if self.vad_task and not self.vad_task.done():
            self.vad_task.cancel()
            print("🛑 Cancelled VAD monitoring task")
        
        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)