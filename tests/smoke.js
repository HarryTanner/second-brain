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
  const clickNode = async (id) => { const [x, y] = await page.evaluate((i) => { const n = SB.map.byId.get(i); return SB.map.toScreen(n.x, n.y); }, id); await page.mouse.click(x, y); await page.waitForTimeout(400); };
  const find = (type, text) => page.evaluate(([t, s]) => (SB.all(t).find((e) => (e.title || e.body || '').includes(s)) || {}).id, [type, text]);
  const add = async (type) => { await page.click('#tools button.primary'); await page.click(`#addmenu [data-add=${type}]`); };
  const submit = () => page.click('#dlg button[type=submit]');

  await page.route(/^https:/, (r) => r.fulfill({ body: require('fs').readFileSync(__dirname + '/../js/version.js', 'utf8'), headers: { 'access-control-allow-origin': '*' } }));   // GitHub: no update
  await page.goto('http://localhost:8765/index.html?storage=browser');
  await page.click('#e-example');
  await page.waitForFunction(() => SB.all('hub').length === 2);
  await page.waitForTimeout(400); await shot('1-everything');
  const q = await find('question', 'Why did writing'), x2 = await find('connection', 'argument without'), x1 = await find('connection', 'come before prose');
  assert.strictEqual(await page.evaluate((id) => SB.hubsOf(id).length, x2), 2, 'a connection can sit in two hubs');

  // A note that follows from a question and cites a source with a page.
  await clickNode(q);
  await page.click('#panel [data-follow=note]');
  await page.fill('#dlg textarea', 'The list relies on discontinuity rather than continuity.');
  await page.selectOption('#dlg select', 'quote');
  await page.fill('#dlg input[type=search]', 'goody');
  await page.click('#dlg .picklist .item');
  await page.fill('#dlg input[placeholder^="p. 42"]', 'p. 81');
  await submit();
  const n = await find('note', 'The list relies');
  assert.deepStrictEqual(await page.evaluate(([n, q]) => { const e = SB.get(n); return { body: e.body, kind: e.kind, linked: SB.connsOf(n).some((c) => c.members.includes(q)), refs: document.querySelectorAll('#panel .refs .cite').length }; }, [n, q]),
    { body: 'The list relies on discontinuity rather than continuity. [@goody1977domestication, p. 81]', kind: 'quote', linked: true, refs: 1 }, 'note cites its source inline and follows the question');

  // A question that follows from that note.
  await page.click('#panel [data-follow=question]');
  await page.fill('#dlg input', 'Does the list make the thing, or find it?');
  await submit();
  const q3 = await find('question', 'Does the list make');
  assert(await page.evaluate(([a, b]) => SB.connsOf(a).some((c) => c.members.includes(b)), [q3, n]), 'question is connected to the note it came from');
  await shot('2-follow-on');

  // Connect three things at once and name the idea; then connect that connection to another connection.
  await page.keyboard.press('Escape'); await page.click('#z-fit'); await page.waitForTimeout(700);
  await page.keyboard.press('c');
  for (const id of [q3, n, await find('note', 'My own lists')]) await clickNode(id);
  await page.click('#hint button.primary');
  await page.fill('#dlg input', 'Lists manufacture their objects');
  await submit();
  const idea = await find('connection', 'Lists manufacture');
  assert.strictEqual(await page.evaluate((id) => SB.get(id).members.length, idea), 3, 'a connection joins three things');
  await page.click('#panel button:has-text("+ Connect to")');
  await page.fill('#dlg input', 'come before prose');
  await page.click('#dlg .picklist .item');
  await submit();
  assert(await page.evaluate(([a, b]) => SB.all('connection').some((c) => c.members.length === 2 && c.members.includes(a) && c.members.includes(b)), [idea, x1]), 'a connection between connections');

  // A connection can cite a source too.
  await clickNode(idea);
  await page.click('#panel [data-cite]');
  await page.fill('#dlg input[type=search]', 'eco');
  await page.click('#dlg .picklist .item');
  await page.fill('#dlg input', 'p. 113');
  await submit();
  assert.strictEqual(await page.evaluate((id) => SB.get(id).body, idea), '[@eco2009infinity, p. 113]', 'connection cites a source with a page');
  await shot('3-connection');

  // A free-standing note: in no hub, connected to nothing.
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await add('note');
  await page.fill('#dlg textarea', 'A stray thought that belongs nowhere yet.');
  await submit();
  const stray = await find('note', 'A stray thought');
  assert.deepStrictEqual(await page.evaluate((id) => [SB.connsOf(id).length, SB.hubsOf(id).length, SB.map.byId.has(id)], stray), [0, 0, true], 'free-standing note');

  // A hub groups things without owning them.
  await page.keyboard.press('Escape');
  await add('hub');
  await page.fill('#dlg input', 'Loose ends');
  await submit();
  await clickNode(stray); await clickNode(x2);
  await page.click('#hint button.primary');
  const hub = await find('hub', 'Loose ends');
  assert.deepStrictEqual(await page.evaluate(([h, a, b]) => [SB.get(h).members.join() === [a, b].join(), SB.hubsOf(b).length], [hub, stray, x2]), [true, 3], 'hub membership is not exclusive');

  // Every text is on the map in full, and no two blocks cover each other.
  const long = 'Every word of this has to be there. '.repeat(40).trim() + ' END';
  await page.keyboard.press('Escape');
  await add('note'); await page.fill('#dlg textarea', long); await submit();
  const texts = await page.evaluate(() => {
    const ns = SB.map.scene.nodes, over = [];
    for (const a of ns) for (const b of ns) if (a.id < b.id && a.x + a.box.x0 < b.x + b.box.x1 && a.x + a.box.x1 > b.x + b.box.x0 && a.y + a.box.y0 < b.y + b.box.y1 && a.y + a.box.y1 > b.y + b.box.y0) over.push(a.id + '/' + b.id);
    const squash = (t) => t.replace(/\s+/g, ''), missing = ns.filter((n) => !squash(n.block.lines.map((l) => l.t).join('')).includes(squash(SB.readable(n.ent.body)))).map((n) => n.id);
    return { over, missing };
  });
  assert.deepStrictEqual(texts, { over: [], missing: [] }, 'all text visible, nothing covered');
  await shot('3c-long');

  // Bibliography: import a Zotero CSL JSON export and a BibTeX file; duplicates add nothing; paste a reference.
  const csl = [{ id: 'http://zotero.org/users/1/items/ABCD2345', type: 'book', title: 'Orality and Literacy', author: [{ family: 'Ong', given: 'Walter J.' }], issued: { 'date-parts': [['1982']] }, publisher: 'Methuen', 'publisher-place': 'London' },
    { id: 'http://zotero.org/users/1/items/EFGH2345', type: 'article-journal', title: 'The Consequences of Literacy', author: [{ family: 'Goody', given: 'Jack' }, { family: 'Watt', given: 'Ian' }], issued: { 'date-parts': [[1963]] }, 'container-title': 'Comparative Studies in Society and History', volume: '5', issue: '3', page: '304-345' }];
  await page.click('#btn-bib');
  await page.setInputFiles('#file', { name: 'My Library.json', mimeType: 'application/json', buffer: Buffer.from('\uFEFF' + JSON.stringify(csl)) });
  await page.waitForFunction(() => SB.db.sources.size === 5);
  await page.setInputFiles('#file', [{ name: 'extra.bib', mimeType: 'text/plain', buffer: Buffer.from('@book{havelock1963preface, title={Preface to Plato}, author={Havelock, Eric A.}, year={1963}, publisher={Harvard University Press}}') },
    { name: 'copy of library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(csl)) }]);
  await page.waitForFunction(() => SB.db.sources.size === 6);
  await page.waitForTimeout(300);
  await page.click('#dlg button:has-text("Add a source")');
  await page.fill('#dlg textarea', '@book{mcluhan1962gutenberg, title={The Gutenberg Galaxy}, author={McLuhan, Marshall}, year={1962}, publisher={University of Toronto Press}}');
  await submit();
  await page.waitForFunction(() => SB.db.sources.has('mcluhan1962gutenberg'));
  // …and one filled in as in Zotero: two authors and an editor, last and first names apart.
  await page.click('#dlg button:has-text("Add a source")');
  await page.selectOption('#dlg select >> nth=0', 'chapter');
  await page.fill('#dlg [data-f=title]', 'The Consequences of Lists');
  await page.fill('#dlg .creator >> nth=0 >> [data-c=last]', 'Goody'); await page.fill('#dlg .creator >> nth=0 >> [data-c=first]', 'Jack');
  await page.click('#dlg .creator >> nth=0 >> button[title^="Add another"]');
  await page.fill('#dlg .creator >> nth=1 >> [data-c=last]', 'Watt'); await page.fill('#dlg .creator >> nth=1 >> [data-c=first]', 'Ian');
  await page.click('#dlg .creator >> nth=1 >> button[title^="Add another"]');
  await page.selectOption('#dlg .creator >> nth=2 >> select', 'editor');
  await page.fill('#dlg .creator >> nth=2 >> [data-c=last]', 'Ong'); await page.fill('#dlg .creator >> nth=2 >> [data-c=first]', 'Walter J.');
  await page.fill('#dlg [data-f=issued]', '1968'); await page.fill('#dlg [data-f=container-title]', 'Literacy in Traditional Societies'); await page.fill('#dlg [data-f=page]', '27-68');
  await submit();
  await page.waitForFunction(() => SB.db.sources.has('goody1968consequences'));
  assert.deepStrictEqual(await page.evaluate(() => { const c = SB.db.sources.get('goody1968consequences'); return [c.type, c.author, c.editor, c.issued, SB.bib.short(c)]; }),
    ['chapter', [{ family: 'Goody', given: 'Jack' }, { family: 'Watt', given: 'Ian' }], [{ family: 'Ong', given: 'Walter J.' }], { 'date-parts': [[1968]] }, 'Goody & Watt 1968'], 'creators are kept as separate names');
  await page.fill('#dlg input[type=search]', 'orality');
  assert.strictEqual(await page.locator('#dlg .picklist .item').count(), 1, 'search narrows the list');
  await shot('4-bibliography');
  await page.click('#dlg .picklist .item >> nth=0');
  await page.click('#dlg .src-open button.primary');
  const ong = await page.evaluate(() => { const s = SB.sourceEnt('ong1982orality'); return s && { sel: SB.state.sel === s.id, onMap: SB.map.byId.has(s.id), zotero: SB.bib.zoteroLink(SB.db.sources.get(s.key)) }; });
  assert.deepStrictEqual(ong, { sel: true, onMap: true, zotero: 'zotero://select/library/items/ABCD2345' }, 'a source from the bibliography goes on the map');

  // Notes taken from a source, line by line, each with its page.
  await page.fill('#panel section textarea', 'Writing restructures consciousness.');
  await page.fill('#panel input[placeholder^="p. 42"]', 'p. 77');
  await page.keyboard.press('Enter');
  assert.strictEqual(await page.evaluate(() => SB.citing('ong1982orality').map((e) => e.body).join()), 'Writing restructures consciousness. [@ong1982orality, p. 77]');
  await shot('5-source');

  // Focus shows one thing and what it touches; everything is still there afterwards.
  const total = await page.evaluate(() => SB.map.scene.nodes.length);
  await page.evaluate((id) => SB.app.focusOn(id), x2); await page.waitForTimeout(500);
  const focused = await page.evaluate(() => SB.map.scene.nodes.length);
  assert(focused > 3 && focused < total, 'focus narrows the map');
  await shot('6-focus');
  await page.click('#crumbs button'); await page.waitForTimeout(500);
  assert.strictEqual(await page.evaluate(() => SB.map.scene.nodes.length), total);

  // Undo: typing is one step, deleting comes back with its connections, moving is a step of its own.
  const all = () => page.evaluate(() => JSON.stringify([...SB.db.ents.values()].map(SB.canon).sort())), was = await all();
  await page.evaluate((id) => SB.app.goTo(SB.get(id)), idea); await page.fill('#panel textarea >> nth=0', 'Lists make'); await page.keyboard.type(' things up'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  assert.notStrictEqual(await all(), was); await page.click('#btn-undo'); assert.strictEqual(await all(), was, 'typing is undone in one step');
  await page.evaluate((id) => SB.app.goTo(SB.get(id)), idea); await page.click('#panel button.danger'); await submit(); assert(!(await page.evaluate((id) => SB.get(id), idea)));
  await page.keyboard.press('Control+z'); assert.strictEqual(await all(), was, 'a deletion is undone, with everything that pointed at it'); await page.keyboard.press('Control+Shift+z'); assert(!(await page.evaluate((id) => SB.get(id), idea))); await page.click('#btn-undo'); assert.strictEqual(await all(), was);

  // Everything must survive a reload from the Markdown files.
  await page.evaluate(() => SB.store.flush());
  const snapshot = await page.evaluate(() => SB.db.ents.size);
  await page.reload();
  await page.waitForFunction(() => window.SB && SB.store.ready && SB.all('hub').length === 3 && SB.db.sources.size === 8);
  assert.strictEqual(await page.evaluate(() => SB.db.ents.size), snapshot, 'all entities reloaded');
  assert.strictEqual(await page.evaluate(() => SB.db.sources.size), 8, 'bibliography reloaded');
  const file = await page.evaluate(async (id) => { const d = await SB.store.root.getDirectoryHandle('notes'); return (await (await d.getFileHandle(id + '.md')).getFile()).text(); }, n);
  assert(file.includes('[@goody1977domestication, p. 81]') && !/^source:/m.test(file), 'note file carries its citation inline');

  // Backup: backup.json mirrors the brain; delete every other file and the brain is rebuilt from it.
  const wipe = () => page.evaluate(async () => { await SB.store.flush(); for (const d of ['sources', 'notes', 'questions', 'connections', 'hubs', 'bibliography']) await SB.store.root.removeEntry(d, { recursive: true }); });
  const backup = await page.evaluate(async () => { await SB.store.flush(); return SB.store.readBackup(); });
  assert.deepStrictEqual([backup.entities.length, backup.bibliography.length > 2], [snapshot, true], 'backup.json holds everything');
  await wipe();
  await page.reload();
  await page.waitForFunction((n) => window.SB && SB.store.ready && SB.db.ents.size === n && SB.db.sources.size === 8, snapshot);
  await page.waitForTimeout(500);
  assert.strictEqual(await page.evaluate(async () => { let n = 0; for await (const _ of (await SB.store.root.getDirectoryHandle('notes')).entries()) n++; return n; }), await count('note'), 'note files were rebuilt');
  // The update routine: close, delete everything but backup.json, reopen -> same place on the map, same things.
  await page.evaluate((id) => { SB.app.goTo(SB.get(id)); }, x2); await page.waitForTimeout(700);
  await page.evaluate(() => { SB.map.fly(333, -77, 0.83); }); await page.waitForTimeout(2200);
  await wipe();
  await page.goto('about:blank');
  await page.goto('http://localhost:8765/index.html?storage=browser');
  await page.waitForFunction((k) => window.SB && SB.store.ready && SB.db.ents.size === k && !SB.state.connect && SB.state.sel, snapshot);
  const back = await page.evaluate(() => [Math.round(SB.map.cam.x), Math.round(SB.map.cam.y), SB.map.cam.k.toFixed(2), SB.state.sel]);
  assert.deepStrictEqual(back, [333, -77, '0.83', x2], 'the view is where it was left');
  // A damaged backup is kept aside, and the brain still opens from its files.
  await page.evaluate(async () => { await SB.store.flush(); SB.store.ready = false; const w = await (await SB.store.root.getFileHandle('backup.json')).createWritable(); await w.write('{"entities": [tru'); await w.close(); });
  await page.reload();
  await page.waitForFunction((k) => window.SB && SB.store.ready && SB.db.ents.size === k, snapshot);
  await page.waitForFunction(async () => { try { await SB.store.root.getFileHandle('backup-damaged.json'); return (await SB.store.readBackup()).entities.length > 0; } catch (e) { return false; } });
  // No backup at all: it is built from scratch from the files.
  await page.evaluate(async () => { await SB.store.flush(); await SB.store.root.removeEntry('backup.json'); });
  await page.reload();
  await page.waitForFunction((n) => window.SB && SB.store.ready && SB.db.ents.size === n, snapshot);
  await page.waitForFunction(async () => !!(await SB.store.readBackup()));
  // A newer backup copied in wins over older files; a deletion is not undone by the backup.
  await page.evaluate(async (id) => {
    await SB.store.flush(); const b = await SB.store.readBackup(); const e = b.entities.find((x) => x.id === id);
    e.body = 'Edited elsewhere.'; e.modified = '2999-01-01T00:00:00.000Z';
    const w = await (await SB.store.root.getFileHandle('backup.json')).createWritable(); await w.write(JSON.stringify(b)); await w.close();
  }, n);
  await page.reload();
  await page.waitForFunction((id) => window.SB && SB.store.ready && SB.get(id) && SB.get(id).body === 'Edited elsewhere.', n);
  await page.waitForTimeout(500);
  await page.evaluate(async (id) => { SB.destroy(SB.get(id)); await new Promise((r) => setTimeout(r, 600)); await SB.store.flush(); }, n);
  await page.reload();
  await page.waitForFunction((k) => window.SB && SB.store.ready && SB.db.ents.size === k - 1, snapshot);
  await page.waitForTimeout(500);
  assert.strictEqual(await page.evaluate((id) => !!SB.get(id), n), false, 'a deleted note stays deleted');
  if (shots) console.log(file);
  assert.deepStrictEqual(errors, [], 'no console errors');
  await browser.close();
  console.log('smoke test passed');
})().catch((e) => { console.error(e); process.exit(1); });
