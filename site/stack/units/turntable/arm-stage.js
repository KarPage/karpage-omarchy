// Draws the SL-M5 tonearm. The arm was path traced at a series of yaw angles; each texture is laid over a mesh
// that knows how far away every part of it is, so any pose in between is a true reprojection, not a crossfade.
import data from './arm-data.js';
import { plateUrl } from '../../plates.js';

const P = data.proj, RAD = Math.PI / 180;
const MESH = Int16Array.from(new Int16Array(Uint8Array.from(atob(data.mesh), c => c.charCodeAt(0)).buffer));

const VS = `#version 300 es
in vec3 p; in vec2 uv; out vec2 t;
uniform vec4 pose; uniform vec3 pivot; uniform vec4 lens; uniform vec4 box; uniform vec3 plan; uniform vec2 shift;
void main() {
  t = uv; vec2 s;
  if (plan.x < 0.) s = p.xy + shift * (1. - smoothstep(.35, 1., uv.y));
  else {
    float y = p.y * pose.w + p.z * pose.z, z = p.z * pose.w - p.y * pose.z;
    vec3 w = vec3(p.x * pose.y + y * pose.x, y * pose.y - p.x * pose.x, z) + pivot;
    s = plan.x > 0. ? vec2(plan.y + (w.x - pivot.x) * plan.x, plan.z - (w.y - pivot.y) * plan.x)
                    : vec2(lens.y + lens.x * w.x / w.y, lens.z + lens.x * (lens.w - w.z) / w.y);
  }
  vec2 c = (s - box.xy) / box.zw;
  gl_Position = vec4(c.x * 2. - 1., 1. - c.y * 2., 0., 1.);
}`;
const FS = `#version 300 es
precision highp float; in vec2 t; out vec4 o; uniform sampler2D tex; uniform float weight, over;
void main() {
  vec4 c = texture(tex, t);
  o = (over > .5 ? vec4(c.rgb * .5, 1. - c.a) : vec4(c.rgb * c.a, c.a)) * weight;
}`;
const QVS = `#version 300 es
out vec2 t; void main() { t = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(t * 2. - 1., 0., 1.); }`;
const QFS = `#version 300 es
precision highp float; in vec2 t; out vec4 o; uniform sampler2D tex, grade; uniform float night, over; uniform vec2 span;
vec3 curve(vec3 c) { c = c * (255. / 256.) + .5 / 256.; return vec3(texture(grade, vec2(c.r, .25)).r, texture(grade, vec2(c.g, .25)).g, texture(grade, vec2(c.b, .25)).b); }
void main() {
  vec4 c = texture(tex, t);
  if (c.a + c.r + c.g + c.b < .002) discard;
  float a = max(c.a, .001), g = texture(grade, vec2(mix(span.x, span.y, t.x), .75)).r * 2.;
  vec3 d = over > .5 ? c.rgb : clamp(c.rgb / a, 0., 1.);
  vec3 n = clamp(curve(d) * g, 0., 1.);
  d = mix(d, n, night);
  o = vec4(over > .5 ? d : d * c.a, c.a);
}`;

export function createArmStage(canvas, { view, base, region }) {
  const set = data[view], top = view === 'top';
  const [rx, ry, rw, rh] = region; // plate pixels
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  let lost = false, night = 0, scale = 0;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; for (const it of items) it.tex = it.vao = null; if (gl) init(); for (const it of items) if (it.img) upload(it); api.dirty = true; });

  const items = [];
  for (const [kind, list] of Object.entries(set)) for (const it of list) { it.kind = kind; items.push(it); }
  let prog, quad, U, Q, fbo, acc, grade;

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 1, 'uv'); gl.linkProgram(p);
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return [p, u];
  }
  function init() {
    [prog, U] = program(VS, FS); [quad, Q] = program(QVS, QFS);
    grade = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, grade);
    const g = new Uint8Array(256 * 2 * 4);
    for (let i = 0; i < 256; i++) {
      for (let c = 0; c < 3; c++) g[i * 4 + c] = data.lut[c][i];
      const f = i / 255 * (data.gain.length - 1), k = Math.floor(f), v = data.gain[k] + (data.gain[Math.min(k + 1, data.gain.length - 1)] - data.gain[k]) * (f - k);
      g[1024 + i * 4] = Math.round(v * 127.5); g[i * 4 + 3] = g[1027 + i * 4] = 255;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, g);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    fbo = gl.createFramebuffer(); acc = null; scale = 0;
  }
  function resize(s) {
    if (s === scale) return; scale = s;
    canvas.width = Math.round(rw / 2 * s); canvas.height = Math.round(rh / 2 * s);
    if (!gl) return;
    if (acc) gl.deleteTexture(acc);
    acc = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, acc);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, canvas.width, canvas.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, acc, 0);
    api.dirty = true;
  }
  function fit() { // match the pixels actually on screen: sharp when large, cheap when small
    const r = canvas.getBoundingClientRect(); if (!r.width) return;
    const want = r.width / (rw / 2) * (devicePixelRatio || 1);
    resize(Math.min(1.6, Math.max(0.6, Math.ceil(want * 10) / 10)));
  }
  function geometry(it) {
    const [nx, ny] = it.g || [1, 6], v = new Float32Array((nx + 1) * (ny + 1) * 5), ix = new Uint16Array(nx * ny * 6);
    for (let y = 0, k = 0; y <= ny; y++) for (let x = 0; x <= nx; x++, k += 5) {
      const q = y * (nx + 1) + x;
      if (it.g) for (let c = 0; c < 3; c++) v[k + c] = MESH[it.o / 2 + q * 3 + c] / 64;
      else { v[k] = it.b[0] + (it.b[2] - it.b[0]) * x / nx; v[k + 1] = it.b[1] + (it.b[3] - it.b[1]) * y / ny; }
      v[k + 3] = x / nx; v[k + 4] = y / ny;
    }
    for (let y = 0, k = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const a = y * (nx + 1) + x, b = a + nx + 1; ix.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6; }
    it.vao = gl.createVertexArray(); gl.bindVertexArray(it.vao); it.count = ix.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }
  function upload(it) {
    geometry(it);
    it.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, it.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, it.img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }
  function load(it) {
    return it.wait ||= (async () => {
      const im = new Image(); im.src = plateUrl(`${base}plate/arm/${it.n}.webp`);
      await im.decode();
      it.img = im;
      try { if (gl) it.img = await createImageBitmap(im, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { /* the element itself uploads fine */ }
      if (gl && !lost) upload(it);
      it.ok = true; api.dirty = true;
    })().catch(() => { it.wait = null; });
  }
  const near = (list, y) => { // the two keys either side of an angle and the blend between them, among those loaded
    let a = null, b = null;
    for (const it of list) if (it.ok) { if (it.y <= y && (!a || it.y > a.y)) a = it; if (it.y >= y && (!b || it.y < b.y)) b = it; }
    a ||= b; b ||= a;
    return a ? [a, b, a === b ? 0 : (y - a.y) / (b.y - a.y)] : null;
  };
  const wanted = (list, y) => { let a = list[0], b = list[list.length - 1]; for (const it of list) { if (it.y <= y && it.y > a.y) a = it; if (it.y >= y && it.y < b.y) b = it; } return [a, b]; };

  function layer(parts, { over = 0, warp = 1, yaw = 0, pitch = 0, shift = [0, 0] } = {}) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog); gl.blendFunc(gl.ONE, gl.ONE); gl.activeTexture(gl.TEXTURE0);
    gl.uniform4f(U.pose, Math.sin(yaw * RAD), Math.cos(yaw * RAD), Math.sin(pitch * RAD), Math.cos(pitch * RAD));
    gl.uniform3fv(U.pivot, P.pivot); gl.uniform4f(U.lens, P.f, P.cx, P.cy, P.h); gl.uniform4f(U.box, rx, ry, rw, rh);
    gl.uniform3f(U.plan, warp ? (top ? P.tk : 0) : -1, P.tpx, P.tpy); gl.uniform2fv(U.shift, shift); gl.uniform1f(U.over, over); gl.uniform1i(U.tex, 0);
    let any = false;
    for (const [it, w] of parts) if (it && w > .004) { gl.bindTexture(gl.TEXTURE_2D, it.tex); gl.uniform1f(U.weight, w); gl.bindVertexArray(it.vao); gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_SHORT, 0); any = true; }
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!any) return;
    gl.useProgram(quad); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindTexture(gl.TEXTURE_2D, acc); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, grade); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(Q.tex, 0); gl.uniform1i(Q.grade, 1); gl.uniform1f(Q.night, night); gl.uniform1f(Q.over, over); gl.uniform2f(Q.span, rx / 3672, (rx + rw) / 3672);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const pair = (kind, y, k = 1) => { const n = near(set[kind] || [], y); return n ? [[n[0], (1 - n[2]) * k], [n[1], n[2] * k]] : []; };

  function draw2d(yaw) { // no WebGL: nearest keyframes, still correct at rest and while playing
    const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height);
    g.filter = night > .5 ? 'brightness(.56) sepia(.42)' : 'none';
    for (const kind of top ? ['base', 'wand', 'arch'] : ['base', 'cw', 'arch', 'lift', 'wand']) {
      const n = near(set[kind], yaw); if (!n) continue; const it = n[2] > .5 ? n[1] : n[0], k = scale / 2;
      g.drawImage(it.img, (it.b[0] - rx) * k, (it.b[1] - ry) * k, (it.b[2] - it.b[0]) * k, (it.b[3] - it.b[1]) * k);
    }
  }

  const api = {
    dirty: true,
    get ready() { return set.wand[0].ok; },
    set night(v) { if (v !== night) { night = v; api.dirty = true; } },
    get night() { return night; },
    fit,
    /** Loads what a pose needs. */
    need(yaw) { return Promise.all(['base', 'arch', 'lift', 'cw', 'wand', 'shup', 'shdn'].flatMap(k => set[k] ? wanted(set[k], yaw).map(load) : [])); },
    /** Then everything else, a few at a time, nearest the rest position first. */
    async rest() { for (const it of [...items].sort((a, b) => a.y - b.y)) if (!it.ok) await load(it); },
    has(yaw) { return wanted(set.wand, yaw).every(i => i.ok); },
    /** yaw and pitch in degrees; up is the pitch at which the shadows were rendered raised. */
    draw(yaw, pitch, up = 2.6) {
      if (lost || !scale) return; api.dirty = false;
      if (!gl) return draw2d(yaw);
      gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clear(gl.COLOR_BUFFER_BIT);
      const down = Math.max(0, Math.min(1, 1 - pitch / up)), first = set.shdn?.[0]?.y ?? 99;
      const d = yaw >= first ? down * down * (3 - 2 * down) : 0;
      layer([...pair('shup', yaw, 1 - d), ...(d ? pair('shdn', yaw, d) : [])], { over: 1, yaw });
      layer(pair('base', yaw), { warp: 0 });
      if (!top) layer(pair('cw', yaw), { yaw, pitch });
      if (!top) layer(pair('arch', yaw), { warp: 0 });
      if (!top) layer(pair('lift', yaw), { warp: 0, shift: [0, -Math.max(0, pitch) * 3.4] });
      layer(pair('wand', yaw), { yaw, pitch });
      if (top) layer(pair('arch', yaw), { warp: 0 });
    },
  };
  if (gl) init();
  return api;
}
