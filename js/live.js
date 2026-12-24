/* Second Brain — live editing. While a folder is open, the page follows its files and takes in whatever another program,
   such as an AI, wrote there (see AI-GUIDE.md). Each batch is one step that can be undone.
   If you and it change the same thing at once, both changes are kept; only where both changed the same field does yours win. */
(function (SB) {
  const live = (SB.live = {}), db = SB.db, NAME = /^[^\\/:*?"<>|[\],;()@]+$/;
  live.EVERY = 1500;
  const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x), group = (t) => t === 'connection' || t === 'hub' || t === 'project';

  /* File text -> entity, as written. Throws, in words that help to correct it, when it cannot be used. */
  live.read = (text, name, type) => {
    text = text.replace(/^\uFEFF/, '');
    const head = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(text);
    if (!head) throw new Error('it must begin with a block of “key: value” lines between two lines of ---');
    for (const line of head[1].split(/\r?\n/)) if (line.trim() && !/^[\w-]+\s*:|^#/.test(line)) throw new Error('every value must be on one line, lists as JSON; this line is not: ' + SB.clip(line, 50));
    const e = SB.deserialize(text, name);
    if (e.id !== name || !NAME.test(name)) throw new Error('the id and the file name must be the same, made of letters, digits, - and _');
    if (e.type != null && e.type !== type) throw new Error('type must be ' + type + ' in this folder');
    e.type = type;
    if (e.scrap === true && SB.isAI(e)) e.deleted = true;   // the word earlier versions taught the AI, for its own things only
    delete e.scrap;
    if (e.deleted === true) return e;
    if (e.members != null && !(Array.isArray(e.members) && e.members.every((m) => typeof m === 'string'))) throw new Error('members must be a JSON list of ids such as ["n-one", "n-two"]');
    for (const k of ['x', 'y', 'hue']) if (e[k] != null && !Number.isFinite(e[k])) throw new Error(k + ' must be a number, or left out');
    if (type === 'project' && e.places != null && !(plain(e.places) && Object.values(e.places).every((a) => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite)))) throw new Error('places must be left out, or be like {"n-one": [120, -40]}');
    if (type === 'source' && !e.key) throw new Error('a source needs key: the citation key of a work in bibliography/');
    return e;
  };
  live.filled = (e) => e.deleted === true || !!(e.body || e.title || e.key || (e.members || []).length);
  /* The same entity with everything in the shape the rest of the app relies on. */
  live.clean = (e) => {
    for (const k of ['title', 'body', 'key', 'kind', 'author', 'created', 'modified']) if (e[k] == null || e[k] === '') delete e[k]; else e[k] = String(e[k]);
    e.body = e.body || ''; delete e.deleted;
    if (group(e.type)) e.members = [...new Set(e.members || [])]; else delete e.members;
    if (e.type === 'note' && typeof e.source === 'string') {     // the cited work as a field: it belongs in the text
      if (!SB.cites(e.body).some((c) => c.key === e.source)) e.body = (e.body + ' ' + SB.citeMark(e.source, e.locator)).trim();
      delete e.source; delete e.locator;
    }
    return e;
  };
  /* Three-way merge, field by field: what only they changed is theirs, everything else is mine. */
  live.merge = (base, mine, theirs) => {
    const out = {}, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const b = (base || {})[k], m = mine[k], t = theirs[k];
      const v = same(t, b) ? m : same(m, b) ? t : plain(m) && plain(t) ? live.merge(plain(b) ? b : {}, m, t) : m;
      if (v !== undefined) out[k] = v;
    }
    return out;
  };

  /* Repair what files may say but the map cannot hold: a thing that joins itself, a Hub inside something. Returns what was wrong. */
  live.tidy = (fresh) => {
    const errors = [];
    for (const id of fresh) {
      const g = db.ents.get(id); if (!g || !g.members) continue;
      g.members = g.members.filter((m) => {
        const why = m === id ? 'it cannot contain itself' : g.type !== 'project' && (SB.get(m) || {}).type === 'hub' ? 'a Hub cannot be inside something else; add this thing to the Hub’s members instead' : null;
        if (why) errors.push('One member of “' + SB.clip(SB.title(g), 40) + '” was left out: ' + why + '.');
        return !why;
      });
    }
    return errors;
  };
  /* A place for a new thing: beside the one thing it is tied to, between several, or else where you are looking. */
  const place = (e, spot) => {
    const near = [...SB.neighbours(e.id)].map(SB.get).filter((n) => n && n !== e && n.x != null), c = SB.centre(near);
    if (!c && spot == null) return false;
    [e.x, e.y] = !c ? SB.freeSpot(...spot) : near.length === 1 ? SB.freeSpot(c[0] + 140, c[1] + 100) : SB.freeSpot(c[0], c[1] + (e.type === 'connection' ? 0 : 80), e.type === 'connection' ? 140 : 300);
    e.created = e.created || new Date().toISOString();
    return true;
  };
  live.placeAll = (ids, spot) => {
    let todo = ids.map(SB.get).filter((e) => e && e.x == null && e.type !== 'project'); const all = todo;
    for (let n = -1; n !== todo.length;) { n = todo.length; todo = todo.filter((e) => !place(e)); }
    while (todo.length) { place(todo.shift(), spot); for (let n = -1; n !== todo.length;) { n = todo.length; todo = todo.filter((e) => !place(e)); } }
    return all;
  };
  /* A source that is cited and in the bibliography gets its point on the map. */
  live.placeCited = (ents) => {
    const made = [];
    for (const e of ents) for (const c of SB.citesOf(e)) if (db.sources.has(c.key) && !SB.sourceEnt(c.key)) made.push(SB.create('source', { key: c.key, author: e.author }));
    return made;
  };

  /* Take in what SB.store.pull() found. Everything here happens at once, so nothing you do can fall in between.
     A new thing is given a place only when the folder has been looked at once more: what it is tied to may be a moment behind. */
  const waiting = new Map(), missing = new Map(), LATE = 5000; let batch = 0;
  live.reset = () => { waiting.clear(); missing.clear(); };
  live.take = (r, spot) => {
    const added = [], edited = [], gone = [], errors = [...r.errors], fresh = new Set();
    for (const f of r.files) {
      const cur = db.ents.get(f.id), raw = f.raw;
      if (cur && cur.type !== raw.type) { errors.push(f.id + ' is used twice, for a ' + cur.type + ' and a ' + raw.type + '.'); continue; }
      if (raw.deleted === true) { if (cur) { gone.push(SB.title(cur)); SB.destroy(cur); } else SB.store.remove(raw); continue; }
      if (!cur && !raw.author) { errors.push('“' + f.id + '” was not used: it does not say who wrote it. An AI adds the line author: "ai:claude", with its own name; a person author: human.'); continue; }
      if (!cur && raw.type === 'source' && SB.sourceEnt(raw.key)) { if (raw.body) errors.push('The source ' + raw.key + ' is already on the map as ' + SB.sourceEnt(raw.key).id + ': write the remarks there.'); else SB.store.remove(raw); continue; }
      const theirs = JSON.parse(SB.canon(raw)), base = f.base ? JSON.parse(f.base) : {}, mine = cur && SB.canon(cur);
      if (cur) { for (const k of ['created', 'x', 'y', 'hue', 'key']) if (theirs[k] == null && base[k] != null) theirs[k] = base[k]; theirs.author = base.author || cur.author; }   // who made it, and where it is, are not lost by leaving them out
      const whole = !cur || mine === f.base;
      const val = live.clean({ id: f.id, type: raw.type, ...(whole ? theirs : live.merge(base, JSON.parse(mine), theirs)) });
      if (cur && SB.canon(val) === mine) { if (SB.canon(val) !== SB.store.disk.get(f.id)) SB.store.queueSave(cur); continue; }
      if (whole && raw.modified) val.modified = String(raw.modified);
      if (cur) { for (const k in cur) if (k[0] !== '_') delete cur[k]; Object.assign(cur, val); edited.push(cur); } else { db.ents.set(f.id, val); added.push(val); }   // the same object: the side panel is bound to it
      if (raw.type !== 'project' && (val.x == null || val.y == null)) { delete val.x; waiting.set(f.id, 0); }
      for (const m of val.members || []) if (!SB.get(m)) missing.set(f.id + '\n' + m, Date.now());
      fresh.add(f.id);
    }
    for (const b of r.bib) SB.zotero.arrived(b.name, b.text);
    const linked = SB.bib.linked, was = SB.zotero.state(), bibs = r.bib.filter((b) => linked.has(b.name) || !SB.bib.texts.has(b.name) || SB.bib.texts.get(b.name) === b.base), books = bibs.filter((b) => !linked.has(b.name));
    for (const b of bibs) SB.bib.texts.set(b.name, b.text);
    if (bibs.length) SB.bib.load();
    const zotero = bibs.length > books.length ? SB.zotero.after(was) : '';
    if (bibs.length > books.length) { SB.store.backupSoon(); SB.zotero.tell(); }
    if (fresh.size) errors.push(...live.tidy(fresh));
    for (const s of live.placeCited(bibs.length ? [...db.ents.values()] : [...fresh].map(SB.get))) { fresh.add(s.id); waiting.set(s.id, 0); }
    const one = (what, xs) => xs.length && what + ' ' + (xs.length === 1 ? '“' + SB.clip(typeof xs[0] === 'string' ? xs[0] : SB.title(xs[0]), 40) + '”' : xs.length + ' things');
    const label = [one('new:', added), one('changed:', edited), one('deleted:', gone), books.length && 'bibliography'].filter(Boolean).join(', ');
    let placed = false;
    if (label || zotero) { SB.separate(); SB.commit((label || 'keep up with Zotero') + ' (from the folder)', 'folder' + ++batch, true); }
    if (!r.partial) {
      const now = [];
      for (const e of db.ents.values()) if (e.x == null && e.type !== 'project' && !waiting.has(e.id)) waiting.set(e.id, 0);   // taken in by another window
      for (const [id, n] of [...waiting]) { const e = db.ents.get(id); if (!e || e.x != null) waiting.delete(id); else if (!n) waiting.set(id, 1); else { now.push(id); waiting.delete(id); } }
      if (now.length) { for (const e of live.placeAll(now, spot())) fresh.add(e.id); SB.separate(); placed = true; SB.commit('place new things (from the folder)', 'folder' + batch, true); }
      for (const [key, t] of [...missing]) {
        const [id, m] = key.split('\n'), g = SB.get(id);
        if (!g || !(g.members || []).includes(m) || SB.get(m)) missing.delete(key);
        else if (Date.now() - t > LATE) { missing.delete(key); errors.push('“' + SB.clip(SB.title(g), 40) + '” joins something that is not there: ' + m + '.'); }
      }
    }
    for (const p of SB.all('project')) SB.projects.tidy(p);                 // what was put in a project without a place there
    SB.commit('place new things (from the folder)', 'folder' + batch, true);
    return { label, zotero, key: 'folder' + batch, placed, errors, added, edited, gone, bib: bibs.length, ids: [...fresh].filter((id) => (SB.get(id) || {}).x != null), any: !!label || bibs.length > 0 || placed || errors.length > 0 };
  };

  /* On or off, as the AI button says; off to begin with, and remembered in this browser. While it is off nobody else's work is
     taken in, except into a thing you change yourself, so that saving yours never destroys theirs. */
  const KEY = 'second-brain-ai';
  live.follows = () => (live.on || SB.zotero.waiting || SB.bib.linked.size > 0) && SB.store.ready && SB.store.kind === 'folder' && SB.windows.lead;   // while it is off, only Zotero's files are
  live.on = false; try { live.on = localStorage.getItem(KEY) === 'on'; } catch (e) { /* no storage: off */ }
  live.set = (on) => { live.on = on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* only for now, then */ } SB.windows.send('ai', { on }); live.kick(); };

  /* The browser says when a file changes, where it can (Chrome and Edge 133 or later), and the page looks at once. It also looks
     every second or two in any case; less often when the folder is large. */
  let observer = null, watched = null, timer = null, soon = false;
  const SOON = 50, AGAIN = 300, ours = (p) => !p || p.length < 2 || (/^(sources|notes|questions|connections|hubs|projects|bibliography)$/.test(p[0]) && /\.(md|json|bib|bibtex)$/i.test(p[p.length - 1]));
  async function watch() {
    const root = live.follows() ? SB.store.root : null;
    if (root === watched) return;
    if (observer) observer.disconnect();
    observer = null; watched = root;
    if (!root || !window.FileSystemObserver) return;
    try { const o = new FileSystemObserver((rs) => { if (rs.some((r) => ours(r.relativePathComponents))) live.kick(); }); await o.observe(root, { recursive: true }); if (watched === root) observer = o; else o.disconnect(); } catch (e) { /* looking regularly will do */ }
  }
  const due = (ms) => { clearTimeout(timer); timer = setTimeout(look, ms); };
  live.kick = () => { if (!soon) { soon = true; due(SOON); } };
  async function look() {
    const t0 = performance.now(); soon = false;
    await watch();
    const can = live.follows() && !document.hidden;
    if (can) await SB.store.look();
    if (soon) return due(SOON);                                       // something changed while looking
    due(can && (waiting.size || SB.store.unsure.size) ? AGAIN : Math.max(live.EVERY, (performance.now() - t0) * 5));
  }
  live.start = () => { document.addEventListener('visibilitychange', () => { if (!document.hidden) live.kick(); }); due(live.EVERY); };
})(window.SB);
