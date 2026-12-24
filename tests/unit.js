// node tests/unit.js — file format and bibliography parsing.
const assert = require('assert');
global.window = global;
require('../js/util.js'); require('../js/biblio.js');
const SB = global.SB;

const note = { id: 'n-1', type: 'note', kind: 'quote', source: 'goody1977', locator: 'p. 81: fig 2', research: 'r-1', author: 'human', created: '2026-12-24T10:00:00.000Z', body: 'A list has\na beginning and an end.' };
const text = SB.serialize(note);
assert(text.includes('[@goody1977, p. 81: fig 2]'), 'cite line written');
assert.deepStrictEqual(SB.deserialize(text, 'x'), note, 'note round-trips');

const q = { id: 'q-1', type: 'question', title: 'Why: "lists"? #1', city: 'c-1', x: -200, y: 160, layout: { 'n-1': [20, -40] }, items: ['a', 'b'], body: '' };
assert.deepStrictEqual(SB.deserialize(SB.serialize(q), 'x'), q, 'question round-trips');
assert.strictEqual(SB.deserialize('just text', 'n-9').id, 'n-9', 'id falls back to the file name');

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

const zot = { id: 'http://zotero.org/users/123/items/ABCD2345', type: 'book', title: 'The Infinity of Lists', author: [{ family: 'Eco', given: 'Umberto' }], issued: { 'date-parts': [[2009]] } };
assert.strictEqual(SB.bib.keyFor(zot, new Map()), 'eco2009infinity');
assert.strictEqual(SB.bib.keyFor(zot, new Map([['eco2009infinity', 1]])), 'eco2009infinityb');
assert.strictEqual(SB.bib.zoteroLink(zot), 'zotero://select/library/items/ABCD2345');
assert.strictEqual(SB.bib.keyFor({ id: 'smith2020', title: 'x' }), 'smith2020', 'Better BibTeX id is used as the key');
console.log('unit tests passed');
