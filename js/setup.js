/* Second Brain — everything in one folder. Live notes, Zotero and updates all depend on the app, the brain and the AI using
   the same one, so the home screen shows how it should look, and this checks whether it does. */
(function (SB) {
  const { h } = SB, setup = (SB.setup = {}), b = (t) => h('b', {}, t), KEY = 'second-brain-apart';
  const here = () => SB.update.folder(location.href), last = (p) => String(p || '').split(/[\\/]/).filter(Boolean).pop();
  const TREE = [['index.html', 'open this in Chrome or Edge'], ['backup.json', 'your brain, in one file'], ['AI-GUIDE.md'], ['CLAUDE.md'], ['AGENTS.md'], ['README.md'], ['update.sh'], ['update.ps1'],
    ['.claude/', 'hidden on a Mac until you press Cmd+Shift+.'], ['.codex/', 'hidden too'], ['css/'], ['js/'], ['docs/'], ['tests/'], ['bibliography/', 'your sources’ details, and Zotero’s file'],
    ['sources/', 'from here down: your own notes'], ['notes/'], ['questions/'], ['connections/'], ['hubs/']];
  setup.tree = (name) => h('div', { class: 'tree' }, h('div', {}, b((name || last(here()) || 'Second Brain') + '/')), ...TREE.map(([what, why], i) => h('div', {}, h('i', {}, i < TREE.length - 1 ? '├── ' : '└── '), h('span', { class: 'what' }, what), why && h('small', {}, '← ' + why))));

  /* Where the app is, if not directly in the folder that was opened. */
  const holds = async (dir) => { try { return (await (await (await dir.getFileHandle('index.html')).getFile()).text()).includes('<title>Second Brain</title>'); } catch (e) { return false; } };
  setup.look = async () => {
    const root = SB.store.root, r = { fit: true, inside: null, why: '', guide: true };
    if (!root || SB.store.kind !== 'folder') return { ...r, fit: false, browser: true };
    if (!(await holds(root))) {
      r.fit = false;
      for await (const [n, d] of root.entries()) if (d.kind === 'directory' && n[0] !== '.' && (await holds(d))) { r.inside = n; break; }
    } else { r.why = (await SB.install.unfit(root).catch((e) => e.message)) || ''; if (/git/.test(r.why)) r.why = ''; r.fit = !r.why; }
    try { await root.getFileHandle('AI-GUIDE.md'); } catch (e) { r.guide = false; }
    return r;
  };
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m === 1 ? 'a minute ago' : m < 60 ? m + ' minutes ago' : 'at ' + new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };

  setup.guide = async () => {
    let r = await setup.look(); const name = SB.store.name, page = here();
    const btn = (t, onclick, more) => h('button', { type: 'button', onclick, ...more }, t);
    await SB.ui.custom((finish) => {
      const body = h('div', { class: 'aihelp', 'data-setup': '1' });
      const line = (ok, title, text, ...more) => h('div', { class: 'checked ' + (ok ? 'yes' : 'no') }, h('span', { class: 'mark' }, ok ? '✓' : '✗'), h('div', { class: 'grow' }, b(title), h('div', {}, text), ...more));
      const draw = () => {
        const u = SB.update.seen, linked = SB.bib.linked.size, trouble = SB.store.trouble;
        const fix = r.browser ? 'Your brain is kept inside the browser. An AI and Zotero cannot reach it there. Choose Settings → Copy everything to a folder…'
          : r.inside ? 'The app is one level too deep: it is in “' + r.inside + '”, inside “' + name + '”. Close this page, move everything that is in “' + r.inside + '” up into “' + name + '”, and open index.html there.'
          : r.why ? r.why : 'You opened the folder “' + name + '”, but the app is not in it.' + (page ? ' This page is in ' + page + '. Either choose that folder here, or close this page, move the app’s files into “' + name + '”, and open index.html there.' : ' Put the app’s files into it.');
        body.replaceChildren(
          line(r.fit, 'App and brain in one folder', r.fit ? 'Both are in “' + name + '”.' : fix, !r.fit && !r.browser ? h('p', {}, btn('Choose another folder…', () => finish('folder'))) : ''),
          line(r.guide && !r.browser, 'The AI’s instructions', r.guide && !r.browser ? 'AI-GUIDE.md is there. In Claude or ChatGPT, open this same folder: “' + name + '”.' : 'AI-GUIDE.md is not in the folder you opened, so an AI does not know how your notes are written.'),
          line(SB.live.on && !trouble && !r.browser, 'Live notes', trouble || (r.browser ? 'Needs a folder on your computer.' : SB.live.on ? 'AI is on: what is written into “' + name + '” appears here within a second or two.' + (SB.store.looked ? ' Last looked ' + ago(SB.store.looked) + '.' : '') : 'AI is off, so notes written by an AI wait.'), !SB.live.on && !r.browser ? h('p', {}, btn('Turn AI on', () => { SB.app.aiOn(); draw(); })) : ''),
          line(!!u && u.ok, 'Updates', !u ? 'Not checked yet.' : (u.ok ? (u.number > SB.version.number ? 'Version ' + u.number + ' is ready to install.' : 'You have the newest version, ' + SB.version.number + '.') : 'GitHub could not be reached.') + ' Checked ' + ago(u.at) + '. The page looks when you open it and every hour, and tells you.', h('p', {}, btn(u && u.ok && u.number > SB.version.number ? 'Show the update' : 'Check now', () => finish('update')))),
          linked ? line(true, 'Zotero', 'Connected: ' + [...SB.bib.linked].join(', ') + '.') : h('div', { class: 'checked' }, h('span', { class: 'mark' }, '·'), h('div', { class: 'grow' }, b('Zotero'), h('div', {}, 'Not connected. This is optional.'), h('p', {}, btn('Sync with Zotero…', () => finish('zotero'))))),
          h('h3', {}, 'How the folder should look'), h('p', {}, 'All of these directly in one folder, not in a folder inside it:'), setup.tree(r.browser ? null : name));
      };
      draw();
      const apart = h('input', { type: 'checkbox', checked: localStorage.getItem(KEY) === name, onchange: () => { try { localStorage.setItem(KEY, apart.checked ? name : ''); } catch (e) { /* asks again */ } } });
      return h('div', {}, h('h2', {}, 'Folder set-up'), body, h('div', { class: 'row end' }, !r.fit && !r.browser && h('label', { class: 'check grow' }, apart, ' Keep them apart, and do not show this again'), btn('Close', () => finish(null))));
    }).then((go) => { if (go === 'folder') return SB.app.openFolder(); if (go === 'update') return SB.update.check(true); if (go === 'zotero') return SB.zotero.guide(); });
  };
  /* After opening a folder: say so if the app is somewhere else, for then nothing works by itself. */
  setup.check = async () => {
    if (SB.store.kind !== 'folder' || !here()) return;
    let apart = ''; try { apart = localStorage.getItem(KEY); } catch (e) { /* ask */ }
    if (apart === SB.store.name) return;
    const r = await setup.look(); if (r.fit || document.querySelector('#dlg').open) return;
    setup.guide();
  };
  /* The home screen. */
  setup.home = () => {
    const name = last(here());
    document.querySelector('#w-tree').replaceChildren(setup.tree());
    document.querySelector('#w-steps').replaceChildren(
      h('li', {}, 'Keep everything ', b('directly in one folder'), ', as shown here, not one level down in a folder inside it.'),
      h('li', {}, 'Click the button and choose ', b(name ? 'that folder, “' + name + '”' : 'that folder'), ' itself. Let the browser edit files in it.'),
      h('li', {}, 'For live notes, choose ', b('the same top folder'), ' in Claude or ChatGPT too, and press ', b('AI: off'), ' at the top so that it says ', b('AI: on'), '.'),
      h('li', {}, b('Updates'), ' announce themselves: the page looks when you open it and every hour, and offers ', b('Update now'), '.'));
    document.querySelector('#w-where').replaceChildren(...(here() ? ['This page is in ', b(here())] : []));
  };
})(window.SB);
