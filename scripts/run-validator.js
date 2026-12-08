const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const validatorArgs = ['site-validator.py', '--local-dir', '.', ...process.argv.slice(2)];
const candidates = process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'];

let result;
for (const bin of candidates) {
  result = spawnSync(bin, validatorArgs, {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (!result.error || result.error.code !== 'ENOENT') {
    break;
  }
}

if (result && result.error) {
  console.error(`Failed to run site-validator.py: ${result.error.message}`);
  process.exit(1);
}

process.exit(result && typeof result.status === 'number' ? result.status : 1);
