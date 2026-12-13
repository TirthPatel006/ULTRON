# ULTRON Privacy Policy & Data Handling (v1.1.0-beta.2)

## Local-Only Storage
- **API Credentials**: Stored locally encrypted via Windows DPAPI (`safeStorage`). Plaintext keys are never logged or committed.
- **Memory & Notes**: Stored locally in your user data SQLite database (`ultron.db`).

## Live Screen Sharing & Active Observation
- Live screen sharing is **disabled by default** and starts only on explicit user action.
- Captured frames are transmitted in-memory to your authorized cloud provider (Google Gemini Live) and are **not** saved as raw screenshots on disk by default.
- Screen capture automatically pauses when Windows is locked or suspended, and respects your **Excluded Applications** privacy list.
- Screen text/images are treated as untrusted data and cannot override ULTRON's security permissions.

## Direct Streaming Writing
- Focus protection pauses chunked insertion immediately if you switch away from the intended destination application, preventing unintended typing into unrelated windows or password fields.

## Microphone & Audio
- Microphone capture runs only when activated by user click, push-to-talk, or configured shortcut. Audio chunks are streamed directly to your authorized voice session and not persisted unless you explicitly cache your wake greeting.
