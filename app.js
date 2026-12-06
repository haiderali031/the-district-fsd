import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const params = new URLSearchParams(location.search);
const MODE = params.get('mode') || 'app';
const FILM = MODE === 'film';
const LITE = !FILM && (matchMedia('(max-width: 700px)').matches || (navigator.hardwareConcurrency || 8) <= 4);
let W = FILM ? +(params.get('w') || 1920) : innerWidth, H = FILM ? +(params.get('h') || 1080) : innerHeight;
const host = document.getElementById('stage') || document.body;
const progress = (p, msg) => window.dispatchEvent(new CustomEvent('district-progress', { detail: { p, msg } }));

// ---------- utils ----------
let seed = 7;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
};
const rep = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };

const scene = new THREE.Scene();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(FILM ? 1 : Math.min(devicePixelRatio || 1, LITE ? 1 : 1.5)); renderer.setSize(W, H);
renderer.shadowMap.enabled = !LITE; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
host.appendChild(renderer.domElement);

// ---------- palette ----------
const C = {
  terracotta: 0xa85a3c, sand: 0xd9c39c, sandDark: 0xb8a07a, paving: 0xbfa888, lane: 0x7d7064,
  asphalt: 0x2a2b2f, grass: 0x34502e, earth: 0x4a4636, glass: 0x1d2a36, roof: 0x8a8278,
};
const DUP = [0xd6336c, 0xf2a51a, 0x12a39a, 0x2f9e44, 0xc92a2a, 0x7048e8, 0xe8590c];

// ---------- textures ----------
const jaaliTile = (lit) => canvasTex(1024, 1024, (g) => {
  g.fillStyle = lit ? '#000' : '#a65839'; g.fillRect(0, 0, 1024, 1024);
  for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
    const x = bx * 256, y = fy * 256;
    if (!lit) { g.fillStyle = '#c0714d'; g.fillRect(x, y, 22, 256); g.fillStyle = '#e0cba4'; g.fillRect(x, y + 232, 256, 24); }
    const on = ((bx * 7 + fy * 13 + 3) % 10) < 7;
    g.save(); g.beginPath(); g.rect(x + 46, y + 34, 168, 182); g.clip();
    if (lit) { const b = on ? 0.55 + ((bx * 3 + fy * 5) % 5) * 0.11 : 0.04; g.fillStyle = `rgba(255,${170 + 40 * b | 0},${90 + 40 * b | 0},${b})`; g.fillRect(x, y, 256, 256); }
    else { g.fillStyle = '#1d222a'; g.fillRect(x, y, 256, 256); }
    g.strokeStyle = lit ? '#000' : '#e6d3ae'; g.lineWidth = 7;
    for (let k = -8; k < 16; k++) { g.beginPath(); g.moveTo(x + k * 26, y); g.lineTo(x + k * 26 + 256, y + 256); g.stroke(); g.beginPath(); g.moveTo(x + k * 26 + 256, y); g.lineTo(x + k * 26, y + 256); g.stroke(); }
    g.restore();
  }
});
const JAALI = jaaliTile(false), JAALI_E = jaaliTile(true);

const shopTile = (lit) => canvasTex(1024, 256, (g) => {
  const signs = ['#d6336c', '#f2a51a', '#12a39a', '#2f9e44', '#e8590c', '#7048e8', '#e9ecef', '#c92a2a'];
  g.fillStyle = lit ? '#000' : '#2b2420'; g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 4; i++) {
    const x = i * 256;
    g.fillStyle = lit ? signs[(i * 3 + 1) % 8] : '#3a302a'; g.fillRect(x + 20, 18, 216, 36);
    if (lit) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(x + 50, 30, 120, 10); }
    const grd = g.createLinearGradient(0, 70, 0, 256);
    if (lit) { grd.addColorStop(0, '#ffe2b0'); grd.addColorStop(1, '#ffb86a'); } else { grd.addColorStop(0, '#6c5a48'); grd.addColorStop(1, '#4a3e33'); }
    g.fillStyle = grd; g.fillRect(x + 20, 70, 216, 186);
    g.fillStyle = lit ? 'rgba(80,40,20,0.55)' : '#2b2420';
    for (let m = 0; m < 3; m++) g.fillRect(x + 20 + m * 72, 70, 5, 186);
    if (lit) for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(120,60,30,0.5)`; g.fillRect(x + 40 + k * 38, 170 - (k % 2) * 30, 18, 60 + (k % 2) * 30); }
  }
});
const SHOP = shopTile(false), SHOP_E = shopTile(true);

const glassTile = (lit) => canvasTex(512, 512, (g) => {
  g.fillStyle = lit ? '#000' : '#22323f'; g.fillRect(0, 0, 512, 512);
  for (let f = 0; f < 4; f++) {
    const on = (f * 5 + 2) % 4 !== 0;
    if (lit && on) { g.fillStyle = `rgba(255,${190 + f * 10},${120 + f * 15},0.85)`; g.fillRect(0, f * 128 + 14, 512, 96); }
    if (!lit) { g.fillStyle = '#3d5466'; g.fillRect(0, f * 128 + 14, 512, 96); }
    g.fillStyle = lit ? '#000' : '#151d24'; g.fillRect(0, f * 128 + 110, 512, 18);
  }
  g.fillStyle = lit ? '#000' : '#151d24'; for (let i = 0; i < 8; i++) g.fillRect(i * 64, 0, 4, 512);
});
const GLASS = glassTile(false), GLASS_E = glassTile(true);

const deckTile = (lit) => canvasTex(256, 256, (g) => {
  g.fillStyle = lit ? '#000' : '#9b9184'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2; i++) { g.fillStyle = lit ? 'rgba(170,200,255,0.35)' : '#2a2c30'; g.fillRect(0, i * 128 + 30, 256, 70); }
  g.fillStyle = lit ? '#000' : '#b8ab98'; for (let i = 0; i < 8; i++) g.fillRect(i * 32, 0, 10, 256);
});
const DECK = deckTile(false), DECK_E = deckTile(true);

const pavingTex = canvasTex(512, 512, (g) => {
  g.fillStyle = '#bda78a'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const v = 170 + ((i * 7 + j * 11) % 5) * 8; g.fillStyle = `rgb(${v + 20},${v + 5},${v - 20})`; g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30); }
  g.strokeStyle = '#8f6f52'; g.lineWidth = 6; g.strokeRect(0, 0, 512, 512);
});

const squareTex = canvasTex(3000, 1000, (g, w, h) => {
  g.fillStyle = '#c8b18f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) for (let j = 0; j < 20; j++) { const v = 175 + ((i * 7 + j * 11) % 5) * 7; g.fillStyle = `rgb(${v + 22},${v + 6},${v - 18})`; g.fillRect(i * 50 + 2, j * 50 + 2, 46, 46); }
  const cx = 1500, cy = 220; g.strokeStyle = '#7d4b33'; g.lineWidth = 10;
  for (let r = 160; r <= 820; r += 110) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 1600, cy + Math.sin(a) * 1600); g.stroke(); }
  g.fillStyle = '#7d4b33';
  g.beginPath(); for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = k % 2 ? 70 : 150; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.fill();
});

const mediaTex = (txt, sub, w, h, hue) => canvasTex(w, h, (g) => {
  const grd = g.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, hue[0]); grd.addColorStop(0.5, hue[1]); grd.addColorStop(1, hue[2]);
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.25; g.strokeStyle = '#fff'; g.lineWidth = 6;
  for (let k = -40; k < 80; k++) { g.beginPath(); g.moveTo(k * 40, 0); g.lineTo(k * 40 + h, h); g.stroke(); g.beginPath(); g.moveTo(k * 40 + h, 0); g.lineTo(k * 40, h); g.stroke(); }
  g.globalAlpha = 1; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${h * 0.36}px Georgia, serif`; g.fillText(txt, w / 2, h * 0.44);
  if (sub) { g.font = `600 ${h * 0.11}px Arial, sans-serif`; g.fillText(sub, w / 2, h * 0.8); }
});

// ---------- materials ----------
const M = {
  sand: new THREE.MeshStandardMaterial({ color: C.sand, roughness: 0.85 }),
  sandDark: new THREE.MeshStandardMaterial({ color: C.sandDark, roughness: 0.9 }),
  terracotta: new THREE.MeshStandardMaterial({ color: C.terracotta, roughness: 0.85 }),
  roof: new THREE.MeshStandardMaterial({ color: C.roof, roughness: 0.95 }),
  asphalt: new THREE.MeshStandardMaterial({ color: C.asphalt, roughness: 0.9 }),
  lane: new THREE.MeshStandardMaterial({ color: C.lane, roughness: 0.9 }),
  grass: new THREE.MeshStandardMaterial({ color: C.grass, roughness: 1 }),
  earth: new THREE.MeshStandardMaterial({ color: C.earth, roughness: 1 }),
  white: new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.6 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 }),
  warmLight: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffc46b, emissiveIntensity: 3 }),
  soffit: new THREE.MeshStandardMaterial({ color: 0x5a4a3a, emissive: 0xffb060, emissiveIntensity: 0.9 }),
  gold: new THREE.MeshStandardMaterial({ color: 0x8a6a30, emissive: 0xffb347, emissiveIntensity: 1.3, metalness: 0.5, roughness: 0.4 }),
  water: new THREE.MeshStandardMaterial({ color: 0x0d3550, emissive: 0x1a7fb0, emissiveIntensity: 0.9, roughness: 0.1, metalness: 0.3 }),
};
const facadeMat = (w, floors, kind) => {
  const [T, E, tw, th, ei] = kind === 'glass' ? [GLASS, GLASS_E, 24, 4, 0.8] : kind === 'deck' ? [DECK, DECK_E, 20, 2, 1] : [JAALI, JAALI_E, 40, 4, 0.9];
  return new THREE.MeshStandardMaterial({ map: rep(T, w / tw, floors / th), emissiveMap: rep(E, w / tw, floors / th), emissive: 0xffffff, emissiveIntensity: ei, roughness: kind === 'glass' ? 0.3 : 0.85, metalness: kind === 'glass' ? 0.4 : 0 });
};
const shopMat = (w) => new THREE.MeshStandardMaterial({ map: rep(SHOP, w / 60, 1), emissiveMap: rep(SHOP_E, w / 60, 1), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.5 });

// box with min/max coords
const boxAt = (x0, y0, z0, x1, y1, z1, mat, cast = true) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m;
};
const massBox = (x0, y0, z0, x1, y1, z1, kind, floors) => {
  const sx = x1 - x0, sz = z1 - z0;
  const mats = [facadeMat(sz, floors, kind), facadeMat(sz, floors, kind), M.roof, M.soffit, facadeMat(sx, floors, kind), facadeMat(sx, floors, kind)];
  return boxAt(x0, y0, z0, x1, y1, z1, mats);
};

// instancing helper
const instances = [];
const addInst = (geo, mat, list, colors) => {
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((t, i) => {
    e.set(t.rx || 0, t.ry || 0, t.rz || 0); q.setFromEuler(e);
    m4.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1));
    im.setMatrixAt(i, m4);
    if (colors) im.setColorAt(i, new THREE.Color(colors[i]));
  });
  im.castShadow = true; im.receiveShadow = true; scene.add(im); return im;
};
const lights = [], people = [], peopleCol = [], trees = [], umbrellas = [], umbCol = [];
const PEOPLE_COLS = [0xf1f3f5, 0x212529, 0x862e2e, 0x1c3d6e, 0x2b6e4f, 0xc9a227, 0xd0bfff, 0x9c36b5, 0xe8590c, 0x495057];
const addPeople = (x0, z0, x1, z1, n, y = 0) => { for (let i = 0; i < n; i++) { people.push({ x: x0 + rnd() * (x1 - x0), y: y + 2.8, z: z0 + rnd() * (z1 - z0), sy: 0.85 + rnd() * 0.3 }); peopleCol.push(pick(PEOPLE_COLS)); } };
const catenary = (a, b, sag, n) => { for (let i = 0; i <= n; i++) { const t = i / n; lights.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), z: a.z + (b.z - a.z) * t, sx: 0.45, sy: 0.45, sz: 0.45 }); } };

// arcade plate: length L along local x, height Hh; returns mesh to be rotated
const arcadeGeo = (L, Hh, pitchT = 15) => {
  const s = new THREE.Shape(); s.moveTo(0, -1); s.lineTo(L, -1); s.lineTo(L, Hh); s.lineTo(0, Hh); s.closePath();
  const n = Math.max(1, Math.round(L / pitchT)), p = L / n, r = p * 0.36, spring = Math.min(11, Hh - r * 1.3 - 3);
  for (let i = 0; i < n; i++) {
    const cx = p * (i + 0.5), h = new THREE.Path();
    h.moveTo(cx - r, 0); h.lineTo(cx - r, spring);
    h.quadraticCurveTo(cx - r, spring + r * 0.95, cx, spring + r * 1.35);
    h.quadraticCurveTo(cx + r, spring + r * 0.95, cx + r, spring);
    h.lineTo(cx + r, 0); h.closePath(); s.holes.push(h);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: false });
};
// arcade along z at world x = xEdge; dir +1 means plate outer face at xEdge facing +x
const arcadeZ = (xEdge, z0, z1, Hh) => { const m = new THREE.Mesh(arcadeGeo(z1 - z0, Hh), M.sand); m.rotation.y = -Math.PI / 2; m.position.set(xEdge, 0, z0); m.castShadow = true; m.receiveShadow = true; scene.add(m); };
const arcadeX = (zEdge, x0, x1, Hh) => { const m = new THREE.Mesh(arcadeGeo(x1 - x0, Hh), M.sand); m.position.set(x0, 0, zEdge - 2.2); m.castShadow = true; m.receiveShadow = true; scene.add(m); };

// ---------- ground & roads ----------
boxAt(-3000, -1, -3000, 3300, 0, 4000, M.earth, false);
// farmland patches / plots
for (let i = 0; i < 160; i++) { const x = -2500 + rnd() * 5500, z = 900 + rnd() * 3000; const s = 80 + rnd() * 200; boxAt(x, 0, z, x + s, 0.05, z + s * 0.7, pick([M.grass, M.earth, M.grass]), false); }
// Satiana Road
boxAt(-3000, 0, -122, 3300, 0.12, -8, M.asphalt, false);
boxAt(-3000, 0, -67, 3300, 0.6, -57, M.grass, false); // median
boxAt(-3000, 0, -8, 3300, 0.2, 0, M.grass, false);  // verge
const dash = []; for (let x = -3000; x < 3300; x += 30) { [-104, -85, -40, -22].forEach(z => dash.push({ x, y: 0.15, z })); }
addInst(new THREE.BoxGeometry(12, 0.05, 0.6), M.white, dash);
// slip road inside site
boxAt(0, 0, 0, 300, 0.14, 46, M.asphalt, false);
boxAt(0, 0, 46, 300, 0.4, 50, M.sandDark, false);
// site base
boxAt(0, 0, 50, 300, 0.1, 819, M.sandDark, false);
const spineMat = new THREE.MeshStandardMaterial({ map: rep(pavingTex, 120 / 16, 600 / 16), roughness: 0.9 });
boxAt(90, 0, 50, 210, 0.2, 650, spineMat, false);
boxAt(105, 0, 50, 127, 0.25, 650, M.lane, false); boxAt(173, 0, 50, 195, 0.25, 650, M.lane, false);
// back road + yard
boxAt(0, 0, 769, 300, 0.14, 819, M.asphalt, false);
boxAt(0, 0, 750, 300, 0.12, 769, M.lane, false);
// side strips
boxAt(0, 0, 50, 10, 0.5, 750, M.grass, false); boxAt(290, 0, 50, 300, 0.5, 750, M.grass, false);
// square
const sqMat = new THREE.MeshStandardMaterial({ map: squareTex, roughness: 0.85 }); squareTex.wrapS = squareTex.wrapT = THREE.ClampToEdgeWrapping;
boxAt(0, 0, 420, 300, 0.3, 520, sqMat, false);

// ---------- medians ----------
const median = (z0, z1) => {
  boxAt(127, 0, z0, 173, 1.2, z1, M.sandDark, false); boxAt(129, 0, z0 + 2, 171, 1.4, z1 - 2, M.grass, false);
  for (let z = z0 + 14; z < z1 - 8; z += 26) { trees.push({ x: 134, z }); trees.push({ x: 166, z: z + 13 }); }
};
median(170, 410); median(530, 586);
{ const rz = 615; const ring = new THREE.Mesh(new THREE.CylinderGeometry(21, 21, 1.2, 48), M.sand); ring.position.set(150, 0.6, rz); ring.receiveShadow = true; scene.add(ring);
  const isl = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 18.5, 1.7, 48), M.grass); isl.position.set(150, 0.85, rz); isl.receiveShadow = true; scene.add(isl);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(20.8, 0.35, 6, 72), M.gold); glow.rotation.x = Math.PI / 2; glow.position.set(150, 1.4, rz); scene.add(glow); }
// water court at gateway
boxAt(127, 0, 66, 173, 0.5, 146, M.sand, false); boxAt(127, 0, 66, 136, 1.4, 146, M.sand, false); boxAt(164, 0, 66, 173, 1.4, 146, M.sand, false); boxAt(128.5, 0, 67.5, 134.5, 1.6, 144.5, M.water, false); boxAt(165.5, 0, 67.5, 171.5, 1.6, 144.5, M.water, false);
const jets = []; for (let i = 0; i < 13; i++) [131.5, 168.5].forEach((x, j) => jets.push({ x, y: 4, z: 71 + i * 6, sy: 0.7 + ((i + j) % 3) * 0.3 }));
const jetMat = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x8fdcff, emissiveIntensity: 2.5, transparent: true, opacity: 0.75 });
const jetsIM = addInst(new THREE.CylinderGeometry(0.25, 0.5, 8, 6), jetMat, jets);

// kiosks in median
const kioskBody = [], kioskRoof = [], kioskRoofCol = [];
for (let z = 186; z < 400; z += 44) { [137, 163].forEach((x, k) => { const zz = z + k * 22; kioskBody.push({ x, y: 5, z: zz }); kioskRoof.push({ x, y: 10.6, z: zz }); kioskRoofCol.push(pick(DUP)); addPeople(x - 9, zz - 7, x + 9, zz + 7, 3, 1.4); }); }
addInst(new THREE.BoxGeometry(9, 9, 9), new THREE.MeshStandardMaterial({ color: 0x6b4a2e, emissive: 0xffb060, emissiveIntensity: 0.3 }), kioskBody);
addInst(new THREE.BoxGeometry(12, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), kioskRoof, kioskRoofCol);

// ---------- buildings ----------
// generic retail block: spine side 'px' (spine at x1) or 'nx' (spine at x0)
const block = ({ x0, x1, z0, z1, side, gH = 20, floors = 3, fH = 14, kind = 'jaali', roofTerrace = true, frontArc = false }) => {
  const inset = 12;
  const gx0 = side === 'nx' ? x0 + inset : x0, gx1 = side === 'px' ? x1 - inset : x1;
  const L = z1 - z0;
  const sm = shopMat(L), smx = shopMat(gx1 - gx0);
  boxAt(gx0, 0, z0, gx1, gH, z1, [sm, sm, M.roof, M.roof, smx, smx]);
  arcadeZ(side === 'px' ? x1 : x0 + 2.2, z0, z1, gH);
  if (frontArc) arcadeX(z0 + 2.2, x0, x1, gH);
  const top = gH + floors * fH;
  massBox(x0, gH, z0, x1, top, z1, kind, floors);
  // parapet
  boxAt(x0, top, z0, x1, top + 3, z0 + 1.2, M.sand); boxAt(x0, top, z1 - 1.2, x1, top + 3, z1, M.sand);
  boxAt(x0, top, z0, x0 + 1.2, top + 3, z1, M.sand); boxAt(x1 - 1.2, top, z0, x1, top + 3, z1, M.sand);
  // cornice band
  boxAt(x0 - 1, gH - 1, z0 - 1, x1 + 1, gH + 1.5, z1 + 1, M.sand);
  if (roofTerrace) {
    // pergola + umbrellas + string lights
    const cx = (x0 + x1) / 2;
    for (let z = z0 + 14; z < z1 - 10; z += 22) {
      umbrellas.push({ x: cx - 16, y: top + 7, z }); umbCol.push(pick(DUP));
      umbrellas.push({ x: cx + 14, y: top + 7, z: z + 9 }); umbCol.push(0xf8f0e3);
      addPeople(x0 + 6, z - 8, x1 - 6, z + 8, 4, top);
    }
    for (let z = z0 + 6; z < z1; z += 18) catenary(new THREE.Vector3(x0 + 3, top + 12, z), new THREE.Vector3(x1 - 3, top + 12, z + 6), 3, 12);
    const posts = []; for (let z = z0 + 6; z < z1; z += 18) { posts.push({ x: x0 + 3, y: top + 6, z }); posts.push({ x: x1 - 3, y: top + 6, z: z + 6 }); }
    addInst(new THREE.CylinderGeometry(0.3, 0.3, 12, 5), M.dark, posts);
  }
  return top;
};

// Zone A: gateway towers
const tower = (x0, x1, side) => {
  block({ x0, x1, z0: 50, z1: 160, side, floors: 2, fH: 14, roofTerrace: false, frontArc: true });
  const b0 = 48, b1 = 120;
  const tx0 = x0 + 6, tx1 = x1 - 6, tz0 = 56, tz1 = 154;
  massBox(tx0, b0, tz0, tx1, b1, tz1, 'glass', 6);
  // terracotta fins
  const fins = [];
  for (let x = tx0 + 3; x < tx1; x += 6) { fins.push({ x, y: (b0 + b1) / 2, z: tz0 - 1.2 }); }
  for (let z = tz0 + 3; z < tz1; z += 6) { fins.push({ x: tx0 - 1.2, y: (b0 + b1) / 2, z, ry: Math.PI / 2 }); fins.push({ x: tx1 + 1.2, y: (b0 + b1) / 2, z, ry: Math.PI / 2 }); }
  addInst(new THREE.BoxGeometry(1.4, b1 - b0, 2.4), M.terracotta, fins);
  // sky restaurant
  boxAt(tx0 - 2, b1, tz0 - 2, tx1 + 2, b1 + 1.5, tz1 + 2, M.sand);
  { const sk = new THREE.MeshStandardMaterial({ color: 0x302018, emissive: 0xffc98a, emissiveIntensity: 0.9 }); boxAt(tx0 + 4, b1 + 1.5, tz0 + 4, tx1 - 4, b1 + 15, tz1 - 4, [sk, sk, M.roof, sk, sk, sk]); }
  // crown frame
  const cy = b1 + 22;
  boxAt(tx0 - 2, cy, tz0 - 2, tx1 + 2, cy + 2, tz0, M.gold); boxAt(tx0 - 2, cy, tz1, tx1 + 2, cy + 2, tz1 + 2, M.gold);
  boxAt(tx0 - 2, cy, tz0, tx0, cy + 2, tz1, M.gold); boxAt(tx1, cy, tz0, tx1 + 2, cy + 2, tz1, M.gold);
  const cps = []; [[tx0 - 1, tz0 - 1], [tx1 + 1, tz0 - 1], [tx0 - 1, tz1 + 1], [tx1 + 1, tz1 + 1]].forEach(([x, z]) => cps.push({ x, y: b1 + 11, z }));
  addInst(new THREE.BoxGeometry(2, 22, 2), M.sand, cps);
  addPeople(tx0 + 2, tz0 + 2, tx1 - 2, tz1 - 2, 30, b1 + 1.5);
};
tower(10, 90, 'px'); tower(210, 290, 'nx');

// Zone B: Textile Walk (4 blocks)
block({ x0: 10, x1: 90, z0: 160, z1: 280, side: 'px' });
block({ x0: 10, x1: 90, z0: 300, z1: 420, side: 'px' });
block({ x0: 210, x1: 290, z0: 160, z1: 280, side: 'nx' });
block({ x0: 210, x1: 290, z0: 300, z1: 420, side: 'nx' });

// Zone D: leisure
const tWest = block({ x0: 10, x1: 90, z0: 520, z1: 650, side: 'px', floors: 3, fH: 16, frontArc: true, roofTerrace: false });
const tEast = block({ x0: 210, x1: 290, z0: 520, z1: 650, side: 'nx', floors: 3, fH: 16, frontArc: true });
// cinema media wall on west block (faces +x, toward spine)
const cine = new THREE.Mesh(new THREE.PlaneGeometry(100, 36), new THREE.MeshStandardMaterial({ color: 0x000000, emissiveMap: mediaTex('CINEMA', 'FUN ZONE · 6 SCREENS', 2000, 720, ['#5f3dc4', '#c2255c', '#f08c00']), emissive: 0xffffff, emissiveIntensity: 0.9 }));
cine.rotation.y = Math.PI / 2; cine.position.set(90.4, 44, 585); scene.add(cine);
// open-air cinema on west roof
boxAt(20, tWest, 535, 80, tWest + 0.6, 640, M.grass);
const screenM = new THREE.Mesh(new THREE.PlaneGeometry(46, 20), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xbfd8ff, emissiveIntensity: 1.2 }));
screenM.position.set(50, tWest + 14, 638); screenM.rotation.y = Math.PI; scene.add(screenM);
addPeople(22, 545, 78, 620, 70, tWest + 0.6);
// banquet glow band on east block
boxAt(209, 54, 528, 210.5, 82, 642, new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffd9a0, emissiveIntensity: 0.8 }));

// Zone E: anchor
const ax0 = 10, ax1 = 290, az0 = 650, az1 = 750;
const gA = 26, l1 = 46, roofY = 78;
const asm = shopMat(ax1 - ax0);
boxAt(ax0, 0, az0 + 12, ax1, gA, az1, [asm, asm, M.roof, M.roof, asm, asm]);
arcadeX(az0 + 2.2, ax0, ax1, gA);
massBox(ax0, gA, az0, ax1, l1, az1, 'jaali', 2);
massBox(ax0, l1, az0, ax1, roofY, az1, 'deck', 3);
boxAt(ax0 - 1, gA - 1, az0 - 1, ax1 + 1, gA + 1.5, az1 + 1, M.sand);
boxAt(ax0, roofY, az0, ax1, roofY + 1, az1, M.roof);
// media facade
const mediaMesh = new THREE.Mesh(new THREE.PlaneGeometry(190, 46), new THREE.MeshStandardMaterial({ color: 0, emissiveMap: mediaTex('THE DISTRICT          MART', 'HYPERMARKET                    SKY SPORTS', 3800, 920, ['#b3184f', '#e8590c', '#0c8599']), emissive: 0xffffff, emissiveIntensity: 0.9 }));
mediaMesh.position.set(150, 54, az0 - 0.6); mediaMesh.rotation.y = Math.PI; scene.add(mediaMesh);
const mframe = []; mframe.push({ x: 150, y: 77.5, z: az0 - 1, sx: 196 }); mframe.push({ x: 150, y: 30.5, z: az0 - 1, sx: 196 });
addInst(new THREE.BoxGeometry(1, 1.5, 1.5), M.gold, mframe);
// sports deck
const padel = new THREE.MeshStandardMaterial({ color: 0x1c5fb0, roughness: 0.7 }), futsal = new THREE.MeshStandardMaterial({ color: 0x2f8f3a, roughness: 0.8 });
const glassWall = new THREE.MeshStandardMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.25, roughness: 0.1 });
for (let i = 0; i < 4; i++) {
  const x0 = 22 + i * 34; boxAt(x0, roofY + 1, 664, x0 + 30, roofY + 1.3, 730, padel);
  boxAt(x0, roofY + 1, 664, x0 + 30, roofY + 11, 665, glassWall, false); boxAt(x0, roofY + 1, 729, x0 + 30, roofY + 11, 730, glassWall, false);
  boxAt(x0 + 14.8, roofY + 1.3, 664, x0 + 15.2, roofY + 2, 730, M.white);
  addPeople(x0 + 4, 670, x0 + 26, 724, 4, roofY + 1.3);
}
boxAt(170, roofY + 1, 664, 276, roofY + 1.3, 726, futsal);
boxAt(222.6, roofY + 1.3, 664, 223.4, roofY + 1.5, 726, M.white);
addPeople(176, 668, 270, 722, 10, roofY + 1.3);
boxAt(22, roofY + 1, 734, 276, roofY + 1.3, 745, new THREE.MeshStandardMaterial({ color: 0x6b8f4e }));
const poles = []; for (let x = 20; x <= 280; x += 52) { poles.push({ x, y: roofY + 15, z: 662 }); poles.push({ x, y: roofY + 15, z: 747 }); }
addInst(new THREE.CylinderGeometry(0.5, 0.6, 28, 6), M.dark, poles);
const heads = poles.map(p => ({ x: p.x, y: roofY + 29, z: p.z, sx: 2.4, sy: 0.8, sz: 2.4 }));
addInst(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xe6f0ff, emissiveIntensity: 6 }), heads);

// ---------- gateway woven canopy ----------
const canopyY = (x) => 46 + 16 * Math.sin(Math.PI * (x - 86) / 128);
const tubeMat = M.gold;
const zA = 52, zB = 98;
for (let k = -10; k <= 10; k++) {
  for (const dir of [1, -1]) {
    const pts = [];
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const x = 86 + 128 * t; const z = (zA + zB) / 2 + dir * (x - 150) * 0.9 + k * 9;
      if (z < zA || z > zB) continue; pts.push(new THREE.Vector3(x, canopyY(x), z));
    }
    if (pts.length < 2) continue;
    const curve = new THREE.CatmullRomCurve3(pts);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.55, 6), tubeMat); m.castShadow = true; scene.add(m);
  }
}
[zA, zB].forEach(z => { const pts = []; for (let x = 86; x <= 214; x += 4) pts.push(new THREE.Vector3(x, canopyY(x), z)); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 1.1, 8), tubeMat); scene.add(m); });

// ---------- shade sails (dupatta) ----------
const sailGeo = (z, xa, xb, h1, h2) => {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([xa, h1, z, xb, h2, z + 4, (xa + xb) / 2 + 6, h1 + 3, z + 26]);
  g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); return g;
};
let si = 0;
for (const [za, zb] of [[170, 400], [530, 630]]) for (let z = za; z < zb; z += 30) {
  [[94, 148], [152, 206]].forEach(([xa, xb], k) => {
    const col = DUP[si++ % DUP.length]; const zz = z + k * 14;
    const m = new THREE.Mesh(sailGeo(zz, xa, xb, 33 + (si % 3) * 2, 37 - (si % 2) * 4), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.8, roughness: 0.8 }));
    m.castShadow = true; scene.add(m);
  });
}
// string lights across spine (zigzag) in B zone
for (let z = 168; z < 410; z += 24) catenary(new THREE.Vector3(91, 24, z), new THREE.Vector3(209, 24, z + 12), 4, 26);
for (let z = 528; z < 645; z += 24) catenary(new THREE.Vector3(91, 24, z), new THREE.Vector3(209, 24, z + 12), 4, 26);

// ---------- square: stage, tower, fountain ----------
boxAt(118, 0, 500, 182, 5, 518, M.dark);
const stageScreen = new THREE.Mesh(new THREE.PlaneGeometry(56, 22), new THREE.MeshStandardMaterial({ color: 0, emissiveMap: mediaTex('LIVE', 'SATURDAY NIGHT', 1120, 440, ['#7048e8', '#d6336c', '#f59f00']), emissive: 0xffffff, emissiveIntensity: 1.1 }));
stageScreen.position.set(150, 18, 517.4); stageScreen.rotation.y = Math.PI; scene.add(stageScreen);
const truss = []; [[118, 500], [182, 500], [118, 518], [182, 518]].forEach(([x, z]) => truss.push({ x, y: 17, z }));
addInst(new THREE.BoxGeometry(1.6, 34, 1.6), M.dark, truss);
boxAt(117, 33, 499, 183, 35, 501, M.dark); boxAt(117, 33, 517, 183, 35, 519, M.dark);
const beamMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const beams = [];
[[124, 0xff4fd8, -0.35], [138, 0x4dd4ff, -0.15], [162, 0x4dd4ff, 0.15], [176, 0xff4fd8, 0.35]].forEach(([x, c, rz]) => {
  const g = new THREE.ConeGeometry(7, 80, 20, 1, true); g.translate(0, -40, 0);
  const m = new THREE.Mesh(g, beamMat(c)); m.position.set(x, 33, 500); m.rotation.set(-2.6, 0, rz); m.userData.rz = rz; beams.push(m); scene.add(m);
});
const spots = [0xff4fd8, 0x4dd4ff, 0xffd43b];
spots.forEach((c, i) => { const p = new THREE.PointLight(c, 2200, 140, 2); p.position.set(130 + i * 20, 30, 490); scene.add(p); });
// crowd in square facing stage
addPeople(14, 448, 286, 496, 900, 0.3);
addPeople(95, 422, 205, 450, 120, 0.3);
// Ghanta Ghar light tower
const twx = 150, twz = 432;
boxAt(127, 0, twz - 10, 173, 1.0, twz + 10, M.sand);
const tw = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 7, 78, 8), M.sand); tw.position.set(twx, 39, twz); tw.castShadow = true; scene.add(tw);
const twBand = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 2, 8), M.gold); twBand.position.set(twx, 60, twz); scene.add(twBand);
const lantern = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 12, 8), new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: 0xffc66e, emissiveIntensity: 1.8 }));
lantern.position.set(twx, 84, twz); scene.add(lantern);
const dome = new THREE.Mesh(new THREE.SphereGeometry(7.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.gold); dome.position.set(twx, 90, twz); dome.scale.y = 1.3; scene.add(dome);
const finial = new THREE.Mesh(new THREE.ConeGeometry(0.8, 9, 8), M.gold); finial.position.set(twx, 104, twz); scene.add(finial);
const clockMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffe7b0, emissiveIntensity: 1.4 });
for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; const cf = new THREE.Mesh(new THREE.CircleGeometry(4, 24), clockMat); cf.position.set(twx + Math.sin(a) * 6.9, 68, twz + Math.cos(a) * 6.9); cf.rotation.y = a; scene.add(cf);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3, 0.2), M.dark); hand.position.set(twx + Math.sin(a) * 7.1, 69, twz + Math.cos(a) * 7.1); hand.rotation.set(0, a, 0.6); scene.add(hand); }
const ringJets = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; ringJets.push({ x: twx + Math.cos(a) * 15, y: 4, z: twz + Math.sin(a) * 9, sy: 0.9 }); }
const ringIM = addInst(new THREE.CylinderGeometry(0.25, 0.5, 8, 6), jetMat, ringJets);

// ---------- sky bridge ----------
boxAt(90, 50, 404, 210, 51.5, 418, M.sand);
boxAt(92, 51.5, 405, 208, 62, 417, new THREE.MeshStandardMaterial({ color: 0x40362c, emissive: 0xffd29a, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 }));
boxAt(90, 62, 403, 210, 63.5, 419, M.gold);
addPeople(95, 406, 205, 416, 40, 51.5);

// ---------- streetscape: lamps, trees, people on spine ----------
const lampPosts = [], lampHeads = [];
for (let z = 60; z < 650; z += 30) { if (z > 418 && z < 522) continue; [103, 197].forEach(x => { lampPosts.push({ x, y: 9, z }); lampHeads.push({ x, y: 18.5, z, sx: 1, sy: 1, sz: 1 }); }); }
for (let x = -1400; x < 1700; x += 70) { lampPosts.push({ x, y: 15, z: -62, sy: 1.6 }); lampHeads.push({ x: x - 4, y: 30, z: -62, sx: 1.6, sy: 0.8, sz: 1.6 }); lampHeads.push({ x: x + 4, y: 30, z: -62, sx: 1.6, sy: 0.8, sz: 1.6 }); }
addInst(new THREE.CylinderGeometry(0.35, 0.45, 18, 6), M.dark, lampPosts);
addInst(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffd08a, emissiveIntensity: 3.5 }), lampHeads);
// promenade people
addPeople(91, 60, 105, 418, 260); addPeople(195, 60, 209, 418, 260);
addPeople(91, 522, 105, 648, 90); addPeople(195, 522, 209, 648, 90);
addPeople(128, 172, 172, 408, 160, 1.4); addPeople(128, 532, 172, 638, 80, 1.4);
addPeople(20, 30, 280, 46, 30); // slip road footpath
// trees: side strips, Satiana median (palms), back
const palms = []; for (let x = -1400; x < 1700; x += 35) palms.push({ x, z: -62, s: 1 });
for (let z = 60; z < 750; z += 24) { if (z > 418 && z < 522) continue; palms.push({ x: 5, z, s: 0.9 }); palms.push({ x: 295, z: z + 12, s: 0.9 }); }
for (let x = 14; x < 290; x += 26) palms.push({ x, z: 48, s: 0.85 });
[[20, 426], [80, 426], [220, 426], [280, 426], [20, 514], [280, 514], [150, 615]].forEach(([x, z]) => palms.push({ x, z, s: 1.05 }));
// context houses
const houses = [], houseCol = [], winDots = [];
const houseZone = (xa, xb, za, zb, dens) => { for (let x = xa; x < xb; x += 62) for (let z = za; z < zb; z += 58) { const d = Math.hypot(x - 150, z - 400); const p = d < 900 ? dens : Math.min(0.85, dens + (d - 900) / 1500); if (rnd() > p) continue; const h = 20 + rnd() * 10; houses.push({ x: x + rnd() * 6, y: h / 2, z: z + rnd() * 6, sx: 32 + rnd() * 8, sy: h, sz: 40 }); houseCol.push(pick([0x8a7d68, 0x998c76, 0x7a6c56, 0xa39780, 0x6f6350])); if (rnd() < 0.5) winDots.push({ x: x + rnd() * 10 - 5, y: h * 0.6, z: z - 20.5, sx: 4, sy: 3, sz: 0.4 }); if (rnd() < 0.25) trees.push({ x: x + 22, z: z + 20 }); } };
// context streets grid
for (let x = -1600; x < 1900; x += 248) boxAt(x, 0, 0, x + 30, 0.08, 2600, M.asphalt, false);
for (let z = 120; z < 2600; z += 232) boxAt(-1600, 0, z, 1900, 0.08, z + 30, M.asphalt, false);
houseZone(-1600, -40, 30, 2600, 0.14); houseZone(340, 1900, 30, 2600, 0.14); houseZone(-40, 340, 860, 2600, 0.3);
addInst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), houses, houseCol);
addInst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffc47a, emissiveIntensity: 1.6 }), winDots);

// trees instanced
const trunk = [], canopy = [], canCol = [];
trees.forEach(t => { const s = 0.85 + rnd() * 0.4; trunk.push({ x: t.x, y: 7 * s, z: t.z, sy: 1.4 * s }); canopy.push({ x: t.x, y: 19 * s, z: t.z, sx: 8.5 * s, sy: 6 * s, sz: 8.5 * s }); canCol.push(pick([0x3f6a34, 0x4a7a3a, 0x557f3c, 0x5f8a42])); });
addInst(new THREE.CylinderGeometry(0.6, 0.9, 10, 6), new THREE.MeshStandardMaterial({ color: 0x4a3626 }), trunk);
addInst(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ roughness: 1, emissive: 0x2a3a12, emissiveIntensity: 0.6 }), canopy, canCol);
// palms
addInst(new THREE.CylinderGeometry(0.55, 0.9, 26, 6), new THREE.MeshStandardMaterial({ color: 0x7a6248 }), palms.map(p => ({ x: p.x, y: 13 * p.s, z: p.z, sy: p.s })));
{ const fg = new THREE.BoxGeometry(2.4, 0.25, 11); fg.translate(0, 0, 5.5); const fr = [];
  palms.forEach((p, j) => { for (let k = 0; k < 8; k++) fr.push({ x: p.x, y: 26 * p.s, z: p.z, ry: k * Math.PI / 4 + j, rx: 0.75 + (k % 2) * 0.3, sx: p.s, sy: p.s, sz: p.s }); });
  addInst(fg, new THREE.MeshStandardMaterial({ color: 0x4f7f3a, emissive: 0x1d3010, emissiveIntensity: 0.5, roughness: 0.9 }), fr); }
// umbrellas
addInst(new THREE.ConeGeometry(6, 3, 10), new THREE.MeshStandardMaterial({ roughness: 0.7, emissive: 0x331a00, emissiveIntensity: 0.4 }), umbrellas, umbCol);
// people
addInst(new THREE.CylinderGeometry(0.6, 0.95, 4.4, 8), new THREE.MeshStandardMaterial({ roughness: 0.8 }), people.map(p => ({ x: p.x, y: p.y - 0.6, z: p.z, sy: p.sy })), peopleCol);
addInst(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshStandardMaterial({ color: 0xb07a55, roughness: 0.7 }), people.map(p => ({ x: p.x, y: p.y - 0.6 + 2.2 * p.sy + 0.7, z: p.z })));
// fairy lights
addInst(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffd27a, emissiveIntensity: 3.5 }), lights);

// ---------- traffic ----------
const cars = [], carCol = [], head = [], tail = [];
const carMeta = [];
const lane = (z, dir, n, x0, x1) => { for (let i = 0; i < n; i++) { const x = x0 + rnd() * (x1 - x0); carMeta.push({ x, z, dir, x0, x1, v: z < 0 ? 55 + rnd() * 25 : (x1 - x0 > 100 ? 10 : 0) }); cars.push({ x, y: 2.6, z, sx: 14, sy: 4.6, sz: 6 }); carCol.push(pick([0xf8f9fa, 0xced4da, 0x212529, 0x495057, 0x8b1e1e, 0x1c3d6e])); head.push({ x: x + dir * 7.2, y: 2.2, z, sx: 0.4, sy: 1, sz: 5 }); tail.push({ x: x - dir * 7.2, y: 2.4, z, sx: 0.4, sy: 1, sz: 5 }); } };
lane(-112, 1, 18, -900, 1200); lane(-94, 1, 16, -900, 1200); lane(-32, -1, 18, -900, 1200); lane(-16, -1, 14, -900, 1200);
lane(18, 1, 6, 10, 290); lane(32, 1, 4, 10, 290);
lane(70, 1, 2, 110, 120);
const carIM = addInst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.4 }), cars, carCol);
const headIM = addInst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xfff4dd, emissiveIntensity: 4 }), head);
const tailIM = addInst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xff2b2b, emissiveIntensity: 4 }), tail);

// ---------- sky, light, fog ----------
const skyGeo = new THREE.SphereGeometry(9000, 32, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: { sunDir: { value: new THREE.Vector3(0.45, 0.04, 1).normalize() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
  fragmentShader: `varying vec3 vP; uniform vec3 sunDir; void main(){ float h = clamp(vP.y,0.0,1.0);
    vec3 top = vec3(0.10,0.12,0.30); vec3 mid = vec3(0.42,0.30,0.52); vec3 hor = vec3(1.0,0.58,0.36);
    vec3 c = mix(hor, mid, smoothstep(0.0,0.12,h)); c = mix(c, top, smoothstep(0.12,0.55,h));
    float s = max(dot(normalize(vP), sunDir),0.0); c += vec3(1.0,0.55,0.25)*pow(s,80.0)*0.45 + vec3(0.9,0.45,0.25)*pow(s,8.0)*0.12;
    gl_FragColor = vec4(c,1.0); }`,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));
scene.fog = new THREE.Fog(0x6e5770, 700, 3600);
scene.add(new THREE.HemisphereLight(0x9a8cc4, 0x3a2a20, 1.5));
const sun = new THREE.DirectionalLight(0xffa36b, 2.2);
sun.position.set(150 + 900, 380, 400 + 1800); sun.target.position.set(150, 0, 400);
sun.castShadow = !LITE; sun.shadow.mapSize.set(FILM ? 4096 : 2048, FILM ? 4096 : 2048);
Object.assign(sun.shadow.camera, { left: -700, right: 700, top: 700, bottom: -700, near: 10, far: 4000 }); sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0x7f8cff, 0.5); fill.position.set(-500, 300, -800); scene.add(fill);


// ---------- animation ----------
const m4 = new THREE.Matrix4();
function animate(t) {
  beams.forEach((b, i) => { b.rotation.z = b.userData.rz + Math.sin(t * 1.1 + i * 1.7) * 0.32; b.rotation.x = -2.6 + Math.sin(t * 0.8 + i) * 0.12; });
  mediaMesh.material.emissiveIntensity = 0.85 + 0.12 * Math.sin(t * 1.5);
  carMeta.forEach((c, i) => {
    const L = c.x1 - c.x0; let x = c.x + c.dir * c.v * t; x = c.x0 + (((x - c.x0) % L) + L) % L;
    m4.makeScale(14, 4.6, 6).setPosition(x, 2.6, c.z); carIM.setMatrixAt(i, m4);
    m4.makeScale(0.4, 1, 5).setPosition(x + c.dir * 7.2, 2.2, c.z); headIM.setMatrixAt(i, m4);
    m4.makeScale(0.4, 1, 5).setPosition(x - c.dir * 7.2, 2.4, c.z); tailIM.setMatrixAt(i, m4);
  });
  carIM.instanceMatrix.needsUpdate = headIM.instanceMatrix.needsUpdate = tailIM.instanceMatrix.needsUpdate = true;
  jets.forEach((j, i) => { const k = j.sy * (0.55 + 0.6 * Math.abs(Math.sin(t * 2.2 + i * 0.7))); m4.makeScale(1, k, 1).setPosition(j.x, 4 * k + 0.6, j.z); jetsIM.setMatrixAt(i, m4); });
  ringJets.forEach((j, i) => { const k = 0.5 + 0.7 * Math.abs(Math.sin(t * 1.8 + i * 0.5)); m4.makeScale(1, k, 1).setPosition(j.x, 4 * k + 0.8, j.z); ringIM.setMatrixAt(i, m4); });
  jetsIM.instanceMatrix.needsUpdate = ringIM.instanceMatrix.needsUpdate = true;
}

// ---------- flight path (shared by film and web fly-through) ----------
export const KF = [
  [0, [-700, 700, -1000], [150, 0, 450]],
  [6, [-270, 340, -340], [175, 40, 560]],
  [11, [150, 42, -75], [150, 40, 150]],
  [14.5, [138, 22, 50], [148, 24, 300]],
  [19, [109, 12, 250], [150, 20, 520]],
  [23, [110, 22, 418], [150, 20, 510]],
  [25.5, [150, 48, 452], [150, 22, 515]],
  [28.5, [255, 62, 470], [140, 16, 505]],
  [32, [330, 160, 545], [150, 60, 640]],
  [36.5, [300, 215, 600], [140, 78, 712]],
  [41, [520, 480, 1100], [150, 20, 420]],
  [46, [460, 640, 1320], [150, 0, 400]],
];
export const DURATION = 46;
const cr = (p0, p1, p2, p3, u) => 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
function pathAt(t) {
  const n = KF.length; let i = 0;
  while (i < n - 2 && t > KF[i + 1][0]) i++;
  const k0 = KF[Math.max(0, i - 1)], k1 = KF[i], k2 = KF[i + 1], k3 = KF[Math.min(n - 1, i + 2)];
  const u = Math.min(1, Math.max(0, (t - k1[0]) / (k2[0] - k1[0])));
  return { pos: [0, 1, 2].map(a => cr(k0[1][a], k1[1][a], k2[1][a], k3[1][a], u)), look: [0, 1, 2].map(a => cr(k0[2][a], k1[2][a], k2[2][a], k3[2][a], u)) };
}

export const CAPS = [
  [0.4, 6.6, 'The District FSD', 'Satiana Road, Faisalabad · concept masterplan'],
  [7.2, 13.6, 'Gateway', 'Twin G+9 towers under a woven gold canopy'],
  [14.4, 22.6, 'Textile Walk', 'Shaded arcades, kiosks and shade sails along a 120 ft green spine'],
  [23.4, 31.2, 'Ghanta Ghar Square', 'Live music, festivals and screenings for up to 2,000 people'],
  [32.0, 39.6, 'The District Mart', 'International hypermarket with a Sky Sports deck on the roof'],
  [40.4, 45.8, 'Cars below, people on top', 'About 900 marla · 469,000 sq ft of shops, food, leisure and events'],
];

const camera = new THREE.PerspectiveCamera(FILM ? 46 : 48, W / H, 1, 20000);
let composer = null;
if (!LITE) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.45, 0.92));
  composer.addPass(new OutputPass());
}
const draw = () => composer ? composer.render() : renderer.render(scene, camera);
const place = (pos, look) => { camera.position.set(...pos); camera.lookAt(...look); };

if (FILM) {
  const cap = document.getElementById('cap'), ct = document.getElementById('cap-t'), cs = document.getElementById('cap-s');
  window.setT = (t) => {
    animate(t); const p = pathAt(t); place(p.pos, p.look);
    const c = CAPS.find(c => t >= c[0] && t <= c[1]);
    if (c) { ct.textContent = c[2]; cs.textContent = c[3]; cap.style.opacity = Math.min(1, (t - c[0]) / 0.6, (c[1] - t) / 0.6); } else cap.style.opacity = 0;
    draw(); return true;
  };
  window.__ready = true;
} else {
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 25; controls.maxDistance = 2600; controls.screenSpacePanning = true;
  let tween = null, fly = null;
  const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const flyTo = (pos, look, dur = 2.4) => {
    tween = { p0: camera.position.toArray(), l0: controls.target.toArray(), p1: pos, l1: look, t0: performance.now(), dur: dur * 1000 };
  };
  const api = {
    goTo: (pos, look, dur) => { fly = null; flyTo(pos, look, dur); },
    startFly: () => { tween = null; fly = { t0: performance.now() }; window.dispatchEvent(new CustomEvent('district-fly', { detail: { on: true } })); },
    stopFly: () => { if (!fly) return; fly = null; window.dispatchEvent(new CustomEvent('district-fly', { detail: { on: false } })); },
    flying: () => !!fly,
  };
  window.district = api;
  controls.addEventListener('start', () => { tween = null; api.stopFly(); });
  place([-270, 340, -340], [175, 40, 560]); controls.target.set(175, 40, 560);
  const onResize = () => {
    W = host.clientWidth || innerWidth; H = host.clientHeight || innerHeight;
    camera.aspect = W / H; camera.updateProjectionMatrix(); renderer.setSize(W, H); if (composer) composer.setSize(W, H);
  };
  new ResizeObserver(onResize).observe(host); onResize();
  const clock = new THREE.Clock();
  const loop = () => {
    const t = clock.getElapsedTime(); animate(t);
    if (fly) {
      const ft = (performance.now() - fly.t0) / 1000;
      const p = pathAt(Math.min(ft, DURATION)); place(p.pos, p.look); controls.target.set(...p.look);
      const c = CAPS.find(c => ft >= c[0] && ft <= c[1]);
      window.dispatchEvent(new CustomEvent('district-caption', { detail: c ? { t: c[2], s: c[3] } : null }));
      if (ft > DURATION) api.stopFly();
    } else if (tween) {
      const u = Math.min(1, (performance.now() - tween.t0) / tween.dur), e = ease(u);
      const lerp = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
      camera.position.set(...lerp(tween.p0, tween.p1)); controls.target.set(...lerp(tween.l0, tween.l1));
      if (u >= 1) tween = null;
      controls.update();
    } else controls.update();
    if (!fly) { const t = controls.target; t.x = Math.min(650, Math.max(-350, t.x)); t.y = Math.min(160, Math.max(0, t.y)); t.z = Math.min(1250, Math.max(-250, t.z)); if (camera.position.y < 4) camera.position.y = 4; }
    draw(); requestAnimationFrame(loop);
  };
  progress(1, 'ready'); loop();
}
