import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { z } from 'zod';

const appNames = z.enum(['notepad', 'calculator', 'explorer']);
const shortcutNames = z.enum(['copy', 'paste', 'select_all', 'save', 'undo', 'redo', 'escape', 'enter', 'tab', 'new_file', 'find', 'run_f5', 'terminal', 'address_bar', 'new_tab']);
export const automationSchemas = {
  desktop_launch_app: z.object({ app: appNames }).strict(),
  desktop_open_website: z.object({ url: z.url().max(2048).refine(value => /^https?:\/\//i.test(value), 'Only HTTP and HTTPS websites are allowed.') }).strict(),
  desktop_open_path: z.object({ path: z.string().min(1).max(1024) }).strict(),
  desktop_open_known_folder: z.object({ folder: z.enum(['downloads', 'documents', 'desktop']) }).strict(),
  desktop_list_apps: z.object({}).strict(),
  desktop_list_windows: z.object({}).strict(),
  desktop_get_active_window: z.object({}).strict(),
  desktop_focus_window: z.object({ title: z.string().trim().min(1).max(200) }).strict(),
  desktop_close_window: z.object({ title: z.string().trim().min(1).max(200) }).strict(),
  desktop_inspect_window: z.object({ title: z.string().trim().min(1).max(200) }).strict(),
  desktop_click_element: z.object({ title: z.string().trim().min(1).max(200), automationId: z.string().trim().min(1).max(200) }).strict(),
  desktop_move_mouse: z.object({ x: z.number().int().min(-32768).max(32768), y: z.number().int().min(-32768).max(32768) }).strict(),
  desktop_click: z.object({ x: z.number().int().min(-32768).max(32768), y: z.number().int().min(-32768).max(32768), count: z.union([z.literal(1), z.literal(2)]).default(1) }).strict(),
  desktop_scroll: z.object({ steps: z.number().int().min(-10).max(10).refine(value => value !== 0) }).strict(),
  desktop_type_text: z.object({ text: z.string().min(1).max(100_000), expectedWindowTitle: z.string().max(200).optional() }).strict(),
  desktop_shortcut: z.object({ shortcut: shortcutNames }).strict(),
  desktop_create_folder: z.object({ path: z.string().min(1).max(1024) }).strict(),
  desktop_write_file: z.object({ path: z.string().min(1).max(1024), content: z.string().max(100_000) }).strict(),
  desktop_copy_file: z.object({ from: z.string().min(1).max(1024), to: z.string().min(1).max(1024) }).strict(),
};
export type AutomationTool = keyof typeof automationSchemas;
export const automationToolNames = Object.keys(automationSchemas) as AutomationTool[];
export const automationReadOnlyTools = new Set<AutomationTool>(['desktop_list_apps', 'desktop_list_windows', 'desktop_inspect_window', 'desktop_get_active_window']);

const script = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class UltronNative {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr handle);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr handle, int command);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint x, uint y, uint data, UIntPtr extra);
}
'@
$inputValue = [Console]::In.ReadToEnd() | ConvertFrom-Json
function Windows { 
  $root = [System.Windows.Automation.AutomationElement]::RootElement
  $items = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($item in $items) {
    $name = $item.Current.Name
    if ($name -and -not $item.Current.IsOffscreen) { $item }
  }
}
function FindWindow([string]$title) {
  $matches = @(Windows | Where-Object { $_.Current.Name -eq $title })
  if ($matches.Count -ne 1) { throw "Window title must match exactly one visible window." }
  return $matches[0]
}
function ElementDetails($element) {
  $r = $element.Current.BoundingRectangle
  function SafeInt($value) {
    try {
      $n = [double]$value
      if ([double]::IsNaN($n) -or [double]::IsInfinity($n) -or [Math]::Abs($n) -gt 1000000) { return 0 }
      return [int]$n
    } catch { return 0 }
  }
  [pscustomobject]@{ name = $element.Current.Name; automationId = $element.Current.AutomationId; controlType = $element.Current.ControlType.ProgrammaticName; x = SafeInt $r.X; y = SafeInt $r.Y; width = SafeInt $r.Width; height = SafeInt $r.Height }
}
$result = switch ($inputValue.operation) {
  'list_apps' {
    @(Get-Process | Where-Object { $_.MainWindowTitle } | Select-Object -First 100 | ForEach-Object { [pscustomobject]@{ name = $_.ProcessName; processId = $_.Id; title = $_.MainWindowTitle } })
  }
  'list_windows' { @(Windows | Select-Object -First 100 | ForEach-Object { [pscustomobject]@{ name = $_.Current.Name; processId = $_.Current.ProcessId } }) }
  'get_active_window' {
    $hwnd = [UltronNative]::GetForegroundWindow()
    $sb = New-Object System.Text.StringBuilder 512
    [void][UltronNative]::GetWindowText($hwnd, $sb, $sb.Capacity)
    $pidOut = [uint32]0
    [void][UltronNative]::GetWindowThreadProcessId($hwnd, [ref]$pidOut)
    $procName = ''
    try { $procName = (Get-Process -Id $pidOut -ErrorAction SilentlyContinue).ProcessName } catch { }
    [pscustomobject]@{ title = $sb.ToString(); processName = $procName; processId = [int]$pidOut }
  }
  'close_window' {
    $window = FindWindow $inputValue.args.title
    $proc = Get-Process -Id $window.Current.ProcessId -ErrorAction Stop
    [void]$proc.CloseMainWindow()
    [pscustomobject]@{ closed = $window.Current.Name }
  }
  'focus_window' {
    $window = FindWindow $inputValue.args.title
    $handle = [IntPtr]$window.Current.NativeWindowHandle
    [void][UltronNative]::ShowWindowAsync($handle, 9)
    if (-not [UltronNative]::SetForegroundWindow($handle)) { throw 'Windows refused to focus this window.' }
    [pscustomobject]@{ focused = $window.Current.Name }
  }
  'inspect_window' {
    $window = FindWindow $inputValue.args.title
    $children = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
    $found = @()
    for ($i = 0; $i -lt [Math]::Min($children.Count, 150); $i++) {
      $element = $children.Item($i)
      try { if (-not $element.Current.IsOffscreen -and ($element.Current.Name -or $element.Current.AutomationId)) { $found += ElementDetails $element } } catch { }
    }
    [pscustomobject]@{ window = $window.Current.Name; elements = $found }
  }
  'click_element' {
    $window = FindWindow $inputValue.args.title
    $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, [string]$inputValue.args.automationId)
    $matches = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)
    if ($matches.Count -ne 1) { throw 'Automation ID must match exactly one element in the selected window.' }
    $element = $matches.Item(0)
    if ($element.Current.IsOffscreen -or -not $element.Current.IsEnabled) { throw 'Element is unavailable.' }
    $pattern = $null
    if ($element.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) {
      ([System.Windows.Automation.InvokePattern]$pattern).Invoke()
    } else {
      $point = $element.GetClickablePoint()
      [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$point.X, [int]$point.Y)
      [UltronNative]::mouse_event(0x0002,0,0,0,[UIntPtr]::Zero)
      [UltronNative]::mouse_event(0x0004,0,0,0,[UIntPtr]::Zero)
    }
    [pscustomobject]@{ clicked = $inputValue.args.automationId }
  }
  'move_mouse' {
    [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$inputValue.args.x, [int]$inputValue.args.y)
    [pscustomobject]@{ moved = $true }
  }
  'click' {
    [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$inputValue.args.x, [int]$inputValue.args.y)
    for ($i = 0; $i -lt [int]$inputValue.args.count; $i++) {
      [UltronNative]::mouse_event(0x0002,0,0,0,[UIntPtr]::Zero)
      [UltronNative]::mouse_event(0x0004,0,0,0,[UIntPtr]::Zero)
    }
    [pscustomobject]@{ clicked = $true; count = $inputValue.args.count }
  }
  'scroll' {
    $amount = [int]$inputValue.args.steps * 120
    $wheel = [BitConverter]::ToUInt32([BitConverter]::GetBytes([int]$amount),0)
    [UltronNative]::mouse_event(0x0800,0,0,$wheel,[UIntPtr]::Zero)
    [pscustomobject]@{ scrolled = $inputValue.args.steps }
  }
  'type_text' {
    $txt = [string]$inputValue.args.text
    if ($inputValue.args.expectedWindowTitle) {
      $hwnd = [UltronNative]::GetForegroundWindow()
      $sb = New-Object System.Text.StringBuilder 512
      [void][UltronNative]::GetWindowText($hwnd, $sb, $sb.Capacity)
      $fg = $sb.ToString()
      if ($fg -notlike "*$($inputValue.args.expectedWindowTitle)*") {
        throw "Active window '$fg' does not match expected '$($inputValue.args.expectedWindowTitle)'."
      }
    }
    if ($txt.Length -le 60 -and $txt -notmatch "[\r\n]") {
      foreach ($character in $txt.ToCharArray()) {
        $s = [string]$character
        if ($s -match '[+^%~(){}\[\]]') { $s = '{' + $s + '}' }
        [System.Windows.Forms.SendKeys]::SendWait($s)
      }
      [pscustomobject]@{ typedCharacters = $txt.Length; method = 'sendkeys' }
    } else {
      $hadText = [System.Windows.Forms.Clipboard]::ContainsText()
      $prevText = if ($hadText) { [System.Windows.Forms.Clipboard]::GetText() } else { $null }
      [System.Windows.Forms.Clipboard]::SetText($txt)
      Start-Sleep -Milliseconds 60
      [System.Windows.Forms.SendKeys]::SendWait('^v')
      Start-Sleep -Milliseconds 140
      if ($hadText -and $null -ne $prevText) {
        try { [System.Windows.Forms.Clipboard]::SetText($prevText) } catch { }
      }
      [pscustomobject]@{ typedCharacters = $txt.Length; method = 'clipboard' }
    }
  }
  'shortcut' {
    $keys = @{ copy = '^c'; paste = '^v'; select_all = '^a'; save = '^s'; undo = '^z'; redo = '^y'; escape = '{ESC}'; enter = '{ENTER}'; tab = '{TAB}'; new_file = '^n'; find = '^f'; run_f5 = '{F5}'; terminal = '^{VK_OEM_3}'; address_bar = '^l'; new_tab = '^t' }
    if (-not $keys.ContainsKey([string]$inputValue.args.shortcut)) { throw 'Shortcut is not allowed.' }
    [System.Windows.Forms.SendKeys]::SendWait($keys[[string]$inputValue.args.shortcut])
    [pscustomobject]@{ shortcut = $inputValue.args.shortcut }
  }
  default { throw 'Unknown automation operation.' }
}
@{ result = $result } | ConvertTo-Json -Depth 12 -Compress
`;

type Runner = (operation: string, args: unknown, signal?: AbortSignal) => Promise<unknown>;
export async function runWindowsAutomation(operation: string, args: unknown, signal?: AbortSignal): Promise<unknown> {
  if (process.platform !== 'win32') throw new Error('Windows automation requires Windows.');
  if (signal?.aborted) throw new Error('Desktop action cancelled.');
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encoded], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill(), 10_000);
    let stdout = '';
    let stderr = '';
    const abort = () => child.kill();
    signal?.addEventListener('abort', abort, { once: true });
    child.stdout.on('data', data => { stdout += String(data); if (stdout.length > 256_000) child.kill(); });
    child.stderr.on('data', data => { stderr += String(data); if (stderr.length > 4000) child.kill(); });
    child.on('error', error => { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(error); });
    child.on('close', code => {
      clearTimeout(timer); signal?.removeEventListener('abort', abort);
      if (signal?.aborted) { reject(new Error('Desktop action cancelled.')); return; }
      if (code !== 0) { reject(new Error(`Desktop action failed: ${stderr.trim().slice(0, 500) || 'process stopped or timed out'}`)); return; }
      try { resolve(JSON.parse(stdout).result); } catch { reject(new Error('Desktop automation returned invalid data.')); }
    });
    child.stdin.end(JSON.stringify({ operation, args }));
  });
}

export function validateUserPath(value: string, mustExist = true): string {
  const target = path.resolve(value);
  const home = path.resolve(os.homedir());
  if (!target.toLowerCase().startsWith(home.toLowerCase() + path.sep)) throw new Error('Path must be inside the current user profile.');
  const relative = path.relative(home, target);
  if (relative.split(path.sep).some(part => part.startsWith('.'))) throw new Error('Hidden and configuration paths are not allowed.');
  let cursor = target;
  while (cursor !== home) {
    if (fs.existsSync(cursor) && fs.lstatSync(cursor).isSymbolicLink()) throw new Error('Symbolic links are not allowed.');
    cursor = path.dirname(cursor);
  }
  if (mustExist && !fs.existsSync(target)) throw new Error('Path does not exist.');
  return target;
}

export class DesktopAutomation {
  constructor(private readonly runNative: Runner = runWindowsAutomation,
    private readonly openExternal: (url: string) => Promise<void> = async () => { throw new Error('Website opening is unavailable.'); },
    private readonly openPath: (value: string) => Promise<string> = async () => { throw new Error('File opening is unavailable.'); }) {}
  async execute(name: AutomationTool, input: unknown, signal?: AbortSignal): Promise<unknown> {
    if (signal?.aborted) throw new Error('Desktop action cancelled.');
    const schema = automationSchemas[name] as z.ZodType<unknown>;
    const args = schema.parse(input) as Record<string, unknown>;
    switch (name) {
      case 'desktop_launch_app': {
        const executable = { notepad: 'notepad.exe', calculator: 'calc.exe', explorer: 'explorer.exe' }[args.app as 'notepad' | 'calculator' | 'explorer'];
        const child = spawn(executable, [], { detached: true, stdio: 'ignore', windowsHide: false });
        await new Promise<void>((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
        child.unref();
        return { launched: args.app };
      }
      case 'desktop_open_website': await this.openExternal(args.url as string); return { opened: args.url };
      case 'desktop_open_path': {
        const target = validateUserPath(args.path as string);
        const error = await this.openPath(target);
        if (error) throw new Error(error);
        return { opened: target };
      }
      case 'desktop_open_known_folder': {
        const folder = { downloads: 'Downloads', documents: 'Documents', desktop: 'Desktop' }[args.folder as 'downloads' | 'documents' | 'desktop'];
        const target = validateUserPath(path.join(os.homedir(), folder));
        const error = await this.openPath(target);
        if (error) throw new Error(error);
        return { opened: folder };
      }
      case 'desktop_create_folder': {
        const target = validateUserPath(args.path as string, false);
        fs.mkdirSync(target, { recursive: false });
        return { created: target };
      }
      case 'desktop_write_file': {
        const target = validateUserPath(args.path as string, false);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, args.content as string, 'utf8');
        return { written: target, bytes: Buffer.byteLength(args.content as string, 'utf8') };
      }
      case 'desktop_copy_file': {
        const source = validateUserPath(args.from as string);
        const target = validateUserPath(args.to as string, false);
        if (!fs.statSync(source).isFile()) throw new Error('Source must be a file.');
        fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
        return { copied: target };
      }
      default: return this.runNative(name.replace(/^desktop_/, ''), args, signal);
    }
  }
}
