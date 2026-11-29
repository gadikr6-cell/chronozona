// Chronozóna – hlavní smyčka, ovládání (dotyk + klávesnice + myš), kamery, NPC, HUD.
'use strict';
(function (CZ) {
  const $ = (s) => document.querySelector(s);
  const { M4, World: W } = CZ;
  CZ.paused = false;

  const player = { x: 15.5, z: -9.5, yaw: Math.PI / 2, walk: 0 };
  const cam = { mode: 'top', yaw: 0.35, pitchTop: 1.08, distTop: 34, pitchThird: 0.32, distThird: 6.5 };
  const input = { keys: {}, joy: { x: 0, y: 0, id: null, ox: 0, oy: 0 }, drag: null, pinch: null };
  let playing = false, night = 0, t = 0, nearStation = null, npcs = [], dogs = [], roadCars = [], fire = [];
  const isTouch = ('ontouchstart' in window) || matchMedia('(pointer:coarse)').matches;

  // ---------- NPC ----------
  const HOMES = { zdena: [12, -22.6], bagry: [-28, -21], lopuch: [4.2, 2.2], svata: [5, 22.6], lado: [-34, 7.5], fukes: [21, 10.5] };
  const NAMES = { ondra: 'Ondra Reňák', maro: 'Maro Kolaja', kika: 'Kristýna (Kika)', stana: 'Staňa Beloch', majitel: 'Majitel areálu', tajny: '???' };
  const npcName = (k) => NAMES[k] || CZ.TENANTS[k].name;
  CZ.Main_npcName = npcName;
  function spawnNPCs() {
    npcs = [];
    const S = CZ.Game.S;
    // RG studio parta (chodí za Robinem): Ondra u počítačů, Maro s Kikou v hale a u gauče
    npcs.push({ k: 'ondra', x: 30, z: -12.5, hx: 30, hz: -12.5, area: [26.5, -16.5, 30.3, -8], yaw: Math.PI, walk: 0, tx: null, tz: null, wait: 4, path: null, bubble: null });
    npcs.push({ k: 'maro', x: 20.5, z: -9, hx: 20.5, hz: -9, area: [19, -15.5, 24.8, -4.2], yaw: 0, walk: 0, tx: null, tz: null, wait: 2, path: null, bubble: null });
    npcs.push({ k: 'kika', x: 21.4, z: -8.2, hx: 21.4, hz: -8.2, area: [19, -15.5, 24.8, -4.2], yaw: 0, walk: 0, tx: null, tz: null, wait: 3, path: null, bubble: null });
    for (const k in HOMES) {
      const st = S.tenants[k].status; if (st === 'gone' || st === 'evicted') continue;
      npcs.push({ k, x: HOMES[k][0], z: HOMES[k][1], hx: HOMES[k][0], hz: HOMES[k][1], yaw: 0, walk: 0, tx: null, tz: null, wait: CZ.rand(1, 5), path: null, bubble: null });
    }
    npcs.push({ k: 'majitel', x: 12, z: 22, hx: 12, hz: 22, yaw: 0, walk: 0, tx: null, tz: null, wait: 3, path: null, bubble: null, onlyRentWeek: true });
    dogs = [{ x: 14, z: -11, yaw: 0, walk: 0, tx: 14, tz: -11, col: CZ.hex('#b8864f'), wait: 0 }, { x: 14.5, z: -7.5, yaw: 2, walk: 0, tx: 14.5, tz: -7.5, col: CZ.hex('#a06c3c'), wait: 1 }];
  }
  function npcVisible(n) { return !n.onlyRentWeek || CZ.Game.S.week === 4; }

  CZ.Main = {
    reset() { player.x = 15.5; player.z = -9.5; player.yaw = Math.PI / 2; spawnNPCs(); updateHUD(); },
    npcLeave(k) {
      const n = npcs.find(q => q.k === k); if (!n) return;
      n.path = [[13, 24], [13, 32.5], [90, 32.5]]; n.leaving = true;
    },
  };

  // ---------- Kamera ----------
  function camState() {
    const top = cam.mode === 'top';
    const pitch = top ? cam.pitchTop : cam.pitchThird;
    let dist = top ? cam.distTop * (CZ.R.h > CZ.R.w ? 1.5 : 1) : cam.distThird; // na výšku víc oddálit
    const tgt = [player.x, top ? 0 : 1.55, player.z];
    let dx = Math.sin(cam.yaw) * Math.cos(pitch), dz = Math.cos(cam.yaw) * Math.cos(pitch), dy = Math.sin(pitch);
    if (!top) { // kamera nesmí za zeď
      const h = W.rayHit(tgt[0], tgt[2], tgt[0] + dx * dist, tgt[2] + dz * dist);
      dist = Math.max(0.55, dist * h * 0.9);
    }
    const eye = [tgt[0] + dx * dist, tgt[1] + dy * dist, tgt[2] + dz * dist];
    return { eye, tgt, dist };
  }

  // ---------- Prostředí den/noc ----------
  function envFor(n, dist) {
    const L = CZ.lerp, mix = (a, b) => [L(a[0], b[0], n), L(a[1], b[1], n), L(a[2], b[2], n)];
    const sun = [0.45, 0.8, 0.38], l = Math.hypot(...sun);
    return {
      sky: mix([0.62, 0.78, 0.92], [0.04, 0.05, 0.12]), sun: sun.map(v => v / l),
      sunCol: mix([0.78, 0.74, 0.66], [0.12, 0.14, 0.24]), amb: mix([0.48, 0.5, 0.54], [0.1, 0.11, 0.2]),
      fogNear: dist + 60, fogFar: dist + 230, lights: [],
    };
  }

  // ---------- Vstupy ----------
  function setupInput() {
    window.addEventListener('keydown', (e) => {
      if (CZ.MG.active) return;
      input.keys[e.key.toLowerCase()] = true;
      if (!playing || CZ.paused) return;
      if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') act();
      if (e.key === 'c' || e.key === 'C') toggleCam();
      if (e.key === 'Escape') pauseMenu();
    });
    window.addEventListener('keyup', (e) => { input.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { input.keys = {}; input.joy.x = input.joy.y = 0; input.joy.id = null; $('#joy').classList.remove('on'); });
    const gl = $('#gl');
    const ptrs = new Map();
    gl.addEventListener('pointerdown', (e) => {
      CZ.Audio.init();
      gl.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (e.pointerType !== 'mouse' && e.clientX < window.innerWidth * 0.45 && input.joy.id == null) {
        input.joy.id = e.pointerId; input.joy.ox = e.clientX; input.joy.oy = e.clientY;
        const j = $('#joy'); j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; j.classList.add('on');
        return;
      }
      const others = [...ptrs.keys()].filter(id => id !== input.joy.id);
      if (others.length === 2) { const [a, b] = others.map(id => ptrs.get(id)); input.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; input.drag = null; }
      else input.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    gl.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (e.pointerId === input.joy.id) {
        let dx = e.clientX - input.joy.ox, dy = e.clientY - input.joy.oy; const d = Math.hypot(dx, dy), max = 55;
        if (d > max) { dx *= max / d; dy *= max / d; }
        input.joy.x = dx / max; input.joy.y = dy / max;
        $('#joyKnob').style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        return;
      }
      if (input.pinch) {
        const others = [...ptrs.keys()].filter(id => id !== input.joy.id).map(id => ptrs.get(id));
        if (others.length >= 2) { const d = Math.hypot(others[0].x - others[1].x, others[0].y - others[1].y); zoom(input.pinch.d / d); input.pinch.d = d; }
        return;
      }
      if (input.drag && input.drag.id === e.pointerId) {
        const dx = e.clientX - input.drag.x, dy = e.clientY - input.drag.y; input.drag.x = e.clientX; input.drag.y = e.clientY;
        cam.yaw -= dx * 0.008;
        if (cam.mode === 'third') cam.pitchThird = CZ.clamp(cam.pitchThird + dy * 0.005, 0.05, 1.2);
        else cam.pitchTop = CZ.clamp(cam.pitchTop + dy * 0.004, 0.75, 1.45);
      }
    });
    const end = (e) => {
      ptrs.delete(e.pointerId);
      if (e.pointerId === input.joy.id) { input.joy.id = null; input.joy.x = input.joy.y = 0; $('#joy').classList.remove('on'); $('#joyKnob').style.transform = ''; }
      if (input.drag && input.drag.id === e.pointerId) input.drag = null;
      if ([...ptrs.keys()].filter(id => id !== input.joy.id).length < 2) input.pinch = null;
    };
    gl.addEventListener('pointerup', end); gl.addEventListener('pointercancel', end);
    gl.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
    gl.addEventListener('contextmenu', (e) => e.preventDefault());
    $('#btnAct').addEventListener('click', () => { CZ.Audio.init(); act(); });
    $('#btnCam').addEventListener('click', () => { CZ.Audio.init(); toggleCam(); });
    $('#btnMenu').addEventListener('click', pauseMenu);
    $('#btnRank').addEventListener('click', showRank);
    $('#btnNews').addEventListener('click', showNews);
    $('#btnMute').addEventListener('click', () => { CZ.Audio.muted = !CZ.Audio.muted; $('#btnMute').textContent = CZ.Audio.muted ? '🔇' : '🔊'; });
  }
  function zoom(f) {
    if (cam.mode === 'top') cam.distTop = CZ.clamp(cam.distTop * f, 14, 220);
    else cam.distThird = CZ.clamp(cam.distThird * f, 2.5, 14);
  }
  function toggleCam() {
    cam.mode = cam.mode === 'top' ? 'third' : 'top';
    if (cam.mode === 'third') cam.yaw = player.yaw + Math.PI;
    CZ.UI.toast(cam.mode === 'top' ? '🛰️ Pohled shora' : '🎥 Pohled ze třetí osoby');
    $('#btnCam').textContent = cam.mode === 'top' ? '🎥' : '🛰️';
  }

  // ---------- Akce ----------
  function act() {
    if (!playing || CZ.paused || CZ.MG.active) return;
    if (!nearStation) return CZ.UI.toast('Tady nic není. Choď k budovám a lidem.');
    if (nearStation.npc) {
      const n = nearStation.npc;
      n.bubble = { text: CZ.Game.talk(n.k), life: 4 }; CZ.Audio.beep(520 + Math.random() * 200, .06, 'triangle');
      n.yaw = Math.atan2(player.x - n.x, player.z - n.z);
      return;
    }
    CZ.Game.useStation(nearStation.id);
  }
  function findStation() {
    let best = null, bd = 1e9;
    for (const s of W.stations) {
      const d = Math.hypot(player.x - s.x, player.z - s.z);
      if (d < s.r && d < bd && CZ.Game.stationAvailable(s.id)) { bd = d; best = s; }
    }
    for (const n of npcs) {
      if (n.leaving || !npcVisible(n)) continue;
      const d = Math.hypot(player.x - n.x, player.z - n.z);
      if (d < 2.2 && d < bd) { bd = d; best = { npc: n }; }
    }
    return best;
  }

  // ---------- Hlavní silnice (auta) ----------
  let roadPts = [], roadCum = [], roadLen = 1;
  function initRoad() {
    roadPts = W.villageRoads[0].pts; roadCum = [0];
    for (let i = 1; i < roadPts.length; i++) roadCum.push(roadCum[i - 1] + Math.hypot(roadPts[i][0] - roadPts[i - 1][0], roadPts[i][1] - roadPts[i - 1][1]));
    roadLen = roadCum[roadCum.length - 1];
  }
  function roadAt(s, lane) {
    let i = 1; while (i < roadCum.length - 1 && roadCum[i] < s) i++;
    const a = roadPts[i - 1], b = roadPts[i], L = roadCum[i] - roadCum[i - 1] || 1, k = (s - roadCum[i - 1]) / L;
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    return { x: a[0] + (b[0] - a[0]) * k + dz * lane, z: a[1] + (b[1] - a[1]) * k - dx * lane, yaw: Math.atan2(dx, dz) };
  }

  // ---------- Návštěvy autem: Staňa do servisu za tátou, tajemný noční zákazník ----------
  let visit = null, visitT = 25, nightVisitDone = false, mirka = null;
  const VISITS = {
    stana: { col: CZ.hex('#3f8fd0'), path: [[-62, 30.5], [20, 30.5], [20, 22], [20, 9], [13.5, -3], [13.5, -14]], walkTo: [15.5, -19.4], stay: 40, exit: [[13.5, -3], [20, 9], [20, 22], [20, 34.5], [60, 34.5]], kom: 'stana' },
    tajny: { col: CZ.hex('#111111'), path: [[60, 34.5], [20, 34.5], [20, 22], [20, 9], [12.5, -2]], walkTo: [16.6, -9.5], stay: 14, exit: [[20, 9], [20, 22], [20, 30.5], [-62, 30.5]], kom: 'tajny' },
  };
  function startVisit(k) {
    const V = VISITS[k];
    visit = { k, V, st: 'drive', car: { x: V.path[0][0], z: V.path[0][1], yaw: 0 }, path: V.path.slice(1), npc: null, t: 0 };
  }
  function driveCar(car, path, dt, sp) {
    if (!path.length) return true;
    const [tx, tz] = path[0], dx = tx - car.x, dz = tz - car.z, d = Math.hypot(dx, dz);
    if (d < 0.5) { path.shift(); return !path.length; }
    const st = Math.min(d, sp * dt); car.x += dx / d * st; car.z += dz / d * st; car.yaw = Math.atan2(dx, dz);
    return false;
  }
  function updateVisits(dt) {
    const S = CZ.Game.S;
    if (S.phase === 'day') nightVisitDone = false;
    if (!visit) {
      visitT -= dt;
      if (visitT <= 0 && playing && !CZ.paused) {
        if (S.phase === 'day') { startVisit('stana'); visitT = CZ.rand(110, 170); }
        else if (!nightVisitDone && S.discoBan === 0) { startVisit('tajny'); nightVisitDone = true; visitT = CZ.rand(60, 90); }
        else visitT = 20;
      }
    } else {
      const v = visit;
      if (v.st === 'drive' && driveCar(v.car, v.path, dt, 9)) {
        v.st = 'in'; const [wx, wz] = v.V.walkTo;
        v.npc = { k: v.k, x: v.car.x + 1.6, z: v.car.z, hx: wx, hz: wz, yaw: 0, walk: 0, tx: null, tz: null, wait: 99, path: [[wx, wz]], bubble: null, parked: true };
        npcs.push(v.npc);
        if (Math.hypot(player.x - v.car.x, player.z - v.car.z) < 70) CZ.Kom.line(v.V.kom, 2);
      } else if (v.st === 'in' && !v.npc.path.length) { v.st = 'stay'; v.t = v.V.stay; v.npc.parked = false; v.npc.wait = 3; }
      else if (v.st === 'stay') { v.t -= dt; if (v.t <= 0) { v.st = 'out'; v.npc.parked = true; v.npc.path = [[v.car.x + 1.6, v.car.z]]; } }
      else if (v.st === 'out' && !v.npc.path.length) { v.npc.dead = true; v.st = 'leave'; v.path = v.V.exit.map(p => p.slice()); }
      else if (v.st === 'leave' && driveCar(v.car, v.path, dt, 11)) visit = null;
    }
    // učitelka Mirka a její černý Brouk objíždí vesnici
    if (mirka) {
      mirka.s += mirka.v * dt; if (mirka.s > roadLen) mirka.s -= roadLen;
      const p = roadAt(mirka.s, 1.9); mirka.x = p.x; mirka.z = p.z; mirka.yaw = p.yaw;
      if (Math.hypot(player.x - mirka.x, player.z - mirka.z) < 22) CZ.Kom.line('mirka', 1, 150);
    }
  }

  // ---------- Komentátor: kde hráč je a co dělá ----------
  let komT = 0, idleT = 0, lastSpot = null, lowWarned = false, storyT = 40;
  function komTick(dt, moving) {
    const S = CZ.Game.S;
    idleT = moving ? 0 : idleT + dt;
    if (idleT > 35) { CZ.Kom.line('idle', 1, 60); idleT = 0; }
    if (S.energy < 30 && S.phase === 'day' && !lowWarned) { lowWarned = CZ.Kom.line('lowEnergy', 2); }
    if (S.energy >= 30) lowWarned = false;
    // když se zrovna nic neděje, Mirek vypráví vtipy a historky
    storyT -= dt;
    if (storyT <= 0) { storyT = CZ.rand(45, 75); if (!nearStation && CZ.Kom.quietFor() > 18) CZ.Kom.story(); }
    komT -= dt; if (komT > 0) return; komT = 0.5;
    let spot = null;
    for (const sp of W.spots) if (Math.hypot(player.x - sp.x, player.z - sp.z) < sp.r) { spot = sp.id; break; }
    if (!spot) {
      const dc = Math.hypot(player.x, player.z + 10);
      let nt = 0; for (const tr of W.trees) if (tr.forest && Math.abs(tr.x - player.x) < 14 && Math.abs(tr.z - player.z) < 14 && ++nt >= 6) break;
      if (nt >= 6) spot = 'forest';
      else if (dc > 420) spot = 'farAway';
      else if (dc > 110) spot = 'village';
    }
    if (spot && spot !== lastSpot) {
      let key = spot;
      if (spot === 'lopuch' && S.tenants.lopuch.status === 'gone') key = 'lopuchGone';
      if (spot === 'fukes' && S.tenants.fukes.status !== 'ok') key = 'fukesBurned';
      if (CZ.Kom.line(key, 1, spot === 'village' ? 120 : 90)) lastSpot = spot; // nepovedlo se (komentátor mluví) → zkusí znovu
    } else if (!spot) lastSpot = null;
  }

  // ---------- Update ----------
  function update(dt) {
    const S = CZ.Game.S;
    t += dt;
    night = CZ.clamp(night + ((S && S.phase === 'night') ? dt : -dt) * 0.6, 0, 1);
    if (playing && !CZ.paused) {
      let mx = 0, mz = 0;
      const k = input.keys;
      if (k.w || k.arrowup) mz -= 1; if (k.s || k.arrowdown) mz += 1; if (k.a || k.arrowleft) mx -= 1; if (k.d || k.arrowright) mx += 1;
      mx += input.joy.x; mz += input.joy.y;
      const len = Math.hypot(mx, mz);
      if (len > 0.08) {
        const n = Math.min(1, len); mx /= len; mz /= len;
        const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
        const wx = fx * -mz + rx * mx, wz = fz * -mz + rz * mx;
        const sp = (k.shift || len > 0.97 && input.joy.id != null ? 10 : 6.5) * n; // plný joystick = běh
        player.x += wx * sp * dt; player.z += wz * sp * dt;
        const ty = Math.atan2(wx, wz); let d = ty - player.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); player.yaw += d * Math.min(1, dt * 12);
        player.walk = Math.min(1, player.walk + dt * 6);
        W.collide(player, 0.42);
        if (cam.mode === 'third' && !input.drag) { let dy = (player.yaw + Math.PI) - cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); cam.yaw += dy * Math.min(1, dt * 1.6) * Math.abs(mx); }
      } else player.walk = Math.max(0, player.walk - dt * 6);
      nearStation = findStation();
      komTick(dt, len > 0.08);
    } else nearStation = null;

    // NPC
    for (const n of npcs) {
      if (n.bubble) { n.bubble.life -= dt; if (n.bubble.life <= 0) n.bubble = null; }
      let tx = n.tx, tz = n.tz;
      if (n.path && n.path.length) { [tx, tz] = n.path[0]; }
      if (tx != null) {
        const dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz), sp = n.leaving ? 3.2 : 1.4;
        if (d < 0.2) { if (n.path && n.path.length) n.path.shift(); else { n.tx = n.tz = null; n.wait = CZ.rand(3, 8); } }
        else { n.x += dx / d * sp * dt; n.z += dz / d * sp * dt; n.yaw = Math.atan2(dx, dz); n.walk = 1; }
      } else {
        n.walk = Math.max(0, n.walk - dt * 4); n.wait -= dt;
        const pd = Math.hypot(player.x - n.x, player.z - n.z);
        if (pd < 4) { const ty = Math.atan2(player.x - n.x, player.z - n.z); let d = ty - n.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); n.yaw += d * Math.min(1, dt * 5); }
        else if (n.wait <= 0 && !n.parked) {
          if (n.k === 'kika') { const m = npcs.find(q => q.k === 'maro'); if (m && Math.random() < .6) { n.tx = m.x + 0.9; n.tz = m.z + 0.4; } }
          if (n.tx == null) { if (n.area) { n.tx = CZ.rand(n.area[0], n.area[2]); n.tz = CZ.rand(n.area[1], n.area[3]); } else { n.tx = n.hx + CZ.rand(-2.5, 2.5); n.tz = n.hz + CZ.rand(-2, 2); } }
        }
      }
      if (n.leaving && n.x > 85) n.dead = true;
    }
    npcs = npcs.filter(n => !n.dead);

    // Psi – drží se u RG, když jsi blízko, jdou za tebou
    for (const [i, g] of dogs.entries()) {
      const pd = Math.hypot(player.x - g.x, player.z - g.z);
      if (pd < 10 && pd > 2.5) { g.tx = player.x + (i ? 1.4 : -1.4); g.tz = player.z + 1.2; }
      else if (pd >= 10) { g.wait -= dt; if (g.wait <= 0) { g.tx = 14.5 + CZ.rand(-2.5, 2); g.tz = -9.5 + CZ.rand(-4, 4); g.wait = CZ.rand(2, 6); } }
      const dx = g.tx - g.x, dz = g.tz - g.z, d = Math.hypot(dx, dz);
      if (d > 0.3) { const sp = pd > 6 ? 6.5 : 3; g.x += dx / d * sp * dt; g.z += dz / d * sp * dt; g.yaw = Math.atan2(dx, dz); g.walk = 1; } else g.walk = Math.max(0, g.walk - dt * 5);
    }

    updateVisits(dt);
    // Auta na silnici
    for (const c of roadCars) { c.s += c.v * dt; if (c.s > roadLen) c.s -= roadLen; if (c.s < 0) c.s += roadLen; const p = roadAt(c.s, c.v > 0 ? 1.9 : -1.9); c.x = p.x; c.z = p.z; c.yaw = p.yaw + (c.v > 0 ? 0 : Math.PI); }

    // Oheň u Fukese
    if (S && S.tenants.fukes.status === 'burning') {
      for (let i = 0; i < 3; i++) fire.push({ x: W.fukesFire.x + CZ.rand(-3.5, 3.5), y: CZ.rand(3, 6), z: W.fukesFire.z + CZ.rand(-3, 3), vy: CZ.rand(2, 5), life: CZ.rand(.6, 1.4), max: 1.4, smoke: Math.random() < .35 });
    }
    fire = fire.filter(p => (p.life -= dt) > 0);
    for (const p of fire) { p.y += p.vy * dt; p.x += Math.sin(t * 3 + p.z) * dt * 0.5; }

    updateHUD();
  }

  // ---------- Render ----------
  const LED = [[32.2, -17.5, 32.25, -1.5], [25.8, -17.6, 32.2, -17.55], [25.8, -1.45, 32.2, -1.4]];
  function render() {
    const R = CZ.R, S = CZ.Game.S;
    R.resize();
    const cs = camState();
    const proj = M4.persp(cam.mode === 'top' ? 0.85 : 1.05, R.w / R.h, 0.2, 1400);
    const vp = M4.mul(proj, M4.lookAt(cs.eye, cs.tgt, [0, 1, 0]));
    const env = envFor(night, cs.dist);
    // světla: nejbližší k hráči
    const L = [];
    L.push({ x: 29, y: 4.6, z: -9.5, r: 13, c: [0.55 + night * .4, 0.18, 0.95] });
    if (night > 0.05) {
      for (const lp of W.lamps) L.push({ x: lp.x, y: lp.y, z: lp.z, r: 16, c: [1.1 * night, 0.85 * night, 0.5 * night] });
      L.push({ x: 29 + Math.sin(t * 2) * 2.5, y: 3.5, z: -9.5 + Math.cos(t * 1.3) * 5, r: 10, c: [0.9 * night, 0.1, 0.6 * night] });
    }
    if (S && S.tenants.fukes.status === 'burning') L.push({ x: W.fukesFire.x, y: 5, z: W.fukesFire.z, r: 22, c: [2 + Math.sin(t * 20) * .3, 0.8, 0.2] });
    L.sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
    env.lights = L.slice(0, 6);
    R.begin(vp, cs.eye, env);
    R.draw(W.staticMesh, M4.ident());
    if (W.groundTex) { const r = W.texRect; R.drawTextured('plane', M4.chain(M4.T(r[0] + r[2] / 2, 0.005, r[1] + r[3] / 2), M4.S(r[2], 1, r[3])), W.groundTex, r); }

    const zone = W.zoneAt(player.x, player.z);
    const fukesDead = S && S.tenants.fukes.status !== 'ok';
    for (const d of W.dyn) {
      if (d.zone && d.zone === zone) continue;
      if (d.key === 'fukesRoof' && S && (S.tenants.fukes.status === 'burned' || S.tenants.fukes.status === 'evicted')) { R.draw(d.geo, d.m, [0.16, 0.13, 0.12]); continue; }
      R.draw(d.geo, d.m, d.key === 'fukesRoof' && fukesDead ? [0.5, 0.35, 0.3] : d.col, d.emit);
    }
    // LED pásky ve studiu
    const ledC = [0.55, 0.15 + 0.1 * Math.sin(t * 2), 1.0];
    for (const [x0, z0, x1, z1] of LED) R.draw('box', M4.chain(M4.T((x0 + x1) / 2, 4.9, (z0 + z1) / 2), M4.S(Math.max(.08, x1 - x0), 0.08, Math.max(.08, z1 - z0))), [0, 0, 0], ledC);
    if (night > 0.3) { // disko koule
      R.draw('blob', M4.chain(M4.T(29, 4.4, -7), M4.RY(t * 1.5), M4.S(.8, .8, .8)), [.8, .8, .9], [0.3 + 0.3 * Math.sin(t * 9), 0.2, 0.5]);
    }
    // Bagry
    const gold = S && S.excavatorGold, sh = 0.5 + 0.5 * Math.sin(t * 3);
    W.drawExcavator(-32, -30, 0.6, t, gold ? [0.85, 0.62, 0.12] : null, t * 0.7, gold ? [0.35 + sh * 0.3, 0.25 + sh * 0.2, 0.02] : null);
    W.drawExcavator(-24.5, -37, -0.4, t, null, t * 0.5 + 2);
    if (S && S.excavatorGold) R.draw('box', M4.chain(M4.T(-32, 0.05, -30), M4.S(5, 0.02, 6)), [0, 0, 0], [0.4, 0.33, 0.05], 0.35);
    // Auta na silnici
    for (const c of roadCars) if (Math.hypot(c.x - player.x, c.z - player.z) < 260) W.drawCar(c.x, c.z, c.yaw, c.col);
    if (visit) W.drawCar(visit.car.x, visit.car.z, visit.car.yaw, visit.V.col);
    if (mirka) W.drawBeetle(mirka.x, mirka.z, mirka.yaw, [0.05, 0.05, 0.06]);
    // Postavy
    W.drawCharacter(CZ.LOOKS.rg, player.x, player.z, player.yaw, player.walk, t);
    for (const n of npcs) {
      if (!npcVisible(n)) continue;
      let look = CZ.LOOKS[n.k];
      if (n.k === 'fukes' && fukesDead) look = Object.assign({}, look, { skin: [0.25, 0.2, 0.18], shirt: [0.2, 0.19, 0.18], hat: 'hair', hair: [0.1, 0.1, 0.1] });
      W.drawCharacter(look, n.x, n.z, n.yaw, n.walk, t + n.hx, n.leaving && n.k === 'lopuch' ? { carry: [0.6, 0.3, 0.2] } : null);
      if (n.k === 'fukes' && fukesDead) for (let i = 0; i < 3; i++) { const p = (t * 0.6 + i / 3) % 1; R.draw('box', M4.chain(M4.T(n.x + Math.sin(t + i) * .2, 2.1 + p * 1.5, n.z), M4.S(.25 + p * .3, .25 + p * .3, .25 + p * .3)), [.25, .25, .25], null, 0.6 * (1 - p)); }
    }
    for (const g of dogs) W.drawDog(g.x, g.z, g.yaw, g.walk, t, g.col);
    // oheň
    for (const p of fire) {
      const k = p.life / p.max, s = p.smoke ? 1.2 + (1 - k) * 1.5 : 0.5 + k * 0.6;
      R.draw('box', M4.chain(M4.T(p.x, p.y, p.z), M4.RY(p.x), M4.S(s, s, s)), p.smoke ? [0.15, 0.15, 0.15] : [0.3, 0.05, 0], p.smoke ? null : [1.0, 0.18 + k * 0.45, 0.02], p.smoke ? 0.5 * k : 0.9);
    }
    drawLabels(R);
  }

  // ---------- Popisky a bubliny (HTML nad canvasem) ----------
  const labelEls = new Map();
  function labelText(l) {
    const S = CZ.Game.S; if (!S) return l.text;
    const st = (k) => S.tenants[k].status;
    if (l.key === 'lopuch' && st('lopuch') === 'gone') return '🏷️ K PRONÁJMU';
    if (l.key === 'fukes' && st('fukes') === 'burning') return '🔥 Vyjebanec Fukes 🔥';
    if (l.key === 'fukes' && st('fukes') === 'burned') return 'Fukes (vyhořel)';
    if (l.key === 'fukes' && st('fukes') === 'evicted') return '🏷️ K PRONÁJMU (ohořelé)';
    return l.text;
  }
  function drawLabels(R) {
    const cw = window.innerWidth, ch = window.innerHeight, layer = $('#labels');
    const show = (key, text, x, y, z, cls, maxD) => {
      let el = labelEls.get(key);
      if (!el) { el = document.createElement('div'); layer.appendChild(el); labelEls.set(key, el); }
      const p = R.project(x, y, z, cw, ch);
      const vis = p && p.x > -100 && p.x < cw + 100 && p.y > -50 && p.y < ch + 50 && (!maxD || Math.hypot(player.x - x, player.z - z) < maxD);
      if (!vis) { el.style.display = 'none'; return; }
      el.style.display = ''; el.className = 'lbl ' + cls;
      if (el._t !== text) { el.textContent = text; el._t = text; }
      el.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px) translate(-50%,-100%)';
    };
    const top = cam.mode === 'top';
    for (const [i, l] of W.labels.entries()) show('L' + i, labelText(l), l.x, l.y, l.z, l.cls, top ? 0 : 45);
    show('PLAYER', 'Robin', player.x, 2.35, player.z, 'npc', top ? 30 : 0);
    if (mirka) show('MIRKA', 'Učitelka Mirka 🐞', mirka.x, 2.6, mirka.z, 'npc', cam.mode === 'top' ? 80 : 30);
    for (const n of npcs) {
      if (!npcVisible(n)) { show('N' + n.k, '', 0, -999, 0, 'npc', 1); show('B' + n.k, '', 0, -999, 0, 'bubble', 1); continue; }
      const nm = npcName(n.k);
      show('N' + n.k, nm, n.x, 2.35, n.z, 'npc', top ? 30 : 14);
      if (n.bubble) show('B' + n.k, n.bubble.text, n.x, 2.9, n.z, 'bubble', 60);
      else { const el = labelEls.get('B' + n.k); if (el) el.style.display = 'none'; }
    }
    for (const [key, el] of labelEls) if ((key[0] === 'N' || key[0] === 'B') && !npcs.find(n => key.slice(1) === n.k)) el.style.display = 'none';
  }

  // ---------- HUD ----------
  let lastHud = '';
  function updateHUD() {
    const S = CZ.Game.S; if (!S) return;
    const m = S.tenants.rg.money;
    const key = [Math.round(m), Math.round(S.energy), S.month, S.week, S.phase, Math.round(S.heat), nearStation && (nearStation.id || nearStation.npc.k)].join('|');
    if (key === lastHud) return; lastHud = key;
    $('#hudMoney').textContent = CZ.fmt(m); $('#hudMoney').className = m < 0 ? 'bad' : '';
    $('#hudEnergy').style.width = CZ.clamp(S.energy, 0, 130) / 1.3 + '%';
    $('#hudEnergyTxt').textContent = Math.round(S.energy);
    $('#hudDate').textContent = (S.phase === 'day' ? '☀️' : '🌙') + ' Měsíc ' + S.month + '/6 · Týden ' + S.week + '/4';
    $('#hudRent').textContent = 'Nájem ' + CZ.fmt(S.tenants.rg.rent) + (S.week === 4 ? ' – DNES!' : '');
    $('#hudRent').className = S.week === 4 ? 'warn' : '';
    $('#hudHeat').style.width = S.heat + '%';
    const pr = $('#prompt');
    if (nearStation) {
      const txt = nearStation.npc ? '💬 Mluvit: ' + npcName(nearStation.npc.k) : CZ.Game.stationLabel(nearStation.id);
      pr.innerHTML = (isTouch ? '' : '<kbd>E</kbd> ') + txt; pr.classList.remove('hidden'); $('#btnAct').classList.add('ready');
    } else { pr.classList.add('hidden'); $('#btnAct').classList.remove('ready'); }
  }

  // ---------- Menu ----------
  const HELP = '<p><b>Cíl:</b> vydržet 6 měsíců v Chronozóně, platit nájem a skončit jako nejbohatší nájemník.</p>' +
    '<ul><li>Přes den dělej melouchy u sousedů: 🔥 svařování přímo v RG studiu, 🔧 opravy (Zdena), 🚜 bagrování (Bagry), 🪚 dřevo pro Fukese (ošidí tě). Každý stojí energii.</li><li>Celá vesnice Strání je volně k projití – hospoda, hřiště, kaplička, lesy. Plný joystick / Shift = běh. Komentátor Mirek všechno komentuje (🎙️ vypne hlas).</li>' +
    '<li>Večer jdi na 🛋️ gauč v RG studiu → noc. U 🪩 DJ pultu rozjedeš diskotéku – tam jsou velké prachy… a fízlové.</li>' +
    '<li>⛽ Benzínka a 🧊 lednice = energie. ♻️ Svaťa prodává krabice s překvapením. 💻 PC = žebříček a promo.</li>' +
    '<li>Na konci měsíce se platí nájem. Dva měsíce v mínusu = vystěhování.</li></ul>' +
    '<p><b>Ovládání PC:</b> WASD/šipky chůze, Shift běh, myš táhnout = otočit kameru, kolečko = zoom, <kbd>E</kbd> akce, <kbd>C</kbd> kamera, <kbd>Esc</kbd> menu.</p>' +
    '<p><b>Mobil:</b> levý palec = joystick, pravý palec = otáčení kamery, dva prsty = zoom, tlačítka vpravo dole.</p>';
  async function pauseMenu() {
    if (!playing || CZ.UI.open || CZ.MG.active) return;
    const i = await CZ.UI.modal({ title: '⏸ Pauza', html: HELP, buttons: [{ t: 'Pokračovat', cls: 'primary' }, { t: 'Nová hra' }] });
    if (i === 1) {
      const j = await CZ.UI.modal({ title: 'Opravdu?', html: '<p>Rozehraná sezóna se smaže.</p>', buttons: [{ t: 'Ano, nová hra', cls: 'primary' }, { t: 'Zpět' }] });
      if (j === 0) { CZ.Game.newGame(); CZ.Main.reset(); intro(); }
    }
  }
  function showRank() {
    if (!playing || CZ.UI.open) return;
    const rows = CZ.Game.ranking().map((r, i) => '<tr class="' + (r.k === 'rg' ? 'me' : '') + '"><td>' + (i + 1) + '.</td><td>' + r.name + '<br><small>nájem ' + CZ.fmt(CZ.Game.S.tenants[r.k].rent) + '</small></td><td>' + CZ.Game.statusText(r.k) + '</td><td class="num">' + CZ.fmt(r.money) + '</td></tr>').join('');
    CZ.UI.modal({ title: '🏆 Žebříček Chronozóny', html: '<table class="rank">' + rows + '</table>' });
  }
  function showNews() {
    if (!playing || CZ.UI.open) return;
    const S = CZ.Game.S;
    const items = S.news.slice(0, 25).map(n => '<li class="' + n.tag + '"><small>M' + n.m + '/T' + n.w + '</small> ' + n.text + '</li>').join('') || '<li>Zatím klid. Podezřelý klid.</li>';
    CZ.UI.modal({ title: '📰 Chronozóna Zprávy', html: '<ul class="news">' + items + '</ul>' });
  }
  function intro() {
    CZ.UI.modal({ title: '🏭 Vítej v Chronozóně', html: '<p>Starý průmyslový areál. Sedm nájemníků. Jeden majitel s bločkem. A nájem, který se platí každý měsíc.</p>' +
      '<table class="rank"><tr><td>RG studio</td><td class="num">10 000</td></tr><tr><td>Zdena servis</td><td class="num">7 000</td></tr><tr><td>Bagry Moravia</td><td class="num">20 000</td></tr><tr><td>Lopuch</td><td class="num">15 000</td></tr><tr><td>Svaťa</td><td class="num">8 000</td></tr><tr><td>Laďo Mahdal</td><td class="num">8 000</td></tr><tr><td>Vyjebanec Fukes</td><td class="num">12 000</td></tr></table>' +
      '<p>Ty jsi <b>Robin, majitel RG studia</b>. Do studia za tebou chodí Ondra Reňák (počítače), Maro Kolaja a Kika. Přes den svářečka a „nahrávací studio“. V noci… party. A o tom, co se prodává na diskotéce, <b>nikdo nesmí vědět</b>. 🤫</p>' + HELP,
      buttons: [{ t: 'JDEME NA TO 🔥', cls: 'primary' }] });
  }

  // ---------- Start ----------
  function startGame(fresh) {
    if (fresh || !CZ.Game.load()) CZ.Game.newGame();
    $('#title').classList.add('hidden'); $('#hud').classList.remove('hidden');
    document.body.classList.toggle('touch', isTouch);
    playing = true; CZ.Main.reset();
    night = CZ.Game.S.phase === 'night' ? 1 : 0;
    CZ.Kom.unlock(); CZ.Audio.init(); CZ.Music.start();
    if (fresh) intro(); else CZ.UI.toast('Vítej zpět v Chronozóně');
    setTimeout(() => CZ.Kom.line(fresh ? 'start' : 'back', 4), fresh ? 400 : 600);
    CZ.UI.ticker('Vítej v Chronozóně. Nájem se platí na konci měsíce. Majitel nikdy nezapomíná.');
  }

  function boot() {
    try { CZ.R.init($('#gl')); }
    catch (e) { $('#titleErr').textContent = 'Tvůj prohlížeč nepodporuje WebGL: ' + e.message; return; }
    W.build(); CZ.MG.init(); setupInput();
    if (window.CZ_STRANI_TEX) { const img = new Image(); img.onload = () => { W.groundTex = CZ.R.loadTexture(img); }; img.src = window.CZ_STRANI_TEX; }
    initRoad();
    roadCars = [['#c0392b', 13], ['#ecf0f1', -11], ['#f1c40f', 15], ['#2e86de', -14], ['#7f8c8d', 12], ['#27ae60', -16]].map(([c, v], i) => ({ s: i * roadLen / 6, v, col: CZ.hex(c), x: 0, z: 0, yaw: 0 }));
    CZ.Kom.init();
    mirka = { s: roadLen * 0.42, v: 8, x: 0, z: 0, yaw: 0 };
    if (CZ.Game.hasSave()) $('#btnContinue').classList.remove('hidden');
    $('#btnNew').addEventListener('click', () => { CZ.Audio.init(); startGame(true); });
    $('#btnContinue').addEventListener('click', () => { CZ.Audio.init(); startGame(false); });
    $('#btnHelp').addEventListener('click', () => CZ.UI.modal({ title: 'Jak hrát', html: HELP }));
    let last = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!playing) cam.yaw += dt * 0.05;
      update(dt);
      render();
      requestAnimationFrame(frame);
    }
    CZ.Game.demo(); spawnNPCs(); // scéna za titulkem, bez ukládání
    requestAnimationFrame(frame);
    window.CZ_DEBUG = { player, cam, get npcs() { return npcs; }, get visit() { return visit; }, act, toggleCam, startGame, forceVisit(k) { startVisit(k); }, forceStory() { storyT = 0; } };
  }
  window.addEventListener('load', boot);
})(window.CZ);
