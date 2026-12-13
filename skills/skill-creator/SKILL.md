---
name: skill-creator
description: "Design and author modular Agent Skills in SKILL.md format with clear triggers, permissions, and concise instructions."
triggers: ["create skill", "new skill", "skill.md", "agent skill"]
permissions: ["filesystem"]
---

# Skill Creator Guide

1. Keep `SKILL.md` concise with YAML frontmatter (`name`, `description`, `triggers`, `permissions`).
2. Focus instructions on repeatable workflows and tool selection rules rather than generic prose.
3. Save custom skills under the user skills directory so ULTRON loads them cleanly.
