import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// The grill master as a glossy toy figure built from rounded blocks (own design).
export async function loadChef({ reduced }) {
  const plastic = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.16, ...o });
  const M = { skin: plastic('#d9995f'), shirt: plastic('#1b1d23', { roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 }), hair: plastic('#1f1512', { roughness: 0.46, clearcoat: 0.45, clearcoatRoughness: 0.3 }), grey: plastic('#6f6a66'), beard: plastic('#2e2320', { roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 }), apron: plastic('#8a1531'), seam: plastic('#e2a63a'), trousers: plastic('#22304a'), shoe: plastic('#3a2a22'), blue: plastic('#1d49b8'), dial: plastic('#dfe8ee'), white: plastic('#fbf7ee'), eye: plastic('#1c100b', { roughness: 0.1, clearcoat: 1 }), lip: plastic('#8d3b32') };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), root = new THREE.Group(), part = {};
  const mesh = (g, m, x, y, z, to) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const block = (w, h, d, r, m, x, y, z, to) => mesh(new RoundedBoxGeometry(w, h, d, 6, r), m, x, y, z, to);
  const pivot = (name, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); root.add(p); part[name] = p; return p; };

  /* legs and body */
  for (const s of [-1, 1]) { block(0.52, 1.1, 0.56, 0.09, M.trousers, s * 0.29, 0.75, 0, root); block(0.56, 0.3, 0.78, 0.11, M.shoe, s * 0.29, 0.16, 0.09, root); }
  block(1.18, 0.34, 0.66, 0.1, M.trousers, 0, 1.33, 0, root);
  block(1.32, 1.3, 0.74, 0.17, M.shirt, 0, 2.03, 0, root);
  block(1.2, 1.06, 0.1, 0.045, M.apron, 0, 1.14, 0.37, root); block(1.38, 0.17, 0.82, 0.06, M.apron, 0, 1.64, 0, root);
  block(0.56, 0.32, 0.08, 0.035, M.apron, 0, 1.2, 0.43, root); block(0.56, 0.045, 0.09, 0.02, M.seam, 0, 1.35, 0.435, root);
  mesh(new THREE.CylinderGeometry(0.235, 0.27, 0.2, 40), M.skin, 0, 2.74, 0, root);
  mesh(new THREE.TorusGeometry(0.262, 0.05, 14, 48), M.shirt, 0, 2.69, 0, root).rotation.x = Math.PI / 2;
  // gold boteh on the chest
  { const p = new THREE.Shape(); p.moveTo(0, -0.15); p.bezierCurveTo(0.17, -0.15, 0.17, 0.06, 0.06, 0.13); p.bezierCurveTo(0, 0.17, 0, 0.23, 0.07, 0.25); p.bezierCurveTo(-0.08, 0.27, -0.17, 0.08, -0.15, -0.03); p.bezierCurveTo(-0.14, -0.11, -0.08, -0.15, 0, -0.15);
    mesh(new THREE.ExtrudeGeometry(p, { depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 20 }), M.seam, 0.35, 2.24, 0.365, root).scale.setScalar(0.85); }

  /* head: a soft square block */
  const H = pivot('head', 0, 2.76, 0); H.scale.setScalar(0.9);
  block(1.02, 0.98, 0.92, 0.24, M.skin, 0, 0.5, 0.02, H);
  block(1.07, 0.44, 0.94, 0.2, M.beard, 0, 0.22, 0.045, H);
  for (const s of [-1, 1]) {
    block(0.14, 0.27, 0.22, 0.065, M.skin, s * 0.545, 0.5, 0, H);
    block(0.1, 0.36, 0.3, 0.045, M.grey, s * 0.49, 0.73, 0.06, H); block(0.08, 0.34, 0.15, 0.035, M.beard, s * 0.5, 0.46, 0.17, H);
    const brow = block(0.27, 0.075, 0.09, 0.034, M.hair, s * 0.225, 0.775, 0.475, H); brow.rotation.z = -s * 0.1;
  }
  block(0.15, 0.21, 0.16, 0.068, M.skin, 0, 0.5, 0.51, H);
  block(0.42, 0.085, 0.09, 0.04, M.beard, 0, 0.385, 0.5, H);
  { const g = new THREE.Shape(); g.moveTo(-0.17, 0.035); g.quadraticCurveTo(0, 0.0, 0.17, 0.035); g.quadraticCurveTo(0.13, -0.115, 0, -0.115); g.quadraticCurveTo(-0.13, -0.115, -0.17, 0.035);
    const o = { bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 24 };
    const l = mesh(new THREE.ExtrudeGeometry(g, { depth: 0.02, ...o }), M.lip, 0, 0.285, 0.5, H); l.scale.set(1.14, 1.2, 1); mesh(new THREE.ExtrudeGeometry(g, { depth: 0.03, ...o }), M.white, 0, 0.285, 0.505, H).scale.set(0.95, 0.85, 1); }
  // hair: brushed-up blocks
  block(1.05, 0.27, 0.95, 0.12, M.hair, 0, 1.0, -0.01, H); block(1.05, 0.72, 0.22, 0.1, M.hair, 0, 0.72, -0.4, H);
  [[-0.36, 0.17, -0.12], [-0.12, 0.25, -0.04], [0.13, 0.28, 0.05], [0.37, 0.2, 0.14]].forEach(([x, h, r]) => { const o = block(0.27, h, 0.42, 0.09, M.hair, x, 1.04 + h / 2, 0.22, H); o.rotation.set(-0.24, 0, -r); const q = block(0.27, h * 0.75, 0.4, 0.09, M.hair, x, 1.03 + h * 0.36, -0.17, H); q.rotation.z = -r; });
  const eyes = [];
  for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * 0.225, 0.61, 0.47); H.add(e); eyes.push(e); const b = mesh(new THREE.SphereGeometry(0.082, 32, 24), M.eye, 0, 0, 0, e); b.scale.set(0.86, 1.16, 0.45); const w = mesh(new THREE.SphereGeometry(0.021, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0.024, 0.04, 0.034, e); w.castShadow = false; }

  /* arms: shoulder, two blocks, a mitten closed round the handle */
  function arm(name, sh, hand, axis, up, pole, watch) {
    const A = pivot(name, sh.x, sh.y, sh.z), to = (p) => p.clone().sub(sh), z = axis.clone().normalize(), x = new THREE.Vector3().crossVectors(up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
    const wrist = hand.clone().addScaledVector(y, 0.2), d = wrist.clone().sub(sh), D = d.length(), L1 = 0.8, L2 = 0.8, u = d.clone().normalize(), a = Math.min(D / 2, 0.79);
    const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), el = sh.clone().addScaledVector(u, D / 2).addScaledVector(p, Math.sqrt(L1 * L1 - a * a));
    const limb = (from, end, w, m, over) => { const v = end.clone().sub(from), n = v.length(), o = block(w, n + over, w, 0.1, m, 0, 0, 0, A); o.position.copy(to(from.clone().add(end).multiplyScalar(0.5))); o.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize()); return o; };
    mesh(new THREE.SphereGeometry(0.25, 36, 28), M.shirt, 0, 0, 0, A);
    limb(sh, el, 0.3, M.skin, 0.06); limb(sh, sh.clone().lerp(el, 0.62), 0.4, M.shirt, 0.02); mesh(new THREE.SphereGeometry(0.185, 32, 24), M.skin, ...to(el).toArray(), A); limb(el, wrist, 0.3, M.skin, 0.04);
    const g = new THREE.Group(); g.position.copy(to(hand)); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); A.add(g);
    block(0.34, 0.32, 0.36, 0.13, M.skin, 0, 0.02, 0, g); block(0.13, 0.2, 0.17, 0.06, M.skin, -0.19, 0.03, 0.11, g);
    if (watch) { const w = limb(wrist.clone().lerp(el, 0.12), wrist.clone().lerp(el, 0.3), 0.35, M.blue, 0); const f = V(0, 0, 1).applyQuaternion(w.quaternion.clone().invert()); const side = Math.abs(f.z) > Math.abs(f.x) ? V(0, 0, Math.sign(f.z)) : V(Math.sign(f.x), 0, 0); const c = mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 36), M.blue, ...side.clone().multiplyScalar(0.19).toArray(), w); c.quaternion.setFromUnitVectors(V(0, 1, 0), side); mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.055, 36), M.dial, 0, 0.005, 0, c); }
  }
  arm('armL', V(0.77, 2.42, 0), V(0.83, 1.42, 0.3), V(0, 0, 1), V(0, 1, -0.35), V(0.6, -0.2, -0.7), false);
  arm('armR', V(-0.77, 2.42, 0), V(-0.78, 1.98, 0.82), V(0.12, -0.42, 0.9), V(-0.15, 0.9, 0.1), V(-0.8, -0.6, -0.4), true);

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
      part.head.rotation.set(0.2 + (pitch * 0.4 - 0.2) * g, yaw * 0.6 * g, -0.03 + b * Math.sin(time * 0.7) * 0.02);
      for (const e of eyes) e.scale.y = b && time % 4.3 < 0.13 ? 0.12 : 1;
    },
  };
}
