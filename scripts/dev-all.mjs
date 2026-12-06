// Runs the API (server/) and the website (Vite) together in one terminal; Ctrl+C stops both.
// Used by `npm run all` and `npm run go`.
import { spawn } from 'node:child_process';

const run = (name, args, color) => {
  const child = spawn('npm', args, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const tag = `\x1b[${color}m[${name}]\x1b[0m `;
  const print = (stream, out) => stream.on('data', (d) => String(d).split(/\r?\n/).filter(Boolean).forEach((l) => out.write(tag + l + '\n')));
  print(child.stdout, process.stdout);
  print(child.stderr, process.stderr);
  child.on('exit', (code) => { console.log(`${tag}stopped (${code ?? 'signal'})`); stop(); });
  return child;
};

const children = [run('api', ['run', 'api'], 35), run('web', ['run', 'dev'], 36)];
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  children.forEach((c) => { try { c.kill(); } catch { /* already stopped */ } });
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
console.log('\n  BRANDORA is starting. Open http://localhost:5173 (Ctrl+C to stop)\n');
