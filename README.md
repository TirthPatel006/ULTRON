<p align="center">
  <img src="assets/branding/ultron-logo.png" alt="ULTRON Logo" width="140" />
</p>

<h1 align="center">ULTRON</h1>

<p align="center">
  <em>Your desktop. Your intelligence. Your ULTRON.</em><br/>
  <strong>Desktop-Native Ambient AI Companion for Windows</strong><br/>
  Powered by Gemini Live, cloud AI providers, screen intelligence, and permission-controlled desktop automation.
</p>

---

## Overview

ULTRON is a voice-first, multimodal desktop companion for Windows. Instead of living inside a conventional chatbot dashboard, ULTRON appears as a transparent, click-through **crimson LED pixel companion** directly over your active workspace (Brave, VS Code, Notepad, Calculator, File Explorer, or any Windows app).

## Key Features

- **Floating Crimson LED Companion**: Procedural 3D Bayer-dithered particle orb with 13 runtime states, 5-band audio reactivity, smooth shape morphing, center-monitor summoning, manual dragging, and synchronized Web Audio sound effects.
- **Real-Time Voice & Live Subtitles**: Bidirectional Gemini Live conversations with all 30 documented native Gemini voices (`Charon` default), natural barge-in interruption, cached `"Hello, welcome boss."` wake-up greeting, and live streaming `YOU` / `ULTRON` transcripts above the orb.
- **Adaptive Long-Form Intelligence**: Automatically scales output token budgets (1,024 to 32,768 tokens) with bounded continuation and clipboard-backed insertion for complete essays, reports, and multi-function programs.
- **Screen Intelligence & Desktop Annotations**: Captures the active monitor/window on demand (or streams live frames during authorized screen sharing), explains visible code/errors, and draws temporary red/ice-blue highlights directly over Windows applications.
- **Dynamic Windows App Discovery & Automation**: Discovers installed apps from Start Menu shortcuts, App Paths registry, Microsoft Store/UWP (`Get-StartApps`), and `PATH` without a hardcoded allowlist.
- **Persistent Permissions & Second Brain**: Centralized 24-capability `PermissionManager` (no repeated prompts for routine authorized actions), SQLite FTS5 memory/notes, scheduled reminders, and MCP server integration.

## Supported Platforms & Hardware

| Component | Requirement / Status |
| :--- | :--- |
| **Operating System** | **Windows 11 x64** (packaged startup verified) / **Windows 10 (1809+) x64** (intended compatibility, pending clean-environment testing) |
| **ARM64** | Not currently verified or released |
| **Processor** | Intel or AMD x64 (4+ cores recommended) |
| **Memory** | 8 GB RAM minimum (16 GB recommended) |
| **Graphics** | Integrated graphics or dedicated GPU (no NVIDIA GPU required for core features) |

## Installation (Standalone Windows Users)

End users do **not** need Node.js, pnpm, Python, Git, or Visual Studio Build Tools.

1. Download `ULTRON-Setup-1.0.0-beta.1-x64.exe` (or `ULTRON-Portable-1.0.0-beta.1-x64.exe`) from [GitHub Releases](https://github.com/TirthPatel006/ULTRON/releases/tag/v1.0.0-beta.1).
2. Run the installer. *(Note: The current beta installer is unsigned, so Windows SmartScreen may display a standard unknown-publisher prompt.)*
3. Complete the first-run onboarding wizard: enter your own **Gemini API key** (stored encrypted via Windows DPAPI `safeStorage`), pick your native voice, and configure routine permissions.

## Global Keyboard Shortcuts

| Action | Default Shortcut |
| :--- | :--- |
| **Talk to ULTRON (Toggle Mic)** | `Ctrl + Alt + Space` |
| **Type to ULTRON (Quick Input)** | `Ctrl + Shift + Space` |
| **Summon Companion Beside Cursor** | `Ctrl + Alt + U` |
| **Show / Hide Companion** | `Ctrl + Shift + U` |
| **Analyze Current Screen** | `Ctrl + Shift + S` |
| **Highlight Screen Target** | `Ctrl + Shift + A` |
| **Emergency Stop** | `Ctrl + Alt + Escape` |

## Privacy & Security

- Your API keys are encrypted locally using Electron `safeStorage` and never leave your machine except when authenticating directly with your chosen cloud provider.
- Screen captures require authorization and respect your **Excluded Applications** privacy list.
- Destructive operations (closing windows, copying files, MCP tool calls) always require explicit confirmation.
- See [SECURITY.md](SECURITY.md) for full details.

## Development & Build Instructions

```bash
pnpm install
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

To package the Windows x64 installer locally:

```bash
pnpm exec electron-builder --win nsis portable --x64 --config.npmRebuild=false
```

## Known Limitations

- Installers are currently **unsigned** (Windows SmartScreen may warn on first launch).
- Windows 11 ARM64 is not verified.
- Optional local RVC voice conversion requires a user-supplied `.pth` model and Python runtime; native Gemini voices work out of the box with zero Python dependencies.

## License & Third-Party Notices

Licensed under the [MIT License](LICENSE). Copyright (c) 2026 Tirth Patel.

ULTRON is an independent project and is not affiliated with Marvel, Google, or the original Jarvis project.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for bundled font licenses (SIL OFL 1.1) and dependency attributions.
