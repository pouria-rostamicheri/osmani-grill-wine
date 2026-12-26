import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SimplexNoise } from 'three/examples/jsm/math/SimplexNoise.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { detail } from './detail.js';
import { loadChef } from './chef.js';

// Three stations on one tiled floor: grill (x=0), plate (x=11), döner (x=22).
// Scroll moves the camera between them; two skewers travel from grill to plate.

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const noise = new SimplexNoise({ random: rnd });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

function canvasTexture(size, draw, repeat, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Persian star-and-cross tiling
function drawTiles(g, s, bump) {
  const star = (cx, cy, r, fill) => {
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8, q = i % 2 ? r * 0.765 : r;
      g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  g.fillStyle = bump ? '#ddd' : '#0b8791'; g.fillRect(0, 0, s, s);
  const r = s / 2;
  const at = [[r, r], [0, 0], [s, 0], [0, s], [s, s]];
  const stars = at.slice(0, 1);
  for (const [x, y] of stars) {
    star(x, y, r * 1.0, bump ? '#222' : '#d9d4bf');
    star(x, y, r * 0.95, bump ? '#ddd' : '#123f7a');
    if (!bump) {
      star(x, y, r * 0.62, '#e4e6da'); star(x, y, r * 0.54, '#0d2f5e');
      star(x, y, r * 0.3, '#f0a52a'); star(x, y, r * 0.16, '#a5122f');
    }
  }
  for (const [x, y] of at.slice(1)) {
    if (bump) continue;
    star(x, y, r * 0.3, '#e4e6da'); star(x, y, r * 0.23, '#0c5666');
  }
}

const bumpNoise = () => canvasTexture(256, (g, s) => {
  const d = g.createImageData(s, s);
  for (let i = 0; i < s * s; i++) {
    const x = i % s, y = (i / s) | 0;
    const n = noise.noise(x * 0.09, y * 0.09) * 40 + noise.noise(x * 0.25, y * 0.25) * 40 + rnd() * 40;
    d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 110 + n; d.data[i * 4 + 3] = 255;
  }
  g.putImageData(d, 0, 0);
}, 2, false);

function paint(geo, fn) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const c = fn(v, i);
    p.setXYZ(i, v.x, v.y, v.z);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

export function start(canvas, { getProgress, reduced }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const bg = C('#062a35');
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, 9, 21);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.34;

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  const time = { value: 0 };
  const grain = bumpNoise();

  /* ---------- room ---------- */
  const tile = canvasTexture(512, (g, s) => drawTiles(g, s), 1);
  const tileB = canvasTexture(256, (g, s) => drawTiles(g, s, true), 1, false);
  const glaze = (rep) => {
    const m = tile.clone(), b = tileB.clone();
    m.repeat.set(rep[0], rep[1]); b.repeat.set(rep[0], rep[1]);
    return new THREE.MeshStandardMaterial({ map: m, bumpMap: b, bumpScale: 1.2, roughness: 0.46, metalness: 0 });
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(54, 18), glaze([54, 18]));
  floor.rotation.x = -Math.PI / 2; floor.position.set(11, -1.35, 1); floor.receiveShadow = true;
  scene.add(floor);

  const wall = new THREE.Shape();
  wall.moveTo(-16, -1.35); wall.lineTo(38, -1.35); wall.lineTo(38, 9); wall.lineTo(-16, 9);
  const archPath = (P, cx, w, h) => {
    P.moveTo(cx - w, -1.35); P.lineTo(cx - w, h * 0.42);
    P.bezierCurveTo(cx - w, h * 0.75, cx - w * 0.45, h * 0.9, cx, h);
    P.bezierCurveTo(cx + w * 0.45, h * 0.9, cx + w, h * 0.75, cx + w, h * 0.42);
    P.lineTo(cx + w, -1.35);
  };
  const copper = new THREE.MeshStandardMaterial({ color: '#c77a45', metalness: 1, roughness: 0.32 });
  for (const cx of [0, 11, 22]) {
    const hole = new THREE.Path(); archPath(hole, cx, 2.7, 5); wall.holes.push(hole);
    const line = new THREE.Path(); archPath(line, cx, 2.76, 5.08);
    const pts = line.getPoints(24).map((p) => V(p.x, p.y, -4.92));
    const trim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 120, 0.07, 8), copper);
    scene.add(trim);
  }
  const wallMesh = new THREE.Mesh(new THREE.ShapeGeometry(wall, 24), glaze([0.9, 0.9]));
  wallMesh.position.z = -5; scene.add(wallMesh);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(54, 11), new THREE.ShaderMaterial({
    fog: false,
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;void main(){float x=mod(p.x+27.-5.5+11.,11.)-5.5;
      float d=length(vec2(x*.8,(p.y+3.2)*.62));vec3 c=mix(vec3(.85,.26,.05),vec3(.19,.012,.05),smoothstep(0.,2.6,d));
      gl_FragColor=vec4(mix(c,vec3(.012,.03,.045),smoothstep(1.6,5.4,d)),1.);}`,
  }));
  glow.position.set(11, 3.6, -6.4); scene.add(glow);

  /* ---------- lights ---------- */
  const key = new THREE.SpotLight('#ffd9ab', 190, 26, 0.5, 0.7, 2);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.PointLight('#5fc4dc', 40, 16, 2); scene.add(rim);
  const fireLight = new THREE.PointLight('#ff6418', 7, 9, 1.6); fireLight.position.set(0.3, -0.45, 0.1); scene.add(fireLight);
  const fireFront = new THREE.PointLight('#ff6a1c', 9, 6, 2); fireFront.position.set(0, -0.6, 1.9); scene.add(fireFront);
  const heat = new THREE.PointLight('#ff5a1c', 34, 8, 2); heat.position.set(21.2, 0.9, -0.9); scene.add(heat);

  /* ---------- materials ---------- */
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.28 });
  const iron = new THREE.MeshStandardMaterial({ color: '#23262b', metalness: 0.75, roughness: 0.5, bumpMap: grain, bumpScale: 0.6 });
  const food = (kind, o = {}) => detail(new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 0.3, clearcoatRoughness: 0.3, ...o }), kind);

  /* ---------- skewers ---------- */
  const meatMat = food('mince');
  function koobideh() {
    const off = rnd() * 50, L = 2.0;
    const g = new THREE.CylinderGeometry(0.17, 0.17, L, 36, 170, false);
    g.rotateX(Math.PI / 2);
    paint(g, (v) => {
      const t = v.z / (L / 2), end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 9)));
      const wob = noise.noise(v.z * 1.6, off);
      const ph = v.z * 17 + wob * 2.4, ridge = Math.pow(0.5 + 0.5 * Math.sin(ph), 0.7) * 2 - 1;
      const n = noise.noise3d(v.x * 4 + off, v.y * 4, v.z * 2.6), f = noise.noise3d(v.x * 13, v.y * 13 + off, v.z * 13);
      const k = (0.3 + 0.7 * end) * (1 + (0.075 + 0.04 * noise.noise(v.z * 3, off + 9)) * ridge + 0.1 * n + 0.035 * f + 0.05 * wob);
      const side = Math.atan2(v.y, v.x);
      v.x *= k * 1.36; v.y *= k * 0.8; v.y += 0.02 * noise.noise(v.z * 1.3, off + 30);
      const c = C('#8a4a2a').lerp(C('#a86338'), clamp(0.45 + n * 0.6, 0, 1));
      c.multiplyScalar(0.62 + 0.38 * smooth(-0.9, 0.2, ridge));
      return c.lerp(C('#1c0b06'), clamp(smooth(0.1, 1, ridge * 0.55 + f * 0.35 + noise.noise(v.z * 5, side * 1.5 + off) * 0.6) * 0.72, 0, 0.8));
    });
    const m = new THREE.Mesh(g, meatMat); m.castShadow = m.receiveShadow = true; return m;
  }
  const chickenMat = food('chicken', { clearcoat: 0.35 });
  const beefMat = food('beef', { clearcoat: 0.3 });
  const boneMat = new THREE.MeshPhysicalMaterial({ color: '#d9c39a', roughness: 0.5, clearcoat: 0.3, bumpMap: grain, bumpScale: 1.2 });
  // fillet strip, pounded thin with knife marks
  function barg() {
    const off = rnd() * 60, g = new THREE.BoxGeometry(0.5, 0.13, 2.05, 24, 8, 150);
    paint(g, (v) => {
      const t = v.z / 1.025, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 12)), 0.5), ex = v.x / 0.25;
      const cut = Math.pow(0.5 + 0.5 * Math.sin(v.z * 26 + v.x * 5 + noise.noise(v.z * 3, off) * 1.5), 6), n = noise.noise3d(v.x * 3 + off, v.y * 3, v.z * 3);
      v.x *= e * (1 + 0.12 * noise.noise(v.z * 3.4, off + (ex > 0 ? 9 : 0)) + 0.05 * Math.sin(v.z * 26));
      v.y = v.y * (1 - 0.55 * Math.pow(Math.abs(ex), 5)) * e * (1 + 0.2 * n) - Math.sign(v.y) * cut * 0.016 + 0.03 * noise.noise(v.z * 2, off + 4);
      return C('#8c4a2c').lerp(C('#b06a42'), clamp(0.5 + n * 0.8, 0, 1)).multiplyScalar(1 - cut * 0.55).lerp(C('#2a100a'), Math.pow(Math.abs(ex), 6) * 0.6);
    });
    const m = new THREE.Mesh(g, beefMat); m.castShadow = m.receiveShadow = true; return m;
  }
  // lamb chop with its rib
  function chop() {
    const o = new THREE.Group(), off = rnd() * 80, g = new THREE.IcosahedronGeometry(1, 14);
    paint(g, (v) => {
      const n = noise.noise3d(v.x * 1.4 + off, v.y * 1.4, v.z * 1.4), rim = smooth(0.55, 1, Math.hypot(v.x, v.z));
      v.set(v.x * 0.36 * (1 + n * 0.16), v.y * 0.15 * (1 + n * 0.25), v.z * 0.235 * (1 + n * 0.16)); v.x += v.z * v.z * 0.7;
      return C('#8d4a30').lerp(C('#b0694a'), clamp(0.5 + n, 0, 1)).lerp(C('#c08a52'), rim * 0.35);
    });
    const meat = new THREE.Mesh(g, beefMat), curve = new THREE.CatmullRomCurve3([V(-0.2, 0, 0.1), V(-0.45, 0.02, 0.05), V(-0.72, 0.05, -0.06), V(-0.92, 0.07, -0.2)]);
    const bone = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.042, 10), boneMat), end = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), boneMat); end.position.set(-0.92, 0.07, -0.2);
    o.add(meat, bone, end); o.traverse((q) => { q.castShadow = q.receiveShadow = true; }); return o;
  }
  function chunk(size, beef) {
    const off = rnd() * 80, g = new THREE.IcosahedronGeometry(1, 14), sx = 0.88 + rnd() * 0.3, sy = 0.82 + rnd() * 0.3, sk = (rnd() - 0.5) * 0.5;
    paint(g, (v) => {
      const e = 5.5, q = Math.pow(Math.pow(Math.abs(v.x), e) + Math.pow(Math.abs(v.y), e) + Math.pow(Math.abs(v.z), e), -1 / e);
      const n = noise.noise3d(v.x * 1.1 + off, v.y * 1.1, v.z * 1.1), m = noise.noise3d(v.x * 2.4 + off, v.y * 2.4, v.z * 2.4 + 5);
      const corner = smooth(1.12, 1.5, q);
      v.multiplyScalar(size * (q * 0.8 + 0.14) * (1 + n * 0.16 + m * 0.06));
      v.x = v.x * sx + v.z * sk * 0.35; v.y *= sy;
      const c = beef ? C('#7a3d25').lerp(C('#a05c3c'), clamp(0.5 + n * 0.8, 0, 1)) : C('#c96f14').lerp(C('#e2951f'), clamp(0.5 + n * 0.8, 0, 1));
      return c.lerp(C('#4a1d08'), clamp(corner * 0.75 + smooth(0.25, 0.7, m) * 0.5, 0, 0.88));
    });
    const m = new THREE.Mesh(g, beef ? beefMat : chickenMat); m.castShadow = m.receiveShadow = true; return m;
  }
  const tomatoMat = food('tomato', { clearcoat: 0.55, clearcoatRoughness: 0.16 });
  function tomato(size) {
    const off = rnd() * 80, g = new THREE.SphereGeometry(1, 56, 40);
    paint(g, (v) => {
      const n = noise.noise3d(v.x * 1.6 + off, v.y * 1.6, v.z * 1.6), an = Math.atan2(v.z, v.x);
      const pole = smooth(0.72, 1, v.y), lobes = 1 + (0.03 + 0.05 * pole) * Math.cos(an * 5 + off) + 0.03 * n;
      const c = C('#a81a0c').lerp(C('#cf3a16'), clamp(n * 0.7 + 0.35, 0, 1)).lerp(C('#c46a22'), pole * 0.45);
      v.multiplyScalar(size * lobes); v.y = v.y * 0.82 - size * 0.16 * pole * pole;
      return c;
    });
    const m = new THREE.Mesh(g, tomatoMat); m.castShadow = m.receiveShadow = true; return m;
  }
  function skewer(kind) {
    const s = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry('kg'.includes(kind) ? 0.15 : 0.07, 0.022, 3.9), steel);
    blade.position.z = 0.35; blade.castShadow = true; s.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry('kg'.includes(kind) ? 0.1 : 0.05, 0.3, 4), steel);
    tip.scale.z = 0.16; tip.rotation.x = -Math.PI / 2; tip.position.z = -1.72; s.add(tip);
    const grip = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 10, 24), copper);
    grip.position.z = 2.42; grip.rotation.x = Math.PI / 2; s.add(grip);
    if (kind === 'k') s.add(koobideh());
    if (kind === 'c') for (let i = 0; i < 6; i++) { const m = chunk(0.222); m.position.set((rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05, -0.95 + i * 0.385); m.rotation.set((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.4, rnd() * 6); s.add(m); }
    if (kind === 'b') for (let i = 0; i < 6; i++) { const m = chunk(0.23, true); m.position.set((rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.04, -0.95 + i * 0.385); m.rotation.set((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.4, rnd() * 6); s.add(m); }
    if (kind === 'g') s.add(barg());
    if (kind === 'l') for (let i = 0; i < 4; i++) { const m = chop(); m.position.z = -0.8 + i * 0.52; m.rotation.z = (rnd() - 0.5) * 0.25; m.rotation.y = (rnd() - 0.5) * 0.25; s.add(m); }
    if (kind === 't') for (let i = 0; i < 4; i++) { const m = tomato(0.27); m.position.z = -0.78 + i * 0.54; m.rotation.x = Math.PI / 2; s.add(m); }
    return s;
  }

  /* ---------- station 1: grill ---------- */
  const grill = new THREE.Group(); scene.add(grill);
  const box = (w, h, d, x, y, z, m = iron) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; grill.add(b); return b;
  };
  box(6.2, 0.75, 0.09, 0, -0.42, 1.32); box(6.2, 0.75, 0.09, 0, -0.42, -1.32);
  box(0.09, 0.75, 2.7, 3.06, -0.42, 0); box(0.09, 0.75, 2.7, -3.06, -0.42, 0);
  box(6.2, 0.06, 2.7, 0, -0.78, 0);
  box(6.34, 0.07, 0.2, 0, -0.05, 1.34, copper); box(6.34, 0.07, 0.2, 0, -0.05, -1.34, copper);
  for (const x of [-2.8, 2.8]) for (const z of [-1.1, 1.1]) box(0.14, 0.6, 0.14, x, -1.08, z);

  const coalMat = new THREE.ShaderMaterial({
    uniforms: { t: time },
    vertexShader: `varying vec3 w;varying vec3 n;varying vec3 o;varying float r;
      void main(){o=position*10.+instanceMatrix[3].xyz*9.;vec4 q=instanceMatrix*vec4(position,1.);w=(modelMatrix*q).xyz;n=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
      r=fract(instanceMatrix[3].x*7.13+instanceMatrix[3].z*3.7);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform float t;varying vec3 w;varying vec3 n;varying vec3 o;varying float r;
      float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float v(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){float a=v(o*1.1)*.6+v(o*2.7)*.4,c=v(o*7.),k=abs(v(o*1.9+4.)-.5)*2.;
      float breathe=.78+.22*sin(t*(.7+r)+r*30.+a*5.)+.12*sin(t*2.3+r*50.);
      float up=smoothstep(-.35,.85,n.y+(a-.5)*.9);
      float heat=(1.-up*.82)*breathe*(.55+r*.65);heat+=smoothstep(.16,.0,k)*.55*breathe;
      vec3 ash=mix(vec3(.016,.013,.013),vec3(.3,.27,.25),smoothstep(.45,.8,a*.7+up*.35)*(.55+.6*c));
      vec3 hot=mix(vec3(.32,.012,.002),vec3(1.9,.3,.02),smoothstep(.3,1.05,heat));
      gl_FragColor=vec4(mix(ash*(.35+.65*up),hot,smoothstep(.22,.62,heat)),1.);}`,
  });
  const coalGeo = new THREE.IcosahedronGeometry(0.19, 3);
  paint(coalGeo, (v) => { const k = 1 + 0.32 * noise.noise3d(v.x * 7, v.y * 7, v.z * 7) + 0.1 * noise.noise3d(v.x * 22, v.y * 22, v.z * 22); v.multiplyScalar(k); v.x *= 1.25; return C('#000'); });
  const coals = new THREE.InstancedMesh(coalGeo, coalMat, 420);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  for (let i = 0; i < 420; i++) {
    const s = 0.55 + rnd() * 0.75; Q.setFromEuler(E.set(rnd() * 6, rnd() * 6, rnd() * 6));
    M.compose(V((rnd() - 0.5) * 5.6, -0.66 + rnd() * 0.22, (rnd() - 0.5) * 2.15), Q, V(s, s * 0.8, s)); coals.setMatrixAt(i, M);
  }
  grill.add(coals);

  const flames = [];
  const flameGeo = new THREE.PlaneGeometry(1, 1); flameGeo.translate(0, 0.5, 0);
  for (let i = 0; i < 15; i++) {
    const m = new THREE.Mesh(flameGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { t: time, s: { value: rnd() * 40 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float t,s;varying vec2 u;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){return n(p)*.55+n(p*2.1)*.28+n(p*4.3)*.17;}
        void main(){vec2 q=u;float w=fb(vec2(q.x*3.+s,q.y*2.2-t*1.9));
        q.x+=(w-.5)*.55*q.y;float x=abs(q.x-.5)*2.;
        float body=1.-smoothstep(0.,.75*(1.-q.y*.82),x);
        float f=body*smoothstep(q.y*1.05-.12,q.y*1.05+.32,fb(vec2(q.x*4.+s,q.y*3.-t*2.6))*1.25);
        f*=smoothstep(0.,.08,u.y)*(1.-smoothstep(.75,1.,u.y));
        vec3 c=mix(vec3(.6,.04,.003),vec3(1.4,.3,.02),smoothstep(.15,.8,f));
        gl_FragColor=vec4(c*f*.8,f);}`,
    }));
    m.position.set(-2.7 + (i / 14) * 5.4 + (rnd() - 0.5) * 0.2, -0.6, -0.75 + rnd() * 1.3);
    m.scale.set(0.75 + rnd() * 0.5, 0.95 + rnd() * 0.85, 1);
    grill.add(m); flames.push(m);
  }

  const layout = ['c', 'k', 't', 'k', 'c', 'k', 'k'];
  const skewers = layout.map((k, i) => {
    let s;
    if (i === 3 || i === 5) { s = new THREE.Group(); s.userData.sets = {}; for (const q of 'kcblg') { const o = skewer(q); s.userData.sets[q] = o; o.visible = q === 'k'; s.add(o); } } else s = skewer(k);
    s.position.set((i - 3) * 0.78, 0.06, 0); s.userData.home = s.position.clone(); scene.add(s); return s;
  });
  const movers = [skewers[3], skewers[5]];
  const DISH = { koobideh: 'kk', joojeh: 'cc', chenjeh: 'bb', shishlik: 'll', barg: 'gg', joojekoob: 'ck' };
  let pop = 1;
  function setDish(id) {
    const d = DISH[id]; if (!d) return;
    movers.forEach((m, i) => { for (const q in m.userData.sets) m.userData.sets[q].visible = q === d[i]; });
    pop = reduced ? 1 : 0; if (reduced) frame(0);
  }

  // the grill master
  let chef = null;
  const ready = loadChef(new URL('./chef.bin?v=4', import.meta.url), { reduced }).then((c) => {
    chef = c; c.root.position.set(-0.05, -1.35, -2.72); scene.add(c.root); if (reduced) frame(0);
  }).catch((e) => console.warn(e));
  const face = new THREE.SpotLight('#ffe2c2', 0, 14, 0.36, 0.8, 1.6); face.position.set(2.4, 3.6, 2.4); face.target.position.set(0, 1.5, -2.6); scene.add(face, face.target);
  const edgeL = new THREE.PointLight('#ff8a3c', 0, 7, 1.6); edgeL.position.set(-2.3, 2.4, -4.2); scene.add(edgeL);

  // embers
  const N = 190, eg = new THREE.BufferGeometry(), ep = new Float32Array(N * 3), er = new Float32Array(N);
  for (let i = 0; i < N; i++) { ep.set([(rnd() - 0.5) * 5.6, 0, (rnd() - 0.5) * 2.2], i * 3); er[i] = rnd(); }
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('r', new THREE.BufferAttribute(er, 1));
  const px = { value: 1 };
  const embers = new THREE.Points(eg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: time, px },
    vertexShader: `attribute float r;uniform float t,px;varying float a;void main(){float l=fract(r*9.+t*(.1+r*.16));
      vec3 p=position;p.y=-.4+l*4.2;p.x+=sin(l*7.+r*40.)*.35*l;p.z+=cos(l*6.+r*70.)*.3*l;a=(1.-l)*smoothstep(0.,.08,l);
      vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=px*(12.+r*22.)/-m.z;gl_Position=projectionMatrix*m;}`,
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(2.2,.75,.14)*a,a*smoothstep(.5,.1,d));}',
  }));
  embers.frustumCulled = false; grill.add(embers);

  /* ---------- station 2: plate ---------- */
  const plate = new THREE.Group(); plate.position.set(11, -0.72, 0); scene.add(plate);
  const engraved = canvasTexture(512, (g, s) => {
    g.fillStyle = '#888'; g.fillRect(0, 0, s, s); g.strokeStyle = '#222'; g.lineWidth = 7;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = (x + 0.5) * s / 4, cy = (y + 0.5) * s / 4;
      g.beginPath(); for (let i = 0; i <= 16; i++) { const a = i * Math.PI / 8, r = i % 2 ? 34 : 56; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.stroke();
      g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.stroke();
    }
  }, 1, false);
  
  const trayMat = new THREE.MeshStandardMaterial({ color: '#b8683a', metalness: 1, roughness: 0.36, bumpMap: engraved, bumpScale: 1.6, side: THREE.DoubleSide });
  const lathe = (pts, mat, seg = 96) => new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg), mat);
  const tray = lathe([[0, 0], [0.4, 0], [0.8, 0], [1.2, 0], [1.6, 0], [2.15, 0.01], [2.3, 0.06], [2.42, 0.2], [2.5, 0.22], [2.52, 0.19], [2.4, 0.02], [0, -0.04]], trayMat);
  { const q = tray.geometry.attributes.position, uv = tray.geometry.attributes.uv;
    for (let i = 0; i < q.count; i++) { const R = Math.hypot(q.getX(i), q.getZ(i)); uv.setXY(i, q.getX(i) * 0.42 + 0.5, q.getZ(i) * 0.42 + (R > 2.2 ? q.getY(i) * 0.4 : 0)); } }
  tray.receiveShadow = tray.castShadow = true; plate.add(tray);
  const stand = lathe([[1.2, -0.04], [1.1, -0.3], [1.35, -0.63]], copper, 64); plate.add(stand);

  const mound = new THREE.Group(); mound.position.set(-0.05, 0.02, -0.72); plate.add(mound);
  const under = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, 7, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e9dcb8', roughness: 0.9 }));
  under.scale.set(1.36, 0.5, 0.82); under.receiveShadow = true; mound.add(under);
  const grainGeo = new THREE.CapsuleGeometry(0.0115, 0.092, 3, 6);
  { const q = grainGeo.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i) / 0.058, w = 1 - 0.35 * y * y; q.setXYZ(i, q.getX(i) * w + y * y * 0.007, q.getY(i), q.getZ(i) * w); } grainGeo.computeVertexNormals(); }
  const RN = 9500, rice = new THREE.InstancedMesh(grainGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4, sheen: 0.5, sheenColor: C('#fff2d8'), emissive: C('#3a2f1c'), emissiveIntensity: 0.25 }), RN);
  for (let i = 0; i < RN; i++) {
    const a = rnd() * Math.PI * 2, u = Math.sqrt(rnd()), h = Math.sqrt(1 - u * u);
    const X = Math.cos(a) * u, Z = Math.sin(a) * u, bump = 1 + noise.noise(X * 3, Z * 3) * 0.07 + noise.noise(X * 9, Z * 9) * 0.025;
    const stray = rnd() < 0.02 ? 1 + rnd() * 0.12 : 1;
    Q.setFromEuler(E.set(Math.PI / 2 + (rnd() - 0.5) * 1.5, (rnd() - 0.5) * 0.6, rnd() * 6.3));
    const sc = 0.85 + rnd() * 0.35;
    M.compose(V(X * 1.4 * bump * stray, h * 0.53 * bump + rnd() * 0.03 + 0.01, Z * 0.86 * bump * stray), Q, V(sc, sc, sc));
    rice.setMatrixAt(i, M);
    const e = 0.52 - (u + noise.noise(X * 3.4, Z * 3.4 + 9) * 0.24), saf = clamp(e * 5 + (rnd() - 0.45) * 0.9, 0, 1);
    rice.setColorAt(i, C('#e4d9bd').lerp(C('#fbf5e6'), rnd()).lerp(C('#ffc414').lerp(C('#f09a00'), rnd() * 0.8), saf));
  }
  rice.castShadow = rice.receiveShadow = true; mound.add(rice);

  for (const [x, z, s] of [[1.62, 0.1, 0.3], [1.5, 0.78, 0.27], [-1.72, -0.35, 0.28]]) { const m = tomato(s); m.position.set(x, 0.05 + s * 0.8, z); m.rotation.y = rnd() * 6; plate.add(m); }
  // lemon wedges, herbs, onion
  const lemonSkin = new THREE.MeshPhysicalMaterial({ color: '#f3c21b', roughness: 0.4, clearcoat: 0.5, side: THREE.DoubleSide });
  const lemonFlesh = new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, side: THREE.DoubleSide, map: canvasTexture(256, (g, s) => {
    g.fillStyle = '#f6eec4'; g.fillRect(0, 0, s, s); g.fillStyle = '#eec11c';
    for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * 14, s / 2 + Math.sin(a) * 14); g.arc(s / 2, s / 2, 108, a - 0.29, a + 0.29); g.fill(); }
  }) });
  for (const [x, z, r] of [[-1.74, 0.42, 0.5], [-1.45, 0.98, 0.1]]) {
    const w = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 18, 0, Math.PI), lemonSkin); dome.rotation.y = Math.PI; w.add(dome);
    w.add(new THREE.Mesh(new THREE.CircleGeometry(0.285, 32), lemonFlesh));
    w.scale.set(1.25, 1, 1); w.rotation.set(-0.85, r, 0); w.position.set(x, 0.2, z);
    w.traverse((o) => { o.castShadow = true; }); plate.add(w);
  }
  const green = food('leaf', { side: THREE.DoubleSide, clearcoat: 0.25 });
  for (let i = 0; i < 8; i++) {
    const off = rnd() * 50, g = new THREE.PlaneGeometry(1, 1, 34, 34);
    paint(g, (v) => {
      const t = v.y + 0.5, w = 0.18 + 0.82 * Math.pow(Math.sin(Math.PI * clamp(0.1 + t * 0.78, 0, 1)), 0.7), e = Math.abs(v.x) * 2, x = v.x;
      const edge = Math.max(smooth(0.45, 1, e), smooth(0.72, 1, t)), rib = Math.exp(-Math.pow(x / 0.035, 2)) * (1 - t * 0.8);
      const ruf = edge * 0.11 * (Math.sin(t * 24 + off + x * 6) * 0.6 + noise.noise(x * 9 + off, t * 9) * 0.9) + 0.02 * noise.noise(x * 14, t * 14 + off);
      v.x = x * w * 0.8; v.y = t * 0.85; v.z = 0.32 * t * t + e * e * 0.12 + ruf;
      return C('#8fb04a').lerp(C('#3c7a22'), edge * 0.75 + 0.15 * noise.noise(x * 5, t * 5 + off)).lerp(C('#dbe6b4'), clamp(rib + (1 - smooth(0, 0.28, t)) * 0.7, 0, 1));
    });
    const m = new THREE.Mesh(g, green), a = -1.25 + i * 0.14 + (rnd() - 0.5) * 0.1, r = 1.42 + (i % 2) * 0.22;
    m.position.set(Math.cos(a) * r, 0.05 + (i % 3) * 0.05, Math.sin(a) * r); m.rotation.set(-1.15 + rnd() * 0.35, 0, 0);
    const h = new THREE.Group(); h.position.copy(m.position); m.position.set(0, 0, 0); h.rotation.y = Math.PI + a * -1 - Math.PI / 2 + (rnd() - 0.5) * 0.7; h.scale.setScalar(0.8 + rnd() * 0.25); h.add(m);
    m.castShadow = m.receiveShadow = true; plate.add(h);
  }
  const onionRing = (r) => {
    const g = new THREE.LatheGeometry([[r, -0.022], [r + 0.02, -0.02], [r + 0.026, 0], [r + 0.02, 0.02], [r, 0.022], [r - 0.004, 0], [r, -0.022]].map((q) => new THREE.Vector2(...q)), 40);
    return paint(g, (v) => { const R = Math.hypot(v.x, v.z), a = Math.atan2(v.z, v.x); const c = C('#f3e3ea').lerp(C('#8c2559'), smooth(r + 0.012, r + 0.024, R)); v.x *= 1 + 0.12 * Math.cos(a * 2 + r * 60); v.y += 0.014 * Math.sin(a * 3 + r * 90); return c; });
  };
  const onion = new THREE.MeshPhysicalMaterial({ color: '#d9b7c8', roughness: 0.3, clearcoat: 0.6, side: THREE.DoubleSide, vertexColors: true });
  for (let i = 0; i < 9; i++) { const o = new THREE.Mesh(onionRing(0.1 + rnd() * 0.1), onion); o.position.set(1.0 + rnd() * 0.55, 0.06 + rnd() * 0.08, 1.15 + rnd() * 0.4); o.rotation.set(Math.PI / 2 + (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.5, 0); o.castShadow = true; plate.add(o); }

  const steam = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.8), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: time, s: { value: i * 13.7 } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float t,s;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){vec2 q=u;q.x+=(n(vec2(s,q.y*2.-t*.35))-.5)*.4*q.y;float f=n(vec2(q.x*5.+s,q.y*2.6-t*.45))*n(vec2(q.x*9.-s,q.y*4.-t*.7));
        f*=smoothstep(0.,.2,u.y)*(1.-smoothstep(.35,1.,u.y))*(1.-smoothstep(.12,.48,abs(q.x-.5)));gl_FragColor=vec4(vec3(.95,.93,.9),f*.2);}`,
    }));
    m.position.set((i - 1) * 0.7, 1.6, -0.5 + i * 0.15); plate.add(m); steam.push(m);
  }

  /* ---------- station 3: döner ---------- */
  const doner = new THREE.Group(); doner.position.set(22, 0, 0); scene.add(doner);
  const spin = new THREE.Group(); doner.add(spin);
  const H = 3.1;
  const cone = new THREE.CylinderGeometry(1, 1, H, 150, 340, false);
  paint(cone, (v) => {
    const cap = Math.hypot(v.x, v.z) < 0.98, t = (v.y + H / 2) / H, a = Math.atan2(v.z, v.x);
    const prof = 0.46 + 0.6 * Math.pow(t, 0.8) - 0.32 * smooth(0.86, 1, t) + 0.05 * Math.sin(t * 9);
    const wob = noise.noise3d(Math.cos(a) * 1.2, v.y * 1.5, Math.sin(a) * 1.2);
    const lay = Math.sin(v.y * 46 + wob * 7 + Math.cos(a * 2) * 1.2);
    const n = noise.noise3d(Math.cos(a) * 4, v.y * 5, Math.sin(a) * 4), f = noise.noise3d(Math.cos(a) * 14, v.y * 20, Math.sin(a) * 14);
    const r = prof * (1 + 0.045 * wob + 0.018 * lay + 0.026 * n + 0.016 * f);
    v.x *= r; v.z *= r; if (!cap) v.y += 0.02 * n;
    const c = C('#8f4b24').lerp(C('#b8703a'), clamp(0.45 + n * 0.6, 0, 1));
    c.lerp(C('#c98a55'), smooth(0.7, 1, -lay) * 0.3);
    return c.lerp(C('#331208'), clamp(smooth(0.2, 1, f * 0.6 + lay * 0.3 + wob * 0.4), 0, 0.6));
  });
  const meat = new THREE.Mesh(cone, food('doner', { clearcoat: 0 })); meat.position.y = 0.85; meat.castShadow = meat.receiveShadow = true; spin.add(meat);
  const spit = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.7, 16), steel); spit.position.y = 1.1; spin.add(spit);
  const t2 = tomato(0.3); t2.position.y = 2.66; spin.add(t2);
  const drip = lathe([[0, 0], [1.25, 0], [1.42, 0.14], [1.46, 0.13], [1.3, -0.04], [0, -0.05]], new THREE.MeshStandardMaterial({ color: '#8d9094', metalness: 1, roughness: 0.34 }), 72); drip.position.y = -0.98; drip.receiveShadow = true; doner.add(drip);
  const foot = lathe([[0.6, -1.0], [0.5, -1.1], [0.95, -1.35]], iron, 48); doner.add(foot);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.7, 3.5, 0.22), iron); back.position.set(-0.55, 0.95, -1.55); back.rotation.y = 0.3; doner.add(back);
  const hot = new THREE.MeshBasicMaterial({ color: C('#ff3a08').multiplyScalar(1.7) });
  for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.3, 10), hot); r.rotation.z = Math.PI / 2; r.position.set(0, -1.4 + i * 0.35, 0.16); back.add(r); }

  /* ---------- post ---------- */
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.55, 1.0);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  let W = 0, Hh = 0, dpr = Math.min(devicePixelRatio || 1, 1.8);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (w === W && h === Hh) return;
    W = w; Hh = h; applySize();
  }
  function applySize() {
    renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false);
    composer.setPixelRatio(dpr); composer.setSize(W, Hh);
    px.value = dpr * Hh / 700;
    const tall = W / Hh < 0.9;
    camera.aspect = W / Hh; camera.fov = tall ? 46 : 34;
    // keep the subject clear of the text: lower third on phones, left side on wide screens
    if (tall) camera.setViewOffset(W, Hh, 0, Hh * 0.17, W, Hh);
    else camera.setViewOffset(W, Hh, (document.documentElement.dir === 'rtl' ? 1 : -1) * W * 0.19, 0, W, Hh);
    camera.updateProjectionMatrix();
  }

  /* ---------- camera path ---------- */
  const shots = () => (W / Hh < 0.9
    ? [[V(1.4, 3.0, 9.3), V(0.02, 0.86, -0.9)], [V(11.4, 4.6, 7.0), V(11, -0.45, 0)], [V(22.9, 1.9, 8.8), V(22, 0.85, 0)]]
    : [[V(2.5, 2.35, 6.9), V(0.05, 0.72, -0.9)], [V(11.9, 3.3, 5.7), V(11, -0.4, 0.05)], [V(23.6, 1.6, 8.0), V(22, 0.8, 0)]]);
  const pos = V(0, 0, 0), tgt = V(0, 0, 0);
  let p = 0, spinY = 0, vel = 0, drag = false, lastX = 0;
  canvas.addEventListener('pointerdown', (e) => { drag = true; lastX = e.clientX; });
  addEventListener('pointerup', () => { drag = false; });
  addEventListener('pointercancel', () => { drag = false; });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    vel = clamp(vel + (e.clientX - lastX) * 0.0016, -0.2, 0.2); lastX = e.clientX;
    if (reduced) { spinY += vel; vel = 0; frame(0); }
  });

  function frame(dt) {
    resize();
    if (!W) return;
    const goal = getProgress();
    p += (goal - p) * (reduced ? 1 : 1 - Math.exp(-dt * 6));
    time.value += dt; pop = Math.min(1, pop + dt * 1.9);
    const t = time.value;
    vel *= Math.exp(-dt * 2.2); spinY += vel + (reduced ? 0 : dt * 0.22);

    const S = shots(), a = smooth(0.12, 0.88, p), b = smooth(1.12, 1.88, p);
    pos.copy(S[0][0]).lerp(S[1][0], a).lerp(S[2][0], b);
    tgt.copy(S[0][1]).lerp(S[1][1], a).lerp(S[2][1], b);
    const lift = Math.sin(a * Math.PI) * 0.9 + Math.sin(b * Math.PI) * 0.6;
    pos.y += lift; pos.z += lift * 0.9;
    if (!reduced) { pos.x += Math.sin(t * 0.25) * 0.16; pos.y += Math.sin(t * 0.33) * 0.06; }
    camera.position.copy(pos); camera.lookAt(tgt);
    key.position.set(tgt.x + 3.2, 7.2, 4.6); key.target.position.set(tgt.x, -0.4, 0);
    rim.position.set(tgt.x - 3.6, 2.6, -2.6);

    const fl = 1 + 0.16 * Math.sin(t * 11) + 0.1 * Math.sin(t * 23.7) + 0.08 * Math.sin(t * 5.1);
    const near = 1 - smooth(0.2, 0.9, p);
    face.intensity = 17 * near; edgeL.intensity = 16 * near;
    if (chef) { chef.root.visible = p < 0.98; if (chef.root.visible) chef.update(t, camera); }
    fireLight.intensity = 7 * fl; fireFront.intensity = 5 * fl; key.intensity = 85 + 45 * a - 20 * b; heat.intensity = 34 + 3 * Math.sin(t * 7);

    skewers.forEach((s, i) => {
      const home = s.userData.home, turn = spinY * 0.9 + p * 2.2 + i * 0.7;
      const m = movers.indexOf(s);
      if (m < 0) { s.position.copy(home); s.rotation.set(0, Math.PI, turn); return; }
      const q = smooth(0.1 + m * 0.07, 0.82 + m * 0.07, p);
      const tr = spinY * 0.35, cx = 0.02, cz = 0.34 + m * 0.52;
      const end = V(11 + cx * Math.cos(tr) + cz * Math.sin(tr), -0.5, -cx * Math.sin(tr) + cz * Math.cos(tr));
      s.position.lerpVectors(home, end, q); s.position.y += Math.sin(q * Math.PI) * 0.95 + Math.sin(pop * Math.PI) * 0.35; s.scale.setScalar(0.75 + 0.25 * smooth(0, 0.7, pop));
      s.rotation.order = 'YXZ';
      s.rotation.y = Math.PI - q * (Math.PI / 2 - 0.06 + m * 0.05) + tr * smooth(0.6, 1, q);
      s.rotation.x = Math.sin(q * Math.PI) * -0.3;
      s.rotation.z = turn * (1 - q) + q * Math.PI * 2;
    });
    plate.rotation.y = spinY * 0.35;
    spin.rotation.y = spinY * 1.6;
    for (const f of flames) f.rotation.y = Math.atan2(camera.position.x - f.position.x, camera.position.z - f.position.z);
    for (const s of steam) s.rotation.y = -plate.rotation.y + Math.atan2(camera.position.x - 11, camera.position.z);
    grill.visible = p < 0.98; plate.visible = p > 0.05 && p < 1.98; doner.visible = p > 1.02;
    skewers.forEach((s) => { s.visible = movers.includes(s) ? p < 1.98 : p < 0.98; });
    composer.render();
  }

  let on = true, last = 0, slow = 0, count = 0;
  const loop = (now) => {
    if (!on) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    frame(dt);
    // step quality down on slow phones
    if (++count > 20) { slow += dt; if (count === 80) { const avg = slow / 60; if (avg > 0.03 && dpr > 0.9) { dpr = Math.max(0.85, dpr * 0.72); applySize(); } else if (avg > 0.036) bloom.enabled = false; slow = 0; count = 20; } }
    requestAnimationFrame(loop);
  };
  if (reduced) { frame(0); addEventListener('scroll', () => frame(0), { passive: true }); addEventListener('resize', () => frame(0)); } else {
    const sync = (v) => { if (v === on) return; on = v; if (on) { last = performance.now(); requestAnimationFrame(loop); } };
    let inView = true;
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(inView && !document.hidden); }).observe(canvas);
    document.addEventListener('visibilitychange', () => sync(inView && !document.hidden));
    requestAnimationFrame(loop);
  }
  return { ready, setDish, relayout() { if (W) applySize(); if (reduced) frame(0); }, shot(a, b) { camera.clearViewOffset(); camera.position.set(...a); camera.lookAt(V(...b)); camera.updateMatrixWorld(); composer.render(); }, frame, stop() { on = false; }, set(v) { p = v; } };
}
