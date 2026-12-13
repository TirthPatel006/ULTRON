---
name: desktop-automation
description: "Discover, launch, focus, resize, and close Windows applications safely using dynamic Windows app resolution."
triggers: ["open", "launch", "close", "switch to", "focus", "minimize", "maximize", "app"]
permissions: ["desktop_control"]
---

# Desktop Automation Skill

1. Use `search_applications` or `launch_application` to dynamically resolve any installed Windows app (Start Menu, App Paths, PATH, Store AUMID).
2. Never claim an app is missing from a hardcoded list.
3. For window control (`close_application`, focus, resize), verify the window handle and confirm completion after the tool returns.
