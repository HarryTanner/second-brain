/* Second Brain — the star map: a pannable, zoomable canvas that draws stations and
   tube-style (octilinear) lines, silver on black. It knows nothing about the data model;
   it draws a scene { nodes, edges, glows } and reports clicks, drags and hovers. */
(function (SB) {
  const GRID = 20;
  const FONT = '"Gill Sans","Gill Sans MT","Futura","Avenir Next","Segoe UI",sans-serif';
  const mod = (a, n) => ((a % n) + n) % n;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* Horizontal/vertical run, then a 45° run: the tube-map bend. */
  function octo(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, ax = Math.abs(dx), ay = Math.abs(dy), d = Math.min(ax, ay);
    if (d < 1 || Math.abs(ax - ay) < 1) return [a, b];
    return [a, ax > ay ? { x: a.x + Math.sign(dx) * (ax - d), y: a.y } : { x: a.x, y: a.y + Math.sign(dy) * (ay - d) }, b];
  }

  class StarMap {
    constructor(canvas) {
      this.c = canvas; this.g = canvas.getContext('2d');
      this.cam = { x: 0, y: 0, k: 1 };
      this.scene = { nodes: [], edges: [], glows: [] }; this.byId = new Map();
      this.sel = null; this.hover = null; this.marks = new Set(); this.lit = new Map(); this.on = {};
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      this.stars = Array.from({ length: 520 }, () => ({ x: rnd(), y: rnd(), s: rnd() < 0.08 ? 2 : 1, a: 0.15 + rnd() * 0.6, p: 0.02 + rnd() * 0.1,
        c: rnd() < 0.2 ? '#aecbff' : rnd() < 0.1 ? '#ffd9c2' : '#ffffff' }));
      this._bind();
      new ResizeObserver(() => this.resize()).observe(canvas);
      this.resize();
    }
    resize() {
      const dpr = (this.dpr = window.devicePixelRatio || 1);
      this.w = this.c.clientWidth; this.h = this.c.clientHeight;
      this.c.width = this.w * dpr; this.c.height = this.h * dpr;
      this.draw();
    }
    setScene(scene) { this.scene = scene; this.byId = new Map(scene.nodes.map((n) => [n.id, n])); this.draw(); }
    toScreen(x, y) { return [(x - this.cam.x) * this.cam.k + this.w / 2, (y - this.cam.y) * this.cam.k + this.h / 2]; }
    toWorld(sx, sy) { return [(sx - this.w / 2) / this.cam.k + this.cam.x, (sy - this.h / 2) / this.cam.k + this.cam.y]; }
    radius(n) { return Math.max(n.r * this.cam.k, 2.5); }

    hit(sx, sy) {
      let best = null, bd = 1e9, city = null, block = null;
      const [wx, wy] = this.toWorld(sx, sy);
      for (const n of this.scene.nodes) {
        const [x, y] = this.toScreen(n.x, n.y);
        if (n.shape === 'city') { if (Math.abs(sx - x) < (n._w || 60) / 2 && Math.abs(sy - y) < (n._h || 20) / 2) city = n; continue; }
        const d = Math.hypot(sx - x, sy - y);
        if (d < this.radius(n) + 7 && d < bd) { best = n; bd = d; }
        if (wx > n.x + n.box.x0 && wx < n.x + n.box.x1 && wy > n.y + n.box.y0 && wy < n.y + n.box.y1) block = n;
      }
      return best || block || city;
    }
    zoomAt(sx, sy, f) {
      const [wx, wy] = this.toWorld(sx, sy);
      this.cam.k = clamp(this.cam.k * f, 0.04, 4);
      this.cam.x = wx - (sx - this.w / 2) / this.cam.k; this.cam.y = wy - (sy - this.h / 2) / this.cam.k;
      this.draw(); this.on.view && this.on.view();
    }
    fly(x, y, k) {
      const from = { ...this.cam }, to = { x, y, k: k || this.cam.k }, t0 = performance.now(), id = (this._fly = (this._fly || 0) + 1);
      const step = (t) => {
        if (id !== this._fly) return;
        const u = clamp((t - t0) / 450, 0, 1), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        this.cam = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: Math.exp(Math.log(from.k) + (Math.log(to.k) - Math.log(from.k)) * e) };
        this.draw(); this.on.view && this.on.view();
        if (u < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    fit(animate) {
      const ns = this.scene.nodes;
      if (!ns.length) { this.cam = { x: 0, y: 0, k: 1 }; return this.draw(); }
      const x0 = Math.min(...ns.map((n) => n.x + n.box.x0)), x1 = Math.max(...ns.map((n) => n.x + n.box.x1));
      const y0 = Math.min(...ns.map((n) => n.y + n.box.y0)), y1 = Math.max(...ns.map((n) => n.y + n.box.y1));
      const pad = this.w > 900 ? this.padRight || 0 : 0;   // room for the side panel
      const k = clamp(Math.min((this.w - pad) / (x1 - x0 + 120), this.h / (y1 - y0 + 220)), 0.05, 1.15);
      const cam = { x: (x0 + x1) / 2 + pad / 2 / k, y: (y0 + y1) / 2, k };
      if (animate) this.fly(cam.x, cam.y, cam.k); else { this._fly++; this.cam = cam; this.draw(); this.on.view && this.on.view(); }
    }

    /* Bring a thing into view, with its text, if it is not. */
    show(id) {
      const n = this.byId.get(id); if (!n) return;
      const pad = this.w > 900 ? this.padRight || 0 : 0, [x0, y0] = this.toScreen(n.x + n.box.x0, n.y + n.box.y0), [x1, y1] = this.toScreen(n.x + n.box.x1, n.y + n.box.y1);
      if (x0 > 20 && y0 > 60 && x1 < this.w - pad - 20 && y1 < this.h - 50 && this.cam.k >= 0.45) return;
      const k = Math.max(this.cam.k, 0.8); this.fly(n.x + (n.box.x0 + n.box.x1) / 2 + pad / 2 / k, n.y + (n.box.y0 + n.box.y1) / 2, k);
    }
    /* Ring things in gold for a few seconds. */
    flash(ids) { const until = performance.now() + 5000; for (const id of ids) this.lit.set(id, until); this.draw(); }

    _bind() {
      const c = this.c; let down = null;
      const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      c.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const [sx, sy] = pos(e), n = this.hit(sx, sy);
        down = { sx, sy, id: n && n.id, moved: false, cam: { ...this.cam } };
        if (n) { const [wx, wy] = this.toWorld(sx, sy); down.off = [n.x - wx, n.y - wy]; }
        c.setPointerCapture(e.pointerId); this._fly++;
      });
      c.addEventListener('pointermove', (e) => {
        const [sx, sy] = pos(e);
        if (!down) {
          const n = this.hit(sx, sy);
          if (n !== this.hover) { this.hover = n; c.style.cursor = n ? 'pointer' : 'grab'; this.draw(); }
          this.on.hover && this.on.hover(n, e.clientX, e.clientY);
          return;
        }
        if (!down.moved && Math.hypot(sx - down.sx, sy - down.sy) < 5) return;
        down.moved = true; this.on.hover && this.on.hover(null);
        const n = down.id && this.byId.get(down.id);
        if (n && !n.fixed) {
          const [wx, wy] = this.toWorld(sx, sy);
          const x = Math.round((wx + down.off[0]) / GRID) * GRID, y = Math.round((wy + down.off[1]) / GRID) * GRID;
          if (x !== n.x || y !== n.y) { const dx = x - n.x, dy = y - n.y; n.x = x; n.y = y; this.on.move && this.on.move(n, dx, dy, false); this.draw(); }
        } else {
          c.style.cursor = 'grabbing';
          this.cam.x = down.cam.x - (sx - down.sx) / this.cam.k; this.cam.y = down.cam.y - (sy - down.sy) / this.cam.k;
          this.draw(); this.on.view && this.on.view();
        }
      });
      c.addEventListener('pointerup', (e) => {
        if (!down) return;
        const d = down; down = null; c.style.cursor = 'grab';
        const n = d.id && this.byId.get(d.id);
        if (!d.moved) {
          const now = performance.now(), dbl = n && this._last && this._last.id === n.id && now - this._last.t < 350;
          this._last = n ? { id: n.id, t: now } : null;
          this.on.click && this.on.click(n || null, e);
          if (dbl && this.on.dbl) this.on.dbl(n);
        }
        else if (n && !n.fixed) this.on.move && this.on.move(n, 0, 0, true);
      });
      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        const [sx, sy] = pos(e);
        this.zoomAt(sx, sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
      }, { passive: false });
      c.addEventListener('pointerleave', () => { if (this.hover) { this.hover = null; this.draw(); } this.on.hover && this.on.hover(null); });
    }

    draw() { if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = 0; this._draw(); }); }

    _draw() {
      const g = this.g, { w, h } = this, k = this.cam.k;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.fillStyle = '#04050a'; g.fillRect(0, 0, w, h);
      for (const s of this.stars) {
        g.globalAlpha = s.a; g.fillStyle = s.c;
        g.fillRect(mod(s.x * w - this.cam.x * k * s.p, w), mod(s.y * h - this.cam.y * k * s.p, h), s.s, s.s);
      }
      g.globalAlpha = 1;
      for (const gl of this.scene.glows) {
        const [x, y] = this.toScreen(gl.x, gl.y), r = gl.r * k;
        if (x + r < 0 || x - r > w || y + r < 0 || y - r > h) continue;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, rgba(gl.color, 0.2)); grad.addColorStop(0.45, rgba(gl.color, 0.07)); grad.addColorStop(1, rgba(gl.color, 0));
        g.fillStyle = grad; g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      // District names (cities) sit behind everything, like the names on a street map.
      for (const n of this.scene.nodes) if (n.shape === 'city') this._city(n);

      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const e of this.scene.edges) {
        const a = this.byId.get(e.a), b = this.byId.get(e.b);
        if (!a || !b) continue;
        const pts = (e.straight ? [a, b] : octo(a, b)).map((p) => this.toScreen(p.x, p.y));
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
        if (pts.length === 3) {
          const l1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), l2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
          g.arcTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], Math.min(16 * k, l1 / 2, l2 / 2));
        }
        g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
        g.strokeStyle = e.color; g.lineWidth = Math.max(0.75, (e.width || 2) * clamp(k, 0.45, 1.5));
        g.setLineDash((e.dash || []).map((d) => d * clamp(k, 0.5, 1.5)));
        if (e.glow) { g.shadowColor = e.color; g.shadowBlur = 9; }
        g.stroke(); g.shadowBlur = 0; g.setLineDash([]);
        if (e.label && k > 0.75) {
          const m = pts.length === 3 ? pts[1] : [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
          g.font = 'italic 11px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'bottom';
          g.lineWidth = 3; g.strokeStyle = '#04050a'; g.strokeText(SB.clip(e.label, 44), m[0], m[1] - 5);
          g.fillStyle = 'rgba(207,214,224,.75)'; g.fillText(SB.clip(e.label, 44), m[0], m[1] - 5);
        }
      }
      for (const n of this.scene.nodes) if (n.shape !== 'city') this._node(n);
      for (const [id, until] of this.lit) {
        const n = this.byId.get(id), left = (until - performance.now()) / 5000; if (left <= 0) { this.lit.delete(id); continue; }
        if (!n) continue;
        const [x, y] = this.toScreen(n.x + n.box.x0, n.y + n.box.y0), out = 7 + 10 * Math.max(0, left - 0.9) * 10;
        g.globalAlpha = Math.min(1, left * 2); g.strokeStyle = '#ffd591'; g.lineWidth = 2; g.shadowColor = '#ffd591'; g.shadowBlur = 14;
        g.beginPath(); g.roundRect(x - out, y - out, (n.box.x1 - n.box.x0) * k + 2 * out, (n.box.y1 - n.box.y0) * k + 2 * out, 12); g.stroke(); g.globalAlpha = 1; g.shadowBlur = 0;
      }
      if (this.lit.size && !this._glow) this._glow = setTimeout(() => { this._glow = 0; this.draw(); }, 70);
    }

    _city(n) {
      const g = this.g, k = this.cam.k, [x, y] = this.toScreen(n.x, n.y);
      const size = Math.max(110 * k, 15);
      g.font = `300 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      try { g.letterSpacing = size * 0.18 + 'px'; } catch (e) { /* older browsers */ }
      const sel = this.sel === n.id || this.hover === n;
      g.fillStyle = rgba(n.color, sel ? 0.95 : clamp(1.05 - k * 0.9, 0.2, 0.9));
      g.fillText(n.label, x, y);
      n._w = g.measureText(n.label).width; n._h = size * 1.1;
      try { g.letterSpacing = '0px'; } catch (e) { /* */ }
      this._text(n, sel);
    }

    _node(n) {
      const g = this.g, k = this.cam.k, [x, y] = this.toScreen(n.x, n.y);
      if (x + n.box.x1 * k < -40 || x + n.box.x0 * k > this.w + 40 || y + n.box.y1 * k < -40 || y + n.box.y0 * k > this.h + 40) return;
      const r = this.radius(n), hot = this.hover === n, sel = this.sel === n.id, color = n.color || SB.SILVER;
      g.lineWidth = Math.max(1.5, r * 0.32); g.strokeStyle = SB.SILVER; g.fillStyle = '#04050a';
      g.shadowColor = color; g.shadowBlur = hot || sel ? 22 : 10;
      g.beginPath();
      if (n.shape === 'ring') { g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#eef2f7'; g.stroke(); g.shadowBlur = 0; g.beginPath(); g.arc(x, y, r * 0.36, 0, 7); g.fillStyle = color; g.fill(); }
      else if (n.shape === 'idea') {
        const R = r * 1.55, q = r * 0.42;
        for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? q : R; g[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * rr, y - Math.cos(a) * rr); }
        g.closePath(); g.fillStyle = color; g.fill();
      }
      else if (n.shape === 'list') { g.moveTo(x, y - r * 1.25); g.lineTo(x + r * 1.25, y); g.lineTo(x, y + r * 1.25); g.lineTo(x - r * 1.25, y); g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#04050a'; g.stroke(); }
      else if (n.shape === 'research') { g.roundRect(x - r * 1.3, y - r * 0.9, r * 2.6, r * 1.8, r * 0.3); g.fill(); g.stroke(); g.shadowBlur = 0; g.beginPath(); g.moveTo(x - r * 0.55, y - r * 0.9); g.lineTo(x - r * 0.55, y + r * 0.9); g.lineWidth = 1; g.stroke(); }
      else { g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill(); if (n.hollow) { g.shadowBlur = 0; g.beginPath(); g.arc(x, y, r * 0.45, 0, 7); g.fillStyle = '#04050a'; g.fill(); } }
      g.shadowBlur = 0;

      const ring = (rad, col, dash, lw) => { g.beginPath(); g.arc(x, y, rad, 0, 7); g.setLineDash(dash || []); g.lineWidth = lw || 1.5; g.strokeStyle = col; g.stroke(); g.setLineDash([]); };
      if (n.ai) ring(r * 1.5 + 4, SB.AI_COLOR, [3, 3], 1.5);      // made by an AI
      if (this.marks.has(n.id)) ring(r * 1.5 + 8, '#ffd591', null, 2);
      if (sel) ring(r * 1.5 + 8, '#ffffff', null, 1.25);

      this._text(n, hot || sel);
    }

    /* The whole text, at map scale, on a dark ground so that lines never run through the words. */
    _text(n, bright) {
      const b = n.block, g = this.g, k = this.cam.k;
      if (!b || !b.lines.length) return;
      const [x, y] = this.toScreen(n.x + n.at.x, n.y + n.at.y);
      if (n.shape !== 'city') { g.fillStyle = 'rgba(4,5,10,.95)'; g.fillRect(x - 4 * k, y - 2 * k, (b.w + 8) * k, (b.h + 4) * k); }
      g.textAlign = n.shape === 'city' ? 'center' : 'left'; g.textBaseline = 'middle';
      const tx = n.shape === 'city' ? x + (b.w / 2) * k : x;
      for (const l of b.lines) { g.font = `${l.weight} ${l.size * k}px ${SB.FONT}`; g.fillStyle = bright ? '#ffffff' : l.color; g.fillText(l.t, tx, y + l.y * k); }
    }
  }
  SB.StarMap = StarMap; SB.GRID = GRID;
})(window.SB);
