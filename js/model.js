/* Second Brain — the graph in memory. Everything is an entity; entities are linked by
   connections, list membership (list.items), research attachment (research.questions)
   and note provenance (note.research, note.source). */
(function (SB) {
  const db = (SB.db = { ents: new Map(), sources: new Map() });
  SB.get = (id) => db.ents.get(id);
  SB.all = (type) => [...db.ents.values()].filter((e) => e.type === type);
  SB.isNode = (e) => e && (e.type === 'question' || e.type === 'idea');
  SB.isAI = (e) => !!e && typeof e.author === 'string' && e.author.toLowerCase().startsWith('ai');

  SB.create = (type, props) => {
    const ent = { id: SB.uid(type), type, author: 'human', created: new Date().toISOString(), ...props };
    db.ents.set(ent.id, ent);
    SB.store.queueSave(ent);
    return ent;
  };
  SB.touch = (ent) => { ent.modified = new Date().toISOString(); SB.store.queueSave(ent); };

  SB.connsOf = (id) => SB.all('connection').filter((c) => c.from === id || c.to === id);
  SB.other = (c, id) => SB.get(c.from === id ? c.to : c.from);
  SB.connect = (a, b, body) => SB.create('connection', { from: a, to: b, body: body || '' });

  SB.title = (e) => {
    if (!e) return '(missing)';
    if (e.type === 'note') return SB.clip(e.body, 60) || '(empty note)';
    if (e.type === 'research') return SB.bib.short(db.sources.get(e.source)) + (db.sources.has(e.source) ? '' : ' [' + e.source + ']');
    if (e.type === 'connection') return e.body || '(connection)';
    return e.title || '(untitled)';
  };

  const locNum = (n) => { const m = /\d+/.exec(n.locator || ''); return m ? Number(m[0]) : Infinity; };
  SB.notesOf = (research) => SB.all('note').filter((n) => n.research === research.id)
    .sort((a, b) => locNum(a) - locNum(b) || String(a.created).localeCompare(String(b.created)));
  SB.listColor = (l) => SB.PALETTE[(l.hue != null ? l.hue : SB.hash(l.id)) % SB.PALETTE.length];
  SB.cityColor = (c) => (c ? SB.PALETTE[(c.hue || 0) % SB.PALETTE.length] : SB.SILVER);

  /* What you see when you open a Question or Idea. */
  SB.membersOf = (q) => {
    const m = { research: [], lists: [], notes: [], exits: [], direct: new Set(), via: new Map(), ids: new Set([q.id]) };
    const add = (arr, e) => { if (e && !m.ids.has(e.id)) { m.ids.add(e.id); arr.push(e); } };
    for (const r of SB.all('research')) if ((r.questions || []).includes(q.id)) { add(m.research, r); SB.notesOf(r).forEach((n) => add(m.notes, n)); }
    const addList = (l) => {
      if (!l || m.ids.has(l.id)) return;
      add(m.lists, l);
      for (const id of l.items || []) { const it = SB.get(id); if (!it) continue; it.type === 'list' ? addList(it) : it.type === 'note' && add(m.notes, it); }
    };
    for (const c of SB.connsOf(q.id)) {
      const o = SB.other(c, q.id);
      if (!o) continue;
      m.direct.add(o.id);
      if (o.type === 'list') addList(o);
      else if (o.type === 'note') add(m.notes, o);
      else if (SB.isNode(o)) add(m.exits, o);
      else if (o.type === 'research') { add(m.research, o); SB.notesOf(o).forEach((n) => add(m.notes, n)); }
    }
    // Questions and Ideas that spring from something here (a note, a list, a source) are ways out too.
    for (const e of [...m.notes, ...m.lists, ...m.research]) for (const c of SB.connsOf(e.id)) {
      const o = SB.other(c, e.id);
      if (!o || m.ids.has(o.id)) continue;
      if (SB.isNode(o)) { m.via.set(o.id, e.id); add(m.exits, o); }
      else if (e.type !== 'research' && o.type === 'research') { add(m.research, o); SB.notesOf(o).forEach((n) => add(m.notes, n)); }
    }
    return m;
  };
  /* Questions and Ideas in which an entity appears. */
  SB.homesOf = (id) => [...SB.all('question'), ...SB.all('idea')].filter((q) => q.id !== id && SB.membersOf(q).ids.has(id) && !SB.membersOf(q).exits.some((x) => x.id === id));
  SB.listsWith = (id) => SB.all('list').filter((l) => (l.items || []).includes(id));

  /* Delete with clean-up of everything that pointed at the entity. */
  SB.destroy = (ent) => {
    for (const c of SB.connsOf(ent.id)) { db.ents.delete(c.id); SB.store.remove(c); }
    for (const l of SB.listsWith(ent.id)) { l.items = l.items.filter((i) => i !== ent.id); SB.touch(l); }
    if (ent.type === 'research') for (const n of SB.notesOf(ent)) { delete n.research; SB.touch(n); }
    if (SB.isNode(ent)) for (const r of SB.all('research')) if ((r.questions || []).includes(ent.id)) { r.questions = r.questions.filter((i) => i !== ent.id); SB.touch(r); }
    db.ents.delete(ent.id);
    SB.store.remove(ent);
  };
})(window.SB);
