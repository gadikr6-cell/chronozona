// Chronozóna – minihry (2D canvas overlay) a zvuk (WebAudio syntéza, žádné soubory).
'use strict';
(function (CZ) {
  const $ = (s) => document.querySelector(s);
  const LW = 800, LH = 500; // logické rozlišení miniher

  // ================= ZVUK =================
  const A = CZ.Audio = {
    ctx: null, muted: false, beatTimer: null,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
    },
    beep(f, d = .12, type = 'square', vol = .08, slide) {
      if (!this.ctx || this.muted) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + .02);
    },
    noise(d = .1, vol = .06, hp = 1000) {
      if (!this.ctx || this.muted) return;
      const c = this.ctx, n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), ch = b.getChannelData(0);
      for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol; s.buffer = b; s.connect(f).connect(g).connect(c.destination); s.start();
    },
    click() { this.beep(900, .04, 'square', .04); },
    cash() { this.beep(988, .08, 'square', .06); setTimeout(() => this.beep(1319, .14, 'square', .06), 70); },
    fail() { this.beep(220, .25, 'sawtooth', .06, 110); },
    bark() { this.beep(420, .09, 'sawtooth', .1, 250); setTimeout(() => this.beep(380, .1, 'sawtooth', .1, 220), 160); },
    siren() { for (let i = 0; i < 4; i++) setTimeout(() => this.beep(i % 2 ? 660 : 880, .32, 'triangle', .06), i * 330); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.beep(f, .25, 'square', .07), i * 150)); },
    startBeat(bpm = 126) {
      this.stopBeat(); let step = 0;
      this.beatTimer = setInterval(() => {
        if (!this.ctx || this.muted) { step++; return; }
        if (step % 2 === 0) this.beep(110, .16, 'sine', .35, 40);
        else this.noise(.05, .05, 6000);
        if (step % 8 === 3) this.beep(CZ.pick([220, 247, 196, 262]), .18, 'sawtooth', .03);
        step++;
      }, 60000 / bpm / 2);
    },
    stopBeat() { if (this.beatTimer) clearInterval(this.beatTimer); this.beatTimer = null; },
  };

  // ================= HUDBA NA POZADÍ =================
  // Klidná melodická smyčka generovaná WebAudio: akordy Am–F–C–G a pentatonická melodie. Během miniher pauza.
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const PENTA = [69, 72, 74, 76, 79, 81, 84];
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const Music = CZ.Music = {
    on: false, paused: false, timer: null, step: 0, mel: 2, gain: null,
    start() {
      if (Music.on || !A.ctx) return; Music.on = true;
      Music.gain = A.ctx.createGain(); Music.gain.gain.value = 0.9; Music.gain.connect(A.ctx.destination);
      Music.timer = setInterval(Music.tick, 60000 / 84 / 2); // osminy, 84 BPM
    },
    pause() { Music.paused = true; }, resume() { Music.paused = false; },
    note(f, t0, dur, type, vol, attack) {
      const c = A.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(Music.gain); o.start(t0); o.stop(t0 + dur + 0.05);
    },
    tick() {
      const s = Music.step++;
      if (!A.ctx || A.muted || Music.paused || A.beatTimer || document.hidden) return;
      const t0 = A.ctx.currentTime + 0.02, bar = Math.floor(s / 8) % 4, ch = CHORDS[bar];
      const night = CZ.Game.S && CZ.Game.S.phase === 'night';
      if (s % 8 === 0) for (const m of ch) Music.note(mtof(m - 12), t0, 5.4, 'sine', 0.018, 0.8);       // pad
      if (s % 8 === 0) Music.note(mtof(ch[0] - 24), t0, 2.6, 'triangle', 0.03, 0.05);               // bas
      if (s % 2 === 0 && Math.random() < (night ? 0.45 : 0.65)) {                                      // melodie
        Music.mel = CZ.clamp(Music.mel + Math.floor(Math.random() * 3) - 1, 0, PENTA.length - 1);
        Music.note(mtof(PENTA[Music.mel] - (night ? 12 : 0)), t0, 0.9, 'triangle', 0.022, 0.01);
      }
    },
  };

  // ================= RUNNER =================
  const MG = CZ.MG = { active: false };
  let cur = null, raf = 0, last = 0, resolveFn = null;
  const cv = () => $('#mgCanvas');

  function fit() {
    const c = cv(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth, h = c.clientHeight;
    c.width = Math.max(1, Math.floor(w * dpr)); c.height = Math.max(1, Math.floor(h * dpr));
  }
  function toLogic(e) { const c = cv(), r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * LW, y: (e.clientY - r.top) / r.height * LH }; }

  MG.start = function (type, opts) {
    return new Promise((res) => {
      const g = GAMES[type](opts || {});
      cur = g; resolveFn = res; MG.active = true; CZ.paused = true; Music.pause();
      g.t = 0; g.msgs = []; g.state = 'intro';
      $('#mgTitle').textContent = g.title; $('#mgInfo').textContent = '';
      $('#mgIntroText').innerHTML = g.intro;
      $('#mgIntro').classList.remove('hidden'); $('#mgResult').classList.add('hidden');
      const ctrl = $('#mgCtrl'); ctrl.innerHTML = '';
      for (const b of g.buttons || []) {
        const e = document.createElement('button'); e.className = 'mgbtn ' + (b.cls || ''); e.innerHTML = b.label; e.dataset.id = b.id;
        e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); if (g.state === 'run') g.down && g.down(g, b.id); });
        e.addEventListener('pointerup', (ev) => { ev.preventDefault(); if (g.state === 'run') g.up && g.up(g, b.id); });
        e.addEventListener('pointerleave', () => { if (g.state === 'run') g.up && g.up(g, b.id); });
        ctrl.appendChild(e);
      }
      $('#mg').classList.remove('hidden');
      fit();
      g.init && g.init(g);
      draw();
    });
  };
  function begin() {
    if (!cur) return; CZ.Audio.init(); CZ.Audio.click();
    $('#mgIntro').classList.add('hidden'); cur.state = 'run'; cur.onStart && cur.onStart(cur);
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function loop(now) {
    if (!cur) return;
    const dt = Math.min(0.05, (now - last) / 1000) * (MG.timeScale || 1); last = now;
    if (cur.state === 'run') {
      cur.t += dt; cur.update(cur, dt);
      cur.msgs = cur.msgs.filter(m => (m.life -= dt) > 0);
      if (cur.done) finish();
    }
    draw();
    if (cur && cur.state !== 'closed') raf = requestAnimationFrame(loop);
  }
  function draw() {
    const c = cv(), ctx = c.getContext('2d'); if (!cur) return;
    ctx.setTransform(c.width / LW, 0, 0, c.height / LH, 0, 0);
    cur.draw(cur, ctx);
    for (const m of cur.msgs) { // plovoucí hlášky
      ctx.globalAlpha = Math.min(1, m.life * 2); ctx.font = 'bold ' + (m.size || 26) + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.strokeText(m.text, m.x, m.y - (1.6 - m.life) * 30);
      ctx.fillStyle = m.col || '#fff'; ctx.fillText(m.text, m.x, m.y - (1.6 - m.life) * 30); ctx.globalAlpha = 1;
    }
  }
  function say(g, text, x, y, col, size) { g.msgs.push({ text, x: x == null ? LW / 2 : x, y: y == null ? LH / 2 : y, col, size, life: 1.6 }); }
  function finish() {
    const g = cur; g.state = 'result'; g.resAt = performance.now(); CZ.Audio.stopBeat();
    const r = g.result(g); g.res = r;
    $('#mgResultText').innerHTML = (r.busted ? '<div class="big bad">🚨 BUSTED</div>' : '<div class="big ' + (r.pay > 0 ? 'good' : 'bad') + '">' + (r.pay >= 0 ? '+' : '') + CZ.fmt(r.pay) + '</div>') + '<p>' + r.text + '</p>';
    $('#mgResult').classList.remove('hidden');
    if (r.busted) CZ.Audio.siren(); else if (r.pay > 0) CZ.Audio.cash(); else CZ.Audio.fail();
  }
  function close(result) {
    const g = cur; if (!g) return;
    g.state = 'closed'; cancelAnimationFrame(raf); CZ.Audio.stopBeat();
    $('#mg').classList.add('hidden'); cur = null; MG.active = false; CZ.paused = CZ.UI.open; Music.resume();
    const r = resolveFn; resolveFn = null; r && r(result);
  }
  MG.debug = () => cur;
  MG.init = function () {
    $('#mgStart').addEventListener('click', begin);
    $('#mgDone').addEventListener('click', () => close(cur && cur.res));
    $('#mgQuit').addEventListener('click', () => {
      if (!cur) return;
      if (cur.state === 'run' && cur.quitFinishes) { cur.done = true; return; }
      if (cur.state === 'result') return close(cur.res);
      close(null);
    });
    const c = cv();
    c.addEventListener('pointerdown', (e) => { e.preventDefault(); if (cur && cur.state === 'run' && cur.tap) { const p = toLogic(e); cur.tap(cur, p.x, p.y); } if (cur && cur.state === 'run' && cur.canvasHold) cur.down(cur, 'hold'); });
    c.addEventListener('pointerup', (e) => { e.preventDefault(); if (cur && cur.state === 'run' && cur.canvasHold) cur.up(cur, 'hold'); });
    window.addEventListener('keydown', (e) => {
      if (!cur) return;
      if (cur.state === 'intro' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return begin(); }
      if (cur.state === 'result' && e.key === 'Enter' && performance.now() - cur.resAt > 700) { e.preventDefault(); return close(cur.res); }
      const id = cur.keys && cur.keys[e.key]; if (id && cur.state === 'run' && !e.repeat) { e.preventDefault(); cur.down(cur, id); }
    });
    window.addEventListener('keyup', (e) => { if (!cur) return; const id = cur.keys && cur.keys[e.key]; if (id && cur.state === 'run') cur.up && cur.up(cur, id); });
    window.addEventListener('resize', () => { if (cur) { fit(); draw(); } });
  };

  // ---------- pomocné kreslení ----------
  function bg(ctx, c1, c2) { const gr = ctx.createLinearGradient(0, 0, 0, LH); gr.addColorStop(0, c1); gr.addColorStop(1, c2); ctx.fillStyle = gr; ctx.fillRect(0, 0, LW, LH); }
  function bar(ctx, x, y, w, h, v, col) { ctx.fillStyle = '#0008'; ctx.fillRect(x, y, w, h); ctx.fillStyle = col; ctx.fillRect(x, y, w * CZ.clamp(v, 0, 1), h); ctx.strokeStyle = '#fff6'; ctx.strokeRect(x, y, w, h); }
  function hud(ctx, left, right) {
    ctx.fillStyle = '#000a'; ctx.fillRect(0, 0, LW, 40); ctx.font = 'bold 22px system-ui, sans-serif'; ctx.fillStyle = '#fff';
    ctx.textAlign = 'left'; ctx.fillText(left, 14, 28); ctx.textAlign = 'right'; ctx.fillText(right, LW - 14, 28);
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function emoji(ctx, e, x, y, s) { ctx.font = s + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, x, y); ctx.textBaseline = 'alphabetic'; }

  // ================= MINIHRY =================
  const GAMES = {};

  // ---- 1) SVAŘOVÁNÍ u Fukese ----
  GAMES.weld = (o) => ({
    title: '🔥 Svařování v RG studiu',
    intro: '<p>Zákazník přivezl do RG studia rozlomený rám čtyřkolky. Chce to do večera, než začne party.</p><p><b>Drž tlačítko</b> (nebo mezerník / prst na obraze) = hořák přitápí. Pusť = chladne.</p><p>Drž ručičku teploty v <b style="color:#5f5">zeleném pásmu</b>. Moc horko = propálíš, moc studeno = studený spoj.</p>',
    buttons: [{ id: 'hold', label: '🔥 DRŽ HOŘÁK', cls: 'wide hot' }], keys: { ' ': 'hold', 'e': 'hold' }, canvasHold: true,
    dur: 12, h: 0.35, c: 0.5, hold: false, good: 0, bead: [], sparks: [],
    down(g) { g.hold = true; }, up(g) { g.hold = false; },
    update(g, dt) {
      g.c = 0.5 + 0.25 * Math.sin(g.t * 1.25) + 0.1 * Math.sin(g.t * 3.3 + 1);
      g.h = CZ.clamp(g.h + (g.hold ? 0.8 : -0.62) * dt, 0, 1);
      const d = g.h - g.c, ok = Math.abs(d) < 0.11;
      if (ok) g.good += dt;
      g.bead.push({ x: g.t / g.dur, q: ok ? 1 : d > 0 ? 2 : 0 });
      if (g.hold) { for (let i = 0; i < 3; i++) g.sparks.push({ x: 0, y: 0, vx: CZ.rand(-200, 200), vy: CZ.rand(-260, 40), life: CZ.rand(.2, .5) }); if (Math.random() < .3) CZ.Audio.noise(.04, .02, 3000); }
      g.sparks = g.sparks.filter(s => (s.life -= dt) > 0); for (const s of g.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 600 * dt; }
      if (!ok && !g.msgs.length && Math.random() < dt * 1.5) say(g, d > 0 ? 'PROPALUJEŠ!' : 'Studenej spoj!', 360, 140, d > 0 ? '#f84' : '#8cf', 24);
      if (g.t >= g.dur) g.done = true;
    },
    draw(g, ctx) {
      bg(ctx, '#1d1f24', '#0e0f12');
      ctx.fillStyle = '#7d8288'; ctx.fillRect(60, 200, 560, 70); ctx.fillStyle = '#6c7177'; ctx.fillRect(60, 270, 560, 70);
      ctx.fillStyle = '#222'; ctx.fillRect(60, 266, 560, 8);
      for (const b of g.bead) { ctx.fillStyle = b.q === 1 ? '#d9dde2' : b.q === 2 ? '#2b1a12' : '#5c6066'; ctx.fillRect(60 + b.x * 560, 262, 3, 16); }
      const tx = 60 + Math.min(1, g.t / g.dur) * 560;
      if (g.hold) { const gr = ctx.createRadialGradient(tx, 270, 2, tx, 270, 60); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, '#9cf'); gr.addColorStop(1, '#0000'); ctx.fillStyle = gr; ctx.fillRect(tx - 60, 210, 120, 120); }
      ctx.fillStyle = '#ffb347'; for (const s of g.sparks) ctx.fillRect(tx + s.x, 270 + s.y, 3, 3);
      ctx.fillStyle = '#444'; ctx.save(); ctx.translate(tx, 270); ctx.rotate(-0.7); ctx.fillRect(-6, -110, 12, 100); ctx.restore();
      // teploměr
      const gx = 680, gy = 80, gh = 360;
      ctx.fillStyle = '#000a'; ctx.fillRect(gx, gy, 60, gh);
      ctx.fillStyle = '#2e7d32'; ctx.fillRect(gx, gy + (1 - g.c - 0.11) * gh, 60, 0.22 * gh);
      ctx.fillStyle = '#fff'; ctx.fillRect(gx - 8, gy + (1 - g.h) * gh - 3, 76, 6);
      ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#f84'; ctx.fillText('HORKO', gx + 30, gy - 8); ctx.fillStyle = '#8cf'; ctx.fillText('STUDENO', gx + 30, gy + gh + 22);
      hud(ctx, 'Kvalita: ' + Math.round(g.good / Math.max(g.t, .01) * 100) + ' %', '⏱ ' + Math.max(0, g.dur - g.t).toFixed(1) + ' s');
    },
    result(g) {
      const q = g.good / g.dur; const pay = Math.round((700 + 2600 * q) * (o.weldBonus ? 1.3 : 1) / 10) * 10;
      const text = q > .8 ? 'Krásnej svár. Zákazník fotí rám na Instagram a označuje RG studio.' : q > .5 ? 'Drží to. Asi. Zákazník zaplatil a rychle odjel.' : 'Rám se rozpadl už na dvoře. Zákazník zaplatil aspoň za snahu a za pivo.';
      return { pay, score: q, text };
    },
  });

  // ---- 2) OPRAVA AUTA u Zdeny ----
  const TOOLS = [['🔧', 'Klíč'], ['🪛', 'Šroubovák'], ['🔨', 'Kladivo'], ['🛢️', 'Olej'], ['🔋', 'Baterie'], ['🛞', 'Kolo'], ['🧯', 'Hasičák'], ['🧽', 'Houbička']];
  const WRONG = ['To je {x}, ty debile!', '{x}?! Na brzdy?!', 'Zdena: „{x}… fakt?“', 'Tohle by podal i Fukes.'];
  GAMES.repair = (o) => ({
    title: '🔧 Melouch u Zdeny',
    intro: '<p>Zdena leží pod autem a volá, co potřebuje. <b>Podej správné nářadí</b>, než mu dojde trpělivost.</p><p>8 požadavků, každý je rychlejší.</p>',
    buttons: [0, 1, 2, 3].map(i => ({ id: 'b' + i, label: '…', cls: 'tool' })), keys: { '1': 'b0', '2': 'b1', '3': 'b2', '4': 'b3' },
    round: -1, ok: 0, lim: 2.4, left: 2.4, want: 0, opts: [], flash: 0, lastOk: true,
    onStart(g) { next(g); },
    down(g, id) {
      const i = +id.slice(1), pick = g.opts[i];
      if (pick === g.want) { g.ok++; g.lastOk = true; say(g, CZ.pick(['Jo!', 'Přesně!', 'Šikula!', 'Tak to se mi líbí']), 400, 420, '#7f7'); CZ.Audio.beep(880, .07); }
      else { g.lastOk = false; say(g, CZ.pick(WRONG).replace('{x}', TOOLS[pick][1]), 400, 420, '#f77'); CZ.Audio.fail(); }
      next(g);
    },
    update(g, dt) { g.left -= dt; g.flash = Math.max(0, g.flash - dt); if (g.left <= 0) { say(g, 'Zdena: „Spíš?!“', 400, 420, '#fc6'); CZ.Audio.fail(); next(g); } },
    draw(g, ctx) {
      bg(ctx, '#3a3c40', '#24262a');
      ctx.fillStyle = '#c43b2a'; ctx.fillRect(170, 330, 460, 14);
      ctx.fillStyle = '#2f5fa8'; rr(ctx, 190, 230, 420, 90, 26); ctx.fill(); rr(ctx, 270, 180, 250, 70, 24); ctx.fill();
      ctx.fillStyle = '#9cc4e8'; rr(ctx, 290, 192, 95, 48, 10); ctx.fill(); rr(ctx, 400, 192, 100, 48, 10); ctx.fill();
      ctx.fillStyle = '#151515'; ctx.beginPath(); ctx.arc(280, 322, 34, 0, 7); ctx.arc(520, 322, 34, 0, 7); ctx.fill();
      ctx.fillStyle = '#284a90'; ctx.fillRect(400, 344, 150, 22); ctx.fillStyle = '#e8bf9a'; ctx.beginPath(); ctx.arc(560, 355, 13, 0, 7); ctx.fill(); // Zdena pod autem
      if (g.round < 8) {
        ctx.fillStyle = '#fff'; rr(ctx, 210, 60, 380, 80, 18); ctx.fill(); ctx.beginPath(); ctx.moveTo(520, 140); ctx.lineTo(560, 140); ctx.lineTo(560, 175); ctx.fill();
        ctx.fillStyle = '#111'; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'left'; ctx.fillText('Podej: ' + TOOLS[g.want][1] + '!', 300, 110);
        ctx.fillStyle = '#111'; emoji(ctx, TOOLS[g.want][0], 255, 100, 44);
        bar(ctx, 210, 150, 290, 10, g.left / g.lim, g.left / g.lim > .35 ? '#7c7' : '#e55');
      }
      hud(ctx, 'Správně: ' + g.ok + ' / 8', 'Kolo ' + Math.min(8, g.round + 1) + ' / 8');
    },
    result(g) {
      const pay = Math.round((500 + 350 * g.ok) * (o.zdenaBonus ? 1.3 : 1) / 10) * 10;
      const text = g.ok >= 7 ? 'Zdena: „Ty bys moh dělat u mě. Na plný úvazek.“' : g.ok >= 4 ? 'Auto jede. Trochu cinká, ale jede.' : 'Zdena to po tobě musel celé předělat. Zaplatil ti aspoň za snahu.';
      return { pay, score: g.ok / 8, text };
    },
  });
  function next(g) {
    g.round++; if (g.round >= 8) { g.round = 8; g.done = true; return; }
    g.lim = Math.max(1.3, 2.5 - g.round * 0.15); g.left = g.lim; // round 0..7
    const idx = [...TOOLS.keys()].sort(() => Math.random() - .5).slice(0, 4);
    g.want = CZ.pick(idx); g.opts = idx;
    document.querySelectorAll('#mgCtrl .mgbtn').forEach((b, i) => { b.innerHTML = '<span class="em">' + TOOLS[idx[i]][0] + '</span>' + TOOLS[idx[i]][1]; });
  }

  // ---- 3) BAGROVÁNÍ ----
  const tipX = (a) => CZ.lerp(115, 685, a);
  GAMES.dig = (o) => ({
    gold: o.gold,
    title: '🚜 Bagrování pro Bagry Moravia',
    intro: '<p>Bagry mají zakázku, ale šéf řeší, jakou barvu LED dát pod bagr. Kopeš ty.</p><p>Rameno se samo kývá. Zmáčkni <b>LOPATA</b> nad <b>jámou</b> = nabrat, nad <b>náklaďákem</b> = vysypat.</p><p>⚠️ Uprostřed parkuje šéfův Mercedes. Nevysypávej na něj hlínu.</p>',
    buttons: [{ id: 'go', label: '🪣 LOPATA', cls: 'wide' }], keys: { ' ': 'go', 'e': 'go' }, canvasHold: false,
    dur: 35, a: 0.5, dir: 1, full: false, loads: 0, pen: 0, heap: 0, merc: 0,
    tap(g) { this.down(g, 'go'); },
    down(g) {
      const a = g.a;
      if (!g.full) {
        if (a < 0.2) { g.full = true; CZ.Audio.noise(.15, .06, 400); say(g, 'Nabráno', 130, 230, '#fc6'); }
        else say(g, 'Naprázdno…', tipX(a), 160, '#ddd');
      } else {
        if (a > 0.8) { g.full = false; g.loads++; g.heap++; CZ.Audio.noise(.25, .08, 300); say(g, '+1 fůra', 685, 230, '#7f7'); }
        else if (a > 0.55 && a < 0.72) { g.full = false; g.pen += 400; g.merc++; CZ.Audio.fail(); say(g, 'HLÍNA NA MERCEDESU!', 470, 250, '#f55', 30); }
        else { g.full = false; CZ.Audio.noise(.2, .05, 300); say(g, 'Vysypáno vedle', tipX(a), 200, '#f96'); }
      }
    },
    update(g, dt) {
      const sp = 0.5 + g.loads * 0.06;
      g.a += g.dir * sp * dt; if (g.a > 1) { g.a = 1; g.dir = -1; } if (g.a < 0) { g.a = 0; g.dir = 1; }
      if (g.t >= g.dur || g.loads >= 10) g.done = true;
    },
    draw(g, ctx) {
      bg(ctx, '#8fc3e8', '#cfe6f5');
      ctx.fillStyle = '#7a6a45'; ctx.fillRect(0, 380, LW, 120);
      ctx.fillStyle = '#3d2f1d'; ctx.beginPath(); ctx.ellipse(115, 392, 95, 28, 0, 0, 7); ctx.fill();
      // šéfův Mercedes
      ctx.fillStyle = '#1e1e1e'; rr(ctx, 405, 340, 130, 36, 14); ctx.fill(); rr(ctx, 432, 316, 76, 30, 10); ctx.fill();
      ctx.fillStyle = '#9cc4e8'; rr(ctx, 440, 322, 28, 18, 4); ctx.fill(); rr(ctx, 472, 322, 28, 18, 4); ctx.fill();
      ctx.fillStyle = '#111'; for (const x of [430, 510]) { ctx.beginPath(); ctx.arc(x, 377, 12, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#6b5233'; for (let i = 0; i < g.merc; i++) { ctx.beginPath(); ctx.ellipse(445 + i * 22, 316, 24, 13, 0, Math.PI, 0); ctx.fill(); }
      // náklaďák
      ctx.fillStyle = '#2d5aa0'; ctx.fillRect(600, 300, 170, 70); ctx.fillRect(560, 320, 45, 50);
      ctx.fillStyle = '#9cc4e8'; ctx.fillRect(566, 326, 30, 18);
      ctx.fillStyle = '#6b5233'; ctx.beginPath(); ctx.ellipse(685, 300, Math.min(80, 15 + g.heap * 8), Math.min(40, 6 + g.heap * 4), 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#111'; for (const x of [585, 650, 740]) { ctx.beginPath(); ctx.arc(x, 372, 16, 0, 7); ctx.fill(); }
      // bagr
      ctx.fillStyle = '#222'; rr(ctx, 205, 352, 170, 28, 13); ctx.fill();
      ctx.fillStyle = g.gold ? '#f5c542' : '#e7b416'; ctx.fillRect(215, 300, 150, 54);
      ctx.fillStyle = '#333a44'; ctx.fillRect(225, 250, 58, 52); ctx.fillStyle = '#9cc4e8'; ctx.fillRect(233, 258, 42, 26);
      const tx = tipX(g.a), ty = 330 - Math.sin(g.a * Math.PI) * 130, sx = 335, sy = 300;
      const ex = (sx + tx) / 2 + (tx < sx ? 20 : -20), ey = Math.min(sy, ty) - 75;
      ctx.strokeStyle = '#e7b416'; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(tx, ty - 10); ctx.stroke();
      ctx.fillStyle = '#444'; ctx.beginPath(); ctx.moveTo(tx - 26, ty - 6); ctx.lineTo(tx + 26, ty - 6); ctx.lineTo(tx + 16, ty + 26); ctx.lineTo(tx - 20, ty + 22); ctx.fill();
      if (g.full) { ctx.fillStyle = '#6b5233'; ctx.beginPath(); ctx.ellipse(tx, ty - 4, 25, 11, 0, Math.PI, 0); ctx.fill(); }
      ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#000';
      ctx.fillText('JÁMA', 115, 450); ctx.fillText('ŠÉFŮV MERCEDES', 470, 450); ctx.fillText('NÁKLAĎÁK', 685, 450);
      hud(ctx, 'Fůry: ' + g.loads + (g.pen ? '  ·  škody ' + g.pen + ' Kč' : ''), '⏱ ' + Math.max(0, g.dur - g.t).toFixed(1) + ' s');
    },
    result(g) {
      const pay = Math.max(0, 450 * g.loads + (g.loads >= 8 ? 1200 : 0) - g.pen);
      const text = g.loads === 0 && !g.merc ? 'Ani jedna fůra. Bagry Moravia ti zaplatily úsměvem. A ten taky nebyl upřímnej.' : g.merc ? 'Šéf Bagrů našel hlínu na Mercedesu. Řekl „to je patina“ a srazil ti ' + g.pen + ' Kč.' : g.loads >= 8 ? 'Šéf Bagrů: „Ty bagruješ líp než my.“ Pravda.' : 'Pár fůr to bylo. Bagry jsou i tak spokojený, hlavně že nemusely samy.';
      return { pay, score: g.loads / 10, text };
    },
  });

  // ---- 4) ŘEZÁNÍ DŘEVA u Laďa ----
  GAMES.saw = (o) => {
    const f = CZ.rand(0.8, 1.4), price = Math.round(380 * f / 10) * 10, fukes = o.buyer !== 'Laďo';
    return {
      title: fukes ? '🪚 Řezání dřeva pro Fukese' : '🪚 Řezání dřeva pro Laďa',
      intro: (fukes ? '<p>Fukes: <i>„Nařež mi pár špalků, zaplatím férově. Čestný dřevařský.“</i></p><p>Slibuje <b>' + price + ' Kč</b> za špalek. Slibuje.</p>'
        : '<p>Laďo převzal Fukesův sklad: <i>„Nařež mi pár špalků. V pohodě.“</i></p><p>Vykupuje za <b>' + price + ' Kč</b> za špalek.</p>') + '<p>Střídej <b>◀ TAM</b> a <b>ZPĚT ▶</b> (šipky / A-D). Dvakrát stejně = pila se zasekne.</p>',
      buttons: [{ id: 'L', label: '◀ TAM', cls: 'half' }, { id: 'R', label: 'ZPĚT ▶', cls: 'half' }], keys: { ArrowLeft: 'L', ArrowRight: 'R', a: 'L', d: 'R' },
      dur: 20, prog: 0, logs: 0, last: null, jam: 0, sawX: 0, dust: [],
      down(g, id) {
        if (g.jam > 0) return;
        if (id === g.last) { g.jam = 0.45; say(g, 'Zasekla se!', 400, 160, '#f77'); CZ.Audio.fail(); g.last = null; return; }
        g.last = id; g.prog += 1 / 14; g.sawX = id === 'L' ? -1 : 1; CZ.Audio.noise(.06, .05, 1800);
        for (let i = 0; i < 4; i++) g.dust.push({ x: 400 + CZ.rand(-20, 20), y: 280, vx: CZ.rand(-80, 80), vy: CZ.rand(20, 120), life: .8 });
        if (g.prog >= 1) { g.prog = 0; g.logs++; say(g, '+1 špalek', 400, 150, '#7f7'); CZ.Audio.beep(660, .1); }
      },
      update(g, dt) {
        g.jam = Math.max(0, g.jam - dt); g.dust = g.dust.filter(d => (d.life -= dt) > 0);
        for (const d of g.dust) { d.x += d.vx * dt; d.y += d.vy * dt; }
        if (g.t >= g.dur) g.done = true;
      },
      draw(g, ctx) {
        bg(ctx, '#9ccbe8', '#e0f0e0');
        ctx.fillStyle = '#5f8f3a'; ctx.fillRect(0, 360, LW, 140);
        ctx.fillStyle = '#7a5a38'; ctx.fillRect(250, 300, 20, 80); ctx.fillRect(530, 300, 20, 80);
        ctx.fillStyle = '#9b6b3c'; rr(ctx, 160, 240, 480, 60, 28); ctx.fill();
        ctx.fillStyle = '#d9b07a'; ctx.beginPath(); ctx.ellipse(160, 270, 18, 30, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#5a3a1a'; ctx.fillRect(398, 240, 4, 60 * g.prog);
        const sx = 400 + g.sawX * 60 * (g.jam > 0 ? .2 : 1);
        ctx.fillStyle = '#b9c0c8'; ctx.beginPath(); ctx.moveTo(sx - 150, 230 + g.prog * 50); ctx.lineTo(sx + 150, 230 + g.prog * 50); ctx.lineTo(sx + 150, 250 + g.prog * 50); ctx.lineTo(sx - 150, 250 + g.prog * 50); ctx.fill();
        ctx.fillStyle = '#c0392b'; rr(ctx, sx + 140, 215 + g.prog * 50, 60, 40, 10); ctx.fill(); rr(ctx, sx - 200, 215 + g.prog * 50, 60, 40, 10); ctx.fill();
        ctx.fillStyle = '#e8c890'; for (const d of g.dust) ctx.fillRect(d.x, d.y, 4, 4);
        for (let i = 0; i < g.logs; i++) { ctx.fillStyle = '#9b6b3c'; ctx.beginPath(); ctx.arc(60 + (i % 6) * 34, 450 - Math.floor(i / 6) * 30, 15, 0, 7); ctx.fill(); }
        bar(ctx, 250, 60, 300, 14, g.prog, '#e8b04a');
        hud(ctx, 'Špalky: ' + g.logs + ' × ' + price + ' Kč', '⏱ ' + Math.max(0, g.dur - g.t).toFixed(1) + ' s');
      },
      result(g) {
        const full = g.logs * price;
        if (fukes && o.cheat && full > 0) {
          const cut = Math.round(full * CZ.rand(0.2, 0.45) / 10) * 10;
          const why = CZ.pick(['špalky jsou prý mokrý', 'jeho metr říká, že jsou krátký', 'prý mu „zvedli cenu benzínu“', 'prý jsi řezal „moc nahlas“']);
          return { pay: full - cut, cheated: cut, score: g.logs / 10, text: 'Slíbil ' + CZ.fmt(full) + ', ale ' + why + ', takže strhl <b>' + CZ.fmt(cut) + '</b>. Typický Vyjebanec Fukes.' };
        }
        const text = fukes ? 'Fukes zaplatil celou částku. Divně se při tom tvářil. Asi ho bolí zub.' : g.logs >= 8 ? 'Laďo: „V pohodě. Fakt v pohodě.“' : 'Laďo kývl. V pohodě.';
        return { pay: full, score: g.logs / 10, text };
      },
    };
  };

  // ---- 5) NOČNÍ DISKOTÉKA v RG studiu ----
  GAMES.disco = (o) => ({
    title: '🪩 Noční diskotéka – RG studio',
    intro: '<p>Světla, bass, Chronozóna tancuje. Oficiálně je to „nahrávací session“.</p><ul><li>Klepni na hosta s 🍺 = prodáš pití</li><li>Klepni na hosta s 🍬 = tajný kšeft (velké peníze, roste podezření)</li><li>🐕 Psi štěkají = <b>za 2 s jedou fízlové</b>. Během 🚨 neprodávej bonbóny!</li><li>🥸 Fízl v civilu netančí, má knír a sluneční brýle. Jemu nikdy.</li><li>Podezření 100 % = razie.</li></ul>',
    buttons: [{ id: 'end', label: '⏹ Zavřít podnik dřív', cls: 'wide dark' }], keys: {}, quitFinishes: true,
    dur: 75, guests: [], spawn: 0, cash: 0, heat: CZ.clamp((o.heat || 0) * 0.6, 0, 60), peak: 0, entry: 0, drinks: 0, sold: 0,
    raid: 0, warn: 0, nextRaid: CZ.rand(12, 20), busted: false, bustText: '', lost: 0, beat: 0,
    onStart() { CZ.Audio.startBeat(126); },
    down(g, id) { if (id === 'end') g.done = true; },
    tap(g, x, y) {
      let best = null, bd = 48;
      for (const q of g.guests) { const d = Math.hypot(q.x - x, q.y - 12 - y); if (d < bd && q.req) { bd = d; best = q; } }
      if (!best) return;
      if (best.req === 'drink') { g.cash += 70; g.drinks++; best.req = null; CZ.Audio.beep(1200, .05); say(g, '+70', best.x, best.y - 40, '#9f9', 20); return; }
      if (best.req === 'candy') {
        if (best.cop) { g.busted = true; g.bustText = 'Prodal jsi bonbón fízlovi v civilu. Ten knír byl fakt nalepenej.'; g.done = true; return; }
        if (g.raid > 0) { g.busted = true; g.bustText = 'Prodával jsi bonbóny přímo před zásahovkou. Psi štěkali, ty jsi neposlouchal.'; g.done = true; return; }
        const p = o.premium ? 600 : 420; g.cash += p; g.sold++; g.heat = Math.min(100, g.heat + 9); best.req = null;
        CZ.Audio.cash(); say(g, '+' + p, best.x, best.y - 40, '#f9f', 22);
        if (g.heat >= 100) { g.warn = 0.01; }
      }
    },
    update(g, dt) {
      g.beat += dt;
      g.spawn -= dt;
      const rate = o.promo ? 0.75 : 1.15;
      if (g.spawn <= 0 && g.guests.length < 24 && g.t < g.dur - 8) {
        g.spawn = CZ.rand(rate * .7, rate * 1.3);
        const cop = Math.random() < 0.06 + g.heat / 900;
        g.guests.push({ x: 400 + CZ.rand(-30, 30), y: 490, tx: CZ.rand(120, 680), ty: CZ.rand(140, 400), cop, req: null, reqT: 0, hue: Math.floor(CZ.rand(0, 360)), cool: CZ.rand(1, 4), leave: CZ.rand(25, 50) });
        g.cash += 50; g.entry++;
      }
      for (const q of g.guests) {
        const dx = q.tx - q.x, dy = q.ty - q.y, d = Math.hypot(dx, dy);
        if (d > 3) { q.x += dx / d * 140 * dt; q.y += dy / d * 140 * dt; }
        q.leave -= dt; if (q.leave < 0) { q.tx = 400; q.ty = 520; }
        if (q.req) { q.reqT -= dt; if (q.reqT <= 0) q.req = null; }
        else if (d < 4) { q.cool -= dt; if (q.cool <= 0) { q.cool = CZ.rand(3, 7); q.req = (q.cop || Math.random() < 0.3) ? 'candy' : 'drink'; q.reqT = q.req === 'candy' ? 4.5 : 3.5; } }
      }
      g.guests = g.guests.filter(q => q.y < 515);
      g.heat = Math.max(0, g.heat - 2.2 * dt); g.peak = Math.max(g.peak, g.heat);
      // policejní nájezdy
      if (g.raid > 0) { g.raid -= dt; if (g.raid <= 0) say(g, 'Fízlové odjeli 😮‍💨', 400, 250, '#9cf'); }
      else if (g.warn > 0) { g.warn -= dt; if (g.warn <= 0) { g.raid = 6; CZ.Audio.siren(); } }
      else { g.nextRaid -= dt * (1 + g.heat / 60); if (g.nextRaid <= 0 || g.heat >= 100) { g.warn = 2; g.nextRaid = CZ.rand(14, 22); CZ.Audio.bark(); say(g, '🐕 PSI ŠTĚKAJÍ!', 400, 220, '#fc6', 32); if (g.heat >= 100) g.heat = 80; } }
      if (g.t >= g.dur) g.done = true;
    },
    draw(g, ctx) {
      ctx.fillStyle = '#0b0614'; ctx.fillRect(0, 0, LW, LH);
      const pulse = (Math.sin(g.beat * Math.PI * 4.2) + 1) / 2;
      for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) {
        const h = (i * 37 + j * 53 + Math.floor(g.beat * 2.1) * 90) % 360;
        ctx.fillStyle = 'hsla(' + h + ',90%,' + (25 + ((i + j + Math.floor(g.beat * 4.2)) % 3) * 10 * pulse) + '%,0.9)';
        ctx.fillRect(100 + i * 60, 120 + j * 50, 58, 48);
      }
      ctx.fillStyle = '#7c3aed'; ctx.fillRect(0, 100, LW, 4); ctx.fillStyle = '#c026d3'; ctx.fillRect(0, 462, LW, 4);
      ctx.fillStyle = '#222'; rr(ctx, 320, 48, 160, 46, 8); ctx.fill(); ctx.fillStyle = '#555'; ctx.fillRect(340, 56, 120, 10);
      ctx.fillStyle = '#141414'; ctx.beginPath(); ctx.arc(400, 40, 15, 0, 7); ctx.fill(); emoji(ctx, '🎧', 400, 26, 22);
      ctx.fillStyle = '#dcdcdc'; ctx.beginPath(); ctx.arc(400, 300, 12 + pulse * 3, 0, 7); ctx.fill();
      for (const q of g.guests) {
        const dancing = !q.cop && Math.hypot(q.tx - q.x, q.ty - q.y) < 4;
        const bob = dancing ? Math.sin(g.beat * 13 + q.hue) * 5 : 0;
        ctx.fillStyle = q.cop ? '#5b6b80' : 'hsl(' + q.hue + ',70%,55%)';
        ctx.beginPath(); ctx.arc(q.x, q.y + bob, 14, 0, 7); ctx.fill();
        ctx.fillStyle = '#f0c8a0'; ctx.beginPath(); ctx.arc(q.x, q.y - 16 + bob, 9, 0, 7); ctx.fill();
        if (q.cop) { ctx.fillStyle = '#111'; ctx.fillRect(q.x - 8, q.y - 20, 16, 4); ctx.fillStyle = '#3a2a1a'; ctx.fillRect(q.x - 6, q.y - 12, 12, 3); }
        if (q.req) {
          ctx.fillStyle = '#fff'; rr(ctx, q.x - 20, q.y - 64 + bob, 40, 34, 10); ctx.fill();
          emoji(ctx, q.req === 'drink' ? '🍺' : '🍬', q.x, q.y - 47 + bob, 22);
          bar(ctx, q.x - 18, q.y - 30 + bob, 36, 4, q.reqT / (q.req === 'candy' ? 4.5 : 3.5), '#fff');
        }
      }
      if (g.raid > 0 && Math.floor(g.t * 6) % 2) { ctx.fillStyle = Math.floor(g.t * 3) % 2 ? '#1d4ed866' : '#dc262666'; ctx.fillRect(0, 0, LW, LH); }
      if (g.raid > 0) { ctx.font = 'bold 34px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('🚨 FÍZLOVÉ V PODNIKU – NEPRODÁVEJ! 🚨', 400, 90); }
      hud(ctx, '💰 ' + CZ.fmt(g.cash), '⏱ ' + Math.max(0, g.dur - g.t).toFixed(0) + ' s');
      ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText('PODEZŘENÍ', 14, 488);
      bar(ctx, 110, 476, 200, 14, g.heat / 100, g.heat > 70 ? '#ef4444' : g.heat > 40 ? '#f59e0b' : '#22c55e');
    },
    result(g) {
      if (g.busted) return { busted: true, pay: 0, lost: g.cash, text: g.bustText };
      const text = g.sold > 10 ? 'Podnik jel do rána. Půl vesnice tancovalo, druhá půlka si stěžovala. Nikdo nic neví. 😏' : g.sold > 4 ? 'Solidní noc. DJ usnul u pultu, ale to je tradice.' : 'Klidná noc. Prodávalo se hlavně pivo. Fízlové by se nudili.';
      return { pay: g.cash, heat: g.peak, text: text + '<br><small>Vstupné ' + g.entry + ' × 50 · pití ' + g.drinks + ' × 70 · bonbóny ' + g.sold + '×</small>' };
    },
  });
})(window.CZ);
