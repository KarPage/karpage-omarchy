// The turning platter as the front camera sees it. Every pixel is traced back to its place on the rim or the record; the
// room's light is looked up where that place is, the surface detail where it was before the platter turned. So reflections
// stand still, and brushed metal, strobe dots and grooves run through them in true perspective.
import data from './arm-data.js';
import { plateUrl } from '../../plates.js';

const { f, cx, cy, h } = data.proj, REGION = [640, 236, 2044, 672]; // plate pixels
const PITCH = 2 * Math.PI / 180; // one strobe dot

const VS = `#version 300 es
out vec2 t; void main() { t = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(t * 2. - 1., 0., 1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 t; out vec4 o;
uniform vec4 lens, box; uniform float turn, blur, night;
uniform sampler2D day, dusk, dots, grain, sheen, label;
const float PI = 3.14159265, R = 152.25, SPAN = 1.46607657, CELL = 48., KEYS = 96.;
const vec2 C = vec2(-25.75, 1275.);
const vec3 Z = vec3(19., 13.75, 8.5), N = vec3(192., 180., 168.);

vec3 light(float a, float z, float fast) {
  vec2 p = vec2(a / SPAN * .5 + .5, (clamp((28. - z) / 27., .003, .997) + fast) * .5);
  return mix(textureLod(day, p, 0.).rgb, textureLod(dusk, p, 0.).rgb, night);
}
float even(float a, float row, float by) { return 1. + by * (sin(9. * a + row * 2.) + sin(14. * a + 1. + row) + .8 * sin(23. * a + 4.)); } // no two dots are polished alike
vec3 cell(float key, float row, vec2 uv, float lod) {
  key = clamp(key, 0., KEYS - 1.);
  vec2 at = clamp((uv + .5) * CELL, vec2(.5 * exp2(lod)), vec2(CELL - .5 * exp2(lod)));
  vec3 c = textureLod(dots, (vec2(mod(key, 16.), floor(key / 16.) + row * 6.) * CELL + at) / vec2(768., 864.), lod).rgb;
  return exp2((c * 255. - 127.5) / 51.);
}
void main() {
  vec2 s = box.xy + vec2(t.x, 1. - t.y) * box.zw;
  float k = (s.x - lens.y) / lens.x, q = (s.y - lens.z) / lens.x;
  float yp = (lens.w - 30.) / q; vec2 v = vec2(k * yp, yp) - C;           // on the record
  float m = k * C.x + C.y, disc = m * m - (k * k + 1.) * (dot(C, C) - R * R), yr = (m - sqrt(max(disc, 0.))) / (k * k + 1.);
  float a = atan(k * yr - C.x, C.y - yr), z = lens.w - q * yr;            // on the rim
  float rv = length(v), av = atan(v.x, -v.y) + turn;
  vec2 g = vec2((a + turn) / (2. * PI), (26. - z) / 24.);
  float cut = textureLod(sheen, .5 + vec2(sin(av), cos(av)) * rv * .0029424, max(0., log2(fwidth(rv) * 3.))).a;
  vec3 brush = texture(grain, g).rgb, paper = texture(label, .5 + vec2(sin(av), cos(av)) * rv / 100.).rgb;
  float px = fwidth(z), lod = clamp(log2(max(fwidth(a) * 180. / (2. * PI), px / 5.25) * CELL), 0., 3.5);

  if (rv < 149.4) {
    float on = clamp((50. - rv) / fwidth(rv) + .5, 0., 1.);
    paper = mix(paper, .52 * mix(paper, paper * mat3(.393, .769, .189, .349, .686, .168, .272, .534, .131), .24), night);
    o = vec4(paper * on, max(on, cut * smoothstep(149.4, 147., rv))); return;
  }
  float mask = smoothstep(4.2, 4.2 + 2. * px, z) * (1. - smoothstep(25.2, 25.9, z)) * (1. - smoothstep(1.355, 1.395, abs(a))) * step(0., disc);
  if (mask < .004) { o = vec4(0.); return; }
  float row = clamp(floor((21.625 - z) / 5.25), 0., 2.), n = row < .5 ? N.x : row < 1.5 ? N.y : N.z, p = 2. * PI / n;
  float vv = (row < .5 ? Z.x : row < 1.5 ? Z.y : Z.z) - z;
  vec3 rest = light(a, z, 0.), c = rest;
  if (abs(vv) < 2.625) {
    // every twelfth dot in a row is polished brighter: at speed, when the rest have run together, these can still be followed
    float dot = 1.42 / 5.25, away = abs(fract((a + turn) / p / 12. - 1. / 24. + .5) - .5) * 12.;
    vec3 run = rest + (light(a, z, 1.) - rest) * even(a + turn, row, .2);
    run *= 1. + .30 * exp(-pow(vv / 1.15, 2.)) * smoothstep(1.25, .15, away);
    if (blur < .999) {
      vec3 sum = vec3(0.); float taps = blur < .01 ? 1. : 8.;
      for (float i = 0.; i < taps; i++) {
        float ph = (a + turn) / p + (taps > 1. ? (i + .5) / taps - .5 : 0.) * blur, id = floor(ph), u = ph - id - .5;
        float key = a / p - u + KEYS * .5 - .5, w = fract(key);
        vec3 d = mix(cell(floor(key), row, vec2(u, vv / 5.25), lod), cell(floor(key) + 1., row, vec2(u, vv / 5.25), lod), w);
        d = mix(d, 1. + (d - 1.) * even((id + .5) * p, row, .1), step(1., d));
        d *= 1. + .3 * step(mod(id, 12.), .5) * smoothstep(1.1, .9, length(vec2(u, vv / 5.25)) / dot);
        d = min(rest * d, 1.); sum += d * d;
      }
      c = mix(sqrt(sum / taps), run, smoothstep(.8, 1., blur));
    } else c = run;
  }
  o = vec4(min(c * brush * 2., 1.), 1.) * mask;
}`;

export function createPlatterFront(canvas, plateBase, shown = Promise.resolve()) {
  const [rx, ry, rw, rh] = REGION;
  Object.assign(canvas.style, { left: rx / 2 + 'px', top: ry / 2 + 'px', width: rw / 2 + 'px', height: rh / 2 + 'px' });
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  const names = ['rim-day', 'rim-night', 'rim-dots', 'rim-grain', 'platter-sheen'], slots = ['day', 'dusk', 'dots', 'grain', 'sheen'];
  let images = null, prog = null, U = {}, scale = 0;
  const art = document.createElement('canvas'), pen = art.getContext('2d'); art.width = art.height = 1024;
  let artKey = '', artTex = null, artNew = false;

  function init() {
    prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog); gl.useProgram(prog); U = {};
    for (const n of ['lens', 'box', 'turn', 'blur', 'night', 'label', ...slots]) U[n] = gl.getUniformLocation(prog, n);
    gl.uniform4f(U.lens, f, cx, cy, h); gl.uniform4f(U.box, rx, ry, rw, rh);
    images.forEach((im, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(U[slots[i]], i);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, slots[i] === 'grain' ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
    artNew = true;
  }
  function pasteLabel() {
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, artTex ||= gl.createTexture()); gl.uniform1i(U.label, 5);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const fine = gl.getExtension('EXT_texture_filter_anisotropic'); // seen at a low angle: this keeps the lettering whole
    if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(fine.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    artNew = false;
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); prog = artTex = null; });
  canvas.addEventListener('webglcontextrestored', () => { if (images) init(); api.dirty = true; });

  const api = {
    dirty: true,
    get live() { return !!prog; },
    /** Copies the paper label from its element, wording and style alike, so it can be drawn lying on the record. */
    label(el, again) {
      const box = el.offsetWidth, look = getComputedStyle(el), lines = [...el.querySelectorAll('.vl-imprint, .vl-title, .vl-artist, .vl-meta')].map(e => [e, getComputedStyle(e)]);
      const key = [box, look.backgroundImage, look.color, ...lines.map(([e, c]) => e.textContent + c.font)].join();
      if (!box || (key === artKey && !again)) return;
      artKey = key;
      const k = art.width / box, r = art.width / 2, tint = look.backgroundImage.match(/rgba?\([^)]*\)/g) || ['#222', '#111'];
      const paper = pen.createRadialGradient(r, r, 0, r, r, r); paper.addColorStop(0, tint[0]); paper.addColorStop(1, tint[1]);
      pen.globalAlpha = 1; pen.fillStyle = paper; pen.fillRect(0, 0, art.width, art.width);
      pen.strokeStyle = 'rgba(0,0,0,.22)'; pen.lineWidth = 4 * k; pen.beginPath(); pen.arc(r, r, r, 0, 7); pen.stroke();
      pen.strokeStyle = pen.fillStyle = look.color; pen.globalAlpha = .34; pen.lineWidth = k; pen.beginPath(); pen.arc(r, r, r - 9.5 * k, 0, 7); pen.stroke();
      pen.textAlign = 'center'; pen.textBaseline = 'middle';
      for (const [e, c] of lines) {
        let y = e.offsetHeight / 2; for (let n = e; n && n !== el; n = n.offsetParent) y += n.offsetTop;
        pen.font = `${c.fontWeight} ${parseFloat(c.fontSize) * k}px ${c.fontFamily}`; pen.globalAlpha = +c.opacity;
        const gap = (parseFloat(c.letterSpacing) || 0) * k; pen.letterSpacing = gap + 'px';
        pen.fillText(c.textTransform === 'uppercase' ? e.textContent.toUpperCase() : e.textContent, r + gap / 2, y * k);
      }
      pen.globalAlpha = 1; pen.fillStyle = '#0b0a09'; pen.beginPath(); pen.arc(r, r, 13 * k, 0, 7); pen.fill();
      artNew = api.dirty = true;
    },
    /** Resolves once it can draw; without WebGL the photographed rim underneath simply stays. */
    ready: !gl ? Promise.resolve() : shown.then(() => Promise.all(names.map(async n => { const im = new Image(); im.src = plateUrl(`${plateBase}${n}.webp`); await im.decode(); return im; })))
      .then(l => { images = l; if (!gl.isContextLost()) init(); api.dirty = true; }).catch(() => { /* a missing image leaves the plate as it is */ }),
    fit() {
      const r = canvas.getBoundingClientRect(); if (!r.width) return;
      const s = Math.min(1.8, Math.max(.6, Math.ceil(r.width / (rw / 2) * (devicePixelRatio || 1) * 10) / 10));
      if (s !== scale) { scale = s; canvas.width = Math.round(rw / 2 * s); canvas.height = Math.round(rh / 2 * s); api.dirty = true; }
    },
    /** turn in radians, clockwise from above; blur 0 (each dot sharp) to 1 (run together) */
    draw(turn, blur, night) {
      if (!prog || !scale) return;
      api.dirty = false;
      if (artNew) pasteLabel();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(U.turn, turn); gl.uniform1f(U.blur, blur); gl.uniform1f(U.night, night);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  return api;
}

/** How far the dots run together for a platter that turns `step` radians from one drawn frame to the next. */
export const smear = step => { const x = Math.max(0, Math.min(1, (step / PITCH - .15) / .45)); return x * x * (3 - 2 * x); };
