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
    bounds: { x0: -300, z0: -250, x1: 850, z1: 320 },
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
  function solid(x0, z0, x1, z1, h, c, y0 = 0) { box(x0, y0, z0, x1, h, z1, c); W.colliders.push({ x0, z0, x1, z1 }); }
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

    // Terén
    ground(-700, -600, 1200, 700, 0, col.grass);
    for (let i = 0; i < 14; i++) { // pole na severu s brázdami
      ground(-120, -140 + i * 6, 140, -137 + i * 6, 0.02, i % 2 ? col.field : C('#7f9a45'));
    }
    ground(-140, -60, -60, 30, 0.03, col.field2);
    ground(-46, -46, 36, 27, 0.04, col.asphalt);           // asfalt areálu
    ground(-44, -44, -18, -18, 0.06, col.gravel);          // dvůr Bagrů
    ground(-44, -14, -32, 10, 0.06, C('#7d6a4c'));         // dřevosklad Laďa
    ground(14, 6, 34, 10, 0.06, col.cobble);               // kostky před RG
    ground(1, -9, 7.5, 3, 0.07, C('#6aa143'));             // Lopuchova zahrádka
    for (let x = -58; x < 50; x += 6) ground(x, 32.35, x + 3, 32.65, 0.1, col.line); // středová čára u areálu
    for (let z = 28.6; z < 36.6; z += 0.9) ground(24, z, 28, z + 0.45, 0.1, col.line); // přechod
    ground(-4, 37, 24, 56, 0.07, col.asphalt2);            // benzínka
    ground(8, 26.5, 18, 28.2, 0.06, col.asphalt2);          // vjezd do areálu

    // Plot
    const fence = (x0, z0, x1, z1) => solid(x0, z0, x1, z1, 2, col.fence);
    fence(-46.3, -46.3, -46, 26); fence(-46.3, -46.3, 36, -46); fence(36, -46.3, 36.3, -8);
    fence(-46.3, 26, 4, 26.3); fence(22, 26, 36.3, 26.3); fence(36, 18, 36.3, 26.3);

    // 1) Dvůr Bagry Moravia (SZ) – hromady, skruže, palety
    for (const [x, z, s] of [[-40, -40, 3], [-36, -42, 2.4], [-42, -33, 2.2], [-24, -41, 2]])
      B.add('cone', M4.chain(M4.T(x, s * .5, z), M4.S(s * 2.4, s, s * 2.4)), CZ.pick([C('#9d9282'), C('#6f5e44'), C('#a89f8f')]));
    for (let i = 0; i < 5; i++) B.add('cyl', M4.chain(M4.T(-22 - i * 1.6, 0.6, -24), M4.S(1.5, 1.2, 1.5)), C('#a8a49a'));
    for (let i = 0; i < 4; i++) box(-43, i * 0.2, -26 + i * 1.3, -41.6, i * 0.2 + 0.18, -25 + i * 1.3, C('#a07850'));
    W.colliders.push({ x0: -43, z0: -44, x1: -33, z1: -36 });
    label('Bagry Moravia', -31, 6, -32, 'tenant', 'bagry');
    W.stations.push({ id: 'bagrovani', x: -30, z: -23, r: 3 });

    // 2) Velká severní hala (červená/šedá střecha)
    solid(-16, -42, 20, -31, 7, col.wallGrey);
    gable(-16, -42, 2, -31, 7, 2.5, col.roofRed);
    gable(2, -42, 20, -31, 7, 2.5, col.roofGrey);
    windows(-16, -42, 20, -31, 1, 6, 2, 's');
    box(-12, 9.2, -40, -9, 10, -37, C('#9a9a9a')); box(8, 9.2, -38, 12, 10, -35, C('#9a9a9a'));

    // 3) Věžák (kancelář Zdeny)
    solid(21, -45, 31, -31, 24, col.wallBeige);
    for (const sd of ['s', 'w', 'e']) windows(21, -45, 31, -31, 1, 23, 7, sd);
    box(20.6, 24, -45.4, 31.4, 24.5, -30.6, C('#7a746a'));
    box(25.5, 24.5, -40, 26, 28, -39.5, C('#888'));

    // 4) Zdena servis – dílna (vstup z jihu)
    hall({ id: 'zdena', x0: 8, z0: -30, x1: 21, z1: -17, h: 5, wall: col.wallBeige, roof: col.roofFlat, roofType: 'flat',
      doors: [{ side: 's', a: 11, b: 18 }], doorH: 4, floor: C('#6f6f6c') });
    box(12, 0, -27, 17, 0.25, -21, C('#c43b2a'));             // zvedák
    for (const [x, z] of [[12.3, -26.5], [16.7, -26.5], [12.3, -21.5], [16.7, -21.5]]) box(x - .2, 0, z - .2, x + .2, 1.5, z + .2, C('#c43b2a'));
    car(14.5, -24, 0, C('#2f5fa8'));
    box(8.4, 0, -29.6, 20.6, 3.2, -29.2, C('#56606b'));         // stěna s nářadím
    for (let i = 0; i < 9; i++) box(9 + i * 1.3, 1.2 + (i % 3) * .5, -29.2, 9.4 + i * 1.3, 1.9 + (i % 3) * .5, -29.0, C('#c9ccd0'));
    for (let i = 0; i < 4; i++) B.add('cyl', M4.chain(M4.T(19.6, 0.15 + i * 0.3, -19), M4.S(1.1, 0.3, 1.1)), C('#1c1c1c'));
    label('Zdena servis', 14.5, 7.5, -23, 'tenant', 'zdena');
    W.stations.push({ id: 'oprava', x: 14.5, z: -20.5, r: 2.6 });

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

    // 8) RG STUDIO – hala s modrými vraty (podle fotky a videa)
    hall({ id: 'rg', x0: 16, z0: -13, x1: 33, z1: 6, h: 5.5, wall: col.wallWhite, roof: col.roofRed2, roofType: 'gable', roofH: 3,
      doors: [{ side: 's', a: 21, b: 26 }], doorH: 4.2, floor: C('#6d6a66'), ceil: C('#8a6f4f') });
    box(20.8, 0, 5.7, 21, 4.3, 6.1, col.blueGate); box(26, 0, 5.7, 26.2, 4.3, 6.1, col.blueGate);
    box(26.2, 0, 6.0, 29.5, 4.2, 6.15, col.blueGate);            // odsunuté křídlo vrat
    // zelená tabule = příčka mezi halou a studiem, dveře 24–27
    box(16.3, 0, -3.2, 24, 3.6, -2.9, C('#2f6b45')); box(27, 0, -3.2, 32.7, 3.6, -2.9, C('#2f6b45'));
    box(24, 3.0, -3.2, 27, 3.6, -2.9, C('#2f6b45'));
    W.colliders.push({ x0: 16.3, z0: -3.2, x1: 24, z1: -2.9 }, { x0: 27, z0: -3.2, x1: 32.7, z1: -2.9 });
    for (let i = 0; i < 6; i++) box(17 + i * 1.1, 1.2 + (i % 2) * .8, -2.88, 17.8 + i * 1.1, 1.25 + (i % 2) * .8, -2.86, C('#e8efe8')); // křída
    // vybavení haly
    box(16.4, 0, 0, 17.4, 2.1, 1.1, C('#b9bdc2'));               // lednice (stanice)
    box(16.4, 0, 1.4, 17.4, 1.8, 3.2, C('#efefe6'));             // skříňka s nálepkama
    B.add('cyl', M4.chain(M4.T(18.2, 0.3, 4.3), M4.S(0.7, 0.6, 0.7)), C('#f07a1a')); // oranžový kýbl
    W.colliders.push({ x0: 16.3, z0: 0, x1: 17.5, z1: 3.3 });
    box(28, 0.4, 0.5, 31.5, 0.9, 2.2, C('#3b3b3b'));             // motorka (rám)
    B.add('cyl', M4.chain(M4.T(28.3, 0.55, 1.35), M4.RZ(Math.PI / 2), M4.S(1.1, 0.25, 1.1)), C('#1a1a1a'));
    B.add('cyl', M4.chain(M4.T(31.2, 0.55, 1.35), M4.RZ(Math.PI / 2), M4.S(1.1, 0.25, 1.1)), C('#3a8fd6'));
    box(31.6, 0, 3.4, 32.6, 1.1, 4.6, C('#c0392b')); box(31.7, 1.1, 3.6, 32.5, 1.25, 4.4, C('#333')); // svářečka RG
    W.colliders.push({ x0: 31.5, z0: 3.3, x1: 32.7, z1: 4.7 });
    W.stations.push({ id: 'svarovani', x: 30.4, z: 4, r: 2 });
    // studio: cihlová zeď, PC stoly, gauč, DJ pult
    box(16.4, 0, -12.6, 32.6, 5.4, -12.3, C('#8c7f78'));
    for (let r = 0; r < 9; r++) for (let i = 0; i < 12; i++) box(16.6 + i * 1.35 + (r % 2) * .6, .3 + r * .55, -12.32, 17.6 + i * 1.35 + (r % 2) * .6, .7 + r * .55, -12.26, C('#6f6560'));
    for (let i = 0; i < 3; i++) {
      const x = 18 + i * 2.6;
      box(x, 0, -12, x + 2.2, 0.8, -10.8, C('#1d1d22'));         // stůl
      box(x + 0.3, 0.8, -11.9, x + 1.9, 1.75, -11.8, C('#111'));   // monitor
      W.dyn.push({ geo: 'box', m: M4.chain(M4.T(x + 1.1, 1.28, -11.78), M4.S(1.45, 0.8, 0.02)), col: [0.1, 0.1, 0.1], emit: [0.15, 0.55, 0.9], key: 'monitor' });
      box(x + 0.7, 0, -10.3, x + 1.5, 1.4, -9.6, C('#2a2a33'));    // herní křeslo
    }
    W.colliders.push({ x0: 18, z0: -12, x1: 25.6, z1: -10.6 });
    box(28, 0, -12, 32.5, 0.5, -10, C('#4b2b5e')); box(28, 0.5, -12, 32.5, 1.3, -11.4, C('#4b2b5e')); // gauč
    W.colliders.push({ x0: 28, z0: -12, x1: 32.5, z1: -10.2 });
    box(26.5, 0, -7, 29.5, 1.1, -5.8, C('#222')); box(26.7, 1.1, -6.9, 29.3, 1.2, -6, C('#555')); // DJ pult
    W.colliders.push({ x0: 26.5, z0: -7, x1: 29.5, z1: -5.8 });
    for (let i = 0; i < 2; i++) box(25.3 + i * 4.6, 0, -6.8, 26.1 + i * 4.6, 1.8, -6, C('#151515')); // repro
    W.stations.push({ id: 'gauc', x: 30.2, z: -9.3, r: 2.2 }, { id: 'lednice', x: 18.3, z: 0.6, r: 1.8 },
      { id: 'disco', x: 28, z: -4.8, r: 2.2 }, { id: 'pc', x: 21.8, z: -9.6, r: 2.4 });
    label('RG studio', 24.5, 10.5, -3.5, 'tenant rg', 'rg');
    // před halou: IBC kontejner, pneumatiky, modrý sud (z fotky)
    box(14.4, 0, 0.5, 15.6, 1.2, 2.5, C('#e9e6d6')); box(14.35, 1.2, 0.45, 15.65, 1.26, 2.55, C('#9a9a9a'));
    for (let i = 0; i < 4; i++) B.add('cyl', M4.chain(M4.T(15, 0.13 + i * 0.26, 4.2), M4.S(0.95, 0.26, 0.95)), C('#181818'));
    B.add('cyl', M4.chain(M4.T(32.2, 0.5, 7.2), M4.S(0.7, 1, 0.7)), C('#2f7fd0'));
    W.colliders.push({ x0: 14.3, z0: 0.4, x1: 15.7, z1: 4.8 });

    // 9) Vyjebanec Fukes – dřevo a podvody (střecha zvlášť kvůli požáru)
    solid(27, 9, 35, 16, 4.5, col.wallBeige);
    W.fukesRoof = [];
    gable(27, 9, 35, 16, 4.5, 2.2, col.roofRed, false, W.fukesRoof);
    for (const r of W.fukesRoof) { r.key = 'fukesRoof'; W.dyn.push(r); }
    box(26.9, 0, 11, 27, 3, 14, C('#4a4a4a'));
    // Fukesův sklad dřeva jižně od dílny
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++)
      B.add('cyl', M4.chain(M4.T(28.5 + i * 0.9 + r * 0.45, 0.4 + r * 0.75, 20), M4.RX(Math.PI / 2), M4.S(0.85, 4.5, 0.85)), C('#8a5f36'));
    W.colliders.push({ x0: 28, z0: 17.6, x1: 34.2, z1: 22.4 });
    box(24.6, 0, 19.4, 26.4, 0.9, 20.6, C('#7a5a38'));            // špalek na řezání
    box(23.2, 0, 23, 24.2, 1.6, 24.2, C('#d9c27a'));               // cedule „DŘEVO – AKCE“
    label('Vyjebanec Fukes', 31, 8.5, 12.5, 'tenant', 'fukes');
    W.stations.push({ id: 'drevo', x: 25.5, z: 21.6, r: 2.4 });
    W.fukesFire = { x: 31, z: 12.5 };

    // 10) Svaťa
    solid(-6, 11, 14, 21, 5, C('#d6d0c2'));
    box(-6.2, 5, 10.8, 14.2, 5.3, 21.2, col.roofFlat);
    windows(-6, 11, 14, 21, 1, 4.5, 1, 's');
    const vanTop = car(0, 0, 0, C('#e9e9e9'), []); // dodávka na střeše – Svaťova logika
    for (const p of vanTop) B.add(p.geo, M4.mul(M4.chain(M4.T(2, 5.3, 16), M4.RY(Math.PI / 2)), p.m), p.col);
    label('Svaťa', 4, 9, 16, 'tenant', 'svata');
    W.stations.push({ id: 'svata', x: 4, z: 22.6, r: 2.4 });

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
    car(-13.5, 8, 0, C('#c9c9c9')); car(9, 23, Math.PI / 2, C('#d9b21c')); car(-14, 22, Math.PI / 2, C('#8a1f1f'));
    car(34, 0, 0, C('#efefef')); car(-38, 23, Math.PI / 2, C('#3a3a3a'));

    // Celá vesnice Strání podle leteckého snímku
    buildVillage();

    // Lampy
    for (const [x, z] of [[-20, 27], [0, 27], [20, 27], [40, 27], [-40, 27], [12, 37.5], [30, 4], [-12, -14], [4, 8], [-36, -20]]) lamp(x, z);

    // Stromy – les na severu, pás na západě, aleje
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 120; i++) { const x = -60 + rnd() * 130, z = -50 - rnd() * 16; tree(x, z, 0.9 + rnd() * .5); }
    for (let i = 0; i < 60; i++) { const x = -50 - rnd() * 14, z = -46 + rnd() * 70; tree(x, z, 0.9 + rnd() * .5); }
    for (const [x, z] of [[-14, 24], [-28, 24], [-44, 15], [-44, 5], [7, 6], [12, 4], [-14, -18]]) tree(x, z, 0.8);

    W.spots.push({ id: 'rg', x: 24.5, z: -3.5, r: 8 }, { id: 'zdena', x: 14.5, z: -23, r: 7 }, { id: 'bagry', x: -31, z: -31, r: 12 },
      { id: 'lopuch', x: 4, z: -3, r: 6 }, { id: 'svata', x: 4, z: 21, r: 6 }, { id: 'lado', x: -27, z: 22, r: 8 }, { id: 'fukes', x: 28, z: 17, r: 8 },
      { id: 'benzinka', x: 10, z: 46, r: 10 });
    W.forestsM = FORESTS.map(([px, py, rx, ry]) => { const [x, z] = PX(px, py); return { x, z, ex: rx * 0.67, ez: ry * 0.67 }; });
    W.staticMesh = B.build();
    B = null;

    // Stromy jako kolize (kmeny) – jen ty v dosahu hráče
    for (const t of W.trees) if (t.x > W.bounds.x0 && t.x < W.bounds.x1 && t.z > W.bounds.z0 && t.z < W.bounds.z1)
      W.colliders.push({ x0: t.x - .4, z0: t.z - .4, x1: t.x + .4, z1: t.z + .4 });
  };


  // ================= VESNICE STRÁNÍ =================
  // Převod z pixelů leteckého snímku (1692×929) na metry ve hře. Areál Chronozóny je kotva: silnice pod ním = z 32.5.
  // Měřítko ~0,67 m/px je odhad z velikosti areálu na snímku, ne geodetické měření.
  const PX = (px, py) => [(px - 440) * 0.67, (py - 400) * 0.67 + 32.5];
  const ROADS = [
    { w: 8, main: true, pts: [PX(0, 605), PX(150, 555), PX(270, 505), [-90, 55], [-62, 32.5], [52, 32.5], PX(560, 395), PX(700, 420), PX(850, 460), PX(1000, 490), PX(1150, 520), PX(1300, 545), PX(1450, 540), PX(1550, 500), PX(1692, 455)] },
    { w: 6, pts: [PX(330, 500), PX(480, 480), PX(650, 445), PX(720, 430)] },
    { w: 6, pts: [PX(90, 690), PX(250, 640), PX(400, 630), PX(560, 575), PX(700, 565), PX(800, 600)] },
    { w: 6, pts: [PX(700, 420), PX(720, 340), PX(740, 260), PX(775, 140)] },
    { w: 6, pts: [PX(1590, 540), PX(1610, 700), PX(1630, 800), PX(1640, 900)] },
    { w: 6, pts: [PX(95, 525), PX(110, 440), PX(265, 395), [-90, 55]] },
    { w: 5, pts: [PX(1340, 545), PX(1360, 470), PX(1500, 440)] },
    { w: 5, pts: [PX(990, 490), PX(1010, 450), PX(1130, 470)] },
  ];
  const FORESTS = [ // elipsy lesů ze snímku [px, py, rx, ry]
    [1160, 210, 95, 170], [1420, 170, 75, 150], [1610, 300, 80, 260], [1620, 760, 70, 160], [770, 735, 75, 50],
    [975, 800, 75, 120], [400, 760, 45, 150], [880, 60, 110, 45], [1290, 720, 30, 50], [25, 420, 30, 180],
    [600, 680, 25, 60], [1500, 690, 40, 60],
  ];
  const FIELDS = [ // obdélníky polí [px0, py0, px1, py1, barva]
    [0, 0, 130, 210, '#8a6a48'], [130, 20, 380, 330, '#7d6346'], [0, 250, 70, 360, '#8a6a48'], [450, 0, 660, 250, '#6f9a3f'],
    [820, 60, 1090, 440, '#77a145'], [1200, 120, 1390, 460, '#6f9a3f'], [430, 700, 700, 929, '#6a9640'],
    [1050, 600, 1450, 840, '#74a044'], [0, 700, 300, 929, '#6f9a3f'],
  ];
  const LANDMARKS = [ // vymyšlené body zájmu pro hru (na snímku nejsou popsané)
    { id: 'hospoda', name: 'Hospoda U Zlatého bagru', p: PX(705, 455), col: '#c9b28a' },
    { id: 'vecerka', name: 'Večerka u Vietnamce', p: PX(1000, 520), col: '#d8d0c0' },
    { id: 'hriste', name: 'Fotbalové hřiště', p: PX(560, 700), pitch: true },
    { id: 'kaplicka', name: 'Kaplička', p: PX(1150, 495), chapel: true },
    { id: 'obecni', name: 'Obecní úřad', p: PX(850, 435), col: '#e8e2cf' },
  ];
  W.villageRoads = ROADS;

  function segDist(x, z, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
    const t = CZ.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
    return Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
  }
  function nearRoad(x, z) {
    let d = 1e9;
    for (const r of ROADS) for (let i = 0; i < r.pts.length - 1; i++) d = Math.min(d, segDist(x, z, r.pts[i], r.pts[i + 1]) - r.w / 2);
    return d;
  }
  W.nearRoad = nearRoad;
  const inCompound = (x, z, m = 0) => x > -52 - m && x < 40 + m && z > -52 - m && z < 28 + m;
  const inStation = (x, z) => x > -10 && x < 30 && z > 36 && z < 58;

  function rbox(cx, cy, cz, ang, sx, sy, sz, c) { B.add('box', M4.chain(M4.T(cx, cy, cz), M4.RY(ang), M4.S(sx, sy, sz)), c); }
  function rcollide(cx, cz, ang, sx, sz) {
    const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang));
    const hx = (sx * c + sz * s) / 2 * 0.92, hz = (sx * s + sz * c) / 2 * 0.92;
    W.colliders.push({ x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz });
  }
  function vhouse(cx, cz, ang, w, d, wallC, roofC) {
    // w = hloubka od silnice (lokální X), d = šířka do ulice; štít do ulice jako na snímku
    rbox(cx, 1.7, cz, ang, w, 3.4, d, wallC);
    B.add('prism', M4.chain(M4.T(cx, 3.4 + 1.2, cz), M4.RY(ang), M4.S(w + 0.8, 2.4, d + 0.8)), roofC);
    rcollide(cx, cz, ang, w, d);
  }
  function ftree(x, z, s) { // levnější strom do lesů
    const h = (4 + Math.random() * 3) * s;
    B.add('box', M4.chain(M4.T(x, h * 0.3, z), M4.S(0.5 * s, h * 0.6, 0.5 * s)), col.trunk);
    B.add('blob', M4.chain(M4.T(x, h, z), M4.RY(Math.random() * 6), M4.S(5 * s, 4.6 * s, 5 * s)), CZ.pick([col.leaf, col.leaf2, col.leaf3]));
    W.trees.push({ x, z });
  }

  function buildVillage() {
    let seed = 1234; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // pole
    for (const [a, b, c, d, cc] of FIELDS) {
      const p0 = PX(a, b), p1 = PX(c, d);
      if (inCompound((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 30)) continue;
      ground(p0[0], p0[1], p1[0], p1[1], 0.015, C(cc));
    }
    // silnice: pruhy podél úseků + kolečka v ohybech
    for (const r of ROADS) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        B.add('plane', M4.chain(M4.T((ax + bx) / 2, 0.08, (az + bz) / 2), M4.RY(Math.atan2(dx, dz)), M4.S(r.w, 1, len)), col.road);
      }
      for (const [x, z] of r.pts) B.add('cyl', M4.chain(M4.T(x, 0.06, z), M4.S(r.w, 0.04, r.w)), col.road);
    }
    // nejdřív místa pro body zájmu, ať do nich nestavíme domy
    for (const L of LANDMARKS) { let [x, z] = L.p; for (let k = 0; k < 20 && nearRoad(x, z) < (L.pitch ? 24 : 9); k++) z -= 2; L.x = x; L.z = z; L.rr = L.pitch ? 40 : 14; }
    const onLandmark = (x, z) => LANDMARKS.some(L => Math.hypot(L.x - x, L.z - z) < L.rr);
    // domy podél silnic, za nimi dlouhé zahrady (typické pro Strání)
    const houses = [];
    const wallCols = ['#e7dcc6', '#ddd2bc', '#efe7d6', '#d9cdb3', '#e9e0cf', '#cfc6b4'].map(C), roofCols = ['#b5502e', '#c0613a', '#a84a2a', '#9c4b33', '#c46a3f'].map(C);
    const gardenCols = ['#5d8c37', '#6a9a3e', '#578333', '#71a043'].map(C);
    for (const r of ROADS) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        const ux = dx / len, uz = dz / len, ang = Math.atan2(dx, dz);
        for (let t = 6; t < len - 4; t += 10.5 + rnd() * 3) {
          for (const side of [-1, 1]) {
            if (rnd() < 0.12) continue; // proluky
            const off = r.w / 2 + 6.5 + rnd() * 2.5;
            const nx = uz * side, nz = -ux * side;
            const cx = ax + ux * t + nx * off, cz = az + uz * t + nz * off;
            if (inCompound(cx, cz, 6) || inStation(cx, cz) || onLandmark(cx, cz)) continue;
            if (nearRoad(cx, cz) < 4.5) continue;
            if (houses.some(h => Math.hypot(h[0] - cx, h[1] - cz) < 9)) continue;
            houses.push([cx, cz]);
            vhouse(cx, cz, ang, 9 + rnd() * 3, 6.5 + rnd() * 1.5, CZ.pick(wallCols), CZ.pick(roofCols));
            // zahrada
            const gl = 22 + rnd() * 14, gx = cx + nx * (gl / 2 + 5), gz = cz + nz * (gl / 2 + 5);
            if (!inCompound(gx, gz, 4) && nearRoad(gx, gz) > 0 && !onLandmark(gx, gz)) {
              B.add('plane', M4.chain(M4.T(gx, 0.02 + (houses.length % 7) * 0.002, gz), M4.RY(ang), M4.S(gl, 1, 7.5)), CZ.pick(gardenCols));
              if (rnd() < 0.55) { const k = rnd() * 0.8 - 0.4; tree(gx + nx * gl * k, gz + nz * gl * k, 0.55 + rnd() * 0.25); }
            }
          }
        }
      }
    }
    W.houseCount = houses.length;
    // lampy podél hlavní silnice
    const main = ROADS[0].pts;
    for (let i = 0; i < main.length - 1; i++) {
      const [ax, az] = main[i], [bx, bz] = main[i + 1], len = Math.hypot(bx - ax, bz - az);
      for (let t = 20; t < len; t += 45) { const k = t / len; const x = ax + (bx - ax) * k, z = az + (bz - az) * k; if (!inCompound(x, z, 2)) lamp(x + 5, z + 5); }
    }
    // lesy
    for (const [px, py, rx, ry] of FORESTS) {
      const [cx, cz] = PX(px, py), ex = rx * 0.67, ez = ry * 0.67;
      const n = Math.min(240, Math.round(Math.PI * ex * ez / 130));
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
        const x = cx + Math.cos(a) * ex * rr, z = cz + Math.sin(a) * ez * rr;
        if (nearRoad(x, z) < 3 || inCompound(x, z, 4) || onLandmark(x, z)) continue;
        ftree(x, z, 0.85 + rnd() * 0.5);
      }
    }
    // body zájmu
    for (const L of LANDMARKS) {
      const x = L.x, z = L.z;
      if (L.pitch) {
        ground(x - 30, z - 20, x + 30, z + 20, 0.05, C('#4f9a3a'));
        for (const [a, b, c, d] of [[-30, -20, 30, -19.7], [-30, 19.7, 30, 20], [-30, -20, -29.7, 20], [29.7, -20, 30, 20], [-0.15, -20, 0.15, 20]]) ground(x + a, z + b, x + c, z + d, 0.06, col.line);
        for (const sx of [-1, 1]) { box(x + sx * 30 - .1, 0, z - 3.6, x + sx * 30 + .1, 2.4, z - 3.4, col.line); box(x + sx * 30 - .1, 0, z + 3.4, x + sx * 30 + .1, 2.4, z + 3.6, col.line); box(x + sx * 30 - .1, 2.3, z - 3.6, x + sx * 30 + .1, 2.5, z + 3.6, col.line); }
      } else if (L.chapel) {
        solid(x - 3, z - 4, x + 3, z + 4, 5, C('#f1ece0'));
        gable(x - 3, z - 4, x + 3, z + 4, 5, 2.5, C('#7a4a2a'), true);
        box(x - 1.2, 5, z - 5.5, x + 1.2, 10, z - 3.1, C('#f1ece0'));
        B.add('pyramid', M4.chain(M4.T(x, 11.5, z - 4.3), M4.RY(Math.PI / 4), M4.S(3.4, 3, 3.4)), C('#3f5f4a'));
      } else {
        solid(x - 7, z - 5, x + 7, z + 5, 4.2, C(L.col));
        gable(x - 7, z - 5, x + 7, z + 5, 4.2, 2.6, col.roofRed, false);
        windows(x - 7, z - 5, x + 7, z + 5, 0.8, 3.6, 1, 's');
      }
      label(L.name, x, L.pitch ? 4 : 9, z, 'tenant place', L.id);
      W.spots.push({ id: L.id, name: L.name, x, z, r: L.pitch ? 32 : 14 });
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

  W.drawExcavator = function (x, z, yaw, t, tint, armPhase, glow) {
    const R = CZ.R, base = M4.chain(M4.T(x, 0, z), M4.RY(yaw));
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
