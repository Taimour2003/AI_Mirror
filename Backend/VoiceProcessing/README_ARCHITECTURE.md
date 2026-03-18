# Voice Call Consumer - Modular Architecture

This document describes the refactored voice call consumer module with separated concerns following Django/DRF best practices.

## Architecture Overview

The voice call consumer has been refactored into separate modules for better maintainability and testability:

```
voiceProcessing/
├── consumers/
│   └── voice_call_consumer.py      # WebSocket consumer (orchestration)
├── views.py                         # REST API views
├── urls.py                          # URL routing
├── services/
│   └── voice_call_services.py      # Business logic services
├── serializers/
│   └── voice_call_serializers.py   # Data serialization/validation
├── validators/
│   └── voice_call_validators.py    # Input validation
├── utils/
│   └── voice_call_utils.py         # Utility functions
└── permissions/
    └── voice_call_permissions.py   # Authentication & authorization
```

## Module Responsibilities

### 1. Consumer (`consumers/voice_call_consumer.py`)

**Role**: WebSocket connection handler and orchestrator

- Manages WebSocket lifecycle (connect, receive, disconnect)
- Orchestrates the audio processing pipeline
- Delegates business logic to services
- Uses serializers for message formatting
- Implements voice activity detection (VAD)

**Key Methods**:

- `connect()` - Handle connection with permission checks
- `receive()` - Process incoming messages
- `monitor_silence()` - Voice activity detection
- `process_audio_for_ai()` - Orchestrate pipeline

### 2. Services (`services/voice_call_services.py`)

**Role**: Business logic and external API integrations

**Classes**:

- `SpeechToTextService` - Whisper API integration for STT
- `LLMService` - GPT API integration for response generation
- `TextToSpeechService` - OpenAI TTS API integration
- `VoiceEmotionService` - Audio emotion analysis
- `VoiceCallPipelineService` - Orchestrates complete pipeline

**Features**:

- Handles all OpenAI API calls
- Audio preprocessing for STT
- Conversation history management
- Error handling and fallbacks

### 3. Serializers (`serializers/voice_call_serializers.py`)

**Role**: Message structure and data serialization

**Classes**:

- `AudioDataSerializer` - Validates incoming audio data
- `VideoFrameSerializer` - Validates video frames
- `TranscriptSerializer` - Formats transcript messages
- `VoiceEmotionSerializer` - Formats emotion data
- `AudioReceivedSerializer` - Formats acknowledgments
- `TTSAudioSerializer` - Formats TTS audio messages
- `AIResponseSerializer` - Formats AI response messages

**Benefits**:

- Consistent message format
- Type safety and validation
- Easy to modify message structure

### 4. Validators (`validators/voice_call_validators.py`)

**Role**: Input validation and data integrity

**Classes**:

- `AudioValidator` - Audio data validation
  - Base64 encoding validation
  - Duration checks
  - MP3 header validation
- `MessageValidator` - WebSocket message validation
- `TranscriptValidator` - Transcript validation
- `ConversationValidator` - Conversation history validation

**Features**:

- Pre-processing validation
- Security checks
- Data integrity verification

### 5. Utils (`utils/voice_call_utils.py`)

**Role**: Helper functions and utilities

**Classes**:

- `AudioProcessor` - Audio processing utilities
  - Chunk combination
  - Audio preprocessing
  - Duration calculation
  - Temp file management
- `BufferManager` - Audio buffer management
- `ConversationManager` - Conversation history utilities
- `TranscriptCleaner` - Transcript cleaning
- `TimingUtils` - Silence detection timing

**Benefits**:

- Reusable functions
- Simplified consumer code
- Easier testing

### 6. Permissions (`permissions/voice_call_permissions.py`)

**Role**: Authentication and authorization

**Classes**:

- `VoiceCallPermission` - Connection permission checks
  - User authentication
  - Room access control
  - User quota checks
- `VoiceCallRateLimiter` - Rate limiting functionality
- `VoiceCallSecurityValidator` - Security validation
  - Room name validation
  - Content sanitization
  - Malicious content detection

**Features**:

- Extensible permission system
- Rate limiting support
- Security validation

### 7. Views (`views.py`)

**Role**: REST API endpoints for voice call management

**Classes**:

- `VoiceCallRoomCreateView` - Create new voice call rooms
- `VoiceCallRoomJoinView` - Join existing rooms
- `VoiceCallRoomInfoView` - Get room information
- `VoiceCallHealthCheckView` - Service health monitoring
- `VoiceCallValidateMessageView` - Message validation
- `VoiceCallStatsView` - Usage statistics

**API Endpoints**:

- `POST /api/voice-call/rooms/create/` - Create room, get WebSocket URL
- `POST /api/voice-call/rooms/join/` - Join room, get connection info
- `GET /api/voice-call/rooms/{room_name}/info/` - Room information
- `GET /api/voice-call/health/` - Health check
- `POST /api/voice-call/validate-message/` - Validate message structure
- `GET /api/voice-call/stats/` - Usage statistics

**Features**:

- Room creation and management
- WebSocket URL generation
- Rate limiting integration
- Security validation
- Health monitoring
- Comprehensive error handling

**Integration**:

- Uses permissions for authorization
- Uses validators for input validation
- Uses serializers (indirectly) for consistent responses
- Provides entry point before WebSocket connection

## Data Flow

### REST API Flow (Room Creation)

```
Client → HTTP Request
    ↓
Views (room creation/join)
    ↓
Validators (input validation)
    ↓
Permissions (rate limiting, security)
    ↓
Response (with WebSocket URL)
    ↓
Client
```

### WebSocket Flow (Voice Processing)

```
Client → WebSocket
    ↓
Consumer (receive)
    ↓
Serializer (validate) → Validator
    ↓
Buffer Manager (store)
    ↓
VAD Monitor (silence detection)
    ↓
Pipeline Service
    ├─→ STT Service → Transcript
    ├─→ Emotion Service → Emotion Data
    ├─→ LLM Service → AI Response
    └─→ TTS Service → Audio
    ↓
Serializers (format)
    ↓
Consumer (send)
    ↓
Client
```

### Complete User Flow

```
1. Client calls REST API to create/join room
   ↓
2. Receives WebSocket URL and room info
   ↓
3. Client connects to WebSocket using URL
   ↓
4. Real-time audio processing begins
   ↓
5. Client receives transcripts and AI responses
```

## Benefits of Refactoring

### 1. **Separation of Concerns**

- Each module has a single, well-defined responsibility
- Easier to understand and maintain
- Cleaner code organization

### 2. **Testability**

- Services can be tested independently
- Mock external API calls easily
- Unit tests for validators and utils

### 3. **Reusability**

- Services can be used by other consumers
- Utils shared across modules
- Validators reusable for different endpoints

### 4. **Maintainability**

- Easier to locate and fix bugs
- Changes isolated to specific modules
- Better code documentation

### 5. **Scalability**

- Easy to add new features
- Can swap implementations (e.g., different STT providers)
- Support for multiple processing pipelines

### 6. **Security**

- Centralized permission checks
- Input validation before processing
- Rate limiting and quota management

## Usage Example

### REST API Usage

```python
# Create a room via REST API
import requests

# Step 1: Create a voice call room
response = requests.post(
    'http://localhost:8000/api/voice-call/rooms/create/',
    json={'user_id': 'user123'}
)
room_data = response.json()
print(f"Room created: {room_data['room_name']}")
print(f"WebSocket URL: {room_data['websocket_url']}")

# Step 2: Connect to WebSocket (client-side JavaScript)
# ws = new WebSocket(`ws://localhost:8000${room_data.websocket_url}`);
```

### WebSocket Consumer Usage

```python
# The consumer now uses the pipeline service
results = await self.pipeline_service.process_audio_pipeline(
    audio_chunks,
    self.conversation_history
)

# Results are properly formatted using serializers
if results["transcript"]:
    transcript_msg = TranscriptSerializer.serialize(
        text=results["transcript"],
        timestamp=asyncio.get_running_loop().time()
    )
    await self.send(text_data=json.dumps(transcript_msg))
```

### Complete Integration Example

```javascript
// Client-side complete flow
async function startVoiceCall() {
  // 1. Create room via REST API
  const response = await fetch("/api/voice-call/rooms/create/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: "user123" }),
  });

  const roomData = await response.json();

  // 2. Connect to WebSocket
  const wsUrl = `ws://localhost:8000${roomData.websocket_url}`;
  const socket = new WebSocket(wsUrl);

  socket.onopen = () => {
    console.log("Connected to voice call");
  };

  socket.onmessage = (event) => {
    const data = JSON.parse(event.data);
    handleMessage(data);
  };

  // 3. Send audio
  function sendAudio(audioBase64) {
    socket.send(
      JSON.stringify({
        type: "audio_data",
        audio: audioBase64,
        timestamp: Date.now(),
      }),
    );
  }
}
```

## Migration Notes

### Breaking Changes

- None - external API remains the same

### Internal Changes

- Removed methods from consumer: `_perform_stt`, `_generate_llm_response`, `_perform_tts`, `_analyze_voice_emotion`
- Moved to `VoiceCallPipelineService` which orchestrates all services
- All logic now properly separated into appropriate modules

## Future Enhancements

1. **Authentication**
   - Implement user authentication in permissions
   - Add JWT token validation
   - Room-based access control

2. **Caching**
   - Cache frequent LLM responses
   - Session-based conversation history storage

3. **Monitoring**
   - Add metrics collection
   - Performance tracking
   - Error rate monitoring

4. **Testing**
   - Unit tests for all services
   - Integration tests for pipeline
   - Mock external API calls

5. **Configuration**
   - Make API models configurable
   - Adjustable rate limits
   - Customizable prompts

## Dependencies

- `channels` - WebSocket support
- `openai` - OpenAI API integration
- `pydub` - Audio processing
- `asyncio` - Async operations
- Common modules from `common/` package

## Configuration

Constants are imported from `common.utils.constants`:

- `VAD_SILENCE_THRESHOLD_SECONDS` - Silence detection threshold
- `AUDIO_TARGET_DBFS` - Audio normalization target
- Audio silence detection parameters

Prompts from `common.utils.prompts`:

- `VOICE_CALL_SYSTEM_PROMPT` - LLM system prompt
- `STT_CONTEXT_PROMPT` - Whisper context prompt
