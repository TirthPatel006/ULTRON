---
name: pptx
description: "Generate multi-slide PowerPoint (.pptx) presentations with structured slide titles and bullets."
provider: claude
category: "Documents & Productivity"
license: "Apache-2.0"
author: "anthropics (ULTRON adapter)"
triggers: ["pptx", "powerpoint", "presentation", "slides", "deck"]
permissions: ["file_create"]
---

# PowerPoint Presentation (.pptx) Skill

1. Use `generate_document` with `format: "pptx"` and provide one section per slide (`heading`, `bullets`, or `body`).
2. Verify `verified: true` and open the file with `desktop_open_path` if requested.
