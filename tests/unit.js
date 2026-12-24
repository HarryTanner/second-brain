// node tests/unit.js — file format, citations, bibliography parsing, conversion of old brains.
const assert = require('assert');
global.window = global;
require('../js/util.js'); require('../js/biblio.js');
global.SB.store = { ready: false, queueSave() {}, remove() {}, queueBib() {}, backupSoon() {}, disk: new Map(), diskBib: new Map() };
require('../js/model.js'); require('../js/history.js'); require('../js/live.js'); require('../js/zotero.js'); require('../js/windows.js'); require('../js/projects.js');
const SB = global.SB;

const note = { id: 'n-1', type: 'note', kind: 'quote', author: 'human', created: '2026-12-24T10:00:00.000Z', x: 20, y: -40, body: 'A list has\na beginning and an end. [@goody1977, p. 81: fig 2]' };
assert.deepStrictEqual(SB.deserialize(SB.serialize(note), 'x'), note, 'note round-trips');
const conn = { id: 'x-1', type: 'connection', title: 'Why: "lists"? #1', members: ['a', 'b', 'x-0'], hue: 2, body: '' };
assert.deepStrictEqual(SB.deserialize(SB.serialize(conn), 'x'), conn, 'connection round-trips');
assert.strictEqual(SB.deserialize('just text', 'n-9').id, 'n-9', 'id falls back to the file name');

assert.deepStrictEqual(SB.cites('a [@goody1977, p. 81: fig 2] b [see @a.b, ch. 3; @c] [not a cite] [@x]'),
  [{ key: 'goody1977', locator: 'p. 81: fig 2' }, { key: 'a.b', locator: 'ch. 3' }, { key: 'c', locator: '' }, { key: 'x', locator: '' }]);
assert.strictEqual(SB.plain('Hello [@a, p. 2]. World [@b]'), 'Hello. World');

const bibtex = `@book{goody1977domestication,
  title = {The {Domestication} of the Savage Mind}, author = {Goody, Jack}, year = {1977}, publisher = {Cambridge University Press}, address = {Cambridge} }
@article{doe2020, author = "Jane Doe and Smith, John and Lee, Ann", title = "On Lists", journal = {Journal of Lists}, volume = 3, pages = {1--20}, date = {2020-05-01} }`;
const items = SB.bib.parseBibtex(bibtex);
assert.strictEqual(items.length, 2);
assert.strictEqual(items[0].title, 'The Domestication of the Savage Mind');
assert.strictEqual(SB.bib.short(items[0]), 'Goody 1977');
assert.strictEqual(SB.bib.short(items[1]), 'Doe et al. 2020');
assert.strictEqual(items[1].page, '1–20');
assert.strictEqual(SB.bib.full(items[0]).tail, 'Cambridge: Cambridge University Press');
assert.strictEqual(SB.bib.parseFile('pasted', bibtex).length, 2, 'pasted BibTeX is recognised');
assert.strictEqual(SB.bib.parseFile('pasted', JSON.stringify([items[0]])).length, 1, 'pasted CSL JSON is recognised');

const zot = { id: 'http://zotero.org/users/123/items/ABCD2345', type: 'book', title: 'The Infinity of Lists', author: [{ family: 'Eco', given: 'Umberto' }], issued: { 'date-parts': [[2009]] } };
assert.strictEqual(SB.bib.keyFor(zot, new Map()), 'eco2009infinity');
assert.strictEqual(SB.bib.keyFor(zot, new Map([['eco2009infinity', 1]])), 'eco2009infinityb');
assert.strictEqual(SB.bib.zoteroLink(zot), 'zotero://select/library/items/ABCD2345');
assert.strictEqual(SB.bib.keyFor({ id: 'smith2020', title: 'x' }), 'smith2020', 'Better BibTeX id is used as the key');

// A brain written by the first version becomes sources, notes, questions, connections and hubs.
const old = [
  { id: 'c-1', type: 'city', title: 'Writing', x: 0, y: 0, hue: 0, _dir: 'cities' },
  { id: 'q-1', type: 'question', title: 'Why lists?', city: 'c-1', x: 10, y: 10, layout: { a: [1, 2] }, _dir: 'nodes' },
  { id: 'i-1', type: 'idea', title: 'A list is an argument', city: 'c-1', x: 50, y: 50, _dir: 'nodes' },
  { id: 'r-1', type: 'research', source: 'goody1977', questions: ['q-1', 'i-1'], _dir: 'research' },
  { id: 'n-1', type: 'note', kind: 'quote', source: 'goody1977', locator: 'p. 81', research: 'r-1', body: 'Lists are visible.', _dir: 'notes' },
  { id: 'n-2', type: 'note', kind: 'observation', body: 'My own thought.', _dir: 'notes' },
  { id: 'l-1', type: 'list', title: 'Both', items: ['n-1', 'n-2', 'gone'], city: 'c-1', x: 90, y: 90, _dir: 'lists' },
  { id: 'x-1', type: 'connection', from: 'q-1', to: 'l-1', body: 'answers it', _dir: 'connections' },
  { id: 'x-2', type: 'connection', from: 'i-1', to: 'n-2', body: '', _dir: 'connections' },
];
assert(old.some(SB.isLegacy));
const by = Object.fromEntries(SB.migrate(old).map((e) => [e.id, e]));
assert.strictEqual(by['c-1'].type, 'hub');
assert.deepStrictEqual(by['c-1'].members, ['q-1', 'i-1', 'l-1']);
assert.deepStrictEqual([by['q-1'].type, by['q-1'].city, by['q-1'].layout], ['question', undefined, undefined]);
assert.strictEqual(by['i-1'].type, 'connection');
assert.deepStrictEqual(by['i-1'].members, ['r-1', 'n-2'], 'an idea becomes a connection of what it was linked to');
assert.deepStrictEqual([by['r-1'].type, by['r-1'].key], ['source', 'goody1977']);
assert.strictEqual(by['n-1'].body, 'Lists are visible. [@goody1977, p. 81]');
assert.strictEqual(by['n-1'].source, undefined);
assert.deepStrictEqual([by['l-1'].type, by['l-1'].members], ['connection', ['n-1', 'n-2']]);
assert.deepStrictEqual([by['x-1'].title, by['x-1'].members], ['answers it', ['q-1', 'l-1']]);
assert.strictEqual(by['x-2'], undefined, 'a link to an idea is folded into it');
assert(Object.values(by).some((e) => e.type === 'connection' && !e.title && e.members.join() === 'q-1,r-1'), 'question keeps its source');
assert(!Object.values(by).some(SB.isLegacy), 'nothing legacy is left');

// Undo and redo, also after closing the browser.
{ SB.store.ready = true; SB.db.ents.clear(); SB.boxOf = () => ({ x0: 0, y0: 0, x1: 10, y1: 10 }); SB.separate = () => 0; SB.history.begin();
  const state = () => JSON.stringify([...SB.db.ents.values()].map(SB.canon).sort()), empty = state(), H = SB.history;
  const a = SB.create('note', { body: 'A', x: 0, y: 0 }), b = SB.create('note', { body: 'B', x: 300, y: 0 }), c = SB.create('connection', { members: [a.id, b.id], x: 150, y: 0 }); SB.commit(); assert.strictEqual(H.undo.length, 1);
  assert.strictEqual(H.undo[0].label, 'add 3 things'); const full = state();
  a.body = 'A1'; SB.commit(); a.body = 'A12'; SB.commit(); assert.strictEqual(H.undo.length, 2, 'typing is one step'); assert.match(H.undo[1].label, /^edit “A/);
  a.x = 20; SB.commit(); assert.match(H.undo[2].label, /^move/); SB.destroy(b); SB.commit(); assert.match(H.undo[3].label, /^delete “B”/); assert.deepStrictEqual(c.members, [a.id]);
  SB.bib.put('l.bib', '@book{x1, title={X}}'); SB.commit(); assert.strictEqual(H.undo[4].label, 'change the bibliography'); const end = state();
  const reload = () => H.begin(JSON.parse(JSON.stringify(H.saved()))); reload();
  while (H.undo.length > 1) { assert.strictEqual(typeof SB.undo(), 'object'); reload(); } assert.strictEqual(state(), full); assert.strictEqual(SB.db.sources.size, 0); SB.undo(); assert.strictEqual(state(), empty);
  while (H.redo.length) { SB.redo(); reload(); } assert.strictEqual(state(), end); assert.strictEqual(SB.db.sources.size, 1); }

// Files written by others.
{ const L = SB.live, disk = SB.store.disk, H = SB.history, bad = (text, re, type = 'note', name = 'n-1') => assert.throws(() => L.read(text, name, type), re);
  bad('hello', /between two lines/); bad('---\nid: n-1\nmembers:\n  - a\n---\n', /one line/, 'hub'); bad('---\nid: n-2\n---\n', /file name/); bad('---\nid: n-1\n---\nx', /file name/, 'note', 'n-1 (1)'); bad('---\nmembers: {"a": 1}\n---\n', /members must/, 'hub'); bad('---\ntype: hub\n---\n', /type must be note/); bad('---\ntitle: x\n---\n', /needs key/, 'source'); bad('---\nx: east\n---\n', /x must be a number/);
  assert.deepStrictEqual(L.read('---\nmembers: [a, b]\n---\n', 'x-1', 'connection').members, ['a', 'b']);
  assert.strictEqual(L.clean(L.read('---\nsource: ong1982\nlocator: p. 3\n---\nText', 'n-1', 'note')).body, 'Text [@ong1982, p. 3]'); assert.strictEqual(L.clean(L.read('---\ntitle: 1984\n---\n', 'q-1', 'question')).title, '1984');
  assert.deepStrictEqual(L.merge({ a: 1, b: 1, c: 1 }, { a: 2, b: 1, c: 2 }, { a: 1, b: 3, c: 3, d: 4 }), { a: 2, b: 3, c: 2, d: 4 });
  SB.db.ents.clear(); SB.bib.texts.clear(); SB.bib.load(); const a = SB.create('note', { body: 'A', x: 0, y: 0 }); SB.history.begin(); disk.clear(); disk.set(a.id, SB.canon(a));
  const state = () => JSON.stringify([...SB.db.ents.values()].map(SB.canon).sort()), was = state(), ai = (id, type, more, body = '') => [id, type, SB.serialize({ id, type, author: 'ai:claude', ...more, body })];
  const take = (files, o) => L.take({ files: files.map(([id, type, text]) => ({ id, raw: L.read(text, id, type), base: disk.get(id) })), bib: [], errors: [], ...o }, () => [1000, 1000]);
  let r = take([ai('n-b', 'note', { kind: 'fact' }, 'B'), ai('x-1', 'connection', { members: ['n-b', a.id, 'x-1', 'n-later'] })]);
  assert.match(r.errors[0], /cannot contain itself/, 'a loop is refused'); assert.deepStrictEqual(SB.get('x-1').members, ['n-b', a.id, 'n-later']); assert.strictEqual(SB.get('n-b').x, undefined); r = take([]); assert(r.placed && SB.get('n-b').x > a.x);
  assert.strictEqual(H.undo.length, 1, 'adding and placing are one step'); const with2 = state(); SB.undo(); assert.strictEqual(state(), was); assert(!take([]).any, 'and it is not placed again'); SB.redo(); assert.strictEqual(state(), with2);
  assert.match(take([['n-c', 'note', '---\nid: n-c\n---\nWho?']]).errors[0], /who wrote it/); assert(!SB.get('n-c'));
  // I change the kind while it changes the text; it forgets the place and claims my note: both edits stay, and so do place and author.
  const base = SB.canon(a); disk.set(a.id, base); a.kind = 'quote'; SB.commit(); take([[a.id, 'note', '---\nauthor: "ai:claude"\n---\nTheirs']]);
  assert.strictEqual(SB.get(a.id), a); assert.deepStrictEqual([a.kind, a.body, a.x, a.author], ['quote', 'Theirs', 0, 'human']);
  take([ai('n-b', 'note', { deleted: true })]); assert(!SB.get('n-b')); SB.undo(); assert(SB.get('n-b')); take([[a.id, 'note', '---\nscrap: true\n---\nA']]); assert(SB.get(a.id), 'the old word works only on its own things'); }
console.log('unit tests passed');
