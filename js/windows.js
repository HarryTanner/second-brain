/* Second Brain — several windows on one brain, such as a project beside the whole map. Each change is told to the others at
   once, steps to undo included, so they always hold the same. One window, the one last used, follows the files for all. */
(function (SB) {
  const W = (SB.windows = { lead: true, others: new Set(), onHear: () => {} }), me = Math.random().toString(36).slice(2), early = [];
  let line = null, turn = Promise.resolve(); if (typeof document !== 'undefined') try { line = new BroadcastChannel('second-brain'); } catch (e) { /* one window only, then */ }
  const post = (kind, data) => { if (line && SB.store.ready) line.postMessage({ kind, from: me, brain: SB.store.brain, name: SB.store.name, ...data }); };
  const greet = (kind) => { const handle = SB.store.kind === 'folder' ? SB.store.root : null; try { post(kind, { handle }); } catch (e) { post(kind); } };   // a stand-in for a folder cannot be sent
  W.id = me;
  W.send = (kind, data) => { if (W.others.size) post(kind, data); };
  /* After opening a brain. */
  W.join = () => { W.others.clear(); W.lead = true; greet('hello'); for (const m of early.splice(0)) hear(m); };
  W.leave = () => { post('bye'); W.others.clear(); W.lead = true; };
  W.claim = () => { if (W.lead || !SB.store.ready) return; W.lead = true; W.send('lead'); SB.live.kick(); };
  const yieldTo = () => { if (W.lead) { W.lead = false; SB.live.kick(); } };

  async function take(m) {
    if (m.brain !== SB.store.brain || m.name !== SB.store.name) return;
    if (m.kind === 'hello' || m.kind === 'hi') {
      if (m.handle && SB.store.root.isSameEntry && !(await SB.store.root.isSameEntry(m.handle).catch(() => true))) return;   // a copy of this brain in another folder
      W.others.add(m.from); if (m.kind === 'hello') { greet('hi'); yieldTo(); }
      return;
    }
    if (!W.others.has(m.from)) return;
    if (m.kind === 'bye') { W.others.delete(m.from); if (!document.hidden) W.claim(); }
    if (m.kind === 'lead') yieldTo();
    if (m.kind === 'pass' && !document.hidden) W.claim();
    if (m.kind === 'view') SB.store.view = m.view;
    if (m.kind === 'reload') { await SB.store.flush(); location.reload(); }
    if (m.kind === 'step' || m.kind === 'go') { SB.history.hear(m, me); W.onHear(Object.keys(m.ents)); }
    if (m.kind === 'zotero') { SB.zotero.hear(m.names, m.texts); W.onHear([]); }
    if (m.kind === 'ai') { SB.live.on = m.on; W.onHear([]); }
  }
  const hear = (m) => { turn = turn.then(() => take(m)).catch((e) => console.warn('Could not follow the other window', e)); };
  if (line) line.onmessage = (e) => { const m = e.data; if (!m || m.from === me) return; if (SB.store.ready) hear(m); else if (/^(step|go|zotero)$/.test(m.kind) && early.length < 500) early.push(m); };
  if (typeof document !== 'undefined') {
    for (const t of ['focus', 'pointerdown', 'keydown']) window.addEventListener(t, W.claim, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) W.send('pass'); else W.claim(); });
    window.addEventListener('pagehide', () => { try { post('bye'); } catch (e) { /* closing */ } });
  }
})(window.SB);
