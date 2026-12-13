# Changelog

## v1.1.0-beta.6 — ULTRON 1.1 — The Agentic Intelligence Update (2026-12-13)
*See. Understand. Think. Act.*

- **Real Computer Use & Native Document Generation**: Full Win32 + Windows UI Automation control (`desktop_click`, `desktop_drag_drop`, `desktop_scroll` vertical/horizontal, `desktop_hotkey`, `desktop_window_state`, `desktop_release_input`), DPI-aware coordinate mapping (`100%`–`200%` + multi-monitor + stale-frame rejection), and verified native `.pdf`, `.docx`, `.xlsx`, `.pptx` generation (`generate_document`).
- **Universal Cross-Provider Agent Skills (`SKILL.md`)**: Built-in, workspace (`.gemini`, `.claude`, `.codex`, `.agents`), local, GitHub, `geminiskill.org` directory, and custom skills with `All Skills` / `Gemini` / `Claude` / `OpenAI` / `Community` / `Custom` filters, compatibility classification, and untrusted-script gating.
- **Minimal 11-Section Sidebar, Dual 2D/3D Orb & Theme-Synced Floating Input**: Borderless 11-section navigation, WCAG-contrasted `--selected-text` / `--accent-ink` across all 7 themes + custom HEX, `2D PIXEL ORB` & `3D CLASSIC ORB` dual renderer, and live theme-synced `"Ask ULTRON..."` floating input.
- **Reliability, Dragging, Click-to-Listen & Staged Startup**: Fixed first-launch black screen (`show: false` until `ready-to-show` + ordered IPC registration), corner-to-corner visible-orb dragging, reliable `pointerup` click-to-listen, adaptive CPU/GPU hardware modes (`Auto`, `Battery Saver`, `Balanced`, `High Performance`, `CPU Only`), and staged startup.
- **Automatic Updater, Pre-Update Backup & Migrations**: GitHub Releases beta/stable update checks, SHA256 verification, pre-update encrypted credential & SQLite backups, direct `v1.0.0-beta.1` → `v1.1.0-beta.6` transactional migrations, and post-update validation.

## v1.1.0-beta.5 (2026-12-13)
- **Fixed Solid-Accent Selected Nav & Invisible Labels**: Fixed `.px::before` opaque background compositing (`linear-gradient(var(--fill), var(--fill)), var(--panel)`), set `.navItem.selected` text to `var(--ink)`, and widened `--side` from `148px` to `176px` so `Command Center` and `Conversations` never clip.
- **Fixed Red Sliders & Thin-Line Color Pickers**: Added full WebKit range slider track/thumb styling (`--slider-track`, `--slider-thumb`, `var(--accent-glow)`), removed hardcoded `#ff3656`/`#5d2633` rules from `.rvcSection`, and excluded `[type=color]`/`[type=range]` from text-input padding so color pickers render as crisp `44x32` swatches.
- **Global Theme Synchronization & Thin Scrollbars**: Synchronized `HeaderAvatar`, `CommandCenterPanel`, `VoicePanel`, `PermissionsPanel`, and `5px` theme-aware scrollbars (`--scrollbar-thumb`) across all 7 presets + Custom HEX without restarting.

## v1.1.0-beta.4 (2026-12-12)
- **Classic Beta 1 Orb Restoration**: Restored the exact `v1.0.0-beta.1` spherical Fibonacci LED particle renderer with its central eye/core ("Heart"), Bayer dithering, and original state animations (`classic-orb.js`), removing all alternative experimental appearances (`saturn`, `gyroscope`, `fusion`, `black_hole`, `solar`, `satellite`, `pulse`, `ultron_face`) with safe migration back to `'classic'`.
- **Global Dynamic Theme Engine & CSS Fix**: Added `src/theme.ts` (`Crimson`, `Ice Blue`, `Electric Blue`, `Purple`, `Emerald`, `Gold`, `White`, and Custom HEX) computing CSS custom properties across all screens, fixed black native `<select>` / `<option:checked>` styling in `src/style.css`, and simplified Appearance & Theme controls (`src/appearance-studio.tsx`).
- **Chamfered HUD Transcript Border & 8s Clockwise White Beam**: Implemented chamfered segmented border geometry with exterior HUD dots and a smooth 8-second clockwise `#FFFFFF` beam with theme-colored glow (`drawChamferedBeamBorderCanvas`).
- **Centralized ULTRON Identity**: Added `electron/identity.ts` distinguishing creator **Tirth Patel** from underlying cloud model providers (Google Gemini, OpenAI, Anthropic, etc.) across all live voice, chat, agent, and long-form sessions.

## v1.1.0-beta.3 (2026-12-12)
- **Fix Invisible Companion Orb**: Fixed `ReferenceError: LOGICAL is not defined` in `companion.js` that prevented `engine.renderFrame()` from executing, and added an independent Classic LED Orb fallback + sanitized render diagnostics (`companion:render-diag`).
- **Continuous Clockwise White Light Beam**: Replaced directional arrows on the transcript border with `drawWhiteBeamBorderCanvas` (thin dark crimson base + smooth `#FFFFFF` beam with fading trail rotating clockwise around the perimeter).
- **Eliminate Live Vision Startup Lag**: Removed synchronous `powershell.exe` active-window polling from `captureActiveDisplayFrame` (`nonBlocking: true` background refresh), added `liveState` (`starting`, `active`, `paused`) and real `startupLatencyMs` / `sourceEnumMs` / `encodeMs` telemetry.
- **Reliable Window Closing & Brave-to-Notepad Switching**: Upgraded `electron/automation.ts` `ResolveWindows` (exact + case-insensitive substring + process name), graceful `WM_CLOSE` (`PostMessage`) with `IsWindow` closure verification & unsaved-dialog protection, `AttachThreadInput` + `SetForegroundWindow`, and phased target preparation (`resolving_target` -> `launching_app` -> `waiting_for_window` -> `activating_target` -> `verifying_document` -> `streaming`) in `electron/direct-writing.ts`.
- **Command Center Runtime Diagnostics**: Added live companion renderer, live vision latency, active writing, foreground app, and last tool execution telemetry.

## v1.1.0-beta.2 (2026-12-12)
- **Permanent Cursor-Following Fix**: Removed `followTimer`/`cursorFollowing` and enforced a 6px drag threshold with `pointercancel`, `lostpointercapture`, `blur`, `hide`, and `Escape` drag cancellation (`createDragStateMachine`).
- **Continuous Live Vision & Active Observation**: Added `performance`/`balanced`/`high_detail` presets, perceptual delta/blank-frame suppression, bounded queue dropping stale frames, capture source selector (display/window/active window), `powerMonitor` lock/suspend auto-pause, and Active Observation history.
- **Direct Real-Time Streaming Writing**: Added `DirectWritingEngine` (`direct_write_to_app`) supporting `live_streaming`, `natural_typing`, `fast_writing`, and `complete_paste` with target-first preparation and automatic pause/resume on focus loss without duplicating chunks.
- **Native Windows OS Controls**: Added `WindowsControlService` with Windows Core Audio `IAudioEndpointVolume` master volume & mute, WMI hardware brightness (with graceful unsupported-monitor reporting), media playback keys, battery/network/system telemetry, window snapping, Windows Settings quick launch, and confirmation-gated power controls.
- **Next-Gen Appearance Engine & Appearance Studio**: Added 8 spherical LED appearances (`classic`, `saturn`, `gyroscope`, `fusion`, `black_hole`, `solar`, `satellite`, `pulse`) + animated `ultron_face` with expression states, 1–6 precessing orbital rings, 7 theme presets + custom HEX palette, optional auto activity switching, animated directional transcript borders, and Command Center UI.

## v1.0.0-beta.1 (2026-12-11)
- **Desktop-First Ambient Companion**: Transparent, click-through floating crimson LED particle orb with 13 states, 5-band audio reactivity, smooth shape morphing, center-monitor summoning (`Ctrl+Alt+U`), manual dragging, and synchronized Web Audio sound effects.
- **Real-Time Transcription & Wake-Up Greeting**: Live user (`YOU`) and assistant (`ULTRON`) streaming transcripts above the orb with cached `"Hello, welcome boss."` wake-up greeting in the selected native Gemini voice.
- **Persistent Background Voice Runtime**: Dedicated `voice-worker` background audio process independent of the Settings window.
- **Adaptive Long-Form Intelligence**: Automatic 1024–32768 token budgets, bounded `MAX_TOKENS` continuation, `generate_long_form_content` tool for Gemini Live, and clipboard-backed long-text insertion.
- **Screen Intelligence & Desktop Annotations**: Fresh active-display capture, `excludedApps` privacy filtering, Gemini Live video frame sharing, transparent desktop annotations, and pipeline diagnostics.
- **Dynamic Windows App Discovery & Persistent Permissions**: Start Menu, App Paths, UWP/Store (`Get-StartApps`), and `PATH` app indexing with fuzzy alias matching and centralized 24-capability `PermissionManager`.
- **Official Branding**: Multi-resolution crimson pixel-art robotic face icon across EXE, installer, tray, taskbar, Settings, and Onboarding.
