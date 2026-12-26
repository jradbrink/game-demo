// Everything you see: board, rods, moulded players, light and camera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SIZE, W, L, CORNER, GOAL_Z, GOAL_HALF, GOAL_DEPTH, PUCK_R } from './sim.js';

const NUMBERS = [[1, 4, 7, 21, 13, 10], [30, 5, 3, 19, 8, 27]];
const ROD_X = [-1.6, -12.2, 7.6, 3.4, -20, 16.2];
const ROD_H = -1.1;

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function outline(grow, n = 16) {
  const r = CORNER + grow, cx = W / 2 - CORNER, cz = L / 2 - CORNER, p = [];
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]])
    for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; p.push([sx * cx + r * Math.cos(a), sz * cz + r * Math.sin(a)]); }
  return p;
}
const shapeOf = pts => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));

function ring(inner, outer, h) {
  const s = shapeOf(outline(outer)); s.holes.push(new THREE.Path(outline(inner).map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); return g;
}

function iceTexture(figs) {
  const k = 22;
  return texture(canvas(W * k, L * k, (c, w, h) => {
    c.fillStyle = '#f3f7f9'; c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2); c.scale(k, k);
    const line = (z, t, col) => { c.fillStyle = col; c.fillRect(-W / 2, z - t / 2, W, t); };
    const disc = (x, z, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); };
    const circ = (x, z, r, col, t = 0.3) => { c.strokeStyle = col; c.lineWidth = t; c.beginPath(); c.arc(x, z, r, 0, 7); c.stroke(); };
    const text = (s, x, z, size, col, turn = 0, max) => { c.save(); c.translate(x, z); c.rotate(turn); c.fillStyle = col; c.font = `800 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, size * 0.04, max); c.restore(); };
    const red = '#cf2233', blue = '#1b4fa8';
    for (const s of [-1, 1]) {
      c.fillStyle = '#8fc6ea'; c.beginPath(); c.arc(0, s * GOAL_Z, 8.4, s > 0 ? Math.PI : 0, s > 0 ? 0 : Math.PI); c.fill();
      c.strokeStyle = red; c.lineWidth = 0.28; c.stroke();
      line(s * GOAL_Z, 0.35, red); line(s * 11.5, 1, blue);
      for (const x of [-12.5, 12.5]) { circ(x, s * 22.5, 5.2, red); disc(x, s * 22.5, 0.7, red); }
    }
    line(0, 1, red);
    // Made-up sponsors, as on any well used board
    disc(0, 0, 6.6, '#12181f'); circ(0, 0, 6.1, '#ffffff', 0.22); text('NORDIS', 0, -0.2, 3.5, '#ffffff', 0, 11);
    const ad = (x, z, r, bg, fg, s, size) => { disc(x, z, r, bg); text(s, x, z, size, fg, 0, r * 1.75); };
    ad(-12.5, 22.5, 4.4, '#f6c500', '#15202b', 'BRÄDET', 3); ad(12.5, 22.5, 4.4, '#15508f', '#ffffff', 'Puckbox', 2.7);
    ad(-12.5, -22.5, 4.4, '#e2571e', '#ffffff', 'Kakel', 3.3); ad(12.5, -22.5, 4.4, '#f6c500', '#15202b', 'GLID', 3.6);
    text('ISVIK', 0, 17.5, 4, '#1b4fa8'); text('ISVIK', 0, -17.5, 4, '#1b4fa8');
    // The slots the players run in
    c.lineCap = c.lineJoin = 'round';
    for (const [t, col] of [[1.02, '#c3ccd1'], [0.66, '#2b343b']]) for (const f of figs) {
      c.strokeStyle = col; c.lineWidth = t; c.beginPath(); f.path.pts.forEach(([x, z], i) => i ? c.lineTo(x, z) : c.moveTo(x, z)); c.stroke();
    }
    // Years of scuffs
    c.lineWidth = 0.05; c.strokeStyle = 'rgba(90,110,125,.16)';
    for (let i = 0; i < 260; i++) { const x = (Math.random() - 0.5) * W, z = (Math.random() - 0.5) * L, a = Math.random() * 7, r = 2 + Math.random() * 6; c.beginPath(); c.arc(x, z, r, a, a + 0.6); c.stroke(); }
  }));
}

function woodTexture() {
  const t = texture(canvas(1024, 1024, (c, w, h) => {
    const n = 5, pw = w / n;
    for (let i = 0; i < n; i++) {
      const hue = 24 + Math.random() * 5, li = 31 + Math.random() * 7;
      c.fillStyle = `hsl(${hue} 48% ${li}%)`; c.fillRect(i * pw, 0, pw, h);
      for (let j = 0; j < 90; j++) {
        c.strokeStyle = `hsla(${hue - 4} 55% ${li - 12}% / ${0.05 + Math.random() * 0.16})`; c.lineWidth = 0.6 + Math.random() * 2;
        const x = i * pw + Math.random() * pw; c.beginPath(); c.moveTo(x, 0);
        c.bezierCurveTo(x + Math.random() * 14 - 7, h / 3, x + Math.random() * 14 - 7, h * 2 / 3, x, h); c.stroke();
      }
      c.fillStyle = 'rgba(20,8,2,.55)'; c.fillRect(i * pw, 0, 3, h);
    }
  }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return t;
}

// ---------- a moulded plastic player, facing -z, stick on his right ----------
// k: how finely it is moulded. The blurred reflection in the ice gets a coarse one.
function playerGeometry(T, goalie, k = 1) {
  const n = v => Math.max(6, Math.round(v * k));
  const parts = [], col = new THREE.Color();
  const put = (g, colour, m) => {
    g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    col.set(colour); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
  const limb = (a, b, r0, r1, c) => { // tapered, with round ends
    const d = b.clone().sub(a), len = d.length(), q = new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize());
    put(new THREE.CylinderGeometry(r1, r0, len, n(14), 1, true), c, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(1, 1, 1)));
    put(new THREE.SphereGeometry(r0, n(14), k < 1 ? 4 : 8), c, new THREE.Matrix4().makeTranslation(a)); put(new THREE.SphereGeometry(r1, n(14), k < 1 ? 4 : 8), c, new THREE.Matrix4().makeTranslation(b));
  };
  const blob = (p, s, c, rx = 0) => put(new THREE.SphereGeometry(1, n(20), k < 1 ? 6 : 14), c, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), s));
  const box = (p, s, c, r = 0.15, e = [0, 0, 0]) => put(k < 1 ? new THREE.BoxGeometry(s.x, s.y, s.z) : new RoundedBoxGeometry(s.x, s.y, s.z, 2, Math.min(r, s.x / 2.1, s.y / 2.1, s.z / 2.1)), c, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)), V(1, 1, 1)));
  const boot = '#14171a', steel = '#c9d0d4', skin = '#e9b48c', wood = '#d9a45a', tape = '#17191c';

  put(new THREE.CylinderGeometry(0.62, 0.72, 0.5, 20), '#2a2e33', new THREE.Matrix4().makeTranslation(0, 0.27, 0)); // peg
  if (!goalie) {
    for (const s of [-1, 1]) {
      const z = s * 0.35;
      box(V(s * 0.72, 0.28, z - 0.1), V(0.16, 0.3, 1.9), steel, 0.06);
      box(V(s * 0.72, 0.68, z - 0.1), V(0.62, 0.55, 1.6), boot, 0.24);
      limb(V(s * 0.72, 0.95, z + 0.2), V(s * 0.66, 2.0, z - 0.25), 0.4, 0.46, T.shirt);
      limb(V(s * 0.72, 1.32, z + 0.04), V(s * 0.7, 1.55, z - 0.06), 0.47, 0.48, T.trim);
      limb(V(s * 0.66, 2.1, z - 0.3), V(s * 0.45, 3.1, 0.35), 0.58, 0.72, T.pants);
    }
    blob(V(0, 3.15, 0.4), V(1.12, 0.72, 0.85), T.pants);
    blob(V(0, 4.15, 0.02), V(1.24, 1.35, 0.92), T.shirt, -0.36);
    blob(V(0, 3.42, 0.28), V(1.2, 0.34, 0.9), T.trim, -0.36);
    blob(V(0, 4.85, -0.25), V(1.55, 0.62, 0.8), T.shirt, -0.3); // shoulders
    limb(V(1.35, 4.85, -0.2), V(1.75, 3.8, -0.45), 0.5, 0.42, T.shirt); limb(V(1.75, 3.8, -0.45), V(1.42, 3.05, -1.05), 0.42, 0.36, T.shirt);
    limb(V(1.7, 3.62, -0.6), V(1.62, 3.42, -0.75), 0.43, 0.42, T.trim);
    limb(V(-1.35, 4.85, -0.25), V(-1.3, 4.0, -1.0), 0.5, 0.42, T.shirt); limb(V(-1.3, 4.0, -1.0), V(0.3, 4.0, -1.35), 0.42, 0.36, T.shirt);
    limb(V(-0.9, 4.0, -1.1), V(-0.65, 4.0, -1.15), 0.43, 0.42, T.trim);
    blob(V(1.38, 2.9, -1.2), V(0.48, 0.42, 0.5), boot); blob(V(0.62, 4.0, -1.4), V(0.46, 0.44, 0.48), boot);
    limb(V(0.45, 4.35, -1.32), V(1.3, 0.55, -2.0), 0.17, 0.17, wood);
    box(V(1.3, 0.48, -2.95), V(0.34, 0.72, 2.6), tape, 0.12); box(V(1.3, 0.5, -1.75), V(0.3, 0.6, 0.7), wood, 0.1);
    blob(V(0, 5.75, -0.6), V(0.62, 0.7, 0.66), skin);
    blob(V(0, 5.98, -0.5), V(0.76, 0.66, 0.84), T.helmet); box(V(0, 5.98, -1.15), V(1.05, 0.2, 0.42), T.helmet, 0.09);
    box(V(0, 5.72, -1.18), V(0.92, 0.3, 0.12), '#3d4a55', 0.05);
  } else {
    for (const s of [-1, 1]) {
      box(V(s * 0.95, 0.3, 0), V(0.5, 0.4, 1.7), boot, 0.18);
      box(V(s * 1.0, 1.6, -0.55), V(1.35, 2.7, 0.6), '#f4efe2', 0.26, [-0.12, 0, s * -0.1]); // pads
      for (const y of [0.9, 1.6, 2.3]) box(V(s * 1.0, y, -0.86 - (y - 1.6) * 0.1), V(1.2, 0.16, 0.16), T.trim, 0.07);
      limb(V(s * 0.9, 1.4, 0.1), V(s * 0.6, 2.9, 0.3), 0.6, 0.75, T.pants);
    }
    blob(V(0, 3.0, 0.3), V(1.35, 0.8, 0.95), T.pants); blob(V(0, 4.1, 0.05), V(1.5, 1.4, 1.05), T.shirt, -0.2);
    blob(V(0, 3.35, 0.2), V(1.46, 0.34, 1.02), T.trim, -0.2);
    limb(V(1.35, 4.7, 0), V(2.1, 3.4, -0.6), 0.58, 0.5, T.shirt); limb(V(-1.35, 4.7, 0), V(-2.15, 3.5, -0.6), 0.58, 0.5, T.shirt);
    box(V(2.0, 2.9, -0.95), V(1.1, 1.4, 0.4), '#f4efe2', 0.16); blob(V(-2.2, 3.2, -0.95), V(0.78, 0.86, 0.42), '#7b4a23');
    limb(V(1.95, 3.6, -1.1), V(1.9, 0.7, -1.3), 0.2, 0.2, wood); box(V(1.9, 0.55, -2.1), V(0.4, 0.85, 2.7), wood, 0.13);
    blob(V(0, 5.6, -0.3), V(0.82, 0.86, 0.86), T.helmet);
    for (const y of [5.3, 5.52, 5.74]) box(V(0, y, -1.02), V(1.0, 0.07, 0.28), '#3a4046', 0.03);
    for (const x of [-0.32, 0, 0.32]) box(V(x, 5.52, -1.1), V(0.07, 0.62, 0.12), '#3a4046', 0.03);
  }
  return mergeGeometries(parts);
}
const numberTexture = (n, colour) => texture(canvas(128, 128, c => { c.fillStyle = colour; c.font = '800 118px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, 64, 70); }));

export function createView(el, g) {
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a1408');
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42;
  const sun = new THREE.DirectionalLight('#fff0d8', 2.0); sun.position.set(-34, 74, -26); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 170 }); scene.add(sun);
  const add = (geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
  const std = (color, roughness = 0.5, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });

  // Table, housing and boards
  const top = add(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.6 }), 0, -7, 0, false); top.rotation.x = -Math.PI / 2;
  add(ring(0.1, 2.2, 5.9), std('#14181d', 0.42), 0, -6.5, 0);
  // Under the see-through ice there is a white floor, with everything mirrored above it: that is the reflection.
  const under = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(outline(0.6)), 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#dfe8ee' })); under.position.y = -6.9; scene.add(under);
  const iceGeo = new THREE.ShapeGeometry(shapeOf(outline(0.1)), 1); iceGeo.rotateX(-Math.PI / 2);
  { const p = iceGeo.attributes.position, uv = iceGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, 0.5 - p.getZ(i) / L); }
  const ice = add(iceGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.12, envMapIntensity: 0.35, transparent: true, opacity: 0.84 }), 0, 0.02, 0, false); ice.renderOrder = -2;
  add(ring(0, 1.5, 2.3), std('#f5f6f4', 0.35), 0, -0.3, 0); add(ring(-0.12, 0.3, 0.55), std('#f6c500', 0.4), 0, 0, 0, false);
  add(ring(-0.05, 1.7, 0.32), std('#b3121f', 0.45, 0, { envMapIntensity: 0.4 }), 0, 2, 0);
  { // clear shields round both ends
    const pts = outline(0.75, 20), pos = [], q = (a, b) => { if (Math.min(Math.abs(a[1]), Math.abs(b[1])) < L / 2 - CORNER - 0.1) return; pos.push(a[0], 2.2, a[1], b[0], 2.2, b[1], b[0], 5.2, b[1], a[0], 2.2, a[1], b[0], 5.2, b[1], a[0], 5.2, a[1]); };
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (Math.sign(a[1]) === Math.sign(b[1])) q(a, b); }
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.computeVertexNormals();
    add(s, new THREE.MeshPhysicalMaterial({ color: '#dff2ff', transparent: true, opacity: 0.1, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, false);
  }

  // Goals
  const net = texture(canvas(128, 128, c => { c.strokeStyle = '#fff'; c.lineWidth = 5; for (let i = 0; i <= 128; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 128); c.moveTo(0, i); c.lineTo(128, i); c.stroke(); } }));
  net.wrapS = net.wrapT = THREE.RepeatWrapping; net.repeat.set(5, 2);
  const lamps = [], frames = [];
  for (const s of [-1, 1]) {
    const grp = new THREE.Group(), pipes = [], mesh = [], redM = std('#d3202f', 0.35), H = 3.9, b = GOAL_HALF - 0.7, D = GOAL_DEPTH;
    const tube = (a, c, r = 0.27) => pipes.push(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...c)), 1, r, 10));
    for (const x of [-1, 1]) { tube([x * GOAL_HALF, 0, 0], [x * GOAL_HALF, H, 0]); tube([x * GOAL_HALF, 0.2, 0], [x * b, 0.2, D], 0.2); tube([x * GOAL_HALF, H, 0], [x * b, H * 0.8, D * 0.55], 0.14); tube([x * b, H * 0.8, D * 0.55], [x * b, 0.2, D], 0.14); }
    tube([-GOAL_HALF - 0.1, H, 0], [GOAL_HALF + 0.1, H, 0]); tube([-b, 0.2, D], [b, 0.2, D], 0.2);
    const nm = new THREE.MeshBasicMaterial({ color: '#ff5562', map: net, alphaMap: net, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
    const quad = (...v) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); mesh.push(q); };
    quad([-b, 0, D], [b, 0, D], [b, H * 0.8, D * 0.55], [-b, H * 0.8, D * 0.55]); quad([-b, H * 0.8, D * 0.55], [b, H * 0.8, D * 0.55], [GOAL_HALF, H, 0], [-GOAL_HALF, H, 0]);
    for (const x of [-1, 1]) quad([x * GOAL_HALF, 0, 0], [x * b, 0, D], [x * b, H * 0.8, D * 0.55], [x * GOAL_HALF, H, 0]);
    const pipe = new THREE.Mesh(mergeGeometries(pipes), redM); pipe.castShadow = true; grp.add(pipe, new THREE.Mesh(mergeGeometries(mesh), nm)); frames.push(redM);
    grp.position.z = s * GOAL_Z; grp.rotation.y = s < 0 ? Math.PI : 0; scene.add(grp);
    const im = grp.clone(); im.scale.y = -1; im.traverse(m => { m.castShadow = false; }); scene.add(im);
    const lm = std('#7a0f16', 0.25, 0, { emissive: '#ff1a1a', emissiveIntensity: 0 });
    add(new THREE.SphereGeometry(1.1, 20, 12, 0, 7, 0, Math.PI / 2), lm, 0, 2.3, s * (L / 2 + 0.8)); lamps.push(lm);
  }

  // Rods, handles and players
  const steel = std('#d5dadd', 0.22, 1), rodG = new THREE.CylinderGeometry(0.3, 0.3, 1, 12); rodG.rotateX(Math.PI / 2); rodG.translate(0, 0, -0.5);
  const gripG = (() => { // ribbed rubber handle
    const pr = [[0, 0], [1.05, 0], [1.25, 0.3]]; for (let i = 0; i < 6; i++) pr.push([1.25, 0.5 + i], [1.05, 0.75 + i], [1.05, 1.05 + i], [1.25, 1.3 + i]); pr.push([1.25, 6.9], [0.9, 7.4], [0, 7.4]);
    const q = new THREE.LatheGeometry(pr.map(([x, y]) => new THREE.Vector2(x, y)), 20); q.rotateX(Math.PI / 2); return q;
  })();
  const markG = new THREE.BoxGeometry(0.36, 0.2, 6); markG.translate(0, 1.25, 3.6);
  const plastic = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.45, clearcoatRoughness: 0.3 }), mirror = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#b9c4cc' }), none = new THREE.BufferGeometry();
  const men = g.figs.map(f => {
    const m = add(none, plastic), im = new THREE.Mesh(none, mirror); m.scale.setScalar(SIZE); im.scale.set(SIZE, -SIZE, SIZE); scene.add(im); m.rotation.order = im.rotation.order = 'YXZ';
    const no = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }));
    no.position.set(0, 4.25, f.goalie ? 1.12 : 1.0); no.rotation.x = -0.3; m.add(no);
    const s = f.team ? -1 : 1, rod = new THREE.Group(), kn = std('#fff', 0.65), mk = std('#fff', 0.5), grip = new THREE.Mesh(gripG, kn), bar = new THREE.Mesh(rodG, steel), mark = new THREE.Mesh(markG, mk);
    for (const q of [grip, bar]) q.castShadow = true; rod.add(grip, bar, mark); rod.position.set(ROD_X[f.i] * s, ROD_H, 0); rod.rotation.order = 'YXZ'; rod.rotation.y = f.team ? Math.PI : 0; scene.add(rod);
    add(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 16).rotateX(Math.PI / 2), std('#5b6269', 0.35, 0.8), ROD_X[f.i] * s, ROD_H, s * (L / 2 + 2.2));
    return { m, im, no, rod, kn, mk, bar, sway: 0, hit: 0, force: 0, tilt: 0, tv: 0 };
  });
  let kit = [], geos = [];
  function dress(two) { // put both teams in their colours
    if (kit[0] === two[0] && kit[1] === two[1]) return;
    kit = two; geos.flat().forEach(q => q.dispose()); geos = two.map(T => [playerGeometry(T, false), playerGeometry(T, true), playerGeometry(T, false, 0.5), playerGeometry(T, true, 0.5)]);
    g.figs.forEach((f, i) => {
      const T = two[f.team], q = men[i]; q.m.geometry = geos[f.team][f.goalie ? 1 : 0]; q.im.geometry = geos[f.team][f.goalie ? 3 : 2];
      q.no.material.map?.dispose(); q.no.material.map = numberTexture(NUMBERS[f.team][f.i], T.trim); q.no.material.needsUpdate = true;
      q.kn.color.set(T.shirt); q.mk.color.set(T.trim);
    });
  }
  const puck = add(new THREE.CylinderGeometry(PUCK_R, PUCK_R, 0.75, 28), std('#101214', 0.55));
  const puckIm = new THREE.Mesh(puck.geometry, new THREE.MeshBasicMaterial({ color: '#5a646b' })); scene.add(puckIm);
  // Marks painted on the ice: a ring with a dark edge, so it shows on white ice, dark slots and the logo alike.
  // Part of the ring can be in a second colour: that is the warning, or the progress when winning the puck.
  const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const ringMark = (radius, width, order, over = false) => {
    const u = { R: { value: radius }, T: { value: width }, fill: { value: 0 }, alpha: { value: 1 }, edge: { value: 0.24 }, base: { value: new THREE.Color('#fff') }, hot: { value: new THREE.Color('#fff') }, arc: { value: 0 }, dir: { value: 0 } };
    const m = new THREE.Mesh(flat, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, depthTest: !over, toneMapped: false,
      vertexShader: 'uniform float R; uniform float T; varying vec2 p; void main() { float s = R + T + 0.6; p = position.xz * s; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * s, 1.0); }',
      fragmentShader: `uniform float R, T, fill, alpha, edge, arc, dir; uniform vec3 base, hot; varying vec2 p;
        void main() {
          float d = length(p), e = fwidth(d), b = abs(d - R) - T;
          float line = 1.0 - smoothstep(-e, e, b), rim = 1.0 - smoothstep(-e, e, b - edge), disc = fill * (1.0 - smoothstep(-e, e, d - R));
          float turn = abs(mod(atan(p.y, p.x) - dir + 3.14159265, 6.2831853) - 3.14159265) / 3.14159265;
          vec3 col = mix(base, hot, arc > 0.0 ? 1.0 - smoothstep(arc - 0.015, arc + 0.015, turn) : 0.0);
          float a = max(rim * 0.8, disc); if (a * alpha < 0.01) discard;
          gl_FragColor = vec4(mix(mix(vec3(0.012, 0.02, 0.035), base, rim > 0.0 ? disc * (1.0 - rim) : 1.0), col, line), max(line, a) * alpha);
          #include <colorspace_fragment>
        }` }));
    m.renderOrder = order; m.frustumCulled = false; m.visible = false; m.position.y = 0.08; scene.add(m); return Object.assign(m, { u });
  };
  const YOU = new THREE.Color('#ffb400'), THEM = new THREE.Color('#e5283a'), OTHER = new THREE.Color('#2f8cff'), RED = new THREE.Color('#ff1f2d'), WHITE = new THREE.Color('#ffffff'), HOT = new THREE.Color('#ff3d00');
  const colourOf = t => t ? (above ? OTHER : THEM) : YOU;
  const halo = [0, 1].map(() => Object.assign(ringMark(3.1, 0.34, -0.9), { has: 0, pop: 0 })), spot = ringMark(1.75, 0.2, 2, true);
  // The slot your man runs in is lit, so you see where he can go even with a thumb over him.
  const lane = g.figs.map(f => {
    const pts = f.path.pts, pos = [], ix = [];
    pts.forEach(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * 0.33, nz = (b[0] - a[0]) / l * 0.33; pos.push(x - nx, 0.05, z - nz, x + nx, 0.05, z + nz); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(ix); return q;
  });
  const rails = [0, 1].map(() => { const m = new THREE.Mesh(none, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = -1; m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
  // Rings that spread when something happens
  const waves = [0, 1, 2].map(() => Object.assign(ringMark(3, 0.3, -0.8), { t: 0, size: 1 })); let wn = 0;
  // Aiming: a dotted line on the ice, a ring round the target and an arrow hanging over it, above any thumb
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ depthWrite: false, transparent: true, toneMapped: false }), 48); dots.frustumCulled = false; dots.visible = false; dots.renderOrder = 1; scene.add(dots);
  const mark = ringMark(3.5, 0.42, 1), pin = (() => {
    const tri = (w, h, z, c) => { const q = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, h), new THREE.Vector2(0, h * 0.72), new THREE.Vector2(-w, h)])); q.translate(0, z ? 0.42 : 0, z); const k = q.attributes.position.count, a = new Float32Array(k * 3), t = new THREE.Color(c); for (let i = 0; i < k; i++) t.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
    const m = new THREE.Mesh(mergeGeometries([tri(2.5, 3.8, 0, '#10161c'), tri(1.85, 2.75, 0.01, '#ffffff')]), new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, toneMapped: false })); m.renderOrder = 3; m.visible = false; scene.add(m); return m;
  })();
  // A soft light in the goal mouth when a shot is on
  const glow = new THREE.Mesh(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float k; varying vec2 p; void main() { float d = max(0.0, 1.0 - length(p)); gl_FragColor = vec4(1.0, 0.72, 0.1, d * k); }' }));
  glow.scale.set(11, 1, 7); glow.renderOrder = -1.5; glow.visible = false; scene.add(glow);
  // The puck's trail
  const TR = 18, trail = new THREE.BufferGeometry(), tp = new Float32Array(TR * 6), tc = new Float32Array(TR * 8), past = [];
  trail.setAttribute('position', new THREE.BufferAttribute(tp, 3)); trail.setAttribute('color', new THREE.BufferAttribute(tc, 4));
  { const ix = []; for (let i = 0; i < TR - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); trail.setIndex(ix); }
  const tail = new THREE.Mesh(trail, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); tail.frustumCulled = false; scene.add(tail);
  // Bits: ice spray, sparks and confetti
  const NB = 260, bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), NB), bit = Array.from({ length: NB }, () => ({ t: 0 })), dummy = new THREE.Object3D(), tint = new THREE.Color(); let nb = 0, flying = false;
  bits.frustumCulled = false; scene.add(bits); for (let i = 0; i < NB; i++) bits.setColorAt(i, tint.set('#fff'));
  function burst(x, y, z, n, speed, up, size, life, colours, grav = 90, px = 0, pz = 0) { // px, pz: thrown this way as well
    for (let k = 0; k < n; k++) { const i = nb++ % NB, a = Math.random() * 7, v = speed * (0.3 + Math.random() * 0.7); Object.assign(bit[i], { x, y, z, vx: Math.cos(a) * v + px, vz: Math.sin(a) * v + pz, vy: up * (0.4 + Math.random() * 0.8), t: life * (0.6 + Math.random() * 0.4), size: size * (0.6 + Math.random() * 0.8), grav, r: Math.random() * 7, w: (Math.random() - 0.5) * 14 }); bits.setColorAt(i, tint.set(colours[k % colours.length])); }
    bits.instanceColor.needsUpdate = true; flying = true;
  }

  // ---------- camera: always the whole board, from the player's own end ----------
  // Steep enough that a man doesn't hide the puck in front of him. The near handles run off the screen, under the thumb.
  const cam = new THREE.PerspectiveCamera(20, 1, 10, 900), v = new THREE.Vector3();
  // On a phone that can't keep up, draw less: fewer pixels first, then simpler shadows, then none.
  const EASY = [[2, 2048, 1], [1.5, 2048, 2], [1.2, 1024, 3], [1, 0, 0]]; let easy = 0, drawn = 0; renderer.shadowMap.autoUpdate = false;
  function lighten(n) {
    n = Math.max(0, Math.min(EASY.length - 1, n)); if (n === easy) return false; easy = n; const size = EASY[n][1]; sun.castShadow = !!size; if (size && size !== sun.shadow.mapSize.x) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    drawn = 0; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, EASY[n][0])); renderer.setSize(vw, vh, false); return true;
  }
  let vw = 1, vh = 1, above = false;
  const frame = () => { const p = []; const e = above ? 7 : 4; for (const x of [-W / 2 - 1.9, W / 2 + 1.9]) for (const z of [-L / 2 - 2, L / 2 + 2]) for (const y of [-2, 3]) p.push([x, y, z]); for (const x of [-21.5, 21.5]) p.push([x, ROD_H, L / 2 + e], [x, ROD_H, -L / 2 - (above ? e : 3)]); return p; };
  function fit(inset) {
    vw = el.clientWidth || 1; vh = el.clientHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, EASY[easy][0])); renderer.setSize(vw, vh, false);
    cam.aspect = vw / vh; const pts = frame(), tilt = (above ? 89.9 : vw / vh > 0.8 ? 58 : 78) * Math.PI / 180;
    const hi = 1 - 2 * inset.top / vh, lo = -1 + 2 * inset.bottom / vh, side = 1 - 2 * inset.side / vw; let a = 60, b = 800, y0, y1;
    for (let i = 0; i < 26; i++) {
      const d = (a + b) / 2; cam.position.set(0, d * Math.sin(tilt), d * Math.cos(tilt)); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      let mx = 0; y0 = 9; y1 = -9; for (const p of pts) { v.set(...p).project(cam); mx = Math.max(mx, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      if (mx > side || y1 - y0 > hi - lo) a = d; else b = d;
    }
    cam.projectionMatrix.elements[9] -= (hi + lo) / 2 - (y0 + y1) / 2; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  const relabel = () => { ice.material.map = iceTexture(g.figs); ice.material.needsUpdate = true; };
  relabel();
  const cine = new THREE.PerspectiveCamera(30, 1, 4, 600), look = new THREE.Vector3(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let shake = 0;

  // How a man swings his stick. Only for show: the puck leaves when the rules say so. He draws back while
  // you aim or turn (further with more power), whips through as the puck goes, then settles.
  let time = 0, was = null;
  function swings(dt, aim) {
    const sent = g.shot || g.pass; if (sent && sent !== was && g.last) { const q = men[g.last.id]; q.hit = 0.3; q.force = g.shot ? 1 : 0.5; } was = sent;
    for (let i = 0; i < men.length; i++) {
      const q = men[i], f = g.figs[i]; let to = 0, rate = 14;
      if (q.hit > 0) { q.hit -= dt; const t = 0.3 - q.hit; if (t <= dt * 1.5) q.sway = Math.min(q.sway, -0.75 * q.force); to = t < 0.09 ? 0.85 * q.force : 0; rate = t < 0.09 ? 45 : 13; }
      else if (g.owner === f && f.rel) { to = f.rel.shot ? -0.95 : -0.45; rate = 38; }
      else if (g.owner === f && aim) { to = aim.kind === 'pass' ? -0.2 : -0.3 - 0.5 * (aim.power ?? 0.5); rate = 16; }
      q.sway += (to - q.sway) * (1 - Math.exp(-rate * dt));
      q.tv += (-520 * q.tilt - 17 * q.tv) * dt; q.tilt = Math.max(-0.4, Math.min(0.4, q.tilt + q.tv * dt));
    }
  }
  const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const nearest = (team, x, z) => { let b = null, bd = 1e9; for (const f of g.figs) if (f.team !== team) { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; b = f; } } return b; };
  let flash = [0, 0], hope = 0, goalEnd = 0;
  return {
    get easy() { return easy; }, lighten, get load() { return { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }; }, fit, relabel, dress, burst, setAbove(on) { above = on; ice.material.clearcoat = on ? 0.03 : 0.3; ice.material.envMapIntensity = on ? 0.1 : 0.35; /* seen from straight above, the shine would bleach the ice */ }, cutTrail() { past.length = 0; },
    shake(v) { if (!calm) shake = Math.max(shake, v); },
    jolt(f, v) { if (!calm) men[f.id].tv += v; }, // knocks him on his peg
    lunge(f) { const q = men[f.id]; q.hit = 0.3; q.force = 0.7; if (!calm) q.tv -= 7; }, // he throws himself forward
    swayOf: f => men[f.id].sway,
    wave(x, z, t, size = 1) { const w = waves[wn++ % waves.length]; w.t = 1; w.size = size; w.position.set(x, 0.1, z); w.u.base.value.copy(t < 0 ? WHITE : colourOf(t)); },
    lamp(t) { flash[t ? 1 : 0] = 2.4; },
    party(t, n = 110) { const T = kit[t], z = t ? GOAL_Z : -GOAL_Z; for (const x of [-9, 9]) burst(x, 3, z, n / 2, 26, 62, 1.1, 2.6, [T.shirt, T.trim, '#ffffff', '#ffc814'], 45); },
    screen(f) { v.set(f.x, 2, f.z).project(cam); return [(v.x + 1) / 2 * vw, (1 - v.y) / 2 * vh]; },
    // a movement on the screen, as a direction on the ice
    toIce(f, dx, dy) {
      const at = (x, z) => { v.set(x, 0, z).project(cam); return [v.x * vw / 2, -v.y * vh / 2]; };
      const o = at(f.x, f.z), a = at(f.x + 1, f.z), b = at(f.x, f.z + 1), ax = a[0] - o[0], ay = a[1] - o[1], bx = b[0] - o[0], by = b[1] - o[1], d = ax * by - ay * bx;
      return [(dx * by - dy * bx) / d, (ax * dy - ay * dx) / d];
    },
    // now: { figs: [[x, z, a, s]], puck: [x, y, z] }, live or from a replay. shot: null, { replay: goal end } or { intro: 0..1 }
    draw(dt, active, now, aim, shot) {
      const replay = !!shot?.replay, own = replay ? null : g.owner; time += dt; swings(dt, replay ? null : aim);
      for (let i = 0; i < men.length; i++) {
        const f = g.figs[i], { m, im, rod, kn, bar, sway, tilt } = men[i], [x, z, a, s] = now.figs[i], q = f.team ? -1 : 1, y = replay ? a : a + sway, lean = replay ? 0 : tilt; m.position.set(x, 0, z); m.rotation.set(lean, y, 0); im.position.set(x, 0, z); im.rotation.set(-lean, y, 0); if (f.goalie) m.scale.x = im.scale.x = SIZE * (1 + 0.25 * (f.spread || 0)); // set for a shot, he makes himself wide
        rod.position.z = q * (L / 2 + 2.2 + (1 - s / f.path.len) * 6 * (f.goalie ? 0.4 : 1)); rod.rotation.z = -(y - f.face); bar.scale.z = Math.abs(rod.position.z) - L / 2 - 1; // the rod ends inside the housing, so it can't show through the ice
        kn.emissive.copy(kn.color); kn.emissiveIntensity = active[f.team] === f ? 0.5 : 0;
      }
      const [px, py, pz] = now.puck; puck.position.set(px, 0.42 + py, pz); puckIm.position.set(px, -0.42 - py, pz);
      // Your man: an open ring when he hasn't got the puck, a filled one when he has.
      for (let t = 0; t < 2; t++) {
        const h = halo[t], f = active[t], u = h.u, rail = rails[t]; h.visible = rail.visible = !!f && !shot; if (!h.visible) { h.has = 0; h.man = null; continue; }
        const has = own === f, c = colourOf(t), win = !has && g.winning?.f === f ? Math.min(1, g.winning.k) : 0, threat = has ? Math.min(1, g.threat || 0) : 0;
        if (h.man !== f || (has && !h.had)) h.pop = 1; h.man = f; h.had = has; h.pop = calm ? 0 : ease(h.pop, 0, 11, dt); h.has = ease(h.has, has ? 1 : 0, 22, dt);
        const beat = threat > 0.35 && !calm ? 0.5 + 0.5 * Math.sin(time * (10 + 16 * threat)) : 0;
        h.position.x = f.x; h.position.z = f.z; u.R.value = 3.1 + 0.9 * h.pop + 0.25 * threat * beat; u.T.value = 0.34 + 0.1 * h.has + 0.3 * Math.max(threat, win ? 0.6 : 0); u.fill.value = 0.55 * h.has;
        u.base.value.copy(win ? WHITE : c); u.hot.value.copy(win ? c : RED); u.arc.value = win || threat;
        // The warning grows from the side the danger comes from, the win from the side of the puck.
        const o = threat ? nearest(t, px, pz) : null; u.dir.value = Math.atan2((o ? o.z : pz) - f.z, (o ? o.x : px) - f.x);
        rail.geometry = lane[f.id]; rail.material.color.copy(c); rail.material.opacity = aim && has ? 0.3 : 1; // while he aims, the dotted line matters more
      }
      // A ring round the puck finds it on the logo and in the slots: white when it is loose or yours, else in the colour of whoever has it.
      spot.position.set(px, 0.1, pz); spot.visible = !shot && g.phase !== 'goal' && py < 3; spot.u.base.value.copy(own && active[own.team] !== own ? colourOf(own.team) : WHITE);
      for (const w of waves) { w.visible = w.t > 0 && !replay; if (w.t > 0) { w.t -= dt * 3; const k = 1 - Math.max(0, w.t); w.u.R.value = (calm ? 3.6 : 2 + 5 * (1 - (1 - k) ** 3)) * w.size; w.u.T.value = 0.5 * (1 - k) + 0.05; w.u.alpha.value = 1 - k * k; } }
      // Is a shot on? Then the goal he shoots at lights up.
      const mine = own && active[own.team] === own && !shot ? own : null, odds = mine && g.chance ? g.chance(mine) : 0, want = mine && aim?.kind === 'shot' ? 1 : Math.max(0, Math.min(1, (odds - 0.55) / 0.3)); hope = ease(hope, want, 9, dt);
      if (mine) goalEnd = mine.team; const lit = hope * (calm ? 0.8 : 0.8 + 0.2 * Math.sin(time * 7)); frames.forEach((q, i) => { q.emissive.copy(YOU); q.emissiveIntensity = i === goalEnd ? lit * 1.1 : 0; });
      glow.visible = lit > 0.02 && !shot; glow.position.set(0, 0.04, goalEnd ? GOAL_Z : -GOAL_Z); glow.material.uniforms.k.value = lit * 0.85;
      // trail
      if (dt > 0) { const l = past[0]; if (l && Math.hypot(l[0] - px, l[1] - pz) > 14) past.length = 0; const q = past.length === TR ? past.pop() : [0, 0]; q[0] = px; q[1] = pz; past.unshift(q); }
      tail.visible = past.length > 1;
      if (tail.visible) for (let i = 0, e = past.length - 1; i < TR; i++) {
        const p = past[Math.min(i, e)], n = past[Math.min(i + 1, e)], o = past[Math.max(0, Math.min(i, e) - 1)]; let dx = o[0] - n[0], dz = o[1] - n[1]; const d = Math.hypot(dx, dz), k = 1 - i / (TR - 1), w = 0.95 * k, hot = Math.min(1, Math.max(0, d - 1.5) / 3), j = i * 6; dx /= d || 1; dz /= d || 1;
        tp[j] = p[0] - dz * w; tp[j + 1] = tp[j + 4] = 0.12; tp[j + 2] = p[1] + dx * w; tp[j + 3] = p[0] + dz * w; tp[j + 5] = p[1] - dx * w;
        for (let c = i * 8; c < i * 8 + 8; c += 4) { tc[c] = 0.2 + 0.8 * hot; tc[c + 1] = 0.34 - 0.1 * hot; tc[c + 2] = 0.6 - 0.58 * hot; tc[c + 3] = Math.min(0.6, d * 0.2) * k; }
      }
      trail.attributes.position.needsUpdate = trail.attributes.color.needsUpdate = true;
      // aim: more power gives bigger, hotter dots that run faster
      dots.visible = !!aim; mark.visible = pin.visible = !!aim && aim.kind !== 'clear';
      if (aim) {
        const pw = Math.max(0, Math.min(1, aim.power ?? 0.5)), pass = aim.kind === 'pass', dx = aim.x - px, dz = aim.z - pz, l = Math.hypot(dx, dz) || 1, gap = 2.3, from = 2.4 + (calm ? 0 : time * (6 + 18 * pw) % gap), end = l - (pass ? 4 : 0.5); let n = 0;
        tint.copy(YOU).lerp(HOT, 0.35 + 0.65 * pw); dots.material.color.copy(tint); dummy.rotation.set(0, 0, 0);
        for (let d = from; d < end && n < 48; d += gap) { dummy.position.set(px + dx / l * d, 0.16, pz + dz / l * d); dummy.scale.setScalar((1.15 + 0.85 * pw) * Math.min(1, (d - 1.8) / 2, (end - d) / 1.5 + 0.3)); dummy.updateMatrix(); dots.setMatrixAt(n++, dummy.matrix); }
        dots.count = n; dots.instanceMatrix.needsUpdate = true;
        const tx = pass && aim.to ? aim.to.x : aim.x, tz = pass && aim.to ? aim.to.z : aim.z, bob = calm ? 0 : Math.abs(Math.sin(time * 5)) * 0.9;
        mark.position.set(tx, 0.15, tz); mark.u.R.value = pass ? 3.5 : 1.7; mark.u.base.value.copy(tint); mark.u.fill.value = pass ? 0.35 : 0.8;
        pin.position.set(tx, (pass ? 8.4 : 4.8) + bob, tz); pin.quaternion.copy(cam.quaternion); pin.material.color.copy(tint);
      }
      // bits
      bits.visible = flying;
      if (flying) { flying = false; for (let i = 0; i < NB; i++) { const b = bit[i]; if (b.t > 0) { flying = true; b.t -= dt; b.vy -= b.grav * dt; b.x += b.vx * dt; b.y = Math.max(0.1, b.y + b.vy * dt); b.z += b.vz * dt; if (b.y <= 0.1) { b.vx *= 0.9; b.vz *= 0.9; b.w *= 0.9; } b.r += b.w * dt; dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(b.r, b.r * 0.7, b.r * 1.3); dummy.scale.setScalar(b.size * Math.min(1, b.t * 4)); } else dummy.scale.setScalar(0); dummy.updateMatrix(); bits.setMatrixAt(i, dummy.matrix); }
      bits.instanceMatrix.needsUpdate = true; }
      lamps.forEach((l, i) => { flash[i] = Math.max(0, flash[i] - dt); l.emissiveIntensity = flash[i] > 0 ? 2.5 + 2 * Math.sin(flash[i] * 26) : 0; });
      let use = cam;
      if (shot) {
        use = cine; cine.aspect = vw / vh; let lift = 0;
        if (shot.replay) { const e = shot.replay; cine.fov = vw < vh ? 56 : 34; cine.position.set(shot.side * 17, 21, e * (GOAL_Z - 36)); v.set(px * 0.5, 1.5, e * (GOAL_Z - 5) * 0.65 + pz * 0.35); if (!shot.k) look.copy(v); look.lerp(v, Math.min(1, dt * 6)); shot.k = 1; cine.lookAt(look); }
        else { const k = 1 - (1 - shot.intro) ** 3; cine.fov = cam.fov + 18 * (1 - k); v.set(26, 13, 44); cine.position.copy(v).lerp(cam.position, k); v.set(0, 0, -6 * (1 - k)); cine.lookAt(v); lift = cam.projectionMatrix.elements[9] * k; }
        cine.updateProjectionMatrix(); cine.projectionMatrix.elements[9] += lift; cine.projectionMatrixInverse.copy(cine.projectionMatrix).invert();
      }
      shake = Math.max(0, shake - dt * 2.6); const sx = shake * shake * (Math.random() - 0.5) * 2.4, sz = shake * shake * (Math.random() - 0.5) * 2.4; use.position.x += sx; use.position.z += sz;
      if (EASY[easy][2] && drawn++ % EASY[easy][2] === 0) renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, use); use.position.x -= sx; use.position.z -= sz;
    },
  };
}
