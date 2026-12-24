// No API key or login may ever be in the repository, now or in its history: node tests/secrets.js
const { execFileSync } = require('child_process'), path = require('path');
const git = (...a) => execFileSync('git', a, { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 28 });
const KEYS = /\b(sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AIza[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16}|xox[abp]-[A-Za-z0-9-]{20,})|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const FILES = /(^|\/)(\.env[^/]*|auth\.json|[^/]*credentials[^/]*|[^/]*\.(key|pem)|backup[^/]*\.json)$|^((sources|notes|questions|connections|hubs|projects|bibliography|cities|nodes|research|lists)\/|looking-at\.json$|MY-INSTRUCTIONS\.md$|\.claude\/(?!settings\.json$)|\.codex\/(?!config\.toml$))/;
if (!KEYS.test('sk-' + 'ant-' + 'a1'.repeat(20)) || KEYS.test('a task-list of ordinary words')) throw new Error('the check itself is broken');
const bad = [];
// What would be committed now: tracked files and new ones that are not ignored.
for (const f of git('ls-files', '-co', '--exclude-standard').split('\n').filter(Boolean)) {
  if (FILES.test(f)) bad.push(f + ' should not be committed');
  try { if (KEYS.test(require('fs').readFileSync(path.join(__dirname, '..', f), 'utf8'))) bad.push(f + ' holds what looks like a key'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
}
let commit = '';
for (const line of git('log', '--all', '-p', '--format=commit %h').split('\n')) { if (/^commit \w+$/.test(line)) commit = line; else if (KEYS.test(line)) bad.push(commit + ' holds what looks like a key'); }
for (const f of new Set(git('log', '--all', '--name-only', '--format=').split('\n').filter(Boolean))) if (FILES.test(f)) bad.push('the history holds ' + f);
if (bad.length) { console.error([...new Set(bad)].join('\n')); process.exit(1); }
console.log('no keys or logins in the repository');
