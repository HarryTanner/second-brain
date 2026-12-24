/* Second Brain — the graph in memory. It is flat:
     ITEMS        source · note · question
     CONNECTIONS  join two or more things (items or other connections) and may carry an idea
     HUBS         label a group of items and connections; membership is never exclusive
   Citations are written inline in any text as [@key, p. 42]. */
(function (SB) {
  const db = (SB.db = { ents: new Map(), sources: new Map() });
  SB.get = (id) => db.ents.get(id);
  SB.all = (type) => [...db.ents.values()].filter((e) => e.type === type);
  SB.isAI = (e) => !!e && typeof e.author === 'string' && e.author.toLowerCase().startsWith('ai');
  SB.isGroup = (e) => !!e && (e.type === 'connection' || e.type === 'hub');

  SB.create = (type, props) => {
    const ent = { id: SB.uid(type), type, author: 'human', created: new Date().toISOString(), ...props };
    db.ents.set(ent.id, ent);
    const p = SB.space && type !== 'project' && ent.x != null && SB.get(SB.space);
    if (p) {   // made in a project: that is its place there; on the whole map it stands near what it belongs to
      const { x, y } = ent; delete ent.x; delete ent.y;
      p.members = [...(p.members || []), ent.id]; SB.move(ent, x, y);
      SB.inSpace(null, () => { const c = SB.centre([...SB.neighbours(ent.id)].map(SB.get)) || SB.centre(SB.members(p)) || [0, 0]; [ent.x, ent.y] = SB.freeSpot(c[0], c[1] + 80); SB.separate(); });
    }
    SB.commitSoon();
    return ent;
  };
  SB.touch = () => SB.commitSoon();                       // history.js stamps, saves and remembers whatever changed

  SB.sourceEnt = (key) => SB.all('source').find((s) => s.key === key);
  SB.connsOf = (id) => SB.all('connection').filter((c) => (c.members || []).includes(id));
  SB.hubsOf = (id) => SB.all('hub').filter((c) => (c.members || []).includes(id));
  SB.citesOf = (e) => (e && e.type !== 'source' && e.type !== 'project' ? SB.cites((e.title || '') + ' ' + (e.body || '')) : []);
  SB.citing = (key) => [...db.ents.values()].filter((e) => SB.citesOf(e).some((c) => c.key === key));
  SB.members = (g) => (g.members || []).map(SB.get).filter(Boolean);

  SB.title = (e, depth = 0) => {
    if (!e) return '(missing)';
    if (e.type === 'note') return SB.clip(SB.plain(e.body), 60) || '(empty note)';
    if (e.type === 'source') return SB.bib.short(db.sources.get(e.key)) + (db.sources.has(e.key) ? '' : ' [' + e.key + ']');
    if (e.type === 'connection' && !e.title) return depth ? 'a connection' : SB.members(e).slice(0, 3).map((m) => SB.clip(SB.title(m, 1), 22)).join(' ↔ ') || '(empty connection)';
    return e.title || '(untitled)';
  };
  SB.color = (e) => {
    if (e.type === 'hub') return SB.PALETTE[(e.hue || 0) % SB.PALETTE.length];
    if (e.type === 'connection') return e.title ? SB.PALETTE[(e.hue != null ? e.hue : SB.hash(e.id)) % SB.PALETTE.length] : SB.SILVER;
    const hub = SB.hubsOf(e.id)[0];
    return hub ? SB.color(hub) : SB.SILVER;
  };

  /* Everything one step away: fellow members, the connections it is in, the sources it cites, what cites it. */
  SB.neighbours = (id) => {
    const out = new Set([id]), e = SB.get(id);
    if (!e) return out;
    const add = (g) => SB.members(g).forEach((m) => out.add(m.id));
    if (SB.isGroup(e)) { add(e); if (e.type === 'hub') SB.members(e).filter((m) => m.type === 'connection').forEach(add); }
    for (const c of SB.connsOf(id)) { out.add(c.id); add(c); }
    if (e.type === 'source') SB.citing(e.key).forEach((c) => out.add(c.id));
    for (const m of [...out]) for (const c of SB.citesOf(SB.get(m))) { const s = SB.sourceEnt(c.key); if (s) out.add(s.id); }
    return out;
  };

  /* ---- places on the map ----
     SB.space is the project being shown, or null for the whole map. Each has places of its own. */
  SB.space = null;
  SB.inSpace = (id, fn) => { const was = SB.space; SB.space = id; try { return fn(); } finally { SB.space = was; } };
  SB.at = (e) => { if (!SB.space) return e.x != null && e.type !== 'project' ? e : null; const a = ((SB.get(SB.space) || {}).places || {})[e.id]; return a ? { x: a[0], y: a[1] } : null; };
  SB.move = (e, x, y) => { x = Math.round(x); y = Math.round(y); if (!SB.space) { e.x = x; e.y = y; return; } const p = SB.get(SB.space); p.places = { ...p.places, [e.id]: [x, y] }; };
  const snap = (v) => Math.round(v / 20) * 20;
  SB.freeSpot = (x, y, wide = 300) => {
    const taken = (px, py) => [...db.ents.values()].some((o) => { const e = SB.at(o); return e && Math.abs(e.y - py) < (o.type === 'hub' ? 110 : 60) && Math.abs(e.x - px) < (o.type === 'connection' && !o.title ? 60 : wide); });
    for (let i = 0; i < 400; i++) {
      const a = i * 2.4, r = 55 * Math.sqrt(i), px = snap(x + Math.cos(a) * r * 1.5), py = snap(y + Math.sin(a) * r);
      if (!taken(px, py)) return [px, py];
    }
    return [snap(x), snap(y)];
  };
  SB.centre = (ents) => { const p = ents.map((e) => e && SB.at(e)).filter(Boolean); return p.length ? [p.reduce((a, e) => a + e.x, 0) / p.length, p.reduce((a, e) => a + e.y, 0) / p.length] : null; };
  /* Give a place to anything that has none (converted or hand-written files). */
  SB.ensurePlaced = (ox = 0, oy = 0) => {
    for (let pass = 0; pass < 4; pass++) for (const e of db.ents.values()) {
      if (e.x != null || e.type === 'project') continue;
      const c = SB.centre([...SB.neighbours(e.id)].map(SB.get).filter((n) => n !== e));
      if (!c && pass < 3) continue;
      [e.x, e.y] = SB.freeSpot(c ? c[0] : ox, c ? c[1] + (e.type === 'connection' ? 0 : 80) : oy, e.type === 'connection' ? 140 : 300);
      SB.touch(e);
    }
  };

  /* Delete with clean-up of everything that pointed at the entity. */
  SB.destroy = (ent) => {
    for (const p of SB.all('project')) if ((p.members || []).includes(ent.id)) SB.inSpace(p.id, () => SB.projects.leave(ent.id));
    for (const g of [...SB.connsOf(ent.id), ...SB.hubsOf(ent.id)]) { g.members = g.members.filter((i) => i !== ent.id); SB.touch(g); }
    db.ents.delete(ent.id);
    SB.commitSoon();
  };

  /* ---- conversion of brains written by the first version (cities, ideas, research, lists) ---- */
  SB.isLegacy = (e) => ['city', 'idea', 'research', 'list'].includes(e.type) || (e.type === 'connection' && e.from) || (e.type === 'note' && e.source) || (e.type === 'question' && e._dir === 'nodes');
  SB.migrate = (old) => {
    const out = new Map(), hubs = new Map(), ideas = new Set(old.filter((e) => e.type === 'idea').map((e) => e.id));
    const base = (e) => { const o = {}; for (const k of ['id', 'title', 'author', 'agent', 'created', 'modified', 'x', 'y', 'hue', 'body']) if (e[k] != null) o[k] = e[k]; return o; };
    const put = (e) => (out.set(e.id, e), e);
    const join = (e) => { const hub = hubs.get(e.city); if (hub) hub.members.push(e.id); };
    for (const e of old) if (e.type === 'city') hubs.set(e.id, put({ ...base(e), type: 'hub', members: [] }));
    for (const e of old) {
      if (e.type === 'hub' || (e.type === 'connection' && !e.from) || e.type === 'source') put(e);
      else if (e.type === 'question') { join(e); put({ ...base(e), type: 'question' }); }
      else if (e.type === 'idea') { join(e); put({ ...base(e), type: 'connection', members: [] }); }
      else if (e.type === 'list') { join(e); put({ ...base(e), type: 'connection', members: [...(e.items || [])] }); }
      else if (e.type === 'research') put({ ...base(e), type: 'source', key: e.source });
      else if (e.type === 'note') {
        const n = { ...base(e), type: 'note', kind: e.kind };
        if (e.source && !SB.cites(n.body).some((c) => c.key === e.source)) n.body = (n.body || '') + ' ' + SB.citeMark(e.source, e.locator);
        put(n);
      }
    }
    const link = (a, b, title, src) => put({ id: src ? src.id : SB.uid('connection'), type: 'connection', author: (src && src.author) || 'human', created: (src && src.created) || new Date().toISOString(), title: title || undefined, members: [a, b] });
    for (const e of old) {
      if (e.type === 'research') for (const q of e.questions || []) { if (ideas.has(q)) out.get(q).members.push(e.id); else if (out.has(q)) link(q, e.id); }
      if (e.type === 'connection' && e.from) {
        const idea = ideas.has(e.from) ? e.from : ideas.has(e.to) ? e.to : null, other = idea === e.from ? e.to : e.from;
        if (idea && !ideas.has(other)) { const c = out.get(idea); if (!c.members.includes(other)) c.members.push(other); out.delete(e.id); }
        else link(e.from, e.to, e.body, e);
      }
    }
    for (const e of out.values()) if (e.members) e.members = [...new Set(e.members)].filter((id) => out.has(id) && id !== e.id);
    return [...out.values()];
  };
})(window.SB);
