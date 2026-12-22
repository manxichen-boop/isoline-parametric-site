// A WebGL point cloud whose points are snapped to a square pixel grid.
// It holds a list of shapes and morphs between neighbours by a float index.

import { COUNT, isolineMask, staggerSeeds } from './shapes.js';

// Pass 1 (when the browser allows it): every point stamps a small disc lying in
// its own tangent plane into a low-resolution depth map, one texel per screen
// cell, keeping the nearest value. Together the discs close into the front
// surface. Pass 2 draws the points; any point that sits behind that surface is
// on the far side and is left out, so the cloud reads as a solid with a front
// and a back. Points are lit from the upper left by their normal, which gives
// the shape its volume. Only the cobalt isolines of the far side remain, very
// faint, like hidden lines in a technical drawing.

const SPLAT_VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat3 uRot;
uniform vec2 uCenter;
uniform float uScale;
uniform float uCell;
uniform vec2 uMap;
uniform float uRadius;
varying vec3 vN;
varying float vZ;
varying float vK;
varying float vSize;
void main() {
  vec3 p = uRot * aPos;
  vec3 n = uRot * aNormal;
  float len = length(n);
  float s = 1.0 / (1.0 - p.z * 0.3);
  vec2 c = (uCenter + vec2(p.x, -p.y) * uScale * s) / uCell;
  vec2 ndc = c / uMap * 2.0 - 1.0;
  ndc.y = -ndc.y;
  float k = uScale * s / uCell;
  vSize = 2.0 * ceil(uRadius * k) + 1.0;
  vN = len > 0.001 ? n / len : vec3(0.0, 0.0, 1.0);
  vZ = p.z;
  vK = k;
  // Points with no surface yet (the noise cloud) stamp nothing.
  gl_Position = len > 0.5 ? vec4(ndc, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = vSize;
}`;

const SPLAT_FRAG = `
precision highp float;
uniform float uRadius;
uniform float uBack;
varying vec3 vN;
varying float vZ;
varying float vK;
varying float vSize;
void main() {
  vec2 d = (gl_PointCoord - 0.5) * vSize;
  vec2 dv = vec2(d.x, -d.y) / vK;
  float nz = vN.z >= 0.0 ? max(vN.z, 0.15) : min(vN.z, -0.15);
  float dz = -(vN.x * dv.x + vN.y * dv.y) / nz;
  if (dot(dv, dv) + dz * dz > uRadius * uRadius) discard;
  gl_FragColor = vec4(clamp((vZ + dz - uBack + 1.2) / 2.4, 0.004, 1.0), 0.0, 0.0, 1.0);
}`;

const VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute float aIso;
uniform mat3 uRot;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uScale;
uniform float uCell;
uniform float uSize;
uniform vec2 uMap;
uniform sampler2D uVis;
uniform float uUseVis;
uniform vec3 uLight;
varying float vDepth;
varying float vIso;
varying float vLit;
varying float vHidden;
void main() {
  vec3 p = uRot * aPos;
  float s = 1.0 / (1.0 - p.z * 0.3);
  vec2 cellIx = floor((uCenter + vec2(p.x, -p.y) * uScale * s) / uCell);
  vec2 screen = cellIx * uCell + 0.5 * uCell;
  vec2 ndc = screen / uRes * 2.0 - 1.0;
  ndc.y = -ndc.y;

  float hidden = 0.0;
  if (uUseVis > 0.5) {
    float stored = texture2D(uVis, vec2((cellIx.x + 0.5) / uMap.x, 1.0 - (cellIx.y + 0.5) / uMap.y)).r;
    if (stored > 0.0 && p.z < stored * 2.4 - 1.2 - 0.012) hidden = 1.0;
  }

  vec3 n = uRot * aNormal;
  float len = length(n);
  // Lambert light, darkened toward the silhouette so the outline holds on the lit side too.
  float lit = 0.55;
  if (len > 0.001) {
    n /= len;
    if (n.z < 0.0) n = -n;
    float lambert = max(dot(n, uLight), 0.0) * 0.75 + n.z * 0.3 - 0.05;
    lit = mix(0.55, clamp(lambert, 0.0, 1.0), min(len, 1.0));
  }

  vDepth = clamp(p.z * 0.5 + 0.5, 0.0, 1.0);
  vIso = aIso;
  vLit = lit;
  vHidden = hidden;
  // Far-side points are dropped, except isolines, which stay as faint hidden lines.
  gl_Position = hidden > 0.5 && aIso < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(ndc, -p.z * 0.5, 1.0);
  gl_PointSize = uSize;
}`;

const FRAG = `
precision mediump float;
uniform vec3 uShade;
uniform vec3 uLitColor;
uniform vec3 uFar;
uniform vec3 uAccent;
uniform float uGhost;
varying float vDepth;
varying float vIso;
varying float vLit;
varying float vHidden;
void main() {
  if (vHidden > 0.5) {
    gl_FragColor = vec4(uAccent, uGhost);
    return;
  }
  vec3 base = mix(uShade, uLitColor, smoothstep(0.08, 0.92, vLit));
  vec3 iso = mix(mix(uFar, uAccent, 0.45), uAccent, vDepth);
  gl_FragColor = vec4(mix(base, iso, vIso), 1.0);
}`;

// shade: the side turned away from the light. lit: the side facing it.
// far: only used to fade isolines with depth, as before.
const THEMES = {
  light: {
    shade: [0.098, 0.11, 0.122],
    lit: [0.6, 0.62, 0.615],
    far: [0.74, 0.76, 0.745],
    accent: [0.165, 0.267, 0.831],
    ghost: [0.3]
  },
  dark: {
    shade: [0.26, 0.28, 0.3],
    lit: [0.914, 0.925, 0.91],
    far: [0.25, 0.27, 0.29],
    accent: [0.52, 0.6, 1.0],
    ghost: [0.32]
  }
};

// Light from the upper left, a little in front (view space: x right, y up, z toward the viewer).
const LIGHT = (() => {
  const v = [-0.55, 0.62, 0.56];
  const l = Math.hypot(...v);
  return v.map(x => x / l);
})();

const SPLAT_RADIUS = 0.05;
const SPLAT_BACK = 0.06;

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default class PixelCloud {
  constructor(canvas, shapes, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.shapes = shapes;
    this.reduced = reducedMotion;
    this.morph = 0;
    this.target = 0;
    this.cellCss = 3;
    this.yaw = 0.6;
    this.pitch = -0.38;
    this.dragYaw = 0;
    this.dragPitch = 0;
    this.pointer = { x: 0, y: 0 };
    this.spin = 0.12;
    this.dirty = true;
    this.colors = structuredClone(THEMES.light);
    this.colorTarget = THEMES.light;
    this.positions = new Float32Array(COUNT * 3);
    this.normals = new Float32Array(COUNT * 3);
    this.noNormals = new Float32Array(COUNT * 3);
    this.seeds = staggerSeeds();
    this.lastMorph = -1;
    this.extraYaw = 0;
    this.layoutFn = null;

    const gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: false });
    if (!gl) {
      this.failed = true;
      return;
    }
    this.gl = gl;
    // Fixed attribute slots, so both programs read the same buffers.
    this.program = this.link(VERT, FRAG, ['aPos', 'aNormal', 'aIso']);

    this.posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.positions.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    this.normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.normals.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const isoBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, isoBuf);
    gl.bufferData(gl.ARRAY_BUFFER, isolineMask(), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);

    this.u = this.uniforms(this.program, [
      'uRot', 'uRes', 'uCenter', 'uScale', 'uCell', 'uSize', 'uMap', 'uVis', 'uUseVis', 'uLight',
      'uShade', 'uLitColor', 'uFar', 'uAccent', 'uGhost'
    ]);

    // The far side can only be hidden where the GPU can keep the nearest depth
    // (MAX blending) and read a texture in the vertex shader. Elsewhere the
    // cloud is still lit, just not hidden.
    this.minmax = gl.getExtension('EXT_blend_minmax');
    if (this.minmax && gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0) {
      try {
        this.splat = this.link(SPLAT_VERT, SPLAT_FRAG, ['aPos', 'aNormal']);
        this.su = this.uniforms(this.splat, ['uRot', 'uCenter', 'uScale', 'uCell', 'uMap', 'uRadius', 'uBack']);
        this.visTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.visTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.visFbo = gl.createFramebuffer();
        this.mapSize = [0, 0];
      } catch (err) {
        this.splat = null;
      }
    }

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);

    this.resize = this.resize.bind(this);
    this.frame = this.frame.bind(this);
    this.onPointer = this.onPointer.bind(this);
    window.addEventListener('resize', this.resize);
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  uniforms(program, names) {
    const out = {};
    for (const name of names) out[name] = this.gl.getUniformLocation(program, name);
    return out;
  }

  link(vs, fs, attribs = []) {
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    attribs.forEach((name, i) => gl.bindAttribLocation(p, i, name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.updateLayout();
  }

  // Recompute where the cloud sits. Cheap: it never touches the canvas size (gsap-performance).
  updateLayout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Landscape screens (a phone turned sideways too) get the side-by-side layout.
    const wide = w >= 900 || (w > h && w >= 560);
    this.wide = wide;
    const base = wide
      ? { x: w * 0.7, y: h * 0.52, s: Math.min(h * 0.33, w * 0.23) }
      : { x: w * 0.5, y: h * 0.34, s: Math.min(w * 0.38, h * 0.24) };
    const t = this.layoutFn ? this.layoutFn(w, h, wide, base) : base;
    this.layoutGoal = t;
    if (!this.center || this.reduced) {
      this.center = [t.x, t.y];
      this.scale = t.s;
    }
    this.dirty = true;
  }

  onPointer(e) {
    this.pointer.x = e.clientX / window.innerWidth - 0.5;
    this.pointer.y = e.clientY / window.innerHeight - 0.5;
    if (!this.reduced) this.dirty = true;
  }

  setTarget(index) {
    this.target = Math.max(0, Math.min(this.shapes.length - 1, index));
    if (this.reduced) this.morph = this.target;
    this.dirty = true;
  }

  setShape(index, positions) {
    this.shapes[index] = positions;
    this.lastMorph = -1;
    this.dirty = true;
  }

  // Pages can move and scale the cloud: fn(width, height, wide, base) => { x, y, s } in CSS px.
  setLayout(fn, instant = false) {
    this.layoutFn = fn;
    this.updateLayout();
    if (instant) {
      this.center = [this.layoutGoal.x, this.layoutGoal.y];
      this.scale = this.layoutGoal.s;
    }
  }

  // Jump straight to a morph value, skipping the smoothing (used by timelines).
  setMorphNow(m) {
    this.morph = this.target = Math.max(0, Math.min(this.shapes.length - 1, m));
    this.dirty = true;
  }

  setYaw(rad) {
    this.extraYaw = rad;
    this.dirty = true;
  }

  // Skip drawing while the cloud is faded out.
  setVisible(visible) {
    this.hidden = !visible;
    this.dirty = true;
  }

  setSpin(v) {
    this.spin = v;
  }

  setCell(px) {
    this.cellCss = px;
    this.dirty = true;
  }

  setTheme(name) {
    this.colorTarget = THEMES[name] || THEMES.light;
    if (this.reduced) this.colors = structuredClone(this.colorTarget);
    this.dirty = true;
  }

  drag(dx, dy) {
    this.dragYaw += dx * 0.008;
    this.dragPitch = Math.max(-1.1, Math.min(1.1, this.dragPitch + dy * 0.006));
    this.dirty = true;
  }

  // How far the cloud has turned to the angle a shape asks for (its `view`), 0 to 1.
  facing() {
    const m = Math.max(0, Math.min(this.shapes.length - 1, this.morph));
    const A = this.shapes[Math.floor(m)].view;
    const B = this.shapes[Math.ceil(m)].view;
    const t = ease(m - Math.floor(m));
    if (!A && !B) return { face: 0, view: { yaw: 0, pitch: 0 } };
    if (A && B) {
      return { face: 1, view: { yaw: A.yaw + (B.yaw - A.yaw) * t, pitch: A.pitch + (B.pitch - A.pitch) * t } };
    }
    return { face: A ? 1 - t : t, view: A || B };
  }

  updatePositions() {
    const n = this.shapes.length;
    const m = Math.max(0, Math.min(n - 1, this.morph));
    if (Math.abs(m - this.lastMorph) < 1e-4) return false;
    this.lastMorph = m;
    const a = Math.floor(m);
    const b = Math.min(n - 1, a + 1);
    const f = m - a;
    const A = this.shapes[a];
    const B = this.shapes[b];
    const out = this.positions;
    const nOut = this.normals;
    const NA = A.normals || this.noNormals;
    const NB = B.normals || this.noNormals;
    if (f < 1e-4 || a === b) {
      out.set(A);
      nOut.set(NA);
    } else {
      const seeds = this.seeds;
      for (let i = 0, p = 0; i < COUNT; i++, p += 3) {
        let t = f * 1.6 - seeds[i] * 0.6;
        t = t < 0 ? 0 : t > 1 ? 1 : ease(t);
        out[p] = A[p] + (B[p] - A[p]) * t;
        out[p + 1] = A[p + 1] + (B[p + 1] - A[p + 1]) * t;
        out[p + 2] = A[p + 2] + (B[p + 2] - A[p + 2]) * t;
        nOut[p] = NA[p] + (NB[p] - NA[p]) * t;
        nOut[p + 1] = NA[p + 1] + (NB[p + 1] - NA[p + 1]) * t;
        nOut[p + 2] = NA[p + 2] + (NB[p + 2] - NA[p + 2]) * t;
      }
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, out);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.normBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, nOut);
    return true;
  }

  frame(now) {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.failed || this.hidden) return;

    if (!this.reduced) {
      // Diagrams are read from one side, so the slow spin pauses for them.
      this.yaw += this.spin * dt * (1 - (this.face || 0));
      for (const i of [Math.floor(this.morph), Math.ceil(this.morph)]) {
        if (this.shapes[i]?.animate) {
          this.shapes[i].animate(now / 1000);
          this.lastMorph = -1;
        }
      }
      const k = 1 - Math.pow(0.0025, dt);
      this.morph += (this.target - this.morph) * k;
      if (Math.abs(this.target - this.morph) < 1e-4) this.morph = this.target;
      for (const key of ['shade', 'lit', 'far', 'accent', 'ghost']) {
        for (let i = 0; i < this.colors[key].length; i++) {
          this.colors[key][i] += (this.colorTarget[key][i] - this.colors[key][i]) * k;
        }
      }
      const g = this.layoutGoal;
      this.center[0] += (g.x - this.center[0]) * k;
      this.center[1] += (g.y - this.center[1]) * k;
      this.scale += (g.s - this.scale) * k;
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.updatePositions();
    this.draw();
  }

  draw() {
    const gl = this.gl;
    const { face, view } = this.facing();
    const free = this.yaw + this.extraYaw + this.dragYaw;
    // Take the short way round, chosen once when the turn begins.
    if (face === 0 || this.turns === undefined) this.turns = Math.round((free - view.yaw) / (Math.PI * 2)) * Math.PI * 2;
    this.face = face;
    const sway = this.reduced ? 0 : 1 - face * 0.4;
    const yaw = view.yaw + (free - view.yaw - this.turns) * (1 - face) + this.pointer.x * 0.5 * sway;
    const own = this.pitch + this.dragPitch;
    const pitch = own + (view.pitch - own) * face + this.pointer.y * 0.25 * sway;
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cx = Math.cos(pitch),
      sx = Math.sin(pitch);
    // R = Rx(pitch) * Ry(yaw), column-major for GLSL
    const rot = new Float32Array([cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);

    const d = this.dpr;
    const cell = Math.max(1, Math.round(this.cellCss * d));
    const W = this.canvas.width;
    const H = this.canvas.height;

    let useVis = 0;
    if (this.splat) {
      const mw = Math.ceil(W / cell);
      const mh = Math.ceil(H / cell);
      if (mw !== this.mapSize[0] || mh !== this.mapSize[1]) {
        gl.bindTexture(gl.TEXTURE_2D, this.visTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.visFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.visTex, 0);
        this.fboOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        this.mapSize = [mw, mh];
      }
      if (this.fboOk) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.visFbo);
        gl.viewport(0, 0, mw, mh);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendEquation(this.minmax.MAX_EXT);
        gl.useProgram(this.splat);
        gl.uniformMatrix3fv(this.su.uRot, false, rot);
        gl.uniform2f(this.su.uCenter, this.center[0] * d, this.center[1] * d);
        gl.uniform1f(this.su.uScale, this.scale * d);
        gl.uniform1f(this.su.uCell, cell);
        gl.uniform2f(this.su.uMap, mw, mh);
        gl.uniform1f(this.su.uRadius, SPLAT_RADIUS);
        // Diagrams are flat sheets seen at a slant, so they need more slack before a point counts as hidden.
        gl.uniform1f(this.su.uBack, SPLAT_BACK + 0.07 * (this.face || 0));
        gl.drawArrays(gl.POINTS, 0, COUNT);
        gl.disable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        useVis = 1;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.useProgram(this.program);
    gl.enable(gl.DEPTH_TEST);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, useVis ? this.visTex : null);
    gl.uniform1i(this.u.uVis, 0);
    gl.uniform1f(this.u.uUseVis, useVis);
    gl.uniform2f(this.u.uMap, this.mapSize ? this.mapSize[0] : 1, this.mapSize ? this.mapSize[1] : 1);
    gl.uniformMatrix3fv(this.u.uRot, false, rot);
    gl.uniform2f(this.u.uRes, W, H);
    gl.uniform2f(this.u.uCenter, this.center[0] * d, this.center[1] * d);
    gl.uniform1f(this.u.uScale, this.scale * d);
    gl.uniform1f(this.u.uCell, cell);
    gl.uniform1f(this.u.uSize, Math.max(1, cell - Math.max(1, Math.round(d * 0.6))));
    gl.uniform3fv(this.u.uLight, LIGHT);
    gl.uniform3fv(this.u.uShade, this.colors.shade);
    gl.uniform3fv(this.u.uLitColor, this.colors.lit);
    gl.uniform3fv(this.u.uFar, this.colors.far);
    gl.uniform3fv(this.u.uAccent, this.colors.accent);
    gl.uniform1f(this.u.uGhost, this.colors.ghost[0]);
    gl.drawArrays(gl.POINTS, 0, COUNT);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('pointermove', this.onPointer);
  }
}
