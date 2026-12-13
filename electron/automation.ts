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
  desktop_click_element: z.object({
    title: z.string().trim().min(1).max(200),
    automationId: z.string().trim().min(1).max(200).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    controlType: z.string().trim().min(1).max(80).optional(),
    setValue: z.string().max(4000).optional()
  }).strict().refine(v => Boolean(v.automationId || v.name), 'Provide automationId or name.'),
  desktop_move_mouse: z.object({ x: z.number().int().min(-32768).max(32768), y: z.number().int().min(-32768).max(32768) }).strict(),
  desktop_click: z.object({
    x: z.number().int().min(-32768).max(32768),
    y: z.number().int().min(-32768).max(32768),
    count: z.union([z.literal(1), z.literal(2)]).default(1),
    button: z.enum(['left', 'right', 'middle']).default('left')
  }).strict(),
  desktop_mouse_down: z.object({
    x: z.number().int().min(-32768).max(32768),
    y: z.number().int().min(-32768).max(32768),
    button: z.enum(['left', 'right', 'middle']).default('left')
  }).strict(),
  desktop_mouse_up: z.object({
    x: z.number().int().min(-32768).max(32768),
    y: z.number().int().min(-32768).max(32768),
    button: z.enum(['left', 'right', 'middle']).default('left')
  }).strict(),
  desktop_drag_drop: z.object({
    fromX: z.number().int().min(-32768).max(32768),
    fromY: z.number().int().min(-32768).max(32768),
    toX: z.number().int().min(-32768).max(32768),
    toY: z.number().int().min(-32768).max(32768),
    button: z.enum(['left', 'right']).default('left')
  }).strict(),
  desktop_scroll: z.object({
    steps: z.number().int().min(-20).max(20).refine(value => value !== 0),
    horizontal: z.boolean().default(false)
  }).strict(),
  desktop_hotkey: z.object({
    keys: z.array(z.string().trim().min(1).max(24)).min(1).max(4)
  }).strict(),
  desktop_window_state: z.object({
    title: z.string().trim().min(1).max(200),
    state: z.enum(['minimize', 'maximize', 'restore'])
  }).strict(),
  desktop_release_input: z.object({}).strict(),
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
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint x, uint y, uint data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
}
'@
$inputValue = [Console]::In.ReadToEnd() | ConvertFrom-Json
function Windows { 
  $root = [System.Windows.Automation.AutomationElement]::RootElement
  $items = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($item in $items) {
    $name = $item.Current.Name
    if ($name -and -not $item.Current.IsOffscreen -and $name -notlike '*ULTRON*') { $item }
  }
}
function ResolveWindows([string]$query) {
  $all = @(Windows)
  $exact = @($all | Where-Object { $_.Current.Name -eq $query })
  if ($exact.Count -gt 0) { return $exact }
  $q = $query.ToLowerInvariant()
  $sub = @($all | Where-Object {
    $n = $_.Current.Name.ToLowerInvariant()
    $pn = ''
    try { $pn = (Get-Process -Id $_.Current.ProcessId -ErrorAction SilentlyContinue).ProcessName.ToLowerInvariant() } catch {}
    $n.Contains($q) -or $pn -eq $q -or ($q.Contains('notepad') -and $pn -eq 'notepad') -or ($q.Contains('word') -and $pn -eq 'winword')
  })
  return $sub
}
function FindWindow([string]$title) {
  $matches = @(ResolveWindows $title)
  if ($matches.Count -eq 0) { throw "No visible window found matching '$title'." }
  if ($matches.Count -gt 1) { return $matches[0] }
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
  $patterns = @()
  try {
    foreach ($pat in $element.GetSupportedPatterns()) {
      $patterns += ($pat.ProgrammaticName -replace 'PatternIdentifiers\.Pattern$','')
    }
  } catch { }
  $val = $null
  try {
    $vp = $null
    if (-not $element.Current.IsPassword -and $element.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) {
      $v = ([System.Windows.Automation.ValuePattern]$vp).Current.Value
      if ($v) { $val = $v.Substring(0, [Math]::Min(120, $v.Length)) }
    }
  } catch { }
  [pscustomobject]@{
    name = $element.Current.Name
    automationId = $element.Current.AutomationId
    controlType = $element.Current.ControlType.ProgrammaticName
    isEnabled = $element.Current.IsEnabled
    patterns = $patterns
    value = $val
    x = SafeInt $r.X
    y = SafeInt $r.Y
    width = SafeInt $r.Width
    height = SafeInt $r.Height
  }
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
    $matches = @(ResolveWindows $inputValue.args.title)
    if ($matches.Count -eq 0) { throw "No open window matching '$($inputValue.args.title)' was found." }
    if ($matches.Count -gt 1) {
      $titles = @($matches | Select-Object -First 6 | ForEach-Object { $_.Current.Name })
      [pscustomobject]@{ closed = $false; ambiguous = $true; matches = $titles; reason = "Multiple windows match '$($inputValue.args.title)'. Please specify which window to close." }
    } else {
      $window = $matches[0]
      $handle = [IntPtr]$window.Current.NativeWindowHandle
      $title = $window.Current.Name
      # Graceful WM_CLOSE (0x0010) preserves native Save Confirmation dialogs
      $posted = [UltronNative]::PostMessage($handle, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
      if (-not $posted) {
        $proc = Get-Process -Id $window.Current.ProcessId -ErrorAction Stop
        [void]$proc.CloseMainWindow()
      }
      $stillOpen = $true
      for ($i = 0; $i -lt 10; $i++) {
        Start-Sleep -Milliseconds 120
        if (-not [UltronNative]::IsWindow($handle) -or -not [UltronNative]::IsWindowVisible($handle)) {
          $stillOpen = $false
          break
        }
      }
      if ($stillOpen) {
        [pscustomobject]@{ closed = $false; awaitingSavePrompt = $true; title = $title; reason = "Window '$title' is still open (it may be waiting on an unsaved-changes confirmation dialog)." }
      } else {
        [pscustomobject]@{ closed = $true; title = $title }
      }
    }
  }
  'focus_window' {
    $window = FindWindow $inputValue.args.title
    $handle = [IntPtr]$window.Current.NativeWindowHandle
    $fg = [UltronNative]::GetForegroundWindow()
    $fgTid = [uint32]0
    $curTid = [UltronNative]::GetCurrentThreadId()
    $targetTid = [UltronNative]::GetWindowThreadProcessId($handle, [ref]([uint32]0))
    if ($fg -ne [IntPtr]::Zero) {
      $fgTid = [UltronNative]::GetWindowThreadProcessId($fg, [ref]([uint32]0))
    }
    try {
      if ($fgTid -ne 0 -and $fgTid -ne $curTid) { [void][UltronNative]::AttachThreadInput($curTid, $fgTid, $true) }
      if ($targetTid -ne 0 -and $targetTid -ne $curTid) { [void][UltronNative]::AttachThreadInput($curTid, $targetTid, $true) }
      [void][UltronNative]::ShowWindowAsync($handle, 9)
      [void][UltronNative]::SetForegroundWindow($handle)
    } finally {
      if ($fgTid -ne 0 -and $fgTid -ne $curTid) { [void][UltronNative]::AttachThreadInput($curTid, $fgTid, $false) }
      if ($targetTid -ne 0 -and $targetTid -ne $curTid) { [void][UltronNative]::AttachThreadInput($curTid, $targetTid, $false) }
    }
    Start-Sleep -Milliseconds 120
    $nowFg = [UltronNative]::GetForegroundWindow()
    [pscustomobject]@{ focused = $window.Current.Name; verified = ($nowFg -eq $handle) }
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
    $element = $null
    if ($inputValue.args.automationId) {
      $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, [string]$inputValue.args.automationId)
      $matches = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condition)
      if ($matches.Count -eq 1) { $element = $matches.Item(0) }
    }
    if (-not $element -and $inputValue.args.name) {
      $children = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
      $targetName = ([string]$inputValue.args.name).ToLowerInvariant()
      $targetType = if ($inputValue.args.controlType) { ([string]$inputValue.args.controlType).ToLowerInvariant() } else { '' }
      for ($i = 0; $i -lt $children.Count; $i++) {
        $cand = $children.Item($i)
        try {
          if ($cand.Current.IsOffscreen -or -not $cand.Current.IsEnabled) { continue }
          $cn = [string]$cand.Current.Name
          $ct = [string]$cand.Current.ControlType.ProgrammaticName
          if ($cn.ToLowerInvariant().Contains($targetName) -and (-not $targetType -or $ct.ToLowerInvariant().Contains($targetType))) {
            $element = $cand
            break
          }
        } catch { }
      }
    }
    if (-not $element) { throw "No matching enabled UI element found in '$($window.Current.Name)'." }
    if ($element.Current.IsOffscreen -or -not $element.Current.IsEnabled) { throw 'Element is unavailable.' }
    $pattern = $null
    if ($null -ne $inputValue.args.setValue -and $element.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$pattern)) {
      ([System.Windows.Automation.ValuePattern]$pattern).SetValue([string]$inputValue.args.setValue)
      [pscustomobject]@{ interacted = $element.Current.Name; method = 'value_pattern'; valueSet = $true }
    } elseif ($element.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) {
      ([System.Windows.Automation.InvokePattern]$pattern).Invoke()
      [pscustomobject]@{ interacted = $element.Current.Name; method = 'invoke_pattern' }
    } elseif ($element.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$pattern)) {
      ([System.Windows.Automation.TogglePattern]$pattern).Toggle()
      [pscustomobject]@{ interacted = $element.Current.Name; method = 'toggle_pattern' }
    } elseif ($element.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$pattern)) {
      ([System.Windows.Automation.SelectionItemPattern]$pattern).Select()
      [pscustomobject]@{ interacted = $element.Current.Name; method = 'selection_pattern' }
    } elseif ($element.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$pattern)) {
      $ep = [System.Windows.Automation.ExpandCollapsePattern]$pattern
      if ($ep.Current.ExpandCollapseState -eq [System.Windows.Automation.ExpandCollapseState]::Expanded) { $ep.Collapse() } else { $ep.Expand() }
      [pscustomobject]@{ interacted = $element.Current.Name; method = 'expand_collapse_pattern' }
    } else {
      $point = $element.GetClickablePoint()
      [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$point.X, [int]$point.Y)
      [UltronNative]::mouse_event(0x0002,0,0,0,[UIntPtr]::Zero)
      [UltronNative]::mouse_event(0x0004,0,0,0,[UIntPtr]::Zero)
      [pscustomobject]@{ interacted = $element.Current.Name; method = 'clickable_point' }
    }
  }
  'move_mouse' {
    [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$inputValue.args.x, [int]$inputValue.args.y)
    [pscustomobject]@{ moved = $true; x = $inputValue.args.x; y = $inputValue.args.y }
  }
  'click' {
    $btn = if ($inputValue.args.button) { [string]$inputValue.args.button } else { 'left' }
    $downFlag = if ($btn -eq 'right') { 0x0008 } elseif ($btn -eq 'middle') { 0x0020 } else { 0x0002 }
    $upFlag   = if ($btn -eq 'right') { 0x0010 } elseif ($btn -eq 'middle') { 0x0040 } else { 0x0004 }
    [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$inputValue.args.x, [int]$inputValue.args.y)
    for ($i = 0; $i -lt [int]$inputValue.args.count; $i++) {
      [UltronNative]::mouse_event($downFlag,0,0,0,[UIntPtr]::Zero)
      [UltronNative]::mouse_event($upFlag,0,0,0,[UIntPtr]::Zero)
      if ($i -eq 0 -and [int]$inputValue.args.count -gt 1) { Start-Sleep -Milliseconds 60 }
    }
    [pscustomobject]@{ clicked = $true; count = $inputValue.args.count; button = $btn; x = $inputValue.args.x; y = $inputValue.args.y }
  }
  'mouse_down' {
    $btn = if ($inputValue.args.button) { [string]$inputValue.args.button } else { 'left' }
    $downFlag = if ($btn -eq 'right') { 0x0008 } elseif ($btn -eq 'middle') { 0x0020 } else { 0x0002 }
    [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$inputValue.args.x, [int]$inputValue.args.y)
    [UltronNative]::mouse_event($downFlag,0,0,0,[UIntPtr]::Zero)
    [pscustomobject]@{ mouseDown = $true; button = $btn; x = $inputValue.args.x; y = $inputValue.args.y }
  }
  'mouse_up' {
    $btn = if ($inputValue.args.button) { [string]$inputValue.args.button } else { 'left' }
    $upFlag = if ($btn -eq 'right') { 0x0010 } elseif ($btn -eq 'middle') { 0x0040 } else { 0x0004 }
    [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$inputValue.args.x, [int]$inputValue.args.y)
    [UltronNative]::mouse_event($upFlag,0,0,0,[UIntPtr]::Zero)
    [pscustomobject]@{ mouseUp = $true; button = $btn; x = $inputValue.args.x; y = $inputValue.args.y }
  }
  'drag_drop' {
    $btn = if ($inputValue.args.button) { [string]$inputValue.args.button } else { 'left' }
    $downFlag = if ($btn -eq 'right') { 0x0008 } else { 0x0002 }
    $upFlag   = if ($btn -eq 'right') { 0x0010 } else { 0x0004 }
    $fx = [int]$inputValue.args.fromX; $fy = [int]$inputValue.args.fromY
    $tx = [int]$inputValue.args.toX; $ty = [int]$inputValue.args.toY
    [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point($fx, $fy)
    Start-Sleep -Milliseconds 40
    [UltronNative]::mouse_event($downFlag,0,0,0,[UIntPtr]::Zero)
    $steps = 12
    for ($s = 1; $s -le $steps; $s++) {
      $nx = [int]($fx + ($tx - $fx) * ($s / $steps))
      $ny = [int]($fy + ($ty - $fy) * ($s / $steps))
      [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point($nx, $ny)
      Start-Sleep -Milliseconds 16
    }
    [UltronNative]::mouse_event($upFlag,0,0,0,[UIntPtr]::Zero)
    [pscustomobject]@{ dragged = $true; fromX = $fx; fromY = $fy; toX = $tx; toY = $ty; button = $btn }
  }
  'scroll' {
    $amount = [int]$inputValue.args.steps * 120
    $wheel = [BitConverter]::ToUInt32([BitConverter]::GetBytes([int]$amount),0)
    $flag = if ($inputValue.args.horizontal) { 0x1000 } else { 0x0800 }
    [UltronNative]::mouse_event($flag,0,0,$wheel,[UIntPtr]::Zero)
    [pscustomobject]@{ scrolled = $inputValue.args.steps; horizontal = [bool]$inputValue.args.horizontal }
  }
  'hotkey' {
    $vkMap = @{
      ctrl = 0x11; control = 0x11; shift = 0x10; alt = 0x12; win = 0x5B
      enter = 0x0D; return = 0x0D; tab = 0x09; escape = 0x1B; esc = 0x1B; space = 0x20; backspace = 0x08; delete = 0x2E
      up = 0x26; down = 0x28; left = 0x25; right = 0x27; home = 0x24; end = 0x23; pageup = 0x21; pagedown = 0x22
      f1 = 0x70; f2 = 0x71; f3 = 0x72; f4 = 0x73; f5 = 0x74; f6 = 0x75; f7 = 0x76; f8 = 0x77; f9 = 0x78; f10 = 0x79; f11 = 0x7A; f12 = 0x7B
    }
    $pressed = @()
    try {
      foreach ($rawK in $inputValue.args.keys) {
        $k = ([string]$rawK).ToLowerInvariant()
        $vk = 0
        if ($vkMap.ContainsKey($k)) { $vk = $vkMap[$k] }
        elseif ($k.Length -eq 1 -and $k -match '[a-z0-9]') { $vk = [int][char]$k.ToUpperInvariant() }
        else { throw "Unsupported key '$rawK'." }
        [UltronNative]::keybd_event([byte]$vk, 0, 0, [UIntPtr]::Zero)
        $pressed += $vk
        Start-Sleep -Milliseconds 15
      }
    } finally {
      [array]::Reverse($pressed)
      foreach ($vk in $pressed) {
        [UltronNative]::keybd_event([byte]$vk, 0, 2, [UIntPtr]::Zero)
      }
    }
    [pscustomobject]@{ hotkey = $inputValue.args.keys }
  }
  'window_state' {
    $window = FindWindow $inputValue.args.title
    $handle = [IntPtr]$window.Current.NativeWindowHandle
    $cmd = switch ([string]$inputValue.args.state) {
      'minimize' { 6 }
      'maximize' { 3 }
      default { 9 }
    }
    [void][UltronNative]::ShowWindowAsync($handle, $cmd)
    [pscustomobject]@{ window = $window.Current.Name; state = $inputValue.args.state }
  }
  'release_input' {
    [UltronNative]::mouse_event(0x0004,0,0,0,[UIntPtr]::Zero)
    [UltronNative]::mouse_event(0x0010,0,0,0,[UIntPtr]::Zero)
    [UltronNative]::mouse_event(0x0040,0,0,0,[UIntPtr]::Zero)
    foreach ($vk in @(0x11, 0x10, 0x12, 0x5B)) {
      [UltronNative]::keybd_event([byte]$vk, 0, 2, [UIntPtr]::Zero)
    }
    [pscustomobject]@{ released = $true }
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
  const scriptPath = path.join(os.tmpdir(), `ultron-uia-${process.pid}.ps1`);
  if (!fs.existsSync(scriptPath) || fs.statSync(scriptPath).size !== Buffer.byteLength(script, 'utf8')) {
    fs.writeFileSync(scriptPath, script, 'utf8');
  }
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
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
