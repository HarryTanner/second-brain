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
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] + '/7-after-update.png' });
  assert.deepStrictEqual(errors, []);
  await browser.close(); fs.rmSync(dir, { recursive: true });
  console.log('update test passed');
})().catch((e) => { console.error(e); process.exit(1); });
