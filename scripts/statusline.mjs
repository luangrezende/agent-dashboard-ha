import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from '../src/config.mjs';
import { fromStatusLine } from '../src/limits.mjs';

let input = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) input += chunk;
try {
  const summary = fromStatusLine(JSON.parse(input));
  if (summary.limits.length) {
    const dir = dataDir();
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'limits.json');
    const temp = file + '.' + process.pid + '.tmp';
    writeFileSync(temp, JSON.stringify(summary), { mode: 0o600 });
    renameSync(temp, file);
    console.log(summary.limits.map(l => (l.family || (l.minutes === 300 ? '5h' : '7d')) + ' ' + l.pct + '%').join(' | '));
  } else {
    console.log('Claude Code');
  }
} catch {
  console.error('Could not capture Claude Code limits.');
  process.exitCode = 1;
}
