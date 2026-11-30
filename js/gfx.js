// Chronozóna – detailnější modely: postavy (kloubové končetiny, obličej, účesy), auta, koloběžka. Dálka = zjednodušený model.
'use strict';
(function (CZ) {
  const { M4, World: W } = CZ, R = CZ.R;
  const oldChar = W.drawCharacter, oldCar = W.drawCar;
  const K = (c, f) => [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
  let cx = 0, cz = 0;
  CZ.Gfx = { setFocus(x, z) { cx = x; cz = z; } };

  W.drawCharacter = function (spec, x, z, yaw, walk, t, extra) {
    if (Math.hypot(x - cx, z - cz) > 42) return oldChar(spec, x, z, yaw, walk, t, extra);
    extra = extra || {};
    const s = spec.scale || 1, base = M4.chain(extra.m || M4.chain(M4.T(x, 0, z), M4.RY(yaw)), M4.S(s, s, s));
    const ph = (x * 3.1 + z * 1.7) % 6, sw = Math.sin(t * 9 + ph * 0 ) * 0.62 * walk, idle = Math.sin(t * 2 + ph) * 0.02, ride = extra.ride;
    const P = (m, c, e) => R.draw('box', M4.mul(base, m), c, e);
    const sk = spec.skin, skD = K(sk, .82), pants = spec.pants, shirt = spec.shirt;
    // nohy: stehno + holeň s ohybem v koleně
    for (const side of [-1, 1]) {
      const a = ride ? side * -0.28 : sw * side, kb = ride ? (side > 0 ? .5 : .1) : Math.max(0, -a) * 1.1 + .05;
      const hip = M4.chain(M4.T(side * 0.13, 0.92, 0), M4.RX(a));
      P(M4.chain(hip, M4.T(0, -0.22, 0), M4.S(0.2, 0.46, 0.24)), pants);
      const knee = M4.chain(hip, M4.T(0, -0.44, 0), M4.RX(kb));
      P(M4.chain(knee, M4.T(0, -0.22, 0), M4.S(0.17, 0.46, 0.2)), K(pants, .93));
      P(M4.chain(knee, M4.T(0, -0.5, 0.06), M4.S(0.2, 0.1, 0.34)), spec.shoes);
      P(M4.chain(knee, M4.T(0, -0.56, 0.06), M4.S(0.21, 0.03, 0.35)), [.92, .92, .9]);
    }
    // trup
    P(M4.chain(M4.T(0, 0.98 + idle, 0), M4.S(0.5, 0.2, 0.3)), pants);
    P(M4.chain(M4.T(0, 0.93 + idle, 0), M4.S(0.52, 0.05, 0.32)), [0.1, 0.08, 0.06]);
    P(M4.chain(M4.T(0, 1.27 + idle, 0), M4.S(0.56, 0.5, 0.31)), shirt);
    P(M4.chain(M4.T(0, 1.5 + idle, 0), M4.S(0.66, 0.13, 0.3)), K(shirt, .92));
    if (spec.vest) { P(M4.chain(M4.T(0, 1.27 + idle, 0), M4.S(0.6, 0.5, 0.35)), spec.vest); P(M4.chain(M4.T(0, 1.3 + idle, 0), M4.S(0.62, 0.06, 0.36)), [.8, .8, .85]); }
    P(M4.chain(M4.T(0, 1.6 + idle, 0.01), M4.S(0.2, 0.06, 0.2)), K(shirt, .8));       // límec
    P(M4.chain(M4.T(0, 1.64 + idle, 0), M4.S(0.13, 0.1, 0.13)), skD);                 // krk
    // ruce: nadloktí + předloktí + dlaň
    for (const side of [-1, 1]) {
      let a = extra.armUp ? -2.4 * side : -sw * side, kb = Math.max(0, a) * .5 + .12;
      if (ride) { a = -1.0; kb = .25; }
      if (extra.aim && side > 0) { a = -1.5; kb = .05; }
      const sh = M4.chain(M4.T(side * 0.37, 1.5 + idle, 0), M4.RX(a));
      P(M4.chain(sh, M4.T(0, -0.16, 0), M4.S(0.16, 0.34, 0.18)), shirt);
      const el = M4.chain(sh, M4.T(0, -0.32, 0), M4.RX(-kb));
      P(M4.chain(el, M4.T(0, -0.15, 0), M4.S(0.14, 0.32, 0.15)), spec.sleeve ? shirt : skD);
      P(M4.chain(el, M4.T(0, -0.34, 0), M4.S(0.12, 0.12, 0.12)), sk);
      if (extra.aim && side > 0) P(M4.chain(el, M4.T(0, -0.34, 0.2), M4.S(0.07, 0.11, extra.aim > 1 ? 0.62 : 0.34)), [.07, .07, .08]);
    }
    // hlava
    const hy = 1.79 + idle;
    P(M4.chain(M4.T(0, hy, 0), M4.S(0.33, 0.35, 0.32)), sk);
    P(M4.chain(M4.T(0, hy - 0.14, 0.01), M4.S(0.3, 0.1, 0.3)), K(sk, .95));
    for (const sx of [-1, 1]) {
      P(M4.chain(M4.T(sx * 0.18, hy - .02, 0), M4.S(0.04, 0.09, 0.06)), skD);                                  // uši
      P(M4.chain(M4.T(sx * 0.085, hy + .02, 0.165), M4.S(0.07, 0.045, 0.012)), [.96, .96, .96]);               // oči
      P(M4.chain(M4.T(sx * 0.085, hy + .02, 0.172), M4.S(0.035, 0.04, 0.012)), [.07, .05, .04]);
      P(M4.chain(M4.T(sx * 0.085, hy + .07, 0.168), M4.S(0.085, 0.02, 0.012)), spec.hair || spec.beard || [.22, .15, .1]);
    }
    P(M4.chain(M4.T(0, hy - .03, 0.18), M4.S(0.06, 0.08, 0.05)), K(sk, .85));
    P(M4.chain(M4.T(0, hy - .115, 0.168), M4.S(0.11, 0.022, 0.012)), [.5, .22, .2]);
    if (spec.beard) { P(M4.chain(M4.T(0, hy - .15, 0.15), M4.S(0.3, 0.12, 0.06)), spec.beard); P(M4.chain(M4.T(0, hy - .09, 0.175), M4.S(0.12, 0.03, 0.02)), spec.beard); }
    if (spec.glasses) { P(M4.chain(M4.T(0, hy + .02, 0.178), M4.S(0.3, 0.06, 0.012)), spec.glasses); }
    const h = spec.hat || 'hair', hc = spec.hatCol || spec.hair || [.3, .2, .1], hr = spec.hair || [.3, .2, .1];
    if (h === 'cap') { P(M4.chain(M4.T(0, hy + .17, 0), M4.S(0.37, 0.13, 0.37)), hc); P(M4.chain(M4.T(0, hy + .12, 0.24), M4.S(0.32, 0.035, 0.2)), K(hc, .8)); P(M4.chain(M4.T(0, hy + .1, -0.17), M4.S(0.34, 0.1, 0.05)), hr); }
    else if (h === 'hood') { P(M4.chain(M4.T(0, hy + .01, -0.04), M4.S(0.42, 0.46, 0.38)), shirt); P(M4.chain(M4.T(0, hy + .2, 0.02), M4.S(0.37, 0.08, 0.37)), hc); P(M4.chain(M4.T(0, hy + .1, 0.19), M4.S(0.36, 0.06, 0.03)), K(shirt, .6)); }
    else if (h === 'helmet') { P(M4.chain(M4.T(0, hy + .17, 0), M4.S(0.42, 0.18, 0.42)), hc); P(M4.chain(M4.T(0, hy + .1, 0.2), M4.S(0.4, 0.03, 0.06)), K(hc, .7)); }
    else if (h === 'mask') P(M4.chain(M4.T(0, hy, 0.12), M4.S(0.38, 0.38, 0.14)), hc);
    else if (h === 'long') {
      P(M4.chain(M4.T(0, hy + .17, -0.01), M4.S(0.37, 0.1, 0.37)), hr); P(M4.chain(M4.T(0, hy + .1, 0.17), M4.S(0.34, 0.07, 0.04)), hr);
      P(M4.chain(M4.T(0, hy - .12, -0.17), M4.S(0.38, 0.6, 0.09)), hr);
      for (const sx of [-1, 1]) P(M4.chain(M4.T(sx * 0.19, hy - .06, -0.02), M4.S(0.05, 0.4, 0.28)), hr);
    } else { // hair
      P(M4.chain(M4.T(0, hy + .17, -0.01), M4.S(0.36, 0.1, 0.35)), hr); P(M4.chain(M4.T(0, hy + .09, -0.17), M4.S(0.35, 0.22, 0.05)), hr);
      P(M4.chain(M4.T(0, hy + .12, 0.16), M4.S(0.32, 0.06, 0.04)), hr);
      for (const sx of [-1, 1]) P(M4.chain(M4.T(sx * 0.18, hy + .07, 0), M4.S(0.04, 0.16, 0.3)), hr);
    }
    if (extra.carry) P(M4.chain(M4.T(0.25, 1.0, 0.25), M4.S(0.5, 0.35, 0.25)), extra.carry);
    R.draw('plane', M4.chain(M4.T(x, 0.09, z), M4.S(0.95 * s, 1, 0.95 * s)), [0, 0, 0], null, 0.28);
  };

  // ---- Auto (dopředu +Z) ----
  W.drawCar = function (x, z, yaw, c) {
    if (Math.hypot(x - cx, z - cz) > 70) return oldCar(x, z, yaw, c);
    const b = M4.chain(M4.T(x, 0, z), M4.RY(yaw)), P = (m, col, e, a) => R.draw('box', M4.mul(b, m), col, e, a);
    const glass = [.1, .15, .2], dark = [.07, .07, .08];
    P(M4.chain(M4.T(0, .56, 0), M4.S(1.82, .5, 4.3)), c);
    P(M4.chain(M4.T(0, .3, 0), M4.S(1.84, .16, 3.9)), dark);
    P(M4.chain(M4.T(0, .85, 1.4), M4.S(1.74, .12, 1.4)), K(c, 1.05));                    // kapota
    P(M4.chain(M4.T(0, .85, -1.55), M4.S(1.74, .12, 1.0)), K(c, 1.05));                  // kufr
    P(M4.chain(M4.T(0, 1.1, -.15), M4.S(1.6, .5, 2.2)), glass);                          // okna
    P(M4.chain(M4.T(0, 1.38, -.15), M4.S(1.64, .08, 2.0)), c);                           // střecha
    for (const sx of [-1, 1]) for (const zz of [.88, -1.18]) P(M4.chain(M4.T(sx * .79, 1.1, zz), M4.S(.07, .52, .08)), c); // sloupky
    for (const sx of [-1, 1]) {
      P(M4.chain(M4.T(sx * .92, .56, .15), M4.S(.02, .42, .02)), dark);                  // spára dveří
      P(M4.chain(M4.T(sx * .92, .7, .0), M4.S(.04, .04, .22)), [.7, .7, .72]);            // klika
      P(M4.chain(M4.T(sx * .98, 1.02, .88), M4.S(.12, .12, .2)), c);                      // zrcátko
      P(M4.chain(M4.T(sx * .62, .64, 2.17), M4.S(.34, .15, .05)), [.9, .88, .7], [.45, .42, .25]);   // světla
      P(M4.chain(M4.T(sx * .66, .66, -2.17), M4.S(.3, .13, .05)), [.5, .05, .05], [.35, .02, .02]);
      for (const wz of [1.35, -1.35]) {
        P(M4.chain(M4.T(sx * .9, .35, wz), M4.RZ(Math.PI / 2), M4.S(.7, .24, .7)), [.05, .05, .05]);
        P(M4.chain(M4.T(sx * 1.0, .35, wz), M4.RZ(Math.PI / 2), M4.S(.42, .06, .42)), [.72, .72, .76]);
      }
    }
    P(M4.chain(M4.T(0, .6, 2.17), M4.S(.8, .17, .03)), dark);                               // maska
    P(M4.chain(M4.T(0, .38, 2.2), M4.S(1.8, .2, .12)), [.16, .16, .17]);                    // nárazníky
    P(M4.chain(M4.T(0, .38, -2.2), M4.S(1.8, .2, .12)), [.16, .16, .17]);
    P(M4.chain(M4.T(0, .46, -2.19), M4.S(.42, .12, .02)), [.95, .95, .9]);                  // SPZ
    R.draw('plane', M4.chain(M4.T(x, 0.06, z), M4.RY(yaw), M4.S(2.3, 1, 4.9)), [0, 0, 0], null, 0.3);
  };

  // ---- Koloběžka ----
  CZ.Gfx.scooter = function (x, z, yaw, lean, rider, t, spd) {
    const b = M4.chain(M4.T(x, 0, z), M4.RY(yaw), M4.RZ(lean || 0)), P = (m, col, e) => R.draw('box', M4.mul(b, m), col, e);
    const D = [.05, .05, .06], cyan = [.1, .62, .95];
    P(M4.chain(M4.T(0, .2, 0), M4.S(.28, .06, 1.1)), cyan);
    P(M4.chain(M4.T(0, .235, -.05), M4.S(.22, .015, .9)), [.08, .08, .09]);               // grip páska
    P(M4.chain(M4.T(0, .14, 0), M4.S(.2, .02, .95)), [0, 0, 0], [.1, .55, .9]);             // LED pod deskou
    for (const zz of [.6, -.56]) {
      P(M4.chain(M4.T(0, .17, zz), M4.RZ(Math.PI / 2), M4.S(.34, .08, .34)), D);
      P(M4.chain(M4.T(0, .17, zz), M4.RZ(Math.PI / 2), M4.S(.2, .1, .2)), [.8, .8, .85]);
    }
    P(M4.chain(M4.T(0, .2, -.62), M4.RX(-.5), M4.S(.1, .03, .3)), [.7, .7, .72]);          // brzda
    P(M4.chain(M4.T(0, .66, .52), M4.RX(.08), M4.S(.06, .98, .06)), [.78, .78, .82]);     // řidítka
    P(M4.chain(M4.T(0, .3, .6), M4.S(.07, .28, .05)), [.78, .78, .82]);                    // vidlice
    P(M4.chain(M4.T(0, 1.17, .55), M4.S(.62, .05, .05)), D);
    for (const sx of [-.31, .31]) P(M4.chain(M4.T(sx, 1.17, .55), M4.S(.12, .06, .06)), [.9, .15, .15]);
    P(M4.chain(M4.T(0, 1.0, .64), M4.S(.12, .1, .03)), [.9, .9, .6], [.5, .5, .25]);       // světlo
    if (rider) W.drawCharacter(CZ.LOOKS.rg, x - Math.sin(yaw) * .1, z - Math.cos(yaw) * .1, yaw, 0, t, { ride: true });
  };
})(window.CZ);
