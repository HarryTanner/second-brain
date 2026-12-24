/* Second Brain — every change can be undone, also after closing the browser.
   SB.commit(label) compares memory with how it was after the last commit, saves what differs, and records
   the difference as one step. Steps are kept in backup.json (the newest ones, up to a size limit).
   Actions need not call it: SB.create, touch and destroy ask for it, and it runs as soon as the action is over. */
(function (SB) {
  const H = (SB.history = { undo: [], redo: [], onChange: () => {} }), STEPS = 300, BYTES = 10e6;
  let shadow = new Map(), bibShadow = new Map(), lastAt = 0;
  /* What counts as the same thing: key order, empty values and the time stamp do not matter. */
  const canon = (e) => {
    const o = {};
    for (const k of Object.keys(e).sort()) { const v = k === 'body' ? String(e[k] || '').trim() : e[k]; if (k[0] !== '_' && k !== 'modified' && v != null && v !== '' && !(Array.isArray(v) && !v.length)) o[k] = v; }
    return JSON.stringify(o);
  };
  SB.canon = canon;
  const now = (id) => (SB.db.ents.has(id) ? canon(SB.db.ents.get(id)) : null);
  const nowBib = (n) => (SB.bib.texts.has(n) ? SB.bib.texts.get(n) : null);

  H.begin = (saved) => {
    shadow = new Map([...SB.db.ents].map(([id, e]) => [id, canon(e)])); bibShadow = new Map(SB.bib.texts); lastAt = 0;
    H.undo = unpack((saved && saved.undo) || [], 0); H.redo = unpack((saved && saved.redo) || [], 1);
    H.onChange();
  };
  let asked = false;
  SB.commitSoon = () => { if (asked) return; asked = true; queueMicrotask(() => { asked = false; if (SB.store.ready) SB.commit(); }); };
  /* What a step did, in a few words, and its key: typing in one box is one step. */
  const RANK = ['note', 'question', 'hub', 'connection', 'source'];
  function describe(ents, bib) {
    const kinds = { delete: [], add: [], edit: [], move: [] }, name = (e) => '“' + SB.clip(SB.title(e), 40) + '”'; let key = null;
    for (const id in ents) {
      const [a, b] = ents[id].map((t) => t && JSON.parse(t));
      const keys = a && b ? [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])) : [];
      kinds[!a ? 'add' : !b ? 'delete' : keys.every((k) => k === 'x' || k === 'y') ? 'move' : 'edit'].push(b || a);
      if (keys.length === 1 && (keys[0] === 'body' || keys[0] === 'title')) key = 'edit:' + id + ':' + keys[0];
    }
    if (Object.keys(ents).length > 1) key = null;
    for (const k in kinds) if (kinds[k].length) {
      const es = kinds[k].sort((x, y) => RANK.indexOf(x.type) - RANK.indexOf(y.type)), main = es.filter((e) => e.type === es[0].type);
      return [k + ' ' + (main.length === 1 ? name(main[0]) : es.length + ' things'), key];
    }
    return [Object.keys(bib).length ? 'change the bibliography' : 'change', null];
  }
  /* key: repeated changes with the same key (typing in one box) make one step.
     outside: the change came from the files, so what they already say is not written again. */
  SB.commit = (label, key, outside) => {
    const ents = {}, bib = {};
    for (const id of new Set([...shadow.keys(), ...SB.db.ents.keys()])) { const a = shadow.get(id) || null, b = now(id); if (a !== b) ents[id] = [a, b]; }
    for (const n of new Set([...bibShadow.keys(), ...SB.bib.texts.keys()])) { if (SB.bib.linked.has(n)) continue; const a = bibShadow.has(n) ? bibShadow.get(n) : null, b = nowBib(n); if (a !== b) bib[n] = [a, b]; }
    if (!Object.keys(ents).length && !Object.keys(bib).length) return false;
    if (!label) { const d = describe(ents, bib); label = d[0]; key = key || d[1]; }
    const last = H.undo[H.undo.length - 1], t = Date.now();
    if (key && last && last.key === key && t - lastAt < 8000 && !H.redo.length) {
      packed.delete(last);
      for (const id in ents) last.ents[id] = [last.ents[id] ? last.ents[id][0] : ents[id][0], ents[id][1]];
      for (const n in bib) last.bib[n] = [last.bib[n] ? last.bib[n][0] : bib[n][0], bib[n][1]];
    } else { H.undo.push({ label, key, ents, bib }); if (H.undo.length > STEPS) H.undo.shift(); }
    H.redo = []; lastAt = t;
    keep(ents, bib, outside); H.onChange();
    return true;
  };
  /* A file that Zotero keeps up to date is not ours to undo: steps forget it. adopt: it is an ordinary file again. */
  H.release = (name) => { const f = (steps) => steps.filter((s) => { if (name in s.bib) { delete s.bib[name]; packed.delete(s); } return Object.keys(s.ents).length || Object.keys(s.bib).length; }); H.undo = f(H.undo); H.redo = f(H.redo); H.onChange(); };
  H.adopt = (name) => { if (SB.bib.texts.has(name)) bibShadow.set(name, SB.bib.texts.get(name)); else bibShadow.delete(name); };
  function keep(ents, bib, outside) {
    if (outside) SB.store.backupSoon();
    for (const id in ents) {
      const e = SB.db.ents.get(id), old = ents[id][0] && JSON.parse(ents[id][0]);
      if (e) { shadow.set(id, ents[id][1]); if (outside && SB.store.disk.get(id) === ents[id][1]) continue; e.modified = new Date().toISOString(); SB.store.queueSave(e); } else { shadow.delete(id); SB.store.remove(old); }
    }
    for (const n in bib) { if (bib[n][1] == null) bibShadow.delete(n); else bibShadow.set(n, bib[n][1]); if (outside && SB.store.diskBib.get(n) === bib[n][1]) continue; SB.store.queueBib(n, bib[n][1]); }
  }
  /* dir -1 undoes, +1 redoes. Returns the step, or a string saying why not. */
  function go(from, to, dir) {
    const s = from[from.length - 1];
    if (!s) return null;
    const was = dir < 0 ? 1 : 0, will = 1 - was;
    if (Object.keys(s.ents).some((id) => now(id) !== s.ents[id][was]) || Object.keys(s.bib).some((n) => nowBib(n) !== s.bib[n][was])) { H.undo = []; H.redo = []; H.onChange(); return 'The files were changed outside this page since then, so earlier steps can no longer be undone safely.'; }
    from.pop(); to.push(s);
    const ents = {}, bib = {};
    for (const id in s.ents) { ents[id] = [s.ents[id][was], s.ents[id][will]]; if (s.ents[id][will] == null) SB.db.ents.delete(id); else SB.db.ents.set(id, JSON.parse(s.ents[id][will])); }
    for (const n in s.bib) { bib[n] = [s.bib[n][was], s.bib[n][will]]; if (s.bib[n][will] == null) SB.bib.texts.delete(n); else SB.bib.texts.set(n, s.bib[n][will]); }
    if (Object.keys(bib).length) SB.bib.load();
    lastAt = 0; keep(ents, bib); H.onChange();
    return s;
  }
  SB.undo = () => go(H.undo, H.redo, -1);
  SB.redo = () => go(H.redo, H.undo, 1);
  /* In the file, a step does not repeat a whole bibliography: `need` is the side it leads to (0 before, 1 after), kept as
     what differs from the other side, which is known by then. A check on that side guards against files changed elsewhere. */
  const packed = new WeakMap(), sum = (t) => { let x = 7; for (let i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) | 0; return t.length + ':' + x; };
  function pack(s, need) {
    const old = packed.get(s); if (old && old.need === need) return old;
    const bib = {};
    for (const n in s.bib) {
      const from = s.bib[n][1 - need], to = s.bib[n][need];
      if (to == null || from == null) { bib[n] = { from: from == null ? null : sum(from), text: to }; continue; }
      let a = 0, z = 0; const max = Math.min(from.length, to.length);
      while (a < max && from[a] === to[a]) a++;
      while (z < max - a && from[from.length - 1 - z] === to[to.length - 1 - z]) z++;
      bib[n] = { from: sum(from), at: a, cut: from.length - a - z, put: to.slice(a, to.length - z) };
    }
    const step = { ...s, bib }, r = { need, step, size: JSON.stringify(step).length };
    packed.set(s, r); return r;
  }
  function unpack(steps, need) {
    const texts = new Map(SB.bib.texts), out = [];
    if (!Array.isArray(steps)) return out;
    for (let i = steps.length - 1; i >= 0; i--) {
      const bib = {};
      for (const n in steps[i].bib) {
        const p = steps[i].bib[n], from = texts.has(n) ? texts.get(n) : null;
        if (Array.isArray(p)) { bib[n] = p; if (p[need] == null) texts.delete(n); else texts.set(n, p[need]); continue; }   // written before steps were packed
        if ((from == null ? null : sum(from)) !== p.from) return out;                                                  // this step and older ones no longer fit
        const to = 'at' in p ? from.slice(0, p.at) + p.put + from.slice(p.at + p.cut) : p.text;
        bib[n] = need ? [from, to] : [to, from]; if (to == null) texts.delete(n); else texts.set(n, to);
      }
      out.unshift({ ...steps[i], bib });
    }
    return out;
  }
  /* The newest steps that fit. */
  H.saved = () => {
    let room = BYTES;
    const fit = (steps, need) => { const out = []; for (let i = steps.length - 1; i >= 0; i--) { const p = pack(steps[i], need); room -= p.size; if (room < 0) break; out.unshift(p.step); } return out; };
    return { undo: fit(H.undo, 0), redo: fit(H.redo, 1) };
  };
})(window.SB);
