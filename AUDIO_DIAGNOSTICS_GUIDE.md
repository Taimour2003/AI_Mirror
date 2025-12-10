# Audio Diagnostics Guide - Video Call

## How to Test Audio Flow

### Step 1: Open Browser Console
1. Start the video call at `http://localhost:3000/video-call`
2. Open browser DevTools (F12)
3. Go to Console tab

### Step 2: Check Voice Detection (Frontend)

**Look for these logs when you speak:**

```
🎤 AUDIO TRACK DIAGNOSTICS:
  - Enabled: true
  - Muted: false
  - ReadyState: live
  - Sample Rate: 48000 Hz
  - Channel Count: 1
  - Echo Cancellation: true
  - Noise Suppression: true
  - Auto Gain Control: true
```

**Expected every 2 seconds while speaking:**
```
🔊 AUDIO LEVEL: 45 (Voice detected!)
```

**If silent:**
```
🔇 AUDIO LEVEL: 2 (Silent/No voice)
```

### ✅ Verification Checklist #1: Voice Reaching Frontend

- [ ] Audio track enabled: `true`
- [ ] Audio track not muted: `false`
- [ ] Audio track ready state: `live`
- [ ] Audio levels increase when speaking (> 10)
- [ ] Audio levels drop when silent (< 5)

**If audio levels don't change when speaking:** Microphone permission issue or wrong input device selected

---

### Step 3: Check Audio Format Sent to Backend

**After WebRTC connection established, look for:**

```
✅ WebRTC CONNECTED - Audio should be flowing to backend
🎤 Audio sender active:
  - Track enabled: true
  - Track muted: false
  - Track ready: live
```

**Every 5 seconds, check:**
```
📊 AUDIO SENDING STATUS:
  ✓ Packets sent: 1542
  ✓ Bytes sent: 245678
  ✓ Timestamp: 2:30:45 PM
  ✅ AUDIO IS BEING SENT TO BACKEND
```

### ✅ Verification Checklist #2: Correct Format to Backend

- [ ] WebRTC connection state: `connected`
- [ ] Audio sender track enabled: `true`
- [ ] Packets sent increasing over time
- [ ] Bytes sent increasing over time
- [ ] Sample rate: 48000 Hz (as configured)
- [ ] Channel count: 1 (mono)
- [ ] Echo cancellation: enabled
- [ ] Noise suppression: enabled

**If packets/bytes not increasing:** WebRTC connection issue - check backend logs

---

## Backend Verification (Python Terminal)

**When audio arrives at backend, you should see:**

```
🎉 FIRST AUDIO FRAME RECEIVED! Starting buffer...
📊 Buffered 200 audio frames (Buffer size: 200, is_processing: False)
⚡ Triggering REAL-TIME audio processing with 30 frames
🚀 Starting processing task...
📤 Sent processing_start indicator to frontend
✅ Encoded 30/30 frames successfully
⚡ Audio captured: 0.6s, 30 frames
```

### ✅ Verification Checklist #3: Backend Receiving Audio

- [ ] First frame received message appears
- [ ] Frame count increasing (200, 400, 600...)
- [ ] Processing triggered every ~0.6s (30 frames)
- [ ] Audio encoding successful
- [ ] No "MediaStreamError" or crashes

---

## Troubleshooting

### Issue 1: No audio levels change when speaking
**Cause:** Microphone not working or wrong device selected
**Fix:** 
- Check browser mic permissions
- Test mic in system settings
- Select correct input device in browser

### Issue 2: Audio levels work but packets not sent
**Cause:** WebRTC connection failed
**Fix:**
- Check backend is running on port 8000
- Check WebSocket connection: `ws://127.0.0.1:8000/ws/signalling/`
- Look for ICE connection state: should be `connected` or `completed`

### Issue 3: Packets sent but backend not receiving
**Cause:** Audio format mismatch or backend processing issue
**Fix:**
- Verify backend logs show "FIRST AUDIO FRAME RECEIVED"
- Check backend requirements.txt has aiortc, av installed
- Restart backend server

### Issue 4: Backend receives but processing fails
**Cause:** Audio encoding or STT issue
**Fix:**
- Check Google Speech API is accessible
- Verify audio duration > 0.3s
- Check for encoding errors in backend logs

---

## Expected Normal Flow

```
FRONTEND:
1. 🎤 Audio track initialized (48kHz, mono, echo cancellation)
2. 🔊 Audio levels detected (15-50 when speaking)
3. ✅ WebRTC connected
4. 📊 Packets/bytes increasing
   ↓
BACKEND:
5. 🎉 First audio frame received
6. 📊 Buffer filling (30 frames)
7. ⚡ Processing triggered
8. ✅ Audio encoded to WAV
9. 📝 Speech recognized
10. 🎭 Sentiment analyzed
11. 📤 Transcript sent to frontend
```

---

## Quick Diagnostic Commands

### Test Microphone in Browser Console:
```javascript
navigator.mediaDevices.getUserMedia({ audio: true })
  .then(stream => {
    console.log("✅ Mic access granted");
    const audioTrack = stream.getAudioTracks()[0];
    console.log("Settings:", audioTrack.getSettings());
    stream.getTracks().forEach(t => t.stop());
  })
  .catch(err => console.error("❌ Mic error:", err));
```

### Check WebRTC Stats Manually:
```javascript
// Run in console after video call starts
const pc = pcRef.current;
const sender = pc.getSenders().find(s => s.track?.kind === 'audio');
sender.getStats().then(stats => {
  stats.forEach(report => {
    if (report.type === 'outbound-rtp') {
      console.log("Packets:", report.packetsSent);
      console.log("Bytes:", report.bytesSent);
    }
  });
});
```
