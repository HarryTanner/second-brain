/* Second Brain — shared helpers and the Markdown file format. */
window.SB = window.SB || {};
(function (SB) {
  SB.PALETTE = ['#8fb8ff', '#c9a0ff', '#ff9fd6', '#7fe9e0', '#ffd591', '#ff9f85', '#a4f5b5', '#9aa8ff'];
  SB.SILVER = '#cfd6e0';
  SB.AI_COLOR = '#5ef2ff';

  const PREFIX = { source: 's', note: 'n', question: 'q', connection: 'x', hub: 'h', project: 'p' };
  SB.uid = (type) => (PREFIX[type] || 'e') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  SB.hash = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
  SB.clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  /* Tiny DOM builder: h('div', {class:'x', onclick: fn}, child, 'text') */
  SB.h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k in el) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(9)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
    return el;
  };

  /* ---- Front matter: `key: value` lines, value is a bare string or JSON (valid YAML either way) ---- */
  function parseVal(v) {
    if (/^["\[{]/.test(v) || /^(-?\d+(\.\d+)?|true|false|null)$/.test(v)) {
      try { return JSON.parse(v); } catch (e) { /* fall through to raw string */ }
    }
    return v;
  }
  function fmtVal(v) {
    if (typeof v !== 'string') return JSON.stringify(v);
    const bare = /^[A-Za-z][^:#\n"]*$/.test(v) && v === v.trim() && !/^(true|false|null|yes|no|on|off)$/i.test(v);
    return bare ? v : JSON.stringify(v);
  }
  SB.parseDoc = (text) => {
    const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?([\s\S]*)$/.exec(text);
    if (!m) return { meta: {}, body: text.trim() };
    const meta = {};
    for (const line of m[1].split(/\r?\n/)) {
      const i = line.indexOf(':');
      if (i < 1 || /^\s*#/.test(line)) continue;
      meta[line.slice(0, i).trim()] = parseVal(line.slice(i + 1).trim());
    }
    return { meta, body: m[2].trim() };
  };

  /* ---- Citations: Zotero / pandoc markup written inline, e.g. [@goody1977, p. 81] or [@a, p. 2; @b] ---- */
  const CITE = /\[([^\[\]]*@[^\[\]]+)\]/g;
  SB.citeMark = (key, locator) => '[@' + key + (locator ? ', ' + locator : '') + ']';
  SB.cites = (text) => {
    const out = [];
    for (const m of String(text || '').matchAll(CITE)) for (const part of m[1].split(';')) {
      const c = /@([\w:.#$%&+?<>~\/-]*[\w])\s*(?:,\s*(.+))?$/.exec(part.trim());
      if (c) out.push({ key: c[1], locator: (c[2] || '').trim() });
    }
    return out;
  };
  /* The same text with citation keys replaced: to is a Map from old key to new. */
  SB.recite = (text, to) => String(text).replace(CITE, (m) => m.replace(/@([\w:.#$%&+?<>~\/-]*[\w])/g, (a, k) => (to.has(k) ? '@' + to.get(k) : a)));
  /* Text without its citation marks, for labels. */
  SB.plain = (text) => String(text || '').replace(CITE, '').replace(/\s+/g, ' ').replace(/\s([.,;:])/g, '$1').trim();

  /* Entity -> Markdown file text */
  SB.serialize = (ent) => {
    const keys = ['id', 'type', 'title', ...Object.keys(ent).filter((k) => !['id', 'type', 'title', 'body'].includes(k) && k[0] !== '_')];
    const lines = [];
    for (const k of keys) {
      const v = ent[k];
      if (v == null || v === '') continue;
      lines.push(k + ': ' + fmtVal(v));
    }
    return '---\n' + lines.join('\n') + '\n---\n\n' + (ent.body || '').trim() + '\n';
  };

  /* Markdown file text -> entity */
  SB.deserialize = (text, fallbackId) => {
    const { meta, body } = SB.parseDoc(text);
    const ent = { ...meta, body };
    if (!ent.id) ent.id = fallbackId;
    if (typeof ent.members === 'string') ent.members = ent.members.match(/[\w-]+/g) || [];   // members: [a, b] without quotes
    return ent;
  };
})(window.SB);
