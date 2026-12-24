/* Second Brain — is there a newer version? Only the small file js/version.js is fetched from GitHub, and nothing of yours
   is sent. The page installs it with one click (install.js); update.sh and update.ps1 do the same from a terminal. */
(function (SB) {
  const up = (SB.update = {}), KEY = 'second-brain-update-later', DAY = 864e5;
  up.parse = (text) => { const n = /^\s*number: (\d+),/m.exec(text), s = /^\s*news: '((?:[^'\\]|\\.)*)'/m.exec(text); return n ? { number: +n[1], news: s ? s[1].replace(/\\(.)/g, '$1') : '' } : null; };
  up.latest = async () => { const v = up.parse(await SB.install.versionText()); if (!v) throw new Error('no version found'); return v; };

  /* The folder this page is in, as the computer writes it, or null when it was not opened as a file. */
  up.folder = (href) => {
    const u = new URL(href); if (u.protocol !== 'file:') return null;
    const p = decodeURIComponent(u.pathname).replace(/\/[^/]*$/, '');
    if (u.hostname) return '\\\\' + u.hostname + p.replace(/\//g, '\\');
    return /^\/[A-Za-z]:/.test(p) ? p.slice(1).replace(/\//g, '\\') : p;
  };
  /* The command. With the folder in it, it works wherever it is pasted. */
  up.command = (os, folder) => {
    if (os === 'windows') return 'powershell -NoProfile -ExecutionPolicy Bypass -File ' + (folder ? '"' + folder + '\\update.ps1"' : 'update.ps1');
    return 'sh ' + (folder ? "'" + folder.replace(/'/g, "'\\''") + "/update.sh'" : 'update.sh');
  };
  const mine = () => { const p = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '').toLowerCase(); return p.includes('win') ? 'windows' : p.includes('mac') ? 'mac' : 'linux'; };
  const OS = {
    mac: { name: 'Mac', app: 'Terminal', files: 'Finder', open: 'In Finder, right-click the folder and choose Services → New Terminal at Folder.' },
    windows: { name: 'Windows', app: 'CMD', files: 'File Explorer', open: 'In File Explorer, open the folder, click the address bar at the top, type cmd and press Enter.' },
    linux: { name: 'Linux', app: 'Terminal', files: 'your file manager', open: 'In your file manager, open the folder, right-click an empty place and choose Open in Terminal.' },
  };

  /* v: the newer version, or null when the page cannot see the app on GitHub: then a ZIP file or a key helps. */
  up.show = async (v) => {
    const h = SB.h, ins = SB.install, b = (t) => h('b', {}, t), li = (...x) => h('li', {}, ...x), btn = (t, onclick, more) => h('button', { type: 'button', onclick, ...more }, t);
    const link = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t), many = (i, n) => i + ' of ' + n;
    let root = SB.store.kind === 'folder' && SB.store.ready ? SB.store.root : null, files = null, busy = false, failed = false;
    if (root && (await ins.unfit(root).catch(() => 'x'))) root = null;
    await SB.ui.custom((finish) => {
      const say = h('p', { 'data-say': '1', role: 'status' }), body = h('div', { class: 'aihelp' }), tell = (t, bad) => { say.textContent = t; say.className = bad ? 'warn' : ''; };
      const go = async () => {
        if (busy) return; busy = true;
        try {
          const dir = root || (await window.showDirectoryPicker({ mode: 'readwrite' })); go.b.disabled = true;
          const no = await ins.unfit(dir); if (no) throw new Error(no);
          tell('Saving your work…'); await SB.store.flush(); if (SB.store.dirty.size || SB.store.bib.size) throw new Error('Your last changes are not saved yet, so nothing was updated.');
          if (!files) { tell('Downloading…'); try { files = await ins.download((i, n) => tell('Downloading ' + many(i, n) + '…')); } catch (e) { failed = true; draw(); throw new Error('Nothing was changed: the update could not be downloaded (' + e.message + '). You can use a ZIP file instead.'); } }
          const skipped = await ins.apply(dir, files, (i, n) => tell('Installing ' + many(i, n) + '…'));
          try { sessionStorage.setItem(KEY, 'You are up to date (version ' + ins.inspect(files).number + ').' + (skipped.length ? ' The browser would not replace ' + skipped.join(', ') + '; the app works without that.' : '')); } catch (e) { /* no message, then */ }
          await SB.store.flush(); SB.windows.send('reload'); location.reload();
        } catch (e) { busy = false; if (go.b) go.b.disabled = false; if (e.name !== 'AbortError') tell(e.message, true); }
      };
      const pickZip = h('input', { type: 'file', accept: '.zip', hidden: true, 'data-zip': '1', onchange: async () => {
        const f = pickZip.files[0]; pickZip.value = ''; if (!f || busy) return;
        try { tell('Looking at the file…'); const got = await ins.unzip(await f.arrayBuffer()), n = ins.inspect(got); if (n.number <= SB.version.number) return tell('You are up to date: that file holds version ' + n.number + ', and you have ' + SB.version.number + '.'); files = got; v = n; failed = false; draw(); tell('The file is right.'); } catch (e) { tell(e.message, true); }
      } });
      const zip = () => [h('h3', {}, 'With your GitHub login'), h('ol', { class: 'steps' },
        li(link(ins.ZIP, 'Download the newest version'), '. Sign in to GitHub if it asks; if it says “404”, you have no access to the app there.'),
        li('Choose the ZIP file you downloaded: ', btn('Choose the ZIP file…', () => pickZip.click()), pickZip))];
      const connect = () => {
        const box = h('input', { type: 'password', autocomplete: 'off', placeholder: 'github_pat_…', 'data-key': '1' });
        const save = async () => { try { ins.setKey(box.value.trim()); tell('Trying the key…'); const n = await up.latest(); if (n.number > SB.version.number) { v = n; failed = false; draw(); tell('Connected.'); } else { finish(null); SB.app.toast('Connected. You are up to date (version ' + SB.version.number + '), and will be told of updates.'); } } catch (e) { if (ins.key()) ins.setKey(''); tell(/github_pat|remember/.test(e.message) ? e.message : 'That key does not open the app on GitHub, so it was not kept.', true); } };
        return h('details', {}, h('summary', {}, 'Make it one click from now on (for the owner of the app on GitHub)'), h('ol', { class: 'steps' },
          li(link(ins.NEW_KEY, 'Make a read-only key on GitHub'), '. Under ', b('Repository access'), ' choose ', b('Only select repositories'), ' and pick ', b(ins.REPO.split('/')[1]), '. Then press ', b('Generate token'), ' and copy it.'),
          li('Paste it here: ', box, btn('Connect', save))),
          h('p', { class: 'muted' }, 'The key can only read this one repository. It stays in this browser, is not saved in your folder or backup, and ends after a year. GitHub does not give such a key to people who are only invited: they use the ZIP file.'));
      };
      const terminal = () => {
        const part = h('div', {}), folder = up.folder(location.href), show = (id) => {
          const o = OS[id], here = id === mine() ? folder : null, box = h('textarea', { class: 'say', rows: 3, readOnly: true, 'data-command': '1' }); box.value = up.command(id, here);
          const copy = btn('Copy the command', async () => { box.select(); try { await navigator.clipboard.writeText(box.value); } catch (e) { document.execCommand('copy'); } copy.textContent = 'Copied'; });
          part.replaceChildren(h('div', { class: 'seg' }, ...Object.keys(OS).map((k) => btn(OS[k].name, () => show(k), { class: k === id ? 'on' : '' }))),
            h('ol', { class: 'steps' },
              li('Make sure it says ', b('Saved'), ' at the top right of this page.'),
              li('Go to the folder where this page is on your computer', here ? ': ' : '.', here ? h('b', { class: 'path' }, here) : ''),
              li('Open ', b(o.app), ' there. ', h('span', { class: 'muted' }, o.open)),
              li('Copy this, paste it there and press ', b('Enter'), ':', box, copy),
              li('Wait until it says ', b('You are up to date'), '. Then close this page and open ', b('index.html'), ' again from ' + o.files + '.')));
        };
        show(mine()); return h('details', {}, h('summary', {}, 'Use ' + OS[mine()].app + ' instead'), part);
      };
      const draw = () => {
        go.b = btn(root ? 'Update now' : 'Choose the app’s folder and update', go, { class: 'primary', 'data-update': '1' });
        body.replaceChildren(...[
          v && h('p', {}, b('Version ' + v.number + '. '), v.news && 'New: ' + v.news), v && h('p', {}, go.b), v && !root && h('p', { class: 'muted' }, 'Your brain is not in the same folder as the app, so choose the folder that holds index.html.'),
          !v && h('p', {}, 'This page cannot see the app on GitHub. Either you are offline, or it is private there. You have version ' + SB.version.number + '.'),
          say, ...(!v || failed ? zip() : []), !v && !ins.key() && connect(), terminal(),
          ins.key() && h('p', {}, btn('Forget the GitHub key', () => { ins.setKey(''); draw(); tell('The key was removed from this browser. You can delete it on GitHub too.'); }, { class: 'mini' })),
          h('p', { class: 'muted' }, 'Only the app’s own files are replaced. Your notes, sources, connections and hubs stay, and so do backup.json, MY-INSTRUCTIONS.md and any other file of yours. A copy of the backup is kept first as backup-before-update.json.')].filter(Boolean));
      };
      draw();
      return h('div', {}, h('h2', {}, v ? 'Update available' : 'Look for an update'), body,
        h('div', { class: 'row end' }, btn('Not now', () => { if (busy) return; if (v) try { localStorage.setItem(KEY, v.number + ' ' + Date.now()); } catch (e) { /* asks again next time */ } finish(null); })));
    });
  };

  /* When the page opens and every hour, also after the computer was asleep or the page out of sight. */
  const HOUR = 36e5; let tried = 0;
  up.seen = null; up.due = () => { if (Date.now() - tried > HOUR && !document.hidden && !document.querySelector('#dlg').open) up.check(); };
  /* asked: the person pressed the button, so say what came of it; otherwise only an update is worth mentioning. */
  up.check = async (asked) => {
    let v;
    tried = Date.now();
    try { v = await up.latest(); up.seen = { ok: true, number: v.number, at: Date.now() }; } catch (e) { up.seen = { ok: false, at: Date.now() }; return asked ? up.show(null) : undefined; }
    if (v.number <= SB.version.number) { if (asked) SB.app.toast('You are up to date (version ' + SB.version.number + ').'); return; }
    if (!asked) {
      let later = ''; try { later = localStorage.getItem(KEY) || ''; } catch (e) { /* ask */ }
      const [n, t] = later.split(' ').map(Number); if (n === v.number && Date.now() - t < DAY) return;
      while (document.querySelector('#dlg').open || !SB.store.ready) await new Promise((r) => setTimeout(r, 1000));   // never on top of something else
    }
    return up.show(v);
  };
  up.start = () => {
    try { const done = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); if (done) SB.app.toast(done); } catch (e) { /* nothing to say */ }
    if (/^#\/p\//.test(location.hash)) return;                            // the main window does this
    up.check(); setInterval(up.due, HOUR / 30); document.addEventListener('visibilitychange', up.due); window.addEventListener('online', up.due);
  };
})(window.SB);
