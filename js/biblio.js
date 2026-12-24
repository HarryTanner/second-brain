/* Second Brain — bibliography: reads Zotero exports (CSL JSON, BibTeX / Better BibTeX). */
(function (SB) {
  const bib = (SB.bib = { files: [], linked: new Set() });   // linked: the files Zotero keeps up to date (zotero.js)
  const TYPES = { article: 'article-journal', book: 'book', incollection: 'chapter', inbook: 'chapter', inproceedings: 'paper-conference',
    conference: 'paper-conference', phdthesis: 'thesis', mastersthesis: 'thesis', thesis: 'thesis', techreport: 'report', report: 'report',
    online: 'webpage', misc: 'document', unpublished: 'manuscript', movie: 'motion_picture', video: 'motion_picture' };

  function names(s) {
    return String(s || '').split(/\s+and\s+/i).filter(Boolean).map((n) => {
      n = n.trim();
      if (n.includes(',')) { const [family, given] = n.split(/\s*,\s*/); return { family, given }; }
      const parts = n.split(/\s+/);
      return parts.length === 1 ? { literal: n } : { family: parts.pop(), given: parts.join(' ') };
    });
  }

  bib.parseBibtex = (txt) => {
    const out = [], n = txt.length;
    let i = 0;
    while ((i = txt.indexOf('@', i)) >= 0) {
      const m = /^@(\w+)\s*[{(]\s*/.exec(txt.slice(i, i + 80));
      if (!m) { i++; continue; }
      const type = m[1].toLowerCase();
      i += m[0].length;
      if (['comment', 'preamble', 'string'].includes(type)) continue;
      let j = i;
      while (j < n && txt[j] !== ',' && txt[j] !== '}') j++;
      const key = txt.slice(i, j).trim(), f = {};
      i = j + 1;
      while (i < n) {
        while (i < n && /[\s,]/.test(txt[i])) i++;
        if (txt[i] === '}' || txt[i] === ')') { i++; break; }
        const fm = /^([\w-]+)\s*=\s*/.exec(txt.slice(i, i + 120));
        if (!fm) break;
        i += fm[0].length;
        let val = '';
        if (txt[i] === '{') {
          const s = i; let depth = 0;
          do { if (txt[i] === '{') depth++; else if (txt[i] === '}') depth--; i++; } while (i < n && depth > 0);
          val = txt.slice(s + 1, i - 1);
        } else if (txt[i] === '"') {
          const s = ++i; let depth = 0;
          while (i < n && (txt[i] !== '"' || depth > 0)) { if (txt[i] === '{') depth++; else if (txt[i] === '}') depth--; i++; }
          val = txt.slice(s, i); i++;
        } else { const s = i; while (i < n && !/[,}\s]/.test(txt[i])) i++; val = txt.slice(s, i); }
        f[fm[1].toLowerCase()] = val.replace(/[{}]/g, '').replace(/\\([&%$#_])/g, '$1').replace(/---?/g, '–').replace(/\s+/g, ' ').trim();
      }
      const year = f.year || (f.date || '').slice(0, 4);
      const csl = { id: key, 'citation-key': key, type: TYPES[type] || 'document', title: f.title, author: names(f.author), editor: names(f.editor),
        'container-title': f.journal || f.journaltitle || f.booktitle, publisher: f.publisher || f.institution || f.school,
        'publisher-place': f.address || f.location, volume: f.volume, issue: f.number, page: f.pages, URL: f.url, DOI: f.doi };
      if (year) csl.issued = { 'date-parts': [[Number(year) || year]] };
      for (const k in csl) if (csl[k] == null || (Array.isArray(csl[k]) && !csl[k].length)) delete csl[k];
      out.push(csl);
    }
    return out;
  };

  bib.year = (s) => {
    const d = s.issued || {};
    if (d['date-parts'] && d['date-parts'][0] && d['date-parts'][0][0]) return String(d['date-parts'][0][0]);
    const m = /\d{4}/.exec(d.raw || d.literal || '');
    return m ? m[0] : 'n.d.';
  };
  const people = (s) => (s.author && s.author.length ? s.author : s.editor && s.editor.length ? s.editor : s.director || s.translator || s.contributor || []);
  const fam = (p) => p.family || p.literal || p.given || '';

  /* "Goody 1977" */
  bib.short = (s) => {
    if (!s) return 'Unknown source';
    const p = people(s);
    const who = !p.length ? SB.clip(s.title || 'Untitled', 24) : p.length === 1 ? fam(p[0]) : p.length === 2 ? fam(p[0]) + ' & ' + fam(p[1]) : fam(p[0]) + ' et al.';
    return who + ' ' + bib.year(s);
  };
  /* Parts of a full reference, for display. */
  bib.full = (s) => {
    const p = people(s).map((a, i) => (a.literal ? a.literal : i === 0 ? [a.family, a.given].filter(Boolean).join(', ') : [a.given, a.family].filter(Boolean).join(' ')));
    const authors = p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p[p.length - 1] : p[0] || '';
    const tail = [];
    const eds = s.author && s.author.length && s.editor && s.editor.length ? s.editor.map((a) => a.literal || [a.given, a.family].filter(Boolean).join(' ')) : [];
    if (eds.length) tail.push('Edited by ' + (eds.length > 1 ? eds.slice(0, -1).join(', ') + ' and ' + eds[eds.length - 1] : eds[0]));
    if (s['container-title']) tail.unshift(s['container-title'] + (s.volume ? ' ' + s.volume : '') + (s.issue ? ' (' + s.issue + ')' : '') + (s.page ? ': ' + s.page : ''));
    if (s.publisher) tail.push((s['publisher-place'] ? s['publisher-place'] + ': ' : '') + s.publisher);
    return { authors, year: bib.year(s), title: s.title || 'Untitled', tail: tail.join('. ') };
  };
  /* zotero://select link when the export carries a Zotero item URI. */
  bib.zoteroLink = (s) => {
    const m = /zotero\.org\/(users|groups)\/(\d+)\/items\/([A-Z0-9]{8})/.exec(String(s.id || '') + ' ' + String(s._uri || ''));
    return m ? (m[1] === 'groups' ? 'zotero://select/groups/' + m[2] + '/items/' + m[3] : 'zotero://select/library/items/' + m[3]) : bib.linked.has(s._file) && s['citation-key'] && s.id === s['citation-key'] ? 'zotero://select/items/@' + encodeURIComponent(s.id) : null;   // the last kind is Better BibTeX's
  };

  /* Citation key: Better BibTeX's when present, otherwise a stable author-year-word key. */
  bib.keyFor = (s, taken) => {
    let key = s['citation-key'] || s['citation-label'];
    if (!key && typeof s.id === 'string' && /^[\w:.-]+$/.test(s.id) && !/^\d+$/.test(s.id)) key = s.id;
    if (!key) {
      const p = people(s)[0];
      const word = (String(s.title || '').toLowerCase().match(/[a-z0-9]{4,}/) || [''])[0];
      key = ((p ? fam(p) : 'anon') + bib.year(s).replace('n.d.', '') + word).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
    }
    let k = key, n = 1;
    while (taken && taken.has(k)) k = key + String.fromCharCode(96 + ++n);
    return k;
  };

  bib.parseFile = (name, text) => {
    if (/\.json$/i.test(name) || (!/\.bib(tex)?$/i.test(name) && /^\s*[\[{]/.test(text))) { const j = JSON.parse(text.replace(/^\uFEFF/, '')); return (Array.isArray(j) ? j : j.items || []).filter((x) => x && typeof x === 'object'); }
    return bib.parseBibtex(text);
  };

  bib.texts = new Map();                                             // file name -> its text
  bib.put = (name, text) => { bib.texts.set(name, text); bib.load(); SB.commitSoon(); };
  bib.drop = (name) => { bib.texts.delete(name); bib.load(); SB.commitSoon(); };
  /* Rebuild SB.db.sources from every file in bibliography/. */
  bib.load = () => {
    const sources = SB.db.sources;
    sources.clear(); bib.files = [];
    const files = [...bib.texts].map(([name, text]) => ({ name, text })).sort((a, b) => bib.linked.has(b.name) - bib.linked.has(a.name) || a.name.localeCompare(b.name));   // Zotero's own come first
    for (const f of files) {
      let items = [];
      try { items = bib.parseFile(f.name, f.text); } catch (e) { console.warn('Could not read bibliography file', f.name, e); }
      const rec = { name: f.name, total: items.length, used: 0 }; bib.files.push(rec);
      for (const [at, s] of items.entries()) {
        const base = bib.keyFor(s), prev = sources.get(base);
        if (prev && (s['citation-key'] || prev.title === s.title)) continue; // the same source, already loaded from another file
        const key = prev ? bib.keyFor(s, sources) : base;
        s._key = key; s._file = f.name; s._at = at;
        sources.set(key, s); rec.used++;
      }
    }
  };

  bib.LOCAL = 'second-brain.json';
  /* Add sources made or pasted here; returns the citation key of the first. */
  bib.addManual = (items) => {
    const cur = bib.texts.get(bib.LOCAL);
    const list = cur ? JSON.parse(cur) : [], taken = new Map(SB.db.sources), keys = [];
    for (const csl of items) {
      const key = bib.keyFor(csl, taken);
      csl['citation-key'] = key; csl.id = key; taken.set(key, csl); keys.push(key);
      list.push(csl);
    }
    bib.put(bib.LOCAL, JSON.stringify(list, null, 2));
    return keys[0];
  };
  bib.names = names;
})(window.SB);
