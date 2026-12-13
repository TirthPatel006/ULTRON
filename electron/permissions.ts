import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

export const permissionCapabilities = [
  'microphone',
  'audio_playback',
  'wake_word',
  'screen_capture',
  'screen_sharing',
  'cloud_screen_analysis',
  'app_discovery',
  'app_launching',
  'window_management',
  'mouse_interaction',
  'keyboard_interaction',
  'accessibility_inspection',
  'clipboard_read',
  'clipboard_write',
  'file_read',
  'file_create',
  'file_edit',
  'memory_storage',
  'notifications',
  'reminders',
  'background_operation',
  'global_shortcuts',
  'windows_startup',
  'mcp_integrations',
  'os_audio_brightness',
  'os_power_control'
] as const;

export type PermissionCapability = typeof permissionCapabilities[number];
export type PermissionMode = 'not_configured' | 'allow_once' | 'always_allow' | 'ask_every_time' | 'denied';

export type PermissionEntry = {
  capability: PermissionCapability;
  label: string;
  description: string;
  routine: boolean;
  mode: PermissionMode;
  scope: string;
  updatedAt?: string;
  lastUsedAt?: string;
};

const CAPABILITY_META: Record<PermissionCapability, { label: string; description: string; routine: boolean; defaultScope: string }> = {
  microphone: { label: 'Microphone access', description: 'Capture voice audio for Gemini Live conversations', routine: true, defaultScope: 'Active voice session' },
  audio_playback: { label: 'Audio playback', description: 'Play Gemini Live speech and local sound effects', routine: true, defaultScope: 'Desktop audio output' },
  wake_word: { label: 'Wake-word detection', description: 'Optional local "Hey ULTRON" phrase detection', routine: false, defaultScope: 'Local audio only' },
  screen_capture: { label: 'Screen capture', description: 'Capture the current monitor or active window on demand', routine: true, defaultScope: 'Non-excluded windows' },
  screen_sharing: { label: 'Live screen sharing', description: 'Stream periodic frames during active screen sharing', routine: false, defaultScope: 'Explicit session only' },
  cloud_screen_analysis: { label: 'Cloud screen analysis', description: 'Send authorized screenshots to Gemini for analysis', routine: true, defaultScope: 'User-initiated requests' },
  app_discovery: { label: 'Application discovery', description: 'Index installed Start Menu, Store, and PATH apps', routine: true, defaultScope: 'Local app metadata' },
  app_launching: { label: 'Application launching', description: 'Open discovered installed applications', routine: true, defaultScope: 'Discovered Windows apps' },
  window_management: { label: 'Window management', description: 'List and focus visible application windows', routine: true, defaultScope: 'Non-destructive window focus' },
  mouse_interaction: { label: 'Mouse interaction', description: 'Click accessible controls or scroll on request', routine: true, defaultScope: 'Visible target controls' },
  keyboard_interaction: { label: 'Keyboard interaction', description: 'Type requested text or shortcuts into active window', routine: true, defaultScope: 'Verified foreground window' },
  accessibility_inspection: { label: 'Accessibility inspection', description: 'Read UI Automation elements of visible windows', routine: true, defaultScope: 'UI Automation tree' },
  clipboard_read: { label: 'Clipboard reading', description: 'Read clipboard text when requested', routine: false, defaultScope: 'On-demand text' },
  clipboard_write: { label: 'Clipboard writing', description: 'Copy requested results to clipboard', routine: false, defaultScope: 'On-demand text' },
  file_read: { label: 'Approved file reading', description: 'Read files inside approved user directories', routine: true, defaultScope: 'User profile folders' },
  file_create: { label: 'Approved file creation', description: 'Create files/folders inside approved user directories', routine: true, defaultScope: 'User profile folders' },
  file_edit: { label: 'Approved file editing', description: 'Edit files inside approved user directories', routine: true, defaultScope: 'User profile folders' },
  memory_storage: { label: 'Memory storage', description: 'Save facts and notes to local Second Brain SQLite', routine: true, defaultScope: 'Local SQLite database' },
  notifications: { label: 'Notifications', description: 'Show Windows toast notifications for reminders & tasks', routine: true, defaultScope: 'Windows notifications' },
  reminders: { label: 'Reminders', description: 'Schedule local reminders and background tasks', routine: true, defaultScope: 'Local scheduler' },
  background_operation: { label: 'Background operation', description: 'Keep floating companion and tray active when settings close', routine: true, defaultScope: 'System tray & companion' },
  global_shortcuts: { label: 'Global shortcuts', description: 'Register system-wide hotkeys for voice, text, and screen', routine: true, defaultScope: 'ULTRON hotkeys' },
  windows_startup: { label: 'Windows startup', description: 'Optional automatic launch when signing into Windows', routine: false, defaultScope: 'User login item' },
  mcp_integrations: { label: 'Approved MCP tools', description: 'Invoke tools on user-connected MCP servers', routine: false, defaultScope: 'Connected MCP servers' },
  os_audio_brightness: { label: 'Volume, brightness & media', description: 'Adjust Windows master volume, mute, display brightness, and media keys', routine: true, defaultScope: 'Windows audio & display' },
  os_power_control: { label: 'Power & session state', description: 'Lock workstation, sleep, hibernate, restart, or shut down Windows', routine: false, defaultScope: 'Windows power state' }
};

const modeSchema = z.enum(['not_configured', 'allow_once', 'always_allow', 'ask_every_time', 'denied']);
const storeSchema = z.object({
  configured: z.boolean().default(false),
  entries: z.record(z.string(), z.object({
    mode: modeSchema,
    scope: z.string().max(200).optional(),
    updatedAt: z.string().optional(),
    lastUsedAt: z.string().optional()
  })).default({})
});

export function toolToPermission(toolName: string): { capability: PermissionCapability; alwaysConfirm?: boolean } | null {
  switch (toolName) {
    case 'save_memory': return { capability: 'memory_storage' };
    case 'create_reminder': return { capability: 'reminders' };
    case 'discover_applications':
    case 'search_applications': return { capability: 'app_discovery' };
    case 'launch_application':
    case 'desktop_launch_app': return { capability: 'app_launching' };
    case 'desktop_focus_window':
    case 'desktop_window_state':
    case 'desktop_list_apps':
    case 'desktop_list_windows':
    case 'desktop_get_active_window': return { capability: 'window_management' };
    case 'desktop_close_window': return { capability: 'window_management', alwaysConfirm: true };
    case 'desktop_inspect_window': return { capability: 'accessibility_inspection' };
    case 'desktop_click_element':
    case 'desktop_move_mouse':
    case 'desktop_click':
    case 'desktop_mouse_down':
    case 'desktop_mouse_up':
    case 'desktop_drag_drop':
    case 'desktop_release_input':
    case 'desktop_scroll': return { capability: 'mouse_interaction' };
    case 'desktop_type_text':
    case 'direct_write_to_app':
    case 'desktop_hotkey':
    case 'desktop_shortcut': return { capability: 'keyboard_interaction' };
    case 'desktop_create_folder':
    case 'generate_document':
    case 'desktop_write_file': return { capability: 'file_create' };
    case 'desktop_copy_file': return { capability: 'file_edit', alwaysConfirm: true };
    case 'desktop_open_path':
    case 'desktop_open_known_folder':
    case 'desktop_open_website': return { capability: 'app_launching' };
    case 'inspect_current_screen': return { capability: 'screen_capture' };
    case 'call_mcp_tool': return { capability: 'mcp_integrations', alwaysConfirm: true };
    case 'os_set_volume':
    case 'os_adjust_volume':
    case 'os_set_mute':
    case 'os_set_brightness':
    case 'os_adjust_brightness':
    case 'os_media_control': return { capability: 'os_audio_brightness' };
    case 'os_window_manage': return { capability: 'window_management' };
    case 'os_open_settings_page': return { capability: 'app_launching' };
    case 'os_power_action': return { capability: 'os_power_control', alwaysConfirm: true };
    default: return null;
  }
}

export class PermissionManager {
  private configured = false;
  private state: Record<string, { mode: PermissionMode; scope?: string; updatedAt?: string; lastUsedAt?: string }> = {};

  constructor(private readonly filePath: string) {
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const parsed = storeSchema.parse(JSON.parse(fs.readFileSync(this.filePath, 'utf8')));
      this.configured = parsed.configured;
      this.state = parsed.entries;
    } catch {
      this.configured = false;
      this.state = {};
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const temp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ configured: this.configured, entries: this.state }, null, 2), { mode: 0o600 });
    fs.renameSync(temp, this.filePath);
  }

  isConfigured(): boolean {
    return this.configured;
  }

  markConfigured(): void {
    this.configured = true;
    this.persist();
  }

  list(): PermissionEntry[] {
    return permissionCapabilities.map(capability => {
      const meta = CAPABILITY_META[capability];
      const saved = this.state[capability];
      return {
        capability,
        label: meta.label,
        description: meta.description,
        routine: meta.routine,
        mode: saved?.mode ?? 'not_configured',
        scope: saved?.scope ?? meta.defaultScope,
        updatedAt: saved?.updatedAt,
        lastUsedAt: saved?.lastUsedAt
      };
    });
  }

  getMode(capability: PermissionCapability): PermissionMode {
    return this.state[capability]?.mode ?? 'not_configured';
  }

  setMode(capability: PermissionCapability, mode: PermissionMode, scope?: string): PermissionEntry {
    const meta = CAPABILITY_META[capability];
    const now = new Date().toISOString();
    this.state[capability] = {
      mode,
      scope: scope ?? this.state[capability]?.scope ?? meta.defaultScope,
      updatedAt: now,
      lastUsedAt: this.state[capability]?.lastUsedAt
    };
    this.configured = true;
    this.persist();
    return this.list().find(e => e.capability === capability)!;
  }

  enableAllRoutine(): PermissionEntry[] {
    const now = new Date().toISOString();
    for (const capability of permissionCapabilities) {
      const meta = CAPABILITY_META[capability];
      if (!meta.routine) continue;
      this.state[capability] = {
        mode: 'always_allow',
        scope: meta.defaultScope,
        updatedAt: now,
        lastUsedAt: this.state[capability]?.lastUsedAt
      };
    }
    this.configured = true;
    this.persist();
    return this.list();
  }

  resetAll(): PermissionEntry[] {
    this.state = {};
    this.configured = false;
    this.persist();
    return this.list();
  }

  check(capability: PermissionCapability): 'allow' | 'ask' | 'deny' {
    const entry = this.state[capability];
    const mode = entry?.mode ?? 'not_configured';
    if (mode === 'denied') return 'deny';
    if (mode === 'always_allow') {
      this.state[capability] = { ...entry, lastUsedAt: new Date().toISOString() };
      this.persist();
      return 'allow';
    }
    if (mode === 'allow_once') {
      this.state[capability] = { ...entry, mode: 'not_configured', lastUsedAt: new Date().toISOString() };
      this.persist();
      return 'allow';
    }
    return 'ask';
  }
}
