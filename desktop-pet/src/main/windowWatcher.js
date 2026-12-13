/*
 * Watches the other top-level windows on the desktop (Windows only).
 * A long-running PowerShell process uses Win32 + DWM APIs through inline C#
 * and prints one JSON snapshot per line: the foreground window plus every
 * visible app window with its real (DWM) frame rectangle in physical pixels.
 * No native node modules needed, so the app builds anywhere.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');

const PS_SCRIPT = String.raw`
param([int]$OwnPid)
$ErrorActionPreference = 'Stop'
$code = @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class PetWin {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
  [DllImport("dwmapi.dll", EntryPoint="DwmGetWindowAttribute")] public static extern int DwmGetInt(IntPtr h, int a, out int v, int s);

  public static void MakeDpiAware() {
    try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch {}
    try { SetProcessDPIAware(); } catch {}
  }

  public static string Snapshot(uint own) {
    var sb = new StringBuilder();
    IntPtr fg = GetForegroundWindow();
    sb.Append("{\"fg\":").Append(fg.ToInt64()).Append(",\"w\":[");
    bool first = true;
    var cls = new StringBuilder(64);
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h) || IsIconic(h)) return true;
      if (GetWindowTextLength(h) == 0) return true;
      int ex = GetWindowLong(h, -20);
      if ((ex & 0x80) != 0) return true; // WS_EX_TOOLWINDOW
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pid == own) return true;
      cls.Length = 0; GetClassName(h, cls, 64);
      string c = cls.ToString();
      if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd") return true;
      int cloaked = 0;
      if (DwmGetInt(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
      RECT r;
      if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) return true;
      if (r.R - r.L < 80 || r.B - r.T < 60) return true;
      if (!first) sb.Append(',');
      first = false;
      sb.Append("{\"h\":").Append(h.ToInt64())
        .Append(",\"x\":").Append(r.L).Append(",\"y\":").Append(r.T)
        .Append(",\"r\":").Append(r.R).Append(",\"b\":").Append(r.B)
        .Append(",\"m\":").Append(IsZoomed(h) ? 1 : 0).Append('}');
      return true;
    }, IntPtr.Zero);
    sb.Append("]}");
    return sb.ToString();
  }
}
"@
Add-Type -TypeDefinition $code -Language CSharp
[PetWin]::MakeDpiAware()
$last = ''
while ($true) {
  $s = [PetWin]::Snapshot([uint32]$OwnPid)
  if ($s -ne $last) { [Console]::Out.WriteLine($s); [Console]::Out.Flush(); $last = $s }
  Start-Sleep -Milliseconds 300
}
`;

class WindowWatcher extends EventEmitter {
  constructor() {
    super();
    this.proc = null;
    this.stopped = false;
    this.buf = '';
  }

  start() {
    if (process.platform !== 'win32') return; // other platforms: pet only uses the floor
    this.stopped = false;
    const file = path.join(os.tmpdir(), 'cloudpet-watcher.ps1');
    fs.writeFileSync(file, PS_SCRIPT, 'utf8');
    this.proc = spawn('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, '-OwnPid', String(process.pid),
    ], { windowsHide: true });
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => {
      this.buf += chunk;
      let idx;
      while ((idx = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, idx).trim();
        this.buf = this.buf.slice(idx + 1);
        if (!line) continue;
        try { this.emit('snapshot', JSON.parse(line)); } catch (_) { /* partial line */ }
      }
    });
    this.proc.stderr.on('data', (d) => console.warn('[watcher]', String(d).trim()));
    this.proc.on('exit', () => {
      this.proc = null;
      if (!this.stopped) setTimeout(() => this.start(), 3000); // self-heal
    });
  }

  stop() {
    this.stopped = true;
    if (this.proc) this.proc.kill();
  }
}

module.exports = { WindowWatcher };
