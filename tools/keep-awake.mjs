// Keep the machine from idle-sleeping while Verse's runner has a job.
// Windows: PowerShell + SetThreadExecutionState (no display flag). macOS: caffeinate -i. Linux: systemd-inhibit on idle only.
// A manual sleep or shutdown is never blocked. The child exits when the runner exits, including a crash.
import { spawn } from 'node:child_process';

export const ES_CONTINUOUS = 0x80000000;
export const ES_SYSTEM_REQUIRED = 0x00000001;
const HOLD = (ES_CONTINUOUS | ES_SYSTEM_REQUIRED) >>> 0; // 0x80000001, display not required

/** on unless VERSE_KEEP_AWAKE is 0, false, or off. Pure. */
export function keepAwakeEnabled(env = process.env) {
  const v = String(env && env.VERSE_KEEP_AWAKE != null ? env.VERSE_KEEP_AWAKE : '1').trim().toLowerCase();
  return v !== '0' && v !== 'false' && v !== 'off';
}

/** the child that holds the assertion. pid is the runner; the child exits when that pid is gone. Pure. */
export function awakeCommand(platform, pid) {
  const id = String(Number(pid) || 0);
  if (platform === 'win32') {
    const ps = [
      "$c = 'using System; using System.Runtime.InteropServices; public class VerseAwake { [DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f); }'",
      'Add-Type -TypeDefinition $c | Out-Null',
      '$set = [VerseAwake]::SetThreadExecutionState',
      '$set.Invoke([uint32]' + HOLD + ') | Out-Null',
      'while (Get-Process -Id ' + id + ' -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 5; if (Get-Process -Id ' + id + ' -ErrorAction SilentlyContinue) { $set.Invoke([uint32]' + HOLD + ') | Out-Null } }',
      '$set.Invoke([uint32]' + (ES_CONTINUOUS >>> 0) + ') | Out-Null',
    ].join('; ');
    return { cmd: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', ps] };
  }
  if (platform === 'darwin') return { cmd: 'caffeinate', args: ['-i', '-w', id] };
  const inner = 'while kill -0 ' + id + ' 2>/dev/null; do sleep 5; done';
  return { cmd: 'systemd-inhibit', args: ['--what=idle', '--who=verse-runner', '--why=Verse has work running', '--mode=block', 'sh', '-c', inner] };
}

/** start() while a job runs, stop() when it is idle, on the way out, or on crash (exit). Logs one line each way. */
export function createAwake({ say = () => {}, env = process.env, platform = process.platform, pid = process.pid, spawnImpl = spawn } = {}) {
  let child = null, toldOff = false;
  const enabled = keepAwakeEnabled(env);
  return {
    enabled,
    start() {
      if (!enabled) { if (!toldOff) { toldOff = true; say('keep awake: off'); } return; }
      if (child) return;
      const spec = awakeCommand(platform, pid);
      try {
        child = spawnImpl(spec.cmd, spec.args, { stdio: 'ignore', windowsHide: true });
        child.on('error', () => { child = null; say('keep awake: unavailable'); });
        child.on('exit', () => { child = null; });
        say('keep awake: on');
      } catch (_) { child = null; say('keep awake: unavailable'); }
    },
    stop() {
      if (!child) return;
      try { child.kill(); } catch (_) {}
      child = null;
      say('keep awake: off');
    },
  };
}
