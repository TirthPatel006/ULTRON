---
name: gemini-api-dev
description: "Build applications using the official @google/genai / google-genai SDK and current Gemini models."
provider: gemini
category: "AI Development"
license: "Apache-2.0"
author: "google-gemini (ULTRON adapter)"
triggers: ["gemini api", "genai", "gemini sdk", "gemini live api"]
permissions: ["file_read", "file_create"]
---

# Gemini API & Live API Development Skill

1. Always use the current official `@google/genai` (TypeScript/JS) or `google-genai` (Python) SDK.
2. Never hardcode deprecated `google-generativeai` or `gemini-1.0` / `gemini-1.5` models unless explicitly requested.
3. Use `bidiGenerateContent` / Live WebSocket sessions for real-time audio/video streaming models (`gemini-3.1-flash-live-preview`).
