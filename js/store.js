/* Second Brain — storage. One Markdown file per entity inside a folder the user picks
   (File System Access API), or inside the browser's private storage (same API, OPFS), plus backup.json. */
(function (SB) {
  const APP = 'second-brain', DIRS = { source: 'sources', note: 'notes', question: 'questions', connection: 'connections', hub: 'hubs', project: 'projects' };
  const LEGACY = ['cities', 'nodes', 'research', 'lists'];   // folders written by the first version
  const st = (SB.store = { root: null, kind: null, name: '', dirty: new Map(), bib: new Map(), chain: Promise.resolve(), timer: null, onStatus: () => {},
    disk: new Map(), diskBib: new Map(), seen: new Map(), unsure: new Map(), onOutside: () => {}, onTrouble: () => {}, trouble: '', looked: 0 });   // what the files said when last read or written, and their time stamps
  const sub = (name) => st.root.getDirectoryHandle(name, { create: true });
  let looking = '';
  const BIB = /\.(json|bib|bibtex)$/i;

  async function put(d, name, text) { const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close(); }
  const mark = (f) => f.lastModified + ':' + f.size;
  /* Write one of our files, and remember it so that it is not taken for someone else's change. */
  async function save(dir, name, text) { const d = await sub(dir); await put(d, name, text); st.seen.set(dir + '/' + name, mark(await (await d.getFileHandle(name)).getFile())); }
  const drop = async (dir, name) => { try { await (await sub(dir)).removeEntry(name); } catch (e) { if (e.name !== 'NotFoundError') throw e; } };

  st.canPickFolder = () => typeof window.showDirectoryPicker === 'function';
  st.pickFolder = () => window.showDirectoryPicker({ id: APP, mode: 'readwrite' });
  st.browserRoot = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(APP, { create: true });
  st.open = (handle, kind) => {
    st.root = handle; st.kind = kind; st.name = kind === 'browser' ? 'Browser storage' : handle.name;
    for (const m of [st.disk, st.diskBib, st.seen, st.unsure, st.dirty, st.bib]) m.clear(); looking = ''; st.trouble = ''; st.looked = 0;
  };

  /* Everything in the folder that is new or different since it was last read or written.
     live: a file that cannot be read may still be half written, so it is only complained of when it stays as it is.
     only: just these entities, checked before they are overwritten. books: nothing but the bibliography files it says yes to. A missing file is never taken for a deletion. */
  st.pull = async (only, live, books) => {
    const out = { files: [], bib: [], errors: [], bad: new Set(), partial: !!only };
    const each = async (dir, ok, fn) => {
      let d; try { d = await st.root.getDirectoryHandle(dir); } catch (e) { if (e.name === 'NotFoundError') return; throw e; }
      const names = []; for await (const [name, fh] of d.entries()) if (fh.kind === 'file' && ok(name)) names.push([name, fh]);
      await Promise.all(names.map(async ([name, fh]) => {
        const key = dir + '/' + name; let m;
        try {
          const f = await fh.getFile(); m = mark(f); if (st.seen.get(key) === m) return;
          const text = await f.text(); if (!text.trim()) return;                   // still being written
          fn(name, text); st.seen.set(key, m); st.unsure.delete(key);
        } catch (e) {
          if (e.name === 'NotFoundError' || e.name === 'NotReadableError') return;    // vanished or locked: next time
          if (live && st.unsure.get(key) !== m) return void st.unsure.set(key, m);
          st.seen.set(key, m); st.unsure.delete(key); out.bad.add(key);
          out.errors.push(key + ' was not used: ' + e.message + '.');
        }
      }));
    };
    try {
      if (!books) for (const type in DIRS) await each(DIRS[type], (n) => n.endsWith('.md') && (!only || only.has(n.slice(0, -3))), (name, text) => {
        const id = name.slice(0, -3), raw = SB.live.read(text, id, type), now = SB.canon(raw), base = st.disk.get(id);
        if (live && !base && !SB.live.filled(raw)) throw new Error('it holds nothing yet');
        if (now !== base) { out.files.push({ id, raw, base }); st.disk.set(id, now); }
      });
      if (!only) await each('bibliography', (n) => BIB.test(n) && (!books || books(n)), (name, text) => {
        if (text === st.diskBib.get(name)) return;
        try { SB.bib.parseFile(name, text); } catch (e) { throw new Error('it is not a complete list of sources (' + e.message + ')'); }
        out.bib.push({ name, text, base: st.diskBib.get(name) }); st.diskBib.set(name, text);
      });
    } catch (e) { forget(out); throw e; }
    return out;
  };
  /* What was read but could not be taken in is read again next time. */
  const forget = (r) => {
    for (const f of r.files) { st.seen.delete(DIRS[f.raw.type] + '/' + f.id + '.md'); if (f.base) st.disk.set(f.id, f.base); else st.disk.delete(f.id); }
    for (const f of r.bib) { st.seen.delete('bibliography/' + f.name); if (f.base) st.diskBib.set(f.name, f.base); else st.diskBib.delete(f.name); }
  };
  const takeIn = async (only, live, books) => { const r = await st.pull(only, live, books); try { st.onOutside(r); } catch (e) { forget(r); throw e; } };
  /* Look for changes made by others, in turn with our own writing. */
  st.look = () => (st.chain = st.chain.then(async () => { if (!SB.live.follows()) return;
    await st.root.keys().next();                                       // fails when the browser no longer lets us in
    await takeIn(null, true, SB.live.on ? null : (n) => SB.zotero.waiting || SB.bib.linked.has(n)); st.looked = Date.now(); st.trouble = '';
  }).catch((e) => {
    console.warn('Could not look at the folder', e);
    const t = e.name === 'NotAllowedError' ? 'The browser no longer lets this page into “' + st.name + '”.' : e.name === 'NotFoundError' ? 'The folder “' + st.name + '” was moved or renamed.' : 'Could not look at the folder: ' + e.message;
    if (t !== st.trouble) { st.trouble = t; st.onTrouble(t, e.name === 'NotAllowedError'); }
  }));

  /* ---- brains written by the first version ---- */
  st.isLegacy = async () => {
    for (const dir of LEGACY) try { for await (const [name] of (await st.root.getDirectoryHandle(dir)).entries()) if (name.endsWith('.md')) return true; } catch (e) { if (e.name !== 'NotFoundError') throw e; }
    return false;
  };
  st.loadLegacy = async () => {
    const out = [];
    for (const dir of [...Object.values(DIRS), ...LEGACY]) {
      let d; try { d = await st.root.getDirectoryHandle(dir); } catch (e) { continue; }
      for await (const [name, fh] of d.entries()) {
        if (fh.kind !== 'file' || !name.endsWith('.md')) continue;
        try { const ent = SB.deserialize(await (await fh.getFile()).text(), name.slice(0, -3)); ent._dir = dir; if (ent.type) out.push(ent); } catch (e) { console.warn('Skipped unreadable file', dir + '/' + name, e); }
      }
    }
    return out;
  };
  /* Remove a file written by an earlier version, once its content has been converted and saved. */
  st.removeLegacy = (dir, id) => { st.chain = st.chain.then(async () => (await st.root.getDirectoryHandle(dir)).removeEntry(id + '.md')).catch(() => {}); };

  /* ---- backup.json: the whole brain in one file, kept beside the folders and rewritten after every change ---- */
  st.BACKUP = 'backup.json';
  st.view = null;      // where you are on the map; kept in the backup so an update resumes there
  st.brain = null;     // a name for this brain, by which several windows on it know one another
  st.ready = false;    // no backup is written while a brain is still loading, or a half-read one could replace a good one
  st.snapshot = () => JSON.stringify({ app: APP, format: 2, brain: st.brain, saved: new Date().toISOString(),
    entities: [...SB.db.ents.values()].map((e) => { const o = {}; for (const k in e) if (k[0] !== '_') o[k] = e[k]; return o; }),
    view: st.view || undefined, bibliography: [...SB.bib.texts].map(([name, text]) => ({ name, text })), zotero: SB.bib.linked.size ? [...SB.bib.linked] : undefined, history: SB.history.saved() }, null, 1);
  /* Why a parsed backup is not one of ours, or null. */
  st.foreign = (b) => (b && b.app && b.app !== APP ? 'It holds a backup of another app (' + b.app + ').' : null);
  st.readBackup = async (root = st.root) => {
    let text;
    try { text = await (await (await root.getFileHandle(st.BACKUP)).getFile()).text(); } catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
    if (!text.trim()) return null;
    try { const b = JSON.parse(text); if (st.foreign(b) || Array.isArray(b.entities)) return b; } catch (e) { /* damaged */ }
    await put(root, 'backup-damaged.json', text);   // never overwrite what may be repairable
    return { damaged: true, entities: [] };
  };
  st.writeBackup = async () => { if (st.ready) await put(st.root, st.BACKUP, st.snapshot()); };
  st.backupSoon = () => { st.chain = st.chain.then(st.writeBackup).catch(failed); };
  const failed = (e) => { console.error(e); st.onStatus('error'); };
  /* Take from a backup whatever is missing here or older here. Changes memory only; returns what was taken.
     A file without a time stamp was written by hand or by an AI after the backup, so it stays. */
  st.restore = (b) => {
    const took = { ents: [], bib: [] }, stamp = (e) => String(e.modified || e.created || '');
    for (const e of b.entities || []) {
      const cur = e && SB.db.ents.get(e.id);
      if (!e || !e.id || !DIRS[e.type] || (cur && (!stamp(cur) || stamp(cur) >= stamp(e)))) continue;
      SB.db.ents.set(e.id, e); took.ents.push(e);
    }
    for (const f of b.bibliography || []) if (f && f.name && !SB.bib.texts.has(f.name)) { SB.bib.texts.set(f.name, f.text); took.bib.push(f); }
    return took;
  };
  /* What you are looking at, for an AI beside you: “this one” is what is selected. Written only while the AI button is on. */
  st.LOOKING = 'looking-at.json';
  st.writeLooking = (text) => { st.chain = st.chain.then(async () => { if (!st.ready || st.kind !== 'folder' || text === looking) return; await put(st.root, st.LOOKING, text); looking = text; }).catch((e) => console.warn(e)); };

  const soon = () => { st.onStatus('saving'); clearTimeout(st.timer); st.timer = setTimeout(st.flush, 300); };
  st.queueSave = (e) => { st.dirty.set(e.id, e); soon(); };
  st.remove = (e) => { st.dirty.set(e.id, { gone: true, id: e.id, type: e.type }); soon(); };
  st.queueBib = (name, text) => { st.bib.set(name, text); soon(); };
  st.flush = () => {
    clearTimeout(st.timer);
    let batch = [], bib = [];
    st.chain = st.chain.then(async () => {
      const mine = [...st.dirty.values()].filter((e) => !e.gone).map((e) => e.id);
      if (st.ready && st.kind === 'folder' && mine.length) await takeIn(new Set(mine));   // merge before overwriting
      batch = [...st.dirty.values()]; bib = [...st.bib]; st.dirty.clear(); st.bib.clear();
      const one = async (e) => {
        if (e.gone) { await drop(DIRS[e.type], e.id + '.md'); st.disk.delete(e.id); st.seen.delete(DIRS[e.type] + '/' + e.id + '.md'); return; }
        const text = SB.serialize(e), now = SB.canon(e); await save(DIRS[e.type], e.id + '.md', text); st.disk.set(e.id, now);
      };
      for (let i = 0; i < batch.length; i += 20) await Promise.all(batch.slice(i, i + 20).map(one));
      for (const [name, text] of bib) if (text == null) { await drop('bibliography', name); st.diskBib.delete(name); st.seen.delete('bibliography/' + name); } else { await save('bibliography', name, text); st.diskBib.set(name, text); }
      await st.writeBackup();
      if (!st.dirty.size && !st.bib.size) st.onStatus('saved');
    }).catch((e) => {   // keep what was not written, to try again with the next change
      for (const x of batch) if (!st.dirty.has(x.id)) st.dirty.set(x.id, x);
      for (const [n, t] of bib) if (!st.bib.has(n)) st.bib.set(n, t);
      failed(e);
    });
    return st.chain;
  };

  /* Copy the whole brain into another folder (e.g. out of browser storage). */
  st.copyTo = async (target, from = st.root) => {
    for await (const [name, hnd] of from.entries()) {
      if (name === st.BACKUP && from === st.root) continue;
      if (hnd.kind === 'directory') await st.copyTo(await target.getDirectoryHandle(name, { create: true }), hnd);
      else await put(target, name, await hnd.getFile());
    }
  };

  /* Remember the last brain between visits. */
  const idb = (mode, fn) => new Promise((res, rej) => {
    const r = indexedDB.open(APP, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('kv', mode), q = fn(tx.objectStore('kv'));
      tx.oncomplete = () => res(q.result);
      tx.onerror = () => rej(tx.error);
    };
  });
  st.remember = (v) => idb('readwrite', (s) => s.put(v, 'last')).catch(() => {});
  st.recall = () => idb('readonly', (s) => s.get('last')).catch(() => null);
})(window.SB);
