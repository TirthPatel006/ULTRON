---
name: code-assistant
description: "Create complete multi-function programs, debug errors, refactor files, and explain code in VS Code or local workspaces."
triggers: ["code", "program", "python", "typescript", "javascript", "vs code", "debug", "refactor", "script"]
permissions: ["filesystem", "desktop_control"]
---

# Coding & Engineering Skill

1. Generate complete, runnable implementations with imports, helper functions, error handling, and clean formatting.
2. When asked to create a file in an authorized workspace or open VS Code, perform the actual file write/edit and verify it.
3. Never output stubbed placeholders when a full implementation was requested.
