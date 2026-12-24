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

  // A question that follows from a note: linked to the note, shown as a new line out of it.
  const nid = await page.evaluate(() => SB.all('note').find((n) => n.locator === 'p. 81').id);
  await clickNode(nid);
  await page.click('#panel [data-follow=question]');
  await page.fill('#dlg input', 'Does the list make the thing, or find it?');
  await page.click('#dlg button[type=submit]');
  const follow = await page.evaluate((n) => { const q = SB.all('question').find((x) => x.title.startsWith('Does the list')); return { linked: SB.connsOf(q.id).some((c) => SB.other(c, q.id).id === n), onMap: SB.map.byId.has(q.id), noteInside: SB.membersOf(q).ids.has(n) }; }, nid);
  assert.deepStrictEqual(follow, { linked: true, onMap: true, noteInside: true }, 'question follows from the note');
  await shot('3b-follow-on');

  // Back on the main map: a free-standing note (no City), a question, and an inter-city connection.
  await page.click('#crumbs button'); await page.waitForTimeout(700);
  const add = async (type) => { await page.click('#tools button.primary'); await page.click(`#addmenu [data-add=${type}]`); };
  await page.evaluate(() => { SB.map.cam = { x: 800, y: -900, k: 1 }; });   // far from any City
  await add('note');
  await page.fill('#dlg textarea', 'A stray thought that belongs nowhere yet.');
  await page.click('#dlg button[type=submit]');
  const stray = await page.evaluate(() => { const n = SB.all('note').find((x) => x.body.startsWith('A stray')); return { city: n.city || null, placed: n.x != null, onMap: SB.map.byId.has(n.id), links: SB.connsOf(n.id).length }; });
  assert.deepStrictEqual(stray, { city: null, placed: true, onMap: true, links: 0 }, 'free-standing note');
  await add('question');
  await page.fill('#dlg input', 'What does a catalogue forget?');
  await page.click('#dlg button[type=submit]');
  assert.strictEqual(await page.evaluate(() => SB.all('question').find((q) => q.title.startsWith('What does')).city || null), null, 'question needs no City');
  await page.click('#z-fit'); await page.waitForTimeout(700);
  const ids = await page.evaluate(() => SB.all('question').map((q) => q.id));
  const conns = await count('connection');
  await page.keyboard.press('Escape'); await page.keyboard.press('c');
  await clickNode(ids[0]); await clickNode(ids[1]);
  await page.fill('#dlg textarea', 'inter-city link');
  await page.click('#dlg button[type=submit]');
  assert.strictEqual(await count('connection'), conns + 1, 'connection made');
  await shot('4-connected');

  // A quote added from the Add menu can cite the bibliography straight away.
  await add('note');
  await page.fill('#dlg textarea', 'The list relies on discontinuity rather than continuity.');
  await page.selectOption('#dlg select', 'quote');
  await page.fill('#dlg input[type=search]', 'goody');
  await page.click('#dlg .picklist .item');
  await page.fill('#dlg input[placeholder^="p. 42"]', 'p. 81');
  await page.click('#dlg button[type=submit]');
  const quote = await page.evaluate(() => { const n = SB.all('note').find((x) => x.body.startsWith('The list relies')); return { kind: n.kind, source: n.source, locator: n.locator, joined: !!SB.get(n.research), cite: !!document.querySelector('#panel .cite') }; });
  assert.deepStrictEqual(quote, { kind: 'quote', source: 'goody1977domestication', locator: 'p. 81', joined: true, cite: true }, 'quote cites the bibliography');
  await shot('4b-cited-quote');

  // Bibliography: import a Zotero CSL JSON export and a BibTeX file, search, start reading.
  const csl = [{ id: 'http://zotero.org/users/1/items/ABCD2345', type: 'book', title: 'Orality and Literacy', author: [{ family: 'Ong', given: 'Walter J.' }], issued: { 'date-parts': [['1982']] }, publisher: 'Methuen', 'publisher-place': 'London' },
    { id: 'http://zotero.org/users/1/items/EFGH2345', type: 'article-journal', title: 'The Consequences of Literacy', author: [{ family: 'Goody', given: 'Jack' }, { family: 'Watt', given: 'Ian' }], issued: { 'date-parts': [[1963]] }, 'container-title': 'Comparative Studies in Society and History', volume: '5', issue: '3', page: '304-345' }];
  await page.click('#btn-bib');
  await page.setInputFiles('#file', { name: 'My Library.json', mimeType: 'application/json', buffer: Buffer.from('\uFEFF' + JSON.stringify(csl)) });
  await page.waitForFunction(() => SB.db.sources.size === 5);
  await page.setInputFiles('#file', [{ name: 'extra.bib', mimeType: 'text/plain', buffer: Buffer.from('@book{havelock1963preface, title={Preface to Plato}, author={Havelock, Eric A.}, year={1963}, publisher={Harvard University Press}}') },
    { name: 'copy of library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(csl)) }]);
  await page.waitForFunction(() => SB.db.sources.size === 6);   // the duplicate export adds nothing
  await page.waitForTimeout(300);
  assert.strictEqual(await page.evaluate(() => SB.bib.zoteroLink(SB.db.sources.get('ong1982orality'))), 'zotero://select/library/items/ABCD2345');
  await page.fill('#dlg input[type=search]', 'literacy');
  assert.strictEqual(await page.locator('#dlg .picklist .item').count(), 2, 'search narrows the list');
  await shot('5-bibliography');
  await page.click('#dlg .picklist .item >> nth=0');
  await page.click('#dlg .src-open button.primary');
  const read = await page.evaluate(() => { const r = SB.all('research').find((x) => x.source === 'goody1963consequences'); return r && { sel: SB.state.sel === r.id, onMap: SB.map.byId.has(r.id) }; });
  assert.deepStrictEqual(read, { sel: true, onMap: true }, 'reading a source from the bibliography, free-standing');
  await shot('6-free-research');

  // Everything must survive a reload from the Markdown files.
  await page.evaluate(() => SB.store.flush());
  const snapshot = await page.evaluate(() => SB.db.ents.size);
  await page.reload();
  await page.waitForFunction(() => window.SB && SB.all('city').length === 2);
  assert.strictEqual(await page.evaluate(() => SB.db.ents.size), snapshot, 'all entities reloaded');
  assert.strictEqual(await page.evaluate(() => SB.db.sources.size), 6, 'bibliography reloaded');
  const file = await page.evaluate(async () => { const n = SB.all('note').find((x) => x.locator === 'p. 81'); const d = await SB.store.root.getDirectoryHandle('notes'); return (await (await d.getFileHandle(n.id + '.md')).getFile()).text(); });
  assert(file.includes('[@goody1977domestication, p. 81]'), 'note file carries its citation');
  if (shots) console.log(file);
  assert.deepStrictEqual(errors, [], 'no console errors');
  await browser.close();
  console.log('smoke test passed');
})().catch((e) => { console.error(e); process.exit(1); });
