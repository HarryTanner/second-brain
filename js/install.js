/* Second Brain — installing an update from the page itself. The new files are fetched and checked in memory first; only then
   is anything written, only the app's own files, and if a file that matters cannot be written the old ones are put back. */
(function (SB) {
  const ins = (SB.install = {}), REPO = 'HarryTanner/second-brain', API = 'https://api.github.com/repos/' + REPO, KEY = 'second-brain-github';
  const APP = '<title>Second Brain</title>', YOURS = /^(sources|notes|questions|connections|hubs|projects|bibliography|cities|nodes|research|lists|backup[^/]*|looking-at\.json|my-instructions\.md|\.git|\.update-[^/]*)(\/|$)/i, NEEDED = /^(index\.html$|js\/|css\/)/, OWN_DIRS = ['js', 'css', 'docs', 'tests'];
  ins.REPO = REPO; ins.ZIP = 'https://github.com/' + REPO + '/archive/refs/heads/main.zip';
  ins.NEW_KEY = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({ name: 'Second Brain updates', description: 'Lets the app look for its own updates. Read only.', target_name: REPO.split('/')[0], expires_in: '366', contents: 'read' });

  /* For a private repository: a GitHub key that can only read this one repository. It is kept in this browser alone, never in the
     folder or the backup, and is sent to api.github.com and nowhere else. Keys that open more than that are refused. */
  ins.key = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
  ins.setKey = (k) => { if (k && !/^github_pat_\w{20,}$/.test(k)) throw new Error('That is not a fine-grained key. It should begin with github_pat_.'); try { if (k) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY); } catch (e) { throw new Error('This browser does not let the page remember the key.'); } };

  const get = async (url, accept, key, signal) => {
    const r = await fetch(url, { signal, cache: 'no-store', credentials: 'omit', headers: { ...(accept && { Accept: accept }), ...(key && { Authorization: 'Bearer ' + key }) } });
    if (!r.ok) throw Object.assign(new Error('GitHub answered ' + r.status), { status: r.status }); return r;
  };
  /* js/version.js as it is on GitHub now. */
  ins.versionText = async () => {
    const key = ins.key();
    if (key) try { return await (await get(API + '/contents/js/version.js', 'application/vnd.github.raw+json', key)).text(); } catch (e) { if (!e.status) throw e; }   // refused: perhaps it is public by now
    return (await get('https://raw.githubusercontent.com/' + REPO + '/main/js/version.js')).text();
  };
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const gitSha = async (bytes) => { const head = new TextEncoder().encode('blob ' + bytes.length + '\0'), all = new Uint8Array(head.length + bytes.length); all.set(head); all.set(bytes, head.length); return hex(await crypto.subtle.digest('SHA-1', all)); };

  /* Every file of the newest version: Map of path -> bytes, each checked against the fingerprint GitHub gives for it. */
  ins.download = async (progress) => {
    let key = ins.key(), commit; const sha = (k) => get(API + '/commits/main', 'application/vnd.github.sha', k).then((r) => r.text());
    try { commit = await sha(key); } catch (e) { if (!key || !e.status) throw e; key = ''; commit = await sha(); }
    commit = commit.trim(); if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('GitHub gave an answer that makes no sense');
    const tree = await (await get(API + '/git/trees/' + commit + '?recursive=1', null, key)).json(); if (tree.truncated) throw new Error('the list of files is incomplete');
    const list = tree.tree.filter((f) => f.type === 'blob' && /^100/.test(f.mode)), files = new Map(), stop = new AbortController(); let n = 0;
    await Promise.all(list.map(async (f) => {
      const r = key ? await get(API + '/git/blobs/' + f.sha, 'application/vnd.github.raw+json', key, stop.signal) : await get('https://raw.githubusercontent.com/' + REPO + '/' + commit + '/' + f.path.split('/').map(encodeURIComponent).join('/'), null, '', stop.signal);
      const bytes = new Uint8Array(await r.arrayBuffer()); if ((await gitSha(bytes)) !== f.sha) throw new Error(f.path + ' did not arrive whole');
      if (stop.signal.aborted) return; files.set(f.path, bytes); progress(++n, list.length);
    })).catch((e) => { stop.abort(); throw e; });                                   // one failed: the others need not go on
    return files;
  };

  /* The same from a ZIP file, as GitHub makes it: everything inside one folder. */
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (b) => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  ins.unzip = async (buffer) => {
    const v = new DataView(buffer), files = new Map(), bad = () => new Error('That is not the ZIP file from GitHub, or it did not arrive whole.');
    try {
      let end = buffer.byteLength - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
      if (end < 0) throw bad();
      let at = v.getUint32(end + 16, true);
      for (let i = v.getUint16(end + 10, true); i > 0; i--) {
        if (v.getUint32(at, true) !== 0x02014b50) throw bad();
        const how = v.getUint16(at + 10, true), sum = v.getUint32(at + 16, true), packed = v.getUint32(at + 20, true), size = v.getUint32(at + 24, true), len = v.getUint16(at + 28, true), mode = v.getUint32(at + 38, true) >>> 16, local = v.getUint32(at + 42, true);
        const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, len)); at += 46 + len + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
        if (name.endsWith('/') || (mode & 0xf000) === 0xa000) continue;                    // a folder, or a link
        if (size > 2e7) throw bad();
        const raw = new Uint8Array(buffer, local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), packed);
        const bytes = how === 0 ? raw.slice() : how === 8 ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : null;
        if (!bytes || bytes.length !== size || crc(bytes) !== sum) throw bad();
        files.set(name.replace(/^[^/]*\//, ''), bytes);
      }
    } catch (e) { throw bad(); }
    return files;
  };

  const text = (b) => new TextDecoder().decode(b);
  /* Are these files a whole, newer version of this app? Gives its number and news. */
  ins.inspect = (files) => {
    const page = files.has('index.html') ? text(files.get('index.html')) : '', v = files.has('js/version.js') && SB.update.parse(text(files.get('js/version.js')));
    if (!v || !page.includes(APP)) throw new Error('That is not Second Brain.');
    for (const m of page.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)) if (!files.has(m[1])) throw new Error('The new version is not complete: ' + m[1] + ' is missing.');
    return v;
  };

  const inDir = async (dir, path, create) => { const p = path.split('/'); for (const n of p.slice(0, -1)) dir = await dir.getDirectoryHandle(n, { create }); return [dir, p[p.length - 1]]; };
  const read = async (dir, path) => { try { const [d, n] = await inDir(dir, path); return new Uint8Array(await (await (await d.getFileHandle(n)).getFile()).arrayBuffer()); } catch (e) { if (e.name === 'NotFoundError') return null; throw e; } };
  const write = async (dir, path, bytes) => { const [d, n] = await inDir(dir, path, true), w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(bytes); await w.close(); };
  const drop = async (dir, path) => { const [d, n] = await inDir(dir, path); await d.removeEntry(n); };
  const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);

  /* Why the app cannot be updated in this folder, or null. */
  ins.unfit = async (dir) => {
    const page = await read(dir, 'index.html'), v = await read(dir, 'js/version.js');
    if (!page || !v || !text(page).includes(APP)) return 'The app is not in “' + dir.name + '”: choose the folder that holds index.html.';
    if ((SB.update.parse(text(v)) || {}).number !== SB.version.number) return 'The copy of the app in “' + dir.name + '” is not the one that is open: choose the folder this page is in.';
    try { await dir.getDirectoryHandle('.git'); return 'That folder is managed by git. Use: git pull'; } catch (e) { return null; }
  };
  /* Write them. Returns the names of lesser files, such as notes for the AI, that the browser would not write. */
  ins.apply = async (dir, files, progress) => {
    const v = ins.inspect(files); if (v.number <= SB.version.number) throw new Error('Version ' + v.number + ' is not newer than the one you have.');
    const no = await ins.unfit(dir); if (no) throw new Error(no);
    const names = [...files.keys()].filter((n) => !YOURS.test(n) && !n.split('/').some((x) => !x || x === '.' || x === '..' || /[\\:]/.test(x)));
    const rank = (n) => (n === 'js/version.js' ? 2 : n === 'index.html' ? 1 : 0); names.sort((a, b) => rank(a) - rank(b));   // the number last: until then the update is offered again
    const backup = await read(dir, 'backup.json'); if (backup) await write(dir, 'backup-before-update.json', backup);
    const old = new Map(); for (const n of names) old.set(n, await read(dir, n).catch(() => null));
    const done = [], skipped = []; let i = 0;
    try {
      for (const n of names) {
        progress(++i, names.length); if (same(old.get(n), files.get(n))) continue;
        try { done.push(n); await write(dir, n, files.get(n)); if (!same(await read(dir, n), files.get(n))) throw new Error(n + ' was not written whole'); } catch (e) { if (NEEDED.test(n)) throw e; done.pop(); skipped.push(n); if (old.get(n)) await write(dir, n, old.get(n)).catch(() => {}); }
      }
    } catch (e) {
      const lost = []; for (const n of done) try { if (old.get(n)) await write(dir, n, old.get(n)); else await drop(dir, n); } catch (x) { if (x.name !== 'NotFoundError') lost.push(n); }
      throw new Error(lost.length ? 'The update stopped, and these files could not be put back: ' + lost.join(', ') + '. Your notes are safe; use the Terminal command below.' : 'The update did not work, so the old version was put back (' + e.message + ').');
    }
    for (const d of OWN_DIRS) try { const h = await dir.getDirectoryHandle(d); for await (const [n, f] of h.entries()) if (f.kind === 'file' && !files.has(d + '/' + n)) await h.removeEntry(n); } catch (e) { /* a leftover file does no harm */ }
    return skipped;
  };
})(window.SB);
