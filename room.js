// The Echo Depths game room, in 3D: the way into the lore book. Muppet (V3) on the couch, Mimic (M4) and Pixel (M5) on
// beanbags playing CAVE BRAWL on the big TV, arcade cabinets, posters, a lava lamp, string lights; Knox (B1) behind his
// desk in the corner. Walk over, sit down at the desk, and Knox hands you the book.
// The characters are 3D models made in Blender, each with a skeleton: they play, cheer, slump, breathe, and turn
// their heads to look at you when you come near.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FightGame, ptext } from "./tvgame.js";
import { makeBook } from "./book3d.js";
import { makeArcade } from "./arcade.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

const $ = id => document.getElementById(id);
const L = window.LORE || {};
const READ = $("rread"), RWHERE = $("rwhere");
const ROOM = $("room"), CV = $("rc"), HINT = $("rhint"), PROMPT = $("rprompt"), ACT = $("ract"), ACT2 = $("ract2"),
      SAY = $("rsay"), FADE = $("rfade"), LOAD = $("rload"), DOT = $("rdot");
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 };

// ------------------------------------------------------------------------------------------------ renderer
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: CV, antialias: true, powerPreference: "high-performance" });
} catch (e) {
  window.dispatchEvent(new CustomEvent("roomfail")); throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.4;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0710);
scene.fog = new THREE.FogExp2(0x0c0814, 0.032);
const cam = new THREE.PerspectiveCamera(68, 1, 0.05, 60);
cam.rotation.order = "YXZ";
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.55, 0.72);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const manager = new THREE.LoadingManager();
// (the start screen's loading bar: the models download is most of it, then textures, then the shaders get built)
const PROG = { m: 0, i: 0 }, MODELS_BYTES = 4085466;
const report = () => window.dispatchEvent(new CustomEvent("roomprogress", { detail: 0.12 + 0.66 * PROG.m + 0.14 * PROG.i }));
manager.onProgress = (u, a, b) => { PROG.i = b ? a / b : 0; report() };
let loadedOnce = false;
manager.onLoad = () => {
  LOAD.hidden = true; ROOM.classList.add("ready"); if (loadedOnce) return; loadedOnce = true;
  const fin = () => window.dispatchEvent(new CustomEvent("roomloaded"));
  try { (renderer.compileAsync ? renderer.compileAsync(scene, cam) : Promise.resolve(renderer.compile(scene, cam))).then(fin, fin) } catch (e) { fin() }
};
const TL = new THREE.TextureLoader(manager);
function img(u, o = {}) { return Object.assign(copyOf(u), o) }
// one load per picture; every copy of it (its own UV offset) is updated once the picture is in
const LOADED = new Map();
function copyOf(u) {
  let b = LOADED.get(u);
  if (!b) {
    b = { copies: [] };
    b.tex = TL.load(u, () => b.copies.forEach(c => { c.needsUpdate = true }));
    b.tex.colorSpace = THREE.SRGBColorSpace; LOADED.set(u, b);
  }
  const c = b.tex.clone(); c.anisotropy = 4; b.copies.push(c);
  if (b.tex.image) c.needsUpdate = true;
  return c;
}
function canvasTex(w, h, draw, { nearest = false, repeat = null } = {}) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false } else t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]) }
  t.userData.g = g; t.userData.c = c;
  return t;
}
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.92, metalness: 0 }, o));
const glow = (o) => new THREE.MeshBasicMaterial(Object.assign({ toneMapped: false }, o));
function box(w, h, d, mat, x, y, z, parent = scene) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m }
function plane(w, h, mat, x, y, z, ry = 0, parent = scene) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m }

// ------------------------------------------------------------------------------------------------ hand-drawn textures
function rock(g, w, h, base, light, ink, n = 46) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {                       // (rough stones, each a lighter blob with an inked edge)
    const cx = rand() * w, cy = rand() * h, r = 18 + rand() * 46, k = 6 + Math.floor(rand() * 4);
    g.beginPath();
    for (let j = 0; j < k; j++) { const a = (j / k) * Math.PI * 2, rr = r * (0.7 + rand() * 0.45); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.75) }
    g.closePath(); g.fillStyle = rand() < 0.5 ? light : base; g.fill();
    g.lineWidth = 3; g.strokeStyle = ink; g.stroke();
    g.beginPath(); g.moveTo(cx - r * 0.5, cy - r * 0.3); g.quadraticCurveTo(cx, cy - r * 0.55, cx + r * 0.4, cy - r * 0.35);
    g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,.06)"; g.stroke();
  }
}
const rockTex = canvasTex(512, 512, (g, w, h) => rock(g, w, h, "#2e2848", "#3a3258", "#120f1e"), { repeat: [1, 1] });
const ceilTex = canvasTex(512, 512, (g, w, h) => rock(g, w, h, "#16121f", "#1c1728", "#0a0810", 30), { repeat: [3, 2.5] });
const floorTex = canvasTex(512, 512, (g, w, h) => {
  for (let r = 0; r < 8; r++) {                      // (worn planks)
    let x = -rand() * 200;
    while (x < w) {
      const len = 160 + rand() * 220, l = 22 + rand() * 8;
      g.fillStyle = `hsl(${20 + rand() * 8},${28 + rand() * 10}%,${l}%)`; g.fillRect(x, r * 64, len, 64);
      g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1.2;
      for (let k = 0; k < 5; k++) { const y = r * 64 + 8 + rand() * 48; g.beginPath(); g.moveTo(x + 6, y); g.bezierCurveTo(x + len * 0.3, y + rand() * 6 - 3, x + len * 0.6, y + rand() * 6 - 3, x + len - 6, y); g.stroke() }
      g.fillStyle = "#120c08"; g.fillRect(x, r * 64, 3, 64);
      g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(x + 10, r * 64 + 10, 3, 3); g.fillRect(x + 10, r * 64 + 50, 3, 3);
      x += len;
    }
    g.fillStyle = "#120c08"; g.fillRect(0, r * 64 + 62, w, 3);
  }
}, { repeat: [5, 4] });
const rugTex = canvasTex(512, 320, (g, w, h) => {
  g.fillStyle = "#3a1d48"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#c9a24a"; g.lineWidth = 8; g.strokeRect(18, 18, w - 36, h - 36);
  g.strokeStyle = "#6e3a7e"; g.lineWidth = 14; g.strokeRect(40, 40, w - 80, h - 80);
  g.fillStyle = "#6e3a7e";
  for (let x = 70; x < w - 70; x += 36) { g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 18, h / 2 - 22); g.lineTo(x + 36, h / 2); g.lineTo(x + 18, h / 2 + 22); g.fill() }
  g.fillStyle = "rgba(0,0,0,.18)"; for (let i = 0; i < 900; i++) g.fillRect(rand() * w, rand() * h, 2, 2);
});
const woodTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#5a3a24"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(30,16,8,.45)"; g.lineWidth = 2;
  for (let i = 0; i < 26; i++) { const y = rand() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rand() * 14 - 7, w * 0.7, y + rand() * 14 - 7, w, y + rand() * 8 - 4); g.stroke() }
  g.strokeStyle = "rgba(255,220,170,.08)"; for (let i = 0; i < 10; i++) { const y = rand() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 3); g.stroke() }
}, { repeat: [1, 1] });
const couchTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#7a3a2a"; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(0,0,0,.12)"; for (let i = 0; i < 700; i++) g.fillRect(rand() * w, rand() * h, 2, 2);
  g.strokeStyle = "rgba(40,10,6,.5)"; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
});
const cabTex = (col) => canvasTex(128, 256, (g, w, h) => {
  g.fillStyle = "#1c1828"; g.fillRect(0, 0, w, h);
  g.fillStyle = col; g.fillRect(0, h * 0.62, w, 10); g.fillRect(0, h * 0.62 + 16, w, 4);
  g.beginPath(); g.moveTo(0, h * 0.15); g.lineTo(w * 0.6, h * 0.08); g.lineTo(w, h * 0.2); g.lineTo(w, h * 0.24); g.lineTo(w * 0.6, h * 0.12); g.lineTo(0, h * 0.19); g.fill();
  g.strokeStyle = "#0a0810"; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
});

// ------------------------------------------------------------------------------------------------ the room
const RW = 10, RD = 8, RH = 3.2;
{
  const wallMat = (rw, rh) => { const t = rockTex.clone(); t.needsUpdate = true; t.repeat.set(rw / 2.6, rh / 2.6); t.wrapS = t.wrapT = THREE.RepeatWrapping; return std({ map: t, roughness: 1 }) };
  plane(RW, RH, wallMat(RW, RH), 0, RH / 2, -RD / 2, 0);
  plane(RW, RH, wallMat(RW, RH), 0, RH / 2, RD / 2, Math.PI);
  plane(RD, RH, wallMat(RD, RH), -RW / 2, RH / 2, 0, Math.PI / 2);
  plane(RD, RH, wallMat(RD, RH), RW / 2, RH / 2, 0, -Math.PI / 2);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), std({ map: floorTex, roughness: 0.85 })); fl.rotation.x = -Math.PI / 2; scene.add(fl);
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), std({ map: ceilTex, roughness: 1 })); ce.rotation.x = Math.PI / 2; ce.position.y = RH; scene.add(ce);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.9), std({ map: rugTex })); rug.rotation.x = -Math.PI / 2; rug.position.set(-1, 0.005, -0.9); scene.add(rug);
  // stalactites
  const stM = std({ color: 0x2a2238, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const r = 0.08 + rand() * 0.18, h = 0.25 + rand() * 0.6;
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), stM); c.rotation.x = Math.PI;
    c.position.set(-4.6 + rand() * 9.2, RH - h / 2 + 0.02, -3.7 + rand() * 7.4); scene.add(c);
  }
  // rock lumps along the bottom of the walls
  const lumpM = std({ color: 0x1e1a2c, flatShading: true });
  for (let i = 0; i < 30; i++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15 + rand() * 0.25, 0), lumpM);
    const side = Math.floor(rand() * 4), u = rand() * 2 - 1;
    s.position.set(side < 2 ? u * 4.8 : (side === 2 ? -4.95 : 4.95), 0.05, side < 2 ? (side ? 3.95 : -3.95) : u * 3.8);
    s.scale.y = 0.6; s.rotation.set(rand() * 3, rand() * 3, rand() * 3); scene.add(s);
  }
}
const ambient = new THREE.HemisphereLight(0x7a6ab0, 0x2a1a30, 1.15); scene.add(ambient);
for (const [x, z, c, i] of [[-1.2, -0.3, 0x6a58b8, 2.4], [2.6, 1.8, 0x7a5a9a, 1.8]]) { const l = new THREE.PointLight(c, i, 7.5, 1.5); l.position.set(x, 2.9, z); scene.add(l) }

// glowing cave mushrooms (the Depths' own light)
function mushrooms(x, z, n, col) {
  const cap = glow({ color: new THREE.Color(col).multiplyScalar(1.6) }), stem = std({ color: 0xbfb8a8 });
  for (let i = 0; i < n; i++) {
    const h = 0.08 + rand() * 0.16, r = 0.04 + rand() * 0.06, px = x + (rand() - 0.5) * 0.5, pz = z + (rand() - 0.5) * 0.5;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.25, r * 0.3, h, 6), stem); s.position.set(px, h / 2, pz); scene.add(s);
    const c = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), cap); c.position.set(px, h, pz); scene.add(c);
  }
  if (n >= 7) { const l = new THREE.PointLight(col, 1.2, 2.6, 2); l.position.set(x, 0.3, z); scene.add(l) }
}
mushrooms(-4.5, 3.5, 7, 0x4ae0d0); mushrooms(4.4, -3.5, 5, 0x7af07a); mushrooms(-4.5, -3.4, 4, 0xb07aff);

// ------------------------------------------------------------------------------------------------ the TV and CAVE BRAWL
const TVX = -1;
const tvCanvas = document.createElement("canvas"); tvCanvas.width = 192; tvCanvas.height = 108;
const tvTex = new THREE.CanvasTexture(tvCanvas); tvTex.colorSpace = THREE.SRGBColorSpace;
tvTex.magFilter = THREE.NearestFilter; tvTex.minFilter = THREE.NearestFilter; tvTex.generateMipmaps = false;
const game = new FightGame(tvCanvas, e => onGame(e));
{
  box(2.9, 0.5, 0.55, std({ map: woodTex, color: 0x6a4a3a }), TVX, 0.25, -3.68);                    // the low cabinet
  const frame = std({ color: 0x241c30, roughness: 0.6 });
  box(2.4, 1.5, 0.28, frame, TVX, 1.28, -3.75);                                                       // the TV
  box(2.46, 0.06, 0.3, std({ color: 0x3a2e4a }), TVX, 2.04, -3.75);
  plane(2.14, 1.2, glow({ map: tvTex, color: 0xffffff }), TVX, 1.3, -3.6);
  for (const dx of [-0.85, 0.85]) box(0.12, 0.1, 0.2, frame, TVX + dx, 0.55, -3.7);                  // (its feet)
  const con = img("img/room/console.webp"); plane(0.75, 0.27, std({ map: con, transparent: true, alphaTest: 0.3 }), TVX + 0.95, 0.64, -3.45);
  const snack = img("img/room/snacks.webp"); plane(0.95, 0.18, std({ map: snack, transparent: true, alphaTest: 0.3 }), TVX - 0.2, 0.09, -1.95, 0).rotation.x = -0.25;
}
const tvLight = new THREE.PointLight(0x9a50ff, 5.5, 8, 1.6); tvLight.position.set(TVX, 1.3, -3.0); scene.add(tvLight);

// string lights over the TV, the GAME ON sign
{
  const cols = [0xff5a5a, 0xffd24a, 0x5affa0, 0x5ac8ff, 0xff7af0];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), x = -3.8 + u * 5.6, y = 2.78 - Math.sin(u * Math.PI * 3) ** 2 * 0.22;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), glow({ color: new THREE.Color(cols[i % 5]).multiplyScalar(2.2) }));
    b.position.set(x, y, -3.9); scene.add(b);
  }
  const wire = new THREE.CatmullRomCurve3(Array.from({ length: 30 }, (_, i) => { const u = i / 29; return new THREE.Vector3(-3.8 + u * 5.6, 2.8 - Math.sin(u * Math.PI * 3) ** 2 * 0.22, -3.92) }));
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(wire, 80, 0.006, 4), new THREE.MeshBasicMaterial({ color: 0x0a0a0a })));
  box(1.25, 0.82, 0.04, std({ color: 0x14101c }), 2.75, 2.05, -3.97);
  const neon = img("img/room/neon.webp");
  const nm = glow({ map: neon, transparent: true, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false });
  plane(1.1, 0.68, nm, 2.75, 2.05, -3.94); scene.userData.neon = nm;
  const nl = new THREE.PointLight(0xff4ab0, 2.2, 4, 2); nl.position.set(2.75, 2.0, -3.4); scene.add(nl); scene.userData.neonL = nl;
}
// posters (the Echo Depths game room's own)
{
  const P = { invaders: [0, 480, 640], kong: [480, 480, 640], band: [960, 480, 640], racer: [1440, 480, 640], gamers: [1920, 440, 300] };
  const poster = (k, x, y, z, ry, s = 1, tilt = 0) => {
    const [px, w, h] = P[k];
    const t = copyOf("img/room/posters.webp"); t.repeat.set(w / 2360, h / 640); t.offset.set(px / 2360, (640 - h) / 640);
    const m = plane(w / 800 * s, h / 800 * s, std({ map: t, transparent: true, alphaTest: 0.2 }), x, y, z, ry); m.rotation.z = tilt;
  };
  poster("invaders", -3.6, 1.6, -3.97, 0, 1, 0.04);
  poster("kong", -4.97, 1.75, 1.2, Math.PI / 2, 1, -0.03);
  poster("racer", -4.97, 1.7, 2.6, Math.PI / 2, 1, 0.05);
  poster("band", 4.97, 1.75, -1.6, -Math.PI / 2, 1, 0.03);
  poster("gamers", -2.6, 1.55, 3.96, Math.PI, 0.9, -0.05);
}
// the door (the way in), on the back wall
{
  box(1.1, 2.15, 0.12, std({ map: woodTex, color: 0x8a6a50 }), -2.6, 1.075, 3.96);
  box(0.08, 0.08, 0.08, std({ color: 0xc9a24a, metalness: 0.6, roughness: 0.4 }), -2.15, 1.0, 3.88);
}

// ------------------------------------------------------------------------------------------------ arcade cabinets
const ARC = [];
function arcade(z, title, col, kind) {
  const x = -4.6, g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.PI / 2; scene.add(g);
  const side = cabTex(col);
  box(0.74, 1.86, 0.72, std({ map: side }), 0, 0.93, 0, g);
  const mq = canvasTex(256, 64, (c, w, h) => {
    c.fillStyle = "#0e0a16"; c.fillRect(0, 0, w, h); c.fillStyle = col; c.globalAlpha = 0.25; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
    c.font = "bold 34px Poppins, Arial, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillStyle = "#fff"; c.shadowColor = col; c.shadowBlur = 12; c.fillText(title, w / 2, h / 2 + 2);
  });
  box(0.76, 0.24, 0.22, glow({ map: mq, color: 0x8a8a8a }), 0, 1.78, 0.3, g);
  const scr = canvasTex(128, 96, () => {}, { nearest: true });
  const sm = plane(0.56, 0.44, glow({ map: scr }), 0, 1.37, 0.41, 0, g); sm.rotation.x = -0.16;   // (far enough out that its top, tilted back, stays clear of the cabinet)
  const panel = box(0.74, 0.07, 0.34, std({ color: 0x2a2236 }), 0, 0.98, 0.46, g); panel.rotation.x = 0.35;
  for (const [bx, c] of [[0.08, 0xff4a5a], [0.18, 0x4ad8ff], [0.28, 0xffd24a]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12), glow({ color: new THREE.Color(c).multiplyScalar(1.4) })); b.position.set(bx, 1.03, 0.47); g.add(b);
  }
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), std({ color: 0x111111 })); stick.position.set(-0.18, 1.06, 0.46); g.add(stick);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), std({ color: 0xc8202a, roughness: 0.4 })); knob.position.set(-0.18, 1.11, 0.46); g.add(knob);
  if (kind === "invaders") { const l = new THREE.PointLight(0x9a7aff, 2.2, 4, 1.8); l.position.set(0.0, 1.3, 1.0); g.add(l) }   // (one light for the row)
  ARC.push({ tex: scr, kind, t: rand() * 10, col, title, z, game: makeArcade(kind) });
}
arcade(-2.6, "CAVE KONG", "#ff5a8a", "kong");
arcade(-1.6, "INVADERS", "#58e06e", "invaders");
arcade(-0.6, "DEPTH RACER", "#3fd6e0", "racer");
function drawArcade(a, dt) {
  a.t += dt;
  const g = a.tex.userData.g, w = 128, h = 96, t = a.t;
  g.fillStyle = "#06040c"; g.fillRect(0, 0, w, h);
  if (a.kind === "invaders") {
    const ox = Math.round(Math.sin(t * 0.8) * 16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) {
      g.fillStyle = ["#58e06e", "#ffd24a", "#ff5a8a", "#3fd6e0"][r];
      const x = 22 + c * 13 + ox, y = 12 + r * 11 + (Math.floor(t * 2) % 2);
      g.fillRect(x, y, 8, 5); g.fillRect(x + 1, y + 5, 2, 2); g.fillRect(x + 5, y + 5, 2, 2);
    }
    const sx = 64 + Math.round(Math.sin(t * 1.7) * 40);
    g.fillStyle = "#e8e8f0"; g.fillRect(sx - 5, 84, 11, 4); g.fillRect(sx - 1, 80, 3, 4);
    g.fillStyle = "#fff"; const by = 78 - ((t * 120) % 70); g.fillRect(sx, by, 1, 4);
    ptext(g, "SCORE " + String(Math.floor(t * 37) % 10000).padStart(4, "0"), 4, 2, 1, "#fff", null);
  } else if (a.kind === "racer") {
    const sky = g.createLinearGradient(0, 0, 0, 48); sky.addColorStop(0, "#2a1846"); sky.addColorStop(1, "#ff7a4c"); g.fillStyle = sky; g.fillRect(0, 0, w, 48);
    g.fillStyle = "#ffb04c"; g.beginPath(); g.arc(64, 44, 16, Math.PI, 0); g.fill();
    g.fillStyle = "#2a1846"; for (let k = 0; k < 4; k++) g.fillRect(44, 34 + k * 4, 40, 1);
    g.fillStyle = "#3a2a5e"; g.fillRect(0, 48, w, 48);
    g.fillStyle = "#14101e"; g.beginPath(); g.moveTo(60, 48); g.lineTo(68, 48); g.lineTo(118, 96); g.lineTo(10, 96); g.fill();
    g.fillStyle = "#ffd84a";
    for (let k = 0; k < 6; k++) { const u = ((k / 6 + t * 0.8) % 1), y = 48 + u * u * 48, hw = 0.5 + u * 2; g.fillRect(64 - hw, y, hw * 2, 1 + u * 5) }
    const cx = 64 + Math.round(Math.sin(t * 1.3) * 18);
    g.fillStyle = "#ff3a5a"; g.fillRect(cx - 9, 80, 18, 8); g.fillStyle = "#111"; g.fillRect(cx - 9, 87, 4, 3); g.fillRect(cx + 5, 87, 4, 3);
  } else {
    g.fillStyle = "#ff5a8a";
    for (let k = 0; k < 4; k++) { const y = 26 + k * 18; g.save(); g.translate(0, y); g.rotate(k % 2 ? 0.05 : -0.05); g.fillRect(10, 0, 108, 3); g.restore() }
    g.fillStyle = "#c98a3a"; g.fillRect(14, 10, 12, 14);
    const u = (t * 0.25) % 1, lvl = Math.floor(u * 4), xx = lvl % 2 ? 110 - ((u * 4) % 1) * 96 : 14 + ((u * 4) % 1) * 96;
    g.fillStyle = "#8a5a2a"; g.beginPath(); g.arc(xx, 22 + lvl * 18, 4, 0, 7); g.fill();
    g.fillStyle = "#3fd6e0"; g.fillRect(60 + Math.round(Math.sin(t * 2) * 30), 82, 5, 7);
  }
  g.fillStyle = "rgba(0,0,0,.25)"; for (let y = 0; y < h; y += 2) g.fillRect(0, y, w, 1);
  a.tex.needsUpdate = true;
}

// a shelf of old TVs on the east wall, static and a game title
const SMALL = [];
{
  box(2.2, 0.05, 0.5, std({ map: woodTex }), 2.4, 1.05, 3.72);
  for (const [x, c] of [[1.7, 0x6e4a30], [2.4, 0x5a5664], [3.1, 0xc9bc9c]]) {
    box(0.5, 0.4, 0.46, std({ color: c, roughness: 0.6 }), x, 1.28, 3.72);
    const t = canvasTex(64, 48, () => {}, { nearest: true });
    plane(0.34, 0.26, glow({ map: t }), x, 1.3, 3.48, Math.PI);
    SMALL.push(t);
  }
  box(0.04, 1.05, 0.04, std({ color: 0x2a1a10 }), 1.35, 0.52, 3.72); box(0.04, 1.05, 0.04, std({ color: 0x2a1a10 }), 3.45, 0.52, 3.72);
}
function drawSmall(i, t) {
  const tx = SMALL[i], g = tx.userData.g;
  if (i === 1) {
    g.fillStyle = "#1a0a2a"; g.fillRect(0, 0, 64, 48);
    ptext(g, "1820", 32, 10, 2, "#ffd24a", "#000", "center");
    if (Math.floor(t * 2) % 2) ptext(g, "PRESS START", 32, 34, 1, "#fff", null, "center");
  } else {
    const d = g.createImageData(64, 48);
    for (let k = 0; k < d.data.length; k += 4) { const v = Math.random() * (i ? 150 : 110); d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255 }
    g.putImageData(d, 0, 0);
  }
  tx.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------------ the couch, beanbags, lava lamp
{
  const cm = std({ map: couchTex });
  const cx = -1, cz = 0.75;
  box(2.4, 0.42, 0.9, cm, cx, 0.21, cz);                     // seat
  box(2.4, 0.9, 0.24, cm, cx, 0.52, cz + 0.42);              // back
  box(0.26, 0.62, 0.9, cm, cx - 1.2, 0.31, cz); box(0.26, 0.62, 0.9, cm, cx + 1.2, 0.31, cz);
  for (const dx of [-0.6, 0.6]) { const c = box(1.08, 0.07, 0.78, std({ map: couchTex, color: 0xd09080 }), cx + dx, 0.435, cz - 0.04); c.geometry.translate(0, 0, 0) }
  const bb = (x, z, col) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 16), std({ color: col, roughness: 0.8 })); m.scale.set(1.08, 0.45, 1); m.position.set(x, 0.19, z); scene.add(m) };
  bb(-2.35, -1.17, 0x5e3a8a); bb(0.35, -1.17, 0x2e6a5a);
  // the lava lamp on its crate, by the couch
  box(0.45, 0.45, 0.45, std({ map: woodTex, color: 0x9a7050 }), 0.75, 0.225, 1.15);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.2, 12), std({ color: 0x3e3a48, metalness: 0.4, roughness: 0.5 })); base.position.set(0.75, 0.55, 1.15); scene.add(base);
  const glass = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.3, 8, 16), glow({ color: new THREE.Color(0xff3ab0).multiplyScalar(1.3), transparent: true, opacity: 0.9 }));
  glass.position.set(0.75, 0.86, 1.15); scene.add(glass);
  const blobs = [];
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), glow({ color: 0xffb0e0 })); b.position.set(0.75, 0.8, 1.15); scene.add(b); blobs.push(b) }
  scene.userData.blobs = blobs;
  const ll = new THREE.PointLight(0xff3ab0, 2.4, 3.4, 2); ll.position.set(0.75, 1.0, 1.0); scene.add(ll); scene.userData.lavaL = ll;
}

// ------------------------------------------------------------------------------------------------ Knox's desk, the chair, the book
const DESK = new THREE.Vector3(4.05, 0, 0.9), CHAIR = new THREE.Vector3(2.85, 0, 0.9);      // (the desk against the east wall)
{
  const dm = std({ map: woodTex, color: 0x9a7050 });
  box(0.82, 0.78, 1.8, dm, DESK.x, 0.39, DESK.z);
  box(0.9, 0.05, 1.9, std({ map: woodTex, color: 0xb08060 }), DESK.x, 0.8, DESK.z).receiveShadow = true;
  // a candle, his ink and quill, papers and a stack of books
  const cand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.16, 10), std({ color: 0xe8dcc0 })); cand.position.set(DESK.x + 0.22, 0.905, DESK.z - 0.82); scene.add(cand);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), glow({ color: new THREE.Color(0xffb040).multiplyScalar(2.5) })); flame.scale.y = 1.8; flame.position.set(DESK.x + 0.22, 1.01, DESK.z - 0.82); scene.add(flame);
  scene.userData.flame = flame;
  const pm = std({ color: 0xe2d0a8 });
  for (let i = 0; i < 4; i++) { const p = box(0.29, 0.004, 0.21, pm, DESK.x - 0.05 + rand() * 0.15, 0.826 + i * 0.002, DESK.z + 0.5 + rand() * 0.2); p.rotation.y = rand() - 0.5 }
  const cols = [0x6a2a1a, 0x2a3a5a, 0x4a3a1a, 0x5a1a2a];
  for (let i = 0; i < 4; i++) box(0.32, 0.06, 0.24, std({ color: cols[i] }), DESK.x + 0.2, 0.855 + i * 0.062, DESK.z + 0.72).rotation.y = (rand() - 0.5) * 0.3;
  const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.06, 10), std({ color: 0x101018, roughness: 0.2 })); ink.position.set(DESK.x + 0.25, 0.855, DESK.z - 0.6); scene.add(ink);
  const quill = box(0.008, 0.008, 0.2, std({ color: 0xeae4d8 }), DESK.x + 0.27, 0.93, DESK.z - 0.56); quill.rotation.set(0.6, 0.5, 0);
  // the chair, facing the desk
  const ch = std({ map: woodTex, color: 0x7a5038 });
  box(0.48, 0.05, 0.5, ch, CHAIR.x, 0.47, CHAIR.z);
  for (const [dx, dz] of [[-0.2, -0.21], [0.2, -0.21], [-0.2, 0.21], [0.2, 0.21]]) box(0.04, 0.47, 0.04, ch, CHAIR.x + dx, 0.235, CHAIR.z + dz);
  box(0.04, 0.5, 0.5, ch, CHAIR.x - 0.23, 0.74, CHAIR.z);
}
const candleL = new THREE.PointLight(0xffa040, 2.2, 5, 1.8); candleL.position.set(DESK.x + 0.1, 1.25, DESK.z - 0.75); scene.add(candleL);
// the candle's light on the book, with shadows (the turning page throws one); a soft lamp over your shoulder while you read
const deskSpot = new THREE.SpotLight(0xffd8a8, 3, 4, 0.75, 0.6, 1.4); deskSpot.position.set(DESK.x + 0.22, 1.5, DESK.z - 0.85); deskSpot.target.position.set(DESK.x - 0.12, 0.8, DESK.z - 0.1);
deskSpot.castShadow = true; deskSpot.shadow.mapSize.set(1024, 1024); deskSpot.shadow.camera.near = 0.2; deskSpot.shadow.camera.far = 3; deskSpot.shadow.bias = -0.0006; deskSpot.shadow.radius = 5; scene.add(deskSpot); scene.add(deskSpot.target);
const readL = new THREE.PointLight(0xfff0dc, 0, 2.2, 1.6); readL.position.set(DESK.x - 0.5, 1.5, DESK.z - 0.05); scene.add(readL);
// the book: the lore book's own leather, brass corners, the arch on its cover
const bookDraw = (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#6a3a24"); gr.addColorStop(1, "#3a2014"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.setLineDash([6, 6]); g.strokeStyle = "rgba(230,190,140,.35)"; g.lineWidth = 2; g.strokeRect(12, 12, w - 24, h - 24); g.setLineDash([]);
  g.fillStyle = "#c9a24a"; for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 34 * sx, y); g.lineTo(x, y + 34 * sy); g.fill() }
  g.strokeStyle = "#e2c47e"; g.lineWidth = 6; g.beginPath(); g.moveTo(78, 170); g.bezierCurveTo(78, 100, 108, 70, 128, 70); g.bezierCurveTo(148, 70, 178, 100, 178, 170); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(104, 170); g.bezierCurveTo(104, 124, 116, 104, 128, 104); g.bezierCurveTo(140, 104, 152, 124, 152, 170); g.stroke();
  g.fillStyle = "#e2c47e"; g.font = "28px 'IM Fell English SC', Georgia, serif"; g.textAlign = "center"; g.fillText("The Lore Book", w / 2, 230);
};
const bookTex = canvasTex(768, 1020, g => { g.scale(3, 3); bookDraw(g, 256, 340) });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { const g = bookTex.userData.g; g.setTransform(3, 0, 0, 3, 0, 0); bookDraw(g, 256, 340); bookTex.needsUpdate = true });
const B3 = makeBook({ THREE, renderer, host: ROOM, coverTex: bookTex,
  onTurn: (key, label, i, n) => { lastKey = key; RWHERE.textContent = label; $("rprev").disabled = i <= 0; $("rnext").disabled = i >= n - 1 },
  onChapter: k => { if (k) { L.setMusic && L.setMusic(k); document.documentElement.dataset.ch = k } },
  onStrike: () => {                                  // Artemiy's lightning: the room lights up, everyone jumps
    if (!sky) { sky = document.createElement("div"); sky.className = "skyflash"; ROOM.append(sky) }
    for (const k in CH) { const c = CH[k]; c.kick = 1; c.oo = 1; c.ruf = 1 } if (CH.pixel) CH.pixel.gl = 2;
  } });
const book = B3.group;
let lastKey = "contents", sky = null, zapWas = 0, readV = 0;
const flashL = new THREE.PointLight(0xd8d0ff, 0, 9, 1.2); flashL.position.set(DESK.x - 0.6, 2.6, DESK.z); scene.add(flashL);
book.visible = false; scene.add(book);

// ------------------------------------------------------------------------------------------------ the characters (3D models, built in Blender)
// Muppet on the couch, Mimic and Pixel on the beanbags with their controllers, Knox standing at his desk. Their heads
// are their own objects: they turn to look at you when you come near, and react to the fight on the TV.
const CH = {};
// The model decoder is one of the page's own files (draco/): the page may not fetch from other hosts.
const wasmOK = (() => { try { new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); return true } catch (e) { return false } })();
const decoder = type => { const d = new DRACOLoader(); d.setDecoderPath("draco/"); d.setDecoderConfig({ type }); return d };
const gltf = new GLTFLoader(manager); gltf.setDRACOLoader(decoder(wasmOK ? "wasm" : "js"));
const got = {};
let modelsDone = false;
const modelsEnd = () => { if (!modelsDone) { modelsDone = true; manager.itemEnd("models") } };
const onPolos = (g => {
  if (got.polos) return; got.polos = 1; setTimeout(() => got.book && modelsEnd(), 0);
  const place = (name, x, z, ry) => {
    const o = g.scene.getObjectByName(name); if (!o) return;
    o.position.set(x, 0, z); o.rotation.set(0, ry, 0); scene.add(o);
    const head = o.getObjectByName(name + "_head");
    CH[name] = { root: o, head, hy: head.position.y, yaw: 0, pitch: 0, kick: 0, joy: 0, sad: 0, t: rand() * 10 };
    rigUp(CH[name], name, o, head);
    o.traverse(m => { if (m.isMesh && m.material.emissive && m.material.emissive.getHex() === 0) { m.material = m.material.clone(); m.material.emissive.copy(m.material.color); m.material.emissiveIntensity = 0.2 } });
  };
  place("muppet", -1, 0.6, Math.PI); place("mimic", -2.35, -1.25, Math.PI); place("pixel", 0.35, -1.25, Math.PI); place("knox", DESK.x + 0.66, DESK.z, -Math.PI / 2);
  if (CH.pixel) { CH.pixel.glitch = CH.pixel.root.getObjectByName("pixel_glitch"); CH.pixel.gl = 0 }
  if (CH.knox) CH.knox.root.traverse(m => { if (m.isMesh && /knox_(lens|hot)/.test(m.material.name)) (CH.knox.eyes = CH.knox.eyes || []).push(m.material) });
});
const onBook = (g => { if (got.book) return; got.book = 1; setTimeout(() => got.polos && modelsEnd(), 0); const L = g.scene.getObjectByName("board_L"), R = g.scene.getObjectByName("board_R"); if (L && R) B3.setBoards(L, R) });
// (the models travel as two JSON files: the two .glb files from Blender, base64; the polos' one is cut in two, and
// the second half is in models2.json)
manager.itemStart("models");
setTimeout(modelsEnd, 45000);                       // (never leave the loading bar hanging)
const MODEL_FILES = ["models/models.json", "models/models2.json"], gotBytes = [0, 0];
const getJson = (u, i) => fetch(u).then(async r => {
  if (!r.ok) throw new Error("models " + r.status);
  let txt;
  if (r.body && r.body.getReader) {
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; gotBytes[i] = n; PROG.m = Math.min(1, (gotBytes[0] + gotBytes[1]) / MODELS_BYTES); report() }
    const all = new Uint8Array(n); let o = 0; for (const q of parts) { all.set(q, o); o += q.length } txt = new TextDecoder().decode(all);
  } else txt = await r.text();
  return JSON.parse(txt);
});
Promise.all(MODEL_FILES.map(getJson)).then(([a, b]) => { PROG.m = 1; report(); return { book: a.book, polos: a.polos + b.polos } }).then(j => {
  const buf = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer;
  const all = () => { if (!got.polos) gltf.parse(buf(j.polos), "", onPolos, e => { console.warn("polos", e); modelsEnd() }); if (!got.book) gltf.parse(buf(j.book), "", onBook, e => { console.warn("book", e); modelsEnd() }) };
  all();
  // if the fast decoder never answers, try once more with the plain-JavaScript one
  if (wasmOK) setTimeout(() => { if (!got.polos || !got.book) { gltf.setDRACOLoader(decoder("js")); all() } }, 12000);
}).catch(e => { console.warn(e); modelsEnd() });
// Every body has a skeleton from Blender. The poses are made here, each frame, in the character's own axes
// (x: to its left, y: up, z: the way it faces): bend() adds a turn to a bone on top of the way it was modelled.
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
const nz = (t, s) => Math.sin(t * 1.3 + s) * 0.5 + Math.sin(t * 2.9 + s * 1.7) * 0.3 + Math.sin(t * 4.7 + s * 2.3) * 0.2;
const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u) };
function rigUp(c, name, o, head) {
  c.bones = {}; c.P = {}; c.seed = rand() * 20;
  Object.assign(c, { jv: 0, sv: 0, mash: 0, hx: 0, hw: 0, hr: 0, oo: 0, point: 0, pointing: 0, pointT: 4 + rand() * 6, sacT: 0, bx: 0, bw: 0, br: 0, tx: 0, tw: 0, tr: 0,
    flick: 0, flickT: 3, ruf: 0, rufT: 6, peck: 0, peckT: 8, give: 0, near: false });
  o.updateMatrixWorld(true);
  const rq = o.getWorldQuaternion(new THREE.Quaternion()).invert();
  o.traverse(b => {
    if (b.isSkinnedMesh) b.frustumCulled = false;   // (their stored bounds are in Blender's space, so off-screen culling would hide them by mistake)
    if (!b.isBone) return;
    const W = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(rq), k = b.name.replace(name + "_", "");
    b.userData.rest = { q0: b.quaternion.clone(), W, Wi: W.clone().invert() }; c.bones[k] = b; c.P[k] = [0, 0, 0];
  });
  // the head rides on the neck, in a socket that keeps the head's own axes, so it can still turn to look at you
  if (c.bones.neck) { const sock = new THREE.Group(); sock.position.copy(head.position); o.add(sock); sock.updateMatrixWorld(true); c.bones.neck.attach(sock); sock.add(head); head.position.set(0, 0, 0) }
}
function bend(c, k, x, y, z) { const a = c.P[k]; if (a) { a[0] += x; a[1] += y || 0; a[2] += z || 0 } }
function applyPose(c) {
  for (const k in c.bones) {
    const b = c.bones[k], u = b.userData.rest, a = c.P[k];
    if (a[0] || a[1] || a[2]) { _q.setFromEuler(_e.set(a[0], a[1], a[2], "YXZ")); b.quaternion.copy(u.q0).multiply(u.Wi).multiply(_q).multiply(u.W) } else b.quaternion.copy(u.q0);
    a[0] = a[1] = a[2] = 0;
  }
}
// Mimic and Pixel play: they lean with the fight, mash the buttons, jab forward when they land a hit,
// throw their arms up when they win a round and slump when they lose one.
function gamer(c, name, dt, t, playing) {
  const s = c.seed; c.mash += ((playing ? 1 : 0) - c.mash) * (1 - Math.exp(-dt * 5));
  const m = c.mash, burst = 0.55 + 0.45 * Math.sin(c.t * 1.7 + s), lean = nz(c.t * 0.5, s), jv = c.jv, sv = c.sv, k = c.kick;
  bend(c, "hips", 0, 0, lean * 0.04 * m);
  bend(c, "spine", 0.05 * m + nz(c.t * 0.4, s + 3) * 0.025 + k * 0.12 - 0.14 * jv + 0.22 * sv, lean * 0.07 * m, lean * 0.035 * m);
  bend(c, "chest", k * 0.06 - 0.1 * jv + 0.14 * sv);
  const j = Math.sin(t * 19 + s) * 0.022 * m * burst;
  bend(c, "foreL", j - k * 0.1); bend(c, "foreR", -j - k * 0.1);
  bend(c, "handL", 0, 0, lean * 0.1 * m); bend(c, "handR", 0, 0, lean * 0.1 * m);
  bend(c, "thumbL", Math.max(0, Math.sin(t * 21 + s)) * 0.6 * m * burst); bend(c, "thumbR", Math.max(0, Math.sin(t * 17 + s * 2)) * 0.6 * m * burst);
  const tap = Math.max(0, Math.sin(c.t * 0.31 + s) - 0.45) * 1.8;                      // now and then a foot starts tapping
  bend(c, name === "mimic" ? "footR" : "footL", -Math.max(0, Math.sin(c.t * 7.3)) * 0.22 * tap);
  const pump = Math.sin(t * 13) * 0.2 * jv;
  if (name === "mimic") { bend(c, "armL", -2.55 * jv + pump, 0, 0.3 * jv); bend(c, "foreL", 0.55 * jv); bend(c, "armR", -0.3 * jv) }
  else { bend(c, "armL", -2.2 * jv + pump, 0, 0.35 * jv); bend(c, "armR", -2.2 * jv + pump, 0, -0.35 * jv); bend(c, "foreL", 0.45 * jv); bend(c, "foreR", 0.45 * jv) }
  bend(c, "armL", -0.26 * sv); bend(c, "armR", -0.26 * sv);
  c.hw = Math.sin(t * 8) * 0.13 * sv * Math.min(1, c.sad / 1.2);                       // the loser shakes its head
}
// Muppet watches from the couch: nods along, taps a hand and a foot, points at the screen now and then,
// flinches at a heavy hit and throws both arms up at a knockout.
function fan(c, dt, t, playing) {
  const s = c.seed, beat = c.t * 4.6, nod = Math.max(0, Math.sin(beat)), jv = c.jv, oo = c.oo;
  c.pointT -= dt; if (c.pointT <= 0) { c.pointT = 7 + rand() * 9; if (playing && jv < 0.1) c.pointing = 1.7 }
  c.pointing = Math.max(0, c.pointing - dt); c.point += ((c.pointing > 0.25 ? 1 : 0) - c.point) * (1 - Math.exp(-dt * 6));
  const g = c.point * (1 - jv);
  c.hx = nod * 0.06 * (1 - jv);
  bend(c, "spine", -0.08 * oo - 0.1 * jv + 0.06 * g, nz(c.t * 0.3, s) * 0.05, Math.sin(c.t * 1.15) * 0.03);
  bend(c, "foreR", -nod * 0.16 * (1 - g) + 0.95 * g - 0.4 * oo + 0.2 * jv); bend(c, "handR", -nod * 0.25 * (1 - g));
  bend(c, "footL", -Math.max(0, Math.sin(beat + 0.6)) * 0.2);
  const wave = Math.sin(t * 11) * 0.22 * jv;
  bend(c, "armR", -1.15 * g - 2.2 * jv, 0.12 * g, -0.4 * jv + wave);
  bend(c, "armL", -2.2 * jv, 0, 0.4 * jv + wave); bend(c, "foreL", -0.4 * oo + 0.2 * jv);
}
// Knox is a bird: his head snaps from one look to the next, his tail flicks, he drums on the desk, ruffles up,
// pecks at the desk when nobody is sitting with him, and reaches over with the book when you sit down.
function bird(c, dt, t) {
  const s = c.seed;
  c.sacT -= dt; if (c.sacT <= 0) { c.sacT = 0.45 + rand() * 1.8; c.tr = (rand() - 0.5) * 0.55; c.tw = (rand() - 0.5) * (c.near ? 0.14 : 1.0); c.tx = (rand() - 0.5) * 0.2 }
  const q = 1 - Math.exp(-dt * 24); c.br += (c.tr - c.br) * q; c.bw += (c.tw - c.bw) * q; c.bx += (c.tx - c.bx) * q;
  c.flickT -= dt; if (c.flickT <= 0) { c.flickT = 2.5 + rand() * 5; c.flick = 1 } c.flick = Math.max(0, c.flick - dt * 5);
  c.rufT -= dt; if (c.rufT <= 0) { c.rufT = 9 + rand() * 8; if (c.give <= 0 && c.peck <= 0) c.ruf = 1 } c.ruf = Math.max(0, c.ruf - dt * 1.5);
  c.peckT -= dt; if (c.peckT <= 0) { c.peckT = 11 + rand() * 10; if (mode === "walk" && c.give <= 0 && c.ruf <= 0) c.peck = 1 } c.peck = Math.max(0, c.peck - dt * 0.95);
  c.give = Math.max(0, c.give - dt);
  const r = c.ruf > 0 ? Math.sin(Math.PI * (1 - c.ruf)) : 0, sh = Math.sin(t * 46) * r;
  const u = 1 - c.peck, p = c.peck > 0 ? Math.pow(Math.abs(Math.sin(u * Math.PI * 3)), 0.7) * Math.pow(Math.sin(Math.PI * u), 0.3) : 0;
  const gu = c.give > 0 ? 1 - c.give / 1.7 : 1, e = c.give > 0 ? sstep(0, 0.28, gu) * (1 - sstep(0.7, 1, gu)) : 0;
  const drum = sstep(0.35, 0.6, Math.sin(c.t * 0.43 + s)) * (1 - e) * (1 - p);
  bend(c, "spine", 0.42 * p + 0.34 * e - 0.06 * r, sh * 0.03); bend(c, "chest", 0.22 * p + 0.16 * e);
  bend(c, "armL", -0.5 * p - 0.45 * e, 0, 0.42 * r + sh * 0.05); bend(c, "armR", -0.5 * p - 1.55 * e, 0, -0.42 * r - sh * 0.05);
  bend(c, "foreR", 1.05 * e); bend(c, "handR", -Math.max(0, Math.sin(c.t * 10)) * 0.2 * drum);
  bend(c, "tail", Math.sin(c.t * 2.1) * 0.06 + c.flick * 0.45 + 0.3 * p, sh * 0.2);
  c.hx = c.bx + 0.45 * p + 0.3 * e; c.hw = c.bw; c.hr = c.br;
}
function onGame(e) {
  const who = CH[e.who];
  if (e.type === "hit" && who) { who.kick = 1; if (CH.muppet && e.heavy) CH.muppet.oo = 1 }
  if (e.type === "ko") { if (who) who.joy = 2.2; const l = CH[e.loser]; if (l) l.sad = 2.2; if (CH.muppet) CH.muppet.joy = 1.8; if (CH.pixel && e.loser === "pixel") CH.pixel.gl = 1.2 }
  if (e.type === "match" && CH.muppet) CH.muppet.joy = 2.4;
}
const hp = new THREE.Vector3();
function people(dt, t) {
  const playing = game.phase === "play";
  for (const name in CH) {
    const c = CH[name]; c.t += dt; c.kick = Math.max(0, c.kick - dt * 3); c.joy = Math.max(0, c.joy - dt); c.sad = Math.max(0, c.sad - dt);
    c.jv += ((c.joy > 0.3 ? 1 : 0) - c.jv) * (1 - Math.exp(-dt * 7)); c.sv += ((c.sad > 0.3 ? 1 : 0) - c.sv) * (1 - Math.exp(-dt * 4)); c.oo = Math.max(0, c.oo - dt * 2.2);
    c.head.getWorldPosition(hp);
    const dist = Math.hypot(camPos.x - hp.x, camPos.z - hp.z), d = wrap(Math.atan2(camPos.x - hp.x, camPos.z - hp.z) - c.root.rotation.y);
    let ty = 0, tp = 0;
    if (dist < (name === "knox" ? 7 : 2.4) && Math.abs(d) < 2.0) { ty = clamp(d, -1.15, 1.15); tp = clamp(-Math.atan2(camPos.y - hp.y, Math.max(dist, 0.3)), -0.35, 0.35) }
    const k = 1 - Math.exp(-dt * 5); c.yaw += (ty - c.yaw) * k; c.pitch += (tp - c.pitch) * k;
    c.near = dist < 2.6; c.hx = c.hw = c.hr = 0;
    if (c.bones) {
      const br = Math.sin(c.t * 1.6 + c.seed);                                          // breathing
      bend(c, "spine", br * 0.012); bend(c, "chest", br * 0.02); bend(c, "armL", 0, 0, br * 0.014); bend(c, "armR", 0, 0, -br * 0.014);
      if (name === "knox") bird(c, dt, t); else if (name === "muppet") fan(c, dt, t, playing); else gamer(c, name, dt, t, playing);
      applyPose(c);
    }
    const laugh = c.joy > 0 ? Math.sin(t * 16) * 0.06 * Math.min(1, c.joy) : 0;
    c.head.rotation.set(c.pitch + c.kick * 0.16 + c.sv * 0.42 + laugh + Math.sin(c.t * 1.3) * 0.015 + c.hx, c.yaw + Math.sin(c.t * 0.7) * 0.03 + c.hw, Math.sin(c.t * 0.9) * 0.02 + c.hr, "YXZ");
    const mash = playing && (name === "mimic" || name === "pixel");
    c.root.position.y = (mash ? Math.abs(Math.sin(t * 9 + c.t)) * 0.006 : 0) + (c.joy > 0 && name !== "muppet" ? Math.abs(Math.sin(t * 7)) * 0.03 * Math.min(1, c.joy) : 0);
  }
  const px = CH.pixel;
  if (px && px.glitch) {
    if (px.gl <= 0 && rand() < dt * 0.1) px.gl = 0.35;
    px.gl = Math.max(0, px.gl - dt); const on = px.gl > 0;
    px.glitch.visible = on || Math.sin(t * 2.3) > 0.2; px.glitch.rotation.y = t * 1.5; px.glitch.position.y = px.hy + Math.sin(t * 3) * 0.02;
    px.head.position.x = on ? (Math.floor(t * 20) % 2 ? 0.02 : -0.015) : 0;
  }
  const kn = CH.knox;
  if (kn && kn.eyes) { const near = Math.hypot(P.x - DESK.x, P.z - DESK.z) < 2.6 ? 1 : 0; kn.glow = (kn.glow || 0) + (near - (kn.glow || 0)) * Math.min(1, dt * 3); kn.eyes.forEach(m => { m.emissiveIntensity = (/hot/.test(m.name) ? 6 : 3) * (0.8 + 0.6 * kn.glow + 0.1 * Math.sin(t * 5)) }) }
}

// ------------------------------------------------------------------------------------------------ walking about
const OB = [                                                // (things you can't walk through: x0, x1, z0, z1)
  [TVX - 1.5, TVX + 1.5, -4, -3.35], [-3.0, -1.7, -1.95, -0.75], [-0.3, 1.0, -1.95, -0.75],
  [-2.4, 0.4, 0.0, 1.25], [0.48, 1.02, 0.88, 1.42], [-5, -4.15, -3.05, -0.15], [1.35, 3.45, 3.5, 4],
  [DESK.x - 0.45, 5, DESK.z - 0.95, DESK.z + 0.95], [CHAIR.x - 0.28, CHAIR.x + 0.28, CHAIR.z - 0.28, CHAIR.z + 0.28],
  [-3.2, -2.0, 3.85, 4], [4.0, 5, -4, -3.0], [-5, -4.0, 3.0, 4], [-5, -4.0, -4, -2.95]
];
const P = { x: -2.5, z: 3.2, y: 1.6, yaw: 0, pitch: -0.1, vx: 0, vz: 0, bob: 0 };
P.yaw = Math.atan2(-(1.4 - P.x), -(-2.6 - P.z));            // (just in through the door: the TV ahead, Knox's desk on the right)
const EYE = 1.6, RAD = 0.28;
function collide() {
  P.x = clamp(P.x, -RW / 2 + RAD, RW / 2 - RAD); P.z = clamp(P.z, -RD / 2 + RAD, RD / 2 - RAD);
  for (const [x0, x1, z0, z1] of OB) {
    const cx = clamp(P.x, x0, x1), cz = clamp(P.z, z0, z1), dx = P.x - cx, dz = P.z - cz, d = Math.hypot(dx, dz);
    if (d < RAD) {
      if (d > 1e-5) { P.x = cx + dx / d * RAD; P.z = cz + dz / d * RAD }
      else { const o = [P.x - x0, x1 - P.x, P.z - z0, z1 - P.z], m = Math.min(...o), k = o.indexOf(m); if (k === 0) P.x = x0 - RAD; else if (k === 1) P.x = x1 + RAD; else if (k === 2) P.z = z0 - RAD; else P.z = z1 + RAD }
    }
  }
}
const keys = new Set();
let mode = "walk";                                         // walk | sitting | seated | standing
let locked = false, dragging = false, lastX = 0, lastY = 0, menuOpen = false, selfUnlock = false, menuAt = 0;
const visible = () => !ROOM.hidden;
function look(dx, dy, k) { if ((mode !== "walk" && mode !== "couch") || menuOpen) return; k *= RS.ms / 100; P.yaw -= dx * k; P.pitch = clamp(P.pitch - (RS.inv ? -dy : dy) * k, -1.2, 1.1) }
CV.addEventListener("click", () => {
  if ((mode !== "walk" && mode !== "couch") || locked || menuOpen) return;
  try { const r = CV.requestPointerLock && CV.requestPointerLock(); if (r && r.catch) r.catch(() => {}) } catch (e) {}
});
document.addEventListener("pointerlockchange", () => {
  locked = document.pointerLockElement === CV; DOT.hidden = !locked;
  if (!locked && !selfUnlock && (mode === "walk" || mode === "couch") && running && visible() && !document.hidden) openMenu();
  selfUnlock = false; hint();
});
document.addEventListener("mousemove", e => { if (locked) look(e.movementX, e.movementY, 0.0022) });
const ndc = e => { const r = CV.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1] };
const bookPtr = (type, e) => { const [x, y] = ndc(e); CV.style.cursor = B3.pointer(type, x, y, cam) };
CV.addEventListener("pointerdown", e => {
  if (mode === "read3d") { bookPtr("down", e); CV.setPointerCapture(e.pointerId); return }
  if (!locked) { dragging = true; lastX = e.clientX; lastY = e.clientY }
});
CV.addEventListener("pointermove", e => {
  if (mode === "read3d") { bookPtr("move", e); return }
  if (dragging) { look(e.clientX - lastX, e.clientY - lastY, 0.004); lastX = e.clientX; lastY = e.clientY }
});
const up = e => {
  if (mode === "read3d") { bookPtr(e.type === "pointercancel" ? "cancel" : "up", e); return }
  dragging = false;
};
CV.addEventListener("pointerup", up); CV.addEventListener("pointercancel", up);
const MOVE = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, ShiftLeft: 1, ShiftRight: 1 };
window.addEventListener("keydown", e => {
  if (!visible()) return;
  if (menuOpen) {
    if (e.code === "Escape" && performance.now() - menuAt > 350) { e.preventDefault(); e.stopImmediatePropagation(); closeMenu(false) }
    return;
  }
  if (mode === "arcade" || mode === "toarcade" || mode === "fromarcade") {     // (at a cabinet, the keys are the game's)
    if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (mode === "arcade" && !e.repeat) leaveArcade(); return }
    AK.add(e.code);
    if (!e.repeat && /^(Space|Enter|NumpadEnter|KeyJ|KeyK|KeyZ|KeyX)$/.test(e.code)) arcFire = true;
    if (/^(Key|Arrow|Space|Enter|NumpadEnter)/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation() }
    return;
  }
  if (e.code === "Escape" && (mode === "walk" || mode === "seated" || mode === "couch")) { e.preventDefault(); e.stopImmediatePropagation(); openMenu(); return }
  if (e.target.closest && e.target.closest("button,input") && !MOVE[e.code]) return;
  if (MOVE[e.code] && mode !== "read3d") { keys.add(e.code); e.preventDefault(); e.stopImmediatePropagation(); L.unlock && L.unlock() }
  if (mode === "couch" && MOVE[e.code] && !/Shift/.test(e.code)) standCouch();
  if ((e.code === "KeyE" || e.code === "Enter" || e.code === "Space") && !e.repeat && !PROMPT.hidden) { e.preventDefault(); e.stopImmediatePropagation(); act(1) }
  if (mode === "read3d") {
    const d = { ArrowRight: 1, PageDown: 1, KeyD: 1, ArrowLeft: -1, PageUp: -1, KeyA: -1 }[e.code];
    if (d) { e.preventDefault(); e.stopImmediatePropagation(); B3.turn(d) }
    if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closeRead() }
  }
}, true);
window.addEventListener("keyup", e => { keys.delete(e.code); AK.delete(e.code) }, true);
window.addEventListener("blur", () => { keys.clear(); AK.clear() });
function hint() {
  const t = menuOpen ? "" : mode === "read3d" ? "\u2190 \u2192 turn the pages \u00b7 click or drag a page to turn it \u00b7 Esc closes the book" : mode === "couch" ? "mouse: look around · E or a step: stand up" : mode === "arcade" && arcOn ? arcOn.game.help : mode !== "walk" ? "" :
    locked ? "WASD or arrows: walk · mouse: look · Esc: menu · go and sit at Knox's desk" :
             "WASD or arrows: walk · click to look around · Esc: menu · go and sit at Knox's desk";
  setHint(t);
}
const seenHints = new Set(); let hintT = 0;
function setHint(t) {
  if (!visible()) { HINT.dataset.t = ""; return }
  if (HINT.dataset.t === t) return;
  HINT.dataset.t = t; clearTimeout(hintT);
  if (!t || seenHints.has(t)) { HINT.classList.add("gone"); return }
  seenHints.add(t); HINT.textContent = t; HINT.classList.remove("gone");
  hintT = setTimeout(() => HINT.classList.add("gone"), 10000);
}

// ------------------------------------------------------------------------------------------------ the pause menu
const MENU = $("rmenu"), q = id => $(id);
const sw = (id, on, dis) => { const b = q(id); b.setAttribute("aria-checked", String(!!on)); b.disabled = !!dis };
const AUD = () => (L.audio ? L.audio.state() : { music: true, vol: 0.5, page: true, sv: 1 });
function paintMenu() {
  const a = AUD();
  q("r_br").value = RS.br; q("o_br").textContent = RS.br + "%";
  q("r_fov").value = RS.fov; q("o_fov").textContent = RS.fov + "\u00b0";
  sw("s_pot", RS.pot); sw("s_glow", RS.glow && !RS.pot, RS.pot);
  sw("s_mus", a.music); q("r_mv").value = Math.round(a.vol * 100); q("o_mv").textContent = Math.round(a.vol * 100) + "%"; q("r_mv").disabled = !a.music;
  sw("s_sfx", a.page); q("r_sv").value = Math.round(a.sv * 100); q("o_sv").textContent = Math.round(a.sv * 100) + "%"; q("r_sv").disabled = !a.page;
  q("r_ms").value = RS.ms; q("o_ms").textContent = RS.ms + "%"; sw("s_inv", RS.inv);
}
function openMenu() {
  if (menuOpen || !visible()) return;
  menuOpen = true; menuAt = performance.now(); keys.clear(); dragging = false; paintMenu(); MENU.hidden = false; hint();
  if (document.pointerLockElement) { selfUnlock = true; document.exitPointerLock() }
  setTimeout(() => q("rmres").focus({ preventScroll: true }), 0);
}
function closeMenu(relock) {
  if (!menuOpen) return;
  menuOpen = false; MENU.hidden = true; hint(); CV.focus({ preventScroll: true });
  if (relock && (mode === "walk" || mode === "couch")) try { const r = CV.requestPointerLock && CV.requestPointerLock(); if (r && r.catch) r.catch(() => {}) } catch (e) {}
}
q("rcog").addEventListener("click", openMenu);
q("rmres").addEventListener("click", () => closeMenu(true));
MENU.addEventListener("pointerdown", e => { if (e.target === MENU) closeMenu(false) });
const slide = (id, key, out, unit) => { const el = q(id); el.addEventListener("input", () => { RS[key] = +el.value; q(out).textContent = el.value + unit; applyRS() }); el.addEventListener("change", () => saveRS()) };
slide("r_br", "br", "o_br", "%"); slide("r_fov", "fov", "o_fov", "\u00b0"); slide("r_ms", "ms", "o_ms", "%");
const flip = (id, key) => q(id).addEventListener("click", () => { RS[key] = !RS[key]; applyRS(); saveRS(); paintMenu() });
flip("s_pot", "pot"); flip("s_glow", "glow"); flip("s_inv", "inv");
q("s_mus").addEventListener("click", () => { const a = AUD(); L.audio && L.audio.music(!a.music); paintMenu() });
q("s_sfx").addEventListener("click", () => { const a = AUD(); L.audio && L.audio.page(!a.page); paintMenu() });
q("r_mv").addEventListener("input", e => { L.audio && L.audio.vol(e.target.value / 100); q("o_mv").textContent = e.target.value + "%" });
q("r_mv").addEventListener("change", e => L.audio && L.audio.vol(e.target.value / 100, true));
q("r_sv").addEventListener("input", e => { L.audio && L.audio.sv(e.target.value / 100); q("o_sv").textContent = e.target.value + "%" });
q("r_sv").addEventListener("change", e => L.audio && L.audio.sv(e.target.value / 100, true));
q("rmreset").addEventListener("click", () => { Object.assign(RS, RS0); applyRS(); saveRS(); paintMenu() });

// ------------------------------------------------------------------------------------------------ sitting down, the book
let near = false, tw = null;
function tween(dur, fn, done) { tw = { t: 0, dur: REDUCED ? 0.01 : dur, fn, done } }
const SEAT = { x: CHAIR.x + 0.06, y: 1.16, z: CHAIR.z, yaw: -Math.PI / 2, pitch: -0.12 };   // (looking along +x, at Knox)
const COUCH = [{ x: -1.74, z: 0.66 }, { x: -0.26, z: 0.66 }];                     // (either side of Muppet, facing the TV)
let couchNear = null, onCouch = null;
function showPrompt(which) {
  PROMPT.hidden = !which;
  if (which === "sit") { ACT.textContent = "E · sit down at Knox's desk"; ACT2.hidden = true }
  if (which === "seated") { ACT.textContent = "E · read the book"; ACT2.hidden = false; ACT2.textContent = "stand up" }
  if (which === "couch") { ACT.textContent = "E · sit on the couch"; ACT2.hidden = true }
  if (which === "couchUp") { ACT.textContent = "E · stand up"; ACT2.hidden = true }
  if (which === "arcade") { ACT.textContent = "E · play " + arcNear.title; ACT2.hidden = true }
  if (which === "arcadeOn") { ACT.textContent = "Esc · leave"; ACT2.hidden = true }
}
function act(k) {
  if (menuOpen) return;
  if (mode === "walk" && near) sitDown();
  else if (mode === "walk" && couchNear) sitCouch(couchNear);
  else if (mode === "walk" && arcNear) playArcade(arcNear);
  else if (mode === "couch") standCouch();
  else if (mode === "arcade") leaveArcade();
  else if (mode === "seated") { if (k === 2) standUp(); else read() }
}
function read() {
  mode = "reading"; showPrompt(null); bookShownOnce = true; hint();
  // lean over the desk and look down at the book as it opens
  const tgt = new THREE.Vector3(); book.getWorldPosition(tgt); tgt.y += 0.03;
  const p = -1.32, vt = Math.tan(cam.fov * Math.PI / 360), ht = vt * cam.aspect;
  const d = Math.max(0.35 / ht, 0.245 / vt) * 1.07;
  const to = { x: tgt.x - Math.cos(p) * d, y: tgt.y - Math.sin(p) * d, z: tgt.z, pitch: p };
  const a = { x: P.x, y: P.y, z: P.z, pitch: P.pitch };
  READ_AT = a;
  B3.open(lastKey);
  tween(1.0, u => { const e = ease(u); P.x = a.x + (to.x - a.x) * e; P.y = a.y + (to.y - a.y) * e; P.z = a.z + (to.z - a.z) * e; P.pitch = a.pitch + (to.pitch - a.pitch) * e },
    () => { READ.hidden = false; ROOM.classList.add("reading"); mode = "read3d"; hint() });
}
let READ_AT = null;
function closeRead() {
  if (mode !== "read3d") return;
  mode = "closing"; READ.hidden = true; ROOM.classList.remove("reading"); CV.style.cursor = ""; hint();
  L.setMusic && L.setMusic("ed");
  B3.close(() => {
    const a = { x: P.x, y: P.y, z: P.z, pitch: P.pitch }, b = READ_AT || SEAT;
    tween(0.9, u => { const e = ease(u); P.x = a.x + (b.x - a.x) * e; P.y = a.y + (b.y - a.y) * e; P.z = a.z + (b.z - a.z) * e; P.pitch = a.pitch + (b.pitch - a.pitch) * e },
      () => { mode = "seated"; showPrompt("seated"); hint() });
  });
}
$("rprev").addEventListener("click", () => B3.turn(-1));
$("rnext").addEventListener("click", () => B3.turn(1));
$("rclose").addEventListener("click", closeRead);
READ.querySelectorAll("[data-go3]").forEach(b => b.addEventListener("click", () => B3.go(b.dataset.go3)));
ACT.addEventListener("click", () => act(1)); ACT2.addEventListener("click", () => act(2));
function sitDown() {
  mode = "sitting"; showPrompt(null); if (document.pointerLockElement) { selfUnlock = true; document.exitPointerLock() }
  keys.clear(); hint();
  const a = { x: P.x, z: P.z, y: EYE, yaw: P.yaw, pitch: P.pitch };
  const dy = wrap(SEAT.yaw - a.yaw);
  tween(1.1, u => { const e = ease(u); P.x = a.x + (SEAT.x - a.x) * e; P.z = a.z + (SEAT.z - a.z) * e; P.y = a.y + (SEAT.y - a.y) * e; P.yaw = a.yaw + dy * e; P.pitch = a.pitch + (SEAT.pitch - a.pitch) * e },
    () => hasBook ? seated() : handOver());
}
// sitting on the couch: you keep the mouse to look around; E, or a step, gets you up again
function sitCouch(s) {
  mode = "tocouch"; onCouch = s; showPrompt(null); keys.clear(); P.vx = P.vz = 0; hint();
  const a = { x: P.x, z: P.z, y: P.y, yaw: P.yaw, pitch: P.pitch }, dy = wrap(0 - a.yaw);
  tween(0.9, u => { const e = ease(u); P.x = a.x + (s.x - a.x) * e; P.z = a.z + (s.z - a.z) * e; P.y = a.y + (1.12 - a.y) * e - Math.sin(Math.PI * e) * 0.06; P.yaw = a.yaw + dy * e; P.pitch = a.pitch + (-0.1 - a.pitch) * e },
    () => { mode = "couch"; showPrompt("couchUp"); hint() });
}
function standCouch() {
  if (mode !== "couch") return;
  mode = "offcouch"; showPrompt(null); keys.clear(); hint();
  const s = onCouch, a = { x: P.x, z: P.z, y: P.y };
  tween(0.7, u => { const e = ease(u); P.x = a.x + (s.x - a.x) * e; P.z = a.z + (-0.36 - a.z) * e; P.y = a.y + (EYE - a.y) * e },
    () => { mode = "walk"; onCouch = null; couchNear = null; near = false; hint() });
}
// the arcade cabinets: step up to one and the view moves in to its screen; the game takes the keys until Esc
const AK = new Set(); let arcFire = false, arcNear = null, arcOn = null;
const SCR_X = -4.6 + 0.41, SCR_Y = 1.37, SCR_TILT = 0.16;           // (the screen's middle and its tilt; see arcade())
function playArcade(a) {
  L.unlock && L.unlock(); L.audio && L.audio.duck && L.audio.duck(true);      // (the room's music steps back for the game's own sounds)
  mode = "toarcade"; arcOn = a; showPrompt(null); keys.clear(); AK.clear(); arcFire = false; P.vx = P.vz = 0; hint();
  if (document.pointerLockElement) { selfUnlock = true; document.exitPointerLock() }
  if (document.activeElement && document.activeElement !== CV && document.activeElement.blur) document.activeElement.blur();
  CV.focus({ preventScroll: true });
  const d = 0.44 / (0.64 * 2 * Math.tan(cam.fov * Math.PI / 360));    // (the screen fills about two thirds of the view)
  const to = { x: SCR_X + Math.cos(SCR_TILT) * d, y: SCR_Y + Math.sin(SCR_TILT) * d, z: a.z, yaw: Math.PI / 2, pitch: -SCR_TILT };
  const s = { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch }, dy = wrap(to.yaw - s.yaw);
  tween(0.8, u => { const e = ease(u); P.x = s.x + (to.x - s.x) * e; P.y = s.y + (to.y - s.y) * e; P.z = s.z + (to.z - s.z) * e; P.yaw = s.yaw + dy * e; P.pitch = s.pitch + (to.pitch - s.pitch) * e },
    () => { mode = "arcade"; showPrompt("arcadeOn"); hint() });
}
function leaveArcade() {
  if (mode !== "arcade") return;
  L.audio && L.audio.duck && L.audio.duck(false);
  mode = "fromarcade"; showPrompt(null); AK.clear(); arcOn.game.quit(); hint();
  const s = { x: P.x, y: P.y, z: P.z, pitch: P.pitch }, to = { x: -3.5, y: EYE, z: arcOn.z, pitch: -0.05 };
  tween(0.6, u => { const e = ease(u); P.x = s.x + (to.x - s.x) * e; P.y = s.y + (to.y - s.y) * e; P.z = s.z + (to.z - s.z) * e; P.pitch = s.pitch + (to.pitch - s.pitch) * e },
    () => { mode = "walk"; arcOn = null; arcNear = null; near = false; couchNear = null; hint() });
}
let hasBook = false;
function handOver() {
  // Knox picks the book up from behind the desk and puts it down in front of you
  book.visible = true; if (CH.knox) { CH.knox.kick = 1; CH.knox.give = 1.7 }
  const A = new THREE.Vector3(DESK.x + 0.42, 1.1, DESK.z - 0.12), B = new THREE.Vector3(DESK.x - 0.12, 0.826, DESK.z - 0.15);
  tween(1.25, u => {
    const e = ease(u);
    book.position.lerpVectors(A, B, e); book.position.y += Math.sin(Math.PI * e) * 0.16;
    book.rotation.set(0, -Math.PI / 2 + 0.25 * (1 - e), -1.25 * (1 - e));
  }, () => {
    hasBook = true;
    say("Here. The lore book. Everyone from all three worlds is in there. Don't spill anything on it.", 3.4, () => seated(true));
  });
}
function seated(auto) {
  mode = "seated"; hint(); showPrompt("seated");
  if (auto) setTimeout(() => { if (mode === "seated" && !bookShownOnce) read() }, 700);
}
let bookShownOnce = false;
function say(text, dur, done) {
  SAY.textContent = text; SAY.hidden = false; SAY.style.opacity = "1";
  const end = () => { SAY.style.opacity = "0"; setTimeout(() => { SAY.hidden = true; done && done() }, 300) };
  setTimeout(end, REDUCED ? dur * 700 : dur * 1000);
}
function standUp() {
  mode = "standing"; showPrompt(null);
  const a = { x: P.x, z: P.z, y: P.y, pitch: P.pitch };
  tween(0.8, u => { const e = ease(u); P.x = a.x + (CHAIR.x - 0.75 - a.x) * e; P.y = a.y + (EYE - a.y) * e; P.pitch = a.pitch + (-0.05 - a.pitch) * e },
    () => { mode = "walk"; near = false; hint() });
}

// ------------------------------------------------------------------------------------------------ settings (the Esc menu)
const RS0 = { br: 100, fov: 68, pot: false, glow: true, ms: 100, inv: false };
const RS = Object.assign({}, RS0);
try { const v = JSON.parse(localStorage.getItem("edlore-room") || "{}"); for (const k in RS) if (v && typeof v[k] === typeof RS[k]) RS[k] = v[k] } catch (e) {}
const saveRS = () => { try { localStorage.setItem("edlore-room", JSON.stringify(RS)) } catch (e) {} };
let shadowsOn = true;
function applyRS() {
  renderer.toneMappingExposure = 1.4 * RS.br / 100;
  const pr = RS.pot ? 0.6 : Math.min(devicePixelRatio || 1, 1.5);
  if (Math.abs(renderer.getPixelRatio() - pr) > 1e-3) { renderer.setPixelRatio(pr); composer.setPixelRatio(pr); resize() }
  if (shadowsOn !== !RS.pot) {                          // (potato: no shadows; every material is rebuilt without them)
    shadowsOn = !RS.pot; renderer.shadowMap.enabled = shadowsOn;
    scene.traverse(o => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { x.needsUpdate = true }) });
  }
  bloom.enabled = RS.glow && !RS.pot;
  cam.fov = RS.fov; cam.updateProjectionMatrix();
}

// ------------------------------------------------------------------------------------------------ the loop
const clock = new THREE.Clock();
let running = false, frameN = 0;
const camPos = new THREE.Vector3();
function resize() {
  const w = ROOM.clientWidth, h = ROOM.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  cam.aspect = w / h; cam.fov = RS.fov; cam.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(ROOM);
function tick() {
  if (!running) return;
  requestAnimationFrame(tick);
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05), t = clock.elapsedTime;
  frameN++;
  if (tw) { tw.t += dt; const u = Math.min(1, tw.t / tw.dur); tw.fn(u); if (u >= 1) { const d = tw.done; tw = null; d && d() } }
  if (mode === "walk") {
    let f = 0, s = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) f += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) f -= 1;
    if (keys.has("KeyA")) s -= 1; if (keys.has("KeyD")) s += 1;
    if (keys.has("ArrowLeft")) P.yaw += dt * 1.9; if (keys.has("ArrowRight")) P.yaw -= dt * 1.9;
    const m = Math.hypot(f, s), sp = (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 3.4 : 2.1) / Math.max(1, m);
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    const tvx = (fx * f + rx * s) * sp, tvz = (fz * f + rz * s) * sp;
    P.vx += (tvx - P.vx) * Math.min(1, dt * 10); P.vz += (tvz - P.vz) * Math.min(1, dt * 10);
    P.x += P.vx * dt; P.z += P.vz * dt; collide();
    const spd = Math.hypot(P.vx, P.vz); P.bob += spd * dt * 5.2; P.y = EYE + Math.sin(P.bob) * 0.025 * Math.min(1, spd / 2);
    // close enough to the desk to sit?
    const d = Math.hypot(P.x - (CHAIR.x - 0.45), P.z - CHAIR.z);
    const was = near, wasC = couchNear, wasA = arcNear; near = d < 1.15;
    couchNear = null; if (!near) for (const s of COUCH) if (Math.hypot(P.x - s.x, P.z + 0.32) < 0.72) couchNear = s;
    arcNear = null; if (!near && !couchNear && P.x < -2.9 && -Math.sin(P.yaw) < -0.3) for (const a of ARC) if (Math.abs(P.z - a.z) < 0.45) arcNear = a;
    if (near !== was || couchNear !== wasC || arcNear !== wasA) showPrompt(near ? "sit" : couchNear ? "couch" : arcNear ? "arcade" : null);
  }
  // the camera (yaw 0 looks toward -z, the TV wall)
  cam.position.set(P.x, P.y, P.z);
  cam.rotation.set(P.pitch, P.yaw, 0);
  camPos.copy(cam.position);
  // the TV game, the arcades, the small TVs
  game.update(dt);
  if (frameN % 2 === 0) { game.draw(); tvTex.needsUpdate = true }
  if (arcOn) {                                             // (the one you're at runs every frame; the others show their demo)
    if (mode === "arcade" && !menuOpen) {
      const k = AK; arcOn.game.update(dt, { l: k.has("KeyA") || k.has("ArrowLeft"), r: k.has("KeyD") || k.has("ArrowRight"), u: k.has("KeyW") || k.has("ArrowUp"), d: k.has("KeyS") || k.has("ArrowDown"), fire: arcFire });
      arcFire = false;
    }
    arcOn.game.draw(arcOn.tex.userData.g); arcOn.tex.needsUpdate = true;
  }
  if (frameN % 5 === 0) ARC.forEach(a => { if (a !== arcOn) drawArcade(a, dt * 5) });
  if (frameN % 4 === 0) SMALL.forEach((_, i) => drawSmall(i, t));
  const c = game.color; tvLight.color.setRGB(c[0], c[1], c[2]); tvLight.intensity = 5 + 2.5 * (game.white > 0.2 ? game.white : 0) + Math.sin(t * 13) * 0.3;
  // the room's own life: the neon sign's flicker, the lava, the candle
  const fl = (Math.sin(t * 0.7) > 0.96 && Math.random() < 0.5) ? 0.25 : 1;
  scene.userData.neon.color.setScalar(1.3 * fl); scene.userData.neonL.intensity = 2.2 * fl;
  scene.userData.blobs.forEach((b, i) => { b.position.y = 0.86 + Math.sin(t * (0.35 + i * 0.13) + i * 2) * 0.13; b.position.x = 0.75 + Math.sin(t * 0.5 + i) * 0.02 });
  const rd = mode === "read3d" || mode === "reading" || mode === "closing";
  const at = mode === "arcade" || mode === "toarcade";
  bloom.strength += ((rd ? 0.18 : at ? 0.28 : 0.7) - bloom.strength) * Math.min(1, dt * 3);
  candleL.intensity = (rd ? 1.2 : 2.2) + Math.sin(t * 17) * 0.2 + Math.sin(t * 5.3) * 0.22; deskSpot.intensity = (rd ? 2.4 : 3) + Math.sin(t * 17) * (rd ? 0.08 : 0.3);
  readV += ((rd ? 1.1 : 0) - readV) * Math.min(1, dt * 3); readL.intensity = readV; scene.userData.flame.scale.y = 1.8 + Math.sin(t * 15) * 0.25;
  people(dt, t);
  B3.update(Math.min(raw, 0.12));          // (the book keeps real time, so a page turns as fast on a slower PC)
  // Artemiy's lightning: the warm lights die and the room goes dark, so the bolts blaze; each strike flashes it
  // cold and violet, the bloom flares and the view shakes
  const zf = B3.flash, zd = B3.storm;
  if (zd > 0) {
    const k = 1 - 0.88 * zd; candleL.intensity *= k; deskSpot.intensity *= k; readL.intensity *= k;
    flashL.intensity = 22 * zf; ambient.intensity = 1.15 * (1 - 0.55 * zd) + 0.9 * zf; bloom.strength = Math.max(bloom.strength, 0.2 + 0.16 * zf);
    const q = zf * zf, sh = 0.016 * q; cam.position.x += (Math.random() - 0.5) * sh; cam.position.y += (Math.random() - 0.5) * sh; cam.position.z += (Math.random() - 0.5) * sh;
    cam.rotateX((Math.random() - 0.5) * 0.035 * q); cam.rotateY((Math.random() - 0.5) * 0.035 * q);
    if (sky) sky.style.opacity = (q * q * 0.3).toFixed(3); zapWas = 1;
  } else if (zapWas) { zapWas = 0; flashL.intensity = 0; ambient.intensity = 1.15; if (sky) sky.style.opacity = 0 }
  composer.render(dt);
}

// ------------------------------------------------------------------------------------------------ in and out
function start() { if (running) return; running = true; clock.getDelta(); resize(); tick(); L.setMusic && L.setMusic("ed"); if (mode === "arcade" && L.audio && L.audio.duck) L.audio.duck(true) }
function stop() { running = false; L.audio && L.audio.duck && L.audio.duck(false); if (document.pointerLockElement) { selfUnlock = true; document.exitPointerLock() } keys.clear(); if (menuOpen) closeMenu(false) }
function hide() { stop(); L.hideRoom && L.hideRoom() }
window.addEventListener("roomshow", () => { start(); hint(); if (mode === "seated") showPrompt("seated") });
applyRS();
window.addEventListener("roomhide", stop);
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else if (visible()) start() });
hint();
window.ROOM3D = { ok: true, menu: o => (o ? openMenu() : closeMenu(false)), settings: RS, state: () => ({ x: P.x, z: P.z, yaw: P.yaw, mode }), arcade: () => ({ on: arcOn && arcOn.kind, near: arcNear && arcNear.kind, list: ARC.map(a => a.game) }), teleport: (x, z, yaw, pitch = 0) => { P.x = x; P.z = z; P.yaw = yaw; P.pitch = pitch }, act, game, book: B3, cam, chars: CH };
window.dispatchEvent(new CustomEvent("roomready"));
if (visible()) start();
