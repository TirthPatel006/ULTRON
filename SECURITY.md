# Security Policy

## Credential Protection
- API keys are encrypted locally using Electron `safeStorage` (Windows DPAPI) and never written in plaintext or included in logs, screenshots, or Git commits.
- If `safeStorage` encryption is unavailable, ULTRON refuses to store credentials rather than falling back to plaintext.

## Permission Model
- ULTRON uses a centralized `PermissionManager` (`permissions.json`) with per-capability scopes (`always_allow`, `ask_every_time`, `allow_once`, `denied`).
- Destructive or externally consequential actions (closing windows, copying files, MCP tool invocations, and accessing excluded privacy applications) always require explicit user confirmation.
- Arbitrary PowerShell/CMD execution is never exposed directly to AI models.

## Reporting a Vulnerability
Please report security issues privately via GitHub Security Advisories or direct maintainer contact rather than opening a public issue with exploit details.
