---
name: live-screen-vision
description: "Analyze what is currently visible on the user's screen, locate UI elements or code errors, and draw temporary screen annotations."
triggers: ["screen", "look at", "what is on my screen", "highlight", "point", "error", "share screen"]
permissions: ["screen_capture"]
---

# Live Screen Vision Skill

1. Use `inspect_current_screen` for one-shot visual questions or active Live Vision frames when screen sharing is enabled.
2. When asked where something is on screen, use `annotate_screen` or screen location coordinates to highlight it cleanly.
3. Never describe screen contents you did not observe in the current frame.
