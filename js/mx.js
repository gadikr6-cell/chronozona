// Chronozóna – MX Strání: motokrosová trať na západním okraji obce, skoky, volné motorky, start s holkami, závod s jezdci.
'use strict';
(function (CZ) {
  const { M4, World: W } = CZ, R = CZ.R, H = CZ.hex, rnd = CZ.rand, clamp = CZ.clamp;
  const C = { x: -470, z: -10 };
  const PTS = [[-90, -60], [40, -70], [110, -40], [120, 10], [70, 50], [0, 40], [-40, 70], [-100, 60], [-135, 10], [-120, -35]].map(p => [C.x + p[0], C.z + p[1]]);
  const TW = 9, LAPS = 2, G = 22;
  let X = null, D = [], cum = [], L = 1, startS = 0, jumps = [], batch = null, ramps = [], riders = [], girls = [], crowd = [], labs = [], gateY = 0, bigEl = null, hudEl = null;
  const st = { state: 'idle', t: 0, n: 5, pu: 0, last: 0, t0: 0, fin: false, air: null };
  const look = (shirt, hair, helm, sc) => ({ skin: H('#dcae86'), shirt: H(shirt), pants: H('#1c1c24'), shoes: H('#222'), hat: 'helmet', hatCol: H(helm), hair: H(hair), scale: sc || 1 });
  const BRAND = { yam: ['#2e5fd6', '#fff'], ktm: ['#e67e22', '#111'], suz: ['#f1c40f', '#222'], hus: ['#ecf0f1', '#1b3a8a'] };
  const RIDERS = [
    { n: 'Kreňo', br: 'suz', cc: 250, sp: 19, look: look('#f1c40f', '#6a4426', '#f1c40f') },
    { n: 'Mladý Kreňo', br: 'hus', cc: 85, sp: 14, sc: .8, look: look('#1b3a8a', '#d8b860', '#ecf0f1', .82) },
    { n: 'Zderčo', br: 'ktm', cc: 250, sp: 19.5, look: look('#e67e22', '#3a2418', '#e67e22') },
    { n: 'Miro', br: 'yam', cc: 250, sp: 18.5, look: look('#2e5fd6', '#141010', '#2e5fd6') },
    { n: 'Frýďa', br: 'yam', cc: 250, sp: 19, look: look('#2e5fd6', '#6a4426', '#fff') },
    { n: 'Angelo', br: 'yam', cc: 250, sp: 18, look: look('#3a7bd5', '#141010', '#2e5fd6') },
    { n: 'Klára', br: 'ktm', cc: 85, sp: 9, sc: .86, falls: true, look: look('#e67e22', '#3a2418', '#fff', .95) },
    { n: 'Starý Fukes', br: 'hus', cc: 250, sp: 6, blocker: true, line: 'To je moje trať! Uhni!', look: look('#a8322a', '#6a5a4a', '#a8322a') },
    { n: 'Mladý Fukes', br: 'hus', cc: 250, sp: 23, line: 'Čau, dáme to? Pod dvě minuty.', look: look('#ecf0f1', '#3a2a1c', '#1b3a8a') },
    { n: 'Véna', br: 'yam', cc: 250, sp: 18.5, look: look('#3d5a80', '#4a3320', '#3d5a80') },
    { n: 'Robin', br: 'hus', cc: 250, sp: 19, look: look('#141414', '#9a8450', '#ecf0f1') },
  ];

  // ---------- Trasa ----------
  function build() {
    const n = PTS.length; D = [];
    for (let i = 0; i < n; i++) {
      const p0 = PTS[(i + n - 1) % n], p1 = PTS[i], p2 = PTS[(i + 1) % n], p3 = PTS[(i + 2) % n];
      for (let k = 0; k < 24; k++) {
        const t = k / 24, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        D.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    cum = [0]; for (let i = 1; i <= D.length; i++) { const a = D[i - 1], b = D[i % D.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    L = cum[D.length]; startS = cum[24] * 0 + 35;
  }
  function at(s, lane) {
    s = ((s % L) + L) % L; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const a = D[(i - 1) % D.length], b = D[i % D.length], l = cum[i] - cum[i - 1] || 1, k = (s - cum[i - 1]) / l, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
    lane = lane || 0; return { x: a[0] + (b[0] - a[0]) * k + tz * lane, z: a[1] + (b[1] - a[1]) * k - tx * lane, yaw: Math.atan2(tx, tz) };
  }
  function nearestS(x, z) { let bi = 0, bd = 1e12; for (let i = 0; i < D.length; i++) { const d = (D[i][0] - x) ** 2 + (D[i][1] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return cum[bi]; }
  const onTrack = (x, z) => { for (let i = 0; i < D.length; i += 2) if ((D[i][0] - x) ** 2 + (D[i][1] - z) ** 2 < 14 * 14) return true; return false; };

  // ---------- Skoky ----------
  function wedge(w, h, len, fall) {
    const o = [], hw = w / 2, V = fall ? (x, y, z) => [x, y, len - z] : (x, y, z) => [x, y, z], ctr = [0, h / 3, len / 2];
    const tri = (a, b, c) => {
      a = V(...a); b = V(...b); c = V(...c);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const cx = (a[0] + b[0] + c[0]) / 3 - ctr[0], cy = (a[1] + b[1] + c[1]) / 3 - ctr[1], cz2 = (a[2] + b[2] + c[2]) / 3 - ctr[2];
      if (nx * cx + ny * cy + nz * cz2 < 0) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
      for (const p of [a, b, c]) o.push(p[0], p[1], p[2], nx, ny, nz);
    };
    const q = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    q([-hw, 0, 0], [hw, 0, 0], [hw, h, len], [-hw, h, len]); q([hw, 0, len], [-hw, 0, len], [-hw, h, len], [hw, h, len]);
    tri([-hw, 0, 0], [-hw, h, len], [-hw, 0, len]); tri([hw, 0, 0], [hw, 0, len], [hw, h, len]);
    return R.upload(o, null);
  }
  function makeJumps() {
    jumps = []; ramps = [];
    [[.17, 2.0], [.3, 2.6], [.46, 1.8], [.6, 2.4], [.74, 2.0], [.88, 2.8]].forEach(([f, h]) => {
      const s = L * f, p = at(s), j = { x: p.x, z: p.z, yaw: p.yaw, w: 7, up: 9, h, gap: 8 + h * 2, down: 11, hl: h * .85 };
      jumps.push(j);
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      ramps.push({ j, a: wedge(j.w, h, j.up, false), b: wedge(j.w, j.hl, j.down, true), bx: p.x + fx * (j.up + j.gap), bz: p.z + fz * (j.up + j.gap) });
    });
  }
  function terrain(x, z, air) {
    let y = 0;
    for (const j of jumps) {
      const dx = x - j.x, dz = z - j.z, s = Math.sin(j.yaw), c = Math.cos(j.yaw), u = dx * s + dz * c, w = dx * c - dz * s;
      if (Math.abs(w) > j.w / 2 || u < 0 || u > j.up + j.gap + j.down) continue;
      if (u <= j.up) y = Math.max(y, j.h * u / j.up);
      else if (u >= j.up + j.gap) y = Math.max(y, j.hl * (1 - (u - j.up - j.gap) / j.down));
      else if (air) { const t = (u - j.up) / j.gap; y = Math.max(y, j.h * (1 - t) + j.hl * t + Math.sin(Math.PI * t) * 1.1); }
    }
    return y;
  }

  // ---------- Statická scéna ----------
  function buildStatic() {
    const B = new CZ.Batch(), ang = (a) => M4.RY(a), seg = [];
    for (let i = 0; i < D.length; i++) {
      const a = D[i], b = D[(i + 1) % D.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) + .5, yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
      B.add('box', M4.chain(M4.T(cx, .03, cz), ang(yaw), M4.S(TW, .04, l)), [.56, .41, .26]);
      for (const sd of [-1.6, 1.6]) B.add('box', M4.chain(M4.T(cx, .06, cz), ang(yaw), M4.T(sd, 0, 0), M4.S(.5, .03, l)), [.42, .3, .19]);
      if (i % 9 === 0) for (const sd of [-1, 1]) { const px = cx + Math.cos(yaw) * sd * 6, pz = cz - Math.sin(yaw) * sd * 6; seg.push(1); B.add('box', M4.chain(M4.T(px, .38, pz), ang(yaw), M4.S(1.4, .7, .9)), sd > 0 ? [.82, .7, .35] : [.78, .66, .32]); if (i % 18 === 0) B.add('box', M4.chain(M4.T(px, 1.0, pz), ang(yaw), M4.S(1.2, .45, .8)), [.8, .68, .33]); }
    }
    B.add('plane', M4.chain(M4.T(C.x, .015, C.z + 5), M4.S(300, 1, 200)), [.58, .5, .33]);
    // přístupová cesta z obce
    const A = [-300, 150], Z = [PTS[0][0] + 40, PTS[0][1] - 40], dl = Math.hypot(Z[0] - A[0], Z[1] - A[1]), ya = Math.atan2(Z[0] - A[0], Z[1] - A[1]);
    for (let d = 0; d < dl; d += 10) B.add('box', M4.chain(M4.T(A[0] + Math.sin(ya) * (d + 5), .03, A[1] + Math.cos(ya) * (d + 5)), ang(ya), M4.S(5, .04, 11)), [.6, .48, .32]);
    // stromy a křoví okolo
    let seed = 7; const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      const x = C.x - 160 + rn() * 320, z = C.z - 120 + rn() * 250; if (onTrack(x, z) || (x > C.x - 100 && x < C.x + 70 && z < C.z - 78 && z > C.z - 140)) continue;
      const s = 2 + rn() * 3, g = .25 + rn() * .2;
      B.add('cyl', M4.chain(M4.T(x, 1.2, z), M4.S(.5, 2.4, .5)), [.32, .22, .14]); B.add('blob', M4.chain(M4.T(x, 2.6 + s * .5, z), M4.S(s * 1.6, s * 1.3, s * 1.6)), [g * .7, g + .25, g * .5]);
    }
    // depo, přihlašování, bránka
    const pd = { x: C.x - 25, z: C.z - 100 };
    B.add('box', M4.chain(M4.T(pd.x + 30, 1.4, pd.z), M4.S(7, 2.8, 4)), [.92, .92, .9]); B.add('box', M4.chain(M4.T(pd.x + 30, 2.9, pd.z), M4.S(7.4, .3, 4.4)), [.25, .25, .28]);
    [[-30, '#c0392b'], [-12, '#2e5fd6'], [4, '#e67e22'], [16, '#27ae60']].forEach(([dx, col]) => { const c = H(col); B.add('box', M4.chain(M4.T(pd.x + dx, 1.1, pd.z + 8), M4.S(5, 2.2, 5)), [.95, .95, .95]); B.add('prism', M4.chain(M4.T(pd.x + dx, 2.7, pd.z + 8), M4.S(5.6, 1.2, 5.6)), c); });
    const sp = at(startS), fx = Math.cos(sp.yaw), fz = -Math.sin(sp.yaw);
    for (const sd of [-1, 1]) B.add('box', M4.chain(M4.T(sp.x + fx * sd * 6.2, 2.5, sp.z + fz * sd * 6.2), M4.S(.3, 5, .3)), [.2, .2, .22]);
    B.add('box', M4.chain(M4.T(sp.x, 4.8, sp.z), ang(sp.yaw), M4.S(12.6, 1.2, .25)), [.1, .1, .12], null);
    // šachovnice na startu
    for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) B.add('box', M4.chain(M4.T(sp.x + fx * (i - 4) , .07, sp.z + fz * (i - 4)), ang(sp.yaw), M4.T(0, 0, (j - .5) * .8), M4.S(1, .02, .8)), (i + j) % 2 ? [.95, .95, .95] : [.1, .1, .1]);
    // cedule na okraji obce
    B.add('box', M4.chain(M4.T(-306, 1.2, 148), M4.S(.2, 2.4, .2)), [.3, .2, .12]); B.add('box', M4.chain(M4.T(-306, 2.4, 148), M4.S(.3, 1, 4)), [.15, .45, .2]);
    batch = B.build();
  }

  // ---------- Popisky ----------
  function mkLab(text, cls) {
    const el = document.createElement('div'); el.className = 'lbl tenant ' + (cls || 'place'); el.textContent = text; el.style.display = 'none';
    const box = document.getElementById('labels'); if (box) box.appendChild(el);
    const o = { el, set(t) { if (t !== el.textContent) el.textContent = t; }, at(x, y, z, maxD) {
      const q = Math.hypot(x - X.player.x, z - X.player.z) < (maxD || 60) ? R.project(x, y, z, innerWidth, innerHeight) : null;
      if (q) { el.style.display = ''; el.style.transform = 'translate(' + q.x + 'px,' + q.y + 'px) translate(-50%,-100%)'; } else el.style.display = 'none';
    } }; labs.push(o); return o;
  }

  // ---------- Motorka ----------
  function drawMX(x, y, z, yaw, pitch, roll, br, rider, t, sc, spd) {
    const R_ = R, M = M4.chain(M4.T(x, y, z), M4.RY(yaw), M4.RX(-(pitch || 0)), M4.RZ(roll || 0), M4.S(sc || 1, sc || 1, sc || 1)), B = BRAND[br] || BRAND.yam, col = H(B[0]), acc = H(B[1]);
    const P = (m, c, e) => R_.draw('box', M4.mul(M, m), c, e), dark = [.06, .06, .07], sil = [.7, .7, .75];
    for (const zz of [.6, -.62]) { P(M4.chain(M4.T(0, .34, zz), M4.RZ(Math.PI / 2), M4.S(.68, .13, .68)), dark); P(M4.chain(M4.T(0, .34, zz), M4.RZ(Math.PI / 2), M4.S(.4, .16, .4)), sil); }
    P(M4.chain(M4.T(0, .7, .52), M4.RX(.35), M4.S(.1, .78, .1)), sil);                      // vidlice
    P(M4.chain(M4.T(0, 1.1, .36), M4.S(.78, .05, .05)), dark);                            // řídítka
    P(M4.chain(M4.T(0, .46, -.05), M4.S(.24, .3, .9)), dark);                             // motor / rám
    P(M4.chain(M4.T(0, .5, -.08), M4.S(.3, .22, .4)), [.35, .35, .38]);
    P(M4.chain(M4.T(0, .86, .15), M4.S(.26, .24, .5)), col);                              // nádrž
    P(M4.chain(M4.T(0, .8, -.4), M4.S(.2, .1, .72)), dark);                               // sedlo
    P(M4.chain(M4.T(0, .83, -.85), M4.RX(.25), M4.S(.22, .06, .55)), col);                // zadní blatník
    P(M4.chain(M4.T(0, .72, .72), M4.RX(.2), M4.S(.2, .05, .42)), col);                   // přední blatník
    P(M4.chain(M4.T(0, .96, .6), M4.S(.26, .22, .03)), acc);                              // číslo
    P(M4.chain(M4.T(.17, .5, -.4), M4.RX(.1), M4.S(.09, .09, .85)), sil);                 // výfuk
    P(M4.chain(M4.T(0, .33, -.28), M4.S(.1, .09, .75)), sil);                             // kyvná vidlice
    if (rider) { const lk = Object.assign({}, rider); W.drawCharacter(lk, x, 0, yaw, 0, t, { ride: true, m: M4.chain(M, M4.T(0, .08, -.15)) }); }
  }
  function playerLook(br) { const B = BRAND[br] || BRAND.hus; return Object.assign({}, CZ.LOOKS.rg, { hat: 'helmet', hatCol: H(B[0]) }); }
  function bikeVehicle(id, name, br, x, z, yaw, cc) { return { id, name, kind: 'mx', br, x, z, yaw, y: 0, vy: 0, max: cc > 100 ? 25 : 18, acc: cc > 100 ? 14 : 10, r: .8, speed: 0, lean: 0, mx: true }; }

  // ---------- Závod ----------
  function selName() { return CZ.selChar || 'Robin'; }
  function setupRiders() {
    riders = RIDERS.filter(r => r.n !== selName()).map((r, i) => Object.assign({}, r, { s: startS - 6 - (i % 5) * 7, lane: (i % 2 ? 2.4 : -2.4) * (.5 + (i % 3) * .3), x: 0, z: 0, yaw: 0, y: 0, pitch: 0, fall: 0, stop: false, stopT: 3, tp: 0, lab: mkLab(r.n + ' · ' + (r.br === 'yam' ? 'Yamaha' : r.br === 'ktm' ? 'KTM' : r.br === 'suz' ? 'Suzuki' : 'Husqvarna') + ' ' + r.cc, r.line ? 'shop' : 'place'), fin: 0 }));
  }
  function slot(k) { return { s: startS - 4 - Math.floor(k / 2) * 2.6, lane: (k % 2 ? 1.8 : -1.8) }; }
  function startRace() {
    const P0 = X.player; let bike = X.riding && X.riding.mx ? X.riding : null;
    if (!bike) { let bd = 70; for (const v of X.vehicles) if (v.mx) { const d = Math.hypot(v.x - P0.x, v.z - P0.z); if (d < bd) { bd = d; bike = v; } } }
    if (!bike) return CZ.UI.toast('Nejdřív si vezmi motorku z depa.');
    const sl = slot(2), p = at(sl.s, sl.lane); bike.x = p.x; bike.z = p.z; bike.yaw = p.yaw; bike.speed = 0; bike.y = 0; bike.air = false;
    if (X.riding !== bike) X.getOn(bike); st.bike = bike;
    riders.forEach((r, i) => { const k = i < 2 ? i : i + 1, q = slot(k); r.s = q.s; r.rl = q.lane; r.lane = q.lane; r.fin = 0; r.fall = 0; r.sp0 = r.sp * rnd(.94, 1.04); });
    st.state = 'count'; st.t = 0; st.n = 5; st.pu = startS - 4 - 2.6; st.last = nearestS(p.x, p.z); st.fin = false; st.t0 = 0;
    CZ.UI.toast('🏁 Závod MX Strání – ' + LAPS + ' kola'); CZ.Audio.beep(440, .2, 'square', .05);
  }
  function rankNow() { let n = 1; for (const r of riders) { if (r.fin ? r.fin < st.tFin || !st.tFin : r.s > st.pu) n++; } return n; }
  function updRace(dt) {
    const P0 = X.player;
    if (st.state === 'count') {
      st.t += dt; const n = 5 - Math.floor(st.t);
      if (st.bike) { st.bike.speed = 0; const sl = slot(2), p = at(sl.s, sl.lane); st.bike.x = p.x; st.bike.z = p.z; }
      if (n !== st.n && n >= 1) { st.n = n; CZ.Audio.beep(520, .15, 'square', .05); }
      if (st.t >= 5) { st.state = 'run'; st.t0 = 0; CZ.Audio.beep(880, .5, 'square', .06); CZ.UI.toast('🏁 START!'); }
      return;
    }
    if (st.state !== 'run') return;
    st.t0 += dt; gateY = Math.min(1, gateY + dt * 3);
    const v = X.riding && X.riding.mx ? X.riding : null;
    if (v) { const s = nearestS(v.x, v.z); let d = s - st.last; if (d > L / 2) d -= L; if (d < -L / 2) d += L; st.pu += d; st.last = s; }
    if (!st.fin && st.pu >= startS + LAPS * L) {
      st.fin = true; st.tFin = st.t0; const pos = rankNow(), prize = pos === 1 ? 3000 : pos === 2 ? 2000 : pos === 3 ? 1000 : 300;
      CZ.Game.S.tenants.rg.money += prize; CZ.UI.toast('🏆 V cíli ' + pos + '. místo! Odměna ' + CZ.fmt(prize)); CZ.Audio.beep(660, .4, 'triangle', .06);
      setTimeout(() => { if (st.state === 'run') st.state = 'idle'; gateY = 0; }, 6000);
    }
    if (st.t0 > 240) { st.state = 'idle'; gateY = 0; }
  }
  function updRiders(dt, t) {
    const race = st.state === 'run', count = st.state === 'count';
    for (const r of riders) {
      if (count) { const p = at(r.s, r.lane); r.x = p.x; r.z = p.z; r.yaw = p.yaw; r.y = 0; r.pitch = 0; continue; }
      if (r.fall > 0) { r.fall -= dt; continue; }
      let sp = r.sp * (race ? (r.sp0 ? r.sp0 / r.sp : 1) : .55);
      if (r.blocker) { r.stopT -= dt; if (r.stopT < 0) { r.stop = !r.stop; r.stopT = rnd(2, 6); } if (r.stop) sp = 0; }
      if (r.falls && Math.random() < dt / 9) { r.fall = 2.6; continue; }
      if (race && r.fin && r.s > startS + LAPS * L + 40) sp *= .4;
      if (race && !r.fin && r.s >= startS + LAPS * L) r.fin = st.t0;
      r.s += sp * dt; if (race && r.rl != null) r.lane += (-r.rl * .5 - r.lane) * Math.min(1, dt * .4);
      const p = at(r.s, r.lane), y = terrain(p.x, p.z, true), dy = (y - r.y) / Math.max(dt, .001);
      r.pitch += (Math.atan2(dy, Math.max(sp, 2)) - r.pitch) * Math.min(1, dt * 8); r.y = y; r.x = p.x; r.z = p.z;
      let dyaw = p.yaw - r.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); r.yaw += dyaw * Math.min(1, dt * 6);
    }
    if (!race && !count) for (const r of riders) if (r.s > startS + 1e6) r.s = startS;
  }
  function updPlayerAir(dt) {
    for (const v of X.vehicles) {
      if (!v.mx) continue;
      const gy = terrain(v.x, v.z), riding = v === X.riding;
      if (!riding) { v.y = gy; v.air = false; v.pitch = 0; continue; }
      if (!v.air) {
        const gv = (gy - v.y) / Math.max(dt, .001); v.gv = (v.gv || 0) * .5 + gv * .5;
        if (v.gv > 2.2 && gy < v.y - .1 && Math.abs(v.speed) > 6) { v.air = true; v.vy = v.gv; st.air = { x: v.x, z: v.z, t: 0 }; }
        else { v.y = gy; v.pitch = Math.atan2(v.gv, Math.max(Math.abs(v.speed), 3)) * .8; }
      }
      if (v.air) {
        v.vy -= G * dt; v.y += v.vy * dt; st.air.t += dt; v.pitch = clamp(Math.atan2(v.vy, Math.max(Math.abs(v.speed), 3)) * .8, -.7, .7);
        if (v.y <= gy) {
          v.y = gy; v.air = false; v.gv = 0;
          const dist = Math.hypot(v.x - st.air.x, v.z - st.air.z);
          if (v.vy < -11) { v.speed *= .5; CZ.UI.toast('💥 Tvrdé přistání'); CZ.Audio.noise(.2, .15, 200); }
          else if (dist > 6) { const g = Math.round(dist * 25); CZ.Game.S.tenants.rg.money += g; CZ.UI.toast('🤸 Skok ' + Math.round(dist) + ' m · +' + CZ.fmt(g)); }
          v.vy = 0;
        }
      }
    }
  }

  // ---------- Hlavní rozhraní ----------
  function station(P0) {
    if (X.riding) return null;
    const g = girls[0]; if (!g) return null;
    if (Math.hypot(P0.x - g.x, P0.z - g.z) < 5 && st.state !== 'count' && st.state !== 'run') return { id: 'mxstart', label: '🏁 Spustit závod MX Strání (' + LAPS + ' kola)', run: startRace };
    return null;
  }
  function reset() {
    st.state = 'idle'; gateY = 0; st.bike = null;
    labs = labs.filter(l => l.fixed || (l.el.remove(), false)); setupRiders();
    const sp = at(startS - 14), nx = Math.cos(sp.yaw), nz = -Math.sin(sp.yaw);
    girls = [-1, 0, 1].map(k => ({ x: sp.x + nx * (k * 3 + (k ? k * 1 : 0)) + Math.sin(sp.yaw) * 4, z: sp.z + nz * (k * 3.4) + Math.cos(sp.yaw) * 4, yaw: sp.yaw + Math.PI, lab: mkLab('START', 'rg') }));
    crowd = []; for (let i = 0; i < 12; i++) { const p = at(rnd(0, L), 8.5 * (Math.random() < .5 ? 1 : -1)), fem = Math.random() < .4; crowd.push({ x: p.x, z: p.z, yaw: p.yaw + 1.5, look: { skin: H(CZ.pick(['#f0c9a8', '#e2b48e', '#d9a67e'])), shirt: H(CZ.pick(['#c0392b', '#2980b9', '#27ae60', '#f39c12', '#8e44ad'])), pants: H('#2c3e50'), shoes: H('#222'), hat: fem ? 'long' : 'hair', hair: H(CZ.pick(['#2a1a12', '#6a4a2a', '#b08850'])) } }); }
    const bs = [['yam', 'Yamaha YZ250', 250], ['ktm', 'KTM 250 SX', 250], ['suz', 'Suzuki RM250', 250], ['hus', 'Husqvarna FC250', 250], ['hus', 'Husqvarna 85 (dětská)', 85], ['yam', 'Yamaha YZ250', 250]], pd = { x: C.x - 25, z: C.z - 100 };
    bs.forEach((b, i) => X.vehicles.push(bikeVehicle('mx' + i, b[1], b[0], pd.x - 30 + i * 4.4, pd.z + 16, Math.PI, b[2])));
    for (const v of X.vehicles) if (v.mx) v.pitch = 0;
  }
  function init(ctx) {
    X = ctx; W.bounds.x0 = -660; build(); makeJumps(); buildStatic();
    const css = document.createElement('style'); css.textContent = '#mxBig{position:fixed;left:50%;top:30%;transform:translate(-50%,-50%);font-size:min(30vw,200px);font-weight:900;color:#fff;text-shadow:0 6px 0 #000,0 0 40px #e11;pointer-events:none;z-index:6;display:none}#mxHud{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(max(14px,env(safe-area-inset-bottom)) + 120px);z-index:5;pointer-events:none;font-weight:900;font-size:16px;text-shadow:0 2px 4px #000;display:none}';
    document.head.appendChild(css);
    bigEl = document.createElement('div'); bigEl.id = 'mxBig'; document.body.appendChild(bigEl);
    hudEl = document.createElement('div'); hudEl.id = 'mxHud'; document.body.appendChild(hudEl);
    mkLab('➡ MX STRÁNÍ – motokros', 'rg').fixed = { x: -306, y: 3.6, z: 148 };
    mkLab('MX STRÁNÍ', 'rg').fixed = { x: at(startS).x, y: 6, z: at(startS).z };
    mkLab('DEPO · přihlašování', 'place').fixed = { x: C.x + 5, y: 4.5, z: C.z - 100 };
  }
  function update(dt, t) {
    if (!X || !batch) return;
    updPlayerAir(dt); updRace(dt); updRiders(dt, t);
    if (st.state === 'count') { bigEl.style.display = 'block'; bigEl.textContent = Math.max(1, 5 - Math.floor(st.t)); } else if (st.t0 > 0 && st.t0 < 1.2) { bigEl.style.display = 'block'; bigEl.textContent = 'GO!'; } else bigEl.style.display = 'none';
    if (st.state === 'run' || st.state === 'count') {
      const lap = st.pu >= startS ? Math.min(LAPS, Math.floor((st.pu - startS) / L) + 1) : 0;
      hudEl.style.display = 'block'; hudEl.textContent = st.state === 'count' ? 'Připrav se…' : (st.fin ? '🏁 V cíli' : 'Kolo ' + (lap || 1) + '/' + LAPS) + '  ·  ' + rankNow() + '. místo z ' + (riders.length + 1) + '  ·  ' + st.t0.toFixed(1) + ' s';
    } else hudEl.style.display = 'none';
  }
  function render(t) {
    if (!X || !batch) return; const P0 = X.player, near = Math.hypot(P0.x - C.x, P0.z - C.z) < 330;
    if (!near) { for (const l of labs) l.el.style.display = 'none'; if (Math.hypot(P0.x + 300, P0.z - 150) > 90) return; }
    if (near) {
      R.draw(batch, M4.ident());
      for (const r of ramps) { R.draw(r.a, M4.chain(M4.T(r.j.x, 0, r.j.z), M4.RY(r.j.yaw), M4.T(-0, 0, 0)), [.66, .5, .32]); R.draw(r.b, M4.chain(M4.T(r.bx, 0, r.bz), M4.RY(r.j.yaw)), [.62, .47, .3]); }
      // startovní bránka
      const sp = at(startS); R.draw('box', M4.chain(M4.T(sp.x, .65 - gateY * 1.0, sp.z), M4.RY(sp.yaw), M4.S(10, .1, .12)), [.9, .15, .15]);
      for (const r of riders) { const sc = r.sc || 1; drawMX(r.x, r.y, r.z, r.yaw, r.fall > 0 ? 0 : r.pitch, r.fall > 0 ? 1.4 : 0, r.br, r.fall > 0 ? null : r.look, t, sc); if (r.fall > 0) W.drawCharacter(r.look, r.x + 1, r.z, r.yaw, 0, t, { m: M4.chain(M4.T(r.x + 1, .2, r.z), M4.RX(1.5)) }); }
      for (const g of girls) { W.drawCharacter({ skin: H('#f0c9a8'), shirt: H('#e91e63'), pants: H('#f5f5f5'), shoes: H('#fff'), hat: 'long', hair: H('#3a2418'), scale: .95 }, g.x, g.z, g.yaw, 0, t, { armUp: true }); R.draw('box', M4.chain(M4.T(g.x, 2.2, g.z), M4.RY(g.yaw), M4.S(.9, .6, .05)), [1, 1, 1], [.5, .5, .5]); }
      for (const c of crowd) if (Math.hypot(c.x - P0.x, c.z - P0.z) < 120) W.drawCharacter(c.look, c.x, c.z, c.yaw, 0, t);
      girls.forEach(g => { g.lab.set(st.state === 'count' ? String(Math.max(1, 5 - Math.floor(st.t))) : st.state === 'run' && st.t0 < 3 ? 'GO!' : '🏁 START'); g.lab.at(g.x, 2.9, g.z, 80); });
      for (const r of riders) r.lab.at(r.x, 2.6, r.z, 55);
      for (const r of riders) if (r.line) r.lab.set(Math.hypot(r.x - P0.x, r.z - P0.z) < 12 ? r.n + ': ' + r.line : r.n + ' · Husqvarna 250');
    }
    for (const l of labs) if (l.fixed) l.at(l.fixed.x, l.fixed.y, l.fixed.z, 140);
  }
  function drawBike(v, me, t) {
    drawMX(v.x, v.y || 0, v.z, v.yaw, v.pitch || 0, v.lean || 0, v.br, me ? playerLook(v.br) : null, t, v.name.indexOf('85') >= 0 ? .8 : 1);
  }
  CZ.MX = { init, reset, update, render, station, drawBike, startRace, terrain, C, state: st, riders: () => riders };
})(window.CZ);
