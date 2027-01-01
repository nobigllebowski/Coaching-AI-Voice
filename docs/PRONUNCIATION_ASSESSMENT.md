# Pronunciation Assessment: Safe Implementation Plan

## Current behavior

- The browser captures mono microphone audio and resamples it to 16 kHz PCM16.
- The same PCM chunks are sent to the existing Gemini Live WebSocket for the live conversation.
- Post-session analysis receives transcript text only.
- No microphone audio is currently persisted or retained for post-session analysis.
- The profile field `storeAudioRecordings` is currently unavailable in the UI and must not be treated as consent for temporary pronunciation analysis.

## Design constraints

1. Keep the existing Gemini Live WebSocket transport, model, reconnect logic, and conversation lifecycle unchanged.
2. Do not store raw audio in Firestore, browser storage, logs, analytics, or application files.
3. Require a separate, explicit opt-in for *temporary pronunciation analysis*. This consent is distinct from transcript saving and from long-term audio recording.
4. Capture only in a bounded in-memory buffer. Initial product limit: up to 30 seconds of learner speech per session, not 30 seconds of wall-clock session time. Stop accepting chunks at the limit and show that the sample is capped.
5. Capture only while the existing local VAD considers the learner to be speaking; do not intentionally capture coach-only playback. Echo cancellation is enabled today, but microphone bleed-through must still be treated as a limitation.
6. Clear buffers on session end, cancellation, language switch, page hide, microphone failure, and component unmount. If upload or analysis fails, clear the buffer as well.
7. Upload only after the user ends the session and confirms analysis. Use the existing Firebase-authenticated server, a strict request-size limit, and a dedicated endpoint. Never send audio to a public URL or expose the Gemini API key to the browser.
8. Do not silently retry audio uploads or retain samples for later sessions.
9. Make the consent state and the action to analyze visible and reversible. Explain that audio is sent to Google's Gemini service for analysis and is not saved by this application.

## Assessment scope and wording

Gemini audio understanding supports audio input and can produce text analysis, but the API documentation does not define a calibrated English-as-a-foreign-language pronunciation score or guarantee phoneme-level diagnosis.

The first release should therefore provide cautious, qualitative observations only:
- intelligibility / clarity where the clip provides enough evidence;
- possible word-level pronunciation issues, clearly marked as suggestions;
- stress, rhythm, and intonation observations only when the audio supports them;
- one short practice recommendation.

Do not claim accent elimination, native-likeness, exact phoneme accuracy, or a validated numeric pronunciation score. If the model cannot confidently identify an issue, it must say so. Transcript-only analysis must continue to exclude pronunciation judgments.

## Proposed flow

1. User explicitly enables temporary pronunciation analysis in settings.
2. The session hook copies eligible 16 kHz PCM16 chunks into a bounded RAM-only collector while learner speech is detected.
3. The normal Live WebSocket send continues exactly as before.
4. At session end, the UI explains the sample duration and asks for confirmation before upload.
5. The browser sends the audio bytes to a Firebase-authenticated endpoint with an explicit consent flag and strict byte/duration limits.
6. The server validates authentication, content type, duration, sample rate, and size; calls a supported Gemini audio-understanding model; validates a structured response; returns qualitative feedback.
7. The server discards the request bytes after processing. No audio is written to disk, Firestore, or logs.
8. The browser clears its buffer whether the request succeeds, fails, or is cancelled.

## Required tests before enabling the feature

- Opt-out means zero capture and zero audio upload.
- Consent is independent of transcript-saving preferences.
- Buffer duration and byte limits are enforced, including across many small chunks.
- Audio collection does not alter the bytes sent to Gemini Live.
- Only learner-speech windows are captured; coach-only intervals are excluded.
- Buffers are cleared on every teardown path, including iOS page lifecycle events.
- Unauthorized, oversized, malformed, wrong-rate, and over-duration requests are rejected.
- Raw audio never appears in logs, Firestore writes, local storage, or session summaries.
- Invalid model output is rejected and never updates pronunciation skills.
- No numeric pronunciation score is persisted until independently validated against a suitable assessment methodology.

## API references reviewed

- Gemini API audio understanding: https://ai.google.dev/gemini-api/docs/audio
- Gemini API files / audio input: https://ai.google.dev/api/files
- Google Cloud Gemini audio understanding and supported audio formats: https://docs.cloud.google.com/gemini/platform/models/capabilities/audio-understanding

These APIs establish that audio can be provided to Gemini for understanding; they do not establish that its output is a standardized pronunciation assessment.
