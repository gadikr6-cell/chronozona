// Chronozóna – malý WebGL renderer bez závislostí.
// Souřadnice: X = východ, Z = jih (k silnici), Y = nahoru. 1 jednotka = 1 metr. Matice column-major.
'use strict';
window.CZ = window.CZ || {};
(function (CZ) {
  const M4 = {
    ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
        o[i * 4 + j] = s;
      }
      return o;
    },
    chain(...ms) { let r = ms[0]; for (let i = 1; i < ms.length; i++) r = M4.mul(r, ms[i]); return r; },
    T(x, y, z) { const m = M4.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    S(x, y, z) { const m = M4.ident(); m[0] = x; m[5] = y; m[10] = z; return m; },
    RX(a) { const m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
    RY(a) { const m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
    RZ(a) { const m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
    persp(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
      m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = 2 * far * near / (near - far);
      return m;
    },
    lookAt(e, t, u) {
      let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2];
      let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
      let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
      l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      const m = new Float32Array(16);
      m[0] = xx; m[4] = xy; m[8] = xz; m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
      m[1] = yx; m[5] = yy; m[9] = yz; m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
      m[2] = zx; m[6] = zy; m[10] = zz; m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
      m[15] = 1;
      return m;
    },
    xform(m, x, y, z) {
      return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    },
    xformDir(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; },
  };
  CZ.M4 = M4;

  // ---------- Geometrie (pozice + normála, vždy trojúhelníky) ----------
  function tri(out, a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) out.push(p[0], p[1], p[2], nx, ny, nz);
  }
  function quad(out, a, b, c, d) { tri(out, a, b, c); tri(out, a, c, d); }

  const Geo = {};
  Geo.box = (() => {
    const o = [], h = 0.5;
    const P = (x, y, z) => [x * h, y * h, z * h];
    quad(o, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1));     // +z
    quad(o, P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)); // -z
    quad(o, P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1));     // +x
    quad(o, P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)); // -x
    quad(o, P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1));     // +y
    quad(o, P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)); // -y
    return o;
  })();
  function cylGeo(seg, topR) {
    const o = [];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const b0 = [Math.cos(a0) * .5, -.5, Math.sin(a0) * .5], b1 = [Math.cos(a1) * .5, -.5, Math.sin(a1) * .5];
      const t0 = [Math.cos(a0) * topR, .5, Math.sin(a0) * topR], t1 = [Math.cos(a1) * topR, .5, Math.sin(a1) * topR];
      if (topR > 0) { quad(o, b1, b0, t0, t1); tri(o, [0, .5, 0], t1, t0); }
      else tri(o, b1, b0, [0, .5, 0]);
      tri(o, [0, -.5, 0], b0, b1);
    }
    return o;
  }
  Geo.cyl = cylGeo(10, .5);
  Geo.cone = cylGeo(8, 0);
  Geo.pyramid = cylGeo(4, 0);
  Geo.prism = (() => { // sedlová střecha: hřeben podél X
    const o = [];
    const a = [-.5, -.5, .5], b = [.5, -.5, .5], c = [.5, -.5, -.5], d = [-.5, -.5, -.5], e = [-.5, .5, 0], f = [.5, .5, 0];
    quad(o, a, b, f, e); quad(o, c, d, e, f); tri(o, b, c, f); tri(o, d, a, e); quad(o, d, c, b, a);
    return o;
  })();
  Geo.blob = (() => { // ikosaedr – koruny stromů
    const t = (1 + Math.sqrt(5)) / 2, s = .5 / Math.hypot(1, t);
    const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => p.map(q => q * s));
    const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const o = []; for (const [a, b, c] of f) tri(o, v[a], v[b], v[c]); return o;
  })();
  Geo.plane = (() => { const o = []; quad(o, [-.5, 0, .5], [.5, 0, .5], [.5, 0, -.5], [-.5, 0, -.5]); return o; })();
  CZ.Geo = Geo;

  // ---------- Renderer ----------
  const VS = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol;
uniform mat4 uVP; uniform mat4 uM; uniform vec3 uTint;
varying vec3 vCol; varying vec3 vNor; varying vec3 vWP;
void main(){ vec4 wp = uM * vec4(aPos,1.0); vWP = wp.xyz; vNor = (uM * vec4(aNor,0.0)).xyz; vCol = aCol * uTint; gl_Position = uVP * wp; }`;
  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vCol; varying vec3 vNor; varying vec3 vWP;
uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uFogCol; uniform vec3 uCam;
uniform float uFogNear; uniform float uFogFar; uniform float uAlpha; uniform vec3 uEmit;
uniform vec4 uPL[6]; uniform vec3 uPLC[6];
uniform sampler2D uTex; uniform float uUseTex; uniform vec4 uTexR;
void main(){
  vec3 n = normalize(vNor);
  vec3 V = normalize(uCam - vWP);
  vec3 base = vCol;
  bool tx = uUseTex > 0.5;
  if (tx) base = texture2D(uTex, (vWP.xz - uTexR.xy) / uTexR.zw).rgb * 0.92;
  else {
    float h = fract(sin(dot(floor(vWP.xz * 2.0) + floor(vWP.y * 4.0), vec2(12.9898, 78.233))) * 43758.5453);
    base *= 0.97 + 0.06 * h;
    base *= mix(1.0, mix(0.68, 1.0, smoothstep(0.0, 1.6, vWP.y)), 1.0 - abs(n.y));
  }
  float nd = dot(n, uSun);
  vec3 light = mix(uAmb * 0.7, uAmb * 1.2, n.y * 0.5 + 0.5) + uSunCol * max(nd * 0.8 + 0.2, 0.0);
  for (int i = 0; i < 6; i++) {
    vec3 L = uPL[i].xyz - vWP; float r = uPL[i].w;
    if (r > 0.0) { float dist = length(L); float k = clamp(1.0 - dist / r, 0.0, 1.0);
      light += uPLC[i] * k * k * (0.35 + 0.65 * max(dot(n, L / max(dist, 0.001)), 0.0)); }
  }
  vec3 c = base * light + uEmit;
  if (!tx) {
    vec3 Hv = normalize(uSun + V);
    c += uSunCol * pow(max(dot(n, Hv), 0.0), 36.0) * step(0.0, nd) * 0.28;
    c += uFogCol * pow(1.0 - max(dot(n, V), 0.0), 3.0) * 0.1;
  }
  c = clamp(c, 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
  vec3 vd = normalize(vWP - uCam);
  vec3 fc = uFogCol + uSunCol * pow(max(dot(vd, uSun), 0.0), 6.0) * 0.22;
  float f = clamp((distance(vWP, uCam) - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  gl_FragColor = vec4(mix(c, fc, f), uAlpha);
}`;

  class Mesh { constructor(vbo, count) { this.vbo = vbo; this.count = count; } }

  const R = CZ.R = {
    gl: null, prog: null, loc: {}, meshes: {}, w: 1, h: 1,
    init(canvas) {
      const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
        || canvas.getContext('experimental-webgl');
      if (!gl) throw new Error('WebGL není dostupné');
      this.gl = gl; this.canvas = canvas;
      const sh = (type, src) => {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aNor'); gl.bindAttribLocation(p, 2, 'aCol');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      this.prog = p; gl.useProgram(p);
      for (const n of ['uVP', 'uM', 'uTint', 'uSun', 'uSunCol', 'uAmb', 'uFogCol', 'uCam', 'uFogNear', 'uFogFar', 'uAlpha', 'uEmit', 'uPL', 'uPLC', 'uTex', 'uUseTex', 'uTexR'])
        this.loc[n] = gl.getUniformLocation(p, n);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      for (const k in Geo) this.meshes[k] = this.upload(Geo[k], null);
    },
    // data: [px,py,pz,nx,ny,nz]* ; colors: null => bílá, jinak pole [r,g,b] na vrchol
    upload(data, colors) {
      const gl = this.gl, n = data.length / 6, buf = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 6; k++) buf[i * 9 + k] = data[i * 6 + k];
        buf[i * 9 + 6] = colors ? colors[i * 3] : 1; buf[i * 9 + 7] = colors ? colors[i * 3 + 1] : 1; buf[i * 9 + 8] = colors ? colors[i * 3 + 2] : 1;
      }
      const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
      return new Mesh(vbo, n);
    },
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr)), h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      this.w = w; this.h = h; this.gl.viewport(0, 0, w, h);
    },
    begin(vp, cam, env) {
      const gl = this.gl, L = this.loc;
      gl.clearColor(env.sky[0], env.sky[1], env.sky[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(L.uVP, false, vp);
      gl.uniform3fv(L.uSun, env.sun); gl.uniform3fv(L.uSunCol, env.sunCol); gl.uniform3fv(L.uAmb, env.amb);
      gl.uniform3fv(L.uFogCol, env.sky); gl.uniform3fv(L.uCam, cam);
      gl.uniform1f(L.uFogNear, env.fogNear); gl.uniform1f(L.uFogFar, env.fogFar);
      const pl = new Float32Array(24), plc = new Float32Array(18);
      (env.lights || []).slice(0, 6).forEach((l, i) => { pl.set([l.x, l.y, l.z, l.r], i * 4); plc.set(l.c, i * 3); });
      gl.uniform4fv(L.uPL, pl); gl.uniform3fv(L.uPLC, plc);
      this.vp = vp;
    },
    // obrázek -> textura (NPOT: bez mipmap, clamp)
    loadTexture(img) {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    },
    // plocha s texturou namapovanou podle světových souřadnic: rect = [x0, z0, šířka, hloubka]
    drawTextured(mesh, m, tex, rect) {
      const gl = this.gl, L = this.loc;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(L.uTex, 0); gl.uniform1f(L.uUseTex, 1); gl.uniform4fv(L.uTexR, rect);
      this.draw(mesh, m, null, null, 1, true);
      gl.uniform1f(L.uUseTex, 0);
    },
    draw(mesh, m, tint, emit, alpha, keepTex) {
      const gl = this.gl, L = this.loc;
      if (!keepTex) gl.uniform1f(L.uUseTex, 0);
      if (typeof mesh === 'string') mesh = this.meshes[mesh];
      gl.uniformMatrix4fv(L.uM, false, m);
      gl.uniform3fv(L.uTint, tint || [1, 1, 1]); gl.uniform3fv(L.uEmit, emit || [0, 0, 0]);
      const a = alpha == null ? 1 : alpha;
      gl.uniform1f(L.uAlpha, a);
      if (a < 1) { gl.enable(gl.BLEND); gl.depthMask(false); }
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      if (a < 1) { gl.disable(gl.BLEND); gl.depthMask(true); }
    },
    // Projekce světového bodu do CSS pixelů; null když je za kamerou
    project(x, y, z, cssW, cssH) {
      const m = this.vp;
      const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13];
      const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (cw < 0.1) return null;
      return { x: (cx / cw * .5 + .5) * cssW, y: (1 - (cy / cw * .5 + .5)) * cssH, d: cw };
    },
  };

  // Statický batch: vše, co se nehýbe, sloučené do jednoho bufferu (málo draw callů = rychlé na mobilu)
  class Batch {
    constructor() { this.data = []; this.cols = []; this.mesh = null; }
    add(geo, m, col) {
      const g = Geo[geo];
      for (let i = 0; i < g.length; i += 6) {
        const p = M4.xform(m, g[i], g[i + 1], g[i + 2]);
        let n = M4.xformDir(m, g[i + 3], g[i + 4], g[i + 5]); const l = Math.hypot(n[0], n[1], n[2]) || 1;
        this.data.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l);
        this.cols.push(col[0], col[1], col[2]);
      }
    }
    build() { this.mesh = R.upload(this.data, this.cols); this.data = this.cols = null; return this.mesh; }
  }
  CZ.Batch = Batch;

  CZ.hex = (h) => { let x = h.replace('#', ''); if (x.length === 3) x = x.split('').map(c => c + c).join(''); const n = parseInt(x, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  CZ.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  CZ.lerp = (a, b, t) => a + (b - a) * t;
  CZ.rand = (a, b) => a + Math.random() * (b - a);
  CZ.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  CZ.fmt = (n) => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Kč';
})(window.CZ);
