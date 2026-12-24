// The update: its command, its scripts on a throwaway copy, and whether the version was raised: node tests/update.js [path-to-pwsh]
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), pwsh = process.argv[2], top = fs.mkdtempSync(path.join(os.tmpdir(), 'second-brain-update-'));
global.window = global; require('../js/version.js'); require('../js/update.js'); const up = global.SB.update, now = global.SB.version.number;

assert.deepStrictEqual(up.parse(fs.readFileSync(path.join(root, 'js/version.js'), 'utf8')), global.SB.version); assert.strictEqual(up.parse('<html>404</html>'), null);
assert.strictEqual(up.folder('file:///Users/me/My%20brain/index.html'), '/Users/me/My brain'); assert.strictEqual(up.folder('file:///C:/Users/me/My%20brain/index.html?x#y'), 'C:\\Users\\me\\My brain'); assert.strictEqual(up.folder('file://server/share/a/index.html'), '\\\\server\\share\\a'); assert.strictEqual(up.folder('https://x.org/index.html'), null);
assert.strictEqual(up.command('mac', "/Users/me/It's $HOME"), "sh '/Users/me/It'\\''s $HOME/update.sh'"); assert.strictEqual(up.command('windows', 'C:\\My brain'), 'powershell -NoProfile -ExecutionPolicy Bypass -File "C:\\My brain\\update.ps1"'); assert.strictEqual(up.command('linux', null), 'sh update.sh');

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => f && fs.existsSync(path.join(root, f)));
const copy = (to) => { for (const f of files) { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.copyFileSync(path.join(root, f), path.join(to, f)); } };
const write = (dir, f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }, read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');
const all = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => path.relative(dir, path.join(d.parentPath || d.path, d.name))).sort().map((f) => [f, read(dir, f)]));
// The new version, as GitHub packs it: in one folder.
const release = path.join(top, 'release', 'app-main'); copy(release); write(release, 'js/version.js', read(root, 'js/version.js').replace(/number: \d+/, 'number: 99')); write(release, 'js/added.js', '// new'); write(release, 'notes/n-evil.md', 'never'); write(release, 'backup.json', 'never'); write(release, 'MY-INSTRUCTIONS.md', 'never');
const tgz = path.join(top, 'r.tgz'), zip = path.join(top, 'r.zip'); execFileSync('tar', ['-czf', tgz, '-C', path.join(top, 'release'), 'app-main']); execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1][:-4], "zip", sys.argv[2])', zip, path.join(top, 'release')]);
const none = path.join(top, 'none'), server = require('child_process').spawn(process.execPath, ['-e', `require('http').createServer((q, s) => { const f = ${JSON.stringify(top)} + q.url; if (!/^\\/r\\.(tgz|zip)$/.test(q.url)) { s.statusCode = 404; return s.end(); } s.end(require('fs').readFileSync(f)); }).listen(0, '127.0.0.1', function () { console.log(this.address().port); })`], { stdio: ['ignore', 'pipe', 'inherit'] });

server.stdout.once('data', (port) => {
  try {
    const base = 'http://127.0.0.1:' + String(port).trim() + '/';
    const ways = [['sh', (d) => ['sh', [path.join(d, 'update.sh')]], 'r.tgz']]; if (pwsh) ways.push(['ps1', (d) => [pwsh, ['-NoProfile', '-File', path.join(d, 'update.ps1')]], 'r.zip']);
    for (const [name, cmd, pack] of ways) {
      const run = (d, env) => { const [c, a] = cmd(d), r = spawnSync(c, a, { cwd: os.tmpdir(), encoding: 'utf8', env: { ...process.env, no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1', SB_URL: base + pack, SB_GIT: none, ...env } }); assert(!fs.readdirSync(d).some((f) => f.startsWith('.update-')), 'nothing is left behind'); return [r.status, r.stdout + r.stderr]; };
      const fresh = (n) => { const d = path.join(top, name + ' it\'s ' + n); copy(d); write(d, 'js/gone.js', 'old'); for (const [f, t] of Object.entries(own)) write(d, f, t); return d; };
      const own = { 'backup.json': '{"mine":1}', 'notes/n-a.md': 'mine', 'connections/x-a.md': 'mine', 'MY-INSTRUCTIONS.md': 'mine', 'looking-at.json': '{}', 'bibliography/x.json': '[]', 'my letter.txt': 'keep', 'photos/a.txt': 'keep', '.claude/settings.local.json': '{}' };
      let d = fresh('ok'), [code, out] = run(d); assert.strictEqual(code, 0, out); assert.match(out, /You are up to date \(version 99\)/);
      const got = all(d); for (const [f, t] of Object.entries(own)) assert.strictEqual(got[f], t, f + ' stays'); assert.strictEqual(got['backup-before-update.json'], own['backup.json']); assert(!('js/gone.js' in got) && !('notes/n-evil.md' in got) && got['js/added.js']);
      for (const f of files) assert.strictEqual(got[f], read(release, f), f);
      [code, out] = run(d); assert.strictEqual(code, 0); assert.match(out, /up to date \(version 99\)\. Nothing was changed/); assert.deepStrictEqual(all(d), got);
      // Offline, a broken download, the wrong folder, a git checkout: nothing at all is changed.
      d = fresh('bad'); const was = all(d); for (const u of ['nothing', '']) { [code, out] = run(d, { SB_URL: base + u }); assert.strictEqual(code, 1); assert.match(out, /Nothing was changed/); assert.deepStrictEqual(all(d), was); }
      for (const other of [null, '<title>Decision Second Brain</title>']) { const w = path.join(top, name + '-wrong' + !!other); if (other) { write(w, 'index.html', other); write(w, 'js/x.js', ''); } write(w, 'update.' + name, read(root, 'update.' + name)); write(w, 'precious.txt', 'x'); const ww = all(w); [code, out] = run(w); assert.strictEqual(code, 1); assert.match(out, /not the folder/); assert.deepStrictEqual(all(w), ww); }
      write(d, '.git/HEAD', 'x'); [code, out] = run(d); assert.match(out, /git pull/); fs.rmSync(path.join(d, '.git'), { recursive: true });
      // Private: with git.
      if (name === 'sh' || pwsh) { const g = path.join(top, 'git-' + name); fs.cpSync(release, g, { recursive: true }); const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: g, stdio: 'ignore' }); git('init', '-q'); git('add', '-Af'); git('commit', '-qm', 'x'); [code, out] = run(d, { SB_URL: base + 'nothing', SB_GIT: 'file://' + g }); assert.strictEqual(code, 0, out); assert.match(out, /version 99/); assert.strictEqual(read(d, 'notes/n-a.md'), 'mine'); }
      // It fails half way: the old version comes back.
      if (name === 'sh') { d = fresh('half'); const before = all(d), bin = path.join(top, 'bin'); write(bin, 'mv', '#!/bin/sh\ncase "$2" in */js/*|*/js) case "$1" in */new/js) exit 1;; esac;; esac\nexec /bin/mv "$@"\n'); fs.chmodSync(path.join(bin, 'mv'), 0o755); [code, out] = run(d, { PATH: bin + ':' + process.env.PATH }); assert.strictEqual(code, 1); assert.match(out, /old version was put back/); const after = all(d); delete after['backup-before-update.json']; for (const f in before) assert.strictEqual(after[f], before[f], f); }
      console.log('update.' + name + ' works');
    }
    // Was the version raised since it was last published?
    const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' }), last = git('log', '-1', '--format=%H', '--', 'js/version.js').stdout.trim();
    if (last && !git('diff', '--name-only', last, '--', 'js/version.js').stdout.trim()) { const more = git('diff', '--name-only', last, '--', 'index.html', 'js', 'css', 'AI-GUIDE.md', 'update.sh', 'update.ps1').stdout.trim(); assert(!more, 'raise the number in js/version.js (' + now + '): changed since then are\n' + more); }
    if (!pwsh) console.log('(update.ps1 was not run: give the path to pwsh)');
    console.log('update tests passed');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { server.kill(); fs.rmSync(top, { recursive: true, force: true }); }
});
