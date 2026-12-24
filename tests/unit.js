// node tests/unit.js — file format, citations, bibliography parsing, conversion of old brains.
const assert = require('assert');
global.window = global;
require('../js/util.js'); require('../js/biblio.js');
global.SB.store = { queueSave() {}, remove() {} };
require('../js/model.js');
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
console.log('unit tests passed');
