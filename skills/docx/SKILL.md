---
name: docx
description: "Create formatted Word (.docx) reports, essays, and structured documents."
provider: claude
category: "Documents & Productivity"
license: "Apache-2.0"
author: "anthropics (ULTRON adapter)"
triggers: ["docx", "word document", "create word", "microsoft word"]
permissions: ["file_create", "desktop_control"]
---

# Word Document (.docx) Skill

1. Use `generate_document` with `format: "docx"` to produce a real OOXML `.docx` file directly.
2. If the user wants it opened in Word afterward, call `desktop_open_path` on the verified file path.
3. For typing directly into an already-open document window, use `direct_write_to_app`.
