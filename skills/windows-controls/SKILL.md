---
name: windows-controls
description: "Control native Windows system settings: volume, brightness, mute, lock screen, power plan, and OS diagnostics."
triggers: ["volume", "brightness", "mute", "unmute", "battery", "wifi", "bluetooth", "lock", "screenshot"]
permissions: ["os_control"]
---

# Windows System Controls Skill

1. Use the `os_*` tool family (`os_set_volume`, `os_set_brightness`, `os_system_info`, `os_list_windows`, etc.) for native Windows controls.
2. Always report the actual verified system state returned by the tool.
3. Confirm destructive or security-sensitive actions (lock, sleep, shutdown) unless explicitly authorized.
