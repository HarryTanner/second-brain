/* Second Brain — storage. One Markdown file per entity inside a folder the user picks
   (File System Access API), or inside the browser's private storage (same API, OPFS).
   A cloud backend only has to provide the same five calls: loadAll, queueSave, remove, readBib, writeBib. */
(function (SB) {
  const DIRS = { source: 'sources', note: 'notes', question: 'questions', connection: 'connections', hub: 'hubs' };
  const LEGACY = ['cities', 'nodes', 'research', 'lists'];   // folders written by the first version
  const st = (SB.store = { root: null, kind: null, name: '', dirty: new Map(), chain: Promise.resolve(), timer: null, onStatus: () => {} });
  const sub = (name) => st.root.getDirectoryHandle(name, { create: true });

  async function write(dir, name, text) {
    const d = await sub(dir);
    const f = await d.getFileHandle(name, { create: true });
    const w = await f.createWritable();
    await w.write(text);
    await w.close();
  }

  st.canPickFolder = () => typeof window.showDirectoryPicker === 'function';
  st.pickFolder = () => window.showDirectoryPicker({ id: 'second-brain', mode: 'readwrite' });
  st.browserRoot = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('second-brain', { create: true });
  st.open = (handle, kind) => { st.root = handle; st.kind = kind; st.name = kind === 'browser' ? 'Browser storage' : handle.name; };

  /* ---- noticing files that something else (an AI, a text editor) wrote into the folder ---- */
  const seen = new Map(), writing = new Set(), stampOf = (f) => f.lastModified + ':' + f.size;
  st.dirOf = (type) => DIRS[type];
  st.busy = (id) => st.dirty.has(id) || writing.has(id);
  st.forget = (dir, name) => seen.delete(dir + '/' + name);
  st.changed = async () => {
    const out = [];
    for (const dir of Object.values(DIRS)) for await (const [name, fh] of (await sub(dir)).entries()) {
      if (fh.kind !== 'file' || !name.endsWith('.md')) continue;
      let file; try { file = await fh.getFile(); } catch (e) { continue; }
      const key = dir + '/' + name, s = stampOf(file);
      if (seen.get(key) !== s) { seen.set(key, s); out.push([dir, name, file]); }
    }
    return out;
  };
  st.bibChanged = async () => {
    const parts = [];
    for await (const [name, fh] of (await sub('bibliography')).entries()) if (fh.kind === 'file' && /\.(json|bib|bibtex)$/i.test(name)) parts.push(name + stampOf(await fh.getFile()));
    const now = parts.sort().join('|'), was = st.bibStamp;
    st.bibStamp = now;
    return was !== now;
  };

  st.loadAll = async () => {
    const out = [];
    seen.clear(); writing.clear(); st.bibStamp = undefined;
    const read = async (dir, create) => {
      let d; try { d = await st.root.getDirectoryHandle(dir, { create }); } catch (e) { return; }
      for await (const [name, fh] of d.entries()) {
        if (fh.kind !== 'file' || !name.endsWith('.md')) continue;
        try {
          const file = await fh.getFile(), ent = SB.deserialize(await file.text(), name.slice(0, -3));
          ent._dir = dir; seen.set(dir + '/' + name, stampOf(file));
          ent.created = ent.created || new Date(file.lastModified).toISOString();   // written by an AI or by hand
          if (ent.type) out.push(ent);
        } catch (e) { console.warn('Skipped unreadable file', dir + '/' + name, e); }
      }
    };
    for (const dir of new Set(Object.values(DIRS))) await read(dir, true);
    for (const dir of LEGACY) await read(dir, false);
    return out;
  };
  /* Remove a file written by an earlier version, once its content has been converted. */
  st.removeLegacy = (dir, id) => { st.chain = st.chain.then(async () => (await st.root.getDirectoryHandle(dir)).removeEntry(id + '.md')).catch(() => {}); };

  /* ---- backup.json: the whole brain in one file, kept beside the folders and rewritten after every change ---- */
  st.BACKUP = 'backup.json';
  st.snapshot = async () => JSON.stringify({ app: 'second-brain', format: 2, saved: new Date().toISOString(),
    entities: [...SB.db.ents.values()].map((e) => { const o = {}; for (const k in e) if (k[0] !== '_') o[k] = e[k]; return o; }), ai: st.ai || undefined, view: st.view || undefined, bibliography: await st.readBib() }, null, 1);
  st.view = null;      // where you are on the map; kept in the backup so an update resumes there
  st.ai = false;       // whether CLAUDE.md, the instructions for an AI, is kept in the folder
  st.ready = false;    // no backup is written while a brain is still loading, or a half-read one could replace a good one
  st.readBackup = async () => {
    let text;
    try { text = await (await (await st.root.getFileHandle(st.BACKUP)).getFile()).text(); } catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
    try { const b = JSON.parse(text); if (Array.isArray(b.entities)) return b; } catch (e) { /* damaged */ }
    if (!text.trim()) return null;
    const f = await st.root.getFileHandle('backup-damaged.json', { create: true }), w = await f.createWritable();   // never overwrite what may be repairable
    await w.write(text); await w.close();
    return { damaged: true, entities: [] };
  };
  st.writeBackup = async () => {
    if (!st.ready) return;
    const f = await st.root.getFileHandle(st.BACKUP, { create: true }), w = await f.createWritable();
    await w.write(await st.snapshot()); await w.close();
  };
  st.backupSoon = () => { st.chain = st.chain.then(st.writeBackup).catch((e) => { console.error(e); st.onStatus('error'); }); };
  /* Take from a backup whatever the folder lacks or holds in an older version. Returns how many things were restored. */
  st.restore = async (b) => {
    let n = 0;
    const stamp = (e) => String(e.modified || e.created || '');
    for (const e of b.entities || []) {
      const cur = SB.db.ents.get(e.id);
      if (!e.id || !DIRS[e.type] || (cur && stamp(cur) >= stamp(e))) continue;
      SB.db.ents.set(e.id, e); st.dirty.set(e.id, e); n++;
    }
    const have = new Set((await st.readBib()).map((f) => f.name));
    for (const f of b.bibliography || []) if (f && f.name && !have.has(f.name)) { await st.writeBib(f.name, f.text); n++; }
    return n;
  };

  st.queueSave = (ent) => {
    st.dirty.set(ent.id, ent);
    st.onStatus('saving');
    clearTimeout(st.timer);
    st.timer = setTimeout(st.flush, 350);
  };
  st.flush = () => {
    clearTimeout(st.timer);
    const batch = [...st.dirty.values()];
    st.dirty.clear();
    for (const ent of batch) {
      writing.add(ent.id);
      st.chain = st.chain.then(() => write(DIRS[ent.type], ent.id + '.md', SB.serialize(ent))).finally(() => { if (!st.dirty.has(ent.id)) writing.delete(ent.id); });
    }
    st.chain = st.chain.then(st.writeBackup).then(() => { if (!st.dirty.size) st.onStatus('saved'); }, (e) => { console.error(e); st.onStatus('error'); });
    return st.chain;
  };
  st.remove = (ent) => {
    st.dirty.delete(ent.id);
    st.chain = st.chain.then(async () => (await sub(DIRS[ent.type])).removeEntry(ent.id + '.md')).catch(() => {});
    st.onStatus('saving'); clearTimeout(st.timer); st.timer = setTimeout(st.flush, 350);
  };

  st.readBib = async () => {
    const d = await sub('bibliography'), out = [];
    for await (const [name, fh] of d.entries()) {
      if (fh.kind === 'file' && /\.(json|bib|bibtex)$/i.test(name)) out.push({ name, text: await (await fh.getFile()).text() });
    }
    return out;
  };
  st.writeBib = async (name, text) => { await write('bibliography', name, text); await st.bibChanged(); if (SB.db.ents.size || SB.db.sources.size) st.backupSoon(); };
  st.removeBib = async (name) => { await (await sub('bibliography')).removeEntry(name); await st.bibChanged(); st.backupSoon(); };

  /* Copy the whole brain into another folder (e.g. out of browser storage). */
  st.copyTo = async (target, from = st.root) => {
    for await (const [name, hnd] of from.entries()) {
      if (name === st.BACKUP && from === st.root) continue;
      if (hnd.kind === 'directory') await st.copyTo(await target.getDirectoryHandle(name, { create: true }), hnd);
      else {
        const w = await (await target.getFileHandle(name, { create: true })).createWritable();
        await w.write(await hnd.getFile());
        await w.close();
      }
    }
  };

  /* Remember the last brain between visits. */
  const idb = (mode, fn) => new Promise((res, rej) => {
    const r = indexedDB.open('second-brain', 1);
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
