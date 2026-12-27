// Everything you see: board, rods, moulded players, light and camera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SIZE, W, L, CORNER, GOAL_Z, GOAL_HALF, GOAL_DEPTH, PUCK_R } from './sim.js';
import { dark } from './teams.js';
import { SKATER, GOALIE, PAINTS } from './figures.js';

const NUMBERS = [[1, 4, 7, 21, 13, 10], [30, 5, 3, 19, 8, 27]];
const ROD_X = [-1.6, -12.2, 7.6, 3.4, -20, 16.2];
const ROD_H = -1.1;
const SLOT = 0.42, DEEP = 1.9; // half the width of a slot, and how far down it goes

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// A normal map from a drawing of heights (light is high): the light then catches scratches and grain that aren't really there.
function normals(c, strength) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data, out = canvas(w, h, () => {}), x2 = out.getContext('2d'), img = x2.createImageData(w, h), d = img.data, H = (x, y) => src[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (H(x - 1, y) - H(x + 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4; d[i] = 127.5 + 127.5 * dx / l; d[i + 1] = 127.5 + 127.5 * dy / l; d[i + 2] = 127.5 + 127.5 / l; d[i + 3] = 255; }
  x2.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(out); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const scratches = () => normals(canvas(512, 512, (c, w, h) => { // skate marks: long, thin, slightly bent, in every direction
  c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 210; i++) {
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 7, l = 40 + Math.random() * 190, b = (Math.random() - 0.5) * 60, deep = Math.random();
    c.strokeStyle = `rgba(${deep > 0.8 ? '255,255,255' : '0,0,0'},${0.12 + 0.4 * deep * deep})`; c.lineWidth = 0.7 + Math.random() * 0.9;
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { c.beginPath(); c.moveTo(x + ox, y + oy); c.quadraticCurveTo(x + ox + Math.cos(a) * l / 2 - Math.sin(a) * b, y + oy + Math.sin(a) * l / 2 + Math.cos(a) * b, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); c.stroke(); }
  }
}), 1.6);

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
    c.fillStyle = '#f7f9fa'; c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2); c.scale(k, k);
    const line = (z, t, col) => { c.fillStyle = col; c.fillRect(-W / 2, z - t / 2, W, t); };
    const disc = (x, z, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); };
    const circ = (x, z, r, col, t = 0.32) => { c.strokeStyle = col; c.lineWidth = t; c.beginPath(); c.arc(x, z, r, 0, 7); c.stroke(); };
    const bar = (x, z, w, h, col) => { c.fillStyle = col; c.fillRect(x - w / 2, z - h / 2, w, h); };
    const red = '#c4101f', blue = '#12318c';
    for (const s of [-1, 1]) {
      // The big grey half circle in front of the goal, with a fine dotted screen as in print
      const area = () => { c.beginPath(); c.arc(0, s * GOAL_Z, 11.6, s > 0 ? Math.PI : 0, s > 0 ? 0 : Math.PI); c.closePath(); };
      c.save(); area(); c.fillStyle = '#98a1ac'; c.fill(); c.clip(); c.fillStyle = 'rgba(255,255,255,.3)';
      for (let x = -11.7, i = 0; x < 11.8; x += 0.3, i++) for (let z = (i % 2) * 0.15; z < 11.8; z += 0.3) c.fillRect(x, s * (GOAL_Z - z) - 0.05, 0.1, 0.1);
      c.restore(); area(); c.strokeStyle = red; c.lineWidth = 0.32; c.stroke();
      line(s * GOAL_Z, 0.32, red); line(s * 10.5, 0.75, blue);
      for (const x of [-13.6, 13.6]) {
        const z = s * 21.6; circ(x, z, 5.4, red); disc(x, z, 0.62, red); disc(x, s * 7.4, 0.5, red);
        for (const a of [-1, 1]) { // the face-off marks: a short T on each side of the spot, and two ticks outside the ring
          bar(x, z + a * 1.75, 0.16, 0.8, red); bar(x, z + a * 1.35, 1.5, 0.16, red);
          for (const b of [-0.6, 0.6]) bar(x + a * 5.85, z + b, 0.8, 0.16, red);
        }
      }
    }
    line(0, 0.8, red); circ(0, 0, 5.4, blue); disc(0, 0, 0.45, blue); circ(-W / 2, 0, 3.6, red);
    // The slots the players run in
    c.lineCap = c.lineJoin = 'round';
    for (const [t, col] of [[SLOT * 2 + 0.5, 'rgba(150,166,176,.28)'], [SLOT * 2 + 0.22, '#c6d0d5']]) for (const f of figs) { // only the worn edge: the slot itself is cut out
      c.strokeStyle = col; c.lineWidth = t; c.beginPath(); f.path.pts.forEach(([x, z], i) => i ? c.lineTo(x, z) : c.moveTo(x, z)); c.stroke();
    }
    // Where light has a hard time getting in: along the foot of the boards, beside the slots, and in and round the nets
    c.strokeStyle = 'rgba(38,58,78,.05)'; const rim = outline(0.2, 10); for (const t of [0.7, 1.3, 2, 2.9, 4, 5.4]) { c.lineWidth = t; c.beginPath(); rim.forEach(([x, z], i) => i ? c.lineTo(x, z) : c.moveTo(x, z)); c.closePath(); c.stroke(); }
    for (const t of [1.5, 2.1]) for (const f of figs) { c.strokeStyle = 'rgba(38,58,78,.05)'; c.lineWidth = t; c.beginPath(); f.path.pts.forEach(([x, z], i) => i ? c.lineTo(x, z) : c.moveTo(x, z)); c.stroke(); }
    for (const s of [-1, 1]) {
      const z0 = s * GOAL_Z, back = s * (GOAL_Z + GOAL_DEPTH), net = grow => { c.beginPath(); c.moveTo(-GOAL_HALF - grow, z0 - s * grow * 0.3); c.lineTo(-GOAL_HALF - grow, z0 + s * 1.6); c.quadraticCurveTo(-GOAL_HALF - grow, back + s * grow, -GOAL_HALF * 0.55, back + s * grow); c.lineTo(GOAL_HALF * 0.55, back + s * grow); c.quadraticCurveTo(GOAL_HALF + grow, back + s * grow, GOAL_HALF + grow, z0 + s * 1.6); c.lineTo(GOAL_HALF + grow, z0 - s * grow * 0.3); c.closePath(); };
      c.fillStyle = 'rgba(30,44,62,.075)'; for (const grow of [1.5, 1.1, 0.7, 0.35, 0.05, -0.5, -1.1]) { net(grow); c.fill(); }
      for (const x of [-GOAL_HALF, GOAL_HALF]) for (const q of [1, 0.7, 0.45]) { c.fillStyle = 'rgba(30,44,62,.14)'; c.beginPath(); c.arc(x, z0, q, 0, 7); c.fill(); }
    }
    // Years of scuffs
    c.lineWidth = 0.05; c.strokeStyle = 'rgba(90,110,125,.16)';
    for (let i = 0; i < 260; i++) { const x = (Math.random() - 0.5) * W, z = (Math.random() - 0.5) * L, a = Math.random() * 7, r = 2 + Math.random() * 6; c.beginPath(); c.arc(x, z, r, a, a + 0.6); c.stroke(); }
  }));
}

// ---------- the painted players, sculpted in sculpt/sculpt.py ----------
const raw = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer, attr = (A, b, n, norm) => new THREE.BufferAttribute(new A(raw(b)), n, norm);
function solid(d) { // positions and normals are the same for every man, only the paint differs
  const p = Float32Array.from(new Int16Array(raw(d.p)), v => v / 4000), g = { position: new THREE.BufferAttribute(p, 3), normal: attr(Int8Array, d.n, 3, true), index: attr(Uint16Array, d.i, 1) };
  if (d.c) { g.paint = new Uint8Array(raw(d.c)); g.open = new Uint8Array(raw(d.o)); } if (d.u) g.uv = attr(Float32Array, d.u, 2); return g;
}
const shell = s => { const g = new THREE.BufferGeometry(); g.setIndex(s.index); g.setAttribute('position', s.position); g.setAttribute('normal', s.normal); if (s.uv) g.setAttribute('uv', s.uv); return g; };
const FIGS = [SKATER, GOALIE].map(q => ({ full: solid(q.full), coarse: solid(q.coarse), marks: solid(q.marks) }));
const SKINS = ['#eeb491', '#eab08b', '#a9704c', '#f0bb99', '#e6a982', '#c78d64', '#efb794', '#7d5139', '#ecb08c', '#e8ad88', '#f1bf9f', '#d69d74'];
function painted(s, T, id) { // moulded in the team's two colours, a bare face and a steel stick
  const gear = T.pants === T.shirt ? T.trim : T.pants; // always two colours
  const C = { shirt: T.shirt, trim: T.trim, pants: T.pants, helmet: T.helmet, skin: SKINS[id], steel: '#c3cbd1', glove: gear, boots: gear, wood: '#e3a878', vent: '#0b0d10' };
  const col = PAINTS.map(n => new THREE.Color(C[n])), a = new Float32Array(s.paint.length * 3); for (let i = 0; i < s.paint.length; i++) { const c = col[s.paint[i]], o = 0.36 + 0.64 * s.open[i] / 255; a[i * 3] = c.r * o; a[i * 3 + 1] = c.g * o; a[i * 3 + 2] = c.b * o; }
  const g = shell(s); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const at = PAINTS.indexOf('steel'); g.setAttribute('metal', new THREE.BufferAttribute(Float32Array.from(s.paint, k => k === at ? 1 : 0), 1)); return g;
}
// The print on the back: country and number.
const marksTexture = (n, T) => texture(canvas(256, 256, c => {
  c.fillStyle = dark(T.shirt) ? '#f4f3ee' : '#14181d'; c.textAlign = 'center'; c.textBaseline = 'middle'; const font = px => { c.font = `800 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`; };
  font(44); c.fillText(T.name.toUpperCase(), 128, 30, 200); font(232); c.fillText(n, 128, 152, 226);
}));

// The light: an ice arena at night. A dark hall, two long rows of lamps under the roof, the big screen in the middle, dim stands with
// a lit strip of boards, and white ice below. It is never seen itself, only mirrored in whatever shines. Lamps are far brighter than white.
function arena() {
  const s = new THREE.Scene(), box = (w, h, d, x, y, z, r, g = r, b = r, back = false) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, g, b), side: back ? THREE.BackSide : THREE.FrontSide })); m.position.set(x, y, z); s.add(m); return m; };
  box(76, 30, 110, 0, 9, 0, 0.1, 0.115, 0.14, true); // the hall
  box(70, 0.5, 100, 0, -5.5, 0, 0.75, 0.8, 0.86); // ice
  for (const x of [-1, 1]) {
    for (let i = 0; i < 13; i++) box(6.4, 0.3, 1.5, x * 11.5, 21, -48 + i * 8, 40, 42, 46); // the rows of lamps
    for (let i = 0; i < 6; i++) box(0.9, 0.9, 100, x * (4 + i * 6.4), 22.8, 0, 0.2, 0.22, 0.25); // roof beams
    box(0.5, 1.3, 96, x * 36, 4, 0, 2.2, 2.4, 2.8); box(0.5, 9, 100, x * 37, 10, 0, 0.16, 0.17, 0.22); // the lit boards along the stands, and the stands
  }
  for (const z of [-1, 1]) { box(60, 1.3, 0.5, 0, 4, z * 53, 2.2, 2.4, 2.8); }
  box(9, 5, 9, 0, 17, 0, 2.6, 3.1, 3.9); box(9.4, 1, 9.4, 0, 14.2, 0, 0.05); // the big screen
  return s;
}

// Round the game: a dark floor, stands rising into the dark, and a dim crowd. All of it unlit and without shadows, so that the ice is what you see.
function stands(scene) {
  const ROWS = 17, DEPTH = 4.1, RISE = 2.5, FOOT = -13, first = 13, basic = o => new THREE.MeshBasicMaterial(o), pos = [], col = [], ix = [], tint = new THREE.Color();
  // How far out along the ends the stands begin is more than along the sides: the rods need the room.
  const oval = grow => { const p = [], r = CORNER + grow, cx = W / 2 - CORNER, cz = L / 2 - CORNER + 13; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 8; i++) { const a = (a0 + i / 8) * Math.PI / 2; p.push([sx * cx + r * Math.cos(a), sz * cz + r * Math.sin(a)]); } return p; };
  const loop = (grow, y, shade) => { const at = pos.length / 3; for (const [x, z] of oval(grow)) { pos.push(x, y, z); col.push(0.36 * shade, 0.44 * shade, 0.62 * shade); } return at; };
  const sew = (a, b) => { for (let i = 0; i < 36; i++) { const j = (i + 1) % 36; ix.push(a + i, b + i, a + j, a + j, b + i, b + j); } };
  const glow = k => 0.075 * (1 - k / (ROWS + 1)) ** 1.3; // less and less light the higher up
  for (let k = 0; k < 5; k++) sew(loop(-13.5 + k * (first + 13.5) / 5, FOOT, 0.075 * (1 - k / 5) ** 1.5 + 0.012), loop(-13.5 + (k + 1) * (first + 13.5) / 5, FOOT, 0.075 * (1 - (k + 1) / 5) ** 1.5 + 0.012)); // light from the ice spills a little on the floor
  for (let k = 0; k < ROWS; k++) { const g0 = first + k * DEPTH, y = FOOT + (k + 1) * RISE; sew(loop(g0, y - RISE, glow(k) * 0.5), loop(g0, y, glow(k) * 1.5)); sew(loop(g0, y, glow(k)), loop(g0 + DEPTH, y, glow(k) * 0.35)); }
  sew(loop(first + ROWS * DEPTH, FOOT + ROWS * RISE, 0.01), loop(first + 260, FOOT + ROWS * RISE + 120, 0));
  const bowl = new THREE.BufferGeometry(); bowl.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bowl.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bowl.setIndex(ix); scene.add(new THREE.Mesh(bowl, basic({ vertexColors: true, side: THREE.DoubleSide })));
  // The crowd: everyone is two rounded shapes, a body and a head, leaning back so that they show from above as well
  const ball = new THREE.CanvasTexture(canvas(32, 32, c => { c.fillStyle = '#fff'; c.beginPath(); c.arc(16, 16, 15, 0, 7); c.fill(); })), blob = new THREE.CanvasTexture(canvas(32, 32, c => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(1, 32); c.quadraticCurveTo(0, 7, 10, 3); c.quadraticCurveTo(16, 0, 22, 3); c.quadraticCurveTo(32, 7, 31, 32); c.closePath(); c.fill(); })), WEAR = ['#26406e', '#c9a21c', '#7d8794', '#a22a2e', '#1f2a3a', '#cfd4d9', '#33415a', '#4a5666', '#2c3542', '#8a6a3c'], FACE = ['#d8a988', '#a9785a', '#e3b698', '#74503a', '#3a2c22', '#b98f5c'];
  const list = [[], []], put = (x, y, z, turn, w, h, c, k, round = 0) => list[round].push([x, y, z, turn, w, h, c, k]), rnd = Math.random;
  for (let k = 0; k < ROWS; k++) {
    const p = oval(first + (k + 0.45) * DEPTH), y = FOOT + (k + 1) * RISE, light = 0.17 * (1 - k / (ROWS + 2)) ** 1.5; let run = 0, next = rnd() * 3;
    for (let i = 0; i < 36; i++) {
      const [ax, az] = p[i], [bx, bz] = p[(i + 1) % 36], l = Math.hypot(bx - ax, bz - az), turn = Math.atan2(-(bz - az), bx - ax);
      for (; next < run + l; next += 2.55) { const t = (next - run) / l, x = ax + (bx - ax) * t, z = az + (bz - az) * t, stair = i % 9 === 8 && Math.abs(next - run - l / 2) < 3 || i % 9 === 4 && Math.abs(next - run - l / 2) < 2.4;
        if (stair) { put(x, y + 0.15, z, turn, 2.5, 0.5, '#c8b48a', light * 0.6); continue; }
        if (rnd() < 0.13) { put(x, y + 0.6, z, turn, 1.8, 1.6, '#2a3240', light * 0.8); continue; } // an empty seat
        const w = 2.1 + rnd() * 0.4, sway = (rnd() - 0.5) * 0.5; put(x + sway, y + 1.1 + rnd() * 0.3, z, turn, w, 2.4, WEAR[rnd() * WEAR.length | 0], light * (0.7 + rnd() * 0.5)); { const tall = rnd() * 0.3, hair = rnd() < 0.6; put(x + sway, y + 2.62 + tall, z, turn, 1.12, 1.28, FACE[rnd() * FACE.length | 0], light * (0.75 + rnd() * 0.5), 1); if (hair) put(x + sway, y + 2.95 + tall, z, turn, 1.2, 0.8, ['#1a1410', '#3a2a1c', '#6b5030', '#26406e', '#c9a21c', '#15181d'][rnd() * 6 | 0], light, 1); }
        if (rnd() < 0.022) put(x + 0.6, y + 1.8, z, turn, 0.4, 0.5, '#bcd8ff', 0.6); } // a phone
      run += l; } }
  const at = new THREE.Object3D(); at.rotation.order = 'YXZ';
  list.forEach((all, round) => {
    const crowd = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0, round * 0.12), basic({ map: round ? ball : blob, alphaTest: 0.5, side: THREE.DoubleSide }), all.length);
    all.forEach(([x, y, z, turn, w, h, c, k], i) => { at.position.set(x, y, z); at.rotation.set(-0.6, turn, 0); at.scale.set(w, h, 1); at.updateMatrix(); crowd.setMatrixAt(i, at.matrix); crowd.setColorAt(i, tint.set(c).multiplyScalar(k)); });
    crowd.frustumCulled = false; scene.add(crowd);
  });
}

export function createView(el, g) {
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, stencil: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#030406');
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(arena(), 0.012, 0.1, 200).texture; scene.environmentIntensity = 0.62;
  const sun = new THREE.DirectionalLight('#f3f6ff', 1.75); sun.position.set(-34, 74, -26); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 170 }); scene.add(sun);
  const add = (geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
  const std = (color, roughness = 0.5, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });

  // The slots are real holes. Their openings are marked in the stencil first; then the ice and everything mirrored in it
  // stay out of them, and what is down there shows only through them.
  const outside = m => Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc }), inside = m => Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc });
  { const lids = [], cuts = [], tone = (q, c) => { const k = new THREE.Color(c), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); return q; };
    for (const f of g.figs) {
      const p = f.path.pts, side = k => p.map(([x, z], i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - (b[1] - a[1]) / l * k, z + (b[0] - a[0]) / l * k]; });
      const cap = (q, r) => { const l = Math.hypot(q[0] - r[0], q[1] - r[1]), a0 = Math.atan2((q[1] - r[1]) / l, (q[0] - r[0]) / l); return [-60, -30, 0, 30, 60].map(d => { const a = a0 - d * Math.PI / 180; return [q[0] + Math.cos(a) * SLOT, q[1] + Math.sin(a) * SLOT]; }); };
      const o = [...side(SLOT), ...cap(p.at(-1), p.at(-2)), ...side(-SLOT).reverse(), ...cap(p[0], p[1])], flat = new THREE.ShapeGeometry(shapeOf(o)).rotateX(-Math.PI / 2); lids.push(flat); cuts.push(tone(flat.clone().translate(0, -DEEP, 0).toNonIndexed(), '#0b0e11'));
      const area = o.reduce((s, [x, z], i) => { const [a, b] = o[(i + 1) % o.length]; return s + x * b - a * z; }, 0), turn = area > 0 ? 1 : -1;
      for (const [y0, y1, c] of [[0.02, -0.42, '#e4eaed'], [-0.42, -DEEP, '#20272d']]) { // the board is a white sheet, with a dark tray under it
        const pos = [], nor = []; o.forEach(([x, z], i) => { const [a, b] = o[(i + 1) % o.length], l = Math.hypot(a - x, b - z) || 1, n = [-(b - z) / l * turn, 0, (a - x) / l * turn]; pos.push(x, y0, z, a, y0, b, a, y1, b, x, y0, z, a, y1, b, x, y1, z); for (let k = 0; k < 6; k++) nor.push(...n); });
        const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); cuts.push(tone(q, c));
      }
    }
    const lid = new THREE.Mesh(mergeGeometries(lids).translate(0, 0.02, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp })); lid.renderOrder = -10; scene.add(lid);
    add(mergeGeometries(cuts), inside(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: 0.3, side: THREE.DoubleSide })), 0, 0, 0, false); }

  // Table, housing and boards
  stands(scene);
  add(ring(0.1, 2.2, 5.9), std('#14181d', 0.42), 0, -6.5, 0);
  // Under the see-through ice there is a white floor, with everything mirrored above it: that is the reflection.
  const under = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(outline(0.6)), 1).rotateX(-Math.PI / 2), outside(new THREE.MeshBasicMaterial({ color: '#dfe8ee' }))); under.position.y = -6.9; scene.add(under);
  const iceGeo = new THREE.ShapeGeometry(shapeOf(outline(0.1)), 1); iceGeo.rotateX(-Math.PI / 2);
  { const p = iceGeo.attributes.position, uv = iceGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, 0.5 - p.getZ(i) / L); }
  const worn = scratches(), ice = add(iceGeo, outside(new THREE.MeshPhysicalMaterial({ normalMap: worn, normalScale: new THREE.Vector2(0.55, 0.55), clearcoatNormalMap: worn, clearcoatNormalScale: new THREE.Vector2(0.14, 0.14), roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.07, envMapIntensity: 0.62, transparent: true, opacity: 0.84 })), 0, 0.02, 0, false); ice.renderOrder = -2;
  worn.repeat.set(2.4, 4.5);
  add(ring(0, 1.5, 2.3), std('#f5f6f4', 0.35), 0, -0.3, 0); add(ring(-0.12, 0.3, 0.55), std('#f6c500', 0.4), 0, 0, 0, false);
  add(ring(-0.05, 1.7, 0.32), std('#b3121f', 0.45, 0, { envMapIntensity: 0.25 }), 0, 2, 0);
  // Clear plastic round both ends, leaning out a little and sloping away along the sides
  const glassM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec3 n, e; varying vec2 u; void main() { u = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec3 n, e; varying vec2 u; void main() {
      float f = 1.0 - abs(dot(normalize(n), normalize(e))), rim = pow(f, 2.5), s = u.x * 0.32 + u.y * 0.55;
      float shine = smoothstep(0.42, 0.5, fract(s)) * smoothstep(0.62, 0.52, fract(s)) + 0.6 * smoothstep(0.7, 0.73, fract(s)) * smoothstep(0.78, 0.75, fract(s)), edge = smoothstep(0.93, 1.0, u.y);
      gl_FragColor = vec4(mix(vec3(0.74, 0.87, 0.97), vec3(1.0), 0.5 * shine + edge), 0.17 + 0.34 * rim + 0.15 * shine * (0.4 + u.y) + 0.5 * edge);
      #include <colorspace_fragment>
    }` });
  for (const s of [-1, 1]) {
    const TALL = 4.8, ROWS = 6, r = CORNER + 0.12, cx = W / 2 - CORNER, cz = L / 2 - CORNER, p = []; // from one side, round the end, to the other
    for (let i = 0; i <= 8; i++) p.push([W / 2 + 0.12, cz - 13 * (1 - i / 8), 1, 0]); for (let i = 1; i <= 14; i++) { const a = Math.PI / 2 * i / 14; p.push([cx + r * Math.cos(a), cz + r * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    const all = [...p, ...p.slice().reverse().map(([x, z, a, b]) => [-x, z, -a, b])], pos = [], uv = [], ix = [], top = []; let run = 0;
    all.forEach(([x, z, a, b], i) => {
      if (i) run += Math.hypot(x - all[i - 1][0], z - all[i - 1][1]); const k = Math.min(1, (z - cz + 13) / 13), h = TALL * k * k * (3 - 2 * k) + 0.02;
      for (let j = 0; j <= ROWS; j++) { const t = j / ROWS, o = 1.5 * t * t * h / TALL; pos.push(x + a * o, 2.25 + h * t, (z + b * o) * s); uv.push(run / 10, t); if (i && j) { const q = i * (ROWS + 1) + j; ix.push(q, q - 1, q - ROWS - 2, q, q - ROWS - 2, q - ROWS - 1); } }
      top.push(new THREE.Vector3(...pos.slice(-3)));
    });
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); const m = new THREE.Mesh(q, glassM); m.renderOrder = 4; scene.add(m);
    const lip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(top), 90, 0.1, 6), new THREE.MeshStandardMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.75, roughness: 0.15, depthWrite: false })); lip.renderOrder = 5; scene.add(lip);
    const foot = [5, 10, 15, 20].flatMap(i => [i, all.length - 1 - i]).map(i => { const [x, z, a, b] = all[i]; return new THREE.BoxGeometry(0.34, 0.75, 1.5).rotateY(Math.atan2(-b * s, a) ).translate(x + a * 0.2, 2.6, (z + b * 0.2) * s); }); add(mergeGeometries(foot), std('#f1f3f2', 0.4)); // holders
  }

  // Goals
  // Moulded in one piece: a round front frame, and behind it a lattice that bulges out in two rounds
  const lamps = [], frames = [], cage = (() => {
    const H = 4.5, D = GOAL_DEPTH, parts = [], P3 = (x, y, z) => new THREE.Vector3(x, y, z), line = (pts, r, n = pts.length * 2, k = 6) => parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, k));
    const low = u => D * (1 - Math.abs(u) ** 4) ** 0.5, high = u => { const a = Math.abs(u); return D * (a > 0.5 ? 0.7 * Math.sin(Math.PI * a) ** 0.55 : 0.7 - 0.24 * (1 + Math.cos(2 * Math.PI * a)) / 2); };
    const at = (u, t) => P3(u * GOAL_HALF, 0.12 + (H - 0.12) * t, low(u) * (1 - t) + high(u) * t + 0.22 * Math.sin(Math.PI * t) * Math.min(1, 4 * (1 - Math.abs(u)))), across = Array.from({ length: 33 }, (_, i) => Math.sin((i / 32 - 0.5) * Math.PI)), ribs = Array.from({ length: 13 }, (_, i) => Math.sin(((i + 1) / 14 - 0.5) * Math.PI) );
    for (const x of [-1, 1]) line([P3(x * GOAL_HALF, 0, 0), P3(x * GOAL_HALF, H, 0)], 0.27, 1, 12); line([P3(-GOAL_HALF, H, 0), P3(GOAL_HALF, H, 0)], 0.27, 1, 12); // the frame
    for (const x of [-1, 1]) parts.push(new THREE.SphereGeometry(0.27, 12, 8).translate(x * GOAL_HALF, H, 0));
    line(across.map(u => at(u, 0)), 0.2, 48, 8); line(across.map(u => at(u, 1)), 0.17, 48, 8); for (const t of [0.2, 0.4, 0.6, 0.8]) line(across.map(u => at(u, t)), 0.085, 40, 5);
    for (const u of ribs) { line([0, 0.33, 0.66, 1].map(t => at(u, t)), 0.085, 6, 5); line([P3(u * GOAL_HALF, H, 0), at(u, 1)], 0.085, 1, 5); }
    line(across.slice(2, -2).map(u => P3(u * GOAL_HALF, H, high(u) * 0.5)), 0.085, 40, 5); return mergeGeometries(parts);
  })();
  for (const s of [-1, 1]) {
    const grp = new THREE.Group(), redM = new THREE.MeshPhysicalMaterial({ color: '#d5121f', roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.1 }), pipe = new THREE.Mesh(cage, redM); pipe.castShadow = pipe.receiveShadow = true; grp.add(pipe); frames.push(redM);
    grp.position.z = s * GOAL_Z; grp.rotation.y = s < 0 ? Math.PI : 0; scene.add(grp);
    const im = new THREE.Mesh(cage, outside(new THREE.MeshBasicMaterial({ color: '#c0424b' }))); im.position.copy(grp.position); im.rotation.copy(grp.rotation); im.scale.y = -1; scene.add(im);
    const lm = std('#7a0f16', 0.25, 0, { emissive: '#ff1a1a', emissiveIntensity: 0 });
    add(new THREE.SphereGeometry(0.85, 20, 12, 0, 7, 0, Math.PI / 2), lm, 0, 2.3, s * (L / 2 + 1.35)); lamps.push(lm);
  }

  // Rods, handles and players
  const steel = std('#d5dadd', 0.22, 1), rodG = new THREE.CylinderGeometry(0.3, 0.3, 1, 12); rodG.rotateX(Math.PI / 2); rodG.translate(0, 0, -0.5);
  const gripG = (() => { // ribbed rubber handle
    const pr = [[0, 0], [1.05, 0], [1.25, 0.3]]; for (let i = 0; i < 6; i++) pr.push([1.25, 0.5 + i], [1.05, 0.75 + i], [1.05, 1.05 + i], [1.25, 1.3 + i]); pr.push([1.25, 6.9], [0.9, 7.4], [0, 7.4]);
    const q = new THREE.LatheGeometry(pr.map(([x, y]) => new THREE.Vector2(x, y)), 20); q.rotateX(Math.PI / 2); return q;
  })();
  const markG = new THREE.BoxGeometry(0.36, 0.2, 6); markG.translate(0, 1.25, 3.6);
  const plastic = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.85, clearcoatRoughness: 0.12 }), mirror = outside(new THREE.MeshBasicMaterial({ vertexColors: true, color: '#b9c4cc' })), pegM = inside(std('#aeb6bc', 0.3, 0.9)), pegG = new THREE.CylinderGeometry(0.24, 0.24, DEEP, 10).translate(0, -DEEP / 2, 0), none = new THREE.BufferGeometry();
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const edgeLight = { value: 1 }; // a pale line of light where a man curves away from you: it lifts dark shirts off the dark slots
  plastic.onBeforeCompile = s => { s.uniforms.edgeLight = edgeLight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float metal; varying float vMetal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMetal; uniform float edgeLight;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.85 * vMetal; roughnessFactor = mix(roughnessFactor, 0.3, vMetal);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float away = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), dim = 1.0 - 0.75 * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); totalEmissiveRadiance += vec3(0.72, 0.86, 1.0) * edgeLight * 0.45 * dim * away * away * away; }'); };
  const men = g.figs.map(f => {
    const m = add(none, plastic), im = new THREE.Mesh(none, mirror); m.scale.setScalar(SIZE); im.scale.set(SIZE, -SIZE, SIZE); scene.add(im); m.rotation.order = im.rotation.order = 'YXZ';
    const F = FIGS[f.goalie ? 1 : 0], no = new THREE.Mesh(shell(F.marks), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); no.receiveShadow = true; m.add(no);
    m.add(new THREE.Mesh(pegG, pegM)); // the peg he turns on, down in the slot
    const sh = new THREE.Mesh(none, ghost); sh.castShadow = true; m.castShadow = false; m.add(sh); // a simpler twin throws the shadow
    const s = f.team ? -1 : 1, rod = new THREE.Group(), kn = std('#fff', 0.65), mk = std('#fff', 0.5), grip = new THREE.Mesh(gripG, kn), bar = new THREE.Mesh(rodG, steel), mark = new THREE.Mesh(markG, mk);
    for (const q of [grip, bar]) q.castShadow = true; rod.add(grip, bar, mark); rod.position.set(ROD_X[f.i] * s, ROD_H, 0); rod.rotation.order = 'YXZ'; rod.rotation.y = f.team ? Math.PI : 0; scene.add(rod);
    add(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 16).rotateX(Math.PI / 2), std('#5b6269', 0.35, 0.8), ROD_X[f.i] * s, ROD_H, s * (L / 2 + 2.2));
    return { m, im, no, sh, rod, kn, mk, bar, sway: 0, hit: 0, force: 0, tilt: 0, tv: 0 };
  });
  // Soft dark spots where the men, and the puck, meet the ice. All in one go, so they cost next to nothing, and they stay when a slow phone drops the real shadows.
  const soft = new THREE.CanvasTexture(canvas(64, 64, c => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); for (let i = 0; i <= 12; i++) q.addColorStop(i / 12, `rgba(255,255,255,${(Math.exp(-4.2 * (i / 12) ** 2) - Math.exp(-4.2)) / (1 - Math.exp(-4.2))})`); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }));
  const feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), outside(new THREE.MeshBasicMaterial({ map: soft, color: '#0d1a28', transparent: true, opacity: 0.5, depthWrite: false })), 13), spotAt = new THREE.Matrix4(); feet.frustumCulled = false; feet.renderOrder = -1.5; scene.add(feet);
  const rest = (i, x, z, sx, sz) => { spotAt.makeScale(sx, 1, sz); spotAt.setPosition(x, 0.05, z); feet.setMatrixAt(i, spotAt); };
  // The goal lamp throws a red glow round itself while it flashes. Drawn, not a filter over the whole picture, which would be heavy on a phone.
  const beams = [-1, 1].map(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft, color: '#ff2a18', transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false })), pool = new THREE.Mesh(new THREE.PlaneGeometry(46, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: '#ff2a18', transparent: true, depthWrite: false })); m.position.set(0, 3, s * (L / 2 + 1.35)); pool.position.set(0, 0.07, s * (L / 2 - 3)); m.renderOrder = 8; pool.renderOrder = -1.4; m.visible = pool.visible = false; scene.add(m, pool); return { m, pool }; });
  let kit = [];
  function dress(two) { // put both teams in their colours
    if (kit[0] === two[0] && kit[1] === two[1]) return;
    kit = two;
    g.figs.forEach((f, i) => {
      const T = two[f.team], q = men[i], F = FIGS[f.goalie ? 1 : 0]; q.m.geometry.dispose(); q.im.geometry.dispose(); q.m.geometry = painted(F.full, T, i); q.im.geometry = q.sh.geometry = painted(F.coarse, T, i);
      q.no.material.map?.dispose(); q.no.material.map = marksTexture(NUMBERS[f.team][f.i], T); q.no.material.needsUpdate = true;
      q.kn.color.set(T.shirt); q.mk.color.set(T.trim);
    });
  }
  const puck = add(new THREE.CylinderGeometry(PUCK_R, PUCK_R, 0.75, 28), std('#101214', 0.5, 0, { envMapIntensity: 0.6 }));
  const puckIm = new THREE.Mesh(puck.geometry, outside(new THREE.MeshBasicMaterial({ color: '#5a646b' }))); scene.add(puckIm);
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
  const halo = [0, 1].map(() => Object.assign(ringMark(3.1, 0.34, -0.9), { has: 0, pop: 0 })), spot = ringMark(1.75, 0.2, 2, true), free = [0, 1].map(() => Object.assign(ringMark(2.5, 0.16, -0.95), { k: 0 })); // free: a thin ring under a wing who can be passed to
  // The slot your man runs in is lit, so you see where he can go even with a thumb over him.
  const lane = g.figs.map(f => {
    const pts = f.path.pts, pos = [], ix = [];
    pts.forEach(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * SLOT, nz = (b[0] - a[0]) / l * SLOT; pos.push(x - nx, -0.5, z - nz, x + nx, -0.5, z + nz); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(ix); return q;
  });
  const rails = [0, 1].map(() => { const m = new THREE.Mesh(none, inside(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false }))); m.renderOrder = -1; m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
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
  const EASY = [[2, 2048, 1], [1.5, 2048, 2], [1.2, 1024, 3], [1, 0, 0]]; let easy = 0, drawn = 0; const dressed = [[ice.material, { normalMap: worn, clearcoatNormalMap: worn }]]; renderer.shadowMap.autoUpdate = false;
  function lighten(n) {
    n = Math.max(0, Math.min(EASY.length - 1, n)); if (n === easy) return false; easy = n; const size = EASY[n][1]; sun.castShadow = !!size; if (size && size !== sun.shadow.mapSize.x) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    const fine = n < 2; edgeLight.value = fine ? 1 : 0; for (const [m, keys] of dressed) { let was = null; for (const k in keys) { was = m[k]; m[k] = fine ? keys[k] : null; } if (!!was !== fine) m.needsUpdate = true; } // the scratches and grain go with the first shadows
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
  // Where the replay is filmed from, and which of three places sees the puck best: from the others somebody may stand in the way.
  const seat = (side, e, pz) => [side * 16, 29, e * Math.min(GOAL_Z - 40, Math.max(-12, pz * e - 21))];
  const bestSide = (tape, e) => {
    let best = 1, least = 1e9;
    for (const side of [1, -1, 0.15]) {
      let bad = side === 0.15 ? 1.5 : 0;
      tape.forEach((q, n) => {
        const [px, , pz] = q.puck, [cx, cy, cz] = seat(side, e, pz), dx = cx - px, dz = cz - pz, d = Math.hypot(dx, dz);
        if (q.figs.some(([x, z], i) => { const t = ((x - px) * dx + (z - pz) * dz) / d, off = Math.abs((x - px) * dz - (z - pz) * dx) / d; return t > 0 && t * cy / d < 7 && off < (g.figs[i].goalie ? 3.4 : 1.9); })) bad += 0.3 + 4 * (n / tape.length) ** 4; // the end matters most
      });
      if (bad < least) { least = bad; best = side; }
    }
    return best;
  };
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
      else if (g.owner === f && aim) { to = aim.kind === 'pass' || aim.kind === 'rim' ? -0.2 : -0.3 - 0.5 * (aim.power ?? 0.5); rate = 16; }
      q.sway += (to - q.sway) * (1 - Math.exp(-rate * dt));
      q.tv += (-520 * q.tilt - 17 * q.tv) * dt; q.tilt = Math.max(-0.4, Math.min(0.4, q.tilt + q.tv * dt));
    }
  }
  const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const nearest = (team, x, z) => { let b = null, bd = 1e9; for (const f of g.figs) if (f.team !== team) { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; b = f; } } return b; };
  let flash = [0, 0], hope = 0, goalEnd = 0;
  return {
    get easy() { return easy; }, lighten, get load() { return { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }; }, fit, relabel, dress, burst, setAbove(on) { above = on; ice.material.clearcoat = on ? 0.03 : 0.55; ice.material.envMapIntensity = on ? 0.2 : 0.62; /* seen from straight above, the shine would bleach the ice */ }, cutTrail() { past.length = 0; },
    shake(v) { if (!calm) shake = Math.max(shake, v); },
    jolt(f, v) { if (!calm) men[f.id].tv += v; }, // knocks him on his peg
    lunge(f) { const q = men[f.id]; q.hit = 0.3; q.force = 0.7; if (!calm) q.tv -= 7; }, // he throws himself forward
    swayOf: f => (f.goalie ? 1 : -1) * (men[f.id].sway),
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
    bestSide,
    draw(dt, active, now, aim, shot) {
      const replay = !!shot?.replay, own = replay ? null : g.owner; time += dt; swings(dt, replay ? null : aim);
      for (let i = 0; i < men.length; i++) {
        const f = g.figs[i], { m, im, rod, kn, bar, sway, tilt } = men[i], [x, z, a, s] = now.figs[i], q = f.team ? -1 : 1, y = replay ? a : a + sway * (f.goalie ? 1 : -1), /* a skater has his stick on the left, a goalie on the right */ lean = replay ? 0 : tilt; m.position.set(x, 0, z); m.rotation.set(lean, y, 0); im.position.set(x, 0, z); im.rotation.set(-lean, y, 0); if (f.goalie) m.scale.x = im.scale.x = SIZE * (1 + 0.25 * (f.spread || 0)); // set for a shot, he makes himself wide
        rod.position.z = q * (L / 2 + 2.2 + (1 - s / f.path.len) * 6 * (f.goalie ? 0.4 : 1)); rod.rotation.z = -(y - f.face); bar.scale.z = Math.abs(rod.position.z) - L / 2 - 1; // the rod ends inside the housing, so it can't show through the ice
        kn.emissive.copy(kn.color); kn.emissiveIntensity = active[f.team] === f ? 0.5 : 0;
      }
      now.figs.forEach(([x, z], i) => rest(i, x, z, g.figs[i].goalie ? 8.6 : 5.6, g.figs[i].goalie ? 5.4 : 5.6)); rest(12, now.puck[0], now.puck[2], 4.2 + now.puck[1] * 0.2, 4.2 + now.puck[1] * 0.2); feet.instanceMatrix.needsUpdate = true;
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
      for (let i = 0; i < 2; i++) {
        const w = free[i], t = own && active[own.team] === own ? own.team : -1, f = t < 0 ? null : g.figs[t * 6 + 4 + i], on = !!f && !shot && !aim && !!g.free?.(f);
        if (on) { w.position.x = f.x; w.position.z = f.z; w.u.base.value.copy(colourOf(t)); } w.k = ease(w.k, on ? 1 : 0, on ? 16 : 10, dt); w.visible = w.k > 0.03 && !shot;
        w.u.alpha.value = w.k * 0.85; w.u.R.value = 2.5 + (calm ? 0 : 0.35 * Math.sin(time * 6));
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
        const pw = Math.max(0, Math.min(1, aim.power ?? 0.5)), pass = aim.kind === 'pass' || aim.kind === 'rim', line = [[px, pz], ...(aim.way || [[aim.x, aim.z]])], legs = line.slice(1).map(([x, z], i) => Math.hypot(x - line[i][0], z - line[i][1])), l = legs.reduce((s, q) => s + q, 0) || 1, gap = 2.3, from = 2.4 + (calm ? 0 : time * (6 + 18 * pw) % gap), end = l - (pass ? 4 : 0.5); let n = 0, leg = 0, gone = 0;
        tint.copy(YOU).lerp(HOT, 0.35 + 0.65 * pw); dots.material.color.copy(tint); dummy.rotation.set(0, 0, 0);
        for (let d = from; d < end && n < 48; d += gap) { while (leg < legs.length - 1 && d > gone + legs[leg]) gone += legs[leg++]; const [ax, az] = line[leg], [bx, bz] = line[leg + 1], e = (d - gone) / (legs[leg] || 1); dummy.position.set(ax + (bx - ax) * e, 0.16, az + (bz - az) * e); dummy.scale.setScalar((1.15 + 0.85 * pw) * Math.min(1, (d - 1.8) / 2, (end - d) / 1.5 + 0.3)); dummy.updateMatrix(); dots.setMatrixAt(n++, dummy.matrix); }
        dots.count = n; dots.instanceMatrix.needsUpdate = true;
        const tx = pass && aim.to ? aim.to.x : aim.x, tz = pass && aim.to ? aim.to.z : aim.z, bob = calm ? 0 : Math.abs(Math.sin(time * 5)) * 0.9;
        mark.position.set(tx, 0.15, tz); mark.u.R.value = pass ? 3.5 : 1.7; mark.u.base.value.copy(tint); mark.u.fill.value = pass ? 0.35 : 0.8;
        pin.position.set(tx, (pass ? 8.4 : 4.8) + bob, tz); pin.quaternion.copy(cam.quaternion); pin.material.color.copy(tint);
      }
      // bits
      bits.visible = flying;
      if (flying) { flying = false; for (let i = 0; i < NB; i++) { const b = bit[i]; if (b.t > 0) { flying = true; b.t -= dt; b.vy -= b.grav * dt; b.x += b.vx * dt; b.y = Math.max(0.1, b.y + b.vy * dt); b.z += b.vz * dt; if (b.y <= 0.1) { b.vx *= 0.9; b.vz *= 0.9; b.w *= 0.9; } b.r += b.w * dt; dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(b.r, b.r * 0.7, b.r * 1.3); dummy.scale.setScalar(b.size * Math.min(1, b.t * 4)); } else dummy.scale.setScalar(0); dummy.updateMatrix(); bits.setMatrixAt(i, dummy.matrix); }
      bits.instanceMatrix.needsUpdate = true; }
      lamps.forEach((l, i) => { flash[i] = Math.max(0, flash[i] - dt); const on = flash[i] > 0, k = on ? (calm ? 0.75 : 0.62 + 0.38 * Math.sin(flash[i] * 26)) * Math.min(1, flash[i] * 3) : 0, { m, pool } = beams[i];
        l.emissiveIntensity = on ? 2.5 + 2 * Math.sin(flash[i] * 26) : 0; m.visible = pool.visible = on; if (on) { m.quaternion.copy((shot ? cine : cam).quaternion); m.scale.setScalar(20 + 6 * k); m.material.opacity = 0.8 * k; pool.material.opacity = 0.45 * k; } });
      let use = cam;
      if (shot) {
        use = cine; cine.aspect = vw / vh; let lift = 0;
        if (shot.replay) { const e = shot.replay; cine.fov = vw < vh ? 56 : 34; cine.position.set(...seat(shot.side, e, pz)); v.set(px * 0.5, 1.5, e * GOAL_Z * 0.5 + pz * 0.5); /* the puck and the net both in the picture */ if (!shot.k) look.copy(v); look.lerp(v, Math.min(1, dt * 9)); shot.k = 1; cine.lookAt(look); }
        else { const k = 1 - (1 - shot.intro) ** 3; cine.fov = cam.fov + 18 * (1 - k); v.set(26, 13, 44); cine.position.copy(v).lerp(cam.position, k); v.set(0, 0, -6 * (1 - k)); cine.lookAt(v); lift = cam.projectionMatrix.elements[9] * k; }
        cine.updateProjectionMatrix(); cine.projectionMatrix.elements[9] += lift; cine.projectionMatrixInverse.copy(cine.projectionMatrix).invert();
      }
      shake = Math.max(0, shake - dt * 2.6); const sx = shake * shake * (Math.random() - 0.5) * 2.4, sz = shake * shake * (Math.random() - 0.5) * 2.4; use.position.x += sx; use.position.z += sz;
      if (EASY[easy][2] && drawn++ % EASY[easy][2] === 0) renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, use); use.position.x -= sx; use.position.z -= sz;
    },
  };
}
