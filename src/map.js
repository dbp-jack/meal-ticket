/* map.js: 길 자료(ROADS) 위에 핀을 올리는 지도. 단위는 m, 캠퍼스가 0,0 */
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const toXY = p => [(p.lon - DATA.campus.lon) * 88352, -(p.lat - DATA.campus.lat) * 110990];
const toLL = ([x, y]) => ({ lat: DATA.campus.lat - y / 110990, lon: DATA.campus.lon + x / 88352 });
const DROP = 'M20 48S37 31.5 37 19A17 17 0 1 0 3 19c0 12.5 17 29 17 29z';
const tintOf = art => ((Food.ART[art] || Food.ART.plate)[0]).split(',')[0];
const road = k => ROADS[k].split('|').map(p => 'M' + p.trim().split(' ').join('L')).join('');
const meets = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const cross = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const place = (el, x, y) => { el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };

class TicketMap {
  constructor(host, opt = {}) {
    this.o = opt; this.P = new Map(); this.v = { x: 0, y: 0, s: 0.5 };
    const line = (k, c, w, more = '') => `<path d="${road(k)}" stroke="${c}" stroke-width="${w}" ${more}/>`;
    host.innerHTML = `<div class="lm ${opt.still ? 'still' : ''}"><svg class="base" aria-hidden="true"><g><path d="${road('school')}" fill="#F3EEE2"/><g fill="none" stroke-linejoin="round" stroke-linecap="round">${line('minor', '#E3E7E1', 9)}${line('minor', '#fff', 7)}${line('mid', '#DCE2DA', 17)}${line('mid', '#fff', 14.5)}${line('major', '#F1DFAE', 25)}${line('major', '#FFF5D9', 22)}${line('rail', '#BCC5BE', 5)}${line('rail', '#fff', 3, 'stroke-dasharray="14 14"')}</g><circle class="ring" vector-effect="non-scaling-stroke"/><path class="rt" vector-effect="non-scaling-stroke"/></g></svg><div class="ov">${ROADS.labels.map(l => `<span class="rl k${l[4]}">${esc(l[0])}</span>`).join('')}${ROADS.stations.map(s => `<span class="stn">${esc(s[0])}</span>`).join('')}<span class="cir"></span><div class="pins"></div><div class="grps"></div><div class="co"></div></div><a class="att" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap 기여자</a></div>`;
    const q = s => host.querySelector(s);
    this.el = q('.lm'); this.g = q('svg.base>g'); this.ov = q('.ov'); this.box = q('.pins'); this.gb = q('.grps'); this.co = q('.co'); this.cir = q('.cir'); this.ring = q('.ring'); this.rt = q('.rt'); this.att = q('.att');
    this.names = [...host.querySelectorAll('.rl')]; this.stops = [...host.querySelectorAll('.stn')];
    this.gb.addEventListener('click', e => { const b = e.target.closest('.grp'); if (b) this.into(b.ids); });
    if (!opt.still) this.bind();
    new ResizeObserver(() => { if (this.last) this.fit(...this.last, true); else this.draw(); }).observe(this.el);
  }

  /* pins: [{id, name, lat, lon, status, art, rank, dim, label, price}]  mark: 제보할 곳의 큰 핀  call: 핀 위 말풍선 {lat, lon, html}  group: 겹친 핀을 '3곳'으로 묶기 */
  set({ pins = [], sel = null, origin = null, circle = 0, route = null, mark = null, call = null, group = false }) {
    Object.assign(this, { sel, circle, route, group, callAt: call }); const seen = new Set();
    const put = (id, item, cls, inner, name, tag, lcls) => {
      seen.add(id); let p = this.P.get(id); const key = inner + name + (item.price || '');
      if (!p) { p = { el: document.createElement(tag), lb: document.createElement('span') }; this.box.append(p.el, p.lb); this.P.set(id, p); }
      if (p.key !== key) { p.el.innerHTML = inner; p.lb.innerHTML = esc(name) + (item.price ? `<em>${esc(item.price)}</em>` : ''); p.key = key; p.w = 0; }
      p.item = item; p.p = toXY(item); p.el.className = cls; p.lb.className = lcls; return p;
    };
    pins.forEach(s => {
      const on = (s.id === sel ? ' sel' : '') + (s.dim ? ' dim' : '');
      const core = s.rank ? `<text x="20" y="25.5">${s.rank}</text>` : s.status === 'no' ? '<path class="g" d="M15 14l10 10M25 14L15 24"/>' : `<use href="#f-${s.art}" x="8" y="7" width="24" height="24"/>`;
      const p = put(s.id, s, `pin ${s.status}${on}`, `<i class="pb"><svg viewBox="0 0 40 50"><path class="s" d="${DROP}"/><circle cx="20" cy="19" r="13.5" fill="${s.rank || s.status === 'no' ? '#fff' : tintOf(s.art)}"/>${core}</svg></i><i class="dt"></i>`, s.name, 'button', 'pl' + on);
      p.el.dataset.act = this.o.act || 'open'; p.el.dataset.v = s.id; p.el.setAttribute('aria-label', [s.name, s.price, s.label].filter(Boolean).join(', ')); if (this.o.still) p.el.tabIndex = -1;
    });
    if (origin && origin.me) put('@o', { ...origin, mark: 1 }, 'here', '', '내 위치', 'i', 'mel blue');
    else if (origin) put('@o', { ...origin, mark: 1 }, 'home', '<svg viewBox="0 0 24 24"><path d="M12 5L3.5 9 12 13l8.5-4zM7 11v4.5c2.5 2 7.5 2 10 0V11"/></svg>', origin.name, 'i', 'mel');
    if (mark) put('@p', { ...mark, mark: 2 }, 'drop', `<svg viewBox="0 0 40 50"><path class="s" d="${DROP}"/><circle cx="20" cy="19" r="13.5" fill="${tintOf(mark.art)}"/><use href="#f-${mark.art}" x="7.5" y="6.5" width="25" height="25"/></svg>`, '', 'i', 'pl');
    for (const [id, p] of this.P) if (!seen.has(id)) { p.el.remove(); p.lb.remove(); this.P.delete(id); }
    this.oxy = origin ? toXY(origin) : null;
    if (this.oxy) { this.ring.setAttribute('cx', this.oxy[0]); this.ring.setAttribute('cy', this.oxy[1]); }
    this.ring.setAttribute('r', circle);
    const html = call ? call.html : ''; if (this.html !== html) { this.html = html; if (html) this.co.innerHTML = html; }
    this.co.classList.toggle('on', !!html); this.draw();
  }

  /* 점들이 모두 보이는 자리로 옮기기. rad는 둘레까지 보여줄 거리, pad는 가려지는 너비 */
  fit(pts, pad = {}, max = 2.2, now = false) {
    if (!this.el.clientWidth || !pts.length) return;
    const { l = 40, r = 40, t = 40, b = 40 } = pad, W = this.el.clientWidth, H = this.el.clientHeight;
    const q = pts.flatMap(p => { const [x, y] = toXY(p); return p.rad ? [[x - p.rad, y - p.rad], [x + p.rad, y + p.rad]] : [[x, y]]; });
    const xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const s = Math.min(max, Math.max(60, W - l - r) / Math.max(40, x1 - x0), Math.max(60, H - t - b) / Math.max(40, y1 - y0)), first = !this.last;
    this.last = [pts, pad, max]; this.pad = pad;
    this.fly({ s, x: (x0 + x1) / 2 + (r - l) / 2 / s, y: (y0 + y1) / 2 + (b - t) / 2 / s }, now || first ? 0 : 620);
  }
  fly(to, ms) {
    cancelAnimationFrame(this.raf); const a = { ...this.v }, k = Math.log(to.s / a.s);
    if (!ms || CALM || document.hidden) { this.v = to; this.ov.classList.remove('fly'); this.draw(); return; }
    this.ov.classList.add('fly'); const t0 = performance.now();
    const step = t => {
      const u = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - Math.pow(1 - u, 4), s = a.s * Math.exp(k * e);
      const w = Math.abs(k) < 0.02 ? e : (1 - a.s / s) / (1 - a.s / to.s);
      this.v = u < 1 ? { s, x: a.x + (to.x - a.x) * w, y: a.y + (to.y - a.y) * w } : to;
      if (u >= 1) this.ov.classList.remove('fly'); this.draw(); if (u < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  hold(v) { const s = Math.max(this.el.clientWidth / 2600, this.el.clientHeight / 2000, Math.min(3.2, v.s)); return { s, x: Math.max(-1000, Math.min(1000, v.x)), y: Math.max(-800, Math.min(800, v.y)) }; }
  zoom(f, px, py, ms = 0) {
    const v = this.v, W = this.el.clientWidth, H = this.el.clientHeight, X = (px ?? W / 2) - W / 2, Y = (py ?? H / 2) - H / 2, s = this.hold({ ...v, s: v.s * f }).s;
    const to = this.hold({ s, x: v.x + X / v.s - X / s, y: v.y + Y / v.s - Y / s });
    this.last = null; this.fly(to, ms);
  }
  into(ids) {
    const q = ids.map(id => this.P.get(id)).filter(Boolean).map(p => p.p); if (!q.length) return;
    const { l = 40, r = 40, t = 40, b = 40 } = this.pad || {}, xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const s = Math.min(3.2, Math.max(this.v.s * 1.7, Math.min((this.el.clientWidth - l - r - 90) / Math.max(20, x1 - x0), (this.el.clientHeight - t - b - 70) / Math.max(20, y1 - y0))));
    this.last = null; this.fly(this.hold({ s, x: (x0 + x1) / 2 + (r - l) / 2 / s, y: (y0 + y1) / 2 + (b - t - 40) / 2 / s }), 520);
  }
  at(px, py) { return toLL([this.v.x + (px - this.el.clientWidth / 2) / this.v.s, this.v.y + (py - this.el.clientHeight / 2) / this.v.s]); }

  /* 끌기, 휠과 두 손가락 확대, 빈 곳 누르기 */
  bind() {
    const e = this.el, on = new Map(); let moved = 0, gap = 0;
    e.addEventListener('wheel', ev => { if (ev.target.closest('.co')) return; ev.preventDefault(); const r = e.getBoundingClientRect(); this.zoom(Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.009 : 0.0016)), ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
    e.addEventListener('pointerdown', ev => { if (ev.target.closest('.pin,.grp,.att,.co')) return; cancelAnimationFrame(this.raf); this.ov.classList.remove('fly'); on.set(ev.pointerId, [ev.clientX, ev.clientY]); if (on.size === 1) moved = 0; gap = 0; e.setPointerCapture(ev.pointerId); e.classList.add('drag'); });
    e.addEventListener('pointermove', ev => {
      const b = on.get(ev.pointerId); if (!b) return; const dx = ev.clientX - b[0], dy = ev.clientY - b[1]; on.set(ev.pointerId, [ev.clientX, ev.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (on.size === 2) { const [p, q] = [...on.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]), r = e.getBoundingClientRect(); if (gap) this.zoom(d / gap, (p[0] + q[0]) / 2 - r.left, (p[1] + q[1]) / 2 - r.top); gap = d; return; }
      if (moved < 5) return; this.v = this.hold({ ...this.v, x: this.v.x - dx / this.v.s, y: this.v.y - dy / this.v.s }); this.last = null; this.draw();
    });
    const up = ev => { if (!on.delete(ev.pointerId)) return; gap = 0; if (on.size) return; e.classList.remove('drag'); if (ev.type === 'pointerup' && moved < 6 && this.o.tap) { const r = e.getBoundingClientRect(); this.o.tap(this.at(ev.clientX - r.left, ev.clientY - r.top)); } };
    e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up);
  }

  draw() {
    const W = this.el.clientWidth, H = this.el.clientHeight; if (!W) return;
    const { x, y, s } = this.v, T = p => [(p[0] - x) * s + W / 2, (p[1] - y) * s + H / 2];
    this.g.setAttribute('transform', `matrix(${s} 0 0 ${s} ${W / 2 - x * s} ${H / 2 - y * s})`);
    const a = this.att, box = [[a.offsetLeft - 6, a.offsetTop - 3, a.offsetLeft + a.offsetWidth + 6, a.offsetTop + a.offsetHeight + 3]], busy = b => box.some(c => meets(b, c));
    const all = [...this.P.values()], marks = all.filter(p => p.item.mark), pins = all.filter(p => !p.item.mark), big = [];
    all.forEach(p => { p.w = p.w || p.lb.offsetWidth; [p.X, p.Y] = T(p.p); });
    marks.forEach(p => { place(p.el, p.X, p.Y); const b = p.item.mark === 2 ? [p.X - 24, p.Y - 58, p.X + 24, p.Y + 2] : [p.X - 15, p.Y - 15, p.X + 15, p.Y + 15]; box.push(b); if (p.item.mark === 2) big.push({ b, m: [] }); });
    /* 겹친 핀: 묶는 지도는 '3곳'으로, 묶지 않는 지도는 작은 점으로 */
    const far = p => this.oxy ? Math.hypot(p.p[0] - this.oxy[0], p.p[1] - this.oxy[1]) : 0, turn = p => p.item.id === this.sel ? 0 : p.item.rank || 10 + (p.item.dim ? 1e6 : 0) + far(p);
    pins.sort((m, n) => turn(m) - turn(n)).forEach(p => {
      const sel = p.item.id === this.sel, k = sel ? 1.4 : 1, b = [p.X - 16 * k, p.Y - 42 * k, p.X + 16 * k, p.Y], c = sel ? null : big.find(g => cross(b, g.b) > 330); p.in = false;
      if (c && this.group && c.m.length && !c.sel) { c.m.push(p); p.in = true; p.el.classList.add('off'); return; }
      p.el.classList.remove('off'); p.dot = !!c; p.el.classList.toggle('dot', p.dot); place(p.el, p.X, p.Y); if (!p.dot) big.push({ b, m: [p], sel }); box.push(p.dot ? [p.X - 7, p.Y - 7, p.X + 7, p.Y + 7] : b);
    });
    const groups = big.filter(g => g.m.length > 1); while (this.gb.children.length < groups.length) { const e = document.createElement('button'); e.className = 'grp'; this.gb.append(e); }
    [...this.gb.children].forEach((e, i) => {
      const g = groups[i]; e.style.display = g ? '' : 'none'; if (!g) { e.ids = []; return; }
      const p = g.m[0]; p.in = true; p.el.classList.add('off'); e.ids = g.m.map(m => m.item.id); e.classList.toggle('mix', g.m.some(m => m.item.status === 'no' || m.item.status === 'check'));
      e.innerHTML = `<i><b>${g.m.length}</b>곳</i>`; e.setAttribute('aria-label', `가게 ${g.m.length}곳, 다가가서 보기`); place(e, p.X, p.Y - 20); box.push([p.X - 23, p.Y - 43, p.X + 23, p.Y + 3]);
    });
    /* 이름은 다른 이름과 겹치지 않는 자리에만 */
    const lay = (p, spots, h, must) => {
      let q = spots.find(([X, Y]) => !busy([X, Y, X + p.w, Y + h]) && X > 4 && X + p.w < W - 4); if (!q && must) q = spots[0];
      p.lb.classList.toggle('off', !q); if (!q) return false; place(p.lb, ...q); p.lb.dataset.a = spots.indexOf(q); box.push([q[0], q[1], q[0] + p.w, q[1] + h]); return true;
    };
    marks.forEach(p => { if (p.item.mark === 2) p.lb.classList.add('off'); else lay(p, [[p.X - p.w / 2, p.Y + 17], [p.X + 18, p.Y - 13], [p.X - p.w - 18, p.Y - 13], [p.X - p.w / 2, p.Y - 44]], 26, true); });
    pins.forEach(p => {
      if (p.in) { p.lb.classList.add('off'); return; }
      const sel = p.item.id === this.sel, k = sel ? 1.4 : 1, g = p.dot ? 10 : 18 * k, m = p.dot ? 9 : 34 * k, low = p.Y + (p.dot ? 9 : 3), top = p.dot ? 28 : 44 * k + 20;
      if (p.item.price) { p.lb.classList.remove('np'); if (lay(p, [[p.X + g, p.Y - m - 7], [p.X - p.w - g, p.Y - m - 7], [p.X - p.w / 2, low], [p.X - p.w / 2, p.Y - top - 15]], 34)) return; p.lb.classList.add('np'); }
      lay(p, [[p.X + g, p.Y - m], [p.X - p.w - g, p.Y - m], [p.X - p.w / 2, low], [p.X - p.w / 2, p.Y - top]], 19, sel);
    });
    this.cir.style.display = this.circle && this.oxy ? '' : 'none';
    if (this.circle && this.oxy) { const [X, Y] = T(this.oxy), Z = Y - this.circle * s - 11; this.cir.textContent = Rules.distText(this.circle); place(this.cir, X - 21, Z); box.push([X - 21, Z, X + 21, Z + 22]); }
    this.stops.forEach((e, i) => { const l = ROADS.stations[i], [X, Y] = T([l[1], l[2]]), w = l[0].length * 12 + 26, b = [X - w / 2, Y - 12, X + w / 2, Y + 12], on = X > 0 && X < W && Y > 0 && Y < H && !busy(b); e.style.display = on ? '' : 'none'; if (on) { place(e, X - w / 2, Y - 12); box.push(b); } });
    this.names.forEach((e, i) => {
      const l = ROADS.labels[i], [X, Y] = T([l[1], l[2]]), w = l[0].length * 10.5, r = l[3] * Math.PI / 180, bw = Math.abs(w * Math.cos(r)) + 12, bh = Math.abs(w * Math.sin(r)) + 12, b = [X - bw / 2, Y - bh / 2, X + bw / 2, Y + bh / 2];
      const on = s > (l[4] < 2 ? 0.22 : 0.85) && X > -40 && X < W + 40 && Y > -20 && Y < H + 20 && !busy(b); e.style.display = on ? '' : 'none';
      if (on) { box.push(b); e.style.transform = `translate(${X}px,${Y}px) rotate(${l[3]}deg) translate(-50%,-50%)`; }
    });
    const go = this.route && this.P.get(this.route); this.rt.setAttribute('d', go && this.oxy ? `M${this.oxy[0]} ${this.oxy[1]}L${go.p[0]} ${go.p[1]}` : 'M0 0');
    if (this.callAt) { const [X, Y] = T(toXY(this.callAt)); place(this.co, X, Y - 62); }
  }
}
