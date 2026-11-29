// Chronozóna – svět: areál podle leteckého snímku, budovy, interiéry, postavy, stroje.
'use strict';
(function (CZ) {
  const { M4, hex: C } = CZ;
  const W = CZ.World = {
    colliders: [],   // AABB {x0,z0,x1,z1}
    zones: [],       // interiéry: {id,x0,z0,x1,z1}
    dyn: [],         // dynamické/skrývatelné díly {geo,m,col,zone,emit,key}
    labels: [],      // {text,x,y,z,cls,key}
    stations: [],    // {id,x,z,r}
    lamps: [],       // {x,y,z}
    trees: [],
    bounds: { x0: -298, z0: -240, x1: 830, z1: 375 },
    spots: [],       // místa pro komentátora {id,x,z,r,name}
  };
  let B; // statický batch

  const col = {
    grass: C('#5f8f3a'), grass2: C('#6d9c42'), asphalt: C('#55585c'), asphalt2: C('#4a4d51'), gravel: C('#8b8170'),
    road: C('#3d3f43'), line: C('#e8e8e0'), wallBeige: C('#d9cfb4'), wallGrey: C('#b8b5ad'), wallWhite: C('#e6e2d8'),
    roofRed: C('#b5502e'), roofRed2: C('#c0613a'), roofGrey: C('#8d8f93'), roofDark: C('#5d5f63'), roofFlat: C('#9a958c'),
    trunk: C('#5b4128'), leaf: C('#3f6e2a'), leaf2: C('#4d7d31'), leaf3: C('#355f25'), fence: C('#8a8a85'),
    blueGate: C('#1f3f8f'), window: C('#2b3440'), field: C('#6f8f3b'), field2: C('#7a6a45'), cobble: C('#6c6c6a'),
  };
  W.col = col;

  function box(x0, y0, z0, x1, y1, z1, c) {
    B.add('box', M4.chain(M4.T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), M4.S(x1 - x0, y1 - y0, z1 - z0)), c);
  }
  function solid(x0, z0, x1, z1, h, c, y0 = 0) { box(x0, y0, z0, x1, h, z1, c); W.colliders.push({ x0, z0, x1, z1 }); if (h > 2.5 && W.shadowBox) W.shadowBox((x0 + x1) / 2, (z0 + z1) / 2, 0, x1 - x0, z1 - z0, h); }
  function ground(x0, z0, x1, z1, y, c) { B.add('plane', M4.chain(M4.T((x0 + x1) / 2, y, (z0 + z1) / 2), M4.S(x1 - x0, 1, z1 - z0)), c); }
  function gable(x0, z0, x1, z1, y, h, c, ridgeAlongZ, target) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, oh = 0.5;
    const m = ridgeAlongZ
      ? M4.chain(M4.T(cx, y + h / 2, cz), M4.RY(Math.PI / 2), M4.S(z1 - z0 + oh * 2, h, x1 - x0 + oh * 2))
      : M4.chain(M4.T(cx, y + h / 2, cz), M4.S(x1 - x0 + oh * 2, h, z1 - z0 + oh * 2));
    if (target) target.push({ geo: 'prism', m, col: c }); else B.add('prism', m, c);
  }
  function windows(x0, z0, x1, z1, y0, y1, rows, side) {
    // řada oken na fasádě (tmavé tenké boxy)
    const len = (side === 's' || side === 'n') ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.floor(len / 3));
    for (let r = 0; r < rows; r++) {
      const y = y0 + (r + 0.5) * (y1 - y0) / rows;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        if (side === 's') box(x0 + t * len - .6, y - .5, z1 - .02, x0 + t * len + .6, y + .5, z1 + .06, col.window);
        if (side === 'n') box(x0 + t * len - .6, y - .5, z0 - .06, x0 + t * len + .6, y + .5, z0 + .02, col.window);
        if (side === 'e') box(x1 - .02, y - .5, z0 + t * len - .6, x1 + .06, y + .5, z0 + t * len + .6, col.window);
        if (side === 'w') box(x0 - .06, y - .5, z0 + t * len - .6, x0 + .02, y + .5, z0 + t * len + .6, col.window);
      }
    }
  }
  // Budova, do které se dá vejít: stěny s otvory, střecha se skryje, když je hráč uvnitř
  function hall(d) {
    const t = 0.35, doorH = d.doorH || 3.4;
    const sides = {
      s: { a: d.x0, b: d.x1, fixed: d.z1 - t, axis: 'x' }, n: { a: d.x0, b: d.x1, fixed: d.z0, axis: 'x' },
      w: { a: d.z0, b: d.z1, fixed: d.x0, axis: 'z' }, e: { a: d.z0, b: d.z1, fixed: d.x1 - t, axis: 'z' },
    };
    for (const sk in sides) {
      const s = sides[sk];
      const doors = (d.doors || []).filter(o => o.side === sk).sort((p, q) => p.a - q.a);
      let cur = s.a;
      const seg = (a, b, y0, y1, collide) => {
        if (b - a < 0.01) return;
        if (s.axis === 'x') { box(a, y0, s.fixed, b, y1, s.fixed + t, d.wall); if (collide) W.colliders.push({ x0: a, z0: s.fixed, x1: b, z1: s.fixed + t }); }
        else { box(s.fixed, y0, a, s.fixed + t, y1, b, d.wall); if (collide) W.colliders.push({ x0: s.fixed, z0: a, x1: s.fixed + t, z1: b }); }
      };
      for (const o of doors) { seg(cur, o.a, 0, d.h, true); seg(o.a, o.b, doorH, d.h, false); cur = o.b; }
      seg(cur, s.b, 0, d.h, true);
    }
    box(d.x0 + t, 0.01, d.z0 + t, d.x1 - t, 0.06, d.z1 - t, d.floor || C('#7b7b78'));
    W.zones.push({ id: d.id, x0: d.x0, z0: d.z0, x1: d.x1, z1: d.z1 });
    W.shadowBox((d.x0 + d.x1) / 2, (d.z0 + d.z1) / 2, 0, d.x1 - d.x0, d.z1 - d.z0, d.h + 1.5);
    const roof = [];
    roof.push({ geo: 'box', m: M4.chain(M4.T((d.x0 + d.x1) / 2, d.h + 0.15, (d.z0 + d.z1) / 2), M4.S(d.x1 - d.x0, 0.3, d.z1 - d.z0)), col: d.ceil || C('#6b6458') });
    if (d.roofType === 'gable') gable(d.x0, d.z0, d.x1, d.z1, d.h + 0.3, d.roofH || 2.6, d.roof, d.ridgeZ, roof);
    else roof.push({ geo: 'box', m: M4.chain(M4.T((d.x0 + d.x1) / 2, d.h + 0.45, (d.z0 + d.z1) / 2), M4.S(d.x1 - d.x0 + .4, 0.3, d.z1 - d.z0 + .4)), col: d.roof });
    for (const r of roof) { r.zone = d.id; W.dyn.push(r); }
  }
  function tree(x, z, s = 1) {
    const h = CZ.rand(3.5, 6) * s, r = CZ.rand(2.4, 3.6) * s;
    B.add('cyl', M4.chain(M4.T(x, h * 0.35, z), M4.S(0.45 * s, h * 0.7, 0.45 * s)), col.trunk);
    const lc = CZ.pick([col.leaf, col.leaf2, col.leaf3]);
    B.add('blob', M4.chain(M4.T(x, h, z), M4.RY(Math.random() * 6), M4.S(r * 1.9, r * 1.7, r * 1.9)), lc);
    B.add('blob', M4.chain(M4.T(x + r * .35, h + r * .55, z - r * .2), M4.RY(Math.random() * 6), M4.S(r * 1.2, r * 1.1, r * 1.2)), lc);
    W.trees.push({ x, z });
  }
  function car(x, z, yaw, c, target) {
    const parts = [
      { geo: 'box', m: M4.chain(M4.T(x, 0, z), M4.RY(yaw), M4.T(0, 0.65, 0), M4.S(1.8, 0.7, 4.2)), col: c },
      { geo: 'box', m: M4.chain(M4.T(x, 0, z), M4.RY(yaw), M4.T(0, 1.25, -0.2), M4.S(1.6, 0.55, 2.2)), col: C('#273038') },
    ];
    for (const [ox, oz] of [[-.85, 1.3], [.85, 1.3], [-.85, -1.3], [.85, -1.3]])
      parts.push({ geo: 'cyl', m: M4.chain(M4.T(x, 0, z), M4.RY(yaw), M4.T(ox, 0.35, oz), M4.RZ(Math.PI / 2), M4.S(0.7, 0.3, 0.7)), col: C('#1b1b1b') });
    if (target) return parts;
    for (const p of parts) B.add(p.geo, p.m, p.col);
    W.colliders.push({ x0: x - 1.3, z0: z - 1.3, x1: x + 1.3, z1: z + 1.3 });
  }
  function house(x0, z0, x1, z1, wallC, roofC) {
    solid(x0, z0, x1, z1, 3.6, wallC);
    gable(x0, z0, x1, z1, 3.6, 2.6, roofC, (z1 - z0) > (x1 - x0));
    windows(x0, z0, x1, z1, 0.6, 3.2, 1, 's'); windows(x0, z0, x1, z1, 0.6, 3.2, 1, 'n');
  }
  function lamp(x, z) {
    box(x - .1, 0, z - .1, x + .1, 5, z + .1, C('#55595e'));
    box(x - .35, 4.9, z - .2, x + .35, 5.1, z + .2, C('#ffe7a0'));
    W.lamps.push({ x, y: 4.6, z });
  }
  function label(text, x, y, z, cls, key) { W.labels.push({ text, x, y, z, cls: cls || '', key }); }

  // ---------------- Stavba areálu ----------------
  W.build = function () {
    B = new CZ.Batch();

    // Terén: mimo letecký snímek tráva, snímek se kreslí zvlášť jako textura (main.js)
    ground(-900, -800, 1500, 900, -0.02, col.grass);
    ground(-46, -46, 36, 27, 0.04, col.asphalt);           // asfalt areálu
    ground(-44, -44, -18, -18, 0.06, col.gravel);          // dvůr Bagrů
    ground(-44, -14, -32, 10, 0.06, C('#7d6a4c'));         // dřevosklad (Laďo)
    ground(11, -15, 18, -4, 0.06, col.cobble);              // kostky před vraty RG
    ground(1, -9, 7.5, 3, 0.07, C('#6aa143'));             // Lopuchova zahrádka
    ground(-62, 28, 52, 37, 0.08, col.road);               // silnice před areálem
    for (let x = -58; x < 50; x += 6) ground(x, 32.35, x + 3, 32.65, 0.1, col.line);
    for (let z = 28.6; z < 36.6; z += 0.9) ground(24, z, 28, z + 0.45, 0.1, col.line); // přechod
    ground(-4, 37, 24, 56, 0.07, col.asphalt2);            // benzínka
    ground(4, 26, 22, 28.2, 0.06, col.asphalt2);           // vjezd do areálu

    // Plot
    const fence = (x0, z0, x1, z1) => solid(x0, z0, x1, z1, 2, col.fence);
    fence(-46.3, -46.3, -46, 26); fence(-46.3, -46.3, 22, -46); fence(36, -21, 36.3, 26.3);
    fence(-46.3, 26, 4, 26.3); fence(22, 26, 36.3, 26.3);

    // 1) Dvůr Bagry Moravia (SZ) – hromady, skruže, palety
    // Bagry Moravia mají na dvoře jen bagry (kreslí se dynamicky v main.js)
    W.excavators = [{ x: -38, z: -38, yaw: 0.6, s: 1.15, gold: true }, { x: -27, z: -39, yaw: -0.4, s: 1 }, { x: -40, z: -26, yaw: 1.9, s: 0.9 },
      { x: -22, z: -30, yaw: 2.6, s: 0.75 }, { x: -32, z: -26, yaw: -1.2, s: 0.6 }];
    for (const e of W.excavators) { const r = 2.6 * e.s; W.colliders.push({ x0: e.x - r, z0: e.z - r, x1: e.x + r, z1: e.z + r }); }
    label('Bagry Moravia', -31, 6, -32, 'tenant', 'bagry');
    W.stations.push({ id: 'bagrovani', x: -30, z: -23, r: 3 });

    // 2) Velká severní hala (červená/šedá střecha), končí u věžáku
    solid(-16, -44, 22, -33, 7, col.wallGrey);
    gable(-16, -44, 3, -33, 7, 2.5, col.roofRed);
    gable(3, -44, 22, -33, 7, 2.5, col.roofGrey);
    windows(-16, -44, 22, -33, 1, 6, 2, 's');

    // 3) Věžák
    solid(22, -46, 33, -20, 24, col.wallBeige);
    for (const sd of ['s', 'w', 'e']) windows(22, -46, 33, -20, 1, 23, 7, sd);
    box(21.6, 24, -46.4, 33.4, 24.5, -19.6, C('#7a746a'));
    box(27.3, 24.5, -40, 27.8, 28, -39.5, C('#888'));

    // 4) Zdena servis – dílna přilepená k věžáku (podle mapy Chronozóny), vjezd z jihu
    hall({ id: 'zdena', x0: 9, z0: -32.5, x1: 22, z1: -20, h: 5, wall: col.wallBeige, roof: col.roofFlat, roofType: 'flat',
      doors: [{ side: 's', a: 12, b: 19 }], doorH: 4, floor: C('#6f6f6c') });
    box(13, 0, -29.5, 18, 0.25, -23.5, C('#c43b2a'));             // zvedák
    for (const [x, z] of [[13.3, -29], [17.7, -29], [13.3, -24], [17.7, -24]]) box(x - .2, 0, z - .2, x + .2, 1.5, z + .2, C('#c43b2a'));
    car(15.5, -26.5, 0, C('#2f5fa8'));
    box(9.4, 0, -32.1, 21.6, 3.2, -31.7, C('#56606b'));          // stěna s nářadím
    for (let i = 0; i < 9; i++) box(10 + i * 1.3, 1.2 + (i % 3) * .5, -31.7, 10.4 + i * 1.3, 1.9 + (i % 3) * .5, -31.5, C('#c9ccd0'));
    for (let i = 0; i < 4; i++) B.add('cyl', M4.chain(M4.T(20.6, 0.15 + i * 0.3, -21.6), M4.S(1.1, 0.3, 1.1)), C('#1c1c1c'));
    label('Zdena servis', 15.5, 7.5, -26, 'tenant', 'zdena');
    W.stations.push({ id: 'oprava', x: 15.5, z: -22.5, r: 2.6 });

    // 5) Budova Bagry Moravia
    solid(-31, -16, -16, 1, 8, col.wallBeige);
    box(-31.2, 8, -16.2, -15.8, 8.4, 1.2, col.roofDark);
    for (const [x, z] of [[-27, -12], [-22, -8], [-19, -3]]) box(x, 8.4, z, x + 1.6, 9.3, z + 1.2, C('#bdbdbd'));
    windows(-31, -16, -16, 1, 1, 7.5, 2, 'e'); windows(-31, -16, -16, 1, 1, 7.5, 2, 's');
    label('Bagry Moravia', -23.5, 10.5, -7.5, 'tenant', 'bagry2');

    // 6) Dlouhá centrální hala (sklad)
    solid(-11, -28, -2, 7, 6, col.wallGrey);
    gable(-11, -28, -2, 7, 6, 2.2, C('#9fa3a6'), true);
    windows(-11, -28, -2, 7, 1, 5, 1, 'e');

    // 7) Lopuch – zahrádka a skleník
    solid(2, -7, 6.5, -3, 2.6, C('#cfe8d0'));
    gable(2, -7, 6.5, -3, 2.6, 1.2, C('#e5f3e6'));
    for (let i = 0; i < 3; i++) box(1.6 + i * 2, 0, -1.5, 3 + i * 2, 0.5, 1.5, C('#6b4a2e'));
    label('Lopuch', 4.2, 4.6, -3, 'tenant', 'lopuch');

    // 8) RG STUDIO – otočené: hřeben sever–jih, modrá vrata do dvora (západ). Vlevo hala, vpravo studio.
    hall({ id: 'rg', x0: 18, z0: -18, x1: 33, z1: -1, h: 5.5, wall: col.wallWhite, roof: col.roofRed2, roofType: 'gable', roofH: 3, ridgeZ: true,
      doors: [{ side: 'w', a: -12, b: -7 }], doorH: 4.2, floor: C('#6d6a66'), ceil: C('#8a6f4f') });
    box(17.6, 0, -12.2, 18.0, 4.3, -12.0, col.blueGate); box(17.6, 0, -7, 18.0, 4.3, -6.8, col.blueGate);
    box(17.5, 0, -6.8, 17.65, 4.2, -3.5, col.blueGate);            // odsunuté křídlo vrat
    // zelená tabule = příčka mezi halou a studiem (x 25.5), dveře z -6..-3
    box(25.4, 0, -17.65, 25.7, 3.6, -6, C('#2f6b45')); box(25.4, 0, -3, 25.7, 3.6, -1.35, C('#2f6b45'));
    box(25.4, 3.0, -6, 25.7, 3.6, -3, C('#2f6b45'));
    W.colliders.push({ x0: 25.4, z0: -17.65, x1: 25.7, z1: -6 }, { x0: 25.4, z0: -3, x1: 25.7, z1: -1.35 });
    for (let i = 0; i < 6; i++) box(25.36, 1.2 + (i % 2) * .8, -16.5 + i * 1.5, 25.38, 1.25 + (i % 2) * .8, -15.7 + i * 1.5, C('#e8efe8')); // křída
    // hala: lednice, skříňka, kýbl, motorka, svářečka
    box(18.4, 0, -17.6, 19.5, 2.1, -16.6, C('#b9bdc2'));             // lednice
    box(19.8, 0, -17.6, 21.8, 1.8, -16.7, C('#efefe6'));             // skříňka s nálepkama
    W.colliders.push({ x0: 18.35, z0: -17.65, x1: 21.9, z1: -16.5 });
    B.add('cyl', M4.chain(M4.T(19, 0.3, -2.4), M4.S(0.7, 0.6, 0.7)), C('#f07a1a')); // oranžový kýbl
    box(23.8, 0, -16.2, 25, 1.1, -15.2, C('#c0392b')); box(23.9, 1.1, -16.1, 24.9, 1.25, -15.3, C('#333')); // svářečka RG
    W.colliders.push({ x0: 23.7, z0: -16.3, x1: 25.1, z1: -15.1 });
    W.stations.push({ id: 'svarovani', x: 23.2, z: -13.9, r: 2 }, { id: 'lednice', x: 19, z: -15.4, r: 1.8 });
    // studio: cihlová zeď (východ), PC stoly, gauč, DJ pult
    box(32.3, 0, -17.65, 32.65, 5.4, -1.35, C('#8c7f78'));
    for (let r = 0; r < 9; r++) for (let i = 0; i < 15; i++) box(32.26, .3 + r * .55, -17.4 + i * 1.1 + (r % 2) * .5, 32.3, .7 + r * .55, -16.6 + i * 1.1 + (r % 2) * .5, C('#6f6560'));
    for (let i = 0; i < 3; i++) {
      const z = -16.8 + i * 2.6;
      box(31, 0, z, 32.25, 0.8, z + 2.2, C('#1d1d22'));               // stůl
      box(32.0, 0.8, z + 0.3, 32.12, 1.75, z + 1.9, C('#111'));        // monitor
      W.dyn.push({ geo: 'box', m: M4.chain(M4.T(31.98, 1.28, z + 1.1), M4.S(0.02, 0.8, 1.45)), col: [0.1, 0.1, 0.1], emit: [0.15, 0.55, 0.9], key: 'monitor' });
      box(29.6, 0, z + 0.7, 30.3, 1.4, z + 1.5, C('#2a2a33'));         // herní křeslo
    }
    W.colliders.push({ x0: 31, z0: -16.8, x1: 32.3, z1: -9.4 });
    box(27.5, 0, -3.2, 32.2, 0.5, -1.4, C('#4b2b5e')); box(27.5, 0.5, -2, 32.2, 1.3, -1.4, C('#4b2b5e')); // gauč
    W.colliders.push({ x0: 27.5, z0: -3.2, x1: 32.2, z1: -1.4 });
    box(27.2, 0, -11.5, 28.4, 1.1, -8.5, C('#222')); box(27.3, 1.1, -11.3, 28.2, 1.2, -8.7, C('#555')); // DJ pult
    W.colliders.push({ x0: 27.2, z0: -11.5, x1: 28.4, z1: -8.5 });
    for (const z of [-12.6, -8.2]) box(27.4, 0, z, 28.2, 1.8, z + 0.8, C('#151515'));     // repro
    W.stations.push({ id: 'gauc', x: 29.8, z: -4.3, r: 2.2 }, { id: 'disco', x: 26.4, z: -10, r: 2 }, { id: 'pc', x: 29.2, z: -13, r: 2.4 });
    label('RG studio', 25.5, 10.5, -9.5, 'tenant rg', 'rg');
    // před vraty: IBC kontejner, pneumatiky, modrý sud (z fotky)
    box(15.2, 0, -17.2, 16.4, 1.2, -15.2, C('#e9e6d6')); box(15.15, 1.2, -17.25, 16.45, 1.26, -15.15, C('#9a9a9a'));
    for (let i = 0; i < 4; i++) B.add('cyl', M4.chain(M4.T(16.3, 0.13 + i * 0.26, -4.6), M4.S(0.95, 0.26, 0.95)), C('#181818'));
    B.add('cyl', M4.chain(M4.T(16.9, 0.5, -2.6), M4.S(0.7, 1, 0.7)), C('#2f7fd0'));
    W.colliders.push({ x0: 15.1, z0: -17.3, x1: 16.5, z1: -15.1 }, { x0: 15.8, z0: -5.1, x1: 16.8, z1: -4.1 });

    W.dyn.push({ geo: 'box', m: M4.chain(M4.T(17.75, 4.85, -9.5), M4.S(0.12, 0.7, 3.2)), col: [0.1, 0.05, 0.15], emit: [0.75, 0.2, 1.0], key: 'neon' });
    box(17.6, 4.45, -11.2, 17.8, 5.25, -7.8, C('#1a1a1a'));
    // kontejnery na odpad u RG, palety
    for (const [x, z, c] of [[12.2, -18.6, '#2f6f3a'], [13.8, -18.6, '#4a4a4a']]) { box(x - .7, 0, z - .6, x + .7, 1.3, z + .6, C(c)); box(x - .72, 1.3, z - .62, x + .72, 1.4, z + .62, C('#222')); W.colliders.push({ x0: x - .7, z0: z - .6, x1: x + .7, z1: z + .6 }); }
    for (let i = 0; i < 3; i++) box(8.5, i * 0.16, -19 + i * 0.05, 9.7, i * 0.16 + 0.14, -17.8 + i * 0.05, C('#b08a5a'));

    // 9) Vyjebanec Fukes – dílna hned pod RG studiem, sklad dřeva jižně od ní (střecha zvlášť kvůli požáru)
    solid(22, 1, 32, 8, 4.5, col.wallBeige);
    W.fukesRoof = [];
    gable(22, 1, 32, 8, 4.5, 2.2, col.roofRed, false, W.fukesRoof);
    for (const r of W.fukesRoof) { r.key = 'fukesRoof'; W.dyn.push(r); }
    box(21.9, 0, 3, 22, 3, 6, C('#4a4a4a'));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++)
      B.add('cyl', M4.chain(M4.T(25.5 + i * 0.9 + r * 0.45, 0.4 + r * 0.75, 13), M4.RX(Math.PI / 2), M4.S(0.85, 4.5, 0.85)), C('#8a5f36'));
    W.colliders.push({ x0: 25, z0: 10.6, x1: 31.2, z1: 15.4 });
    box(22, 0, 12.4, 23.8, 0.9, 13.6, C('#7a5a38'));             // špalek na řezání
    box(22.8, 0.9, 12.9, 22.95, 1.6, 13.05, C('#6b4a2a')); box(22.6, 1.45, 12.85, 23.2, 1.65, 13.1, C('#9aa0a6')); // sekera
    ground(21, 11.5, 25, 15.5, 0.09, C('#c9a46a'));               // piliny
    box(22.4, 0, 17, 23.4, 1.6, 18.2, C('#d9c27a'));             // cedule „DŘEVO – AKCE“
    label('Vyjebanec Fukes', 27, 8.5, 4.5, 'tenant', 'fukes');
    W.stations.push({ id: 'drevo', x: 23, z: 15, r: 2.4 });
    W.fukesFire = { x: 27, z: 4.5 };

    // 10) Svaťa
    solid(-4, 10, 18, 20, 5, C('#d6d0c2'));
    box(-4.2, 5, 9.8, 18.2, 5.3, 20.2, col.roofFlat);
    windows(-4, 10, 18, 20, 1, 4.5, 1, 's');
    const vanTop = car(0, 0, 0, C('#e9e9e9'), []); // dodávka na střeše – Svaťova logika
    for (const p of vanTop) B.add(p.geo, M4.mul(M4.chain(M4.T(7, 5.3, 15), M4.RY(Math.PI / 2)), p.m), p.col);
    label('Svaťa', 7, 9, 15, 'tenant', 'svata');
    W.stations.push({ id: 'svata', x: 7, z: 21.6, r: 2.4 });

    // 11) Laďo Mahdal – domek (dřevo na dvoře je jen na koukání, Laďo je v pohodě)
    house(-37, 13, -29, 21, C('#e0d6c0'), col.roofRed);
    house(-25, 13, -17, 21, C('#e8dcc4'), col.roofRed2);
    label('Laďo Mahdal', -21, 8, 17, 'tenant', 'lado');
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++)
      B.add('cyl', M4.chain(M4.T(-43 + i * 0.9 + r * 0.45, 0.4 + r * 0.75, -9), M4.RX(Math.PI / 2), M4.S(0.85, 5, 0.85)), C('#8a5f36'));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 5 - r; i++)
      B.add('cyl', M4.chain(M4.T(-43 + i * 0.9 + r * 0.45, 0.4 + r * 0.75, -1), M4.RX(Math.PI / 2), M4.S(0.85, 4, 0.85)), C('#94683c'));
    W.colliders.push({ x0: -44, z0: -11.6, x1: -37.5, z1: -6.4 }, { x0: -44, z0: -3, x1: -38.6, z1: 1 });

    // 12) Benzínka
    for (const x0 of [-2, 16]) { solid(x0, 44, x0 + 6, 52, 3.4, C('#e3e3e3')); gable(x0, 44, x0 + 6, 52, 3.4, 1.6, col.roofDark, true); }
    box(5, 5, 41, 15, 5.4, 50, C('#dadada'));
    for (const [x, z] of [[5.4, 41.4], [14.6, 41.4], [5.4, 49.6], [14.6, 49.6]]) box(x - .2, 0, z - .2, x + .2, 5, z + .2, C('#bbb'));
    for (const x of [8, 12]) { box(x - .4, 0, 44.5, x + .4, 1.6, 46, C('#d33')); W.colliders.push({ x0: x - .4, z0: 44.5, x1: x + .4, z1: 46 }); }
    label('BENZÍNKA', 10, 7.5, 45.5, 'tenant shop', 'benzinka');
    W.stations.push({ id: 'benzinka', x: 1, z: 42.5, r: 2.6 });

    // Zaparkovaná auta v areálu
    car(-13.5, 8, 0, C('#c9c9c9')); car(-14, 22, Math.PI / 2, C('#8a1f1f')); car(-38, 23, Math.PI / 2, C('#3a3a3a'));

    // Celá vesnice Strání podle leteckého snímku
    buildVillage();

    // Lampy v areálu
    for (const [x, z] of [[-20, 27], [0, 27], [20, 27], [-40, 27], [12, 37.5], [19.5, 4], [-12, -14], [3, 8], [-36, -20], [13, -16]]) lamp(x, z);
    for (const [x, z] of [[-14, 24], [-28, 24], [-44, 15], [-44, 5], [-14, -18]]) tree(x, z, 0.8);

    W.spots.push({ id: 'rg', x: 25.5, z: -9.5, r: 8 }, { id: 'zdena', x: 15.5, z: -26, r: 7 }, { id: 'bagry', x: -31, z: -31, r: 12 },
      { id: 'lopuch', x: 4, z: -3, r: 6 }, { id: 'svata', x: 7, z: 15, r: 8 }, { id: 'lado', x: -27, z: 22, r: 8 }, { id: 'fukes', x: 26, z: 9, r: 7 },
      { id: 'benzinka', x: 10, z: 46, r: 10 });
    W.staticMesh = B.build();
    W.shadowMesh = CZ.R.upload(W.shadow, null); W.shadow = null;
    B = null;

    // Stromy jako kolize (kmeny) – jen ty v dosahu hráče
    for (const t of W.trees) if (t.x > W.bounds.x0 && t.x < W.bounds.x1 && t.z > W.bounds.z0 && t.z < W.bounds.z1)
      W.colliders.push({ x0: t.x - .4, z0: t.z - .4, x1: t.x + .4, z1: t.z + .4 });
  };


  // ================= VESNICE STRÁNÍ =================
  // Letecký snímek (1692×929 px) leží jako textura terénu. Domy a stromy stojí přesně tam, kde jsou na snímku
  // (data z js/villageData.js, vytažená ze snímku podle barev střech a lesa). Měřítko ~0,67 m/px je odhad
  // z velikosti areálu na snímku; kotva = areál Chronozóny (silnice pod ním z = 32,5).
  const MPP = 0.67;
  const PX = (px, py) => [(px - 442) * MPP - 5, (py - 412) * MPP + 32.5];
  W.PX = PX;
  W.texRect = [PX(0, 0)[0], PX(0, 0)[1], 1692 * MPP, 929 * MPP];
  const inCompound = (x, z, m = 0) => x > -52 - m && x < 40 + m && z > -52 - m && z < 28 + m;
  const inStation = (x, z) => x > -10 && x < 30 && z > 36 && z < 58;

  // ---- měkké stíny (poloprůhledná černá geometrie na zemi, jeden draw call) ----
  W.shadow = [];
  const SUN = [0.45, 0.8, 0.38];
  function hull(pts) {
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  function shadowPoly(foot, h) {
    const ox = -SUN[0] / SUN[1] * h, oz = -SUN[2] / SUN[1] * h;
    const hp = hull(foot.concat(foot.map(([x, z]) => [x + ox, z + oz])));
    const y = 0.115, o = W.shadow;
    for (let i = 1; i < hp.length - 1; i++) for (const p of [hp[0], hp[i + 1], hp[i]]) o.push(p[0], y, p[1], 0, 1, 0);
  }
  function shadowBox(cx, cz, ang, w, d, h) {
    const c = Math.cos(ang), s = Math.sin(ang), pts = [];
    for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) pts.push([cx + lx * c + lz * s, cz - lx * s + lz * c]);
    shadowPoly(pts, h);
  }
  function shadowDisc(x, z, r, h) {
    const pts = []; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
    const ox = -SUN[0] / SUN[1] * h * 0.6, oz = -SUN[2] / SUN[1] * h * 0.6;
    shadowPoly(pts.map(([px, pz]) => [px + ox, pz + oz]), 0.01);
  }
  W.shadowBox = shadowBox;

  function buildVillage() {
    const D = window.CZ_VILLAGE;
    let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const wallCols = ['#e7dcc6', '#ddd2bc', '#efe7d6', '#d9cdb3', '#e9e0cf', '#cfc6b4'].map(C), roofCols = ['#b5502e', '#c0613a', '#a84a2a', '#9c4b33', '#c46a3f'].map(C);
    // domy ze snímku
    let n = 0;
    for (const [px, py, a, L, Wd] of D.houses) {
      const [cx, cz] = PX(px, py);
      if (inCompound(cx, cz, 2) || inStation(cx, cz)) continue;
      const Lm = CZ.clamp(L * MPP * 0.85, 5, 20), Wm = CZ.clamp(Wd * MPP * 0.85, 4.5, 12), h = Lm > 16 ? 4.2 : 3.2;
      B.add('box', M4.chain(M4.T(cx, h / 2, cz), M4.RY(a), M4.S(Wm, h, Lm)), CZ.pick(wallCols));
      B.add('prism', M4.chain(M4.T(cx, h + 1.1, cz), M4.RY(a + Math.PI / 2), M4.S(Lm + 0.6, 2.2, Wm + 0.6)), CZ.pick(roofCols));
      const base = M4.chain(M4.T(cx, 0, cz), M4.RY(a));
      for (const sx of [-1, 1]) for (const k of [-0.28, 0.28]) B.add('box', M4.mul(base, M4.chain(M4.T(sx * (Wm / 2 + 0.02), h * 0.55, k * Lm), M4.S(0.06, 0.9, 1.1))), col.window);
      B.add('box', M4.mul(base, M4.chain(M4.T(0, 1.0, Lm / 2 + 0.02), M4.S(1.0, 2.0, 0.06))), C('#5a3a22'));          // dveře ve štítu
      B.add('box', M4.mul(base, M4.chain(M4.T(Wm * 0.2, h + 1.9, -Lm * 0.25), M4.S(0.6, 1.4, 0.6))), C('#8a5a48'));   // komín
      shadowBox(cx, cz, a, Wm, Lm, h + 1.6);
      const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
      const hx = (Wm * c + Lm * s) / 2 * 0.85, hz = (Wm * s + Lm * c) / 2 * 0.85;
      W.colliders.push({ x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz });
      n++;
    }
    W.houseCount = n;
    // stromy ze snímku (les), levná varianta: koruna + kmínek
    for (const [px, py] of D.trees) {
      const [x0, z0] = PX(px, py), x = x0 + (rnd() - .5) * 3, z = z0 + (rnd() - .5) * 3;
      if (inCompound(x, z, 3) || inStation(x, z)) continue;
      const s = 0.85 + rnd() * 0.45, h = 4.2 * s;
      B.add('box', M4.chain(M4.T(x, h * 0.3, z), M4.S(0.45 * s, h * 0.6, 0.45 * s)), col.trunk);
      B.add('blob', M4.chain(M4.T(x, h, z), M4.RY(rnd() * 6), M4.S(5.2 * s, 4.6 * s, 5.2 * s)), CZ.pick([col.leaf, col.leaf2, col.leaf3]));
      W.trees.push({ x, z, forest: true });
      shadowDisc(x, z, 2.4 * s, h + 1);
    }
    // silnice: lomené čáry ze snímku (auty a lampami); úsek u areálu narovnaný na silnici před Chronozónou
    const roads = D.roads.map(r => r.map(([px, py]) => PX(px, py)));
    const main = roads[0].filter(([x]) => x < -75 || x > 75);
    const iw = main.findIndex(([x]) => x > 75);
    main.splice(iw, 0, [-70, 38], [-62, 32.5], [52, 32.5], [66, 28]);
    roads[0] = main;
    W.villageRoads = roads.map(pts => ({ pts }));
    for (let i = 0; i < main.length - 1; i++) {
      const [ax, az] = main[i], [bx, bz] = main[i + 1], len = Math.hypot(bx - ax, bz - az);
      for (let t = 20; t < len; t += 45) { const k = t / len, x = ax + (bx - ax) * k, z = az + (bz - az) * k; if (!inCompound(x, z, 8)) lamp(x + 6, z + 6); }
    }
  }

  // ---------------- Postavy ----------------
  // spec: {skin, shirt, pants, shoes, hat:'cap'|'helmet'|'mask'|'hair'|'none', hatCol, hair, vest, scale}
  W.drawCharacter = function (spec, x, z, yaw, walk, t, extra) {
    const R = CZ.R, s = spec.scale || 1;
    const base = M4.chain(M4.T(x, 0, z), M4.RY(yaw), M4.S(s, s, s));
    const sw = Math.sin(t * 9) * 0.6 * walk;
    const idle = Math.sin(t * 2) * 0.03;
    const P = (m, c, e) => R.draw('box', M4.mul(base, m), c, e);
    for (const side of [-1, 1]) {
      P(M4.chain(M4.T(side * 0.14, 0.9, 0), M4.RX(sw * side), M4.T(0, -0.42, 0), M4.S(0.22, 0.84, 0.26)), spec.pants);
      P(M4.chain(M4.T(side * 0.14, 0.9, 0), M4.RX(sw * side), M4.T(0, -0.86, 0.06), M4.S(0.24, 0.12, 0.38)), spec.shoes);
    }
    P(M4.chain(M4.T(0, 1.22 + idle, 0), M4.S(0.58, 0.66, 0.32)), spec.shirt);
    if (spec.vest) P(M4.chain(M4.T(0, 1.24 + idle, 0), M4.S(0.6, 0.5, 0.34)), spec.vest);
    const armSw = extra && extra.armUp ? -2.4 : -sw;
    for (const side of [-1, 1]) {
      P(M4.chain(M4.T(side * 0.37, 1.5 + idle, 0), M4.RX(armSw * side * (extra && extra.armUp ? side : 1)), M4.T(0, -0.3, 0), M4.S(0.16, 0.6, 0.18)), spec.shirt);
      P(M4.chain(M4.T(side * 0.37, 1.5 + idle, 0), M4.RX(armSw * side * (extra && extra.armUp ? side : 1)), M4.T(0, -0.64, 0), M4.S(0.14, 0.12, 0.14)), spec.skin);
    }
    P(M4.chain(M4.T(0, 1.73 + idle, 0), M4.S(0.34, 0.36, 0.34)), spec.skin);
    P(M4.chain(M4.T(-0.08, 1.77 + idle, 0.171), M4.S(0.06, 0.04, 0.01)), [0.05, 0.05, 0.05]);
    P(M4.chain(M4.T(0.08, 1.77 + idle, 0.171), M4.S(0.06, 0.04, 0.01)), [0.05, 0.05, 0.05]);
    if (spec.beard) P(M4.chain(M4.T(0, 1.62 + idle, 0.16), M4.S(0.3, 0.12, 0.04)), spec.beard);
    P(M4.chain(M4.T(0, 1.71 + idle, 0.18), M4.S(0.07, 0.08, 0.05)), [spec.skin[0] * 0.88, spec.skin[1] * 0.8, spec.skin[2] * 0.75]); // nos
    P(M4.chain(M4.T(0, 1.635 + idle, 0.171), M4.S(0.12, 0.025, 0.01)), [0.45, 0.2, 0.18]);                                          // pusa
    for (const sx of [-0.08, 0.08]) P(M4.chain(M4.T(sx, 1.815 + idle, 0.172), M4.S(0.08, 0.02, 0.01)), spec.hair || spec.beard || [0.25, 0.18, 0.1]); // obočí
    P(M4.chain(M4.T(0, 0.92 + idle, 0), M4.S(0.6, 0.07, 0.34)), [0.12, 0.1, 0.08]);                                                 // pásek
    const h = spec.hat || 'hair';
    if (h === 'cap') { P(M4.chain(M4.T(0, 1.95 + idle, 0), M4.S(0.37, 0.12, 0.37)), spec.hatCol); P(M4.chain(M4.T(0, 1.91 + idle, 0.24), M4.S(0.32, 0.04, 0.18)), spec.hatCol); }
    else if (h === 'hood') { P(M4.chain(M4.T(0, 1.8 + idle, -0.03), M4.S(0.42, 0.46, 0.4)), spec.shirt); P(M4.chain(M4.T(0, 1.99 + idle, 0.02), M4.S(0.37, 0.1, 0.37)), spec.hatCol); P(M4.chain(M4.T(0, 1.96 + idle, 0.26), M4.S(0.32, 0.04, 0.2)), spec.hatCol); }
    else if (h === 'helmet') P(M4.chain(M4.T(0, 1.97 + idle, 0), M4.S(0.42, 0.16, 0.42)), spec.hatCol);
    else if (h === 'mask') P(M4.chain(M4.T(0, 1.75 + idle, 0.12), M4.S(0.38, 0.38, 0.14)), spec.hatCol);
    else if (h === 'hair') P(M4.chain(M4.T(0, 1.93 + idle, -0.02), M4.S(0.36, 0.08, 0.36)), spec.hair || [0.3, 0.2, 0.1]);
    else if (h === 'long') { P(M4.chain(M4.T(0, 1.93 + idle, -0.02), M4.S(0.37, 0.09, 0.37)), spec.hair); P(M4.chain(M4.T(0, 1.68 + idle, -0.15), M4.S(0.38, 0.5, 0.1)), spec.hair); }
    if (spec.glasses) P(M4.chain(M4.T(0, 1.77 + idle, 0.175), M4.S(0.3, 0.07, 0.01)), spec.glasses);
    if (extra && extra.carry) P(M4.chain(M4.T(0.25, 1.0, 0.25), M4.S(0.5, 0.35, 0.25)), extra.carry);
    R.draw('plane', M4.chain(M4.T(x, 0.09, z), M4.S(0.9 * s, 1, 0.9 * s)), [0, 0, 0], null, 0.25);
  };

  W.drawDog = function (x, z, yaw, walk, t, colr) {
    const R = CZ.R, base = M4.chain(M4.T(x, 0, z), M4.RY(yaw));
    const sw = Math.sin(t * 12) * 0.5 * walk;
    const P = (m, c) => R.draw('box', M4.mul(base, m), c);
    P(M4.chain(M4.T(0, 0.55, 0), M4.S(0.32, 0.3, 0.85)), colr);
    P(M4.chain(M4.T(0, 0.78, 0.5), M4.S(0.26, 0.26, 0.3)), colr);
    P(M4.chain(M4.T(0, 0.72, 0.7), M4.S(0.16, 0.13, 0.16)), [0.25, 0.17, 0.1]);
    for (const sx of [-1, 1]) P(M4.chain(M4.T(sx * 0.1, 0.95, 0.45), M4.S(0.07, 0.1, 0.06)), [0.35, 0.22, 0.12]);
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]])
      P(M4.chain(M4.T(sx * 0.11, 0.42, sz * 0.32), M4.RX(sw * sx * sz), M4.T(0, -0.2, 0), M4.S(0.09, 0.42, 0.09)), colr);
    P(M4.chain(M4.T(0, 0.65, -0.45), M4.RX(0.8 + Math.sin(t * 15) * 0.2), M4.T(0, 0.15, 0), M4.S(0.06, 0.32, 0.06)), colr);
    R.draw('plane', M4.chain(M4.T(x, 0.09, z), M4.S(0.6, 1, 1.0)), [0, 0, 0], null, 0.22);
  };

  W.drawExcavator = function (x, z, yaw, t, tint, armPhase, glow, sc = 1) {
    const R = CZ.R, base = M4.chain(M4.T(x, 0, z), M4.RY(yaw), M4.S(sc, sc, sc));
    R.draw('plane', M4.chain(M4.T(x - 1.2 * sc, 0.12, z - 1 * sc), M4.RY(yaw), M4.S(3.6 * sc, 1, 4.8 * sc)), [0, 0, 0], null, 0.28);
    const body = tint || C('#e7b416');
    const P = (m, c, g) => R.draw(g || 'box', M4.mul(base, m), c, c === body ? glow : null);
    for (const sx of [-1, 1]) P(M4.chain(M4.T(sx * 1.25, 0.45, 0), M4.S(0.7, 0.9, 4.2)), [0.12, 0.12, 0.12]);
    const sl = M4.RY(Math.sin(armPhase) * 0.5);
    P(M4.chain(sl, M4.T(0, 1.3, -0.3), M4.S(2.6, 0.9, 3)), body);
    P(M4.chain(sl, M4.T(-0.6, 2.3, 0.2), M4.S(1.2, 1.2, 1.4)), [0.2, 0.25, 0.3]);
    P(M4.chain(sl, M4.T(0.5, 1.8, -1.4), M4.S(1.4, 0.6, 0.6)), body);
    const lift = Math.sin(armPhase * 2) * 0.25;
    P(M4.chain(sl, M4.T(0.5, 1.9, 1.2), M4.RX(-0.7 + lift), M4.T(0, 0, 1.6), M4.S(0.35, 0.4, 3.2)), body);
    P(M4.chain(sl, M4.T(0.5, 1.9, 1.2), M4.RX(-0.7 + lift), M4.T(0, 0, 3.1), M4.RX(1.9 - lift), M4.T(0, 0, 1.2), M4.S(0.3, 0.3, 2.4)), body);
    P(M4.chain(sl, M4.T(0.5, 1.9, 1.2), M4.RX(-0.7 + lift), M4.T(0, 0, 3.1), M4.RX(1.9 - lift), M4.T(0, 0, 2.4), M4.S(0.8, 0.6, 0.6)), [0.25, 0.25, 0.25]);
  };

  // VW Brouk (učitelka Mirka) – oblé tvary z ikosaedru
  W.drawBeetle = function (x, z, yaw, c) {
    const R = CZ.R, base = M4.chain(M4.T(x, 0, z), M4.RY(yaw));
    R.draw('blob', M4.mul(base, M4.chain(M4.T(0, 0.85, 0), M4.S(2.0, 1.15, 4.3))), c);
    R.draw('blob', M4.mul(base, M4.chain(M4.T(0, 1.45, -0.2), M4.S(1.7, 1.1, 2.4))), c);
    R.draw('box', M4.mul(base, M4.chain(M4.T(0, 1.5, 0.45), M4.RX(-0.5), M4.S(1.3, 0.5, 0.05))), [0.15, 0.2, 0.28]);
    for (const sx of [-0.55, 0.55]) R.draw('box', M4.mul(base, M4.chain(M4.T(sx, 0.9, 2.05), M4.S(0.3, 0.3, 0.1))), [1, 1, 0.9], [0.6, 0.6, 0.5]);
    for (const [ox, oz] of [[-.9, 1.3], [.9, 1.3], [-.9, -1.4], [.9, -1.4]])
      R.draw('cyl', M4.mul(base, M4.chain(M4.T(ox, 0.36, oz), M4.RZ(Math.PI / 2), M4.S(0.72, 0.3, 0.72))), [0.08, 0.08, 0.08]);
    R.draw('plane', M4.chain(M4.T(x, 0.09, z), M4.RY(yaw), M4.S(2.2, 1, 4.4)), [0, 0, 0], null, 0.25);
  };

  // ---- Robinova vozidla a kamion ----
  const VBox = (base, m, c, e) => CZ.R.draw('box', M4.mul(base, m), c, e);
  const VWheel = (base, x, y, z, r, w, c) => CZ.R.draw('cyl', M4.mul(base, M4.chain(M4.T(x, y, z), M4.RZ(Math.PI / 2), M4.S(r, w, r))), c || [0.07, 0.07, 0.07]);
  const shadowQuad = (x, z, yaw, w, l) => CZ.R.draw('plane', M4.chain(M4.T(x, 0.12, z), M4.RY(yaw), M4.S(w, 1, l)), [0, 0, 0], null, 0.3);
  W.drawMercedes = function (x, z, yaw, c, lights) {
    const b = M4.chain(M4.T(x, 0, z), M4.RY(yaw)), glass = [0.12, 0.16, 0.22], chrome = [0.75, 0.77, 0.8];
    VBox(b, M4.chain(M4.T(0, 0.62, 0), M4.S(1.9, 0.62, 4.8)), c);
    VBox(b, M4.chain(M4.T(0, 1.18, -0.3), M4.S(1.7, 0.55, 2.5)), glass);
    VBox(b, M4.chain(M4.T(0, 1.47, -0.3), M4.S(1.6, 0.06, 2.2)), c);
    VBox(b, M4.chain(M4.T(0, 0.7, 2.41), M4.S(0.7, 0.32, 0.04)), chrome);               // maska
    CZ.R.draw('cyl', M4.mul(b, M4.chain(M4.T(0, 0.98, 2.3), M4.RX(Math.PI / 2), M4.S(0.18, 0.02, 0.18))), chrome); // hvězda
    for (const sx of [-0.7, 0.7]) { VBox(b, M4.chain(M4.T(sx, 0.75, 2.41), M4.S(0.35, 0.14, 0.04)), [1, 1, 0.9], lights ? [0.9, 0.9, 0.7] : [0.2, 0.2, 0.15]); VBox(b, M4.chain(M4.T(sx, 0.78, -2.41), M4.S(0.4, 0.14, 0.04)), [0.8, 0.05, 0.05], [0.35, 0, 0]); }
    for (const [wx, wz] of [[-0.9, 1.5], [0.9, 1.5], [-0.9, -1.5], [0.9, -1.5]]) { VWheel(b, wx, 0.36, wz, 0.72, 0.26); VWheel(b, wx * 1.01, 0.36, wz, 0.42, 0.28, chrome); }
    shadowQuad(x, z, yaw, 2.2, 5);
  };
  W.drawCaddy = function (x, z, yaw, c, lights) {
    const b = M4.chain(M4.T(x, 0, z), M4.RY(yaw)), glass = [0.12, 0.16, 0.22];
    VBox(b, M4.chain(M4.T(0, 1.0, -0.2), M4.S(1.85, 1.45, 4.1)), c);
    VBox(b, M4.chain(M4.T(0, 0.65, 2.15), M4.S(1.8, 0.7, 0.6)), c);
    VBox(b, M4.chain(M4.T(0, 1.35, 1.6), M4.RX(-0.45), M4.S(1.65, 0.75, 0.05)), glass);
    for (const sx of [-0.93, 0.93]) VBox(b, M4.chain(M4.T(sx, 1.35, 0.9), M4.S(0.04, 0.5, 0.9)), glass);
    VBox(b, M4.chain(M4.T(0, 0.55, 2.46), M4.S(1.4, 0.25, 0.04)), [0.15, 0.15, 0.15]);
    for (const sx of [-0.7, 0.7]) VBox(b, M4.chain(M4.T(sx, 0.85, 2.46), M4.S(0.3, 0.15, 0.04)), [1, 1, 0.9], lights ? [0.9, 0.9, 0.7] : [0.2, 0.2, 0.15]);
    VBox(b, M4.chain(M4.T(0, 1.2, -2.31), M4.S(1.6, 0.8, 0.04)), glass);
    for (const [wx, wz] of [[-0.9, 1.5], [0.9, 1.5], [-0.9, -1.45], [0.9, -1.45]]) VWheel(b, wx, 0.34, wz, 0.68, 0.25);
    shadowQuad(x, z, yaw, 2.1, 4.8);
  };
  // motorka: lean = náklon v zatáčce; rider = vykreslí jezdce
  W.drawBike = function (x, z, yaw, kind, lean, rider, t) {
    const b = M4.chain(M4.T(x, 0, z), M4.RY(yaw), M4.RZ(lean || 0));
    const ninja = kind === 'ninja', body = ninja ? [0.2, 0.75, 0.15] : [0.95, 0.95, 0.95], dark = [0.08, 0.08, 0.08];
    VWheel(b, 0, 0.34, 0.75, 0.68, 0.14); VWheel(b, 0, 0.34, -0.75, 0.68, 0.16);
    VWheel(b, 0, 0.34, 0.75, 0.3, 0.16, [0.6, 0.6, 0.62]); VWheel(b, 0, 0.34, -0.75, 0.3, 0.17, [0.6, 0.6, 0.62]);
    if (ninja) {
      VBox(b, M4.chain(M4.T(0, 0.72, 0.05), M4.S(0.42, 0.42, 1.25)), body);
      VBox(b, M4.chain(M4.T(0, 0.98, 0.55), M4.RX(-0.5), M4.S(0.42, 0.35, 0.55)), body);
      VBox(b, M4.chain(M4.T(0, 1.15, 0.7), M4.RX(-0.9), M4.S(0.3, 0.25, 0.03)), [0.3, 0.35, 0.4]);
      VBox(b, M4.chain(M4.T(0, 0.88, -0.55), M4.S(0.3, 0.12, 0.6)), dark);
      VBox(b, M4.chain(M4.T(0, 0.85, 0.85), M4.S(0.18, 0.1, 0.04)), [1, 1, 0.9], [0.8, 0.8, 0.6]);
    } else {
      VBox(b, M4.chain(M4.T(0, 0.75, 0), M4.S(0.25, 0.3, 0.9)), [0.25, 0.25, 0.28]);
      VBox(b, M4.chain(M4.T(0, 1.0, -0.35), M4.S(0.28, 0.1, 0.9)), dark);
      VBox(b, M4.chain(M4.T(0, 0.95, 0.75), M4.RX(0.4), M4.S(0.3, 0.06, 0.55)), body);
      VBox(b, M4.chain(M4.T(0, 0.75, -0.95), M4.RX(-0.3), M4.S(0.25, 0.06, 0.5)), body);
      VBox(b, M4.chain(M4.T(0, 1.1, 0.48), M4.S(0.3, 0.32, 0.12)), body);
      VBox(b, M4.chain(M4.T(0, 1.18, 0.4), M4.S(0.7, 0.04, 0.04)), dark);
      VBox(b, M4.chain(M4.T(0.16, 0.6, 0.25), M4.S(0.08, 0.5, 0.08)), [0.6, 0.5, 0.2]);    // výfuk
    }
    VBox(b, M4.chain(M4.T(0, 1.12, 0.45), M4.S(0.75, 0.04, 0.04)), dark);                   // řidítka
    shadowQuad(x, z, yaw, 0.7, 2);
    if (rider) { // sedící Robin
      const L = CZ.LOOKS.rg, rb = M4.mul(b, M4.T(0, 0.35, -0.2));
      const P = (m, c) => CZ.R.draw('box', M4.mul(rb, m), c);
      for (const sx of [-0.18, 0.18]) { P(M4.chain(M4.T(sx, 0.75, 0.2), M4.S(0.2, 0.2, 0.7)), L.pants); P(M4.chain(M4.T(sx * 1.4, 0.45, 0.5), M4.S(0.18, 0.55, 0.2)), L.pants); P(M4.chain(M4.T(sx * 1.4, 0.15, 0.6), M4.S(0.2, 0.12, 0.3)), L.shoes); }
      P(M4.chain(M4.T(0, 1.15, 0.12), M4.RX(ninja ? 0.5 : 0.2), M4.S(0.55, 0.62, 0.3)), L.shirt);
      for (const sx of [-0.33, 0.33]) P(M4.chain(M4.T(sx, 1.15, 0.45), M4.RX(1.1), M4.S(0.15, 0.55, 0.16)), L.shirt);
      P(M4.chain(M4.T(0, 1.6, ninja ? 0.42 : 0.25), M4.S(0.4, 0.4, 0.42)), ninja ? [0.1, 0.1, 0.12] : [0.9, 0.9, 0.92]); // helma
      P(M4.chain(M4.T(0, 1.6, ninja ? 0.64 : 0.47), M4.S(0.3, 0.14, 0.02)), [0.15, 0.2, 0.3]);
    }
  };
  W.drawTruck = function (x, z, yaw, c) {
    const b = M4.chain(M4.T(x, 0, z), M4.RY(yaw)), glass = [0.12, 0.16, 0.22];
    VBox(b, M4.chain(M4.T(0, 1.85, 4.6), M4.S(2.5, 2.6, 2.3)), c);                         // kabina
    VBox(b, M4.chain(M4.T(0, 2.4, 5.76), M4.S(2.2, 1.0, 0.04)), glass);
    VBox(b, M4.chain(M4.T(0, 1.1, 5.76), M4.S(2.3, 0.4, 0.06)), [0.6, 0.6, 0.62]);
    VBox(b, M4.chain(M4.T(0, 2.25, -1.6), M4.S(2.55, 3.2, 10)), [0.92, 0.92, 0.9]);         // návěs
    VBox(b, M4.chain(M4.T(1.29, 2.25, -1.6), M4.S(0.02, 1.0, 7)), c);                       // pruh na návěsu
    VBox(b, M4.chain(M4.T(-1.29, 2.25, -1.6), M4.S(0.02, 1.0, 7)), c);
    VBox(b, M4.chain(M4.T(0, 0.55, 1), M4.S(1.2, 0.3, 11)), [0.15, 0.15, 0.15]);            // rám
    for (const wz of [4.8, 0.8, -4.8, -5.9]) for (const sx of [-1.05, 1.05]) VWheel(b, sx, 0.5, wz, 1.0, 0.4);
    shadowQuad(x, z, yaw, 2.8, 12.5);
  };

  W.drawCar = function (x, z, yaw, c) {
    const parts = car(x, z, yaw, c, []);
    for (const p of parts) CZ.R.draw(p.geo, p.m, p.col);
  };

  // AABB kolize kruhu (hráč) – vytlačí ven
  W.collide = function (p, r) {
    for (const b of W.colliders) {
      const cx = CZ.clamp(p.x, b.x0, b.x1), cz = CZ.clamp(p.z, b.z0, b.z1);
      const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
        else { // střed uvnitř boxu – vytlač nejkratší cestou
          const o = [p.x - b.x0 + r, b.x1 - p.x + r, p.z - b.z0 + r, b.z1 - p.z + r], m = Math.min(...o);
          if (m === o[0]) p.x = b.x0 - r; else if (m === o[1]) p.x = b.x1 + r; else if (m === o[2]) p.z = b.z0 - r; else p.z = b.z1 + r;
        }
      }
    }
    p.x = CZ.clamp(p.x, W.bounds.x0, W.bounds.x1); p.z = CZ.clamp(p.z, W.bounds.z0, W.bounds.z1);
  };
  // Úsečka (ax,az)->(bx,bz) proti stěnám: vrací nejmenší t∈[0,1] zásahu (pro kameru)
  W.rayHit = function (ax, az, bx, bz, maxH) {
    let best = 1; const dx = bx - ax, dz = bz - az;
    for (const b of W.colliders) {
      if (b.x1 - b.x0 < 0.95 && b.z1 - b.z0 < 0.95) continue; // stromy/drobnosti ignoruj
      let t0 = 0, t1 = 1, ok = true;
      for (const [o, d, lo, hi] of [[ax, dx, b.x0, b.x1], [az, dz, b.z0, b.z1]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } }
        else { let u0 = (lo - o) / d, u1 = (hi - o) / d; if (u0 > u1) [u0, u1] = [u1, u0]; t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); if (t0 > t1) { ok = false; break; } }
      }
      if (ok && t0 > 0.02 && t0 < best) best = t0;
    }
    return best;
  };
  W.zoneAt = function (x, z) { for (const zn of W.zones) if (x > zn.x0 && x < zn.x1 && z > zn.z0 && z < zn.z1) return zn.id; return null; };
})(window.CZ);
