// The app opened as a file, on a real folder: node tests/folder.js [screenshot-dir]
// 1: undo, reinstalling with only backup.json kept, work done while closed. 2: an AI at work in the folder. 3: updating with one click. 4: Zotero, and the folder set-up. 5: projects, each in a window of its own.
// The parts run side by side, each in a browser and folder of its own; add 1 to 5 to run just one.
// Folder access is bridged to a temporary folder, because a test cannot press the browser's permission prompt.
const { chromium } = require('playwright');
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'second-brain-')), args = process.argv.slice(2), part = args.find((a) => /^[12345]$/.test(a)), shots = args.find((a) => a !== part);
const install = () => { for (const f of ['index.html', 'js', 'css']) fs.cpSync(path.join(root, f), path.join(dir, f), { recursive: true }); };
const at = (p) => path.join(dir, ...p);
const ops = {
  list: (p) => fs.readdirSync(at(p), { withFileTypes: true }).map((d) => [d.name, d.isDirectory() ? 'directory' : 'file']),
  exists: (p, kind) => fs.existsSync(at(p)) && fs.statSync(at(p)).isDirectory() === (kind === 'directory'),
  mkdir: (p) => { fs.mkdirSync(at(p), { recursive: true }); }, touch: (p) => { fs.closeSync(fs.openSync(at(p), 'a')); },
  read: (p) => [fs.readFileSync(at(p), 'utf8'), fs.statSync(at(p)).mtimeMs], write: (p, t) => { fs.writeFileSync(at(p), t); }, rm: (p) => { fs.rmSync(at(p), { recursive: true }); },
};
const bridge = () => {
  const missing = () => new DOMException('missing', 'NotFoundError');
  const file = (p) => ({ kind: 'file', name: p[p.length - 1], getFile: async () => { const [text, lastModified] = await disk('read', p); return new File([text], p[p.length - 1], { lastModified }); },
    createWritable: async () => { let t = ''; return { write: async (x) => { t += typeof x === 'string' ? x : x.text ? await x.text() : new TextDecoder().decode(x); }, close: () => disk('write', p, t) }; } });
  const folder = (p, name) => ({ kind: 'directory', name,
    getDirectoryHandle: async (n, o) => { const q = [...p, n]; if (!(await disk('exists', q, 'directory'))) { if (!o || !o.create) throw missing(); await disk('mkdir', q); } return folder(q, n); },
    getFileHandle: async (n, o) => { const q = [...p, n]; if (!(await disk('exists', q, 'file'))) { if (!o || !o.create) throw missing(); await disk('touch', q); } return file(q); },
    removeEntry: async (n) => { if (!(await disk('exists', [...p, n], 'file'))) throw missing(); await disk('rm', [...p, n]); },
    keys: async function* () { for (const [n] of await disk('list', p)) yield n; },
    entries: async function* () { for (const [n, k] of await disk('list', p)) yield [n, k === 'file' ? file([...p, n]) : folder([...p, n], n)]; } });
  // Tells the page at once when a file changes, as the browser does for a real folder.
  window.FileSystemObserver = class { constructor(f) { this.f = f; } async observe() { window.fileChanged = (p) => this.f([{ relativePathComponents: p }]); } disconnect() { window.fileChanged = null; } };
  window.showDirectoryPicker = async () => folder([], 'my-brain');
};
if (!part) {
  fs.rmSync(dir, { recursive: true }); let left = 5;
  for (const n of ['1', '2', '3', '4', '5']) require('child_process').spawn(process.execPath, [__filename, n, ...args], { stdio: 'inherit' }).on('exit', (code) => { if (code !== 0) process.exitCode = 1; if (!--left && !process.exitCode) console.log('folder test passed'); });
} else (async () => {
  const browser = await chromium.launch(), errors = []; let page;
  // GitHub, as the page sees it. `hub.key`: private, and opened only by that key.
  const hub = { files: null, key: null, spoil: null, sent: [] }, sha = (x) => require('crypto').createHash('sha1').update('blob ' + Buffer.byteLength(x) + '\0').update(x).digest('hex'), COMMIT = 'c'.repeat(40);
  const github = (url, auth) => {
    if (auth) hub.sent.push(url.host + ' ' + auth);
    const may = !hub.key || (url.host === 'api.github.com' && auth === 'Bearer ' + hub.key), p = url.pathname; if (!may) return null;
    if (/\/(contents|main)\/js\/version\.js$/.test(p)) return newest;
    if (!hub.files) return null;
    if (p.endsWith('/commits/main')) return COMMIT;
    if (p.endsWith('/git/trees/' + COMMIT)) return JSON.stringify({ truncated: false, tree: [...hub.files].map(([path, x]) => ({ path, type: 'blob', mode: '100644', sha: sha(x) })) });
    const at = p.split('/git/blobs/')[1], file = p.split('/' + COMMIT + '/')[1], hit = [...hub.files].find(([n, x]) => n === file || sha(x) === at);
    return hit ? (hit[0] === hub.spoil ? hit[1].slice(5) : hit[1]) : null;
  };
  let newest = fs.readFileSync(path.join(root, 'js/version.js'), 'utf8'); const asked = [];   // what GitHub answers; the test itself stays offline
  const open = async () => {
    page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 })).newPage();
    // (The stand-in for a folder cannot be remembered by the browser.)
    page.on('pageerror', (e) => !/IDBObjectStore.*could not be cloned/s.test(e.message) && errors.push(e.message)); page.on('console', (m) => (m.type() === 'error' || /Could not look/.test(m.text())) && !/status of 404/.test(m.text()) && errors.push(m.text()));
    await page.exposeFunction('disk', (op, ...a) => ops[op](...a)); await page.addInitScript(bridge);
    await page.route(/^https?:/, (r) => { asked.push(r.request().url()); const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, accept' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); const body = github(new URL(q.url()), q.headers().authorization); return r.fulfill(body == null ? { status: 404, headers: cors } : { body, headers: cors }); });
    await page.goto('file://' + path.join(dir, 'index.html'));
    await page.evaluate(() => { SB.store.remember = async () => {}; });
    await page.click('#w-folder');
  };
  const ready = () => page.waitForFunction(() => SB.store.ready && document.querySelector('#welcome').hidden);
  const shot = async (n) => { await page.waitForTimeout(500); if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
  const saved = () => page.evaluate(async () => { await SB.store.flush(); });
  const state = () => page.evaluate(() => [...SB.db.ents.values()].map(SB.canon).sort());
  const file = (d, n) => at([d, n]), write = (d, n, text) => { fs.mkdirSync(at([d]), { recursive: true }); fs.writeFileSync(file(d, n), text); }, read = (d, n) => fs.readFileSync(file(d, n), 'utf8'), until = (f, x) => page.waitForFunction(f, x, { timeout: 12000 });
  const md = (id, type, more, text = '') => '---\nid: ' + id + '\ntype: ' + type + '\nauthor: "ai:claude"\n' + (more ? more + '\n' : '') + '---\n\n' + text + '\n';
  const toast = (re) => page.waitForFunction((x) => new RegExp(x).test(document.querySelector('#toast').textContent), re, { timeout: 12000 }).catch(async () => { throw new Error('expected “' + re + '”, but it says: ' + await page.textContent('#toast')); });
  const example = async () => { await page.click('#e-example'); await until(() => SB.all('hub').length === 2); await saved(); };
  install(); await open(); await ready(); await example();
  const mine = await page.evaluate(() => SB.all('note').find((n) => /^Goody treats/.test(n.body)).id);

  if (part === '1') {
  // Close, delete everything but backup.json, copy the app back in: the same things in the same places, and what was done can still be undone.
  const full = () => page.evaluate(() => ({ cam: SB.map.cam, sel: SB.state.sel, focus: SB.state.focus, sources: [...SB.db.sources.keys()] })), things = await state();
  await page.evaluate((i) => { SB.get(i).body += ' More.'; SB.touch(SB.get(i)); }, mine); await saved(); const edited = await state();
  await page.evaluate(() => SB.app.focusOn(SB.all('connection')[1].id)); await page.waitForTimeout(300); await page.evaluate(() => SB.map.fly(210, 40, 1.1)); await page.waitForTimeout(2000); const view = await full();
  await page.close(); for (const f of fs.readdirSync(dir)) if (f !== 'backup.json') fs.rmSync(path.join(dir, f), { recursive: true });
  install(); await open(); await ready(); await page.waitForTimeout(500);
  assert.deepStrictEqual(await state(), edited); assert.deepStrictEqual(await full(), view, 'same view'); assert.strictEqual(fs.readdirSync(at(['notes'])).length, 8);
  await page.click('#btn-undo'); assert.deepStrictEqual(await state(), things, 'undo reaches back past the update'); await page.click('#btn-redo'); assert.deepStrictEqual(await state(), edited); await saved();
  // Opening again changes nothing and says nothing.
  const before = read('notes', mine + '.md'); await page.close(); await open(); await ready(); await page.waitForTimeout(300); assert.deepStrictEqual(await state(), edited); assert(await page.isHidden('#toast')); assert.strictEqual(read('notes', mine + '.md'), before);
  // Work done while the page is closed is there on opening, as one step. A file with a mistake stays as it is, and the map keeps what the backup has.
  await page.waitForTimeout(1300); await saved(); await page.close(); const other = JSON.parse(fs.readFileSync(at(['backup.json']), 'utf8')).entities.find((e) => /^Eco sep/.test(e.body)).id;
  write('notes', mine + '.md', before.replace('Goody treats', 'Goody handles')); write('notes', 'n-late.md', md('n-late', 'note', '', 'Written later. [@goody1977domestication, p. 9]')); write('notes', other + '.md', 'I broke this file'); fs.rmSync(file('questions', fs.readdirSync(at(['questions']))[0]));
  await open(); await ready(); assert.strictEqual(await page.textContent('#btn-ai'), 'AI: off'); await toast('was not used'); assert(await page.evaluate(([a, b]) => /^Goody handles/.test(SB.get(a).body) && SB.get('n-late').x != null && /^Eco sep/.test(SB.get(b).body), [mine, other]));
  assert.strictEqual(read('notes', other + '.md'), 'I broke this file'); assert.match(await page.getAttribute('#btn-undo', 'title'), /while this page was closed/); await page.click('#btn-undo'); assert.deepStrictEqual(await state(), edited); await saved(); assert(!fs.existsSync(file('notes', 'n-late.md')));
  // The folder of another app is left alone.
  await page.close(); const theirs = fs.readFileSync(at(['backup.json']), 'utf8').replace('"app": "second-brain"', '"app": "decision-second-brain"'); fs.writeFileSync(at(['backup.json']), theirs); await open(); await toast('another app'); assert.strictEqual(fs.readFileSync(at(['backup.json']), 'utf8'), theirs);
  // A brain written by the first version is converted, and only then are its old files removed.
  await page.close(); for (const f of fs.readdirSync(dir)) if (!/^(index\.html|js|css)$/.test(f)) fs.rmSync(path.join(dir, f), { recursive: true });
  write('cities', 'c-1.md', '---\nid: c-1\ntype: city\ntitle: Old town\n---\n'); write('nodes', 'q-1.md', '---\nid: q-1\ntype: question\ntitle: Why?\ncity: c-1\n---\n'); write('notes', 'n-1.md', '---\nid: n-1\ntype: note\nsource: a1\nlocator: p. 2\n---\n\nSeen.\n'); write('connections', 'x-1.md', '---\nid: x-1\ntype: connection\nfrom: q-1\nto: n-1\n---\n');
  await open(); await ready(); await saved(); assert.deepStrictEqual(await page.evaluate(() => [SB.get('c-1').type, SB.get('c-1').members, SB.get('x-1').members, SB.get('n-1').body]), ['hub', ['q-1'], ['q-1', 'n-1'], 'Seen. [@a1, p. 2]']); assert(fs.existsSync(file('questions', 'q-1.md')) && !fs.existsSync(file('nodes', 'q-1.md')) && !fs.existsSync(file('cities', 'c-1.md')));
  }

  if (part === '2') {
  // The AI button: there at every width; off until it is pressed, and then the files are not followed.
  const ai = page.locator('#btn-ai'), has = (i) => page.evaluate((x) => !!SB.get(x), i); assert.strictEqual(await ai.textContent(), 'AI: off');
  for (const width of [1440, 1100, 1000, 900, 801, 600, 390]) { await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(60);
    const wrong = await page.evaluate(() => [...document.querySelectorAll('#bar button')].filter((b) => { const r = b.getBoundingClientRect(); return b.offsetParent && !b.closest('#addmenu,#crumbs') && (r.x < 0 || r.right > innerWidth || !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))); }).map((b) => b.textContent));
    assert.deepStrictEqual(wrong, [], 'cut off or covered at ' + width); await shot('bar-' + width); }
  await page.setViewportSize({ width: 1440, height: 900 }); write('notes', 'n-off.md', md('n-off', 'note', '', 'Written while off')); await page.waitForTimeout(2500); assert(!(await has('n-off')));
  // …but when I change something it changed too, both edits are kept.
  write('notes', mine + '.md', read('notes', mine + '.md').replace('---\n\nGoody treats', '---\n\nGoody handles')); await page.evaluate((i) => { SB.get(i).kind = 'fact'; SB.touch(SB.get(i)); }, mine); await page.waitForTimeout(700); assert.match(read('notes', mine + '.md'), /kind: fact[^]*Goody handles/); await saved();
  await ai.click(); assert.strictEqual(await ai.textContent(), 'AI: on'); assert.match(await page.inputValue('#dlg [data-say]'), /AI-GUIDE\.md.*my-brain/); assert.match(await page.textContent('#dlg'), /^Work with an AIClaudeChatGPT[^]*uses up your own Claude plan[^]*Sonnet[^]*Talk to Claude/); await shot('guide-claude');
  await page.click('#dlg button:text-is("ChatGPT")'); assert.match(await page.textContent('#dlg'), /uses up your own ChatGPT plan[^]*Codex[^]*microphone/); await page.locator('#dlg .steps').last().scrollIntoViewIfNeeded(); await shot('guide-chatgpt'); await page.click('#dlg button:text-is("Close")');
  await ai.click(); await ai.click(); await page.waitForSelector('#dlg [data-say]'); await page.click('#dlg .check input'); await page.click('#dlg button:text-is("Close")'); await ai.click(); await ai.click(); await page.waitForTimeout(400); assert(!(await page.evaluate(() => document.querySelector('#dlg').open)), 'unless told not to'); assert.match(await page.textContent('#toast'), /How to use it/);
  await until(() => SB.map.byId.has('n-off')); assert(await page.evaluate(() => SB.map.byId.get('n-off').ai), 'marked as the AI’s'); await saved();
  // A change is seen at once when the browser reports it. A half-written file is not complained of.
  const watcher = fs.watch(dir, { recursive: true }, (_, f) => f && page.evaluate((q) => window.fileChanged && window.fileChanged(q), String(f).split(path.sep)).catch(() => {})), times = [];
  await page.evaluate(() => { SB.live.EVERY = 1e8; }); await page.waitForTimeout(1700);   // no more regular looks: only the browser's notice is left
  for (let i = 0; i < 4; i++) { const t0 = Date.now(); write('notes', 'n-fast' + i + '.md', '---\nid: n-f'); await page.waitForTimeout(60); write('notes', 'n-fast' + i + '.md', md('n-fast' + i, 'note', '', 'Fast ' + i)); await page.waitForFunction((x) => SB.map.byId.has(x), 'n-fast' + i, { polling: 20 }); times.push(Date.now() - t0); assert(!/was not used/.test(await page.textContent('#toast'))); await page.waitForTimeout(130 * i); }
  console.log('new notes on the map after ' + times.join(', ') + ' ms'); await saved(); watcher.close(); await page.evaluate(() => { SB.live.EVERY = 1500; SB.live.kick(); });
  // Notes, their source and the connection between them, written in any order; undone and done again exactly.
  const pre = await state(); write('connections', 'x-ong.md', md('x-ong', 'connection', 'title: "Writing: a technology"\nmembers: [n-ong-1, ' + mine + ']')); write('notes', 'n-ong-1.md', md('n-ong-1', 'note', 'kind: observation', 'Writing restructures consciousness. [@ong1982orality, p. 77]'));
  write('bibliography', 'ong1982orality.json', JSON.stringify([{ id: 'ong1982orality', 'citation-key': 'ong1982orality', type: 'book', title: 'Orality and Literacy', author: [{ family: 'Ong', given: 'Walter J.' }], issued: { 'date-parts': [[1982]] } }]));
  await until(() => SB.map.byId.has('x-ong') && SB.map.byId.has('n-ong-1') && SB.sourceEnt('ong1982orality') && SB.map.byId.has(SB.sourceEnt('ong1982orality').id)); await shot('live-change'); await saved();
  assert.match(read('notes', 'n-ong-1.md'), /^x: -?\d+$/m, 'its place is written into its file, for the AI to read'); assert.match(read('notes', 'n-ong-1.md'), /kind: observation[^]*p\. 77\]/);
  const post = await state(); let steps = 0; while (JSON.stringify(await state()) !== JSON.stringify(pre)) { assert(steps++ < 4); await page.click('#btn-undo'); } await saved(); await page.waitForTimeout(400); assert(!fs.existsSync(file('notes', 'n-ong-1.md')) && !fs.existsSync(file('bibliography', 'ong1982orality.json')));
  while (steps--) await page.click('#btn-redo'); assert.deepStrictEqual(await state(), post); await saved(); await page.waitForTimeout(400);
  // One new note tied to one of mine stands to the right of it. With its place given, its file is not touched.
  write('notes', 'n-next.md', md('n-next', 'note', '', 'Follows.')); write('connections', 'x-next.md', md('x-next', 'connection', 'members: ["n-off", "n-next"]')); await until(() => SB.map.byId.has('n-next')); assert(await page.evaluate(() => SB.get('n-next').x > SB.get('n-off').x));
  const placed = md('n-placed', 'note', 'x: 4000\ny: 4000', 'Far away.'); write('notes', 'n-placed.md', placed); await until(() => SB.map.byId.has('n-placed')); await saved(); assert.strictEqual(read('notes', 'n-placed.md'), placed);
  // I type a title while it edits the description of the same thing.
  await page.evaluate(() => SB.app.goTo(SB.get('x-ong'))); const box = page.locator('#panel textarea').nth(0); await box.fill('A technology'); await box.press('End');
  write('connections', 'x-ong.md', read('connections', 'x-ong.md').trimEnd() + '\n\nTheir description.\n'); await page.keyboard.type(' of'); await until(() => /Their description/.test(SB.get('x-ong').body)); await page.keyboard.type(' words'); await saved();
  assert.strictEqual(await page.evaluate(() => SB.get('x-ong').title), 'A technology of words'); assert.match(read('connections', 'x-ong.md'), /A technology of words[^]*Their description/); assert.match(await page.locator('#panel textarea').nth(1).inputValue(), /Their description/);
  // A note half typed in a source's panel, not added yet, is not lost either.
  await page.evaluate(() => SB.app.goTo(SB.sourceEnt('ong1982orality'))); await page.fill('#panel section textarea', 'Half a tho'); write('notes', 'n-mid.md', md('n-mid', 'note', '', 'Meanwhile.')); await until(() => SB.map.byId.has('n-mid')); await page.keyboard.type('ught'); assert.strictEqual(await page.inputValue('#panel section textarea'), 'Half a thought');
  // “This one”.
  await page.evaluate((i) => SB.app.goTo(SB.get(i)), mine); await page.waitForTimeout(500); assert.strictEqual(JSON.parse(fs.readFileSync(at(['looking-at.json']), 'utf8')).selected, mine);
  assert.deepStrictEqual(await page.evaluate(() => { const [a, b] = SB.map.toScreen(0, 0), [c, d] = SB.map.toScreen(10, 10); return [c > a, d > b]; }), [true, true], 'x is east, y is south');
  // Mistakes are explained and harmless; a second file for a source already here goes; a missing file is not a deletion; `deleted: true` is, and can be undone.
  write('notes', 'n-bad.md', '---\nid: n-bad\nkind:\n  - fact\n---\n'); await toast('n-bad\\.md was not used.*one line'); write('bibliography', 'bad.json', '[{"id": '); await toast('bad\\.json was not used'); write('notes', 'n-who.md', '---\nid: n-who\n---\nWho?\n'); await toast('who wrote it');
  write('connections', 'x-gone.md', md('x-gone', 'connection', 'members: ["n-off", "n-nowhere"]')); await toast('not there: n-nowhere');
  write('sources', 's-again.md', md('s-again', 'source', 'key: ong1982orality')); await until(() => SB.all('source').filter((s) => s.key === 'ong1982orality').length === 1); await page.waitForTimeout(2200); await saved(); assert(!fs.existsSync(file('sources', 's-again.md')));
  fs.rmSync(file('notes', 'n-mid.md')); await page.waitForTimeout(2500); assert(await has('n-mid'));
  const kept = await state(); write('notes', mine + '.md', read('notes', mine + '.md').replace('type: note', 'type: note\ndeleted: true')); await until((i) => !SB.get(i), mine); await saved(); assert(!fs.existsSync(file('notes', mine + '.md'))); await page.click('#toast button'); assert.deepStrictEqual(await state(), kept); await saved(); assert(fs.existsSync(file('notes', mine + '.md')));
  const b = JSON.parse(fs.readFileSync(at(['backup.json']), 'utf8')); assert(['n-off', 'n-ong-1', 'x-ong'].every((i) => b.entities.some((e) => e.id === i)) && b.bibliography.some((x) => x.name === 'ong1982orality.json') && b.history.undo.length, 'the backup holds what the AI wrote');
  }

  if (part === '3') {
  // An update: said once it is there, with the command for this computer; not again the same day.
  assert.deepStrictEqual([...new Set(asked)], ['https://raw.githubusercontent.com/HarryTanner/second-brain/main/js/version.js']);
  const settings = async () => { await page.click('#btn-store'); await page.click('#dlg button:text-is("Check for an update")'); }, real = newest; await settings(); await page.waitForFunction(() => /You are up to date/.test(document.querySelector('#toast').textContent));
  newest = newest.replace(/number: \d+/, 'number: 99').replace(/news: .*/, "news: 'It\\'s <b>new</b>.',"); await page.evaluate(() => { SB.update.check(); }); await page.waitForSelector('#dlg [data-update]'); await shot('update-popup');
  await page.click('#dlg summary:has-text("Terminal")'); assert.strictEqual(await page.inputValue('#dlg [data-command]'), "sh '" + dir + "/update.sh'"); const said = await page.textContent('#dlg'); assert.match(said, /Update available[^]*It's <b>new<\/b>\.[^]*Saved[^]*Open Terminal[^]*Enter[^]*index\.html/); assert(said.includes(dir)); await shot('update-terminal');
  await page.click('#dlg button:text-is("Windows")'); assert.match(await page.inputValue('#dlg [data-command]'), /^powershell .*update\.ps1$/); await page.click('#dlg button:text-is("Not now")');
  await page.evaluate(() => SB.update.check()); assert(!(await page.evaluate(() => document.querySelector('#dlg').open))); await settings(); await page.waitForSelector('#dlg [data-update]'); await page.click('#dlg button:text-is("Not now")'); newest = real;
  // Updating with one click. First: a file that arrives damaged, and one that cannot be written, change nothing.
  const tree = () => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => path.relative(dir, path.join(d.parentPath || d.path, d.name))).sort().map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
  const app = () => { const t = tree(); for (const f in t) if (/^(sources|notes|questions|connections|hubs|bibliography|backup)/.test(f)) delete t[f]; return t; };
  const release = (n) => { const v = fs.readFileSync(path.join(root, 'js/version.js'), 'utf8').replace(/number: \d+/, 'number: ' + n), m = new Map(); for (const f of ['index.html', 'AI-GUIDE.md', 'update.sh', '.claude/settings.json', ...['js', 'css'].flatMap((d) => fs.readdirSync(path.join(root, d)).map((x) => d + '/' + x))]) m.set(f, fs.readFileSync(path.join(root, f), 'utf8')); m.set('js/version.js', v); m.set('css/style.css', m.get('css/style.css') + '/* ' + n + ' é */'); m.set('js/new' + n + '.js', '// ' + n); m.set('notes/n-evil.md', 'never'); m.set('backup.json', 'never'); newest = v; hub.files = m; };
  const look = async () => { await page.keyboard.press('Escape'); await page.click('#btn-store'); await page.click('#dlg button:text-is("Check for an update")'); }, say = (re) => page.waitForFunction((x) => new RegExp(x).test((document.querySelector('#dlg [data-say]') || {}).textContent), re, { timeout: 12000 }).catch(async () => { throw new Error('expected ' + re + ', but it says: ' + await page.textContent('#dlg')); });
  const installed = async (n) => { await page.waitForFunction((x) => window.SB && SB.version && SB.version.number === x, n, { timeout: 15000 }); await page.waitForFunction((x) => document.querySelector('#toast').textContent.includes('up to date (version ' + x), n); await page.click('#w-folder'); await ready(); };
  fs.writeFileSync(at(['my letter.txt']), 'keep'); fs.writeFileSync(at(['js', 'gone.js']), '// old'); await saved(); await page.waitForTimeout(1300); await saved(); const data = await state(), app0 = app();
  release(50); hub.spoil = 'js/map.js'; await look(); await page.click('#dlg [data-update]'); await say('js/map.js did not arrive whole'); assert.deepStrictEqual(app(), app0); assert(await page.isVisible('#dlg button:has-text("Choose the ZIP file")')); hub.spoil = null;
  const put = ops.write; let broken = false; ops.write = (p, t) => { if (p.join('/') === 'js/store.js' && !broken) { broken = true; throw new Error('disk full'); } return put(p, t); }; hub.files.set('js/store.js', hub.files.get('js/store.js') + '\n//'); await page.click('#dlg [data-update]'); await say('old version was put back'); assert(broken); assert.deepStrictEqual(app(), app0); ops.write = put;
  await shot('16-put-back'); await page.click('#dlg [data-update]'); await installed(50); assert.deepStrictEqual(await state(), data);
  const holds = (n) => { const now = app(); for (const [f, x] of hub.files) if (!/^(notes|backup)/.test(f)) assert.strictEqual(now[f], x, f); assert.strictEqual(now['my letter.txt'], 'keep'); assert(!now['js/gone.js'] && !fs.existsSync(at(['notes', 'n-evil.md'])) && now['js/new' + n + '.js']); assert(JSON.parse(fs.readFileSync(at(['backup-before-update.json']), 'utf8')).entities.length); }; holds(50);
  // Private: with a ZIP file from GitHub, then with a key.
  const zipped = (n, broken) => { const z = fs.mkdtempSync(path.join(os.tmpdir(), 'second-brain-zip-')), top = path.join(z, 'app-main'); for (const [f, x] of hub.files) { fs.mkdirSync(path.dirname(path.join(top, f)), { recursive: true }); fs.writeFileSync(path.join(top, f), x); } require('child_process').execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1] + "/a", "zip", sys.argv[1], "app-main")', z]); const b = fs.readFileSync(z + '/a.zip'); fs.rmSync(z, { recursive: true }); if (broken) b[2000] ^= 255; return { name: 'a.zip', mimeType: 'application/zip', buffer: b }; };
  release(60); hub.key = 'github_pat_' + 'x'.repeat(30); await look(); await page.waitForSelector('#dlg summary:has-text("one click")'); assert(!(await page.isVisible('#dlg [data-update]'))); await shot('17-private');
  await page.setInputFiles('#dlg [data-zip]', zipped(60, true)); await say('not arrive whole'); await page.setInputFiles('#dlg [data-zip]', zipped(60)); await say('file is right'); await page.click('#dlg [data-update]'); await installed(60); holds(60);
  release(70); await look(); await page.click('#dlg summary:has-text("one click")'); const key = async (k) => { await page.fill('#dlg [data-key]', k); await page.click('#dlg button:text-is("Connect")'); };
  await key('gh' + 'p_' + 'a'.repeat(36)); await say('not a fine-grained key'); await key('github_pat_' + 'w'.repeat(30)); await say('does not open'); assert.strictEqual(await page.evaluate(() => SB.install.key()), ''); await key(hub.key); await say('Connected'); await shot('18-connected'); await page.click('#dlg [data-update]'); await installed(70); holds(70);
  release(80); await page.evaluate(() => { SB.update.check(); }); await page.waitForSelector('#dlg [data-update]'); assert.match(await page.textContent('#dlg'), /Version 80/, 'told of it without asking');
  assert(hub.sent.length && hub.sent.every((x) => x.startsWith('api.github.com ')), 'the key goes to one place'); await saved(); assert(!Object.values(tree()).some((x) => x.includes(hub.key)), 'and is in no file');
  await page.click('#dlg button:text-is("Forget the GitHub key")'); assert.strictEqual(await page.evaluate(() => SB.install.key()), ''); await page.click('#dlg button:text-is("Not now")'); assert.deepStrictEqual(await state(), data);
  
  }
  if (part === '4') {
  const guide = async () => { await page.click('#btn-bib'); await page.locator('#dlg button', { hasText: /^(Sync with Zotero|Zotero: connected)/ }).click(); await page.waitForSelector('[data-zotero]'); }, close = async () => { while (await page.evaluate(() => document.querySelector('#dlg').open)) { await page.click('#dlg button:text-is("Close")'); await page.waitForTimeout(80); } };
  const says = (re) => page.waitForFunction((x) => new RegExp(x).test(document.querySelector('[data-zotero]').textContent), re, { timeout: 9000 }).catch(async () => { throw new Error(re + ' expected: ' + await page.textContent('#dlg')); });
  const csl = (key, title, family, year, more) => ({ id: key, 'citation-key': key, type: 'book', title, author: [{ family, given: 'X' }], issued: { 'date-parts': [[String(year)]] }, ...more }), exported = (xs) => write('bibliography', 'My Library.json', '[\n' + xs.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
  const goody = await page.evaluate(() => { const s = SB.db.sources.get('goody1977domestication'); return { title: s.title, year: 1977 }; }), G = (t = goody.title) => csl('goodyDomestication1977', t, 'Goody', 1977), ong = csl('ongOrality1982', 'Orality and Literacy', 'Ong', 1982), eco = csl('ecoSign', 'A Theory of Semiotics', 'Eco', 1976), cites = (k) => page.evaluate((x) => SB.citing(x).length, k);
  // The AI is off, and stays off: Zotero is followed all the same, a half-written file included. Its own work is not a step to undo.
  await guide(); await says('Waiting for Zotero'); assert.match(await page.textContent('#dlg'), /my-brain”, then bibliography/); await shot('zotero-guide');
  write('bibliography', 'solo1999.json', JSON.stringify([csl('solo1999', 'Solo', 'Solo', 1999)])); await page.waitForTimeout(1800); assert.strictEqual(await page.evaluate(() => SB.bib.linked.size), 0, 'a source written by an AI is not taken for a library'); fs.rmSync(file('bibliography', 'solo1999.json'));
  const undo = await page.evaluate(() => SB.history.undo.length); write('bibliography', 'My Library.json', '[\n  {"id": "goo'); await page.waitForTimeout(300); exported([G(), ong, eco]);
  await says('Connected: My Library.json · 3 sources'); assert.strictEqual(await page.textContent('#btn-ai'), 'AI: off'); await says('1 source is here twice'); await shot('zotero-connected');
  assert.strictEqual(await page.evaluate(() => SB.history.undo.filter((s) => 'My Library.json' in s.bib).length), 0);
  // Joining the two copies: citations take Zotero's key. One step, undone and done again.
  const had = await cites('goody1977domestication'), pre = await state(), pbib = await page.evaluate(() => [...SB.bib.texts]); assert(had > 1);
  await page.click('[data-zotero] button.primary'); await says('Your citations now use'); assert.deepStrictEqual([await cites('goodyDomestication1977'), await cites('goody1977domestication')], [had, 0]); await close(); await saved(); assert.match(read('notes', mine + '.md'), /@goodyDomestication1977, ch\. 5\]/);
  assert(!(await page.evaluate(() => SB.db.sources.has('goody1977domestication')))); const post = await state(); await page.click('#btn-undo'); assert.deepStrictEqual(await state(), pre); assert.deepStrictEqual((await page.evaluate(() => [...SB.bib.texts])).sort(), pbib.sort()); await page.click('#btn-redo'); assert.deepStrictEqual(await state(), post); await saved();
  // Corrected, added and removed in Zotero: seen here; what is cited here is kept. Its file is never written to.
  exported([G('The Domestication (2nd ed.)'), eco, csl('new2020', 'New', 'New', 2020)]); await toast('From Zotero: 1 new, 1 changed, 1 removed\\.'); await saved(); assert.strictEqual(await page.evaluate(() => SB.db.sources.get('goodyDomestication1977').title), 'The Domestication (2nd ed.)');
  exported([eco]); await toast('2 removed.*1 removed source is used here'); await saved(); assert(read('bibliography', 'second-brain.json').includes('goodyDomestication1977')); assert.strictEqual(await page.evaluate(() => SB.db.sources.get('goodyDomestication1977').title), 'The Domestication (2nd ed.)');
  const theirs = read('bibliography', 'My Library.json'); await page.evaluate((i) => { SB.get(i).body += ' Mine.'; SB.touch(SB.get(i)); }, mine); await saved(); await page.click('#btn-undo'); await saved(); assert.strictEqual(read('bibliography', 'My Library.json'), theirs);
  assert.strictEqual(await page.evaluate(() => SB.bib.zoteroLink(SB.db.sources.get('ecoSign'))), 'zotero://select/items/@ecoSign');
  // Closed and opened again: still connected, caught up, and earlier steps can still be undone.
  const steps = await page.evaluate(() => SB.history.undo.length); assert(steps > undo); await page.close(); exported([eco, ong]); await open(); await ready(); await toast('From Zotero: 1 new'); assert(await page.evaluate(() => SB.db.sources.has('ongOrality1982') && SB.bib.linked.has('My Library.json'))); assert.strictEqual(await page.evaluate(() => SB.history.undo.length), steps);
  // Stop: the sources stay, and later exports are left alone.
  await page.waitForTimeout(400); await guide(); await page.click('#dlg button:text-is("Stop syncing")'); await says('Stopped'); await close(); exported([]); await page.waitForTimeout(2200); assert(await page.evaluate(() => SB.db.sources.has('ongOrality1982')));

  // The set-up. All in one folder: nothing to say. One level down, or elsewhere: said at once, with what to do.
  const look = async () => { await page.click('#btn-store'); await page.click('#dlg button:text-is("Folder set-up")'); await page.waitForSelector('[data-setup]'); return page.textContent('[data-setup]'); };
  for (const f of ['AI-GUIDE.md', 'CLAUDE.md']) fs.copyFileSync(path.join(root, f), at([f])); const t = await look(); assert.match(t, /✓App and brain in one folder[^]*✓The AI’s instructions[^]*✗Live notes[^]*✓Updates/); await page.click('#dlg button:text-is("Turn AI on")'); assert.match(await page.textContent('[data-setup]'), /✓Live notes/); await shot('setup-good'); await close();
  await page.close(); fs.mkdirSync(at(['second-brain'])); for (const f of ['index.html', 'js', 'css']) fs.renameSync(at([f]), at(['second-brain', f]));
  const outer = async () => { page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 })).newPage(); await page.exposeFunction('disk', (op, ...a) => ops[op](...a)); await page.addInitScript(bridge); await page.route(/^https?:/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: newest })); await page.goto('file://' + at(['second-brain', 'index.html'])); await page.evaluate(() => { SB.store.remember = async () => {}; }); };
  await outer(); assert.match(await page.textContent('#w-tree'), /second-brain\/├── index\.html← open this[^]*backup\.json[^]*└── projects\//); assert.match(await page.textContent('#w-steps'), /same top folder/); await shot('home'); await page.setViewportSize({ width: 390, height: 800 }); await shot('home-390'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('#w-folder'); await page.waitForSelector('[data-setup]'); assert.match(await page.textContent('[data-setup]'), /✗App and brain[^]*one level too deep: it is in “second-brain”, inside “my-brain”/); await shot('setup-wrong');
  await page.click('#dlg .check input'); await close(); await page.click('#btn-store'); await page.click('#dlg button:text-is("Reload from disk")'); await page.waitForTimeout(900); assert(!(await page.evaluate(() => document.querySelector('#dlg').open)), 'unless told not to');
  // When the browser no longer allows it, it says so instead of falling silent.
  await page.evaluate(() => { SB.live.set(true); SB.store.root.keys = () => { throw new DOMException('no', 'NotAllowedError'); }; }); await toast('no longer lets this page into');
  }
  if (part === '5') {
  // The stand-in for a folder is shared by both windows, but cannot be remembered by the browser: the second one opens it by hand.
  const idle = () => page.waitForTimeout(150), form = async (o) => { for (const k in o) await page.locator('#dlg .f', { hasText: k }).locator('input,textarea').first().fill(o[k]); await page.click('#dlg button[type=submit]'); };
  const setup = async (p) => { await p.exposeFunction('disk', (op, ...a) => ops[op](...a)); await p.addInitScript(bridge); p.on('pageerror', (e) => !/IDBObjectStore/.test(e.message) && errors.push('window 2: ' + e.message)); p.on('console', (m) => /Could not (follow|look)/.test(m.text()) && errors.push('window 2: ' + m.text())); await p.route(/^https?:/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: newest })); };
  const all = (p) => p.evaluate(() => [...SB.db.ents.values()].map(SB.canon).sort()), same = async (a, b) => { for (let n = 0; ; n++) { const [x, y] = [await all(a), await all(b)]; if (JSON.stringify(x) === JSON.stringify(y)) return; if (n > 40) assert.deepStrictEqual(x, y, 'both windows hold the same'); await a.waitForTimeout(50); } };
  const main = page, shown = (p) => p.evaluate(() => [...SB.map.byId.keys()].sort()), general = await main.evaluate(() => [...SB.db.ents.values()].map((e) => [e.id, e.x, e.y]));
  for (const width of [1440, 1100, 1000, 900, 801, 600, 390]) { await page.setViewportSize({ width, height: 800 }); await idle(); assert.deepStrictEqual(await page.evaluate(() => [...document.querySelectorAll('#bar button')].filter((b) => { const r = b.getBoundingClientRect(); return b.offsetParent && !b.closest('#addmenu,#crumbs') && (r.x < 0 || r.right > innerWidth || !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))); }).map((b) => b.textContent)), [], 'at ' + width); }
  await page.setViewportSize({ width: 1440, height: 900 });
  // A new project opens a window of its own.
  await page.click('#btn-projects'); await page.click('#dlg button:text-is("New Project…")'); await page.evaluate(() => { window.open = (u, n, f) => { window.opened = [u, n, f]; return {}; }; }); await form({ 'What is it called?': 'My essay' });
  await until(() => window.opened); const [url, , how] = await page.evaluate(() => window.opened); assert.match(url, /index\.html#\/p\/p-/); assert.match(how, /popup/); assert.strictEqual(fs.readdirSync(at(['projects'])).length, 1);
  const w = await page.context().newPage(); await setup(w); await w.goto(url); await w.evaluate(() => { SB.store.remember = async () => {}; }); await w.click('#w-folder'); await w.waitForFunction(() => SB.store.ready && document.querySelector('#welcome').hidden);
  assert.deepStrictEqual(await shown(w), []); assert.match(await w.textContent('#empty'), /My essay[^]*This project is empty/); assert.strictEqual(await w.title(), 'My essay · Second Brain'); page = w; await shot('project-empty');
  assert.deepStrictEqual([await main.evaluate(() => SB.windows.lead), await w.evaluate(() => SB.windows.lead)], [false, true], 'one window follows the files');
  // Bring in a quote, with what it is connected to; and a fact alone.
  await w.click('#e-bring'); await w.click('[data-bring] .kinds button:text-is("Facts")'); const quotes = await w.locator('[data-bring] .item').count(); assert(quotes >= 1); await w.locator('[data-bring] .item').first().click(); await until(() => SB.map.byId.size > 2); await shot('project-bring'); await w.click('[data-bring] button:text-is("Done")'); await idle(); await shot('project');
  const got = await shown(w), pull = await w.evaluate(() => { const q = SB.all('note').find((n) => n.kind === 'fact' && SB.map.byId.has(n.id)); return [q.id, ...SB.neighbours(q.id)].filter((i) => SB.get(i).type !== 'hub').every((i) => SB.map.byId.has(i)); }); assert(pull); assert(got.length < general.length);
  await same(main, w); assert.deepStrictEqual(await main.evaluate((g) => g.filter(([i, x, y]) => SB.get(i).x !== x || SB.get(i).y !== y), general), [], 'the whole map keeps its arrangement');
  // Moved here, not there. Taken out here, kept there. Undone from the other window.
  const one = got[0], places = () => w.evaluate((i) => SB.at(SB.get(i)), one), p0 = await places(); await w.evaluate((i) => { SB.map.on.move({ ent: SB.get(i), x: 3000, y: 900 }, 0, 0, true); }, one); assert.deepStrictEqual(await places(), { x: 3000, y: 900 }); await same(main, w);
  await main.click('#btn-undo'); await same(main, w); assert.deepStrictEqual(await places(), p0); assert.strictEqual(await w.evaluate(() => SB.history.redo.length), 1); await main.click('#btn-redo'); await same(main, w);
  // Something new, written here, is in the project and on the whole map; both windows' work is saved.
  const n0 = (await shown(w)).length; await w.click('#tools .primary'); await w.click('[data-add=note]'); await form({ 'The note': 'Only an essay thought' }); await until(() => SB.all('note').some((n) => n.body === 'Only an essay thought')); await same(main, w); assert((await shown(w)).length > n0);
  const fresh = await w.evaluate(() => SB.all('note').find((n) => n.body === 'Only an essay thought').id); assert(await main.evaluate((i) => SB.map.byId.has(i) && SB.get(i).x != null, fresh));
  // Connected with something from elsewhere: that comes in, with its own connections.
  const far = await w.evaluate(() => { const n = SB.all('note').find((x) => !SB.map.byId.has(x.id) && SB.connsOf(x.id).length); return { id: n.id, text: SB.title(n).slice(0, 25), near: SB.projects.around(n.id) }; }); assert(far.near.length);
  await w.evaluate((i) => SB.app.goTo(SB.get(i)), fresh); await w.click('#tools button:text-is("Connect")'); await w.click('#hint button:text-is("From another project…")'); await w.fill('#dlg input', far.text); await w.locator('#dlg .item').first().click(); await w.click('#hint button:text-is("Connect them")'); await form({ 'The idea that connects them': 'Across projects' });
  await until(([a, b]) => [a, ...b].every((i) => SB.map.byId.has(i)), [far.id, far.near]); await idle(); await shot('project-connected'); await same(main, w); assert(await main.evaluate(() => SB.all('connection').some((c) => c.title === 'Across projects' && c.x != null)));
  assert.deepStrictEqual(await w.evaluate(() => { const b = [...SB.map.byId.values()].map((n) => ({ x: n.x, y: n.y, ...n.box })); return b.filter((p, i) => b.some((q, j) => j > i && p.x + p.x0 < q.x + q.x1 && p.x + p.x1 > q.x + q.x0 && p.y + p.y0 < q.y + q.y1 && p.y + p.y1 > q.y + q.y0)).length; }), 0, 'no text covers another');
  const inside = (await shown(w)).length, chosen = await w.evaluate(() => SB.state.sel); await w.click('#panel button:text-is("Take out of this project")'); await idle(); assert.strictEqual((await shown(w)).length, inside - 1); assert(await main.evaluate((i) => SB.map.byId.has(i), chosen)); await same(main, w);
  // An AI writes while the project is looked at: it goes in there, once, with its place, in both windows.
  await w.click('#btn-ai'); await w.click('#dlg button:text-is("Close")'); await idle(); assert.strictEqual(await main.textContent('#btn-ai'), 'AI: on'); await w.bringToFront(); await w.waitForTimeout(500); assert.strictEqual(JSON.parse(fs.readFileSync(at(['looking-at.json']), 'utf8')).project, await w.evaluate(() => SB.state.project));
  write('notes', 'n-ai-p.md', md('n-ai-p', 'note', '', 'Into the essay. [@eco2009infinity, p. 1]')); await until(() => SB.map.byId.has('n-ai-p')); await until(() => SB.get('n-ai-p').x != null); await same(main, w); await w.waitForTimeout(700); assert.strictEqual(await main.evaluate(() => SB.all('source').filter((s) => s.key === 'eco2009infinity').length), 1);
  const steps = await w.evaluate(() => SB.history.undo.length); assert.strictEqual(await main.evaluate(() => SB.history.undo.length), steps);
  // It may also put things into a project itself, without a place.
  const pf = fs.readdirSync(at(['projects']))[0]; await saved(); const out = await w.evaluate(() => SB.all('question').concat(SB.all('note')).find((e) => !SB.map.byId.has(e.id)).id); write('projects', pf, read('projects', pf).replace(/^members: \[/m, 'members: ["' + out + '",')); await until((i) => SB.map.byId.has(i), out); await same(main, w);
  // Typing in one window arrives in the other, and a deletion stays a deletion, also in the backup.
  await w.evaluate((i) => SB.app.goTo(SB.get(i)), fresh); await w.locator('#panel textarea').first().fill('Changed in the essay'); await same(main, w); assert.strictEqual(await main.evaluate((i) => SB.get(i).body, fresh), 'Changed in the essay');
  await main.evaluate((i) => { SB.destroy(SB.get(i)); }, fresh); await same(main, w); await main.evaluate(() => SB.store.flush()); await w.evaluate(() => SB.store.flush()); await w.waitForTimeout(1800); assert(!fs.existsSync(file('notes', fresh + '.md'))); assert(!fs.readFileSync(at(['backup.json']), 'utf8').includes('"id": "' + fresh + '"'));
  // The project closed: the first window follows the files again. Opened anew from the backup alone, the project is as it was.
  const was = await w.evaluate(() => SB.canon(SB.projects.now())); await w.evaluate(() => SB.store.flush()); await w.close(); page = main; await until(() => SB.windows.lead); write('notes', 'n-later.md', md('n-later', 'note', '', 'After closing')); await until(() => SB.map.byId.has('n-later')); await saved(); const whole = await state(); await main.close();
  for (const f of ['projects', 'notes']) fs.rmSync(at([f]), { recursive: true }); await open(); await ready(); assert.deepStrictEqual(await state(), whole); assert.strictEqual(await page.evaluate(() => SB.canon(SB.all('project')[0])), was);
  // Deleting a project deletes nothing in it.
  const count = whole.length; await page.evaluate(() => { SB.destroy(SB.all('project')[0]); }); await saved(); assert.strictEqual((await state()).length, count - 1); assert.strictEqual(fs.readdirSync(at(['projects'])).length, 0); await page.click('#btn-undo'); assert.deepStrictEqual(await state(), whole);
  await page.click('#btn-store'); await page.click('#dlg button:text-is("How it all works")'); await page.click('#dlg summary:has-text("6. Start a project")'); await shot('primer');
  }
  assert.deepStrictEqual(errors, []);
  await browser.close(); fs.rmSync(dir, { recursive: true });
})().catch((e) => { console.error(e); process.exit(1); });
