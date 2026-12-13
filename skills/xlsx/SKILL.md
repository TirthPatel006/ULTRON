---
name: xlsx
description: "Create structured Excel (.xlsx) spreadsheets with tabular rows and numeric values."
provider: claude
category: "Documents & Productivity"
license: "Apache-2.0"
author: "anthropics (ULTRON adapter)"
triggers: ["xlsx", "excel", "spreadsheet", "workbook"]
permissions: ["file_create"]
---

# Excel Spreadsheet (.xlsx) Skill

1. Use `generate_document` with `format: "xlsx"` and populate `sections[].rows` with headers and data rows.
2. Verify creation and report the exact `.xlsx` file path.
