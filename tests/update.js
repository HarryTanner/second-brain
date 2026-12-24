// The update routine on a real disk: node tests/update.js [screenshot-dir]
// Opens index.html as a file, with folder access bridged to a temporary folder (a test cannot press the browser's
// permission prompt), then deletes everything except backup.json, copies the app back in and opens it again.
const { chromium } = require('playwright');
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'second-brain-'));
const install = () => { for (const f of ['index.html', 'js', 'css']) fs.cpSync(path.join(root, f), path.join(dir, f), { recursive: true }); };
const at = (p) => path.join(dir, ...p);
const ops = {
  list: (p) => fs.readdirSync(at(p), { withFileTypes: true }).map((d) => [d.name, d.isDirectory() ? 'directory' : 'file']),
  exists: (p, kind) => fs.existsSync(at(p)) && fs.statSync(at(p)).isDirectory() === (kind === 'directory'),
  mkdir: (p) => { fs.mkdirSync(at(p), { recursive: true }); }, touch: (p) => { fs.closeSync(fs.openSync(at(p), 'a')); },
  read: (p) => fs.readFileSync(at(p), 'utf8'), write: (p, t) => { fs.writeFileSync(at(p), t); }, rm: (p) => { fs.rmSync(at(p), { recursive: true }); },
};
const bridge = () => {
  const missing = () => new DOMException('missing', 'NotFoundError');
  const file = (p) => ({ kind: 'file', name: p[p.length - 1], getFile: async () => new File([await disk('read', p)], p[p.length - 1]),
    createWritable: async () => { let t = ''; return { write: async (x) => { t += typeof x === 'string' ? x : await x.text(); }, close: () => disk('write', p, t) }; } });
  const folder = (p, name) => ({ kind: 'directory', name,
    getDirectoryHandle: async (n, o) => { const q = [...p, n]; if (!(await disk('exists', q, 'directory'))) { if (!o || !o.create) throw missing(); await disk('mkdir', q); } return folder(q, n); },
    getFileHandle: async (n, o) => { const q = [...p, n]; if (!(await disk('exists', q, 'file'))) { if (!o || !o.create) throw missing(); await disk('touch', q); } return file(q); },
    removeEntry: (n) => disk('rm', [...p, n]),
    entries: async function* () { for (const [n, k] of await disk('list', p)) yield [n, k === 'file' ? file([...p, n]) : folder([...p, n], n)]; } });
  window.showDirectoryPicker = async () => folder([], 'second-brain');
};
(async () => {
  const browser = await chromium.launch(), errors = [];
  const open = async () => {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.exposeFunction('disk', (op, ...a) => ops[op](...a)); await page.addInitScript(bridge);
    await page.goto('file://' + path.join(dir, 'index.html'));
    await page.evaluate(() => { SB.store.remember = async () => {}; });   // the stand-in folder cannot be stored like a real one
    await page.click('#w-folder'); await page.waitForFunction(() => SB.store.ready);
    return page;
  };
  const state = (page) => page.evaluate(() => ({ things: [...SB.db.ents.values()].map((e) => [e.id, e.type, e.title, e.body, e.x, e.y, e.members]).sort(), sources: [...SB.db.sources.keys()].sort(), cam: SB.map.cam, sel: SB.state.sel, focus: SB.state.focus }));

  install();
  let page = await open();
  await page.click('#e-example'); await page.waitForFunction(() => SB.all('hub').length === 2);
  await page.evaluate(() => SB.app.focusOn(SB.all('connection')[1].id)); await page.waitForTimeout(300);
  await page.evaluate(() => SB.map.fly(210, 40, 1.1)); await page.waitForTimeout(2000);
  const before = await state(page);
  await page.close();

  for (const f of fs.readdirSync(dir)) if (f !== 'backup.json') fs.rmSync(path.join(dir, f), { recursive: true });
  assert.deepStrictEqual(fs.readdirSync(dir), ['backup.json']);
  install();
  page = await open(); await page.waitForTimeout(500);
  assert.deepStrictEqual(await state(page), before, 'same things, same places, same view');
  assert.strictEqual(fs.readdirSync(path.join(dir, 'notes')).length, 8, 'Markdown files are back on disk');
  // An AI writes files into the open folder: they appear on the map, marked as its own.
  await page.click('#btn-ai'); await page.waitForSelector('#dlg section');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] + '/8-ai-dialog.png' });
  assert(fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8').includes('author: "ai:claude"'), 'instructions are in the folder');
  await page.click('#dlg button:has-text("Close")');
  const put = (f, t) => fs.writeFileSync(path.join(dir, f), t);
  put('notes/n-half.md', '---\nid: n-half\nty');                                   // caught half-written
  put('bibliography/ong1982orality.json', JSON.stringify([{ id: 'ong1982orality', 'citation-key': 'ong1982orality', type: 'book', title: 'Orality and Literacy', author: [{ family: 'Ong', given: 'Walter J.' }], issued: { 'date-parts': [[1982]] } }]));
  put('notes/n-ong-1.md', '---\nid: n-ong-1\ntype: note\nauthor: "ai:claude"\nkind: observation\n---\n\nWriting restructures consciousness. [@ong1982orality, p. 77]\n');
  put('notes/n-ong-2.md', '---\nid: n-ong-2\ntype: note\nauthor: "ai:claude"\nkind: fact\n---\n\nA second point.\n');
  put('connections/x-ong.md', '---\nid: x-ong\ntype: connection\nauthor: "ai:claude"\ntitle: "Writing: a technology"\nmembers: [n-ong-1, n-ong-2]\n---\n');
  await page.waitForFunction(() => SB.get('n-ong-1') && SB.get('x-ong') && SB.sourceEnt('ong1982orality'), null, { timeout: 12000 });
  put('notes/n-half.md', '---\nid: n-half\ntype: note\nauthor: "ai:claude"\n---\n\nNow finished.\n');
  await page.waitForFunction(() => SB.get('n-half'), null, { timeout: 12000 });
  assert.deepStrictEqual(await page.evaluate(() => ({ ai: ['n-ong-1', 'n-ong-2', 'x-ong', 'n-half'].every((i) => SB.isAI(SB.get(i)) && SB.map.byId.has(i) && SB.map.byId.get(i).ai), members: SB.get('x-ong').members, title: SB.get('x-ong').title })),
    { ai: true, members: ['n-ong-1', 'n-ong-2'], title: 'Writing: a technology' }, 'AI notes are on the map and marked');
  // A file changed outside while you type in another: your typing survives; then the AI corrects its own note.
  await page.evaluate(() => SB.app.goTo(SB.get('n-half'))); await page.fill('#panel textarea', 'My own edit.');
  put('notes/n-ong-2.md', fs.readFileSync(path.join(dir, 'notes/n-ong-2.md'), 'utf8').replace('A second point.', 'A corrected point.'));
  await page.waitForFunction(() => SB.get('n-ong-2').body === 'A corrected point.', null, { timeout: 12000 });
  await page.waitForTimeout(2600);
  assert.deepStrictEqual(await page.evaluate(() => [SB.get('n-half').body, document.querySelector('#panel textarea').value]), ['My own edit.', 'My own edit.']);
  assert(ops.read(['notes', 'n-half.md']).includes('My own edit.'));
  // How long from a file landing on disk to its point on the map (here without Chrome's own notification: the slow way).
  const waits = [];
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(150 * i); const t = Date.now();
    put('notes/n-t' + i + '.md', '---\nid: n-t' + i + '\ntype: note\nauthor: "ai:claude"\n---\n\nTimed ' + i + '\n');
    await page.waitForFunction((k) => SB.map.byId.has(k), 'n-t' + i); waits.push(Date.now() - t);
  }
  console.log('ms to appear, polling:', waits.join(' ')); assert(Math.max(...waits) < 2500);
  // A source on its own; a second file for a source already on the map is dropped; compass directions in the guide match the map.
  put('bibliography/yates1966memory.json', JSON.stringify([{ id: 'yates1966memory', 'citation-key': 'yates1966memory', type: 'book', title: 'The Art of Memory', author: [{ family: 'Yates', given: 'Frances A.' }], issued: { 'date-parts': [[1966]] } }]));
  for (const k of ['yates1966memory', 'ong1982orality']) put('sources/s-' + k + '.md', '---\nid: s-' + k + '\ntype: source\nauthor: "ai:claude"\nkey: ' + k + '\n---\n');
  await page.waitForFunction(() => SB.get('s-yates1966memory') && SB.get('s-yates1966memory').x != null, null, { timeout: 12000 }); await page.waitForTimeout(500);
  assert.deepStrictEqual(await page.evaluate(() => [SB.title(SB.get('s-yates1966memory')), SB.all('source').filter((s) => s.key === 'ong1982orality').length]), ['Yates 1966', 1]);
  assert(!fs.existsSync(path.join(dir, 'sources/s-ong1982orality.md')));
  assert(/^x: -?\d+$/m.test(ops.read(['sources', 's-yates1966memory.md'])), 'positions are written back for the AI to read');
  assert.deepStrictEqual(await page.evaluate(() => { const [a, b] = SB.map.toScreen(0, 0), [c, d] = SB.map.toScreen(10, 10); return [c > a, d > b]; }), [true, true], 'x is east, y is south');
  await page.evaluate(() => SB.app.goTo(SB.get('n-half'))); await page.waitForTimeout(1800);
  assert.strictEqual(JSON.parse(ops.read(['backup.json'])).view.sel, 'n-half', 'an AI can tell what is selected');
  // “Scrap that”: the AI takes back its own note, but cannot take back a person's.
  const mine = await page.evaluate(() => SB.all('note').find((n) => !SB.isAI(n)).id);
  for (const f of ['n-ong-2', mine]) put('notes/' + f + '.md', ops.read(['notes', f + '.md']).replace('type: note', 'type: note\nscrap: true'));
  await page.waitForFunction(() => !SB.get('n-ong-2'), null, { timeout: 12000 }); await page.waitForTimeout(900);
  assert(await page.evaluate((i) => !!SB.get(i), mine), 'your notes stay');
  assert(!fs.existsSync(path.join(dir, 'notes/n-ong-2.md')));
  const saved = JSON.parse(ops.read(['backup.json']));
  assert(!saved.entities.some((e) => e.id === 'n-ong-2') && ['n-ong-1', 'x-ong', 'n-half'].every((i) => saved.entities.some((e) => e.id === i)) && saved.ai && saved.bibliography.some((b) => b.name === 'ong1982orality.json'), 'the backup includes the AI notes');
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] + '/7-after-update.png' });
  assert.deepStrictEqual(errors, []);
  await browser.close(); fs.rmSync(dir, { recursive: true });
  console.log('update test passed');
})().catch((e) => { console.error(e); process.exit(1); });
