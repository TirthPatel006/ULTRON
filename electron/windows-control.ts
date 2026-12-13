import { execFile } from 'node:child_process';
import os from 'node:os';
import { z } from 'zod';

export const osSchemas = {
  os_get_volume: z.object({}).strict(),
  os_set_volume: z.object({ level: z.number().min(0).max(100) }).strict(),
  os_adjust_volume: z.object({ delta: z.number().min(-100).max(100) }).strict(),
  os_set_mute: z.object({ muted: z.union([z.boolean(), z.literal('toggle')]) }).strict(),
  os_get_brightness: z.object({}).strict(),
  os_set_brightness: z.object({ level: z.number().min(0).max(100) }).strict(),
  os_adjust_brightness: z.object({ delta: z.number().min(-100).max(100) }).strict(),
  os_media_control: z.object({ action: z.enum(['play_pause', 'next', 'previous', 'stop']) }).strict(),
  os_get_power_battery: z.object({}).strict(),
  os_power_action: z.object({ action: z.enum(['lock', 'sleep', 'hibernate', 'restart', 'shutdown']) }).strict(),
  os_get_network_status: z.object({}).strict(),
  os_get_system_info: z.object({}).strict(),
  os_window_manage: z.object({
    action: z.enum(['minimize', 'maximize', 'restore', 'minimize_all', 'snap_left', 'snap_right']),
    title: z.string().trim().min(1).max(200).optional()
  }).strict(),
  os_open_settings_page: z.object({
    page: z.enum(['display', 'sound', 'wifi', 'bluetooth', 'battery', 'update', 'apps', 'accessibility', 'nightlight', 'task_manager'])
  }).strict()
} as const;

export type OsToolName = keyof typeof osSchemas;

export const osReadOnlyTools = new Set<OsToolName>([
  'os_get_volume',
  'os_get_brightness',
  'os_get_power_battery',
  'os_get_network_status',
  'os_get_system_info'
]);

const SETTINGS_URI_MAP: Record<string, string> = {
  display: 'ms-settings:display',
  sound: 'ms-settings:sound',
  wifi: 'ms-settings:network-wifi',
  bluetooth: 'ms-settings:bluetooth',
  battery: 'ms-settings:batterysaver',
  update: 'ms-settings:windowsupdate',
  apps: 'ms-settings:appsfeatures',
  accessibility: 'ms-settings:easeofaccess-display',
  nightlight: 'ms-settings:nightlight'
};

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getSettingsTarget(page: string): string {
  if (page === 'task_manager') return 'taskmgr.exe';
  const uri = SETTINGS_URI_MAP[page];
  if (!uri) throw new Error(`Unsupported settings page: ${page}`);
  return uri;
}

const AUDIO_COM_CSHARP = `
using System;
using System.Runtime.InteropServices;

namespace UltronAudio {
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr pNotify);
    int UnregisterControlChangeNotify(IntPtr pNotify);
    int GetChannelCount(out uint pnChannelCount);
    int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
    int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
    int GetMasterVolumeLevel(out float pfLevelDB);
    int GetMasterVolumeLevelScalar(out float pfLevel);
    int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);
    int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);
    int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
    int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
    int GetMute(out bool pbMute);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    int Activate(ref Guid iid, uint dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
  }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, uint dwStateMask, out IntPtr ppDevices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
  }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
  class MMDeviceEnumerator {}

  public static class CoreAudio {
    private static IAudioEndpointVolume GetEndpoint() {
      var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
      IMMDevice dev;
      Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out dev));
      var iid = typeof(IAudioEndpointVolume).GUID;
      object obj;
      Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out obj));
      return (IAudioEndpointVolume)obj;
    }
    public static int GetVolume() {
      float level;
      Marshal.ThrowExceptionForHR(GetEndpoint().GetMasterVolumeLevelScalar(out level));
      return (int)Math.Round(level * 100.0f);
    }
    public static bool GetMute() {
      bool muted;
      Marshal.ThrowExceptionForHR(GetEndpoint().GetMute(out muted));
      return muted;
    }
    public static int SetVolume(int pct) {
      float scalar = Math.Max(0.0f, Math.Min(1.0f, pct / 100.0f));
      var ctx = Guid.Empty;
      Marshal.ThrowExceptionForHR(GetEndpoint().SetMasterVolumeLevelScalar(scalar, ref ctx));
      return GetVolume();
    }
    public static bool SetMute(bool mute) {
      var ctx = Guid.Empty;
      Marshal.ThrowExceptionForHR(GetEndpoint().SetMute(mute, ref ctx));
      return GetMute();
    }
    [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
    [DllImport("user32.dll")] public static extern bool LockWorkStation();
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
  }
}
`;

const PS_DRIVER = `
$ErrorActionPreference = 'Stop'
$inputJson = [Console]::In.ReadToEnd()
$req = $inputJson | ConvertFrom-Json
if (-not ('UltronAudio.CoreAudio' -as [type])) {
  Add-Type -TypeDefinition @"
${AUDIO_COM_CSHARP}
"@
}
Add-Type -AssemblyName System.Windows.Forms

$out = switch ($req.action) {
  'get_volume' {
    [pscustomobject]@{ volume = [UltronAudio.CoreAudio]::GetVolume(); muted = [UltronAudio.CoreAudio]::GetMute() }
  }
  'set_volume' {
    $v = [UltronAudio.CoreAudio]::SetVolume([int]$req.args.level)
    [pscustomobject]@{ volume = $v; muted = [UltronAudio.CoreAudio]::GetMute() }
  }
  'adjust_volume' {
    $cur = [UltronAudio.CoreAudio]::GetVolume()
    $next = [Math]::Max(0, [Math]::Min(100, $cur + [int]$req.args.delta))
    $v = [UltronAudio.CoreAudio]::SetVolume($next)
    [pscustomobject]@{ volume = $v; muted = [UltronAudio.CoreAudio]::GetMute() }
  }
  'set_mute' {
    $curMute = [UltronAudio.CoreAudio]::GetMute()
    $target = if ($req.args.muted -eq 'toggle') { -not $curMute } else { [bool]$req.args.muted }
    $m = [UltronAudio.CoreAudio]::SetMute($target)
    [pscustomobject]@{ volume = [UltronAudio.CoreAudio]::GetVolume(); muted = $m }
  }
  'get_brightness' {
    try {
      $b = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
      if ($null -eq $b) {
        [pscustomobject]@{ supported = $false; reason = 'No WMI-controllable internal display detected.' }
      } else {
        [pscustomobject]@{ supported = $true; brightness = [int]$b.CurrentBrightness }
      }
    } catch {
      [pscustomobject]@{ supported = $false; reason = 'Hardware brightness control is unavailable on this monitor.' }
    }
  }
  'set_brightness' {
    try {
      $m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Select-Object -First 1
      if ($null -eq $m) {
        [pscustomobject]@{ supported = $false; reason = 'No WMI-controllable internal display detected.' }
      } else {
        $lvl = [byte][Math]::Max(0, [Math]::Min(100, [int]$req.args.level))
        Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = 1; Brightness = $lvl } | Out-Null
        $b = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
        [pscustomobject]@{ supported = $true; brightness = [int]$b.CurrentBrightness }
      }
    } catch {
      [pscustomobject]@{ supported = $false; reason = 'Hardware brightness control is unavailable on this monitor.' }
    }
  }
  'adjust_brightness' {
    try {
      $b = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
      $m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Select-Object -First 1
      if ($null -eq $b -or $null -eq $m) {
        [pscustomobject]@{ supported = $false; reason = 'Hardware brightness control is unavailable on this monitor.' }
      } else {
        $lvl = [byte][Math]::Max(0, [Math]::Min(100, [int]$b.CurrentBrightness + [int]$req.args.delta))
        Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = 1; Brightness = $lvl } | Out-Null
        $b2 = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
        [pscustomobject]@{ supported = $true; brightness = [int]$b2.CurrentBrightness }
      }
    } catch {
      [pscustomobject]@{ supported = $false; reason = 'Hardware brightness control is unavailable on this monitor.' }
    }
  }
  'media_control' {
    $vk = switch ($req.args.action) {
      'play_pause' { 0xB3 }
      'next' { 0xB0 }
      'previous' { 0xB1 }
      'stop' { 0xB2 }
    }
    [UltronAudio.CoreAudio]::keybd_event([byte]$vk, 0, 0, [UIntPtr]::Zero)
    [UltronAudio.CoreAudio]::keybd_event([byte]$vk, 0, 2, [UIntPtr]::Zero)
    [pscustomobject]@{ sent = $req.args.action }
  }
  'get_power_battery' {
    $ps = [System.Windows.Forms.SystemInformation]::PowerStatus
    $hasBat = ($ps.BatteryChargeStatus -band [System.Windows.Forms.BatteryChargeStatus]::NoSystemBattery) -eq 0
    if (-not $hasBat) {
      [pscustomobject]@{ hasBattery = $false; status = 'AC Power (Desktop or no battery reported)' }
    } else {
      [pscustomobject]@{
        hasBattery = $true
        percent = [int][Math]::Round($ps.BatteryLifePercent * 100)
        charging = ($ps.PowerLineStatus -eq [System.Windows.Forms.PowerLineStatus]::Online)
        estimatedRunTimeMinutes = if ($ps.BatteryLifeRemaining -gt 0) { [int][Math]::Round($ps.BatteryLifeRemaining / 60) } else { $null }
      }
    }
  }
  'power_action' {
    switch ($req.args.action) {
      'lock' { [void][UltronAudio.CoreAudio]::LockWorkStation(); [pscustomobject]@{ executed = 'lock' } }
      'sleep' { [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false) | Out-Null; [pscustomobject]@{ executed = 'sleep' } }
      'hibernate' { [System.Windows.Forms.Application]::SetSuspendState('Hibernate', $false, $false) | Out-Null; [pscustomobject]@{ executed = 'hibernate' } }
      'restart' { Start-Process 'shutdown.exe' -ArgumentList '/r /t 5' -WindowStyle Hidden; [pscustomobject]@{ scheduled = 'restart in 5s' } }
      'shutdown' { Start-Process 'shutdown.exe' -ArgumentList '/s /t 5' -WindowStyle Hidden; [pscustomobject]@{ scheduled = 'shutdown in 5s' } }
    }
  }
  'get_network_status' {
    try {
      $adapters = @(Get-NetAdapter -ErrorAction Stop | Where-Object { $_.Status -eq 'Up' -or $_.Name -match 'Wi-Fi|Ethernet' } | Select-Object -First 8 Name, InterfaceDescription, Status, LinkSpeed)
      [pscustomobject]@{ adapters = $adapters }
    } catch {
      $nics = @([System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' } | Select-Object -First 8 @{n='Name';e={$_.Name}}, @{n='InterfaceDescription';e={$_.Description}}, @{n='Status';e={$_.OperationalStatus.ToString()}}, @{n='LinkSpeed';e={ if ($_.Speed -gt 0) { "$([Math]::Round($_.Speed / 1000000)) Mbps" } else { 'Unknown' } }})
      [pscustomobject]@{ adapters = $nics }
    }
  }
  'window_manage' {
    if ($req.args.action -eq 'minimize_all') {
      $shell = New-Object -ComObject Shell.Application
      $shell.MinimizeAll()
      [pscustomobject]@{ action = 'minimize_all'; ok = $true }
    } else {
      $hwnd = [UltronAudio.CoreAudio]::GetForegroundWindow()
      if ($req.args.title) {
        $p = Get-Process | Where-Object { $_.MainWindowTitle -like "*$($req.args.title)*" -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
        if ($p) { $hwnd = $p.MainWindowHandle }
      }
      if ($hwnd -eq [IntPtr]::Zero) { throw 'No matching window found.' }
      switch ($req.args.action) {
        'minimize' { [void][UltronAudio.CoreAudio]::ShowWindowAsync($hwnd, 6) }
        'maximize' { [void][UltronAudio.CoreAudio]::ShowWindowAsync($hwnd, 3) }
        'restore' { [void][UltronAudio.CoreAudio]::ShowWindowAsync($hwnd, 9) }
        'snap_left' {
          $wa = [System.Windows.Forms.Screen]::FromHandle($hwnd).WorkingArea
          [void][UltronAudio.CoreAudio]::ShowWindowAsync($hwnd, 9)
          [void][UltronAudio.CoreAudio]::MoveWindow($hwnd, $wa.X, $wa.Y, [int]($wa.Width / 2), $wa.Height, $true)
        }
        'snap_right' {
          $wa = [System.Windows.Forms.Screen]::FromHandle($hwnd).WorkingArea
          [void][UltronAudio.CoreAudio]::ShowWindowAsync($hwnd, 9)
          [void][UltronAudio.CoreAudio]::MoveWindow($hwnd, $wa.X + [int]($wa.Width / 2), $wa.Y, [int]($wa.Width / 2), $wa.Height, $true)
        }
      }
      [pscustomobject]@{ action = $req.args.action; ok = $true }
    }
  }
}
if ($null -ne $out) { $out | ConvertTo-Json -Depth 4 -Compress }
`;

export class WindowsControlService {
  private runPsJson(action: string, args: unknown, signal?: AbortSignal): Promise<unknown> {
    if (process.platform !== 'win32') {
      return Promise.reject(new Error('Windows OS controls are only supported on Windows.'));
    }
    return new Promise((resolve, reject) => {
      const encoded = Buffer.from(PS_DRIVER, 'utf16le').toString('base64');
      const child = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
        windowsHide: true,
        timeout: 15_000,
        maxBuffer: 1024 * 1024
      }, (err, stdout, stderr) => {
        if (err) {
          reject(new Error((stderr || err.message || 'Windows control command failed').trim()));
          return;
        }
        const trimmed = stdout.trim();
        if (!trimmed) { resolve({ ok: true }); return; }
        try { resolve(JSON.parse(trimmed)); } catch { resolve({ raw: trimmed }); }
      });
      if (signal) {
        signal.addEventListener('abort', () => { child.kill(); }, { once: true });
      }
      child.stdin?.end(JSON.stringify({ action, args }));
    });
  }

  async execute(tool: OsToolName, rawArgs: unknown, openExternal: (target: string) => Promise<void>, signal?: AbortSignal): Promise<unknown> {
    const args = osSchemas[tool].parse(rawArgs ?? {});
    switch (tool) {
      case 'os_get_volume': return this.runPsJson('get_volume', {}, signal);
      case 'os_set_volume': {
        const { level } = args as z.infer<typeof osSchemas.os_set_volume>;
        return this.runPsJson('set_volume', { level: clampPercent(level) }, signal);
      }
      case 'os_adjust_volume': {
        const { delta } = args as z.infer<typeof osSchemas.os_adjust_volume>;
        return this.runPsJson('adjust_volume', { delta: Math.round(delta) }, signal);
      }
      case 'os_set_mute': return this.runPsJson('set_mute', args, signal);
      case 'os_get_brightness': return this.runPsJson('get_brightness', {}, signal);
      case 'os_set_brightness': {
        const { level } = args as z.infer<typeof osSchemas.os_set_brightness>;
        return this.runPsJson('set_brightness', { level: clampPercent(level) }, signal);
      }
      case 'os_adjust_brightness': {
        const { delta } = args as z.infer<typeof osSchemas.os_adjust_brightness>;
        return this.runPsJson('adjust_brightness', { delta: Math.round(delta) }, signal);
      }
      case 'os_media_control': return this.runPsJson('media_control', args, signal);
      case 'os_get_power_battery': return this.runPsJson('get_power_battery', {}, signal);
      case 'os_power_action': return this.runPsJson('power_action', args, signal);
      case 'os_get_network_status': return this.runPsJson('get_network_status', {}, signal);
      case 'os_window_manage': return this.runPsJson('window_manage', args, signal);
      case 'os_open_settings_page': {
        const { page } = args as z.infer<typeof osSchemas.os_open_settings_page>;
        const target = getSettingsTarget(page);
        await openExternal(target);
        return { opened: page, target };
      }
      case 'os_get_system_info': {
        return {
          platform: os.platform(),
          release: os.release(),
          arch: os.arch(),
          hostname: os.hostname(),
          cpuModel: os.cpus()[0]?.model ?? 'Unknown',
          cpuCores: os.cpus().length,
          totalMemoryGb: Number((os.totalmem() / (1024 ** 3)).toFixed(2)),
          freeMemoryGb: Number((os.freemem() / (1024 ** 3)).toFixed(2)),
          uptimeMinutes: Math.round(os.uptime() / 60)
        };
      }
    }
  }
}
