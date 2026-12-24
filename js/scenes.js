/* Second Brain — turns the graph into what the map draws.
   Universe: every City, its Questions, Ideas and Lists, and the lines between them.
   Inside a Question/Idea: its Research lines, Notes (stations) and Babylonian Lists (coloured lines). */
(function (SB) {
  const S = () => SB.state;
  const show = (e) => S().showAI || !SB.isAI(e);
  const KIND_COLOR = { quote: '#ffe2b0', fact: '#b9d4ff', observation: '#e4e9f0' };

  SB.universeScene = () => {
    const nodes = [], edges = [], glows = [], seen = new Set();
    for (const c of SB.all('city')) {
      const color = SB.cityColor(c);
      glows.push({ x: c.x, y: c.y, r: 620, color }, { x: c.x + 190, y: c.y - 130, r: 330, color: SB.PALETTE[((c.hue || 0) + 3) % SB.PALETTE.length] });
      nodes.push({ id: c.id, x: c.x, y: c.y, r: 20, shape: 'city', label: (c.title || 'Untitled').toUpperCase(), color, ent: c });
      seen.add(c.id);
    }
    const members = new Map();
    for (const q of [...SB.all('question'), ...SB.all('idea')]) {
      if (!show(q)) continue;
      const m = SB.membersOf(q); members.set(q.id, m);
      const bits = [m.notes.length && m.notes.length + ' notes', m.lists.length && m.lists.length + ' lists'].filter(Boolean).join(' · ');
      nodes.push({ id: q.id, x: q.x || 0, y: q.y || 0, r: q.type === 'question' ? 11 : 8, shape: q.type === 'question' ? 'ring' : 'idea',
        label: q.title, sub: bits, color: SB.cityColor(SB.get(q.city)), minK: 0.32, ai: SB.isAI(q), ent: q, tip: q.body });
      seen.add(q.id);
    }
    for (const l of SB.all('list')) {
      if (!show(l) || l.x == null) continue;
      nodes.push({ id: l.id, x: l.x, y: l.y, r: 7, shape: 'list', label: l.title, color: SB.listColor(l), minK: 0.5, dim: true, ai: SB.isAI(l), ent: l, tip: l.body });
      seen.add(l.id);
    }
    // Free-standing notes and sources: anything given a place on the main map.
    for (const n of SB.all('note')) {
      if (!show(n) || n.x == null) continue;
      nodes.push({ id: n.id, x: n.x, y: n.y, r: 5.5, shape: 'note', label: n.body, max: 40, minK: 0.55, dim: true, hollow: n.kind === 'quote', color: KIND_COLOR[n.kind] || KIND_COLOR.observation, ai: SB.isAI(n), ent: n,
        tip: n.body + (n.source ? '\n' + SB.citeMark(n.source, n.locator) : '') });
      seen.add(n.id);
    }
    for (const r of SB.all('research')) {
      if (!show(r) || r.x == null) continue;
      nodes.push({ id: r.id, x: r.x, y: r.y, r: 8, shape: 'research', label: SB.title(r), minK: 0.5, dim: true, ai: SB.isAI(r), ent: r });
      seen.add(r.id);
      for (const id of r.questions || []) if (seen.has(id)) edges.push({ a: r.id, b: id, color: 'rgba(207,214,224,.55)', width: 2 });
    }
    for (const n of SB.all('note')) if (seen.has(n.id) && seen.has(n.research)) edges.push({ a: n.research, b: n.id, color: '#aab6c8', width: 2.5 });
    for (const l of SB.all('list')) if (seen.has(l.id)) for (const id of l.items || []) if (seen.has(id) && SB.get(id).type === 'note') edges.push({ a: l.id, b: id, color: SB.listColor(l), width: 2, glow: true });
    const linked = new Set();
    for (const c of SB.all('connection')) {
      if (!seen.has(c.from) || !seen.has(c.to) || !show(c)) continue;
      const a = SB.get(c.from), b = SB.get(c.to);
      linked.add([c.from, c.to].sort().join('|'));
      const inter = a.city && b.city && a.city !== b.city;
      const toList = a.type === 'list' || b.type === 'list';
      edges.push(inter ? { a: a.id, b: b.id, color: '#ffffff', width: 1.6, dash: [1, 7], glow: true, straight: true, label: c.body }
        : { a: a.id, b: b.id, color: toList ? SB.listColor(a.type === 'list' ? a : b) : SB.SILVER, width: toList ? 2 : 3.5, label: c.body });
    }
    for (const l of SB.all('list')) for (const id of l.items || []) if (seen.has(l.id) && seen.has(id) && SB.get(id).type === 'list') edges.push({ a: l.id, b: id, color: SB.listColor(l), width: 4, glow: true });
    // Questions that share observations are joined by a faint thread, even if you never linked them.
    const qs = [...members.keys()];
    for (let i = 0; i < qs.length; i++) for (let j = i + 1; j < qs.length; j++) {
      if (linked.has([qs[i], qs[j]].sort().join('|'))) continue;
      let n = 0; for (const x of members.get(qs[i]).notes) if (members.get(qs[j]).ids.has(x.id)) n++;
      if (n) edges.push({ a: qs[i], b: qs[j], color: 'rgba(207,214,224,.4)', width: 1, dash: [3, 7], straight: true, label: n + ' shared observation' + (n > 1 ? 's' : '') });
    }
    return { nodes, edges, glows };
  };

  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];

  SB.innerScene = (q) => {
    const m = SB.membersOf(q), L = q.layout || {}, pos = new Map();
    const put = (id, x, y) => { if (!pos.has(id)) pos.set(id, L[id] ? { x: L[id][0], y: L[id][1] } : { x, y }); };
    put(q.id, 0, 0);
    // Research runs downward in parallel lines; Lists sit above; linked Questions along the top.
    const col = (i, n, gap) => (i - (n - 1) / 2) * gap;
    m.research.forEach((r, i) => {
      const x = col(i, m.research.length, 340);
      put(r.id, x, 180);
      SB.notesOf(r).forEach((n, j) => put(n.id, x, 180 + 80 * (j + 1)));
    });
    m.lists.forEach((l, i) => {
      const x = col(i, m.lists.length, 320) + 40;
      put(l.id, x, -200);
      let j = 0;
      for (const id of l.items || []) if (m.ids.has(id) && !pos.has(id) && SB.get(id).type === 'note') put(id, x, -200 - 80 * ++j);
    });
    const left = col(0, Math.max(1, m.research.length), 340) - 340;
    let loose = 0;
    for (const n of m.notes) if (!pos.has(n.id)) put(n.id, left, 180 + 80 * loose++);
    let far = 0;
    for (const e of m.exits) {
      const src = pos.get(m.via.get(e.id));   // a question that springs from a note sits beside that note
      if (src) put(e.id, src.x - 80, src.y + 40); else { put(e.id, col(0, 1, 0) - 640 - Math.floor(far / 2) * 360, -60 - (far % 2) * 80); far++; }
    }

    const nodes = [], edges = [], vis = new Set();
    const city = SB.get(q.city), color = SB.cityColor(city);
    const node = (e, o) => { if (!show(e) && e !== q) return; vis.add(e.id); nodes.push({ id: e.id, ...pos.get(e.id), ai: SB.isAI(e), ent: e, ...o }); };
    node(q, { r: 16, shape: q.type === 'question' ? 'ring' : 'idea', label: q.title, color, big: true, max: 80, fixedLabel: 'above' });
    for (const r of m.research) {
      const src = SB.db.sources.get(r.source);
      node(r, { r: 9, shape: 'research', label: SB.title(r), sub: src ? SB.clip(src.title, 44) : 'source not in bibliography', minK: 0.4, tip: src && src.title });
    }
    for (const n of m.notes) {
      node(n, { r: 5.5, shape: 'note', label: n.body, max: 34, minK: 0.8, dim: true, hollow: n.kind === 'quote', color: KIND_COLOR[n.kind] || KIND_COLOR.observation,
        tip: n.body + (n.source ? '\n' + SB.citeMark(n.source, n.locator) : '') });
    }
    for (const l of m.lists) node(l, { r: 8, shape: 'list', label: l.title, color: SB.listColor(l), minK: 0.4, tip: l.body });
    for (const e of m.exits) node(e, { r: 9, shape: e.type === 'question' ? 'ring' : 'idea', label: e.title, color: SB.cityColor(SB.get(e.city)), minK: 0.4, exit: true, sub: e.city !== q.city && SB.get(e.city) ? '→ ' + SB.get(e.city).title : '→ open' });

    const glows = [{ x: 0, y: 0, r: 700, color }];
    // Research: a silver line from the centre through the source and along its notes.
    for (const r of m.research) {
      if (!vis.has(r.id)) continue;
      edges.push({ a: q.id, b: r.id, color: 'rgba(207,214,224,.55)', width: 2 });
      let prev = r.id;
      for (const n of SB.notesOf(r)) if (vis.has(n.id)) { edges.push({ a: prev, b: n.id, color: '#aab6c8', width: 3 }); prev = n.id; }
    }
    // Babylonian Lists: a coloured line through their items, in order.
    for (const l of m.lists) {
      if (!vis.has(l.id)) continue;
      let prev = l.id; const c = SB.listColor(l);
      for (const id of l.items || []) if (vis.has(id)) { edges.push({ a: prev, b: id, color: c, width: prev === l.id ? 2 : 4.5, glow: true }); prev = id; }
    }
    for (const c of SB.all('connection')) {
      if (!vis.has(c.from) || !vis.has(c.to) || !show(c)) continue;
      const o = c.from === q.id ? SB.get(c.to) : c.to === q.id ? SB.get(c.from) : null;
      if (o && o.type === 'list') edges.push({ a: q.id, b: o.id, color: SB.listColor(o), width: 2, label: c.body });
      else if (o && SB.isNode(o)) edges.push({ a: q.id, b: o.id, color: SB.SILVER, width: 3.5, label: c.body });
      else if (SB.isNode(SB.get(c.from)) || SB.isNode(SB.get(c.to))) edges.push({ a: c.from, b: c.to, color: 'rgba(238,242,247,.8)', width: 2, label: c.body });  // a new line of inquiry
      else edges.push({ a: c.from, b: c.to, color: 'rgba(207,214,224,.6)', width: 1.25, dash: [2, 5], label: c.body });
    }
    return { nodes, edges, glows };
  };
})(window.SB);
