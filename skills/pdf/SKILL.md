---
name: pdf
description: "Create valid, structured PDF documents saved to an authorized user folder."
provider: claude
category: "Documents & Productivity"
license: "Apache-2.0"
author: "anthropics (ULTRON adapter)"
triggers: ["pdf", "create pdf", "save pdf", "export pdf"]
permissions: ["file_create"]
---

# PDF Document Skill

1. Use `generate_document` with `format: "pdf"`, clear `title`, `subtitle`, and structured `sections`.
2. Save inside an authorized folder such as `Documents` or `Downloads`.
3. Confirm the file exists (`verified: true`) and report the exact saved path.
