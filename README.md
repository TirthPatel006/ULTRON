<p align="center">
  <img src="assets/branding/ultron-logo.png" alt="ULTRON Official Logo" width="128" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="assets/readme/ultron-animation.gif" alt="ULTRON Crimson LED Particle Companion" width="128" />
</p>

<p align="center">
  <a href="https://github.com/TirthPatel006/ULTRON">
    <img src="assets/readme/ultron-banner.svg" alt="U L T R O N — Your desktop. Your intelligence. Your ULTRON." width="840" />
  </a>
</p>

<p align="center">
  <strong>U L T R O N &nbsp; 1 . 1</strong> — <em>See. Understand. Think. Act.</em>
</p>
<p align="center">
  <sub>ULTRON 1.1 — The Agentic Intelligence Update (<code>v1.1.0-beta.6</code>)</sub>
</p>

<p align="center">
  <a href="https://github.com/TirthPatel006/ULTRON/releases/tag/v1.1.0-beta.6">
    <img src="https://img.shields.io/github/v/release/TirthPatel006/ULTRON?include_prereleases&label=Release&color=FF334F&labelColor=100609&style=flat-square" alt="Release Version" />
  </a>
  <a href="https://github.com/TirthPatel006/ULTRON/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/TirthPatel006/ULTRON/ci.yml?branch=main&label=CI&color=FF334F&labelColor=100609&style=flat-square" alt="CI Status" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/github/license/TirthPatel006/ULTRON?label=License&color=FF334F&labelColor=100609&style=flat-square" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%20x64-FF334F?labelColor=100609&style=flat-square" alt="Windows x64" />
  <a href="https://github.com/TirthPatel006/ULTRON/releases">
    <img src="https://img.shields.io/github/downloads/TirthPatel006/ULTRON/total?label=Downloads&color=8DEBFF&labelColor=100609&style=flat-square" alt="GitHub Downloads" />
  </a>
  <a href="https://github.com/TirthPatel006/ULTRON/stargazers">
    <img src="https://img.shields.io/github/stars/TirthPatel006/ULTRON?label=Stars&color=8DEBFF&labelColor=100609&style=flat-square" alt="GitHub Stars" />
  </a>
  <img src="https://img.shields.io/badge/TypeScript-5.9-8DEBFF?labelColor=100609&style=flat-square" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Electron-39-8DEBFF?labelColor=100609&style=flat-square" alt="Electron" />
  <img src="https://img.shields.io/badge/AI-Gemini%20Live-FF334F?labelColor=100609&style=flat-square" alt="Gemini Live" />
</p>

---

## Quick Install — Windows CMD

Install and launch ULTRON directly from Windows Command Prompt without needing a GitHub account, GitHub CLI, Node.js, Python, or pnpm:

1. Press **`Win + R`**.
2. Type **`cmd`** and press **Enter**.
3. Copy and paste either command below.

### Option A: Windows Installer (Recommended)

```cmd
curl.exe -fL "https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0-beta.6/ULTRON-Setup-1.1.0-beta.6-x64.exe" -o "%TEMP%\ULTRON-Setup.exe" && start "" "%TEMP%\ULTRON-Setup.exe"
```

This command downloads the official `ULTRON-Setup-1.1.0-beta.6-x64.exe` installer to your `%TEMP%` folder and launches it automatically once the download completes.

### Option B: Portable Edition (No Installation Required)

```cmd
curl.exe -fL "https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0-beta.6/ULTRON-Portable-1.1.0-beta.6-x64.exe" -o "%USERPROFILE%\Downloads\ULTRON-Portable.exe" && start "" "%USERPROFILE%\Downloads\ULTRON-Portable.exe"
```

The portable edition runs directly from your `Downloads` folder without modifying Start Menu shortcuts or running a traditional installer.

### Option C: Windows Package Manager (WinGet — Pending)

```cmd
winget install --id TirthPatel.ULTRON --exact
```

> **Status:** Initial WinGet submission (`microsoft/winget-pkgs#503535`) is currently open/pending review. Until merged, use Option A (Installer) or Option B (Portable) above.

> **Upgrading from `v1.0.0-beta.1`:** `v1.0.0-beta.1` only included manual update checking, so perform a one-time manual install of `v1.1.0-beta.6` (your existing `userData`, encrypted API credentials, SQLite memories, notes, and settings are preserved and migrated automatically). Future releases support automatic detection, downloading, backup, and installation directly inside ULTRON.

---

## Standard Downloads

| Artifact | Description | Direct Link |
| :--- | :--- | :--- |
| **Windows x64 Installer** | Full NSIS installer (`ULTRON-Setup-1.1.0-beta.6-x64.exe`, ~112 MB) | [Download Installer](https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0-beta.6/ULTRON-Setup-1.1.0-beta.6-x64.exe) |
| **Windows x64 Portable** | Standalone executable (`ULTRON-Portable-1.1.0-beta.6-x64.exe`, ~99 MB) | [Download Portable](https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0-beta.6/ULTRON-Portable-1.1.0-beta.6-x64.exe) |
| **SHA256 Checksums** | Official release hash manifest (`SHA256SUMS.txt`) | [View SHA256SUMS.txt](https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0-beta.6/SHA256SUMS.txt) |
| **All Releases** | Full release notes and version archive | [GitHub Releases](https://github.com/TirthPatel006/ULTRON/releases/tag/v1.1.0-beta.6) |

### Verify Download Checksum (Optional)

Before running the downloaded binary, you can verify its SHA256 hash in CMD and compare it with the official [SHA256SUMS.txt](https://github.com/TirthPatel006/ULTRON/releases/download/v1.1.0-beta.6/SHA256SUMS.txt):

```cmd
certutil -hashfile "%TEMP%\ULTRON-Setup.exe" SHA256
```

> **Note:** The current `v1.1.0-beta.6` executables are **unsigned**, so Windows SmartScreen may display an *Unknown publisher* prompt on first launch. Always verify the SHA256 checksum if you are unsure.

---

## Application Demonstration

<p align="center">
  <img src="assets/readme/ultron-demo.gif" alt="ULTRON Floating Companion and Live Transcription Demonstration" width="460" />
</p>

ULTRON lives directly above your active Windows applications (Brave, VS Code, Notepad, Calculator, File Explorer) as a transparent, click-through **crimson LED pixel companion** with real-time `YOU` and `ULTRON` transcripts floating directly above the orb.

---

## Feature Overview

- **Dual 2D Pixel & 3D Classic Companion**: Switch between the pure **2D Pixel Orb** and the original **3D Classic LED Orb** across 14 runtime states, 5-band audio reactivity, full-desktop corner dragging, click-to-listen voice activation, and theme-synced `"Ask ULTRON..."` floating input.
- **Minimal 11-Section UI & Global Theme Engine**: Streamlined borderless sidebar (`Crimson`, `Ice Blue`, `Electric Blue`, `Purple`, `Emerald`, `Gold`, `White`, and custom HEX) with live synchronization across Settings, the companion orb, floating input, and chamfered 8s clockwise white-beam transcript HUD.
- **Real-Time Voice & Live Subtitles**: Bidirectional Gemini Live conversations with all 30 documented native Gemini voices (`Charon` default), natural barge-in interruption, cached `"Hello, welcome boss."` wake-up greeting, and live streaming `YOU` / `ULTRON` transcripts above the orb.
- **Real Computer Use & Windows Automation**: Windows UI Automation element inspection/invocation + DPI-aware mouse clicks (left/right/middle/double), drag-and-drop, vertical/horizontal scrolling, hotkeys, graceful window closing with unsaved-work protection, and dynamic Windows app discovery.
- **Native Document Generation & Direct Writing**: Generates verified **PDF**, **DOCX**, **XLSX**, and **PPTX** files directly, and streams complete long-form essays, reports, and code directly into Notepad, Microsoft Word, or VS Code.
- **Universal Cross-Provider Agent Skills (`SKILL.md`)**: Supports open-standard `SKILL.md` skills from Gemini, Claude, OpenAI Codex, Community (`geminiskill.org` / `agentskills/agentskills`), local folders, and custom skill creation with progressive disclosure and untrusted-script gating.
- **Continuous Live Vision & Screen Annotations**: Captures active displays/windows on demand or streams adaptive live frames into Gemini Live while respecting `excludedApps`, and draws temporary HUD highlights over Windows applications.
- **Adaptive Hardware Acceleration & Automatic Updater**: Hardware diagnostics and performance modes (`Auto`, `Battery Saver`, `Balanced`, `High Performance`, `CPU Only`), plus automatic GitHub Releases update detection, SHA256 verification, pre-update encrypted backup, and versioned SQLite/config migrations.

---

## System Requirements

| Component | Requirement / Status |
| :--- | :--- |
| **Windows 11 x64** | Packaged startup verified |
| **Windows 10 (1809+) x64** | Intended compatibility (pending clean-environment testing) |
| **Windows ARM64** | Not currently verified or released |
| **Processor** | Intel or AMD x64 (4+ cores recommended) |
| **Memory** | 8 GB RAM minimum (16 GB recommended) |
| **Graphics** | Integrated graphics or dedicated GPU (no NVIDIA GPU required for core features) |
| **Runtime Dependencies** | None for end users (no Node.js, pnpm, Python, CUDA, or local LLMs required for core functionality) |

---

## Gemini API Configuration

1. Launch ULTRON and complete the onboarding wizard (no settings window stays open afterward during normal use).
2. Paste your own **Gemini API key** from Google AI Studio. Keys are encrypted locally using Electron `safeStorage` (Windows DPAPI) and are never distributed with the application.
3. Choose your preferred native Gemini voice (all 30 voices supported, `Charon` default) and configure routine permissions.
4. Summon ULTRON anytime with `Ctrl + Alt + U` or toggle voice with `Ctrl + Alt + Space`.

---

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

---

## Architecture

ULTRON is structured around seven cooperating subsystems backed by a persistent background runtime (`voice-worker` + Electron main process) independent of the Settings panel:

| Subsystem | Responsibility |
| :--- | :--- |
| **BRAIN** | Gemini Live bidirectional sessions, long-form text generation routing, and tool orchestration |
| **MEMORY** | Persistent SQLite FTS5 knowledge store, conversation history, and Markdown export |
| **HANDS** | Dynamic Windows app discovery, UI automation, file edits, and MCP tool execution |
| **VOICE** | Background mic streaming, 5-band audio analysis, native Gemini voices, and optional RVC |
| **PRESENCE** | Transparent floating LED companion, live transcript bubble, desktop annotations, and tray |
| **SOUND** | Procedural Web Audio sound effects synchronized with materialization and runtime states |
| **SECURITY** | Windows DPAPI `safeStorage` credential encryption, 24-capability `PermissionManager`, and redaction |

---

## Privacy and Security

- API credentials are encrypted locally via Electron `safeStorage` and sent only to your selected cloud AI provider.
- Screen captures require authorization and respect your **Excluded Applications** privacy list.
- Destructive operations (closing windows, file copies, MCP tool calls) always require explicit user confirmation.
- See [SECURITY.md](SECURITY.md) for vulnerability reporting and full security details.

---

## Development Setup

```bash
git clone https://github.com/TirthPatel006/ULTRON.git
cd ULTRON
pnpm install
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

To package the Windows x64 installer and portable executable locally:

```bash
pnpm exec electron-builder --win nsis portable --x64 --publish never
```

---

## Known Limitations

- **Unsigned executables:** Windows SmartScreen may warn on first launch of `ULTRON-Setup-1.1.0-beta.6-x64.exe` or `ULTRON-Portable-1.1.0-beta.6-x64.exe`.
- **Windows 10 & ARM64:** Windows 10 x64 compatibility is intended but pending clean-environment verification; Windows ARM64 is not released.
- **Cloud requirement:** Requires an active internet connection and a user-supplied Gemini API key.
- **Optional RVC:** Local RVC voice conversion requires a user-supplied `.pth` model and Python runtime; native Gemini voices work out of the box.

---

## Roadmap

- Clean-environment Windows 10 x64 verification and code signing for installers.
- Expanded live screen-sharing controls and multi-step UI automation benchmarks.
- Additional community-contributed MCP tool integrations.

---

## Contributions

Contributions, bug reports, and feature requests are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, or submit an issue via [GitHub Issues](https://github.com/TirthPatel006/ULTRON/issues).

---

## MIT License and Acknowledgements

Licensed under the [MIT License](LICENSE). Copyright (c) 2026 Tirth Patel.

ULTRON is an independent project and is not affiliated with Marvel, Google, or the original Jarvis project.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for bundled font licenses (SIL OFL 1.1) and dependency attributions.
