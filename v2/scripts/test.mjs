// Vitest fails on Windows when the working path has a lowercase drive letter (as in VS Code terminals).
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let root = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
if (process.platform === 'win32') root = root[0].toUpperCase() + root.slice(1);
const { status } = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)],
  { cwd: root, stdio: 'inherit' },
);
process.exit(status ?? 1);
