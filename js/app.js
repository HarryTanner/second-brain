/* Second Brain — the application: routing, toolbar, side panel, actions. */
(function (SB) {
  const { h } = SB, $ = (s) => document.querySelector(s);
  const S = (SB.state = { view: { mode: 'universe' }, sel: null, connect: null, pick: null, showAI: true, cams: {}, routed: false });
  const LABEL = { city: 'City', question: 'Question', idea: 'Idea', research: 'Research', note: 'Note', list: 'Babylonian List', connection: 'Connection' };
  const snap = (v) => Math.round(v / SB.GRID) * SB.GRID;
  let map, crumbCity = null;
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));

  /* ------------------------------------------------------------------ views */
  const viewKey = () => (S.view.mode === 'node' ? S.view.id : 'universe');
  const current = () => (S.view.mode === 'node' ? SB.get(S.view.id) : null);

  function refresh() {
    const q = current();
    map.sel = S.sel;
    map.marks = new Set(S.connect && S.connect.from ? [S.connect.from] : S.pick && SB.get(S.pick) ? SB.get(S.pick).items || [] : []);
    map.setScene(q ? SB.innerScene(q) : SB.universeScene());
    chrome();
  }
  function route() {
    if (S.routed) S.cams[viewKey()] = { ...map.cam };
    S.routed = true;
    const m = /^#\/n\/(.+)$/.exec(location.hash), e = m && SB.get(decodeURIComponent(m[1]));
    S.view = SB.isNode(e) ? { mode: 'node', id: e.id } : { mode: 'universe' };
    S.connect = S.pick = null;
    const sel = SB.get(S.sel);
    if (S.view.mode === 'node') { if (!sel || !SB.membersOf(e).ids.has(sel.id)) S.sel = e.id; }
    else if (sel && (sel.type === 'note' || sel.type === 'research')) S.sel = null;
    refresh(); map.padRight = SB.get(S.sel) ? 400 : 0;
    const cam = S.cams[viewKey()];
    if (cam) { map._fly++; map.cam = { ...cam }; map.draw(); } else map.fit();
    chrome(true); renderPanel();
  }
  const open = (id) => { S.sel = id; if (location.hash === '#/n/' + id) route(); else location.hash = '#/n/' + id; };
  const goUniverse = () => { if (location.hash === '#/' || location.hash === '') route(); else location.hash = '#/'; };
  const select = (id) => { S.sel = id; map.sel = id; map.draw(); renderPanel(); };

  function nearestCity() {
    let best = null, bd = Infinity;
    for (const c of SB.all('city')) { const d = Math.hypot(c.x - map.cam.x, c.y - map.cam.y); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  /* Go to wherever an entity lives. */
  function goTo(e) {
    if (!e) return;
    if (SB.isNode(e)) return open(e.id);
    if (e.type === 'city') { S.sel = e.id; goUniverse(); map.fly(e.x, e.y, 0.7); return; }
    const q = current();
    if (q && SB.membersOf(q).ids.has(e.id)) return select(e.id);
    const home = SB.homesOf(e.id)[0];
    if (home) { S.sel = e.id; location.hash = '#/n/' + home.id; return; }
    if (e.type === 'list' && e.x != null) { S.sel = e.id; goUniverse(); map.fly(e.x, e.y, 1); return; }
    select(e.id);
  }

  /* ------------------------------------------------------------------ top bar */
  function chrome(force) {
    const q = current(), city = q ? SB.get(q.city) : nearestCity();
    const key = viewKey() + '|' + (city ? city.id + city.title : '') + '|' + (q ? q.title : '');
    if (force || key !== crumbCity) {
      crumbCity = key;
      fill($('#crumbs'),
        h('button', { onclick: () => { if (current()) { delete S.cams.universe; goUniverse(); } else map.fit(true); } }, 'Universe'),
        city && h('span', {}, '›'), city && h('button', { class: q ? '' : 'dim', onclick: () => goTo(city) }, city.title || 'Untitled'),
        q && h('span', {}, '›'), q && h('b', { title: q.title }, SB.clip(q.title, 34)));
    }
    const btn = (label, fn, cls, title) => h('button', { class: cls, title, onclick: fn }, label);
    const hasAI = [...SB.db.ents.values()].some(SB.isAI);
    fill($('#tools'), ...(q
      ? [btn('+ Research', addResearch, '', 'Start reading a source for this ' + LABEL[q.type]), btn('+ Note', () => addNote(), '', 'Add an observation'), btn('+ List', addList, '', 'Start a Babylonian List')]
      : [btn('+ City', addCity), btn('+ Question', () => addNode('question')), btn('+ Idea', () => addNode('idea')), btn('+ List', addList)]),
      btn('Connect', () => { S.connect = S.connect ? null : { from: null }; S.pick = null; refresh(); }, S.connect ? 'on' : '', 'Join two points (C)'),
      q && btn('Tidy', async () => { if (await SB.ui.confirm('Tidy this map?', 'Every point here goes back to its automatic position.', 'Tidy')) { q.layout = {}; SB.touch(q); refresh(); map.fit(true); } }));
    const ai = $('#l-ai'); ai.hidden = !hasAI; ai.lastChild.textContent = S.showAI ? 'Written by AI' : 'AI hidden';
    const hint = $('#hint');
    hint.hidden = !(S.connect || S.pick);
    if (S.connect) hint.replaceChildren(S.connect.from ? 'Now click what “' + SB.clip(SB.title(SB.get(S.connect.from)), 40) + '” connects to.' : 'Click the first point to connect.', h('button', { onclick: cancelModes }, 'Cancel'));
    if (S.pick) hint.replaceChildren('Click notes or lists to add or remove them from “' + SB.clip(SB.title(SB.get(S.pick)), 40) + '”, in order.', h('button', { onclick: cancelModes }, 'Done'));
    $('#empty').hidden = !!SB.all('city').length || !SB.store.root;
  }
  function cancelModes() { S.connect = S.pick = null; refresh(); }

  /* ------------------------------------------------------------------ map events */
  function onClick(n) {
    const e = n && n.ent;
    if (S.pick) {
      if (e && (e.type === 'note' || e.type === 'list') && e.id !== S.pick) {
        const l = SB.get(S.pick); l.items = l.items || [];
        const i = l.items.indexOf(e.id); i < 0 ? l.items.push(e.id) : l.items.splice(i, 1);
        SB.touch(l); refresh(); renderPanel();
      }
      return;
    }
    if (S.connect) {
      if (!e || e.type === 'city') return;
      if (!S.connect.from) { S.connect.from = e.id; return refresh(); }
      if (e.id !== S.connect.from) connectPair(S.connect.from, e.id);
      return;
    }
    if (!e) return select(current() ? S.view.id : null);
    if (e.type === 'city') { select(e.id); if (map.cam.k < 0.4) map.fly(e.x, e.y, 0.7); return; }
    if (SB.isNode(e) && e.id !== S.view.id) return open(e.id);   // like a link on the Web
    select(e.id);
  }
  function onMove(n, dx, dy, done) {
    const q = current(), e = n.ent;
    if (q) { q.layout = q.layout || {}; q.layout[n.id] = [n.x, n.y]; if (done) SB.touch(q); return; }
    e.x = n.x; e.y = n.y;
    if (e.type === 'city') {
      for (const m of SB.db.ents.values()) if (m.city === e.id && m.x != null) { m.x += dx; m.y += dy; if (done) SB.touch(m); }
      refresh();
    }
    if (done) SB.touch(e);
  }
  function onHover(n, x, y) {
    const tip = $('#tip');
    if (!n || !n.tip) return void (tip.hidden = true);
    tip.textContent = n.tip; tip.hidden = false;
    tip.style.left = Math.min(x + 16, innerWidth - 340) + 'px'; tip.style.top = y + 18 + 'px';
  }

  /* ------------------------------------------------------------------ actions */
  function freeSpot(x, y) {
    const taken = (px, py) => [...SB.db.ents.values()].some((e) => e.x != null && Math.abs(e.y - py) < (e.type === 'city' ? 110 : 60) && Math.abs(e.x - px) < 300);
    for (let i = 0; i < 300; i++) {
      const a = i * 2.4, r = 55 * Math.sqrt(i), px = snap(x + Math.cos(a) * r * 1.5), py = snap(y + Math.sin(a) * r);
      if (!taken(px, py)) return [px, py];
    }
    return [snap(x), snap(y)];
  }
  async function addCity() {
    const v = await SB.ui.form('Found a new City', [{ name: 'title', label: 'Name', required: true, placeholder: 'A territory of thought' }, { name: 'body', label: 'What is it about?', type: 'textarea', rows: 2 }], 'Found City');
    if (!v) return;
    const cities = SB.all('city');
    let x = 0, y = 0;
    if (cities.length) {
      const far = cities.every((c) => Math.hypot(c.x - map.cam.x, c.y - map.cam.y) > 1300);
      if (far && S.view.mode === 'universe') { x = snap(map.cam.x); y = snap(map.cam.y); }
      else { const right = cities.reduce((a, b) => (b.x > a.x ? b : a)); x = right.x + 1700; y = right.y + (cities.length % 2 ? 300 : -300); }
    }
    const c = SB.create('city', { title: v.title, body: v.body, x, y, hue: cities.length % SB.PALETTE.length });
    S.sel = c.id; goUniverse(); refresh(); renderPanel(); map.fly(x, y, 0.8);
    return c;
  }
  async function addNode(type) {
    const city = nearestCity() || (await addCity());
    if (!city) return;
    const v = await SB.ui.form('New ' + LABEL[type] + ' in ' + city.title, [{ name: 'title', label: type === 'question' ? 'What are you asking?' : 'The idea, in a line', required: true },
      { name: 'body', label: 'Thinking so far (optional)', type: 'textarea', rows: 3 }], 'Add ' + LABEL[type]);
    if (!v) return;
    const near = Math.hypot(city.x - map.cam.x, city.y - map.cam.y) < 650;
    const [x, y] = freeSpot(near ? map.cam.x : city.x, near ? map.cam.y : city.y + 160);
    const e = SB.create(type, { title: v.title, body: v.body, city: city.id, x, y });
    refresh(); select(e.id);
  }
  async function pickSource() {
    for (;;) {
      const items = [...SB.db.sources.values()].map((s) => ({ id: s._key, label: SB.bib.short(s), sub: s.title }));
      const r = await SB.ui.pick('Choose a source', items, { actions: [['Import Zotero export…', 'import'], ['Add by hand…', 'manual']],
        empty: 'Your bibliography is empty. In Zotero choose File → Export Library → CSL JSON (or BibTeX), then import the file here.' });
      if (r && r.action === 'import') { await importBib(); continue; }
      if (r && r.action === 'manual') { const k = await manualSource(); if (k) return k; continue; }
      return r;
    }
  }
  async function addResearch() {
    const q = current(), key = await pickSource();
    if (!key || !q) return;
    let r = SB.all('research').find((x) => x.source === key);
    if (r) { if (!(r.questions || []).includes(q.id)) { r.questions = [...(r.questions || []), q.id]; SB.touch(r); } }
    else r = SB.create('research', { source: key, questions: [q.id] });
    refresh(); select(r.id);
  }
  async function addNote() {
    const q = current();
    const v = await SB.ui.form('New note', [{ name: 'body', label: 'One observation, quote or fact', type: 'textarea', required: true },
      { name: 'kind', label: 'Kind', type: 'select', options: [['observation', 'Observation'], ['quote', 'Quote'], ['fact', 'Fact']] }], 'Add note',
      'This note has no source yet: it is your own observation. To take notes from something you read, use + Research.');
    if (!v) return;
    const n = SB.create('note', { kind: v.kind, body: v.body });
    if (q) SB.connect(q.id, n.id);
    refresh(); select(n.id);
  }
  async function addList() {
    const q = current(), city = q ? SB.get(q.city) : nearestCity();
    const v = await SB.ui.form('New Babylonian List', [{ name: 'title', label: 'Name', required: true }, { name: 'body', label: 'What connects the things in this list?', type: 'textarea', rows: 3 }], 'Start list');
    if (!v) return;
    const [x, y] = freeSpot(q ? q.x + 100 : map.cam.x, q ? q.y + 100 : map.cam.y);
    const l = SB.create('list', { title: v.title, body: v.body, items: [], city: city ? city.id : undefined, x, y });
    if (q) { SB.connect(q.id, l.id); S.pick = l.id; }
    refresh(); select(l.id);
  }
  async function connectPair(a, b) {
    S.connect = null;
    const v = await SB.ui.form('Connect', [{ name: 'body', label: 'What connects them? (optional)', type: 'textarea', rows: 2 }], 'Connect',
      '“' + SB.clip(SB.title(SB.get(a)), 60) + '”  ↔  “' + SB.clip(SB.title(SB.get(b)), 60) + '”');
    if (v) SB.connect(a, b, v.body);
    refresh(); renderPanel();
  }
  const pickable = (types, except) => [...SB.db.ents.values()].filter((e) => types.includes(e.type) && !except.includes(e.id))
    .map((e) => ({ id: e.id, label: SB.title(e), badge: LABEL[e.type], sub: e.type === 'note' && e.source ? SB.citeMark(e.source, e.locator) : SB.get(e.city) ? SB.get(e.city).title : '' }));
  async function connectTo(e) {
    const id = await SB.ui.pick('Connect to…', pickable(['question', 'idea', 'list', 'note', 'research'], [e.id]), { message: 'Anything in any City.' });
    if (typeof id === 'string') connectPair(e.id, id);
  }
  async function remove(e) {
    if (e.type === 'city' && [...SB.db.ents.values()].some((x) => x.city === e.id)) return SB.ui.info('This City is not empty', h('p', { class: 'muted' }, 'Move or delete its Questions, Ideas and Lists first.'));
    const extra = e.type === 'research' ? 'Its notes are kept, but they leave this map unless they are in a list.' : e.type === 'note' ? 'It disappears from every Question and List that uses it.' : 'Connections to it are removed too.';
    if (!(await SB.ui.confirm('Delete this ' + LABEL[e.type] + '?', '“' + SB.clip(SB.title(e), 80) + '”. ' + extra))) return;
    SB.destroy(e);
    S.sel = null;
    if (e.id === S.view.id) return goUniverse();
    refresh(); renderPanel();
  }

  /* ------------------------------------------------------------------ bibliography */
  function importBib() {
    return new Promise((res) => {
      const f = $('#file');
      f.value = '';
      f.oncancel = () => res(false);
      f.onchange = async () => {
        const file = f.files[0];
        if (!file) return res(false);
        try {
          const text = await file.text(), n = SB.bib.parseFile(file.name, text).length;
          if (!n) throw new Error('No references found in that file.');
          await SB.store.writeBib(file.name.replace(/[^\w.\- ]/g, '_'), text);
          await SB.bib.load();
          refresh(); renderPanel();
          res(true);
        } catch (err) {
          await SB.ui.info('Could not import', h('p', { class: 'muted' }, String(err.message || err) + ' Export from Zotero as CSL JSON, BibTeX or Better BibTeX.'));
          res(false);
        }
      };
      f.click();
    });
  }
  async function manualSource() {
    const v = await SB.ui.form('Add a source by hand', [
      { name: 'type', label: 'Type', type: 'select', options: [['book', 'Book'], ['article-journal', 'Article'], ['chapter', 'Chapter'], ['motion_picture', 'Film / video'], ['webpage', 'Web page'], ['document', 'Other']] },
      { name: 'title', label: 'Title', required: true }, { name: 'author', label: 'Author(s)', placeholder: 'Family, Given and Family, Given' },
      { name: 'year', label: 'Year' }, { name: 'container', label: 'Journal / book it appears in' }, { name: 'publisher', label: 'Publisher' }, { name: 'place', label: 'Place' }, { name: 'url', label: 'URL' }], 'Add source',
      'Better: add it to Zotero and re-import, so Zotero stays the one true bibliography.');
    if (!v) return null;
    const csl = { type: v.type, title: v.title, author: SB.bib.names(v.author) };
    if (v.year) csl.issued = { 'date-parts': [[Number(v.year) || v.year]] };
    if (v.container) csl['container-title'] = v.container;
    if (v.publisher) csl.publisher = v.publisher;
    if (v.place) csl['publisher-place'] = v.place;
    if (v.url) csl.URL = v.url;
    return SB.bib.addManual(csl);
  }
  function citation(key) {
    const s = SB.db.sources.get(key);
    if (!s) return h('div', { class: 'cite' }, 'Not in the bibliography: ', h('code', {}, key || '—'), '. Import the Zotero export that contains it.');
    const f = SB.bib.full(s), z = SB.bib.zoteroLink(s), url = s.URL || (s.DOI && 'https://doi.org/' + s.DOI);
    return h('div', { class: 'cite' }, f.authors && f.authors + '. ', f.year + '. ', h('i', {}, f.title), '. ', f.tail && f.tail + '. ',
      h('div', { class: 'row' }, h('code', {}, '@' + key), z && h('a', { href: z }, 'Open in Zotero'), url && h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Link')));
  }
  async function bibliography() {
    for (;;) {
      const items = [...SB.db.sources.values()].map((s) => ({ id: s._key, label: SB.bib.short(s), sub: s.title, badge: SB.all('note').filter((n) => n.source === s._key).length || '' }));
      const r = await SB.ui.pick('Bibliography · ' + items.length + ' sources', items, { actions: [['Import Zotero export…', 'import'], ['Add by hand…', 'manual']],
        message: 'Read from the files in your brain’s bibliography/ folder. Re-export from Zotero over the same file to refresh.',
        empty: 'Empty. In Zotero: File → Export Library → CSL JSON (or BibTeX / Better BibTeX), then import the file here.' });
      if (!r) return;
      if (r.action === 'import') await importBib();
      else if (r.action === 'manual') await manualSource();
      else {
        const notes = SB.all('note').filter((n) => n.source === r);
        await SB.ui.info('Source', h('div', {}, citation(r), h('p', { class: 'muted' }, notes.length + ' note' + (notes.length === 1 ? '' : 's') + ' cite this source.'),
          notes.slice(0, 30).map((n) => h('button', { class: 'item', onclick: () => { $('#dlg').close(); goTo(n); } }, n.locator && h('span', { class: 'badge' }, n.locator), h('span', { class: 'grow' }, SB.clip(n.body, 110))))));
        if (!$('#dlg').open && SB.get(S.sel) && notes.some((n) => n.id === S.sel)) return;
      }
    }
  }

  /* ------------------------------------------------------------------ side panel */
  const field = (label, el) => h('label', { class: 'f' }, h('span', {}, label), el);
  const bind = (e, key, tag, attrs) => h(tag || 'input', { ...(attrs || {}), value: e[key] || '', oninput: (ev) => { e[key] = ev.target.value; SB.touch(e); refresh(); } });
  const chip = (e) => h('button', { class: 'chip t-' + e.type, title: LABEL[e.type], onclick: () => goTo(e) }, SB.clip(SB.title(e), 46));
  const section = (title, ...kids) => h('section', {}, h('h3', {}, title), ...kids);
  const noteRow = (n) => h('button', { class: 'item' + (SB.isAI(n) ? ' ai' : ''), onclick: () => goTo(n) }, n.locator && h('span', { class: 'badge' }, n.locator), h('span', { class: 'grow' }, SB.clip(n.body, 120)));

  const build = {
    city(p, e) {
      p.append(field('Name', bind(e, 'title')), field('About', bind(e, 'body', 'textarea', { rows: 3 })));
      const inside = [...SB.all('question'), ...SB.all('idea')].filter((x) => x.city === e.id);
      p.append(section(inside.length + ' Questions and Ideas', inside.map(chip)));
    },
    question(p, e) {
      p.append(field(e.type === 'question' ? 'Question' : 'Idea', bind(e, 'title', 'textarea', { rows: 2 })), field('Thinking so far', bind(e, 'body', 'textarea', { rows: 5 })));
      if (S.view.id !== e.id) p.append(h('button', { class: 'primary wide', onclick: () => open(e.id) }, 'Open this ' + LABEL[e.type]));
      const m = SB.membersOf(e);
      p.append(section('Research · ' + m.research.length, m.research.map(chip), S.view.id === e.id && h('button', { onclick: addResearch }, '+ Research')),
        section('Babylonian Lists · ' + m.lists.length, m.lists.map(chip)), h('p', { class: 'muted' }, m.notes.length + ' notes in view.'));
    },
    research(p, e) {
      p.append(citation(e.source));
      const ta = h('textarea', { rows: 3, placeholder: 'One observation, quote or fact…' }), loc = h('input', { placeholder: 'p. 42 / 01:12:30' });
      const kind = h('select', {}, ['observation', 'quote', 'fact'].map((k) => h('option', { value: k }, k[0].toUpperCase() + k.slice(1))));
      const list = h('section', {});
      const renderNotes = () => { const ns = SB.notesOf(e); list.replaceChildren(h('h3', {}, 'Notes from this source · ' + ns.length), ...ns.map(noteRow)); };
      const add = () => {
        if (!ta.value.trim()) return;
        SB.create('note', { kind: kind.value, source: e.source, locator: loc.value.trim(), research: e.id, body: ta.value.trim() });
        ta.value = ''; refresh(); renderNotes(); ta.focus();
      };
      ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) add(); });
      loc.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') add(); });
      p.append(section('Add a note, line by line', ta, h('div', { class: 'row' }, kind, loc, h('button', { class: 'primary', onclick: add }, 'Add')), h('small', { class: 'muted' }, 'Ctrl + Enter adds the note and keeps you typing.')));
      renderNotes(); p.append(list);
      p.append(field('Remarks on the source', bind(e, 'body', 'textarea', { rows: 3 })));
      p.append(section('Read for', (e.questions || []).map(SB.get).filter(Boolean).map(chip)));
    },
    note(p, e) {
      const kind = h('select', { onchange: (ev) => { e.kind = ev.target.value; SB.touch(e); refresh(); } }, ['observation', 'quote', 'fact'].map((k) => h('option', { value: k, selected: (e.kind || 'observation') === k }, k[0].toUpperCase() + k.slice(1))));
      p.append(field('Kind', kind), field('The note', bind(e, 'body', 'textarea', { rows: 6 })));
      const changeSource = async () => { const k = await pickSource(); if (typeof k === 'string') { e.source = k; if (e.research && SB.get(e.research) && SB.get(e.research).source !== k) delete e.research; SB.touch(e); refresh(); renderPanel(); } };
      if (e.source) p.append(section('Source', citation(e.source), field('Where (page, chapter, timestamp)', bind(e, 'locator', 'input', { placeholder: 'p. 42' })),
        h('div', { class: 'row' }, h('button', { onclick: changeSource }, 'Change source'), e.research && SB.get(e.research) && h('button', { onclick: () => goTo(SB.get(e.research)) }, 'All notes from it'))));
      else p.append(section('Source', h('p', { class: 'muted' }, 'Your own observation — no source.'), h('button', { onclick: changeSource }, 'Cite a source')));
      const addTo = async () => { const id = await SB.ui.pick('Add to which list?', pickable(['list'], SB.listsWith(e.id).map((l) => l.id))); if (typeof id === 'string') { const l = SB.get(id); l.items = [...(l.items || []), e.id]; SB.touch(l); refresh(); renderPanel(); } };
      p.append(section('In Babylonian Lists', SB.listsWith(e.id).map(chip), h('button', { onclick: addTo }, '+ Add to a list')), section('Appears in', SB.homesOf(e.id).map(chip)));
    },
    list(p, e) {
      p.append(field('Name', bind(e, 'title')), field('What connects these?', bind(e, 'body', 'textarea', { rows: 4 })));
      const items = (e.items || []).map(SB.get).filter(Boolean);
      const move = (i, d) => { const a = e.items, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; SB.touch(e); refresh(); renderPanel(); };
      const drop = (i) => { e.items.splice(i, 1); SB.touch(e); refresh(); renderPanel(); };
      const addAny = async () => { const id = await SB.ui.pick('Add to “' + SB.clip(e.title, 30) + '”', pickable(['note', 'list'], [e.id, ...(e.items || [])]), { message: 'Any note or list, from any City.' }); if (typeof id === 'string') { e.items = [...(e.items || []), id]; SB.touch(e); refresh(); renderPanel(); } };
      p.append(section('In this list · ' + items.length, items.map((it, i) => h('div', { class: 'row tight' },
        h('button', { class: 'item' + (SB.isAI(it) ? ' ai' : ''), onclick: () => goTo(it) }, h('span', { class: 'badge' }, it.type === 'list' ? 'List' : String(i + 1)), h('span', { class: 'grow' }, SB.clip(SB.title(it), 80))),
        h('button', { class: 'mini', title: 'Earlier', onclick: () => move(i, -1) }, '↑'), h('button', { class: 'mini', title: 'Later', onclick: () => move(i, 1) }, '↓'), h('button', { class: 'mini', title: 'Take out of the list', onclick: () => drop(i) }, '×'))),
        h('div', { class: 'row' }, current() && h('button', { onclick: () => { S.pick = e.id; S.connect = null; refresh(); } }, 'Pick on the map'), h('button', { onclick: addAny }, '+ Add from anywhere'))));
      p.append(section('Part of', SB.listsWith(e.id).map(chip)), section('Appears in', SB.homesOf(e.id).map(chip)));
    },
  };
  build.idea = build.question;

  function renderPanel() {
    const p = $('#panel'), e = SB.get(S.sel);
    map.padRight = e ? 400 : 0;
    p.hidden = !e;
    if (!e) return;
    p.replaceChildren(h('div', { class: 'p-head' }, h('span', { class: 'badge big t-' + e.type }, LABEL[e.type]),
      SB.isAI(e) ? h('span', { class: 'badge ai' }, 'AI' + (e.agent ? ' · ' + e.agent : '')) : h('span', { class: 'badge you' }, 'You'),
      h('span', { class: 'grow' }), h('button', { class: 'mini', title: 'Close', onclick: () => select(null) }, '×')));
    build[e.type](p, e);
    if (e.type !== 'city') {
      const conns = SB.connsOf(e.id).filter((c) => SB.other(c, e.id));
      p.append(section('Connections · ' + conns.length, conns.map((c) => h('div', { class: 'conn' + (SB.isAI(c) ? ' ai' : '') },
        h('div', { class: 'row tight' }, chip(SB.other(c, e.id)), h('span', { class: 'grow' }), h('button', { class: 'mini', title: 'Remove this connection', onclick: () => { SB.destroy(c); refresh(); renderPanel(); } }, '×')),
        bind(c, 'body', 'input', { placeholder: 'What connects them?' }))),
        h('button', { onclick: () => connectTo(e) }, '+ Connect to…')));
    }
    p.append(h('div', { class: 'p-foot' }, h('small', { class: 'muted' }, 'Created ' + String(e.created || '').slice(0, 10) + ' · ' + e.id), h('button', { class: 'danger', onclick: () => remove(e) }, 'Delete')));
  }

  /* ------------------------------------------------------------------ search */
  function search() {
    const q = $('#search').value.toLowerCase().trim(), box = $('#results');
    if (!q) return void (box.hidden = true);
    const hits = [...SB.db.ents.values()].filter((e) => e.type !== 'connection' && (SB.title(e) + ' ' + (e.body || '') + ' ' + (e.source || '')).toLowerCase().includes(q)).slice(0, 14);
    box.hidden = false;
    box.replaceChildren(...(hits.length ? hits.map((e) => h('button', { class: 'item', onclick: () => { box.hidden = true; $('#search').value = ''; goTo(e); } },
      h('span', { class: 'badge t-' + e.type }, LABEL[e.type]), h('span', { class: 'grow' }, SB.clip(SB.title(e), 70)))) : [h('p', { class: 'muted' }, 'Nothing found.')]));
  }

  /* ------------------------------------------------------------------ storage & start-up */
  async function start(handle, kind) {
    SB.store.open(handle, kind);
    SB.store.remember({ kind, handle: kind === 'folder' ? handle : null });
    SB.db.ents.clear();
    for (const e of await SB.store.loadAll()) SB.db.ents.set(e.id, e);
    await SB.bib.load();
    $('#welcome').hidden = true;
    $('#btn-store').textContent = SB.store.name;
    S.cams = {}; S.routed = false; S.sel = null;
    route();
  }
  const openFolder = async () => { try { await start(await SB.store.pickFolder(), 'folder'); } catch (e) { if (e.name !== 'AbortError') alert('Could not open that folder: ' + e.message); } };
  const openBrowser = async () => start(await SB.store.browserRoot(), 'browser');
  async function storageMenu() {
    const r = await SB.ui.pick('Where this brain lives: ' + SB.store.name, [], { empty: SB.store.kind === 'browser'
      ? 'Stored privately inside this browser. Copy it to a folder to get the Markdown files.' : 'Every city, question, note and list is a Markdown file in this folder. Back it up or sync it like any other folder.',
      actions: [SB.store.canPickFolder() && ['Open another folder…', 'folder'], SB.store.kind !== 'browser' && ['Use browser storage', 'browser'], SB.store.canPickFolder() && ['Copy everything to a folder…', 'copy'], ['Reload from disk', 'reload']].filter(Boolean) });
    if (!r || !r.action) return;
    await SB.store.flush();
    if (r.action === 'folder') openFolder();
    if (r.action === 'browser') openBrowser();
    if (r.action === 'reload') start(SB.store.root, SB.store.kind);
    if (r.action === 'copy') { try { const t = await SB.store.pickFolder(); await SB.store.copyTo(t); if (await SB.ui.confirm('Copied', 'Work from “' + t.name + '” from now on?', 'Switch to it')) start(t, 'folder'); } catch (e) { if (e.name !== 'AbortError') alert(e.message); } }
  }

  async function boot() {
    map = SB.map = new SB.StarMap($('#map'));
    map.on = { click: onClick, move: onMove, hover: onHover, view: () => S.view.mode === 'universe' && chrome() };
    SB.store.onStatus = (s) => { const el = $('#status'); el.textContent = { saving: 'Saving…', saved: 'Saved', error: 'Could not save' }[s]; el.className = s; };
    window.addEventListener('hashchange', route);
    window.addEventListener('beforeunload', () => SB.store.flush());
    $('#search').addEventListener('input', search);
    $('#search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = $('#results .item'); b && b.click(); } if (e.key === 'Escape') { e.target.value = ''; search(); e.target.blur(); } });
    $('#btn-bib').onclick = bibliography; $('#btn-store').onclick = storageMenu;
    $('#z-in').onclick = () => map.zoomAt(map.w / 2, map.h / 2, 1.35); $('#z-out').onclick = () => map.zoomAt(map.w / 2, map.h / 2, 1 / 1.35); $('#z-fit').onclick = () => map.fit(true);
    $('#l-ai').onclick = () => { S.showAI = !S.showAI; refresh(); };
    $('#e-city').onclick = addCity; $('#e-example').onclick = async () => { await SB.loadExample(); S.routed = false; route(); };
    $('#w-folder').onclick = openFolder; $('#w-browser').onclick = openBrowser;
    document.addEventListener('keydown', (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || $('#dlg').open;
      if (e.key === 'Escape' && !$('#dlg').open) { if (S.connect || S.pick) cancelModes(); else if (!typing) select(current() ? null : null); else document.activeElement.blur(); }
      if (typing || e.ctrlKey || e.metaKey) return;
      if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
      if (e.key === 'c' && SB.store.root) { S.connect = S.connect ? null : { from: null }; S.pick = null; refresh(); }
      if (e.key === '+' || e.key === '=') $('#z-in').click();
      if (e.key === '-') $('#z-out').click();
      if (e.key === '0') $('#z-fit').click();
    });

    if (!SB.store.canPickFolder()) { $('#w-folder').disabled = true; $('#w-note').textContent = 'This browser cannot open folders. Use Chrome or Edge on a computer to keep your brain as Markdown files.'; }
    if (new URLSearchParams(location.search).get('storage') === 'browser') return openBrowser();
    const last = await SB.store.recall();
    if (last && last.kind === 'browser') return openBrowser();
    if (last && last.kind === 'folder' && last.handle) {
      try { if ((await last.handle.queryPermission({ mode: 'readwrite' })) === 'granted') return start(last.handle, 'folder'); } catch (e) { /* ask again below */ }
      const b = $('#w-reopen');
      b.hidden = false; b.textContent = 'Reopen “' + last.handle.name + '”';
      b.onclick = async () => { if ((await last.handle.requestPermission({ mode: 'readwrite' })) === 'granted') start(last.handle, 'folder'); };
    }
  }
  SB.app = { refresh, renderPanel, goTo, open };
  window.addEventListener('DOMContentLoaded', boot);
})(window.SB);
