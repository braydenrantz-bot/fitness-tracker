// The place: sky, a printed mountain, a forest with runs cut in it, the snow
// under the camera, a jump, a chairlift and falling snow. Everything is drawn in
// a handful of flat inks per sky, like a ski poster; only the board is lit.

import {
  BackSide, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute,
  Group, HemisphereLight, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial,
  MirroredRepeatWrapping, OrthographicCamera, PlaneGeometry, PMREMGenerator, Points, RedFormat, RGBAFormat, Scene, ShaderMaterial, SphereGeometry,
  Texture, Vector3, BoxGeometry, Object3D, NoColorSpace, UnsignedByteType, WebGLRenderTarget,
} from '../../vendor/three.js';

const RAD = Math.PI / 180;

/** inks: [lit, soft shadow, shadow, rock or tree lit, rock or tree dark]; word: the big title, where the sky is too pale for the paper color; fog: how light a storm is, for dark lettering on a pale sky */
export const SKIES = {
  bluebird: {
    name: 'Bluebird', price: 0, evening: 0,
    sky: ['#0d3fa6', '#2368cc', '#6fb2ee', '#c4e6fb'],
    sun: { az: -26, el: 34, size: 2.1, color: '#fffbe6', rings: 3, glow: '#8cc4f5' },
    peak: ['#fffdf6', '#bdd7f4', '#6b9bd9', '#4a64a0', '#182c68'],
    wood: ['#fffdf6', '#b0cef0', '#78a4de', '#2f5f77', '#0e2a48'],
    snow: ['#fffdf6', '#cfe1f6', '#93b9e8', '#b4cfee'],
    ink: '#0f1e46', paper: '#fffdf6', key: '#fff4dc', fill: '#8fbdf5', bounce: '#ffffff', flakes: 0.25, wind: 0.25, dye: '#1f63d8', cable: '#1b3a7c', cloud: 0.5,
  },
  alpenglow: {
    name: 'Alpenglow', price: 400, evening: 1,
    sky: ['#25266e', '#6a4396', '#ef7b7d', '#ffd3a3'],
    sun: { az: 9.5, el: 6.2, size: 3.6, color: '#fff0c4', rings: 4, glow: '#ff9d86' },
    peak: ['#ffc08c', '#ee7a70', '#6a58a4', '#8c3e60', '#2c2662'],
    wood: ['#ffcea8', '#c480a8', '#7862aa', '#623468', '#241e54'],
    snow: ['#ffd9b8', '#eba6a4', '#a886bf', '#eeb4a4'],
    ink: '#2a1a4e', paper: '#fff1e2', key: '#ffc890', fill: '#8f7be0', bounce: '#ffb79a', flakes: 0.12, wind: 0.1, dye: '#7c3aa8', cable: '#3a2566', cloud: 0.75, light: [1, 0.86, 0.78],
  },
  nightlaps: {
    name: 'Night Laps', price: 700, evening: 0,
    sky: ['#050a20', '#0b1a44', '#173066', '#2c5090'],
    sun: { az: 11, el: 27, size: 2.4, color: '#f6f0d8', rings: 2, glow: '#284a88' },
    peak: ['#a9c1ea', '#5f80c0', '#2c4684', '#23386e', '#0c1739'],
    wood: ['#8fabdc', '#46659f', '#27427a', '#14294f', '#070f29'],
    snow: ['#fff3cf', '#c9d3ee', '#6c88c4', '#dcdbd8'],
    ink: '#0b1536', paper: '#fff8e4', key: '#fff0cc', fill: '#5d80d8', bounce: '#a9bdf0', flakes: 0.45, wind: 0.2, dye: '#e0562b', cable: '#050b22', cloud: 0.2, stars: 1, light: [0.72, 0.79, 0.98],
  },
  powderday: {
    name: 'Powder Day', price: 500, evening: 0,
    sky: ['#7f9db6', '#a3bccf', '#c9d9e4', '#e9f1f5'],
    sun: { az: -14, el: 24, size: 2.6, color: '#f8fbfc', rings: 0, glow: '#dbe7ee' },
    peak: ['#f1f7fa', '#d3e1ea', '#b3c8d7', '#98afc2', '#7791a8'],
    wood: ['#f7fbfd', '#d2e0e9', '#b2c7d5', '#54758a', '#2d4a5f'],
    snow: ['#ffffff', '#dfeaf1', '#b9cedc', '#d3e1ea'],
    ink: '#17303f', paper: '#ffffff', word: '#17303f', key: '#ffffff', fill: '#b5ccdc', bounce: '#ffffff', flakes: 1, wind: 0.9, dye: '#d9482b', cable: '#4b667a', cloud: 1.4, fog: 1, light: [0.94, 0.97, 1],
  },
  slushcup: {
    name: 'Slush Cup', price: 900, evening: 0,
    sky: ['#0787a6', '#35b3c1', '#a6e0cd', '#fff0bd'],
    sun: { az: -20, el: 30, size: 3.4, color: '#fff7c8', rings: 5, glow: '#ffe28a' },
    peak: ['#fffdf0', '#f3e2c0', '#d3b893', '#b07a54', '#5e3a35'],
    wood: ['#fffbe6', '#e6dcae', '#bccb92', '#2f8a55', '#0d4f42'],
    snow: ['#fffdf0', '#e5eed8', '#b5dccf', '#dce7cf'],
    ink: '#0a3d3b', paper: '#fffdf0', word: '#0a3d3b', key: '#fff3c0', fill: '#8fd8d0', bounce: '#fff6d8', flakes: 0, wind: 0.1, dye: '#e2467a', cable: '#0c5a5c', cloud: 0.6, fog: 1.2,
  },
};

const mix = (a, b, k) => a + (b - a) * k;

/**
 * A sky in bad weather, from 0, clear, to 1: grey inks, flat light, driving
 * snow. Light stays light and dark stays dark, so lettering can still be read.
 */
export function stormy(sky, bad) {
  if (!bad) return sky;
  const grey = (much, dim) => (c) => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const l = 0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2]; return `#${v.map((x, i) => Math.round(Math.min(255, mix(x, l * [0.84, 0.99, 1.2][i] * dim, much * bad))).toString(16).padStart(2, '0')).join('')}`; };
  const [far, near] = [grey(0.9, sky.fog || 0.9), grey(0.7, 0.93)]; const all = (key, f) => ({ [key]: sky[key].map(f) });
  return { ...sky, ...all('sky', far), ...all('peak', far), ...all('wood', near), ...all('snow', near), cable: near(sky.cable), sun: { ...sky.sun, glow: far(sky.sun.glow), color: far(sky.sun.color) }, flakes: mix(sky.flakes, 1, bad), wind: mix(sky.wind, 1.9, bad), cloud: mix(sky.cloud, 1.5, bad), stars: (sky.stars || 0) * (1 - bad) };
}

const inkGLSL = /* glsl */`
  float cut(float v, float at) { float w = fwidth(v) * 0.75 + 1e-4; return smoothstep(at - w, at + w, v); }
`;

/** Fetch a greyscale atlas: coverage, day, evening and rock, stacked top to bottom. */
export async function loadInkMap(url) { const img = new Image(); img.src = url; await img.decode(); return img; }

// Pack the four pictures of an atlas into the channels of one texture. The
// graphics chip does it in a blink; reading the pixels back in script does not.
function packInk(renderer, img) {
  const src = new Texture(img); src.format = RedFormat; src.colorSpace = NoColorSpace; src.generateMipmaps = false; src.minFilter = src.magFilter = LinearFilter; src.needsUpdate = true;
  const rt = new WebGLRenderTarget(img.naturalWidth, img.naturalHeight / 4, { format: RGBAFormat, type: UnsignedByteType, colorSpace: NoColorSpace, wrapS: MirroredRepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, depthBuffer: false });
  const mat = new ShaderMaterial({
    uniforms: { atlas: { value: src } }, depthTest: false, depthWrite: false, blending: 0,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D atlas; varying vec2 v; float part(float k){ return texture2D(atlas, vec2(v.x, (v.y + 3.0 - k) / 4.0)).r; } void main(){ gl_FragColor = vec4(part(0.0), part(1.0), part(2.0), part(3.0)); }',
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), mat); quad.frustumCulled = false; const scene = new Scene(); scene.add(quad);
  const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, new OrthographicCamera()); renderer.setRenderTarget(was);
  src.dispose(); mat.dispose(); quad.geometry.dispose();
  return rt.texture;
}

function inkMaterial(map, extra = {}) {
  return new ShaderMaterial({
    uniforms: { map: { value: map }, zoom: { value: 1 }, evening: { value: 0 }, ink: { value: Array.from({ length: 5 }, () => new Color()) }, haze: { value: new Color() }, hazeAmt: { value: 0 }, fog: { value: 0 } },
    vertexShader: 'uniform float zoom; varying vec2 vUv; void main(){ vUv = vec2((uv.x - 0.5) / zoom + 0.5, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float evening; uniform vec3 ink[5]; uniform vec3 haze; uniform float hazeAmt, fog; varying vec2 vUv;
      ${inkGLSL}
      void main() {
        vec4 m = texture2D(map, vUv);
        float a = cut(m.r, 0.5);
        if (a < 0.01) discard;
        float l = evening > 0.5 ? m.b : m.g;
        float l1 = cut(l, 0.25), l2 = cut(l, 0.75);
        vec3 snow = mix(mix(ink[2], ink[1], l1), ink[0], l2);
        vec3 dark = mix(ink[4], ink[3], l1);
        vec3 c = mix(snow, dark, cut(m.a, 0.5));
        gl_FragColor = vec4(mix(c, haze, max(fog, hazeAmt * (1.0 - smoothstep(0.0, 0.55, vUv.y)))), a);
      }`,
    transparent: true, depthWrite: false, side: BackSide, ...extra,
  });
}

// Panorama strip on the inside of a cylinder, by angles in degrees.
function panorama(radius, spanAz, elTop, elBottom, material, { segs = 72, rows = 8 } = {}) {
  const pos = []; const uv = []; const idx = [];
  const wide = 2; // mirrored once on either side so wide screens have scenery too
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const el = (elTop + (elBottom - elTop) * v) * RAD;
    for (let i = 0; i <= segs; i++) {
      const u = (i / segs - 0.5) * wide;
      const az = u * spanAz * RAD;
      pos.push(Math.sin(az) * radius, Math.tan(el) * radius, -Math.cos(az) * radius);
      uv.push(u + 0.5, 1 - v);
      if (i < segs && j < rows) { const a = j * (segs + 1) + i; const b = a + segs + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

function skyMaterial() {
  return new ShaderMaterial({
    uniforms: {
      s: { value: Array.from({ length: 4 }, () => new Color()) }, sunDir: { value: new Vector3() }, sunCol: { value: new Color() },
      glow: { value: new Color() }, sunSize: { value: 2 }, rings: { value: 3 }, stars: { value: 0 }, cloud: { value: 0.5 }, time: { value: 0 }, veil: { value: 0 },
    },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 s[4]; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 glow; uniform float sunSize, rings, stars, cloud, time, veil;
      varying vec3 d;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      ${inkGLSL}
      void main() {
        vec3 n = normalize(d);
        float el = degrees(asin(n.y));
        float az = degrees(atan(n.x, -n.z));
        float g = clamp(el / 46.0, 0.0, 1.0);
        vec3 c = mix(s[3], s[2], smoothstep(0.0, 0.26, g));
        c = mix(c, s[1], smoothstep(0.18, 0.62, g));
        c = mix(c, s[0], smoothstep(0.5, 1.0, g));
        float a = degrees(acos(clamp(dot(n, sunDir), -1.0, 1.0)));
        // Printed halo: flat rings, each paler than the last.
        for (int i = 5; i > 0; i--) {
          float k = float(i);
          if (k > rings) continue;
          float r = sunSize * (1.0 + k * 0.95 + k * k * 0.12);
          c = mix(c, glow, (1.0 - cut(a, r)) * 0.20 * (1.0 - veil));
        }
        if (stars > 0.0) {
          vec2 q = vec2(az, el) * 0.9; vec2 id = floor(q); float h = hash(id);
          vec2 o = vec2(hash(id + 7.0), hash(id + 13.0)) * 0.7 + 0.15;
          float tw = 0.75 + 0.25 * sin(time * (1.0 + h * 3.0) + h * 40.0);
          float r = (h > 0.72 ? 0.055 : 0.032) * step(0.45, h);
          c = mix(c, vec3(1.0, 0.98, 0.9), (1.0 - smoothstep(r * 0.7, r, distance(fract(q), o))) * tw * stars * smoothstep(4.0, 14.0, el));
        }
        // Long flat clouds.
        float band = vn(vec2(az * 0.045 + time * 0.006, el * 0.42)) * 0.6 + vn(vec2(az * 0.13 + time * 0.010, el * 1.1 + 4.0)) * 0.4;
        float edge = 0.86 - 0.17 * cloud * smoothstep(2.0, 9.0, el) * (1.0 - smoothstep(20.0, 34.0, el));
        c = mix(c, mix(s[3], vec3(1.0), 0.25), cut(band, edge) * 0.55);
        c = mix(c, sunCol, (1.0 - cut(a, sunSize)) * (1.0 - veil));
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: BackSide, depthWrite: false, depthTest: false,
  });
}

export const groundY = (x, z) => {
  // Gentle run-in, a crest, then it drops out of sight.
  const down = z < 0 ? -0.020 * -z : 0;
  const past = Math.max(0, -z - 21);
  return down - past * past * 0.030 + 0.10 * Math.sin(x * 0.42 + 1.1) * Math.sin(z * 0.23) + 0.05 * Math.sin(x * 0.9 - z * 0.31)
    + 0.0035 * Math.max(0, Math.abs(x) - 3) ** 2;
};

function snowMaterial() {
  return new ShaderMaterial({
    uniforms: { ink: { value: Array.from({ length: 4 }, () => new Color()) }, sun: { value: new Vector3(0, 1, 0) }, dye: { value: new Color() }, groom: { value: 1 }, pool: { value: 0 }, poolAt: { value: -4 }, dark: { value: new Color() }, bend: { value: 0 }, bendZ: { value: 0 } },
    vertexShader: /* glsl */`
      attribute float mark; uniform float bend, bendZ; varying vec3 vP; varying vec3 vN; varying float vM; varying vec2 vUv;
      void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; float past = max(0.0, bendZ - vP.z); vP.y -= bend * past * past; vN = normalize(mat3(modelMatrix) * normal); vM = mark; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 ink[4]; uniform vec3 sun; uniform vec3 dye; uniform float groom; uniform float pool, poolAt; uniform vec3 dark; varying vec3 vP; varying vec3 vN; varying float vM; varying vec2 vUv;
      ${inkGLSL}
      void main() {
        vec3 n = normalize(gl_FrontFacing ? vN : -vN);
        float l = dot(n, sun);
        vec3 c = mix(mix(ink[2], ink[1], cut(l, 0.16)), ink[0], cut(l, 0.44));
        // Corduroy left by the groomer.
        float u = (vM > 0.5 ? vUv.x * 14.0 : vP.x + 0.25 * sin(vP.z * 0.12)) / 0.125;
        float w = fwidth(u);
        float line = vM > 2.5 ? 0.0 : 1.0 - smoothstep(0.13, 0.13 + w * 1.2, abs(fract(u) - 0.5));
        c = mix(c, ink[3], line * (1.0 - smoothstep(0.22, 0.55, w)) * 0.55 * groom);
        if (vM > 1.5 && vM < 2.5) c = mix(c, mix(ink[1], ink[2], 0.35), 0.8);
        if (vM > 0.5 && vM < 1.5) {
          // Dye sprayed across the take-off so riders can see the lip.
          float y = vUv.y; float ay = fwidth(y);
          float d = smoothstep(0.945 - ay, 0.945 + ay, y) + (1.0 - smoothstep(0.022, 0.022 + ay, abs(y - 0.80))) + (1.0 - smoothstep(0.016, 0.016 + ay, abs(y - 0.62)));
          c = mix(c, dye, clamp(d, 0.0, 1.0) * 0.92);
        }
        if (pool > 0.5) {
          // Floodlights at night: a pool of light, dark snow past it.
          float r = length((vP.xz - vec2(0.0, poolAt)) * vec2(1.0, 0.62));
          c = mix(c, dark, cut(r, 8.2) * 0.55);
          c = mix(c, dark, cut(r, 12.5) * 0.7);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: DoubleSide,
  });
}

function gridGeometry(nx, nz, f, mark = 0) {
  const p = []; const uv = []; const m = []; const idx = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      p.push(...f(i / nx, j / nz)); uv.push(i / nx, j / nz); m.push(mark);
      if (i < nx && j < nz) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('mark', new Float32BufferAttribute(m, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// flag: how big the flags are; comb: metres across, which sets how fine the groomer's lines are.
export const KICKER = { z0: -2.2, z1: -7.4, h: 1.55, w0: 2.1, w1: 1.5, flag: 1, comb: 14 };
/** The jump a waiting board looks at on a wide screen, built where it stands. */
export const BOOTER = { z0: 2.7, z1: 0.1, h: 0.95, w0: 1.75, w1: 1.25, flag: 0.62, comb: 3 };

function kicker(mat, { z0, z1, h, w0, w1, flag, comb }) {
  const g = new Group();
  const combed = (o) => { const { uv } = o.attributes; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * comb) / 14); return o; };
  const top = (v) => h * Math.pow(v, 1.75);
  const at = (u, v) => {
    const z = z0 + (z1 - z0) * v; const w = w0 + (w1 - w0) * v; const x = (u * 2 - 1) * w;
    return [x, Math.max(groundY(x, z) + 0.004, groundY(0, z) + top(v)), z];
  };
  g.add(new Mesh(combed(gridGeometry(14, 26, at, 1)), mat));
  for (const s of [-1, 1]) {
    g.add(new Mesh(gridGeometry(6, 26, (u, v) => {
      const e = at(s < 0 ? 0 : 1, v); const spread = 0.15 + top(v) * 0.42;
      const x = e[0] + s * spread * u; const y = e[1] + (groundY(x, e[2]) - 0.02 - e[1]) * u;
      return [x, y, e[2]];
    }, 2), mat));
  }
  g.add(new Mesh(gridGeometry(14, 5, (u, v) => {
    const e = at(u, 1); const x = e[0] * (1 + ((0.15 + h * 0.42) / w1) * v); const k = Math.abs(u * 2 - 1);
    return [x, e[1] + (groundY(x, e[2]) - 0.02 - e[1]) * v, e[2] - v * 0.35 * (1 - k ** 4)];
  }, 2), mat));
  // Bamboo and flags beside the lip.
  const pole = new CylinderGeometry(0.022, 0.028, 1.7, 6); const cloth = new BufferGeometry();
  cloth.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, -0.42, 0, 0.62, -0.17, 0.05], 3)); cloth.setIndex([0, 1, 2]);
  g.userData.flag = new MeshBasicMaterial({ side: DoubleSide }); g.userData.pole = new MeshBasicMaterial(); const marks = new Group();
  for (const s of [-1, 1]) {
    const e = at(s < 0 ? 0 : 1, 0.985); const p = new Mesh(pole, g.userData.pole); p.position.set(e[0] + s * 0.10, e[1] + 0.62 * flag, e[2]); p.scale.setScalar(flag); marks.add(p);
    const f = new Mesh(cloth, g.userData.flag); f.position.set(e[0] + s * 0.10, e[1] + 1.45 * flag, e[2]); f.scale.setScalar(flag); f.rotation.y = 0.9; marks.add(f);
  }
  g.add(marks); g.userData.marks = marks;
  return g;
}

function snowfall(count) {
  const p = new Float32Array(count * 3); const r = new Float32Array(count);
  for (let i = 0; i < count; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); r[i] = Math.random(); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('rnd', new Float32BufferAttribute(r, 1));
  const m = new ShaderMaterial({
    uniforms: { time: { value: 0 }, amount: { value: 0.3 }, wind: { value: 0.2 }, gust: { value: 0 }, px: { value: 800 }, eye: { value: new Vector3() }, col: { value: new Color('#ffffff') }, col2: { value: new Color('#93b9e8') } },
    // In a gust the flakes turn into short dashes down the wind, some of them dark enough to show on the snow.
    vertexShader: /* glsl */`
      attribute float rnd; uniform float time, amount, wind, gust, px; uniform vec3 eye, col, col2; varying float vA; varying vec2 vW; varying vec3 vC;
      void main() {
        float near = 1.0 - 0.62 * gust; vec3 box = vec3(16.0, 12.0, 20.0) * near; // the same flakes closer by, so there are more of them to see
        vec3 v = vec3(wind * (1.4 + rnd), -(0.55 + 0.5 * rnd) * (1.0 + gust), 0.25); vW = normalize(vec2(v.x, -v.y)); vC = mix(col, col2, step(fract(rnd * 17.0), 0.55 * step(0.01, gust)));
        vec3 p = position * box + v * time + vec3(sin(time * (0.5 + rnd) + rnd * 30.0) * 0.35, 0.0, cos(time * 0.4 + rnd * 20.0) * 0.2);
        vec3 c = eye + vec3(0.0, 1.0, -9.0) * near;
        p = c + mod(p - c + box * 0.5, box) - box * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(px * (0.012 + 0.022 * rnd * rnd) / max(0.6, -mv.z), px * 0.03) * (1.0 + 0.9 * gust) * step(rnd * 0.98, amount);
        vA = smoothstep(0.5, 2.2, -mv.z);
      }`,
    fragmentShader: 'uniform float gust; varying float vA; varying vec2 vW; varying vec3 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(vec2(dot(q, vW), (q.x * vW.y - q.y * vW.x) * (1.0 + 2.6 * gust))); float w = fwidth(d); float a = 1.0 - smoothstep(0.46 - w, 0.46, d); if (a < 0.02) discard; gl_FragColor = vec4(vC, a * vA * 0.95); }',
    transparent: true, depthWrite: false,
  });
  const o = new Points(g, m);
  o.frustumCulled = false;
  return o;
}

/** Powder thrown up by a landing. */
function burst(count = 130) {
  const v = new Float32Array(count * 3); const r = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2; const s = 0.35 + Math.random() * 1.5; const up = 0.5 + Math.random() * 2.1;
    v.set([Math.cos(a) * s * 1.5, up, Math.sin(a) * s], i * 3); r[i] = Math.random();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.setAttribute('rnd', new Float32BufferAttribute(r, 1));
  const m = new ShaderMaterial({
    uniforms: { t: { value: 9 }, power: { value: 1 }, px: { value: 800 }, col: { value: new Color('#ffffff') }, col2: { value: new Color('#cfe1f6') } },
    vertexShader: /* glsl */`
      attribute float rnd; uniform float t, power, px; varying float vA; varying float vR;
      void main() {
        float life = 0.45 + rnd * 0.55; float k = clamp(t / life, 0.0, 1.0);
        vec3 p = position * power * (1.0 - exp(-t * 3.2)) * 0.62; p.y = position.y * power * t - 3.6 * t * t; p.y = max(p.y, 0.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = px * (0.02 + 0.075 * rnd * rnd) * power * (1.0 - k * k) / max(0.6, -mv.z); vA = step(k, 0.999); vR = rnd;
      }`,
    fragmentShader: 'uniform vec3 col, col2; varying float vA, vR; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); if (vA < 0.5 || d > 0.48) discard; gl_FragColor = vec4(mix(col, col2, step(0.10, q.y + q.x * 0.6) * step(0.3, vR)), 1.0); }',
    transparent: true, depthWrite: false,
  });
  const o = new Points(g, m);
  o.frustumCulled = false;
  o.visible = false;
  return o;
}

/** Chairs riding a cable across the valley. */
function chairlift() {
  const g = new Group();
  const mat = new MeshBasicMaterial({ color: 0x1b3a7c });
  const A = new Vector3(-15, 2.2, -44); const B = new Vector3(26, 21, -120);
  const dir = B.clone().sub(A);
  const sag = (t) => -2.2 * Math.sin(Math.PI * ((t * 3) % 1));
  const point = (t, off = 0) => A.clone().addScaledVector(dir, t).add(new Vector3(off, sag(t), 0));
  for (const off of [0, 1.7]) {
    const pts = []; const idx = [];
    for (let i = 0; i <= 60; i++) { const p = point(i / 60, off); pts.push(p.x, p.y, p.z, p.x, p.y + 0.055, p.z); if (i < 60) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const cg = new BufferGeometry();
    cg.setAttribute('position', new Float32BufferAttribute(pts, 3)); cg.setIndex(idx);
    const m = new Mesh(cg, mat.clone()); m.material.side = DoubleSide; g.add(m);
  }
  // Chair: hanger, back rest, seat, bar, and now and then a rider.
  const box = new BoxGeometry(1, 1, 1);
  const parts = [[0, -0.75, 0, 0.06, 1.5, 0.06], [0, -1.55, 0.18, 1.5, 0.5, 0.07], [0, -1.80, -0.02, 1.5, 0.07, 0.5], [-0.72, -1.2, 0.1, 0.05, 0.9, 0.05], [0.72, -1.2, 0.1, 0.05, 0.9, 0.05], [0, -0.76, 0.1, 1.5, 0.05, 0.05]];
  const riders = [[-0.36, -1.38, 0.0, 0.34, 0.62, 0.26], [-0.36, -0.98, 0, 0.25, 0.25, 0.25], [-0.36, -2.1, -0.2, 0.3, 0.6, 0.16], [0.34, -1.38, 0, 0.34, 0.6, 0.26], [0.34, -0.99, 0, 0.25, 0.25, 0.25], [0.34, -2.1, -0.2, 0.3, 0.6, 0.16], [0.02, -2.42, -0.28, 1.5, 0.06, 0.24]];
  const N = 10;
  const chairs = new InstancedMesh(box, mat, N * 2 * (parts.length + riders.length));
  chairs.frustumCulled = false;
  const towers = new Group();
  for (const t of [0.0, 1 / 3, 2 / 3, 1]) {
    const p = point(t, 0.85);
    const post = new Mesh(new CylinderGeometry(0.16, 0.26, 34, 8), mat); post.position.set(p.x, p.y - 16.6, p.z); towers.add(post);
    const arm = new Mesh(box, mat); arm.scale.set(2.9, 0.22, 0.28); arm.position.set(p.x, p.y + 0.18, p.z); towers.add(arm);
  }
  g.add(chairs, towers);
  const o = new Object3D(); const m = new Matrix4(); const inst = new Matrix4();
  g.userData.tick = (time) => {
    let k = 0;
    for (let i = 0; i < N * 2; i++) {
      const up = i % 2 === 0;
      const base = (Math.floor(i / 2) + (up ? 0 : 0.5)) / N;
      const t = (((up ? base + time * 0.006 : base - time * 0.006) % 1) + 1) % 1;
      const p = point(t, up ? 0 : 1.7);
      inst.makeRotationY(-0.42); inst.setPosition(p);
      const full = up && i % 4 === 0;
      for (const list of [parts, riders]) {
        for (const [x, y, z, sx, sy, sz] of list) {
          const on = list === parts || full;
          o.position.set(x, y, z); o.scale.set(on ? sx : 0, on ? sy : 0, on ? sz : 0); o.updateMatrix();
          m.multiplyMatrices(inst, o.matrix); chairs.setMatrixAt(k++, m);
        }
      }
    }
    chairs.instanceMatrix.needsUpdate = true;
  };
  g.userData.tint = (c) => g.traverse((q) => q.material?.color?.set(c));
  return g;
}

const tmpA = new Vector3(); const tmpB = new Vector3();

export class World {
  constructor(renderer, maps, sky = 'bluebird') {
    this.renderer = renderer;
    this.scene = new Scene();
    const s = this.scene;
    this.sky = new Mesh(new SphereGeometry(480, 48, 32), skyMaterial());
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.peak = panorama(420, 92, 30.6, -3.4, inkMaterial(packInk(renderer, maps.peak)));
    this.peak.renderOrder = -9;
    this.wood = panorama(260, 92, 8.8, -8.0, inkMaterial(packInk(renderer, maps.wood)));
    this.wood.renderOrder = -8;
    // The forest stands on a snowfield, so that nothing but snow shows below it.
    this.field = new Mesh(new CylinderGeometry(259, 259, 150, 72, 1, true), new MeshBasicMaterial({ side: BackSide, depthWrite: false, depthTest: false }));
    this.field.position.y = Math.tan(-7.7 * RAD) * 259 - 75; this.field.renderOrder = -7.9; this.field.frustumCulled = false;
    this.backdrop = new Group();
    this.backdrop.add(this.sky, this.peak, this.wood, this.field);
    s.add(this.backdrop);

    this.snowMat = snowMaterial();
    const ground = new Mesh(gridGeometry(56, 72, (u, v) => { const x = (u - 0.5) * 60; const z = 12 - v * 46; return [x, groundY(x, z), z]; }), this.snowMat);
    s.add(ground);
    this.kicker = kicker(this.snowMat, KICKER); this.booter = kicker(this.snowMat, BOOTER);
    s.add(this.kicker, this.booter);
    this.lift = chairlift();
    s.add(this.lift);
    this.flakes = snowfall(900);
    s.add(this.flakes);
    this.puff = burst();
    s.add(this.puff);

    this.key = new DirectionalLight(0xffffff, 3);
    this.hemi = new HemisphereLight(0xffffff, 0xffffff, 1);
    this.fill = new DirectionalLight(0xffffff, 0); // from the camera, for looking at boards up close
    s.add(this.key, this.key.target, this.fill, this.fill.target, this.hemi);
    this.focus = new Vector3();
    this.shade = new MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: DoubleSide });
    this.shadows = [];
    this.time = 0; this.bad = 0;
    this.puffT = 9;
    this.setSky(sky);
  }

  setSky(id) {
    if (!SKIES[id]) id = 'bluebird';
    if (this.skyId === id) return;
    this.skyId = id; this.lit = null; this.#paint();
  }

  /** Bad weather, from 0, clear, to 1; still: without the gusts. For between two shots: it does not fade. */
  weather(bad, still = false) { if (bad !== this.bad) { this.bad = bad; this.still = still; this.#paint(); } }

  #paint() {
    const id = this.skyId; const { bad } = this; const k = this.palette = stormy(SKIES[id], bad);
    // Inks are written straight to the screen, so skip colour management.
    const raw = (c) => { const n = parseInt(c.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
    const put = (u, list) => list.forEach((c, i) => u.value[i].fromArray(raw(c)));
    const q = this.sky.material.uniforms;
    put(q.s, k.sky);
    const az = k.sun.az * RAD; const el = k.sun.el * RAD;
    q.sunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    q.sunCol.value.fromArray(raw(k.sun.color)); q.glow.value.fromArray(raw(k.sun.glow));
    q.sunSize.value = k.sun.size; q.rings.value = k.sun.rings; q.stars.value = k.stars || 0; q.cloud.value = k.cloud; q.veil.value = Math.min(1, bad * 1.6);
    for (const [m, list] of [[this.peak, k.peak], [this.wood, k.wood]]) {
      put(m.material.uniforms.ink, list);
      m.material.uniforms.evening.value = k.evening;
      m.material.uniforms.haze.value.fromArray(raw(k.sky[3]));
    }
    this.peak.material.uniforms.hazeAmt.value = mix(id === 'powderday' ? 0.75 : 0.32, 0.95, bad);
    this.peak.material.uniforms.fog.value = 0.62 * bad; this.wood.material.uniforms.fog.value = 0.34 * bad;
    const g = this.snowMat.uniforms;
    put(g.ink, k.snow); g.dye.value.fromArray(raw(k.dye));
    g.pool.value = id === 'nightlaps' ? 1 : 0; g.dark.value.fromArray(raw(k.peak[2]));
    // Light from the side the mountains are lit from, high enough to shape the snow.
    const side = k.evening ? 1 : -1;
    this.sunVec = new Vector3(side * 0.62, k.evening ? 0.62 : 0.80, 0.30).normalize();
    g.sun.value.copy(this.sunVec);
    this.shade.color.set(k.snow[2]);
    this.key.color.set(k.key); this.key.intensity = { nightlaps: 2.1, powderday: 1.5 }[id] || 2.3; this.key.intensity *= 1 - 0.4 * bad;
    this.hemi.color.set(k.fill); this.hemi.groundColor.set(k.bounce); this.hemi.intensity = mix(id === 'powderday' ? 1.25 : 0.72, 1.25, bad);
    const f = this.flakes.material.uniforms;
    f.amount.value = k.flakes; f.wind.value = this.still ? SKIES[id].wind : k.wind; f.gust.value = this.still ? 0 : bad; f.col2.value.fromArray(raw(k.snow[2]));
    this.flakes.visible = k.flakes > 0;
    f.col.value.fromArray(raw(id === 'powderday' ? '#ffffff' : k.paper));
    this.puff.material.uniforms.col.value.fromArray(raw(k.snow[0])); this.puff.material.uniforms.col2.value.fromArray(raw(k.snow[1]));
    this.lift.userData.tint(k.cable); this.field.material.color.set(k.snow[1]);
    for (const { userData: { flag, pole } } of [this.kicker, this.booter]) { flag.color.set(k.dye); pole.color.set(k.cable); }
    if (this.lit === null || Math.abs(bad - this.lit) > 0.2 || (!bad && this.lit)) { this.lit = bad; this.#environment(); }
  }

  // Reflections for the board: the same sky, a snow floor and a hard sun.
  #environment() {
    const k = this.palette;
    const env = new Scene();
    const mat = new ShaderMaterial({
      uniforms: { a: { value: new Color(k.sky[0]) }, b: { value: new Color(k.sky[2]) }, c: { value: new Color(k.sky[3]) }, f: { value: new Color(k.snow[1]) }, sun: { value: this.sunVec }, sc: { value: new Color(k.key) }, pw: { value: this.skyId === 'powderday' ? 2 : 14 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 a, b, c, f, sun, sc; uniform float pw; varying vec3 d; void main(){ vec3 n = normalize(d);
        vec3 col = n.y > 0.0 ? mix(mix(c, b, smoothstep(0.0, 0.25, n.y)), a, smoothstep(0.2, 0.9, n.y)) : f * 0.95;
        float s = dot(n, normalize(sun)); col += sc * pw * smoothstep(0.955, 0.985, s);
        // a softbox opposite, for a second clean highlight
        col += vec3(1.6) * smoothstep(0.86, 0.93, dot(n, normalize(vec3(-sun.x, 0.75, -0.2))));
        gl_FragColor = vec4(col, 1.0); }`,
      side: BackSide,
    });
    const ball = new Mesh(new SphereGeometry(10, 32, 24), mat);
    env.add(ball);
    const gen = new PMREMGenerator(this.renderer);
    const rt = gen.fromScene(env, 0.012, 0.1, 40);
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = this.skyId === 'nightlaps' ? 0.7 : 0.55;
    this.envRT?.dispose();
    this.envRT = rt;
    gen.dispose(); mat.dispose(); ball.geometry.dispose();
  }

  /** A little heap of snow for the board to stand in. */
  mound() {
    const g = gridGeometry(28, 14, (u, v) => {
      const a = u * Math.PI * 2; const r = v * (0.34 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 5));
      return [Math.cos(a) * r * 1.35, 0.135 * Math.cos(Math.min(1, v) * Math.PI * 0.5) ** 1.5 * (1 + 0.18 * Math.sin(a * 2 + v * 5)), -Math.sin(a) * r];
    }, 3);
    const m = new Mesh(g, this.snowMat);
    this.scene.add(m);
    return m;
  }

  /** A flat, hard-edged shadow of a mesh, printed on the slope below it. */
  addShadow(source, geometry) {
    const m = new Mesh(geometry, this.shade);
    m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 1;
    this.scene.add(m); this.shadows.push({ m, source });
    return m;
  }

  #cast() {
    const L = this.sunVec; const at = tmpA; const n = tmpB;
    for (const { m, source } of this.shadows) {
      if (!m.visible) continue;
      source.updateMatrixWorld();
      at.setFromMatrixPosition(source.matrixWorld);
      // Follow the light down to the snow, then use the slope there.
      let gx = at.x; let gz = at.z;
      for (let i = 0; i < 4; i++) { const h = (at.y - this.land(gx, gz)) / L.y; gx = at.x - L.x * h; gz = at.z - L.z * h; }
      const e = 0.35; const y = this.land(gx, gz);
      n.set(this.land(gx - e, gz) - this.land(gx + e, gz), 2 * e, this.land(gx, gz - e) - this.land(gx, gz + e)).normalize();
      const d = n.x * gx + n.y * (y + 0.004) + n.z * gz; const nl = n.dot(L);
      // p' = p - L (n.p - d) / n.L
      m.matrix.set(
        1 - (L.x * n.x) / nl, (-L.x * n.y) / nl, (-L.x * n.z) / nl, (L.x * d) / nl,
        (-L.y * n.x) / nl, 1 - (L.y * n.y) / nl, (-L.y * n.z) / nl, (L.y * d) / nl,
        (-L.z * n.x) / nl, (-L.z * n.y) / nl, 1 - (L.z * n.z) / nl, (L.z * d) / nl,
        0, 0, 0, 1,
      ).multiply(source.matrixWorld);
    }
  }

  /** How high the snow is at a spot, rolled away or not. */
  land(x, z) { const g = this.snowMat.uniforms; return groundY(x, z) - g.bend.value * Math.max(0, g.bendZ.value - z) ** 2; }

  /**
   * Roll the land away from z = from onward, and bring the mountains down to
   * meet it. A camera that looks down at a board can then see where it is going.
   * bend: metres of drop per square metre; far: how small the mountains look.
   */
  roll(bend = 0, from = 0, far = 1) {
    const g = this.snowMat.uniforms; g.bend.value = bend; g.bendZ.value = from; this.rolled = bend > 0; g.poolAt.value = bend > 0 ? 1.5 : -4;
    for (const m of [this.peak, this.wood]) { m.scale.y = far; m.material.uniforms.zoom.value = far; } this.far = far; this.field.position.y = Math.tan(-7.7 * RAD) * 259 * far - 75;
    if (!this.rolled) { this.backdrop.quaternion.identity(); this.lift.position.set(0, 0, 0); this.lift.quaternion.identity(); }
  }

  // Sit the forest on whatever the snow's edge is from up here.
  #horizon(camera) {
    const eye = camera.position; const ahead = tmpA.set(0, 0, -1).applyQuaternion(camera.quaternion); const l = Math.hypot(ahead.x, ahead.z) || 1; const x = ahead.x / l; const z = ahead.z / l;
    let top = -9; for (let d = 2; d < 34; d += 1) top = Math.max(top, (this.land(eye.x + x * d, eye.z + z * d) - eye.y) / d);
    // Turn the scenery to face the camera, then tip it down.
    this.lift.quaternion.setFromAxisAngle(tmpB.set(-z, 0, x), Math.atan(top) + 4.6 * this.far * RAD); this.backdrop.quaternion.setFromAxisAngle(tmpB.set(0, 1, 0), Math.atan2(-x, -z)).premultiply(this.lift.quaternion);
    this.lift.position.copy(eye).sub(tmpA.copy(eye).applyQuaternion(this.lift.quaternion));
  }

  splash(at, power = 1) {
    this.puff.position.copy(at); this.puff.visible = true; this.puffT = 0;
    this.puff.material.uniforms.power.value = power;
  }

  update(dt, camera, pxHeight) {
    this.time += dt; this.puffT += dt;
    this.backdrop.position.copy(camera.position); if (this.rolled) this.#horizon(camera);
    this.sky.material.uniforms.time.value = this.time;
    this.lift.userData.tick(this.time);
    const f = this.flakes.material.uniforms;
    f.time.value = this.time; f.eye.value.copy(camera.position); f.px.value = pxHeight * 1.2;
    this.puff.material.uniforms.t.value = this.puffT; this.puff.material.uniforms.px.value = pxHeight;
    if (this.puffT > 1.1) this.puff.visible = false;
    this.key.target.position.copy(this.focus);
    this.key.position.copy(this.focus).addScaledVector(this.sunVec, 12);
    this.fill.target.position.copy(this.focus); this.fill.position.copy(camera.position);
    this.#cast();
  }
}
