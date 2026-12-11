import { spawn } from 'node:child_process';
import path from 'node:path';
import electron from 'electron';

const runner = path.resolve('node_modules/vitest/vitest.mjs');
const child = spawn(electron, [runner, 'run', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
});
child.on('error', error => { console.error(error); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
