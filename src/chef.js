import * as THREE from 'three';
import { detail } from './detail.js';

// Loads the sculpted figure (tools/sculpt.py) and rigs head, arms, fan and eyes.
export async function loadChef(url, { reduced }) {
  const res = await fetch(url); if (!res.ok) throw new Error('chef ' + res.status);
  const buf = await res.arrayBuffer(), n = new DataView(buf).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  const lin = new Float32Array(256); for (let i = 0; i < 256; i++) lin[i] = THREE.Color.NAMES && new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r;
  const mats = {
    skin: detail(new THREE.MeshPhysicalMaterial({ vertexColors: true, sheen: 0.1, sheenColor: new THREE.Color('#ff8a5c'), sheenRoughness: 0.6 }), 'skin'),
    cloth: detail(new THREE.MeshStandardMaterial({ vertexColors: true }), 'cloth'),
  };
  const root = new THREE.Group(), part = {};
  for (const m of meta) {
    const g = new THREE.BufferGeometry(), q = new Int16Array(buf, base + m.p, m.n * 3), c = new Uint8Array(buf, base + m.c, m.n * 3);
    const pos = new Float32Array(q.length), col = new Float32Array(c.length);
    for (let i = 0; i < q.length; i++) { pos[i] = q[i] * m.scale; col[i] = lin[c[i]]; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(m.big ? new Uint32Array(buf, base + m.i, m.m) : new Uint16Array(buf, base + m.i, m.m), 1)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mats[m.mat]); mesh.castShadow = mesh.receiveShadow = true;
    const piv = new THREE.Group(); piv.position.fromArray(m.pivot); piv.add(mesh); root.add(piv); part[m.name] = piv;
    const owner = part[m.name.replace('_s', '')]; if (owner !== piv) { root.remove(piv); piv.position.set(0, 0, 0); owner.add(piv); }
  }
  // eyes
  const eyes = [];
  const eg = new THREE.SphereGeometry(0.094, 48, 40); eg.rotateX(Math.PI / 2);
  { const p = eg.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const a = Math.acos(THREE.MathUtils.clamp(p.getZ(i) / 0.094, -1, 1));
      c.set(a < 0.18 ? '#040202' : a < 0.42 ? '#43240f' : a < 0.48 ? '#140b07' : '#cfc5b8'); col.set([c.r, c.g, c.b], i * 3);
    }
    eg.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  const em = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(eg, em); e.position.set(s * 0.135, 0.022, 0.287); part.head.add(e); eyes.push(e); }

  // woven fan for the coals, held in the grip of the right hand
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const o = (x + y) % 2; g.fillStyle = ['#c99d55', '#b5873f', '#d8b26c'][(x * 7 + y * 3) % 3]; g.fillRect(x * 16, y * 16, 16, 16);
    g.fillStyle = 'rgba(60,30,8,.45)'; for (let k = 0; k < 4; k++) o ? g.fillRect(x * 16, y * 16 + k * 4, 16, 1) : g.fillRect(x * 16 + k * 4, y * 16, 1, 16);
    g.fillStyle = 'rgba(40,18,4,.5)'; o ? g.fillRect(x * 16, y * 16, 1, 16) : g.fillRect(x * 16, y * 16, 16, 1);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const straw = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.5, roughness: 0.85 });
  const trim = new THREE.MeshStandardMaterial({ color: '#7b1a34', roughness: 0.8 }), wood = new THREE.MeshStandardMaterial({ color: '#6b4022', roughness: 0.55 });
  const fan = new THREE.Group();
  fan.add(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.022, 0.74), straw));
  for (const [w, d, x, z] of [[0.9, 0.05, 0, 0.37], [0.9, 0.05, 0, -0.37], [0.05, 0.78, 0.43, 0], [0.05, 0.78, -0.43, 0]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.034, d), trim); b.position.set(x, 0, z); fan.add(b); }
  fan.children.forEach((b) => { b.position.z += 0.72; });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.3, 14), wood); stick.rotation.x = Math.PI / 2; stick.position.z = 0.42; fan.add(stick);
  fan.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  const z = new THREE.Vector3(0.12, -0.42, 0.9).normalize(), x = new THREE.Vector3().crossVectors(new THREE.Vector3(-0.15, 0.9, 0.1), z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  fan.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  fan.position.set(-0.78, 1.98, 0.82).sub(part.armR.position); part.armR.add(fan);

  const look = new THREE.Vector3();
  return {
    root, part,
    update(time, camera) {
      const b = reduced ? 0 : 1;
      part.armR.rotation.x = b * (Math.sin(time * 5.2) * 0.085 + Math.sin(time * 1.1) * 0.03);
      part.armR.rotation.z = b * Math.sin(time * 5.2 + 0.8) * 0.02;
      part.armL.rotation.x = b * Math.sin(time * 0.8) * 0.012;
      root.scale.y = 1 + b * Math.sin(time * 1.5) * 0.003;
      // glance between the coals and the guest
      const g = b ? THREE.MathUtils.smoothstep(Math.sin(time * 0.55), -0.55, -0.1) : 1;
      look.copy(camera.position); root.worldToLocal(look).sub(part.head.position);
      const yaw = THREE.MathUtils.clamp(Math.atan2(look.x, look.z), -0.6, 0.6), pitch = THREE.MathUtils.clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), -0.12, 0.12);
      part.head.rotation.set(0.3 + (pitch * 0.4 - 0.27) * g, yaw * 0.6 * g, -0.03 + b * Math.sin(time * 0.7) * 0.02);
      for (const e of eyes) e.rotation.set(0.12 * (1 - g) + pitch * 0.6 * g, yaw * 0.4 * g, 0);
    },
  };
}
