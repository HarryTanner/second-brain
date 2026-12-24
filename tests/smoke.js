// Browser smoke test. Serve the repo (python3 -m http.server 8765) then: node tests/smoke.js [screenshot-dir]
const { chromium } = require('playwright');
const assert = require('assert');
const shots = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = async (name) => { if (shots) { await page.waitForTimeout(600); await page.screenshot({ path: `${shots}/${name}.png` }); } };
  const count = (type) => page.evaluate((t) => SB.all(t).length, type);
  const clickNode = async (id) => { const [x, y] = await page.evaluate((i) => { const n = SB.map.byId.get(i); return SB.map.toScreen(n.x, n.y); }, id); await page.mouse.click(x, y); };

  await page.goto('http://localhost:8765/index.html?storage=browser');
  await page.click('#e-example');
  await page.waitForFunction(() => SB.all('city').length === 2);
  await page.waitForTimeout(400); await shot('1-universe');

  // Open the question by clicking it on the map.
  const qid = await page.evaluate(() => SB.all('question')[0].id);
  await page.click('#z-fit'); await page.waitForTimeout(600);
  await clickNode(qid);
  await page.waitForFunction((id) => location.hash === '#/n/' + id, qid);
  await shot('2-question');

  // Select a research line and add a note line-by-line.
  const rid = await page.evaluate(() => SB.all('research')[1].id);
  await clickNode(rid);
  await page.fill('#panel section textarea', 'Writing makes the list visible as a thing.');
  await page.fill('#panel input[placeholder^="p. 42"]', 'p. 81');
  const before = await count('note');
  await page.keyboard.press('Control+Enter');
  assert.strictEqual(await count('note'), before + 1, 'note added');
  await shot('3-research');

  // New question, new list via dialogs; connect two points.
  await page.click('#crumbs button'); await page.waitForTimeout(700);
  await page.click('#tools button:has-text("+ Question")');
  await page.fill('#dlg input', 'What does a catalogue forget?');
  await page.click('#dlg button[type=submit]');
  assert.strictEqual(await count('question'), 3);
  const ids = await page.evaluate(() => SB.all('question').map((q) => q.id));
  const conns = await count('connection');
  await page.keyboard.press('Escape'); await page.keyboard.press('c');
  await clickNode(ids[2]); await clickNode(ids[1]);
  await page.fill('#dlg textarea', 'inter-city link');
  await page.click('#dlg button[type=submit]');
  assert.strictEqual(await count('connection'), conns + 1, 'connection made');
  await shot('4-connected');

  // Everything must survive a reload from the Markdown files.
  await page.evaluate(() => SB.store.flush());
  const snapshot = await page.evaluate(() => SB.db.ents.size);
  await page.reload();
  await page.waitForFunction(() => window.SB && SB.all('city').length === 2);
  assert.strictEqual(await page.evaluate(() => SB.db.ents.size), snapshot, 'all entities reloaded');
  assert.strictEqual(await page.evaluate(() => SB.db.sources.size), 3, 'bibliography reloaded');
  const file = await page.evaluate(async () => { const n = SB.all('note').find((x) => x.locator === 'p. 81'); const d = await SB.store.root.getDirectoryHandle('notes'); return (await (await d.getFileHandle(n.id + '.md')).getFile()).text(); });
  assert(file.includes('[@goody1977domestication, p. 81]'), 'note file carries its citation');
  if (shots) console.log(file);
  assert.deepStrictEqual(errors, [], 'no console errors');
  await browser.close();
  console.log('smoke test passed');
})().catch((e) => { console.error(e); process.exit(1); });
