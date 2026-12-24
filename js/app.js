/* Second Brain — the application: one flat map, a side panel, and a handful of actions. */
(function (SB) {
  const { h } = SB, $ = (s) => document.querySelector(s);
  const S = (SB.state = { focus: null, sel: null, connect: null, pick: null, showAI: true, extra: new Set(), cams: {}, routed: false });
  const LABEL = { source: 'Source', note: 'Note', question: 'Question', connection: 'Connection', hub: 'Hub', project: 'Project' };
  const snap = (v) => Math.round(v / SB.GRID) * SB.GRID;
  let map, crumbKey = null;
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));

  /* ------------------------------------------------------------------ views */
  const viewKey = () => S.focus || 'universe', base = () => '#/' + (S.project ? 'p/' + encodeURIComponent(S.project) + '/' : '');
  function refresh() {
    const sel = SB.get(S.sel);
    map.sel = S.sel;
    map.marks = new Set(S.connect ? S.connect.ids : S.pick && SB.get(S.pick) ? SB.get(S.pick).members || [] : sel && sel.type === 'hub' ? sel.members || [] : []);
    map.setScene(SB.scene());
    chrome();
  }
  function route() {
    if (S.routed) S.cams[viewKey()] = { ...map.cam };
    S.routed = true;
    const at = /^#\/p\/([^/]+)/.exec(location.hash), p = at && SB.get(decodeURIComponent(at[1]));
    if (S.project && S.project !== (p && p.id)) S.cams = {};
    S.project = SB.space = p && p.type === 'project' ? p.id : null;
    if (S.project) SB.projects.tidy(p);
    document.title = S.project ? SB.title(p) + ' · Second Brain' : 'Second Brain'; document.body.classList.toggle('project', !!S.project);
    if (at && !S.project) toast('That project is not here any more. This is the whole map.');
    const m = /\/f\/(.+)$/.exec(location.hash), e = m && SB.get(decodeURIComponent(m[1]));
    S.focus = e ? e.id : null;
    S.connect = S.pick = null; S.extra = new Set();
    if (e && !SB.get(S.sel)) S.sel = e.id;
    refresh(); map.padRight = SB.get(S.sel) ? 400 : 0;
    const cam = S.cams[viewKey()];
    if (cam) { map._fly++; map.cam = { ...cam }; map.draw(); } else map.fit();
    chrome(true); renderPanel();
  }
  /* Focus: show only one thing and what it touches. */
  const focusOn = (id) => { S.sel = id; delete S.cams[id]; const to = base() + 'f/' + id; if (location.hash === to) route(); else location.hash = to; };
  const showAll = () => { const to = base(); if (location.hash === to || (!S.project && location.hash === '')) route(); else location.hash = to; };
  const select = (id) => { S.sel = id; if (S.focus || (SB.get(id) || {}).type === 'hub' || map.marks.size) refresh(); else { map.sel = id; map.draw(); } renderPanel(); };
  const where = (e) => { const a = SB.at(e) || { x: 0, y: 0 }; return { x: a.x, y: a.y }; };
  /* Into the project of this window: things from elsewhere, each with what it is connected to. */
  function bringIn(ids, anchor) {
    const got = []; for (const id of ids) got.push(...SB.projects.pull(id, spot(anchor && SB.at(anchor) ? anchor : null), null));
    refresh(); if (got.length) { S.sel = ids[0]; refresh(); renderPanel(); map.show(ids[0]); map.flash(got); toast('Brought in ' + (got.length === 1 ? 'one thing.' : got.length + ' things.'), true); }
    return got;
  }
  /* Go to wherever a thing is. */
  function goTo(e) {
    if (!e) return;
    if (e.type === 'project') return SB.projects.open(e);
    if (!SB.projects.has(e.id)) return toast('“' + SB.clip(SB.title(e), 50) + '” is not in this project.', () => bringIn([e.id]), 'Bring it in');
    S.sel = e.id;
    const visible = map.byId.has(e.id);
    if (S.focus && !visible) { S.cams.universe = { ...where(e), k: 1 }; return showAll(); }
    refresh(); renderPanel();
    if (!visible || map.cam.k < 0.5) map.fly(where(e).x, where(e).y, Math.max(map.cam.k, 0.9));
  }

  /* ------------------------------------------------------------------ top bar */
  function chrome(force) {
    const f = SB.get(S.focus), key = (SB.projects.now() ? SB.title(SB.projects.now()) : '') + (f ? f.id + SB.title(f) : '') + '|' + !!S.connect + (S.connect ? S.connect.ids.length : '') + '|' + S.pick;
    const pr = SB.projects.now();
    $('#empty').hidden = !!(pr ? SB.members(pr).length : SB.db.ents.size) || !SB.store.root;
    $('#e-title').textContent = pr ? SB.title(pr) : 'An empty sky'; $('#e-bring').hidden = !pr; $('#e-example').hidden = !!pr;
    $('#e-text').textContent = pr ? 'This project is empty. Bring in quotes, facts, observations or sources you already have, or start something new.' : 'Start anywhere. Add a source, a note or a question; connect them when you see how they belong together.';
    const ai = $('#l-ai'); ai.hidden = ![...SB.db.ents.values()].some(SB.isAI); ai.lastChild.textContent = S.showAI ? 'Written by AI' : 'AI hidden';
    const H = SB.history, u = H.undo[H.undo.length - 1], d = H.redo[H.redo.length - 1];
    $('#btn-undo').disabled = !u; $('#btn-undo').title = u ? 'Undo: ' + u.label + ' (Ctrl+Z)' : 'Nothing to undo';
    $('#btn-redo').disabled = !d; $('#btn-redo').title = d ? 'Do again: ' + d.label + ' (Ctrl+Shift+Z)' : 'Nothing to do again';
    if (!force && key === crumbKey) return;
    crumbKey = key;
    fill($('#crumbs'), pr ? h('button', { title: 'This project: rename or delete it', onclick: () => (S.focus ? showAll() : SB.projects.edit(pr)) }, 'Project: ' + SB.clip(SB.title(pr), 40)) : h('button', { onclick: () => (S.focus ? showAll() : map.fit(true)) }, 'Everything'),
      f && h('span', {}, '›'), f && h('b', { title: SB.title(f) }, LABEL[f.type] + ': ' + SB.clip(SB.title(f), 34)));
    const menu = h('div', { id: 'addmenu', hidden: true }, ADD.map(([type, label, key2, fn]) => h('button', { 'data-add': type, onclick: () => { menu.hidden = true; fn(); } }, label, key2 && h('kbd', {}, key2))));
    fill($('#tools'), h('div', { class: 'rel' }, h('button', { class: 'primary', title: 'Add anything, anywhere', onclick: (ev) => { ev.stopPropagation(); menu.hidden = !menu.hidden; } }, '+ Add'), menu),
      h('button', { class: S.connect ? 'on' : '', title: 'Join two or more things (C)', onclick: startConnect }, 'Connect'),
      pr ? h('button', { id: 'btn-bring', title: 'Use anything from your other projects, the whole map or your bibliography', onclick: bringMany }, 'Bring in…') : h('button', { id: 'btn-projects', title: 'Projects open in windows of their own and use the same notes and sources', onclick: SB.projects.list }, 'Projects'),
      f && h('button', { onclick: showAll }, 'Show everything'));
    const hint = $('#hint');
    hint.hidden = !(S.connect || S.pick);
    if (S.connect) fill(hint, S.connect.ids.length + ' chosen. Click two or more things to connect — items or other connections.',
      pr && h('button', { onclick: connectElsewhere }, 'From another project…'),
      h('button', { class: 'primary', disabled: S.connect.ids.length < 2, onclick: finishConnect }, 'Connect them'), h('button', { onclick: cancelModes }, 'Cancel'));
    if (S.pick) fill(hint, 'Click things to add or remove them from “' + SB.clip(SB.title(SB.get(S.pick)), 40) + '”.', h('button', { class: 'primary', onclick: cancelModes }, 'Done'));
  }
  const bringMany = async () => { await SB.projects.bring(() => spot(), (e) => (e.type === 'note' ? (e.kind || 'observation').replace(/^./, (c) => c.toUpperCase()) : LABEL[e.type])); refresh(); renderPanel(); map.fit(true); };
  async function connectElsewhere() { const id = await SB.ui.pick('Connect with something from elsewhere', pickable(ANY, S.connect.ids).filter((x) => !SB.projects.has(x.id)), { message: 'It comes into this project, with what it is connected to.' }); if (typeof id === 'string' && S.connect) { S.connect.ids.push(id); refresh(); } }
  function cancelModes() { S.connect = S.pick = null; refresh(); renderPanel(); }
  const toggle = (arr, id) => { const i = arr.indexOf(id); i < 0 ? arr.push(id) : arr.splice(i, 1); };

  /* dir -1 undoes the last step, +1 does it again. */
  function step(dir) {
    if (!SB.store.ready) return;
    if (document.activeElement) document.activeElement.blur();
    const s = dir < 0 ? SB.undo() : SB.redo();
    if (typeof s === 'string') return toast(s);
    if (!s) return;
    S.connect = S.pick = null; crumbKey = null;
    if (S.focus && !SB.get(S.focus)) { S.focus = null; showAll(); }
    const ids = Object.keys(s.ents).filter((id) => SB.get(id)); for (const id of ids) S.extra.add(id);
    refresh(); renderPanel(); map.flash(ids); if (ids.length && ids.length < 6) map.show(ids[0]);
    toast((dir < 0 ? 'Undone: ' : 'Done again: ') + s.label);
  }

  /* ------------------------------------------------------------------ map events */
  function onClick(n) {
    const e = n && n.ent;
    if (S.pick) {
      const g = SB.get(S.pick);
      if (e && e.id !== g.id && e.type !== 'hub') { g.members = g.members || []; toggle(g.members, e.id); SB.touch(g); refresh(); renderPanel(); }
      return;
    }
    if (S.connect) { if (e && e.type !== 'hub') { toggle(S.connect.ids, e.id); refresh(); } return; }
    if (!e) return select(S.focus);
    select(e.id);
    if (e.type === 'hub' && map.cam.k < 0.4) map.fly(where(e).x, where(e).y, 0.7);
  }
  function onMove(n, dx, dy, done) {
    const e = n.ent;
    SB.move(e, n.x, n.y);
    if (e.type === 'hub') {
      const moved = new Set();   // a hub carries its members, and the members of its connections' diamonds stay put
      for (const m of SB.members(e)) { const a = SB.at(m); if (a && !moved.has(m.id)) { moved.add(m.id); SB.move(m, a.x + dx, a.y + dy); if (done) SB.touch(m); } }
      refresh();
    }
    if (done) { SB.touch(e); if (SB.separate(e.id)) refresh(); }
  }
  function onHover(n, x, y) {
    const tip = $('#tip');
    if (!n || !n.tip || map.cam.k > 0.6) return void (tip.hidden = true);   // already readable on the map
    tip.textContent = n.tip; tip.hidden = false;
    tip.style.left = Math.min(x + 16, innerWidth - 340) + 'px'; tip.style.top = y + 18 + 'px';
  }

  /* ------------------------------------------------------------------ actions
     Anything can be added at any time. `from` is what the new thing springs from (optional). */
  function spot(from, wide) {
    const a = from && SB.at(from); if (a) return SB.freeSpot(a.x + 140, a.y + 100, wide);
    return SB.freeSpot(map.cam.x - (map.padRight || 0) / 2 / map.cam.k, map.cam.y, wide);
  }
  const follows = (o) => (o ? 'Follows from “' + SB.clip(SB.title(o), 70) + '” and will be connected to it.' : null);
  /* Tie a new thing to where it came from, and to the hub being looked at. */
  function settle(e, from) {
    if (from && from.type === 'hub') { from.members = [...(from.members || []), e.id]; SB.touch(from); }
    else if (from) { const c = SB.centre([from, e]); const [x, y] = SB.freeSpot(c[0], c[1], 60); SB.create('connection', { members: [from.id, e.id], x, y }); }
    const f = SB.get(S.focus);
    if (f && f.type === 'hub' && f !== from) { f.members = [...(f.members || []), e.id]; SB.touch(f); }
    S.extra.add(e.id);
    SB.separate();
    refresh(); select(e.id);
    if (!map.byId.has(e.id)) return;
    const at = where(e), [sx, sy] = map.toScreen(at.x, at.y);
    if (sx < 60 || sx > map.w - (map.padRight || 0) - 200 || sy < 80 || sy > map.h - 60) map.fly(at.x + (map.padRight || 0) / 2 / map.cam.k, at.y);
  }
  /* A source's place on the map (made on first use). */
  function placeSource(key, near) {
    let s = SB.sourceEnt(key);
    if (s && !SB.projects.has(s.id)) SB.projects.join([s.id], spot(near));
    if (!s) { const [x, y] = spot(near); s = SB.create('source', { key, x, y }); S.extra.add(s.id); }
    return s;
  }

  /* The note dialog: text, kind, and (optionally) the source it cites, with a page. */
  function noteDialog(o) {
    return SB.ui.custom((finish) => {
      let key = o && o.type === 'source' ? o.key : null;
      const body = h('textarea', { rows: 4, required: true, placeholder: 'One observation, quote or fact' });
      const kind = h('select', {}, [['observation', 'Observation'], ['quote', 'Quote'], ['fact', 'Fact']].map(([v, l]) => h('option', { value: v }, l)));
      const loc = h('input', { type: 'text', placeholder: 'p. 42 / ch. 3 / 01:12:30', autocomplete: 'off' });
      const find = h('input', { type: 'search', placeholder: 'Search your bibliography: author, title, year…', autocomplete: 'off', oninput: () => render() });
      const src = h('div', {});
      function render() {
        if (key) return src.replaceChildren(citation(key), h('div', { class: 'row', style: 'margin-top:8px' }, h('label', { class: 'grow' }, loc), h('button', { type: 'button', onclick: () => { key = null; render(); find.focus(); } }, 'Change')));
        const all = [...SB.db.sources.values()], q = find.value.toLowerCase().trim();
        const hits = all.filter((x) => !q || (SB.bib.short(x) + ' ' + (x.title || '') + ' ' + x._key).toLowerCase().includes(q)).sort((a, b) => SB.bib.short(a).localeCompare(SB.bib.short(b)));
        src.replaceChildren(find, h('div', { class: 'picklist short' }, hits.slice(0, 40).map((x) => h('button', { type: 'button', class: 'item', onclick: () => { key = x._key; render(); loc.focus(); } },
          h('span', { class: 'grow' }, h('b', {}, SB.bib.short(x)), h('small', {}, x.title || 'Untitled')))),
          !hits.length && h('p', { class: 'muted' }, all.length ? 'Nothing matches.' : 'Your bibliography is empty.')),
          h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => $('#file').click() }, 'Import Zotero export…'), h('small', { class: 'muted' }, 'Leave empty for an observation of your own. You can cite more sources afterwards.')));
      }
      bibRender = render; render();
      const form = h('form', { onsubmit: (e) => { e.preventDefault(); finish({ body: body.value.trim(), kind: kind.value, source: key, locator: key ? loc.value.trim() : '' }); } },
        h('h2', {}, 'New note'), h('p', { class: 'muted' }, o && o.type === 'source' ? 'A note from this source.' : follows(o) || 'A free-standing note, until you connect it to something.'),
        h('label', { class: 'f' }, h('span', {}, 'The note'), body), h('label', { class: 'f' }, h('span', {}, 'Kind'), kind),
        h('div', { class: 'f' }, h('span', {}, 'Cite a source (optional)'), src),
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'ghost', onclick: () => finish(null) }, 'Cancel'), h('button', { type: 'submit', class: 'primary' }, 'Add note')));
      body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });
      setTimeout(() => body.focus(), 0);
      return form;
    }).finally(() => { bibRender = null; });
  }
  async function addNote(from) {
    const v = await noteDialog(from);
    if (!v || !v.body) return;
    const [x, y] = spot(from);
    const n = SB.create('note', { kind: v.kind, body: v.body + (v.source ? ' ' + SB.citeMark(v.source, v.locator) : ''), x, y });
    if (v.source) placeSource(v.source, n);
    settle(n, from && from.type === 'source' && from.key === v.source ? null : from);   // the citation already ties it to its source
  }
  async function addQuestion(from) {
    const v = await SB.ui.form('New Question', [{ name: 'title', label: 'What are you asking?', required: true }, { name: 'body', label: 'Thinking so far (optional)', type: 'textarea', rows: 3 }], 'Add Question',
      follows(from) || 'Free-standing, until you connect it to a note, a source or anything else.');
    if (!v) return;
    const [x, y] = spot(from);
    settle(SB.create('question', { title: v.title, body: v.body, x, y }), from);
  }
  async function addSource(from) {
    const key = await pickSource();
    if (!key) return;
    const existed = SB.sourceEnt(key), s = placeSource(key, from);
    if (existed && (!from || SB.connsOf(s.id).some((c) => c.members.includes(from.id)))) return goTo(s);
    settle(s, from);
  }
  async function addHub() {
    const v = await SB.ui.form('New Hub', [{ name: 'title', label: 'Name', required: true, placeholder: 'A territory of thought' }, { name: 'body', label: 'What is it about?', type: 'textarea', rows: 2 }], 'Create Hub',
      'A Hub is a label for a group. Things can be in several Hubs at once.');
    if (!v) return;
    const hubs = SB.all('hub'), first = SB.get(S.sel) && SB.get(S.sel).type !== 'hub' ? [S.sel] : [];
    const hub = SB.create('hub', { title: v.title, body: v.body, members: first, x: snap(map.cam.x), y: snap(map.cam.y - 200 / map.cam.k), hue: hubs.length % SB.PALETTE.length });
    S.extra.add(hub.id); S.pick = hub.id; S.connect = null;
    if (S.focus) { S.sel = hub.id; return focusOn(hub.id); }
    refresh(); select(hub.id);
  }
  /* Connect: choose two or more things (connections included), then say what joins them. */
  function startConnect() {
    const sel = SB.get(S.sel);
    S.connect = S.connect ? null : { ids: sel && sel.type !== 'hub' ? [sel.id] : [] };
    S.pick = null; refresh();
  }
  async function finishConnect() {
    const ids = S.connect.ids.filter(SB.get);
    if (ids.length < 2) return;
    await makeConnection(ids);
  }
  async function makeConnection(ids) {
    const v = await SB.ui.form('Connect ' + ids.length + ' things', [{ name: 'title', label: 'The idea that connects them (optional)', placeholder: 'Say it in a line' },
      { name: 'body', label: 'Describe the connection (optional)', type: 'textarea', rows: 3 }], 'Connect', ids.map((id) => '“' + SB.clip(SB.title(SB.get(id)), 40) + '”').join('  ↔  '));
    S.connect = null;
    if (!v) return refresh();
    if (S.project) for (const id of ids) if (!SB.projects.has(id)) SB.projects.pull(id, spot(SB.get(ids.find(SB.projects.has))));   // with what it is connected to
    const c = SB.centre(ids.map(SB.get)) || [map.cam.x, map.cam.y], [x, y] = SB.freeSpot(c[0], c[1], v.title ? 200 : 60);
    settle(SB.create('connection', { title: v.title || undefined, body: v.body, members: ids, x, y }));
  }
  const ADD = [['note', 'Note', 'N', (f) => addNote(f)], ['question', 'Question', 'Q', (f) => addQuestion(f)], ['source', 'Source', 'S', (f) => addSource(f)],
    ['connection', 'Connection', 'C', () => startConnect()], ['hub', 'Hub', 'H', () => addHub()]];

  const pickable = (types, except) => [...SB.db.ents.values()].filter((e) => types.includes(e.type) && !except.includes(e.id))
    .map((e) => ({ id: e.id, label: SB.title(e), badge: LABEL[e.type], sub: [...(S.project && !SB.projects.has(e.id) ? ['not in this project yet'] : []), ...SB.hubsOf(e.id), ...SB.projects.of(e.id)].map((x) => x.title || x).join(', ') }));
  const ANY = ['question', 'note', 'source', 'connection'];
  async function connectTo(e) {
    const id = await SB.ui.pick('Connect to…', pickable(ANY, [e.id]), { message: 'Anything, anywhere — including another connection.' });
    if (typeof id === 'string') makeConnection([e.id, id]);
  }
  async function addMember(g) {
    const id = await SB.ui.pick('Add to “' + SB.clip(SB.title(g), 30) + '”', pickable(ANY, [g.id, ...(g.members || [])]));
    if (typeof id === 'string') { if (!SB.projects.has(id)) SB.projects.pull(id, spot(g)); g.members = [...(g.members || []), id]; SB.touch(g); refresh(); renderPanel(); }
  }
  async function addToHub(e) {
    const r = await SB.ui.pick('Add to which Hub?', pickable(['hub'], SB.hubsOf(e.id).map((x) => x.id)), { actions: [['New Hub…', 'new']], empty: 'No other Hubs yet.' });
    if (r && r.action) return addHub();
    if (typeof r === 'string') { const hub = SB.get(r); hub.members = [...(hub.members || []), e.id]; SB.touch(hub); refresh(); renderPanel(); }
  }
  async function addToProject(e) {
    const r = await SB.ui.pick('Add to which project?', SB.all('project').filter((p) => !(p.members || []).includes(e.id)).map((p) => ({ id: p.id, label: SB.title(p) })), { actions: [['New Project…', 'new']], empty: 'No other projects yet.', message: 'With what it is connected to.' });
    if (r && r.action) return SB.projects.create(e);
    if (typeof r === 'string') { const n = SB.inSpace(r, () => SB.projects.pull(e.id, SB.centre(SB.members(SB.get(r))) || [0, 0]).length); renderPanel(); toast('Added to “' + SB.clip(SB.title(SB.get(r)), 40) + '”' + (n > 1 ? ', with ' + (n - 1) + ' connected.' : '.'), () => SB.projects.open(SB.get(r)), 'Open it'); }
  }
  /* Insert [@key, page] at the cursor of a text box. */
  async function cite(e, ta) {
    const at = document.activeElement === ta || ta.selectionStart ? ta.selectionStart : (e.body || '').length;
    const key = await pickSource();
    if (!key) return;
    const v = await SB.ui.form('Where in the source?', [{ name: 'loc', label: 'Page, chapter or timestamp (optional)', placeholder: 'p. 42' }], 'Cite', SB.bib.short(SB.db.sources.get(key)));
    if (!v) return;
    const body = e.body || '', pos = Math.min(at, body.length), before = body.slice(0, pos), after = body.slice(pos);
    e.body = before + (before && !/\s$/.test(before) ? ' ' : '') + SB.citeMark(key, v.loc) + (after && !/^[\s.,;:)]/.test(after) ? ' ' : '') + after;
    SB.touch(e); placeSource(key, e); SB.separate(e.id);
    refresh(); renderPanel();
  }
  async function remove(e) {
    const extra = e.type === 'hub' ? 'Everything it groups is kept.' : e.type === 'connection' ? 'The things it joins are kept.' : e.type === 'source' ? 'It leaves the map; the bibliography entry and any citations of it are kept.' : 'It leaves every Connection and Hub it is in.';
    if (!(await SB.ui.confirm('Delete this ' + LABEL[e.type] + '?', '“' + SB.clip(SB.title(e), 80) + '”. ' + extra))) return;
    SB.destroy(e);
    S.sel = null;
    if (e.id === S.focus) return showAll();
    refresh(); renderPanel();
  }

  /* ------------------------------------------------------------------ bibliography */
  let bibRender = null, toastTimer = 0, lastImport = '';
  /* act: true offers Undo; a function is offered under `label`. */
  function toast(msg, act, label = 'Undo') {
    const t = $('#toast'); t.replaceChildren(h('span', {}, msg), act ? h('button', { onclick: () => { t.hidden = true; if (act === true) step(-1); else act(); } }, label) : '');
    t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 7000);
  }
  async function importFiles(files) {
    const out = [];
    for (const file of files) {
      try {
        const text = (await file.text()).replace(/^\uFEFF/, ''), n = SB.bib.parseFile(file.name, text).length;
        if (!n) throw new Error('no references found (export from Zotero as CSL JSON or BibTeX)');
        let name = file.name.replace(/[^\w.\- ]/g, '_');
        if (!/\.(json|bib|bibtex)$/i.test(name)) name += /^\s*[\[{]/.test(text) ? '.json' : '.bib';
        if (SB.bib.linked.has(name)) throw new Error('Zotero already keeps that file up to date here');
        SB.bib.texts.set(name, text);
        out.push(n + ' source' + (n === 1 ? '' : 's') + ' read from ' + file.name);
      } catch (err) { out.push('Could not import ' + file.name + ': ' + (err.message || err)); }
    }
    SB.bib.load(); SB.commitSoon();
    lastImport = out.join(' · ') + '. ' + SB.db.sources.size + ' in the bibliography.';
    refresh(); renderPanel(); if (bibRender) bibRender(); else toast(lastImport);
  }
  /* Add a source the way Zotero does: an item type, creators as separate last / first names (any number
     of authors, editors…), then the item's fields. Stored as CSL JSON, which Zotero imports directly. */
  const ITEM_TYPES = [['book', 'Book'], ['article-journal', 'Journal Article'], ['chapter', 'Book Section'], ['thesis', 'Thesis'], ['report', 'Report'], ['article-newspaper', 'Newspaper Article'],
    ['article-magazine', 'Magazine Article'], ['paper-conference', 'Conference Paper'], ['webpage', 'Web Page'], ['motion_picture', 'Film'], ['broadcast', 'TV / Radio Broadcast'], ['song', 'Audio Recording'],
    ['manuscript', 'Manuscript'], ['document', 'Document']];
  const CREATORS = [['author', 'Author'], ['editor', 'Editor'], ['translator', 'Translator'], ['director', 'Director'], ['contributor', 'Contributor']];
  const SRC_FIELDS = [['issued', 'Date', '1977 or 1977-05-01'], ['container-title', 'Publication / Book Title'], ['volume', 'Volume'], ['issue', 'Issue'], ['page', 'Pages'], ['edition', 'Edition'],
    ['publisher', 'Publisher'], ['publisher-place', 'Place'], ['DOI', 'DOI'], ['ISBN', 'ISBN'], ['URL', 'URL']];
  function manualSource() {
    return SB.ui.custom((finish) => {
      const type = h('select', {}, ITEM_TYPES.map(([v, l]) => h('option', { value: v }, l)));
      const title = h('input', { type: 'text', autocomplete: 'off', 'data-f': 'title' });
      const people = h('div', { class: 'creators' }), err = h('p', { class: 'news', hidden: true });
      const addCreator = (role) => {
        const one = h('input', { type: 'checkbox', title: 'A single name, such as an institution' });
        const last = h('input', { type: 'text', placeholder: 'Last name', autocomplete: 'off', 'data-c': 'last' }), first = h('input', { type: 'text', placeholder: 'First name', autocomplete: 'off', 'data-c': 'first' });
        one.onchange = () => { first.hidden = one.checked; last.placeholder = one.checked ? 'Name' : 'Last name'; };
        const row = h('div', { class: 'row tight creator' }, h('select', { 'data-c': 'role' }, CREATORS.map(([v, l]) => h('option', { value: v, selected: v === role }, l))), last, first,
          h('label', { class: 'one', title: 'One field only, for an institution or a single name' }, one, 'one field'),
          h('button', { type: 'button', class: 'mini', title: 'Remove', onclick: () => { row.remove(); if (!people.children.length) addCreator('author'); } }, '−'),
          h('button', { type: 'button', class: 'mini', title: 'Add another creator', onclick: () => addCreator(row.querySelector('select').value, row) }, '+'));
        row._get = () => ({ role: row.querySelector('select').value, last: last.value.trim(), first: one.checked ? '' : first.value.trim(), single: one.checked });
        people.append(row); if (people.children.length > 1) last.focus();
      };
      addCreator('author');
      const inputs = SRC_FIELDS.map(([k, label, ph]) => [k, h('input', { type: 'text', placeholder: ph, autocomplete: 'off', 'data-f': k }), label]);
      const paste = h('textarea', { rows: 3, placeholder: '@book{…}   or   [{"type":"book", …}]' });
      const form = h('form', { onsubmit: async (e) => {
        e.preventDefault();
        try {
          if (paste.value.trim()) { const items = SB.bib.parseFile('pasted', paste.value.trim()); if (!items.length) throw new Error('No reference found in what you pasted.'); return finish(await SB.bib.addManual(items)); }
          if (!title.value.trim()) throw new Error('A source needs at least a title (or paste a reference below).');
          const csl = { type: type.value, title: title.value.trim() };
          for (const row of people.children) {
            const c = row._get();
            if (!c.last && !c.first) continue;
            (csl[c.role] = csl[c.role] || []).push(c.single || !c.first ? (c.single ? { literal: c.last } : { family: c.last }) : c.last ? { family: c.last, given: c.first } : { literal: c.first });
          }
          for (const [k, el] of inputs) {
            const v = el.value.trim(); if (!v) continue;
            if (k !== 'issued') csl[k] = v;
            else { const m = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(v); csl.issued = m ? { 'date-parts': [m.slice(1).filter(Boolean).map(Number)] } : /\d{4}/.test(v) ? { 'date-parts': [[Number(/\d{4}/.exec(v)[0])]], raw: v } : { raw: v }; }
          }
          finish(SB.bib.addManual([csl]));
        } catch (x) { err.hidden = false; err.textContent = String(x.message || x); }
      } },
        h('h2', {}, 'Add a source'), h('p', { class: 'muted' }, 'Filled in as in Zotero. Saved in your brain as bibliography/second-brain.json, which Zotero can import (File → Import).'),
        h('label', { class: 'f' }, h('span', {}, 'Item Type'), type), h('label', { class: 'f' }, h('span', {}, 'Title'), title),
        h('div', { class: 'f' }, h('span', {}, 'Creators — as many as you need'), people),
        h('div', { class: 'grid2' }, inputs.map(([, el, label]) => h('label', { class: 'f' }, h('span', {}, label), el))),
        h('label', { class: 'f' }, h('span', {}, '…or paste a reference from Zotero instead (BibTeX or CSL JSON)'), paste), err,
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'ghost', onclick: () => finish(null) }, 'Cancel'), h('button', { type: 'submit', class: 'primary' }, 'Add source')));
      setTimeout(() => title.focus(), 0);
      return form;
    });
  }
  function citation(key, locator) {
    const s = SB.db.sources.get(key);
    if (!s) return h('div', { class: 'cite' }, 'Not in the bibliography: ', h('code', {}, '@' + (key || '—')), '. Add it in Zotero if you sync with it, or import the export that contains it.');
    const f = SB.bib.full(s), z = SB.bib.zoteroLink(s), url = s.URL || (s.DOI && 'https://doi.org/' + s.DOI);
    return h('div', { class: 'cite' }, f.authors && f.authors + '. ', f.year + '. ', h('i', {}, f.title), '. ', f.tail && f.tail + '. ', locator && h('b', {}, locator),
      h('div', { class: 'row' }, h('code', {}, SB.citeMark(key, locator)), z && h('a', { href: z }, 'Open in Zotero'), url && h('a', { href: url, target: '_blank', rel: 'noopener' }, 'Link')));
  }
  /* One dialog for browsing and for choosing. Resolves a key (choose), {read}, {manual} or null. */
  function bibDialog(choose) {
    return SB.ui.custom((finish) => {
      const title = h('h2', {}), list = h('div', { class: 'picklist' }), files = h('div', { class: 'row files' });
      const news = h('p', { class: 'news', hidden: true }); lastImport = '';
      const input = h('input', { type: 'search', placeholder: 'Search author, title, year or citation key…', autocomplete: 'off', oninput: () => render() });
      let openKey = null;
      function render() {
        const all = [...SB.db.sources.values()].sort((a, b) => SB.bib.short(a).localeCompare(SB.bib.short(b)));
        const count = {}; for (const e of SB.db.ents.values()) for (const k of new Set(SB.citesOf(e).map((c) => c.key))) count[k] = (count[k] || 0) + 1;
        const reading = new Set(SB.all('source').map((r) => r.key));
        title.textContent = (choose ? 'Choose a source' : 'Bibliography') + ' · ' + all.length + ' source' + (all.length === 1 ? '' : 's');
        const q = input.value.toLowerCase().trim();
        const hits = all.filter((s) => !q || (SB.bib.short(s) + ' ' + (s.title || '') + ' ' + s._key + ' ' + (s['container-title'] || '')).toLowerCase().includes(q));
        list.replaceChildren(...hits.slice(0, 200).map((s) => {
          const row = h('button', { type: 'button', class: 'item', onclick: () => { if (choose) return finish(s._key); openKey = openKey === s._key ? null : s._key; render(); } },
            h('span', { class: 'grow' }, h('b', {}, SB.bib.short(s)), h('small', {}, s.title || 'Untitled')),
            count[s._key] ? h('span', { class: 'badge' }, 'cited ' + count[s._key] + '×') : reading.has(s._key) && h('span', { class: 'badge' }, 'on the map'));
          return openKey !== s._key ? row : h('div', { class: 'src-open' }, row, citation(s._key),
            h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => finish({ read: s._key }) }, reading.has(s._key) ? 'Show it on the map' : 'Put it on the map')));
        }));
        if (hits.length > 200) list.append(h('p', { class: 'muted' }, 'Showing the first 200 of ' + hits.length + '. Search to narrow.'));
        if (!hits.length) list.append(h('p', { class: 'muted' }, all.length ? 'Nothing matches.' : 'Empty. Press Sync with Zotero… to bring in your library, or add a source yourself.'));
        news.hidden = !lastImport; news.textContent = lastImport;
        files.replaceChildren(...SB.bib.files.map(({ name, used, total }) => h('span', { class: 'file', title: used < total ? (total - used) + ' already in another file' : '' },
          (name === SB.bib.LOCAL ? 'Added here' : name) + ' · ' + (used < total ? used + ' of ' + total : total),
          SB.bib.linked.has(name) ? h('button', { type: 'button', class: 'mini', title: 'Kept up to date by Zotero. Click for more.', onclick: () => finish({ zotero: true }) }, '⟳ Zotero') : h('button', { type: 'button', class: 'mini', title: 'Remove this file from the brain (notes that cite it are kept)', onclick: async () => {
            if (!window.confirm('Remove ' + name + ' from this brain? Notes that cite its sources are kept, and you can undo it.')) return;
            SB.bib.drop(name); refresh(); renderPanel(); render();
          } }, '×'))));
      }
      bibRender = render; render();
      setTimeout(() => input.focus(), 0);
      return h('div', {}, title, h('p', { class: 'muted' }, choose ? 'Pick a source.' : 'Click a source to see it and put it on the map. You can also drop a Zotero export anywhere on the window; one with the same name replaces the old one.'),
        input, news, list, files, h('div', { class: 'row end' }, h('button', { type: 'button', class: SB.bib.linked.size ? '' : 'primary', onclick: () => finish({ zotero: true }) }, SB.bib.linked.size ? 'Zotero: connected' : 'Sync with Zotero…'), h('button', { type: 'button', onclick: () => $('#file').click() }, 'Import Zotero export…'),
          h('button', { type: 'button', onclick: () => finish({ manual: true }) }, 'Add a source…'), h('button', { type: 'button', class: 'ghost', onclick: () => finish(null) }, 'Close')));
    }).finally(() => { bibRender = null; });
  }
  async function pickSource() {
    for (;;) {
      const r = await bibDialog(true);
      if (r && r.manual) { const k = await manualSource(); if (k) return k; continue; }
      if (r && r.zotero) { await SB.zotero.guide(); continue; }
      return typeof r === 'string' ? r : null;
    }
  }
  async function bibliography() {
    for (;;) {
      const r = await bibDialog(false);
      if (!r) return;
      if (r.read) { const s = SB.sourceEnt(r.read); if (s) return goTo(s); return settle(placeSource(r.read)); }
      if (r.manual) await manualSource();
      if (r.zotero) await SB.zotero.guide();
    }
  }

  /* ------------------------------------------------------------------ side panel */
  const field = (label, el) => h('label', { class: 'f' }, h('span', {}, label), el);
  const bind = (e, key, tag, attrs) => h(tag || 'input', { ...(attrs || {}), value: e[key] || '', oninput: (ev) => { e[key] = ev.target.value; SB.touch(e); refresh(); }, onchange: () => { SB.separate(e.id); SB.commit('make room for “' + SB.clip(SB.title(e), 40) + '”', 'edit:' + e.id + ':' + key); refresh(); } });
  const full = (e) => (e.type === 'note' ? SB.readable(e.body) : SB.title(e));
  const chip = (e) => h('button', { class: 'chip t-' + e.type, title: LABEL[e.type], onclick: () => goTo(e) }, full(e));
  const section = (title, ...kids) => h('section', {}, h('h3', {}, title), ...kids);
  const row = (e, badge) => h('button', { class: 'item' + (SB.isAI(e) ? ' ai' : ''), onclick: () => goTo(e) }, h('span', { class: 'badge' }, badge || LABEL[e.type]), h('span', { class: 'grow' }, full(e)));

  /* Any text can cite sources inline; the references it cites are listed under it. */
  function textWithCites(e, label, rows) {
    const ta = bind(e, 'body', 'textarea', { rows, placeholder: e.type === 'note' ? 'One observation, quote or fact' : '' }), refs = h('div', { class: 'refs' });
    const show = () => refs.replaceChildren(...SB.citesOf(e).map((c) => citation(c.key, c.locator)));
    ta.addEventListener('input', show); show();
    return [field(label, ta), h('div', { class: 'row' }, h('button', { 'data-cite': '1', onclick: () => cite(e, ta) }, 'Cite a source…'), h('small', { class: 'muted' }, 'or type [@key, p. 42]')), refs];
  }
  function membersSection(p, g) {
    const items = SB.members(g);
    const move = (i, d) => { const a = g.members, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; SB.touch(g); refresh(); renderPanel(); };
    const drop = (id) => { g.members = g.members.filter((x) => x !== id); SB.touch(g); refresh(); renderPanel(); };
    p.append(section((g.type === 'hub' ? 'In this Hub' : 'Joins') + ' · ' + items.length, items.map((it, i) => h('div', { class: 'row tight' }, row(it),
      h('button', { class: 'mini', title: 'Earlier', onclick: () => move(g.members.indexOf(it.id), -1) }, '↑'), h('button', { class: 'mini', title: 'Later', onclick: () => move(g.members.indexOf(it.id), 1) }, '↓'),
      h('button', { class: 'mini', title: 'Take out (it is not deleted)', onclick: () => drop(it.id) }, '×'))),
      h('div', { class: 'row' }, h('button', { onclick: () => { S.pick = g.id; S.connect = null; refresh(); } }, 'Pick on the map'), h('button', { onclick: () => addMember(g) }, '+ Add from anywhere'))));
  }
  const build = {
    note(p, e) {
      const kind = h('select', { onchange: (ev) => { e.kind = ev.target.value; SB.touch(e); refresh(); } }, ['observation', 'quote', 'fact'].map((k) => h('option', { value: k, selected: (e.kind || 'observation') === k }, k[0].toUpperCase() + k.slice(1))));
      p.append(field('Kind', kind), ...textWithCites(e, 'The note', 6));
    },
    question(p, e) { p.append(field('Question', bind(e, 'title', 'textarea', { rows: 2 })), ...textWithCites(e, 'Thinking so far', 5)); },
    connection(p, e) {
      p.append(field('The idea that connects them', bind(e, 'title', 'textarea', { rows: 2, placeholder: 'Optional — say it in a line' })), ...textWithCites(e, 'Description', 4));
      membersSection(p, e);
    },
    hub(p, e) { p.append(field('Name', bind(e, 'title')), ...textWithCites(e, 'About', 3)); membersSection(p, e); },
    source(p, e) {
      p.append(citation(e.key));
      const ta = h('textarea', { rows: 3, placeholder: 'One observation, quote or fact…', 'data-draft': '1' }), loc = h('input', { 'data-draft': '1', placeholder: 'p. 42 / 01:12:30' });
      const kind = h('select', { 'data-draft': '1' }, ['observation', 'quote', 'fact'].map((k) => h('option', { value: k }, k[0].toUpperCase() + k.slice(1))));
      const list = h('section', {});
      const renderCited = () => { const cs = SB.citing(e.key); list.replaceChildren(h('h3', {}, 'Cited by · ' + cs.length), ...cs.map((c) => row(c, (SB.citesOf(c).find((x) => x.key === e.key) || {}).locator || LABEL[c.type]))); };
      const add = () => {
        if (!ta.value.trim()) return;
        const [x, y] = SB.freeSpot(where(e).x, where(e).y - 100);
        const n = SB.create('note', { kind: kind.value, body: ta.value.trim() + ' ' + SB.citeMark(e.key, loc.value.trim()), x, y });
        const f = SB.get(S.focus); if (f && f.type === 'hub') { f.members = [...(f.members || []), n.id]; SB.touch(f); }
        S.extra.add(n.id); SB.separate(); ta.value = ''; refresh(); renderCited(); ta.focus();
      };
      ta.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) add(); });
      loc.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') add(); });
      p.append(section('Take notes from it, line by line', ta, h('div', { class: 'row' }, kind, loc, h('button', { class: 'primary', onclick: add }, 'Add')), h('small', { class: 'muted' }, 'Ctrl + Enter adds the note and keeps you typing.')));
      renderCited(); p.append(list, field('Remarks on the source', bind(e, 'body', 'textarea', { rows: 3 })));
    },
  };

  function renderPanel() {
    const p = $('#panel'), e = SB.get(S.sel);
    noteView();
    map.padRight = e ? 400 : 0;
    p.hidden = !e;
    if (!e) return;
    p.replaceChildren(h('div', { class: 'p-head' }, h('span', { class: 'badge big t-' + e.type }, LABEL[e.type]),
      SB.isAI(e) ? h('span', { class: 'badge ai' }, 'AI' + (e.agent ? ' · ' + e.agent : '')) : h('span', { class: 'badge you' }, 'You'),
      h('span', { class: 'grow' }), S.focus === e.id ? h('button', { onclick: showAll }, 'Show everything') : h('button', { title: 'Show only this and what it touches (or double-click it)', onclick: () => focusOn(e.id) }, 'Focus'),
      h('button', { class: 'mini', title: 'Close', onclick: () => select(null) }, '×')));
    build[e.type](p, e);
    if (e.type !== 'hub') {
      const conns = SB.connsOf(e.id);
      p.append(section('Connections · ' + conns.length, conns.map((c) => h('div', { class: 'conn' + (SB.isAI(c) ? ' ai' : '') }, chip(c),
        h('small', { class: 'muted' }, ' with ', SB.members(c).filter((m) => m !== e).map(full).join(' · ') || 'nothing else yet'))),
        h('div', { class: 'row' }, h('button', { onclick: () => connectTo(e) }, '+ Connect to…'))));
      p.append(section('Hubs', SB.hubsOf(e.id).map(chip), h('button', { onclick: () => addToHub(e) }, '+ Add to a Hub')));
    }
    const mine = SB.projects.of(e.id), more = S.project ? SB.projects.around(e.id) : [];
    p.append(section('Projects', mine.map((x) => (x.id === S.project ? h('span', { class: 'badge' }, 'This project') : chip(x))), h('div', { class: 'row' },
      more.length > 0 && h('button', { 'data-pull': '1', title: 'Its connections, what they join and the sources it cites, from anywhere', onclick: () => { const got = SB.projects.join(more, spot(e), e); refresh(); renderPanel(); map.flash(got); map.fit(true); toast('Brought in ' + got.length + (got.length === 1 ? ' thing.' : ' things.'), true); } }, 'Bring in what it is connected to (' + more.length + ')'),
      S.project ? h('button', { title: 'It is kept everywhere else', onclick: () => { SB.projects.leave(e.id); if (S.focus === e.id) return showAll(); S.sel = null; refresh(); renderPanel(); toast('Taken out of this project, and kept everywhere else.', true); } }, 'Take out of this project')
        : h('button', { onclick: () => addToProject(e) }, '+ Add to a project'))));
    p.append(section(e.type === 'hub' ? 'Add to this Hub' : 'Follow on from this', h('div', { class: 'row' },
      ADD.slice(0, 3).map(([t, label, , fn]) => h('button', { 'data-follow': t, onclick: () => fn(e) }, '+ ' + label)))));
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
  /* Remember the place on the map in backup.json, a moment after it last changed. */
  let viewTimer = 0, lookTimer = 0;
  /* What “this one” and “here” mean to an AI beside you. */
  function noteLooking() {
    const e = SB.get(S.sel), k = map.cam.k;
    SB.store.writeLooking(JSON.stringify({ selected: e ? e.id : null, text: e ? SB.clip(full(e), 200) : null, at: e && where(e), project: S.project || null, focus: S.focus, middle: { x: Math.round(map.cam.x - map.padRight / 2 / k), y: Math.round(map.cam.y) } }, null, 1) + '\n');
  }
  function noteView() {
    if (!SB.store.ready) return;
    if (SB.live.on && SB.windows.lead) { clearTimeout(lookTimer); lookTimer = setTimeout(noteLooking, 250); }
    if (S.project) return;                                              // the backup remembers the main window's place
    const view = (SB.store.view = { cam: { ...map.cam }, focus: S.focus, sel: S.sel, showAI: S.showAI });
    clearTimeout(viewTimer); viewTimer = setTimeout(() => { SB.store.backupSoon(); SB.windows.send('view', { view }); }, 1000);
  }
  /* ------------------------------------------------------------------ an AI working in the same folder */
  const spotNow = () => { const k = map.cam.k; return [map.cam.x - (map.padRight || 0) / 2 / k, map.cam.y]; };
  function redraw() {
    // Redraw the panel without taking the cursor away from someone who is typing in it, or losing what is not saved yet.
    const p = $('#panel'), at = document.activeElement, boxes = () => [...p.querySelectorAll('input,textarea,select')], was = boxes(), i = was.indexOf(at), drafts = was.map((b) => (b.dataset.draft ? b.value : null)), top = p.scrollTop;
    const sel = i >= 0 && at.selectionStart != null ? [at.selectionStart, at.selectionEnd] : null;
    refresh(); renderPanel(); p.scrollTop = top;
    const now = boxes(); drafts.forEach((v, n) => { if (v != null && now[n] && now[n].dataset.draft) now[n].value = v; });
    if (i >= 0 && now[i]) { now[i].focus({ preventScroll: true }); if (sel) now[i].setSelectionRange(sel[0], sel[1]); }
    return { i };
  }
  /* Something was changed in another window. */
  function heard(ids) {
    if (S.project && !SB.get(S.project)) return showAll();
    if (S.focus && !SB.get(S.focus)) return showAll();
    if (S.sel && !SB.get(S.sel)) S.sel = null;
    aiButton(); redraw(); map.flash(ids.filter((id) => map.byId.has(id))); if (bibRender) bibRender(); if (SB.zotero.onChange) SB.zotero.onChange();
  }
  function outside(r) {
    const done = SB.inSpace(null, () => SB.live.take(r, S.project ? () => SB.centre(SB.members(SB.get(S.project))) || [0, 0] : spotNow));
    if (!done.any) return;
    if (S.project && !SB.get(S.project)) return showAll();
    if (S.project && done.added.length) {   // made while you look at this project, so it belongs here
      const made = done.added.filter((e) => e.type !== 'project').map((e) => e.id), cited = made.flatMap((id) => SB.citesOf(SB.get(id)).map((c) => (SB.sourceEnt(c.key) || {}).id)).filter(Boolean);
      done.ids.push(...SB.projects.join(made, spotNow(), SB.get(S.sel)), ...SB.projects.join(cited, spotNow())); SB.commit(done.label + ' (from the folder)', done.key, true);
    }
    for (const id of done.ids) S.extra.add(id);
    if (S.focus && !SB.get(S.focus)) { S.focus = null; showAll(); }
    const { i } = redraw();
    const here = done.ids.filter((id) => map.byId.has(id)), last = here[here.length - 1];
    map.flash(here);
    if (last && !S.connect && !S.pick && i < 0 && !$('#dlg').open) map.show(last);
    if (bibRender && done.bib) bibRender();
    if (SB.zotero.onChange && done.bib) SB.zotero.onChange();
    if (done.errors.length) toast(done.errors.slice(0, 3).join(' '));
    else if (done.ids.length && !here.length) toast('Written by an AI, and hidden just now: ' + (done.label || 'a new thing') + '.', () => { S.showAI = true; refresh(); noteView(); map.show(done.ids[0]); map.flash(done.ids); }, 'Show');
    else if (done.label) toast('From the folder — ' + done.label + '. ' + done.zotero, true);
    else if (done.zotero) toast(done.zotero);
  }

  /* The AI is a program of its own, Claude Code or Codex, signed in to by whoever uses it. This page never sees that login:
     it only follows the files the AI writes. */
  function aiButton() { const b = $('#btn-ai'), on = SB.live.on; b.textContent = 'AI: ' + (on ? 'on' : 'off'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = on ? 'What an AI writes in your files appears here as it is written. Click to stop following.' : 'Take notes together with an AI'; }
  const keep = (k, v) => { try { if (v === undefined) return localStorage.getItem('second-brain-' + k); localStorage.setItem('second-brain-' + k, v); } catch (e) { /* no storage: forgotten */ } return null; };
  function toggleAI() {
    const on = !SB.live.on; SB.live.set(on); aiButton(); noteView();
    if (!on) return toast('AI off: changes made to the files wait until you turn it on again. To stop the AI itself, stop it in its own window.');
    if (keep('ai-help') === 'hide' && SB.store.ready && SB.store.kind === 'folder') toast('AI on: changes made to the files appear here at once.', aiHelp, 'How to use it'); else aiHelp();
  }
  /* What the AI is, what it costs, and how to begin, one small step at a time. */
  async function aiHelp() {
    const folder = SB.store.ready && SB.store.kind === 'folder', name = folder ? '“' + SB.store.name + '”' : 'the folder with your brain';
    const say = 'Read AI-GUIDE.md in this folder, then help me with my Second Brain' + (folder ? ' “' + SB.store.name + '”' : '') + '. I am watching it in my browser, so work in small steps, one file at a time, and ask me before you settle or delete anything.';
    const link = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t), b = (t) => h('b', {}, t), li = (...x) => h('li', {}, ...x), btn = (t, onclick, more) => h('button', { type: 'button', onclick, ...more }, t);
    const who = {
      claude: { name: 'Claude', plan: 'Claude plan (Pro or higher)', to: 'Anthropic', model: 'Sonnet, at low effort',
        steps: () => [li('Install the ', link('https://code.claude.com/docs/en/desktop-quickstart', 'Claude desktop app'), ', open it and ', b('sign in with your own account'), '.'),
          li('Click the ', b('Code'), ' tab. Choose ', b('Local'), ', then ', b('Open folder…'), ', and pick ' + name + '. If it asks whether you trust the folder, say yes.'),
          li('Under the message box, check that it says ', b('Sonnet'), ' with ', b('Low'), ' effort. Choose ', b('Accept edits'), ', so that it need not ask you before every note.')],
        voice: () => [li('If you see ', b('Talk to Claude'), ' in the message box, click it and speak. Click ', b('End call'), ' when you are done.'),
          li('Using Claude Code in a terminal instead? Type ', b('/voice'), ', hold the ', b('space bar'), ' while you speak, let go, and press ', b('Enter'), '.')] },
      chatgpt: { name: 'ChatGPT', plan: 'ChatGPT plan', to: 'OpenAI', model: 'GPT-6.1 Terra, at low effort',
        steps: () => [li('Install the ', link('https://developers.openai.com/codex/quickstart', 'ChatGPT desktop app'), ', open it and ', b('sign in with your own account'), '.'),
          li('Choose ', b('Codex'), ', then open the folder ' + name + '. If it asks whether you trust the folder, say yes: only then are the low-use settings read.'),
          li('Near the message box, check that it says ', b('GPT-6.1 Terra'), ' with ', b('Low'), ' (or Light) effort. If your plan does not offer it, choose the smallest model there is.')],
        voice: () => [li('Click the ', b('microphone'), ' at the message box, and allow it to listen if your computer asks.'), li('Speak, check the words, and send them.')] } };
    await SB.ui.custom((finish) => {
      const body = h('div', { class: 'aihelp' }), hide = h('input', { type: 'checkbox', checked: keep('ai-help') === 'hide', onchange: () => keep('ai-help', hide.checked ? 'hide' : 'show') });
      const show = (id) => {
        const w = who[id]; keep('ai-choice', id);
        const box = h('textarea', { class: 'say', rows: 4, readOnly: true, 'data-say': '1' }); box.value = say;
        const copy = btn('Copy the message', async () => { box.select(); try { await navigator.clipboard.writeText(say); } catch (e) { document.execCommand('copy'); } copy.textContent = 'Copied'; }, { class: 'primary' });
        body.replaceChildren(h('div', { class: 'seg' }, ...Object.keys(who).map((k) => btn(who[k].name, () => show(k), { class: k === id ? 'on' : '' }))),
          h('h3', {}, 'How it works'),
          h('p', {}, 'You talk to ' + w.name + ' in its own window. It writes notes, sources and connections into your folder, and they appear on this map as it works, with a dashed ring that marks them as the AI’s. You can undo anything it does.'),
          h('h3', {}, 'What it uses'),
          h('p', {}, b('It uses up your own ' + w.plan + '.'), ' Every message counts, and so does every file it reads or writes, above all a long PDF. To use little, this folder sets it to ' + w.model + '. The map itself uses nothing. No API key is needed, and this page never sees your login.'),
          h('p', { class: 'muted' }, 'What you say, and the files it reads, are sent to ' + w.to + '.'),
          h('h3', {}, 'Step by step'),
          h('ol', { class: 'steps' },
            li('Keep all the app’s files together in one folder on your computer: index.html, AI-GUIDE.md and the rest. ', folder ? 'You are using ' + name + '.' : ''),
            ...w.steps(),
            li('Copy this message, paste it there and press ', b('Enter'), ':', box, copy),
            li('Put the two windows side by side, and keep this one in view. Then just talk to it, for example:',
              h('ul', {}, ...['“Make individual notes on this PDF, with page numbers.” (attach it there first)', '“Make a source for Ong, Orality and Literacy.”', '“I’m reading Goody, page 81. Note: lists have edges.”',
                '“Connect this thought with the one about forgetting, down to the south-east.” (“this” is whatever you have clicked here)'].map((x) => h('li', {}, h('i', {}, x)))))),
          h('h3', {}, 'Talking instead of typing'), h('ol', { class: 'steps' }, ...w.voice()),
          h('h3', {}, 'Your own wishes'), h('p', {}, 'Write them in a file called MY-INSTRUCTIONS.md in this folder. The AI reads it each time, and updates leave it alone.'),
          h('h3', {}, 'To stop'), h('p', {}, 'Stop ' + w.name + ' in its own window. Turning AI off here only stops this map from following it.'));
      };
      show(keep('ai-choice') === 'chatgpt' ? 'chatgpt' : 'claude');
      return h('div', {}, h('h2', {}, 'Work with an AI'),
        !folder && h('p', { class: 'warn' }, 'First open a folder on your computer (Settings → Open another folder… or Copy everything to a folder…). An AI cannot reach a brain kept inside the browser.'),
        body, h('div', { class: 'row end' }, h('label', { class: 'check grow' }, hide, ' Do not show this each time'), btn('Close', () => finish(null))));
    });
  }

  async function start(handle, kind) {
    const backup = await SB.store.readBackup(handle), foreign = SB.store.foreign(backup);   // before anything is written there
    if (foreign) return toast('That folder was not opened, so nothing in it is overwritten. ' + foreign + ' Choose another folder.');
    if (SB.store.ready) { await SB.store.flush(); SB.windows.leave(); }
    SB.space = null; clearTimeout(viewTimer); clearTimeout(lookTimer); SB.store.ready = false;
    SB.store.open(handle, kind); SB.store.remember({ kind, handle: kind === 'folder' ? handle : null });
    SB.live.reset(); SB.db.ents = new Map(); SB.bib.texts = new Map(); SB.bib.linked.clear(); SB.db.sources.clear();
    for (const n of (backup && Array.isArray(backup.zotero) && backup.zotero) || []) if (typeof n === 'string' && n !== SB.bib.LOCAL) SB.bib.linked.add(n);
    SB.store.brain = (backup && typeof backup.brain === 'string' && backup.brain) || Math.random().toString(36).slice(2) + Date.now().toString(36);
    const old = await SB.store.isLegacy(), loaded = old ? await SB.store.loadLegacy() : null, read = await SB.store.pull();
    const dead = read.files.filter((f) => f.raw.deleted === true), kept = (backup && !backup.damaged && backup.entities) || [], put = (e) => SB.db.ents.set(e.id, e);
    if (old) SB.migrate(loaded).forEach(put);                                 // a brain from the first version: rewritten in the flat format below
    else for (const f of read.files) if (f.raw.deleted !== true) put(SB.live.clean({ ...f.raw }));
    for (const f of read.bib) SB.bib.texts.set(f.name, f.text);
    const took = backup ? SB.store.restore(backup) : { ents: [], bib: [] };   // files deleted, or a newer backup copied in
    for (const f of dead) if (!SB.get(f.id) && f.raw.author) put(SB.live.clean({ ...f.raw }));
    // The history belongs to what the backup holds. What the files say beyond that was done elsewhere, and becomes one more step.
    const ents = SB.db.ents, texts = SB.bib.texts, before = new Map(kept.filter((e) => e && ents.has(e.id)).map((e) => [e.id, e]));
    const news = before.size > 0 && !old && (read.files.some((f) => !before.has(f.id) || (SB.canon(before.get(f.id)) !== SB.canon(f.raw) && !took.ents.includes(before.get(f.id)))) || dead.length > 0);
    if (before.size) { SB.db.ents = before; SB.bib.texts = new Map((backup.bibliography || []).map((f) => [f.name, f.text])); }
    SB.history.begin(backup && backup.history);
    SB.bib.load(); const was = SB.zotero.state();
    SB.db.ents = ents; SB.bib.texts = texts; SB.bib.load();
    const zotero = was.size ? SB.zotero.after(was) : '';                      // what Zotero did while this page was closed
    // A file with a mistake in it stays as it is, for whoever made the mistake to correct; the map shows what the backup has.
    const fine = (dir, name, base) => !read.bad.has(dir + '/' + name) || (base(), false), DIR = { source: 'sources', note: 'notes', question: 'questions', connection: 'connections', hub: 'hubs', project: 'projects' };
    for (const e of old ? ents.values() : took.ents) if (fine(DIR[e.type], e.id + '.md', () => SB.store.disk.set(e.id, SB.canon(e)))) SB.store.queueSave(e);
    for (const f of took.bib) if (fine('bibliography', f.name, () => SB.store.diskBib.set(f.name, f.text))) SB.store.queueBib(f.name, f.text);
    for (const f of dead) { const e = SB.get(f.id); if (e) SB.destroy(e); SB.store.remove(f.raw); }
    const wrong = [...read.errors, ...SB.live.tidy(new Set(news ? read.files.map((f) => f.id) : []))];
    SB.live.placeCited([...SB.db.ents.values()]);
    const view = (SB.store.view = (backup && backup.view) || null);
    SB.live.placeAll([...SB.db.ents.keys()], view && view.cam && isFinite(view.cam.x + view.cam.y) ? [view.cam.x, view.cam.y] : [0, 0]);
    SB.separate();
    SB.commit(news ? 'changes made to the files while this page was closed' : 'make room on the map', null, true);
    SB.store.ready = true;
    await SB.store.flush();                                          // also (re)builds backup.json if it was missing
    if (old) { const now = Object.values(DIR); for (const e of loaded) if (!now.includes(e._dir) || !SB.db.ents.has(e.id)) SB.store.removeLegacy(e._dir, e.id); }
    if (backup && backup.damaged) toast('backup.json could not be read. It was kept as backup-damaged.json and a new one was built from your files.');
    else if (wrong.length) toast(wrong.slice(0, 3).join(' '));
    else if (took.ents.length + took.bib.length) toast('Restored ' + (took.ents.length + took.bib.length) + ' item' + (took.ents.length + took.bib.length === 1 ? '' : 's') + ' from ' + SB.store.BACKUP + '. ' + zotero);
    else if (news) toast('Files were changed while this page was closed. Those changes are on the map now. ' + zotero, true);
    else if (zotero) toast(zotero);
    $('#welcome').hidden = true;
    $('#btn-store').title = 'Settings, backups and updates. Kept in: ' + SB.store.name;
    S.cams = {}; S.routed = false; S.sel = null; S.project = null; S.showAI = true;
    if (/^#\/p\//.test(location.hash)) { if (view) S.showAI = view.showAI !== false; }
    else if (view) {   // carry on where you left off
      const f = SB.get(view.focus) ? view.focus : null;
      S.sel = SB.get(view.sel) ? view.sel : null; S.showAI = view.showAI !== false;
      if (view.cam && view.cam.k > 0 && isFinite(view.cam.x + view.cam.y + view.cam.k)) S.cams[f || 'universe'] = view.cam;
      history.replaceState(null, '', f ? '#/f/' + f : '#/');
    }
    route(); SB.windows.join(); SB.live.kick(); if (!S.project) SB.setup.check().catch((e) => console.warn(e));
  }
  const openFolder = async () => { try { await start(await SB.store.pickFolder(), 'folder'); } catch (e) { if (e.name !== 'AbortError') toast('Could not open that folder: ' + e.message); } };
  const openBrowser = async () => start(await SB.store.browserRoot(), 'browser');
  async function settings() {
    const browser = SB.store.kind === 'browser', folder = SB.store.canPickFolder();
    const r = await SB.ui.pick('Settings', [], { empty: 'Kept in: ' + SB.store.name + '. ' + (browser
      ? 'Stored privately inside this browser. Copy it to a folder to get the Markdown files.' : 'Every source, note, question, connection and hub is a Markdown file in this folder. Changes made to the files by another program, such as an AI, appear here by themselves while the AI button is on.'),
      actions: [folder && ['Open another folder…', 'folder'], !browser && ['Use browser storage', 'browser'], folder && ['Copy everything to a folder…', 'copy'], ['Download a backup', 'download'], ['Restore from a backup file…', 'restore'], ['Reload from disk', 'reload'], ['How it all works', 'primer'], ['Folder set-up', 'setup'], ['Projects…', 'projects'], ['Sync with Zotero…', 'zotero'], ['Check for an update', 'update']].filter(Boolean),
      message: 'A complete copy is kept in ' + SB.store.BACKUP + (browser ? ' inside this storage; download it to keep it safe.' : ' in this folder and rewritten after every change. If the other files go missing, they are rebuilt from it the next time you open the folder.') });
    if (!r || !r.action) return;
    await SB.store.flush();
    if (r.action === 'update') return SB.update.check(true);
    if (r.action === 'zotero') return SB.zotero.guide();
    if (r.action === 'setup') return SB.setup.guide();
    if (r.action === 'primer') return SB.setup.primer();
    if (r.action === 'projects') return SB.projects.list();
    if (r.action === 'folder') openFolder();
    if (r.action === 'browser') openBrowser();
    if (r.action === 'reload') start(SB.store.root, SB.store.kind);
    if (r.action === 'download') { const a = h('a', { href: URL.createObjectURL(new Blob([SB.store.snapshot()], { type: 'application/json' })), download: SB.store.BACKUP }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    if (r.action === 'restore') $('#backupfile').click();
    if (r.action === 'copy') { try { const t = await SB.store.pickFolder(); await SB.store.copyTo(t); if (await SB.ui.confirm('Copied', 'Work from “' + t.name + '” from now on?', 'Switch to it')) start(t, 'folder'); } catch (e) { if (e.name !== 'AbortError') toast(e.message); } }
  }

  async function boot() {
    map = SB.map = new SB.StarMap($('#map'));
    map.on = { click: onClick, move: onMove, hover: onHover, dbl: (n) => n && n.ent && !S.connect && !S.pick && focusOn(n.ent.id), view: noteView };
    document.addEventListener('visibilitychange', () => { if (document.hidden && SB.store.ready) { noteView(); clearTimeout(viewTimer); SB.store.flush(); } });
    SB.store.onStatus = (s) => { const el = $('#status'); el.textContent = { saving: 'Saving…', saved: 'Saved', error: 'Could not save' }[s]; el.className = s; };
    window.addEventListener('hashchange', route);
    window.addEventListener('beforeunload', (e) => { if (SB.store.ready && (SB.store.dirty.size || SB.store.bib.size)) { SB.store.flush(); e.preventDefault(); } });
    $('#search').addEventListener('input', search);
    $('#search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = $('#results .item'); b && b.click(); } if (e.key === 'Escape') { e.target.value = ''; search(); e.target.blur(); } });
    $('#btn-bib').onclick = bibliography; $('#btn-store').onclick = settings; $('#btn-ai').onclick = toggleAI; $('#btn-undo').onclick = () => step(-1); $('#btn-redo').onclick = () => step(1);
    SB.store.onOutside = outside; SB.setup.home();
    SB.store.onTrouble = (t, ask) => toast(t + ' New notes cannot appear until this is put right.', ask ? async () => { if ((await SB.store.root.requestPermission({ mode: 'readwrite' })) === 'granted') { toast('Thank you. The folder is followed again.'); SB.live.kick(); } } : SB.setup.guide, ask ? 'Allow it' : 'What to do'); SB.windows.onHear = heard; SB.live.start(); aiButton(); SB.update.start();
    SB.history.onChange = () => { if (SB.store.ready) chrome(); };
    $('#z-in').onclick = () => map.zoomAt(map.w / 2, map.h / 2, 1.35); $('#z-out').onclick = () => map.zoomAt(map.w / 2, map.h / 2, 1 / 1.35); $('#z-fit').onclick = () => map.fit(true);
    $('#l-ai').onclick = () => { S.showAI = !S.showAI; refresh(); noteView(); };
    $('#file').onchange = (ev) => { const f = [...ev.target.files]; ev.target.value = ''; if (f.length) importFiles(f); };
    $('#backupfile').onchange = async (ev) => {
      const f = ev.target.files[0]; ev.target.value = '';
      if (!f) return;
      try {
        const b = JSON.parse(await f.text());
        if (SB.store.foreign(b) || !b || !Array.isArray(b.entities)) throw new Error(SB.store.foreign(b) || 'not a Second Brain backup');
        const took = SB.store.restore(b), n = took.ents.length + took.bib.length;
        SB.bib.load(); SB.ensurePlaced(); SB.commit('restore ' + f.name); refresh(); renderPanel();
        toast(n ? 'Restored ' + n + ' item' + (n === 1 ? '' : 's') + ' from ' + f.name + '.' : 'Nothing to restore: this brain already has everything in ' + f.name + '.', n > 0);
      } catch (err) { toast('Could not read ' + f.name + ': ' + (err.message || err)); }
    };
    document.addEventListener('dragover', (e) => e.preventDefault());
    document.addEventListener('drop', (e) => { e.preventDefault(); if (SB.store.root && e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]); });
    document.addEventListener('click', () => { const m = $('#addmenu'); if (m) m.hidden = true; });
    $('#e-note').onclick = () => addNote(); $('#e-question').onclick = () => addQuestion(); $('#e-source').onclick = () => addSource();
    $('#e-example').onclick = () => { SB.loadExample(); S.routed = false; route(); };
    $('#e-bring').onclick = () => bringMany(); $('#w-primer').onclick = SB.setup.primer;
    $('#w-folder').onclick = openFolder; $('#w-browser').onclick = openBrowser;
    document.addEventListener('keydown', (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || $('#dlg').open;
      if (e.key === 'Escape' && !$('#dlg').open) { if (S.connect || S.pick) cancelModes(); else if (!typing) select(null); else document.activeElement.blur(); }
      if (typing) return;
      if (e.ctrlKey || e.metaKey) { const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); step(k === 'y' || e.shiftKey ? 1 : -1); } return; }
      if (e.key === 'Enter' && S.connect && S.connect.ids.length > 1) finishConnect();
      if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
      const add = SB.store.root && ADD.find((a) => a[2] && a[2].toLowerCase() === e.key.toLowerCase());
      if (add) { e.preventDefault(); add[3](); }
      if (e.key === '+' || e.key === '=') $('#z-in').click();
      if (e.key === '-') $('#z-out').click();
      if (e.key === '0') $('#z-fit').click();
    });

    if (!SB.store.canPickFolder()) { $('#w-folder').disabled = true; $('#w-note').textContent = 'This browser cannot open folders. Use Chrome or Edge on a computer to keep your brain as Markdown files.'; }
    if (new URLSearchParams(location.search).get('storage') === 'browser') return openBrowser();
    const last = await SB.store.recall();
    if (last && last.kind === 'browser') return openBrowser();
    if (last && last.kind === 'folder' && last.handle) {
      try { if ((await last.handle.queryPermission({ mode: 'readwrite' })) === 'granted') return await start(last.handle, 'folder'); } catch (e) { console.warn(e); /* offer the buttons below */ }
      const b = $('#w-reopen');
      b.hidden = false; b.textContent = 'Reopen “' + last.handle.name + '”';
      b.onclick = async () => { try { if ((await last.handle.requestPermission({ mode: 'readwrite' })) === 'granted') await start(last.handle, 'folder'); } catch (e) { toast('That folder could not be opened (moved or renamed?). Choose it again below.'); } };
    }
  }
  SB.app = { toast, refresh, renderPanel, goTo, focusOn, openFolder, aiOn: () => { SB.live.set(true); aiButton(); noteView(); } };
  window.addEventListener('DOMContentLoaded', boot);
})(window.SB);
