import {mkdirSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve, join} from 'node:path';

export function awsCommand(region, service, operation, input = {}) {
  // A private, short-lived paramfile avoids secret values in command arguments and logs.
  mkdirSync('work', {recursive: true});
  const directory = mkdtempSync(resolve('work/aws-request-'));
  const file = join(directory, 'input.json');
  try {
    writeFileSync(file, JSON.stringify(input), {mode: 0o600});
    const result = spawnSync(resolve('scripts/aws-local'), [service, operation, '--region', region, '--output', 'json', '--cli-input-json', `file://${file}`], {encoding: 'utf8', maxBuffer: 8 * 1024 * 1024});
    if (result.status !== 0) throw new Error(result.stderr?.trim() || 'AWS CLI failed');
    return result.stdout.trim() ? JSON.parse(result.stdout) : {};
  } finally { rmSync(directory, {recursive: true, force: true}); }
}
