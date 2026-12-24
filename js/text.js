/* Second Brain — the text on the map. Every note, idea, question and source is written out in full,
   wrapped into a block beside its point. Blocks are measured in map units, so they grow and shrink
   with the zoom, and SB.separate() keeps them from covering one another. */
(function (SB) {
  const FONT = '"Gill Sans","Gill Sans MT","Futura","Avenir Next","Segoe UI",sans-serif';
  const RADIUS = { question: 11, note: 5.5, source: 8, hub: 20 };
  const INK = '#dfe5ee', SOFT = 'rgba(207,214,224,.72)', cache = new Map();
  let g = null;
  SB.FONT = FONT;
  SB.radiusOf = (e) => (e.type === 'connection' ? (e.title ? 7.5 : 4) : RADIUS[e.type] || 6);

  /* Citation marks read as people write them: [@goody1977, p. 81] -> (Goody 1977, p. 81) */
  SB.readable = (text) => String(text || '').replace(/\[([^\[\]]*@[^\[\]]+)\]/g, (m) => {
    const c = SB.cites(m);
    return c.length ? '(' + c.map((x) => (SB.db.sources.has(x.key) ? SB.bib.short(SB.db.sources.get(x.key)) : '@' + x.key) + (x.locator ? ', ' + x.locator : '')).join('; ') + ')' : m;
  }).trim();

  function parts(e) {
    const src = e.type === 'source' && SB.db.sources.get(e.key), out = [];
    const add = (text, size, weight, color) => { text = SB.readable(text); if (text) out.push({ text, size, weight, color }); };
    if (e.type === 'note') add(e.body, 14, 400, INK);
    else if (e.type === 'source') { add(SB.title(e), 14, 600, INK); add(src ? src.title : 'Not in the bibliography', 13, 400, SOFT); add(e.body, 13, 400, SOFT); }
    else if (e.type === 'hub') add(e.body, 16, 400, SOFT);
    else { add(e.title, e.type === 'question' ? 18 : 16, 600, '#ffffff'); add(e.body, 14, 400, INK); }
    return out;
  }
  function wrap(text, width) {
    const lines = [];
    for (const para of text.split(/\r?\n/)) {
      let line = '';
      for (let word of para.split(/\s+/)) {
        while (g.measureText(word).width > width) {          // a long URL or key: break inside the word
          let n = word.length; while (n > 1 && g.measureText(word.slice(0, n)).width > width) n--;
          if (line) { lines.push(line); line = ''; }
          lines.push(word.slice(0, n)); word = word.slice(n);
        }
        const next = line ? line + ' ' + word : word;
        if (line && g.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
      }
      lines.push(line);
    }
    return lines;
  }
  /* { w, h, lines:[{ t, font, color, y }] } in map units, y measured from the top of the block. */
  SB.blockOf = (e) => {
    const ps = parts(e), long = ps.reduce((a, p) => a + p.text.length, 0);
    const width = e.type === 'hub' ? 520 : long > 900 ? 460 : long > 350 ? 360 : 280;   // long texts get wider, not endlessly tall
    const key = width + JSON.stringify(ps);
    if (cache.has(key)) return cache.get(key);
    g = g || document.createElement('canvas').getContext('2d');
    const block = { w: 0, h: 0, lines: [] };
    for (const p of ps) {
      const font = (px) => `${p.weight} ${px}px ${FONT}`, lh = Math.round(p.size * 1.35);
      g.font = font(p.size);
      if (block.h) block.h += 4;
      for (const t of wrap(p.text, width)) { block.w = Math.max(block.w, g.measureText(t).width); block.lines.push({ t, weight: p.weight, size: p.size, color: p.color, y: block.h + lh / 2 }); block.h += lh; }
    }
    if (cache.size > 5000) cache.clear();
    cache.set(key, block);
    return block;
  };
  /* Where the block starts, relative to the point, and the whole area the thing covers. */
  SB.textAt = (e, b = SB.blockOf(e)) => (e.type === 'hub' ? { x: -b.w / 2, y: 70 } : { x: SB.radiusOf(e) * 1.5 + 8, y: b.lines.length ? -b.lines[0].y : 0 });
  SB.boxOf = (e) => {
    const b = SB.blockOf(e), t = SB.textAt(e, b), r = SB.radiusOf(e) * 1.5 + 4;
    if (e.type === 'hub') { const half = Math.max(b.w / 2, String(e.title || '').length * 48, 60); return { x0: -half, y0: -62, x1: half, y1: b.h ? 70 + b.h : 62 }; }
    return { x0: -r, y0: Math.min(-r, t.y), x1: b.w ? t.x + b.w : r, y1: Math.max(r, t.y + b.h) };
  };

  const GAP = 14;
  const hits = (a, ax, ay, b, bx, by) => ax + a.x0 < bx + b.x1 + GAP && ax + a.x1 + GAP > bx + b.x0 && ay + a.y0 < by + b.y1 + GAP && ay + a.y1 + GAP > by + b.y0;
  /* Move whatever is covered to the nearest open space. Hubs, then `keep`, then older things hold their
     place; anything that overlaps nothing does not move. */
  SB.separate = (keep) => {
    const rank = (e) => (e.type === 'hub' ? 0 : e.id === keep ? 1 : 2);
    const all = [...SB.db.ents.values()].filter((e) => SB.at(e))
      .sort((a, b) => rank(a) - rank(b) || String(a.created).localeCompare(String(b.created)) || String(a.id).localeCompare(String(b.id)));
    const placed = [];
    let moved = 0;
    for (const e of all) {
      const box = SB.boxOf(e), free = (x, y) => !placed.some((p) => hits(box, x, y, p.box, p.x, p.y));
      const at = SB.at(e); let { x, y } = at;
      if (rank(e) !== 1 && !free(x, y)) {
        for (let i = 1; i < 40000; i++) {
          const a = i * 2.399963, r = 16 * Math.sqrt(i), px = Math.round(at.x + Math.cos(a) * r), py = Math.round(at.y + Math.sin(a) * r);
          if (free(px, py)) { x = px; y = py; break; }
        }
        SB.move(e, x, y); SB.touch(e); moved++;
      }
      placed.push({ box, x, y });
    }
    return moved;
  };
})(window.SB);
