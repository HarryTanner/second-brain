/* Second Brain — projects. A project is a page of its own on the same brain: it has a name, shows only what is in it, and keeps
   its own arrangement. Nothing is copied, so a note is the same note in every project and on the whole map.
   In the file: `members` says what is in it, `places` where each thing stands there, { id: [x, y] }. */
(function (SB) {
  const P = (SB.projects = {}), db = SB.db;
  P.now = () => (SB.space && SB.get(SB.space)) || null;
  P.of = (id) => SB.all('project').filter((p) => (p.members || []).includes(id));
  P.has = (id) => { const p = P.now(); return !p || (p.members || []).includes(id); };

  /* Bring things in. They keep their places relative to `anchor`, or to one another, as on the whole map, but closer together. */
  P.join = (ids, spot, anchor) => {
    const p = P.now(); if (!p) return [];
    const fresh = [...new Set(ids)].map(SB.get).filter((e) => e && e.type !== 'project' && !P.has(e.id)); if (!fresh.length) return [];
    p.members = [...(p.members || []), ...fresh.map((e) => e.id)];
    const known = anchor && SB.at(anchor), from = (anchor && anchor.x != null && anchor) || fresh.find((e) => e.x != null) || { x: 0, y: 0 };
    const [ox, oy] = known ? [known.x, known.y] : spot || [0, 0], near = (d) => Math.sign(d) * Math.min(Math.abs(d), 520);
    for (const e of fresh) SB.move(e, ox + (e.x == null ? 60 : near(e.x - from.x)), oy + (e.x == null ? 60 : near(e.y - from.y)));
    SB.separate(anchor && anchor.id); SB.touch(p);
    return fresh.map((e) => e.id);
  };
  /* What a thing is connected to: its connections, what they join, and the sources it cites. */
  P.around = (id) => [...SB.neighbours(id)].filter((i) => { const e = SB.get(i); return e && i !== id && e.type !== 'project' && !P.has(i); });
  P.pull = (id, spot, anchor) => { const e = SB.get(id), got = P.join([id], spot, anchor); return [...got, ...P.join(P.around(id), spot, e)]; };
  P.leave = (id) => { const p = P.now(); p.members = p.members.filter((m) => m !== id); const places = { ...p.places }; delete places[id]; p.places = places; SB.touch(p); };
  /* Everything in it has a place; what is gone has none. */
  P.tidy = (p) => {
    const ids = (p.members || []).filter((id) => SB.get(id) && SB.get(id).type !== 'project'), places = p.places || {}, lost = ids.filter((id) => !places[id]);
    if (!lost.length) return;
    p.members = p.members.filter((id) => !lost.includes(id)); SB.inSpace(p.id, () => P.join(lost, SB.centre(ids.map(SB.get)) || [0, 0]));
  };

  P.url = (id) => location.href.split('#')[0] + '#/p/' + encodeURIComponent(id);
  P.open = async (p) => {
    const go = () => window.open(P.url(p.id), 'second-brain-' + p.id, 'popup,width=' + Math.min(1280, screen.availWidth - 80) + ',height=' + Math.min(860, screen.availHeight - 80));
    SB.commit(); await SB.store.flush();                                   // the new window reads the files
    if (!go()) SB.app.toast('The browser did not open the window for “' + SB.clip(p.title, 40) + '”.', go, 'Open it');
  };
  P.create = async (from) => {
    const v = await SB.ui.form('New Project', [{ name: 'title', label: 'What is it called?', required: true, placeholder: 'An essay, a chapter, a talk' }, { name: 'body', label: 'What is it about? (optional)', type: 'textarea', rows: 2 }], 'Create and open',
      'It opens in a window of its own, empty' + (from ? ' but for “' + SB.clip(SB.title(from), 50) + '” and what that is connected to' : '') + '. All your quotes, facts, observations, questions and sources can be used in it.');
    if (!v) return;
    const p = SB.create('project', { title: v.title, body: v.body, members: [], places: {} });
    if (from) SB.inSpace(p.id, () => P.pull(from.id, [0, 0]));
    await P.open(p);
  };
  P.list = async () => {
    const all = SB.all('project').sort((a, b) => SB.title(a).localeCompare(SB.title(b)));
    const r = await SB.ui.pick('Projects', all.map((p) => ({ id: p.id, label: SB.title(p), badge: (p.members || []).length + ' things', sub: SB.clip(p.body, 90) })),
      { message: 'Each project opens in its own window and shows only what you put in it. Your notes and sources are shared by all of them.', empty: 'No projects yet.', actions: [['New Project…', 'new']] });
    if (r && r.action) return P.create();
    if (typeof r === 'string') return P.open(SB.get(r));
  };
  P.edit = async (p) => {
    const r = await SB.ui.pick(SB.title(p), [], { message: p.body || '', empty: (p.members || []).length + ' things are in this project.', actions: [['Rename…', 'name'], ['Delete this project…', 'delete']] });
    if (r && r.action === 'name') { const v = await SB.ui.form('Rename', [{ name: 'title', label: 'Name', required: true, value: p.title }, { name: 'body', label: 'What is it about? (optional)', type: 'textarea', rows: 2, value: p.body }]); if (v) { Object.assign(p, v); SB.touch(p); SB.app.refresh(); } }
    if (r && r.action === 'delete' && (await SB.ui.confirm('Delete this project?', '“' + SB.clip(p.title, 60) + '” and its arrangement go. Everything in it is kept on the whole map and in other projects.'))) { SB.destroy(p); SB.app.refresh(); }
  };

  /* Choose from everything there is, in any project. Stays open, so several can be brought in. */
  const KINDS = [['all', 'All'], ['quote', 'Quotes'], ['fact', 'Facts'], ['observation', 'Observations'], ['question', 'Questions'], ['source', 'Sources'], ['connection', 'Connections']];
  const kindOf = (e) => (e.type === 'note' ? e.kind || 'observation' : e.type);
  P.bring = (spot, label) => SB.ui.custom((finish) => {
    const h = SB.h; let kind = 'all', got = 0;
    const find = h('input', { type: 'search', placeholder: 'Search everything you have…', autocomplete: 'off', oninput: () => draw() }), list = h('div', { class: 'picklist' }), seg = h('div', { class: 'row kinds' });
    const along = h('input', { type: 'checkbox', checked: true });
    const books = () => (kind === 'all' || kind === 'source' ? [...db.sources.values()].filter((s) => !SB.sourceEnt(s._key)) : []);   // in the bibliography, not on any map yet
    const draw = () => {
      seg.replaceChildren(...KINDS.map(([k, t]) => h('button', { type: 'button', class: k === kind ? 'on' : '', onclick: () => { kind = k; draw(); } }, t)));
      const q = find.value.toLowerCase().trim(), fits = (t) => !q || t.toLowerCase().includes(q);
      const ents = [...db.ents.values()].filter((e) => !['project', 'hub'].includes(e.type) && !P.has(e.id) && (kind === 'all' || kindOf(e) === kind) && fits(SB.title(e) + ' ' + (e.body || '') + ' ' + ((db.sources.get(e.key) || {}).title || '')));
      const rows = [...ents.map((e) => ({ badge: label(e), text: e.type === 'note' ? SB.readable(e.body) : SB.title(e), sub: P.of(e.id).map((p) => p.title).join(', '), add: () => (along.checked ? P.pull(e.id, spot()) : P.join([e.id], spot())) })),
        ...books().filter((s) => fits(SB.bib.short(s) + ' ' + (s.title || ''))).map((s) => ({ badge: 'Bibliography', text: SB.bib.short(s), sub: s.title, add: () => { const [x, y] = SB.freeSpot(...spot()); return [SB.create('source', { key: s._key, x, y }).id]; } }))];
      list.replaceChildren(...rows.slice(0, 120).map((r) => h('button', { type: 'button', class: 'item', onclick: () => { const n = r.add().length; got += n; SB.app.refresh(); draw(); said.textContent = n === 1 ? 'Brought in.' : 'Brought in, with ' + (n - 1) + ' connected thing' + (n === 2 ? '' : 's') + '.'; } },
        h('span', { class: 'badge' }, r.badge), h('span', { class: 'grow' }, SB.clip(r.text, 180), r.sub && h('small', {}, r.sub)))));
      if (!rows.length) list.append(h('p', { class: 'muted' }, q ? 'Nothing matches.' : 'Everything of this kind is already here.'));
      if (rows.length > 120) list.append(h('p', { class: 'muted' }, 'Showing 120 of ' + rows.length + '. Search to narrow.'));
    };
    const said = h('span', { class: 'news grow', role: 'status' }); draw(); setTimeout(() => find.focus(), 0);
    return h('div', { 'data-bring': '1' }, h('h2', {}, 'Bring in'), h('p', { class: 'muted' }, 'Anything from the whole map, your other projects or your bibliography. It is not copied: change it here and it changes everywhere.'),
      find, seg, h('label', { class: 'check' }, along, ' Also bring in what it is connected to'), list, h('div', { class: 'row end' }, said, h('button', { type: 'button', class: 'primary', onclick: () => finish(got) }, 'Done')));
  });
})(window.SB);
