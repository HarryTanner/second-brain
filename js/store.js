/* Second Brain — storage. One Markdown file per entity inside a folder the user picks
   (File System Access API), or inside the browser's private storage (same API, OPFS).
   A cloud backend only has to provide the same five calls: loadAll, queueSave, remove, readBib, writeBib. */
(function (SB) {
  const DIRS = { city: 'cities', question: 'nodes', idea: 'nodes', research: 'research', note: 'notes', list: 'lists', connection: 'connections' };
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

  st.loadAll = async () => {
    const out = [];
    for (const dir of new Set(Object.values(DIRS))) {
      const d = await sub(dir);
      for await (const [name, fh] of d.entries()) {
        if (fh.kind !== 'file' || !name.endsWith('.md')) continue;
        try {
          const ent = SB.deserialize(await (await fh.getFile()).text(), name.slice(0, -3));
          if (DIRS[ent.type]) out.push(ent);
        } catch (e) { console.warn('Skipped unreadable file', dir + '/' + name, e); }
      }
    }
    return out;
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
    for (const ent of batch) st.chain = st.chain.then(() => write(DIRS[ent.type], ent.id + '.md', SB.serialize(ent)));
    st.chain = st.chain.then(() => { if (!st.dirty.size) st.onStatus('saved'); }, (e) => { console.error(e); st.onStatus('error'); });
    return st.chain;
  };
  st.remove = (ent) => {
    st.dirty.delete(ent.id);
    st.chain = st.chain.then(async () => (await sub(DIRS[ent.type])).removeEntry(ent.id + '.md')).catch(() => {});
  };

  st.readBib = async () => {
    const d = await sub('bibliography'), out = [];
    for await (const [name, fh] of d.entries()) {
      if (fh.kind === 'file' && /\.(json|bib|bibtex)$/i.test(name)) out.push({ name, text: await (await fh.getFile()).text() });
    }
    return out;
  };
  st.writeBib = (name, text) => write('bibliography', name, text);
  st.removeBib = async (name) => (await sub('bibliography')).removeEntry(name);

  /* Copy the whole brain into another folder (e.g. out of browser storage). */
  st.copyTo = async (target, from = st.root) => {
    for await (const [name, hnd] of from.entries()) {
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
