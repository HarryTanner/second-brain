/* Second Brain — in step with Zotero. A web page may not talk to Zotero itself, but Zotero can keep an export up to date
   (its Better BibTeX plug-in, “Keep updated”). Saved in bibliography/, such a file is followed here: it is Zotero's, so it is
   never written to, and its changes are not steps to undo. Which files those are is kept in backup.json. */
(function (SB) {
  const { h } = SB, bib = SB.bib, z = (SB.zotero = { waiting: false, onChange: null });
  const files = bib.linked, plural = (n, x) => n + ' ' + x + (n === 1 ? '' : 's');

  z.link = (name) => { if (name === bib.LOCAL || files.has(name)) return; SB.history.release(name); files.add(name); bib.load(); SB.store.backupSoon(); z.tell(); };
  /* The other windows do not read the file themselves. */
  z.tell = () => SB.windows.send('zotero', { names: [...files], texts: [...files].map((n) => [n, bib.texts.get(n)]) });
  z.hear = (names, texts) => {
    for (const n of names) if (!files.has(n)) { SB.history.release(n); files.add(n); }
    for (const n of [...files]) if (!names.includes(n)) { files.delete(n); SB.history.adopt(n); }
    for (const [n, t] of texts) if (t != null) bib.texts.set(n, t);
    bib.load();
  };
  z.unlink = (name) => { if (files.delete(name)) { SB.history.adopt(name); bib.load(); SB.store.backupSoon(); z.tell(); } };
  /* While the guide waits for Zotero's file, any new one is taken for it, except the single sources an AI writes (<key>.json). */
  z.arrived = (name, text) => { if (!z.waiting || name === bib.LOCAL) return; const l = bib.parseFile(name, text); if (l.length && !(l.length === 1 && bib.keyFor(l[0]) === name.replace(/\.\w+$/, ''))) z.link(name); };

  /* What Zotero's files say now, to compare with later. */
  z.state = () => new Map([...SB.db.sources].filter(([, s]) => files.has(s._file)).map(([k, s]) => [k, s]));
  const plain = (s) => JSON.stringify(s, (k, v) => (k[0] === '_' ? undefined : v));
  /* After a change by Zotero: what is cited here or on the map, but gone from Zotero, is kept as a source of your own. */
  z.after = (was) => {
    const now = SB.db.sources, used = new Set(SB.all('source').map((s) => s.key)); for (const e of SB.db.ents.values()) for (const c of SB.citesOf(e)) used.add(c.key);
    let fresh = 0, changed = 0; const gone = [...was.keys()].filter((k) => !now.has(k)), kept = gone.filter((k) => used.has(k));
    for (const [k, s] of z.state()) if (!was.has(k)) fresh++; else if (plain(s) !== plain(was.get(k))) changed++;
    if (kept.length) bib.addManual(kept.map((k) => ({ ...JSON.parse(plain(was.get(k))), 'citation-key': k })));
    const parts = [fresh && fresh + ' new', changed && changed + ' changed', gone.length && gone.length + ' removed'].filter(Boolean);
    return parts.length ? 'From Zotero: ' + parts.join(', ') + '.' + (kept.length ? ' ' + plural(kept.length, 'removed source') + (kept.length === 1 ? ' is' : ' are') + ' used here, so a copy is kept.' : '') : '';
  };

  /* The same work twice, once from Zotero and once from elsewhere, under different keys: [here, in Zotero]. */
  const flat = (t) => String(t || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const marks = (s) => { const p = (s.author || s.editor || [])[0] || {}, t = flat(s.title); return [s.DOI && 'doi ' + flat(s.DOI), t && t + '|' + bib.year(s) + '|' + flat(p.family || p.literal)].filter(Boolean); };
  z.twins = () => {
    const theirs = new Map(), out = [];
    for (const s of SB.db.sources.values()) if (files.has(s._file)) for (const m of marks(s)) if (!theirs.has(m)) theirs.set(m, s);
    if (theirs.size) for (const s of SB.db.sources.values()) if (!files.has(s._file)) { const t = marks(s).map((m) => theirs.get(m)).find(Boolean); if (t) out.push([s, t]); }
    return out;
  };
  /* Use Zotero's: citations take its keys, and the copies go. One step, which can be undone. */
  z.merge = () => {
    const twins = z.twins(), to = new Map(twins.map(([a, b]) => [a._key, b._key])), byFile = new Map();
    for (const e of [...SB.db.ents.values()]) {
      if (e.type !== 'source') { for (const k of ['title', 'body']) if (e[k]) e[k] = SB.recite(e[k], to); continue; }
      if (!to.has(e.key)) continue;
      const other = SB.sourceEnt(to.get(e.key));
      if (!other) { e.key = to.get(e.key); continue; }
      if (e.body) other.body = [other.body, e.body].filter(Boolean).join('\n\n');
      for (const g of SB.db.ents.values()) if (g.members && g.members.includes(e.id)) g.members = [...new Set(g.members.map((m) => (m === e.id ? other.id : m)))];
      for (const p of SB.all('project')) if ((p.places || {})[e.id]) { const { [e.id]: at, ...rest } = p.places; p.places = { [other.id]: at, ...rest }; }
      SB.db.ents.delete(e.id);
    }
    for (const [s] of twins) byFile.set(s._file, (byFile.get(s._file) || new Set()).add(s._at));
    for (const [name, at] of byFile) {
      const text = bib.texts.get(name), rest = bib.parseFile(name, text).filter((_, i) => !at.has(i)), json = /\.json$/i.test(name);
      if (!rest.length || !json) bib.texts.delete(name);
      if (rest.length) { let to = json ? name : name.replace(/\.\w+$/, '') + '.json'; while (!json && bib.texts.has(to)) to = 'more ' + to; bib.texts.set(to, JSON.stringify(rest, null, 2)); }
    }
    bib.load(); SB.commit('use Zotero’s copy of ' + plural(twins.length, 'source'));
    return twins.length;
  };

  /* How to connect, one small step at a time; and once connected, how it stands. */
  z.guide = async () => {
    const folder = SB.store.ready && SB.store.kind === 'folder', name = folder ? '“' + SB.store.name + '”' : 'the folder with your brain';
    const link = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t), b = (t) => h('b', {}, t), li = (...x) => h('li', {}, ...x), btn = (t, onclick, more) => h('button', { type: 'button', onclick, ...more }, t);
    const place = () => [name + ', then ', b('bibliography')], redraw = () => { SB.app.refresh(); SB.app.renderPanel(); status(); };
    const state = h('div', { 'data-zotero': '1', role: 'status' }), body = h('div', { class: 'aihelp' });
    let said = '';
    function status() {
      if (!folder) return;
      const twins = z.twins(), others = bib.files.filter((f) => !files.has(f.name) && f.name !== bib.LOCAL && f.name !== 'example.json' && f.total > 1);
      state.replaceChildren(
        ...[...files].map((n) => { const f = bib.files.find((x) => x.name === n); return h('p', { class: 'good row' }, h('span', { class: 'grow' }, b('Connected: '), n + ' · ' + plural(f ? f.total : 0, 'source') + '. Changes in Zotero appear here by themselves.'), btn('Stop syncing', () => { z.unlink(n); said = 'Stopped. The sources stay here as they are. In Zotero, also remove the export: Settings → Better BibTeX → Automatic export.'; redraw(); })); }),
        files.size ? '' : h('p', { class: 'good' }, b('Waiting for Zotero’s file. '), 'Follow the steps below; this line changes by itself when it arrives.'),
        ...(files.size ? [] : others.map((f) => h('p', { class: 'row' }, h('span', { class: 'grow muted' }, 'Already here: ' + f.name + ' · ' + f.total + ' sources'), btn('This is the file Zotero updates', () => { z.link(f.name); redraw(); })))),
        twins.length ? h('p', { class: 'row' }, h('span', { class: 'grow' }, plural(twins.length, 'source') + (twins.length === 1 ? ' is' : ' are') + ' here twice: once from Zotero and once added here.'),
          btn('Use Zotero’s', () => { said = plural(z.merge(), 'source') + ' joined. Your citations now use Zotero’s keys; Undo puts it back.'; redraw(); }, { class: 'primary' })) : '',
        said ? h('p', { class: 'news' }, said) : '');
    }
    const finish3 = () => li('Go to ', ...place(), ', and click ', b('Save'), '. The name does not matter. The line at the top of this window then says ', b('Connected'), '.');
    const ways = {
      auto: { name: 'By itself', steps: () => [
        li('Open ', link('https://www.zotero.org/download/', 'Zotero'), ' on this computer.'),
        li('Add its free plug-in Better BibTeX, once: download the file ending in ', b('.xpi'), ' from ', link('https://github.com/retorquere/zotero-better-bibtex/releases/latest', 'this page'), '. In Zotero choose ', b('Tools → Plugins'), ', click the ', b('gear'), ', then ', b('Install Plugin From File…'), ', and pick that file.'),
        li('In Zotero’s left column, right-click ', b('My Library'), ' (or just one collection) and choose ', b('Export Library…'), ' (or ', b('Export Collection…'), ').'),
        li('As the format choose ', b('Better CSL JSON'), '. Tick ', b('Keep updated'), '. Click ', b('OK'), '.'), finish3()],
        after: 'From then on, whatever you add, correct or remove in Zotero appears here some seconds later. If this page is closed, it catches up when you open it. Zotero has to be open to send its changes.' },
      hand: { name: 'By hand, no plug-in', steps: () => [
        li('Open ', link('https://www.zotero.org/download/', 'Zotero'), ' on this computer and choose ', b('File → Export Library…'), '.'),
        li('As the format choose ', b('CSL JSON'), '. Click ', b('OK'), '.'), finish3(),
        li('After changes in Zotero, do the same again and replace that file.')],
        after: 'The page notices the new file at once. Zotero does not send changes by itself this way.' } };
    const show = (id) => { const w = ways[id];
      body.replaceChildren(h('div', { class: 'seg' }, ...Object.keys(ways).map((k) => btn(ways[k].name, () => show(k), { class: k === id ? 'on' : '' }))),
        h('h3', {}, 'How it works'), h('p', {}, 'Zotero keeps a list of your sources in your brain folder, and this map follows it. No login or key is needed, and nothing leaves your computer.'),
        h('h3', {}, 'Step by step'), h('ol', { class: 'steps' }, ...w.steps()), h('p', {}, w.after),
        h('h3', {}, 'What comes across'), h('p', {}, 'Every source with its authors, editors, title, date and other details. Not your Zotero notes, highlights or PDFs. If you remove a source in Zotero that is cited here, a copy is kept.'),
        h('h3', {}, 'From here to Zotero'), h('p', {}, 'Nothing is ever changed in Zotero. To send it the sources you added here, choose ', b('File → Import…'), ' in Zotero and pick ', b('second-brain.json'), ' in ', ...place(), '. When they come back, this window offers to join the two copies.')); };
    if (folder) try { await SB.store.root.getDirectoryHandle('bibliography', { create: true }); } catch (e) { console.warn(e); }
    z.waiting = folder; z.onChange = status; SB.live.kick();
    try {
      await SB.ui.custom((finish) => { show('auto'); status(); return h('div', {}, h('h2', {}, 'Sync with Zotero'),
        folder ? state : h('p', { class: 'warn' }, 'First open a folder on your computer (Settings → Open another folder… or Copy everything to a folder…). Zotero cannot reach a brain kept inside the browser. Until then, use Import Zotero export… in the Bibliography.'),
        body, h('div', { class: 'row end' }, btn('Close', () => finish(null)))); });
    } finally { z.waiting = false; z.onChange = null; }
  };
})(window.SB);
