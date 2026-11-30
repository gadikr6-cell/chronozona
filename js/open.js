// Chronozóna – otevřené město: koloběžka, chodci, provoz, zbraně, policie, vykrádání obchodů, výběr postavy.
'use strict';
(function (CZ) {
  const { M4, World: W } = CZ;
  const H = CZ.hex, pick = CZ.pick, rnd = CZ.rand, clamp = CZ.clamp;
  let X = null, roads = [], shopsBuilt = false, tt = 0;
  const st = { peds: [], cars: [], cops: [], shops: [], fx: [], wanted: 0, wpn: 0, cd: 0, copT: 0, hold: false };
  const WP = [{ n: '👊 Pěsti', r: 1.9, cd: .45, m: 1 }, { n: '🔪 Nůž', r: 2.1, cd: .5, m: 2 }, { n: '🔫 Pistole', r: 38, cd: .4 }, { n: '🔫 Samopal', r: 42, cd: .09 }];

  // ---------- Výběr postavy (členové RG Studia) ----------
  const L = (skin, shirt, pants, shoes, hat, extra) => Object.assign({ skin: H(skin), shirt: H(shirt), pants: H(pants), shoes: H(shoes), hat }, extra || {});
  const ROSTER = [
    ['Robin', null], ['Maro', 'maro'], ['Staňo', 'stana'], ['Šeďo', 'sedo'], ['Kika', 'kika'], ['Ondra', 'ondra'],
    ['Frýďa', L('#e2b48e', '#e67e22', '#2c3e50', '#fff', 'cap', { hatCol: H('#222'), beard: H('#4a3a2a') })],
    ['Gábina', L('#f0c9a8', '#8e44ad', '#222233', '#eee', 'long', { hair: H('#2a1a12'), scale: 0.93 })],
    ['Ťope', L('#d9a67e', '#16a085', '#333', '#111', 'hood', { hatCol: H('#1a1a1a') })],
    ['Kikin', L('#e8bd98', '#c0392b', '#2b2b3b', '#ddd', 'hair', { hair: H('#6a4a2a'), glasses: H('#111') })],
    ['Plénix', L('#dcae86', '#f1c40f', '#1c1c1c', '#fff', 'cap', { hatCol: H('#c0392b'), beard: H('#2a2a2a'), scale: 1.05 })],
  ];
  const ROBIN = Object.assign({}, CZ.LOOKS.rg);
  function setChar(i) {
    const r = ROSTER[i]; let look = r[1] ? (typeof r[1] === 'string' ? CZ.LOOKS[r[1]] : r[1]) : ROBIN;
    CZ.LOOKS.rg = Object.assign({}, look);
    try { localStorage.setItem('cz.char', i); } catch (e) { /* bez ukládání */ }
    document.querySelectorAll('#chars button').forEach((b, k) => b.classList.toggle('primary', k === i));
  }
  function ui() {
    const css = document.createElement('style');
    css.textContent = '#chars{display:flex;flex-wrap:wrap;gap:5px;justify-content:center;margin:8px 0}#chars button{padding:5px 9px;min-height:0;font-size:13px}#chars b{width:100%;font-size:12px;color:var(--muted)}' +
      '#opStat{position:fixed;left:50%;transform:translateX(-50%);top:calc(max(8px,env(safe-area-inset-top)) + 104px);z-index:5;pointer-events:none;font-weight:900;text-shadow:0 2px 4px #000;font-size:15px;text-align:center}' +
      'body:not(.touch) #opStat{top:calc(max(8px,env(safe-area-inset-top)) + 100px)}#opBtns{display:none;gap:10px;pointer-events:auto}body.touch #opBtns{display:flex}#opBtns button{width:54px;height:54px;border-radius:50%;font-size:22px;background:#2a2238dd;border:2px solid var(--line)}#opBtns #btnFire{width:70px;height:70px;background:#7f1d1dcc}';
    document.head.appendChild(css);
    const row = document.querySelector('#title .row');
    if (row) {
      const d = document.createElement('div'); d.id = 'chars'; d.innerHTML = '<b>Za koho hraješ?</b>';
      ROSTER.forEach((r, i) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = r[0]; b.onclick = () => setChar(i); d.appendChild(b); });
      row.parentNode.insertBefore(d, row);
    }
    let saved = 0; try { saved = +localStorage.getItem('cz.char') || 0; } catch (e) { /* nic */ }
    setChar(saved);
    const s = document.createElement('div'); s.id = 'opStat'; document.body.appendChild(s); st.el = s;
    const bx = document.createElement('div'); bx.id = 'opBtns';
    bx.innerHTML = '<button id="btnWpn">🔫</button><button id="btnScoot">🛴</button><button id="btnFire">💥</button>';
    const a = document.getElementById('actions'); if (a) a.insertBefore(bx, a.firstChild);
    document.getElementById('btnWpn').addEventListener('pointerdown', (e) => { e.stopPropagation(); cycle(1); });
    document.getElementById('btnScoot').addEventListener('pointerdown', (e) => { e.stopPropagation(); callScooter(); });
    const f = document.getElementById('btnFire');
    f.addEventListener('pointerdown', (e) => { e.stopPropagation(); st.hold = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) f.addEventListener(ev, () => { st.hold = false; });
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k >= '1' && k <= '4') { st.wpn = +k - 1; weaponToast(); }
      else if (k === 'r') cycle(1); else if (k === 'q') callScooter();
    });
  }
  function cycle(d) { st.wpn = (st.wpn + d + WP.length) % WP.length; weaponToast(); }
  function weaponToast() { CZ.UI.toast('Zbraň: ' + WP[st.wpn].n); CZ.Audio.beep(300, .05, 'square', .04); }

  // ---------- Silnice ----------
  function setupRoads() {
    roads = W.villageRoads.map(r => {
      const pts = r.pts, cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts, cum, len: cum[cum.length - 1] };
    }).filter(r => r.len > 60);
    roads.sort((a, b) => b.len - a.len);
  }
  function at(rd, s, lane) {
    const c = rd.cum; s = clamp(s, 0, rd.len); let i = 1; while (i < c.length - 1 && c[i] < s) i++;
    const a = rd.pts[i - 1], b = rd.pts[i], l = c[i] - c[i - 1] || 1, k = (s - c[i - 1]) / l, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    return { x: a[0] + (b[0] - a[0]) * k + dz * lane, z: a[1] + (b[1] - a[1]) * k - dx * lane, yaw: Math.atan2(dx, dz), nx: dz, nz: -dx };
  }
  const pdist = (o) => Math.hypot(o.x - X.player.x, o.z - X.player.z);

  // ---------- Chodci ----------
  const SK = ['#f0c9a8', '#e2b48e', '#d9a67e', '#c68a62'], SH = ['#c0392b', '#2980b9', '#27ae60', '#f39c12', '#8e44ad', '#ecf0f1', '#34495e', '#e67e22', '#16a085', '#d35400'];
  const PN = ['#2c3e50', '#34495e', '#1c1c1c', '#4a4a4a', '#6b4a2e', '#273c75'];
  function newPed(far) {
    for (let k = 0; k < 10; k++) {
      const rd = pick(roads), s = rnd(0, rd.len), dir = Math.random() < .5 ? 1 : -1, lane = (Math.random() < .5 ? 1 : -1) * rnd(3.4, 5.2), p = at(rd, s, lane);
      const d = pdist(p); if (d < 35 || d > 95) continue;
      const fem = Math.random() < .45;
      return { rd, s, dir, lane, sp: rnd(1.1, 1.7), state: 'walk', t: 0, x: p.x, z: p.z, yaw: p.yaw, walk: 1, cash: Math.round(rnd(60, 380)),
        look: L(pick(SK), pick(SH), pick(PN), '#222', fem ? 'long' : pick(['hair', 'hair', 'cap']), { hair: H(pick(['#2a1a12', '#6a4a2a', '#b08850', '#999'])), hatCol: H(pick(SH)), scale: fem ? .94 : rnd(.96, 1.06) }) };
    }
    return null;
  }
  function placePed(p) { const q = at(p.rd, p.s, p.lane); p.x = q.x; p.z = q.z; p.yaw = q.yaw + (p.dir < 0 ? Math.PI : 0); }
  function scare(x, z, r) { for (const p of st.peds) if (p.state === 'walk' && Math.hypot(p.x - x, p.z - z) < r) { p.state = 'flee'; p.t = 7; } }
  function updPeds(dt) {
    const P = X.player;
    for (const p of st.peds) {
      p.t -= dt;
      if (p.state === 'down') { if (p.t <= 0) { p.state = 'flee'; p.t = 6; } continue; }
      if (p.state === 'dead') continue;
      let sp = p.sp;
      if (p.state === 'flee') {
        const a = at(p.rd, p.s + 1, p.lane), b = at(p.rd, p.s - 1, p.lane);
        p.dir = Math.hypot(a.x - P.x, a.z - P.z) > Math.hypot(b.x - P.x, b.z - P.z) ? 1 : -1; sp = 5.5;
        if (p.t <= 0) p.state = 'walk';
      }
      p.s += p.dir * sp * dt; if (p.s < 0 || p.s > p.rd.len) { p.dir = -p.dir; p.s = clamp(p.s, 0, p.rd.len); }
      p.walk = 1; placePed(p);
    }
    st.peds = st.peds.filter(p => !(p.state === 'dead' && p.t < -25) && pdist(p) < 135);
    if (st.peds.length < (X.isTouch ? 45 : 70)) { const n = newPed(); if (n) st.peds.push(n); }
  }

  // ---------- Provoz ----------
  function newCar() {
    for (let k = 0; k < 10; k++) {
      const rd = pick(roads), s = rnd(0, rd.len), v = pick([1, -1]) * rnd(9, 15), p = at(rd, s, v > 0 ? 1.9 : -1.9);
      const d = pdist(p); if (d < 50 || d > 170) continue;
      return { rd, s, v, x: p.x, z: p.z, yaw: p.yaw, col: H(pick(['#c0392b', '#ecf0f1', '#f1c40f', '#2e86de', '#7f8c8d', '#27ae60', '#8e44ad', '#d35400', '#222'])), stopped: false };
    }
    return null;
  }
  function updCars(dt) {
    const P = X.player;
    for (const c of st.cars) {
      const dx = P.x - c.x, dz = P.z - c.z, fwd = (dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)), side = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw));
      c.stopped = fwd > -1 && fwd < 9 && side < 3;
      if (!c.stopped) { c.s += c.v * dt; if (c.s > c.rd.len || c.s < 0) { c.v = -c.v; c.s = clamp(c.s, 0, c.rd.len); } }
      const p = at(c.rd, c.s, c.v > 0 ? 1.9 : -1.9); c.x = p.x; c.z = p.z; c.yaw = p.yaw + (c.v > 0 ? 0 : Math.PI);
    }
    st.cars = st.cars.filter(c => pdist(c) < 210);
    if (st.cars.length < (X.isTouch ? 14 : 24)) { const n = newCar(); if (n) st.cars.push(n); }
  }

  // ---------- Útok, loot, policie ----------
  function addWanted(v) { st.wanted = Math.min(5, st.wanted + v); }
  function loot(p) { const g = p.cash; p.cash = 0; if (g) { CZ.Game.S.tenants.rg.money += g; CZ.UI.toast('💰 Okradeno: +' + CZ.fmt(g)); } }
  function hit(t, w) {
    CZ.Audio.noise(.12, .12, 500);
    if (t.cop) { if (w.m === 1) { addWanted(1); return; } t.dead = true; addWanted(2); return; }
    if (w.m === 1) { t.state = 'down'; t.t = 5; addWanted(.5); } else { t.state = 'dead'; t.t = 0; addWanted(1); }
    loot(t); scare(t.x, t.z, 30);
  }
  function attack() {
    const P = X.player, w = WP[st.wpn];
    if (st.cd > 0 || X.riding) return; st.cd = w.cd;
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); let best = null, bd = 1e9;
    for (const t of [...st.peds.filter(p => p.state === 'walk' || p.state === 'flee'), ...st.cops]) {
      const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d > w.r || d < .01) continue;
      const dot = (dx * fx + dz * fz) / d, perp = Math.abs(dx * fz - dz * fx);
      if (w.m ? dot < .45 : (dot < 0 || perp > 1)) continue;
      if (d < bd) { bd = d; best = t; }
    }
    P.walk = 0;
    if (w.m) { CZ.Audio.beep(w.m === 1 ? 200 : 520, .06, 'sawtooth', .04, -120); if (best) hit(best, w); return; }
    CZ.Audio.noise(.1, .16, st.wpn === 3 ? 1500 : 900); scare(P.x, P.z, 30);
    const len = best ? bd : w.r;
    st.fx.push({ x: P.x + fx * .6, z: P.z + fz * .6, ex: P.x + fx * len, ez: P.z + fz * len, life: .07 });
    if (best) hit(best, w); else addWanted(.05);
  }
  function arrest() {
    const S = CZ.Game.S, m = S.tenants.rg.money, fine = Math.round(Math.max(300, Math.min(3000, m * .12)));
    S.tenants.rg.money -= fine; st.wanted = 0; st.cops = [];
    CZ.UI.toast('🚔 Policie tě chytla. Pokuta ' + CZ.fmt(fine)); CZ.Audio.beep(220, .3, 'square', .06, -80);
  }
  function updCops(dt) {
    const P = X.player;
    st.wanted = Math.max(0, st.wanted - dt / 22);
    const want = st.wanted > .05 ? Math.min(4, Math.ceil(st.wanted) + 1) : 0;
    st.cops = st.cops.filter(c => !c.dead);
    if (!want) { if (st.cops.length) st.cops = st.cops.filter(c => pdist(c) < 35); }
    st.copT -= dt;
    if (st.cops.length < want && st.copT <= 0) { st.copT = 4; const a = rnd(0, 6.28); st.cops.push({ cop: true, x: P.x + Math.cos(a) * 45, z: P.z + Math.sin(a) * 45, yaw: 0, walk: 1, look: L('#e2b48e', '#1f3a7a', '#142a5a', '#111', 'cap', { hatCol: H('#142a5a') }) }); CZ.Audio.beep(660, .25, 'square', .05, 200); }
    for (const c of st.cops) {
      const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz) || 1, sp = want ? 7.5 : 3;
      if (want) { c.x += dx / d * sp * dt; c.z += dz / d * sp * dt; c.yaw = Math.atan2(dx, dz); W.collide(c, .4); }
      const slow = !X.riding || Math.abs(X.riding.speed) < 4;
      if (d < 1.4 && slow && want) { arrest(); break; }
    }
  }
  function updRunover(dt) {
    const v = X.riding; if (!v || Math.abs(v.speed) < 5) return;
    for (const p of st.peds) if ((p.state === 'walk' || p.state === 'flee') && Math.hypot(p.x - v.x, p.z - v.z) < v.r + .6) { p.state = 'dead'; p.t = 0; addWanted(.8); CZ.Audio.thud && CZ.Audio.thud(.4); scare(p.x, p.z, 25); }
    for (const c of st.cars) if (Math.hypot(c.x - v.x, c.z - v.z) < 2.6) { v.speed *= -.3; CZ.Audio.noise(.2, .12, 200); }
  }

  // ---------- Obchody a strip bar ----------
  const SHOPS = [['Večerka U Kocoura', '#c0392b', 'shop'], ['Zlatá Podkova – STRIP BAR', '#d81b8c', 'bar'], ['Trafika', '#2980b9', 'shop'], ['Zlatnictví', '#b8860b', 'shop'],
    ['Hospoda U Medvěda', '#6b4a2e', 'shop'], ['Sázkovka Tipos', '#16a085', 'shop'], ['Papírnictví', '#8e44ad', 'shop'], ['Pekárna', '#d35400', 'shop'], ['Bazar', '#7f8c8d', 'shop']];
  function buildShops() {
    shopsBuilt = true; const box = document.getElementById('labels');
    SHOPS.forEach(([name, col, kind], i) => {
      const rd = roads[i % Math.min(roads.length, 5)], s = rd.len * (.08 + .09 * ((i * 3) % 10)), side = i % 2 ? 1 : -1, p = at(rd, s, 0);
      const cx = p.x + p.nx * side * 12, cz = p.z + p.nz * side * 12, dx = p.x + p.nx * side * 8.2, dz = p.z + p.nz * side * 8.2;
      W.colliders.push({ x0: cx - 3.8, z0: cz - 3.8, x1: cx + 3.8, z1: cz + 3.8 });
      const el = document.createElement('div'); el.className = 'lbl tenant shop' + (kind === 'bar' ? ' rg' : ''); el.textContent = (kind === 'bar' ? '💃 ' : '🏪 ') + name; el.style.display = 'none'; if (box) box.appendChild(el);
      st.shops.push({ name, col: H(col), kind, cx, cz, dx, dz, yaw: p.yaw, cd: 0, el });
    });
  }
  function shopAct(sh) {
    const S = CZ.Game.S, gun = st.wpn >= 2;
    if (gun) {
      if (sh.cd > 0) return CZ.UI.toast('Tady už nic není. Přijď později.');
      const g = Math.round(rnd(1500, 4500) * (sh.kind === 'bar' ? 1.6 : 1)); sh.cd = 240; S.tenants.rg.money += g; addWanted(2);
      CZ.UI.toast('🔫 Vykradeno: ' + sh.name + ' +' + CZ.fmt(g)); CZ.Audio.noise(.15, .14, 800); scare(P().x, P().z, 40);
    } else if (sh.kind === 'bar') {
      if (S.tenants.rg.money < 500) return CZ.UI.toast('Na drink a tanec nemáš 500 Kč.');
      S.tenants.rg.money -= 500; S.energy = Math.min(130, S.energy + 40); CZ.UI.toast('💃 Drink a soukromý tanec. Energie +40 (−500 Kč)');
    } else {
      if (S.tenants.rg.money < 150) return CZ.UI.toast('Nemáš 150 Kč.');
      S.tenants.rg.money -= 150; S.energy = Math.min(130, S.energy + 15); CZ.UI.toast('🛒 Nakoupeno. Energie +15 (−150 Kč). Se zbraní by to šlo i zadarmo…');
    }
  }
  const P = () => X.player;

  // ---------- Koloběžka a auta ----------
  function callScooter() {
    if (!X.playing || X.riding) return;
    const P0 = X.player; let v = X.vehicles.find(q => q.kind === 'scooter');
    if (!v) { v = { id: 'scooter', name: 'koloběžka', kind: 'scooter', max: 17, acc: 12, r: .7, speed: 0, lean: 0 }; X.vehicles.push(v); }
    v.x = P0.x + Math.sin(P0.yaw) * 1.6; v.z = P0.z + Math.cos(P0.yaw) * 1.6; v.yaw = P0.yaw; v.speed = 0;
    CZ.UI.toast('🛴 Koloběžka je tady');
  }
  function drawScooter(x, z, yaw, lean, rider, t) {
    const R = CZ.R, b = M4.chain(M4.T(x, 0, z), M4.RY(yaw), M4.RZ(lean || 0)), D = [.05, .05, .06];
    R.draw('box', M4.mul(b, M4.chain(M4.T(0, .2, 0), M4.S(.26, .07, 1.05))), [.1, .62, .95]);
    for (const zz of [.58, -.52]) R.draw('cyl', M4.mul(b, M4.chain(M4.T(0, .17, zz), M4.RZ(Math.PI / 2), M4.S(.34, .07, .34))), D);
    R.draw('box', M4.mul(b, M4.chain(M4.T(0, .68, .52), M4.S(.06, 1, .06))), [.75, .75, .8]);
    R.draw('box', M4.mul(b, M4.chain(M4.T(0, 1.18, .52), M4.S(.6, .05, .05))), D);
    if (rider) W.drawCharacter(CZ.LOOKS.rg, x - Math.sin(yaw) * .08, z - Math.cos(yaw) * .08, yaw, 0, t);
  }
  function station(best, bd) {
    const P0 = X.player; if (X.riding || !X.playing) return best;
    let o = null, od = bd;
    for (const sh of st.shops) { const d = Math.hypot(P0.x - sh.dx, P0.z - sh.dz); if (d < 3.2 && d < od) { od = d; o = { id: 'shop', label: sh.kind === 'bar' ? (st.wpn >= 2 ? '🔫 Vykrást strip bar' : '💃 Drink + tanec (500 Kč)') : (st.wpn >= 2 ? '🔫 Vykrást ' + sh.name : '🛒 Nakoupit v: ' + sh.name + ' (150 Kč)'), run: () => shopAct(sh) }; } }
    for (const c of st.cars) { const d = Math.hypot(P0.x - c.x, P0.z - c.z); if (d < 3.4 && d < od) { od = d; o = { id: 'jack', label: '🚗 Vzít auto (řidič vystoupí)', run: () => jack(c) }; } }
    return o ? { open: o } : best;
  }
  function jack(c) {
    st.cars.splice(st.cars.indexOf(c), 1);
    const v = { id: 'j' + Date.now(), name: 'ukradené auto', kind: 'car', x: c.x, z: c.z, yaw: c.yaw, col: c.col, max: 26, acc: 9, r: 1.5, car: true, speed: 0, lean: 0 };
    X.vehicles.push(v); addWanted(1);
    X.getOn(v);
  }

  // ---------- Hlavní hooky ----------
  function reset() {
    st.peds = []; st.cars = []; st.cops = []; st.wanted = 0; st.fx = [];
    for (let i = 0; i < 90; i++) { const p = newPed(); if (p) st.peds.push(p); const c = i < 30 ? newCar() : null; if (c) st.cars.push(c); }
    if (!X.vehicles.find(q => q.kind === 'scooter')) X.vehicles.push({ id: 'scooter', name: 'koloběžka', kind: 'scooter', x: 17, z: -5.5, yaw: Math.PI / 2, max: 17, acc: 12, r: .7, speed: 0, lean: 0 });
  }
  function update(dt, t) {
    if (!X || !roads.length) return; tt = t;
    st.cd -= dt;
    if (X.playing && !CZ.paused) {
      if (st.hold || X.input.keys.f) attack();
      updCops(dt); updRunover(dt);
    }
    updPeds(dt); updCars(dt);
    for (const s of st.shops) s.cd -= dt;
    st.fx = st.fx.filter(f => (f.life -= dt) > 0);
    if (st.el) st.el.textContent = X.playing ? (st.wanted > .05 ? '★'.repeat(Math.ceil(st.wanted)) + '☆'.repeat(5 - Math.ceil(st.wanted)) + '  ' : '') + WP[st.wpn].n : '';
    if (st.el) st.el.style.color = st.wanted > .05 ? '#ff5252' : '#fff';
  }
  function render(t, night) {
    if (!X) return; const R = CZ.R, P0 = X.player;
    for (const p of st.peds) {
      if (pdist(p) > 110) continue;
      if (p.state === 'walk' || p.state === 'flee') W.drawCharacter(p.look, p.x, p.z, p.yaw, p.walk, t + p.s * .1);
      else { R.draw('box', M4.chain(M4.T(p.x, .16, p.z), M4.RY(p.yaw), M4.S(.5, .28, 1.0)), p.look.shirt); R.draw('box', M4.chain(M4.T(p.x - Math.sin(p.yaw) * .85, .14, p.z - Math.cos(p.yaw) * .85), M4.RY(p.yaw), M4.S(.36, .24, .8)), p.look.pants); }
    }
    for (const c of st.cops) W.drawCharacter(c.look, c.x, c.z, c.yaw, c.walk, t);
    for (const c of st.cars) if (pdist(c) < 200) W.drawCar(c.x, c.z, c.yaw, c.col);
    for (const sh of st.shops) {
      const m = M4.chain(M4.T(sh.cx, 2, sh.cz), M4.RY(sh.yaw), M4.S(7, 4, 7));
      if (pdist({ x: sh.cx, z: sh.cz }) < 160) {
        R.draw('box', m, sh.col); R.draw('box', M4.chain(M4.T(sh.cx, 4.2, sh.cz), M4.RY(sh.yaw), M4.S(7.4, .4, 7.4)), [.15, .12, .12]);
        const sx = Math.sin(sh.yaw), sz = Math.cos(sh.yaw), nx = sz, nz = -sx, side = Math.sign((sh.dx - sh.cx) * nx + (sh.dz - sh.cz) * nz);
        R.draw('box', M4.chain(M4.T(sh.cx + nx * side * 3.55, 1.1, sh.cz + nz * side * 3.55), M4.RY(sh.yaw), M4.S(.15, 2.2, 1.5)), [.1, .08, .06]);
        R.draw('box', M4.chain(M4.T(sh.cx + nx * side * 3.6, 3.3, sh.cz + nz * side * 3.6), M4.RY(sh.yaw), M4.S(.15, .7, 5)), [0, 0, 0], sh.kind === 'bar' ? [.9, .1, .6] : [.9, .8, .3]);
      }
      const q = pdist({ x: sh.cx, z: sh.cz }) < 70 ? R.project(sh.cx, 5.2, sh.cz, innerWidth, innerHeight) : null;
      if (q) { sh.el.style.display = ''; sh.el.style.transform = 'translate(' + q.x + 'px,' + q.y + 'px) translate(-50%,-100%)'; } else sh.el.style.display = 'none';
    }
    for (const f of st.fx) { const dx = f.ex - f.x, dz = f.ez - f.z, l = Math.hypot(dx, dz) || .1; R.draw('box', M4.chain(M4.T((f.x + f.ex) / 2, 1.25, (f.z + f.ez) / 2), M4.RY(Math.atan2(dx, dz)), M4.S(.05, .05, l)), [0, 0, 0], [1, .9, .4]); }
    if (!X.riding && X.playing && st.wpn >= 2) R.draw('box', M4.chain(M4.T(P0.x + Math.sin(P0.yaw) * .55, 1.2, P0.z + Math.cos(P0.yaw) * .55), M4.RY(P0.yaw), M4.S(.1, .12, st.wpn === 3 ? .7 : .4)), [.05, .05, .05]);
  }
  CZ.Open = {
    init(ctx) { X = ctx; setupRoads(); if (!roads.length) return; ui(); buildShops(); reset(); },
    reset() { if (X && roads.length) reset(); },
    st, update, render, pick: (b, d) => X && roads.length ? station(b, d) : b, drawScooter,
  };
})(window.CZ);
