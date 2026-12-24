/* Second Brain — turns the graph into what the map draws. One flat map:
   items are stations, a connection is a diamond with a line to each thing it joins,
   a citation is a fine dotted thread to its source, a hub is a name and a glow. */
(function (SB) {
  const KIND = { quote: '#ffe2b0', fact: '#b9d4ff' };
  SB.scene = () => {
    const S = SB.state, focus = SB.get(S.focus);
    let vis = null;
    if (focus) { vis = SB.neighbours(focus.id); S.extra.forEach((id) => vis.add(id)); if (S.sel) vis.add(S.sel); if (S.pick) vis.add(S.pick); }
    const ok = (e) => e.x != null && (S.showAI || !SB.isAI(e)) && (!vis || vis.has(e.id));
    const nodes = [], edges = [], glows = [], seen = new Set();
    const node = (e, o) => { seen.add(e.id); nodes.push({ id: e.id, x: e.x, y: e.y, ai: SB.isAI(e), ent: e, ...o }); };

    for (const h of SB.all('hub')) {
      if (h.x == null || (focus && focus !== h) || (!S.showAI && SB.isAI(h))) continue;
      const color = SB.color(h);
      glows.push({ x: h.x, y: h.y, r: 620, color }, { x: h.x + 190, y: h.y - 130, r: 330, color: SB.PALETTE[((h.hue || 0) + 3) % SB.PALETTE.length] });
      node(h, { r: 20, shape: 'city', label: (h.title || 'Untitled').toUpperCase(), color });
    }
    for (const q of SB.all('question')) if (ok(q)) node(q, { r: 11, shape: 'ring', label: q.title, color: SB.color(q), minK: 0.3, tip: q.body, big: focus === q });
    for (const n of SB.all('note')) if (ok(n)) node(n, { r: 5.5, shape: 'note', label: SB.plain(n.body), max: 38, minK: 0.6, dim: true, hollow: n.kind === 'quote', color: KIND[n.kind] || '#e4e9f0', tip: n.body });
    for (const s of SB.all('source')) if (ok(s)) { const src = SB.db.sources.get(s.key); node(s, { r: 8, shape: 'research', label: SB.title(s), sub: src ? SB.clip(src.title, 40) : 'not in the bibliography', minK: 0.45, dim: true, tip: src && src.title }); }
    for (const c of SB.all('connection')) if (ok(c)) node(c, { r: c.title ? 7.5 : 4, shape: 'list', label: c.title, color: SB.color(c), minK: 0.4, tip: c.body, big: focus === c });

    for (const c of SB.all('connection')) {
      if (!seen.has(c.id)) continue;
      for (const id of c.members || []) if (seen.has(id)) edges.push(c.title ? { a: c.id, b: id, color: SB.color(c), width: 3.5, glow: true } : { a: c.id, b: id, color: SB.SILVER, width: 3 });
    }
    for (const e of SB.db.ents.values()) {
      if (!seen.has(e.id)) continue;
      for (const c of SB.citesOf(e)) { const s = SB.sourceEnt(c.key); if (s && seen.has(s.id)) edges.push({ a: e.id, b: s.id, color: 'rgba(255,213,145,.5)', width: 1.2, dash: [2, 5], label: c.locator, straight: true }); }
    }
    return { nodes, edges, glows };
  };
})(window.SB);
