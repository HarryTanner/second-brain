/* Second Brain — turns the graph into what the map draws. One flat map:
   items are stations, a connection is a diamond with a line to each thing it joins,
   a citation is a fine dotted thread to its source, a hub is a name and a glow. */
(function (SB) {
  const KIND = { quote: '#ffe2b0', fact: '#b9d4ff' };
  SB.scene = () => {
    const S = SB.state, focus = SB.get(S.focus);
    let vis = null; const here = SB.space ? new Set((SB.get(SB.space) || {}).members) : null;
    if (focus) { vis = SB.neighbours(focus.id); S.extra.forEach((id) => vis.add(id)); if (S.sel) vis.add(S.sel); if (S.pick) vis.add(S.pick); }
    const ok = (e) => SB.at(e) && (!here || here.has(e.id)) && (S.showAI || !SB.isAI(e)) && (!vis || vis.has(e.id));
    const nodes = [], edges = [], glows = [], seen = new Set();
    const node = (e, o) => { seen.add(e.id); const at = SB.at(e); nodes.push({ id: e.id, x: at.x, y: at.y, ai: SB.isAI(e), ent: e, r: SB.radiusOf(e), block: SB.blockOf(e), at: SB.textAt(e), box: SB.boxOf(e), tip: e.type === 'hub' ? '' : SB.blockOf(e).lines.map((l) => l.t).join(' '), ...o }); };

    for (const h of SB.all('hub')) {
      const at = SB.at(h); if (!at || (here && !here.has(h.id)) || (focus && focus !== h) || (!S.showAI && SB.isAI(h))) continue;
      const color = SB.color(h);
      glows.push({ x: at.x, y: at.y, r: 620, color }, { x: at.x + 190, y: at.y - 130, r: 330, color: SB.PALETTE[((h.hue || 0) + 3) % SB.PALETTE.length] });
      node(h, { shape: 'city', label: (h.title || 'Untitled').toUpperCase(), color });
    }
    for (const q of SB.all('question')) if (ok(q)) node(q, { shape: 'ring', color: SB.color(q) });
    for (const n of SB.all('note')) if (ok(n)) node(n, { shape: 'note', hollow: n.kind === 'quote', color: KIND[n.kind] || '#e4e9f0' });
    for (const s of SB.all('source')) if (ok(s)) node(s, { shape: 'research' });
    for (const c of SB.all('connection')) if (ok(c)) node(c, { shape: 'list', color: SB.color(c) });

    for (const c of SB.all('connection')) {
      if (!seen.has(c.id)) continue;
      for (const id of c.members || []) if (seen.has(id)) edges.push(c.title ? { a: c.id, b: id, color: SB.color(c), width: 3.5, glow: true } : { a: c.id, b: id, color: SB.SILVER, width: 3 });
    }
    for (const e of SB.db.ents.values()) {
      if (!seen.has(e.id)) continue;
      for (const c of SB.citesOf(e)) { const s = SB.sourceEnt(c.key); if (s && seen.has(s.id)) edges.push({ a: e.id, b: s.id, color: 'rgba(255,213,145,.5)', width: 1.2, dash: [2, 5], straight: true }); }
    }
    return { nodes, edges, glows };
  };
})(window.SB);
