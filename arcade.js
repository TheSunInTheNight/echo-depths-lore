// The three arcade cabinets along the west wall of the Echo Depths game room, and you can play them: walk up to one
// and press E.
//   CAVE KONG    climb the girders to the gem at the top while Kong rolls barrels down at you; jump them for points
//   INVADERS     shoot the rows of invaders before they land
//   DEPTH RACER  weave through the traffic; the road gets faster the longer you last
// Every screen is 128 x 96 pixels. Their sounds are in arcsnd.js; the room's music goes on, softer, while you play.
//   const a = makeArcade("kong"); a.update(dt, { l, r, u, d, fire }); a.draw(g)   (fire: pressed this frame)
import { ptext } from "./tvgame.js";
import { makeSnd } from "./arcsnd.js";

const W = 128, H = 96, KEY = "edlore-arcade";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pan = x => (x - 64) / 100;                                    // (where on the screen, for the ears)
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const num = (n, k = 5) => String(Math.max(0, Math.floor(n))).padStart(k, "0");
const his = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {} } catch (e) { return {} } };

// little pixel pictures: rows of characters, each a colour from the palette ("." is empty), drawn once and kept
const CACHE = new Map();
function spr(g, rows, x, y, pal) {
  const key = JSON.stringify(pal) + rows.join("|");
  let c = CACHE.get(key);
  if (!c) {
    c = document.createElement("canvas"); c.width = rows[0].length; c.height = rows.length;
    const q = c.getContext("2d");
    rows.forEach((s, j) => { for (let i = 0; i < s.length; i++) if (s[i] !== ".") { q.fillStyle = typeof pal === "string" ? pal : pal[s[i]]; q.fillRect(i, j, 1, 1) } });
    CACHE.set(key, c);
  }
  g.drawImage(c, Math.round(x), Math.round(y));
}
const flipX = rows => rows.map(s => [...s].reverse().join(""));
const HEART = ["1.1", "111", ".1."];

class Cab {
  constructor(kind, col) {
    this.kind = kind; this.col = col; this.state = "title"; this.t = 0; this.st = 0;
    this.hi = +his()[kind] || 0; this.score = 0; this.newHi = false; this.banner = null; this.dead = 0;
    this.snd = makeSnd(kind); this.start();
  }
  update(dt, k) {
    this.t += dt; this.st += dt;
    if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null;
    if (this.state === "play") { this.step(dt, k); return }
    if (this.state === "over" && this.fan && this.st > 1.7) { this.fan = false; this.snd.record() }
    if (k.fire && (this.state === "title" || this.st > 1)) { this.start(); this.state = "play"; this.st = 0; this.fan = false; this.snd.start() }
  }
  over(left) {
    this.state = "over"; this.st = 0; this.newHi = this.score > this.hi; this.banner = null; this.fan = this.newHi && !left; if (!left) this.snd.over();
    if (this.newHi) { this.hi = Math.floor(this.score); const o = his(); o[this.kind] = this.hi; try { localStorage.setItem(KEY, JSON.stringify(o)) } catch (e) {} }
  }
  quit() { if (this.state === "play") this.over(true); this.fan = false; this.state = "title"; this.st = 0 }   // (walking away ends the game)
  say(text, t = 1.6) { this.banner = { text, t } }
  draw(g) {
    g.fillStyle = "#06040c"; g.fillRect(0, 0, W, H);
    this.scene(g);
    if (this.state === "play") {
      ptext(g, num(this.score), 2, 1, 1, "#fff", "#000");
      ptext(g, "HI " + num(this.hi), 126, 1, 1, "#ffd24a", "#000", "right");
      for (let i = 0; i < this.lives; i++) spr(g, HEART, 56 + i * 6, 3, { 1: "#ff3a5a" });
      this.hud && this.hud(g);
      if (this.banner) { g.fillStyle = "rgba(6,4,12,.85)"; g.fillRect(10, 37, 108, 13); ptext(g, this.banner.text, 64, 40, 1, "#ffd24a", null, "center") }
    } else {
      g.fillStyle = "rgba(6,4,12,.72)"; g.fillRect(0, 0, W, H);
      if (this.state === "title") {
        const n = this.name;
        if (n.length === 1) ptext(g, n[0], 64, 16, 2, this.col, "#000", "center");
        else { ptext(g, n[0], 64, 8, 2, this.col, "#000", "center"); ptext(g, n[1], 64, 26, 2, this.col, "#000", "center") }
        ptext(g, "HI " + num(this.hi), 64, 46, 1, "#ffd24a", "#000", "center");
        ptext(g, this.keysLine, 64, 60, 1, "#d8c8f0", "#000", "center");
        if (Math.floor(this.t * 2) % 2 === 0) ptext(g, "PRESS SPACE", 64, 77, 1, "#fff", "#000", "center");
      } else {
        ptext(g, "GAME", 64, 12, 2, "#ff5a8a", "#000", "center"); ptext(g, "OVER", 64, 28, 2, "#ff5a8a", "#000", "center");
        ptext(g, "SCORE " + num(this.score), 64, 50, 1, "#fff", "#000", "center");
        if (this.newHi && Math.floor(this.t * 3) % 2 === 0) ptext(g, "NEW HIGH SCORE!", 64, 62, 1, "#ffd24a", "#000", "center");
        if (this.st > 1 && Math.floor(this.t * 2) % 2 === 0) ptext(g, "SPACE: AGAIN", 64, 79, 1, "#3fd6e0", "#000", "center");
      }
    }
    g.fillStyle = "rgba(0,0,0,.25)"; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
  }
}

// ------------------------------------------------------------------------------------------------ CAVE KONG
// four slanted girders (0 is the top one); each surface is y + s * (x - 64). Barrels roll downhill and drop off the
// low end onto the girder below, or now and then straight down a ladder. Ladders join girder i to girder i + 1.
const KR = [{ y: 28, s: 0.06 }, { y: 47, s: -0.06 }, { y: 66, s: 0.06 }, { y: 85, s: -0.06 }];
const sy = (i, x) => KR[i].y + KR[i].s * (x - 64);
const LAD = [{ i: 0, x: 46 }, { i: 0, x: 88 }, { i: 1, x: 60 }, { i: 1, x: 100 }, { i: 2, x: 34 }, { i: 2, x: 76 }];
const GEM_X = 112;
const YOU_R = [
  ["..cc..", ".ccccc", ".ffkf.", ".ffff.", "..ss..", ".ssss.", ".l..l.", ".l..l."],
  ["..cc..", ".ccccc", ".ffkf.", ".ffff.", "..ss..", ".ssss.", "..ll..", "..ll.."]
];
const YOU_L = YOU_R.map(flipX);
const YOU_UP = [
  ["..cc..", ".cccc.", ".cccc.", ".ffff.", "s.ss..", ".ssss.", ".l..l.", ".l..l."],
  ["..cc..", ".cccc.", ".cccc.", ".ffff.", "..ss.s", ".ssss.", ".l..l.", ".l..l."]
];
const YOU_PAL = { c: "#3fd6e0", f: "#f5d0a8", k: "#000", s: "#ffd24a", l: "#8a7ab0", x: "#ff3a5a" };
const BARREL = [".bbbb.", "bbbbbb", "bbbbbb", "bbbbbb", "bbbbbb", ".bbbb."];
let KONG_BG = null;
function kongBg() {
  const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  for (const L of LAD) {                                   // ladders first, so the girders sit over their ends
    const y0 = Math.round(sy(L.i, L.x)) + 3, y1 = Math.round(sy(L.i + 1, L.x));
    g.fillStyle = "#3fd6e0"; g.fillRect(L.x - 3, y0, 1, y1 - y0); g.fillRect(L.x + 3, y0, 1, y1 - y0);
    for (let y = y0 + 1; y < y1; y += 3) g.fillRect(L.x - 2, y, 5, 1);
  }
  for (let i = 0; i < 4; i++) for (let x = 8; x <= 120; x++) {
    const y = Math.round(sy(i, x));
    g.fillStyle = "#ff5a8a"; g.fillRect(x, y, 1, 1); g.fillRect(x, y + 2, 1, 1);
    g.fillStyle = x % 4 === 0 ? "#ff5a8a" : "#5a1830"; g.fillRect(x, y + 1, 1, 1);
  }
  return c;
}
class Kong extends Cab {
  constructor() { super("kong", "#ff5a8a"); this.name = ["CAVE KONG"]; this.keysLine = "SPACE: JUMP  W: CLIMB"; this.help = "A D or arrows: move · W S: climb the ladders · Space: jump · Esc: leave" }
  start() { this.score = 0; this.lives = 3; this.lvl = 1; this.dead = 0; this.win = 0; this.round() }
  round() { this.p = { x: 112, i: 3, st: "walk", jy: 0, vy: 0, jv: 0, f: -1, L: null, lt: 0, w: 0 }; this.bar = []; this.kt = 1.2; this.thr = 0; this.pops = [] }
  feet() { const p = this.p; return p.st === "climb" ? sy(p.L.i + 1, p.x) + (sy(p.L.i, p.x) - sy(p.L.i + 1, p.x)) * p.lt : sy(p.i, p.x) - p.jy }
  step(dt, k) {
    this.pops = this.pops.filter(q => (q.t -= dt) > 0);
    if (this.dead > 0) { if ((this.dead -= dt) <= 0) { if (this.lives <= 0) this.over(); else this.round() } return }
    if (this.win > 0) { if ((this.win -= dt) <= 0) { this.lvl++; this.round(); this.say("LEVEL " + this.lvl); this.snd.level() } return }
    const p = this.p, v = (k.r ? 1 : 0) - (k.l ? 1 : 0), bs = 24 + this.lvl * 5;
    // Kong throws a barrel now and then
    this.thr = Math.max(0, this.thr - dt);
    if ((this.kt -= dt) <= 0) { this.bar.push({ x: 32, i: 0, d: 1, st: "roll", y: sy(0, 32) - 3, vy: 0, j: 0, rot: 0 }); this.thr = 0.45; this.snd.toss(); this.kt = Math.max(1.0, 2.8 - this.lvl * 0.25) * rnd(0.8, 1.25) }
    // you
    const w0 = Math.floor(p.w * 5), c0 = p.st;
    if (p.st === "walk") {
      if (v) { p.x = clamp(p.x + v * 32 * dt, 12, 116); p.f = v; p.w += dt }
      const up = LAD.find(L => L.i === p.i - 1 && Math.abs(L.x - p.x) < 3), dn = LAD.find(L => L.i === p.i && Math.abs(L.x - p.x) < 3);
      if (k.fire) { p.st = "jump"; p.vy = 80; p.jv = v; this.snd.jump(pan(p.x)) }
      else if (k.u && up) { p.st = "climb"; p.L = up; p.lt = 0.01; p.x = up.x }
      else if (k.d && dn) { p.st = "climb"; p.L = dn; p.lt = 0.99; p.x = dn.x }
    } else if (p.st === "jump") {
      p.x = clamp(p.x + p.jv * 32 * dt, 12, 116); p.jy += p.vy * dt; p.vy -= 240 * dt;
      if (p.jy <= 0) { p.jy = 0; p.st = "walk"; this.snd.land(pan(p.x)) }
    } else if (p.st === "climb") {
      const c = (k.u ? 1 : 0) - (k.d ? 1 : 0); p.lt += c * dt * 1.25; if (c) p.w += dt;
      if (p.lt >= 1) { p.i = p.L.i; p.st = "walk"; p.lt = 0 } else if (p.lt <= 0) { p.i = p.L.i + 1; p.st = "walk"; p.lt = 0 }
    }
    if (Math.floor(p.w * 5) !== w0) this.snd[c0 === "climb" ? "climb" : "step"](pan(p.x));
    // the barrels
    const fy = this.feet(); let rv = 0, rp = 0;
    for (const b of this.bar) {
      if (b.st === "roll") {
        const ox = b.x; b.x += b.d * bs * dt; b.y = sy(b.i, b.x) - 3;
        const L = LAD.find(L => L.i === b.i && (ox - L.x) * (b.x - L.x) < 0);
        if (L && rnd() < 0.3) { b.st = "drop"; b.x = L.x; b.vy = 20 }
        else if ((b.d > 0 && b.x > 119) || (b.d < 0 && b.x < 9)) { if (b.i === 3) b.gone = 1; else { b.st = "fall"; b.vy = 0 } }
      } else {
        b.vy += 200 * dt; b.y += b.vy * dt; if (b.st === "fall") b.x += b.d * 8 * dt;
        if (b.y >= sy(b.i + 1, b.x) - 3) { b.i++; b.y = sy(b.i, b.x) - 3; b.st = "roll"; b.d = KR[b.i].s > 0 ? 1 : -1; this.snd.thunk(pan(b.x), Math.max(0, 1 - Math.abs(b.i - p.i) / 2)) }
      }
      b.rot += b.d * bs * dt;
      if (b.st === "roll") { const q = Math.max(0.1, 1 - Math.hypot(b.x - p.x, (b.y + 3 - fy) * 2.2) / 90); if (q > rv) { rv = q; rp = pan(b.x) } }
      if (Math.abs(b.x - p.x) < 3.5 && b.y + 3 > fy - 7 && b.y - 3 < fy - 0.5) { this.lives--; this.dead = 1.4; p.st = "dead"; this.snd.die(pan(p.x)); return }
      if (!b.j && p.st === "jump" && b.st === "roll" && b.i === p.i && Math.abs(b.x - p.x) < 3) { b.j = 1; this.score += 100; this.pops.push({ x: p.x, y: fy - 16, t: 0.8, s: "100" }); this.snd.point(pan(p.x)) }
    }
    if (rv) this.snd.roll(rv, rp, bs);
    this.bar = this.bar.filter(b => !b.gone);
    // the gem at the top
    if (p.i === 0 && p.st === "walk" && p.x >= GEM_X - 4) { this.score += 1000; this.win = 1.6; this.bar = []; this.say("YOU GOT THE GEM!"); this.snd.win() }
  }
  hud(g) { ptext(g, "LV" + this.lvl, 126, 10, 1, "#3fd6e0", "#000", "right") }
  scene(g) {
    if (!KONG_BG) KONG_BG = kongBg();
    g.drawImage(KONG_BG, 0, 0);
    // Kong, beating his chest, arms up as he throws
    const kx = 13, ky = Math.round(sy(0, 21)) - 15, up = this.thr > 0, beat = !up && Math.floor(this.t * 2.5) % 2;
    g.fillStyle = "#7a4a22"; g.fillRect(kx, ky + 4, 16, 10); g.fillRect(kx + 4, ky, 8, 6); g.fillRect(kx + 1, ky + 13, 4, 2); g.fillRect(kx + 11, ky + 13, 4, 2);
    if (up) { g.fillRect(kx - 2, ky - 3, 3, 9); g.fillRect(kx + 15, ky - 3, 3, 9) } else if (beat) { g.fillRect(kx + 1, ky + 6, 5, 3); g.fillRect(kx + 10, ky + 6, 5, 3) } else { g.fillRect(kx - 2, ky + 5, 3, 8); g.fillRect(kx + 15, ky + 5, 3, 8) }
    g.fillStyle = "#e0a870"; g.fillRect(kx + 5, ky + 2, 6, 4); g.fillRect(kx + 5, ky + 8, 6, 4);
    g.fillStyle = "#000"; g.fillRect(kx + 6, ky + 3, 1, 1); g.fillRect(kx + 9, ky + 3, 1, 1); g.fillRect(kx + 6, ky + 5, 4, 1);
    if (up) spr(g, BARREL, kx + 5, ky - 8, { b: "#b8742e" });
    // the gem
    const gy = Math.round(sy(0, GEM_X)) - 8, gl = Math.floor(this.t * 4) % 2 ? "#ffd24a" : "#fff3b0";
    g.fillStyle = gl; g.fillRect(GEM_X, gy, 1, 1); g.fillRect(GEM_X - 1, gy + 1, 3, 1); g.fillRect(GEM_X - 2, gy + 2, 5, 1); g.fillRect(GEM_X - 1, gy + 3, 3, 1); g.fillRect(GEM_X, gy + 4, 1, 1);
    // barrels
    for (const b of this.bar) {
      spr(g, BARREL, b.x - 3, b.y - 3, { b: "#b8742e" });
      g.fillStyle = "#5a3010"; g.fillRect(Math.round(b.x - 3) + ((Math.floor(b.rot / 2) % 6) + 6) % 6, Math.round(b.y - 2), 1, 4);
    }
    // you
    const p = this.p, fy = Math.round(this.feet()), fr = Math.floor(p.w * 8) % 2;
    if (p.st === "dead") { if (Math.floor(this.t * 8) % 2) spr(g, YOU_R[0].map(s => s.replace(/[cfsl]/g, "x").replace("k", "x")), p.x - 3, fy - 8, YOU_PAL) }
    else if (!(this.win > 0 && Math.floor(this.t * 6) % 2)) spr(g, p.st === "climb" ? YOU_UP[fr] : (p.f > 0 ? YOU_R : YOU_L)[p.st === "jump" ? 1 : fr], p.x - 3, fy - 8, YOU_PAL);
    for (const q of this.pops) ptext(g, q.s, Math.round(q.x), Math.round(q.y - (0.8 - q.t) * 8), 1, "#fff", "#000", "center");
  }
}

// ------------------------------------------------------------------------------------------------ INVADERS
const ROW = ["#58e06e", "#ffd24a", "#ff5a8a", "#3fd6e0"];
const AL = [
  [["...11...", "..1111..", ".111111.", "11.11.11", "11111111", ".1.11.1."], ["...11...", "..1111..", ".111111.", "11.11.11", "11111111", "1.1..1.1"]],
  [[".1....1.", "..1..1..", ".111111.", "11.11.11", "11111111", "1.1..1.1"], [".1....1.", "1.1..1.1", "11111111", "11.11.11", ".111111.", ".1....1."]],
  [[".1....1.", "..1..1..", ".111111.", "11.11.11", "11111111", "1.1..1.1"], [".1....1.", "1.1..1.1", "11111111", "11.11.11", ".111111.", ".1....1."]],
  [["..1111..", ".111111.", "11.11.11", "11111111", "..1..1..", ".1.11.1."], ["..1111..", ".111111.", "11.11.11", "11111111", ".1.11.1.", "1......1"]]
];
const SHIP = ["....1....", "...111...", ".1111111.", "111111111", "111111111"];
const UFO = ["..111111..", ".11111111.", "1.11.11.11", ".1..11..1."];
class Invaders extends Cab {
  constructor() { super("invaders", "#58e06e"); this.name = ["INVADERS"]; this.keysLine = "SPACE: SHOOT"; this.help = "A D or arrows: move · Space: shoot · Esc: leave" }
  start() { this.score = 0; this.lives = 3; this.wave = 0; this.px = 64; this.inv = 0; this.dead = 0; this.boom = []; this.newWave() }
  newWave() {
    this.al = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) this.al.push({ r, c, on: true });
    this.ox = 22; this.oy = 14 + Math.min(this.wave, 4) * 3; this.dir = 1; this.wave++;
    this.shot = null; this.bombs = []; this.bombT = 1.6; this.ufo = null; this.ufoT = rnd(10, 16); this.mx = 0; this.mt = 0;
    if (this.wave > 1) { this.say("WAVE " + this.wave); this.snd.wave() }
  }
  pos(a) { return [Math.round(this.ox + a.c * 13), Math.round(this.oy + a.r * 10)] }
  die() { this.snd.die(pan(this.px)); this.lives--; this.dead = 1.2; this.bombs = []; this.shot = null; this.boom.push({ x: this.px, y: 84, t: 1.0, d: 1.0, c: "#e8e8f0" }) }
  step(dt, k) {
    this.boom = this.boom.filter(b => (b.t -= dt) > 0);
    if (this.dead > 0) { if ((this.dead -= dt) <= 0) { if (this.lives <= 0) this.over(); else this.inv = 1.5 } return }
    this.inv = Math.max(0, this.inv - dt);
    const v = (k.r ? 1 : 0) - (k.l ? 1 : 0); this.px = clamp(this.px + v * 70 * dt, 7, 121);
    if (k.fire && !this.shot) { this.shot = { x: Math.round(this.px), y: 78 }; this.snd.shoot(pan(this.px)) }
    if (this.shot && (this.shot.y -= 160 * dt) < 9) this.shot = null;
    const live = this.al.filter(a => a.on);
    if (!live.length) { this.newWave(); return }
    // the block marches, faster as it thins out; at an edge it steps down and turns
    const mv = (5 + (28 - live.length) * 1.3 + this.wave * 2.5) * dt; this.ox += this.dir * mv; this.mx += mv; this.mt += dt;
    if (this.mx >= 5.6 && this.mt >= 0.14) { this.mx = Math.min(this.mx - 5.6, 5.6); this.mt = 0; this.snd.march() }      // (their four-note step, faster as they do)
    let x0 = 1e9, x1 = -1e9, y1 = 0;
    for (const a of live) { const [x, y] = this.pos(a); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 8); y1 = Math.max(y1, y + 6) }
    if ((this.dir > 0 && x1 >= 125) || (this.dir < 0 && x0 <= 3)) { this.dir = -this.dir; this.oy += 4; this.snd.down() }
    if (y1 >= 80) { this.lives = 0; this.die(); return }          // (they landed)
    if (this.shot) for (const a of live) {
      const [x, y] = this.pos(a);
      if (this.shot.x >= x && this.shot.x <= x + 7 && this.shot.y <= y + 6 && this.shot.y + 4 >= y) { a.on = false; this.score += [40, 30, 20, 10][a.r]; this.boom.push({ x: x + 4, y: y + 3, t: 0.3, d: 0.3, c: ROW[a.r] }); this.shot = null; this.snd.hit(a.r, pan(x + 4)); break }
    }
    // the mystery ship across the top
    if (!this.ufo && (this.ufoT -= dt) <= 0) { const d = rnd() < 0.5 ? 1 : -1; this.ufo = { x: d > 0 ? -12 : 140, d } }
    if (this.ufo) {
      this.ufo.x += this.ufo.d * 32 * dt; this.snd.ufo(pan(this.ufo.x + 5));
      if (this.shot && this.shot.y <= 13 && this.shot.x >= this.ufo.x && this.shot.x <= this.ufo.x + 10) { this.score += 150; this.boom.push({ x: this.ufo.x + 5, y: 11, t: 0.8, d: 0.8, c: "#ff3a5a", s: "150" }); this.snd.ufoHit(pan(this.ufo.x + 5)); this.ufo = null; this.shot = null; this.ufoT = rnd(12, 20) }
      else if (this.ufo.x < -14 || this.ufo.x > 142) { this.ufo = null; this.ufoT = rnd(12, 20) }
    }
    // their bombs, from the lowest invader of a column
    if ((this.bombT -= dt) <= 0 && this.bombs.length < 2 + Math.min(this.wave, 3)) {
      const cols = {}; for (const a of live) if (!cols[a.c] || cols[a.c].r < a.r) cols[a.c] = a;
      const cs = Object.values(cols), a = cs[Math.floor(rnd(cs.length))], [x, y] = this.pos(a);
      this.bombs.push({ x: x + 4, y: y + 7 }); this.snd.bomb(pan(x + 4)); this.bombT = rnd(0.5, 1.5) / (1 + this.wave * 0.15);
    }
    for (const b of this.bombs) b.y += (38 + this.wave * 4) * dt;
    if (this.shot) for (const b of this.bombs) if (Math.abs(b.x - this.shot.x) <= 1 && this.shot.y <= b.y + 3 && this.shot.y + 4 >= b.y) { b.y = 999; this.shot = null; this.boom.push({ x: b.x, y: b.y, t: 0.2, d: 0.2, c: "#ffd24a" }); this.snd.zap(pan(b.x)); break }
    if (!this.inv) for (const b of this.bombs) if (b.y + 3 >= 82 && b.y <= 87 && Math.abs(b.x - this.px) <= 4) { this.die(); return }
    this.bombs = this.bombs.filter(b => b.y < 90);
  }
  scene(g) {
    const fr = Math.floor(this.t * 2) % 2;
    for (const a of this.al) if (a.on) { const [x, y] = this.pos(a); spr(g, AL[a.r][fr], x, y, ROW[a.r]) }
    if (this.ufo) spr(g, UFO, this.ufo.x, 9, "#ff3a5a");
    if (!(this.dead > 0) && !(this.inv > 0 && Math.floor(this.t * 10) % 2)) spr(g, SHIP, this.px - 4, 82, "#e8e8f0");
    if (this.shot) { g.fillStyle = "#fff"; g.fillRect(this.shot.x, Math.round(this.shot.y), 1, 4) }
    g.fillStyle = "#ffd24a";
    for (const b of this.bombs) { const y = Math.round(b.y), z = Math.floor(b.y / 3) % 2; g.fillRect(b.x + z, y, 1, 1); g.fillRect(b.x + 1 - z, y + 1, 1, 1); g.fillRect(b.x + z, y + 2, 1, 1) }
    g.fillStyle = "#58e06e"; g.fillRect(0, 89, W, 1);
    for (const b of this.boom) {
      const u = 1 - b.t / b.d, r = 1 + u * (b.d > 0.9 ? 9 : 5); g.fillStyle = b.c;
      for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4 + u; g.fillRect(Math.round(b.x + Math.cos(a) * r), Math.round(b.y + Math.sin(a) * r), 1, 1) }
      if (b.s) ptext(g, b.s, Math.round(b.x), 16, 1, "#fff", "#000", "center");
    }
  }
}

// ------------------------------------------------------------------------------------------------ DEPTH RACER
// the road, row by row from the horizon (u 0) to the bottom (u 1); depth z = 1/u - 1, so a car at z is drawn at
// u = 1/(1+z). You drive at depth ZP. The road bends: the curve pushes you to the outside unless you steer.
const ZP = 0.2, LANES = [-0.66, 0, 0.66];
const roadX = (curve, u) => 64 + curve * (1 - u) * (1 - u) * 54;
const roadW = u => 2 + 54 * u;
function car(g, cx, yb, s, col, tilt = 0) {
  const w = Math.max(2, Math.round(18 * s)), h = Math.max(1, Math.round(8 * s)), x = Math.round(cx - w / 2), y = yb - h, tl = Math.round(tilt * 2 * s);
  const top = Math.round(h * 0.4), inset = Math.round(w * 0.2);
  g.fillStyle = col; g.fillRect(x, y + top, w, h - top); g.fillRect(x + inset + tl, y, w - inset * 2, top + 1);
  if (s > 0.35) {
    g.fillStyle = "#1a2236"; g.fillRect(x + inset + 1 + tl, y + 1, Math.max(1, w - inset * 2 - 2), Math.max(1, top - 1));
    const ww = Math.max(1, Math.round(4 * s)), wh = Math.max(1, Math.round(2 * s));
    g.fillStyle = "#0a0a0a"; g.fillRect(x - 1, yb - wh, ww, wh); g.fillRect(x + w - ww + 1, yb - wh, ww, wh);
    g.fillStyle = "#ffe08a"; g.fillRect(x + 1, y + top + 1, Math.max(1, Math.round(2 * s)), 1); g.fillRect(x + w - 1 - Math.max(1, Math.round(2 * s)), y + top + 1, Math.max(1, Math.round(2 * s)), 1);
  }
}
class Racer extends Cab {
  constructor() { super("racer", "#3fd6e0"); this.name = ["DEPTH", "RACER"]; this.keysLine = "A D: STEER"; this.help = "A D or arrows: steer · Esc: leave" }
  start() { this.score = 0; this.lives = 3; this.px = 0; this.spd = 0.5; this.es = 0.5; this.dist = 0; this.cars = []; this.carT = 1.2; this.curve = 0; this.ct = 0; this.ctT = 3; this.inv = 0; this.flash = 0; this.sky = 0; this.steer = 0; this.dead = 0 }
  step(dt, k) {
    this.flash = Math.max(0, this.flash - dt);
    if (this.dead > 0) { if ((this.dead -= dt) <= 0) this.over(); return }
    this.inv = Math.max(0, this.inv - dt);
    const v = (k.r ? 1 : 0) - (k.l ? 1 : 0); this.steer += (v - this.steer) * Math.min(1, dt * 10);
    if ((this.ctT -= dt) <= 0) { this.ct = rnd() < 0.3 ? 0 : rnd(-1, 1); this.ctT = rnd(2.5, 5) }
    this.curve += (this.ct - this.curve) * Math.min(1, dt * 0.8);
    const off = Math.abs(this.px) > 1;
    this.spd = Math.min(1.5, this.spd + dt * 0.011);
    const es = this.es = this.spd * (off ? 0.55 : 1);
    this.px = clamp(this.px + (this.steer * 1.5 - this.curve * es * 0.9) * dt, -1.35, 1.35);
    this.dist += es * 6 * dt; this.sky += this.curve * es * dt * 14;
    this.score += es * dt * 40;
    this.snd.motor(es, this.steer, off, dt); if (off) this.snd.dirt(Math.min(1, es));
    { const sk = Math.abs(this.steer) * (0.35 + Math.abs(this.curve) * es) - 0.72; if (sk > 0 && !off) this.snd.tyres(Math.min(1, sk * 2.5), this.steer * 0.3) }
    // traffic: never all three lanes shut at once
    if ((this.carT -= dt * es) <= 0) {
      const used = this.cars.filter(c => c.z > 6).map(c => c.lane), free = LANES.filter(l => !used.includes(l));
      if (free.length > 1) this.cars.push({ z: 8, lane: free[Math.floor(rnd(free.length))], sp: rnd(0.6, 1.6), col: ["#3fd6e0", "#58e06e", "#ffd24a", "#b06cff", "#e8e8f0"][Math.floor(rnd(5))] });
      this.carT = rnd(0.6, 1.4);
    }
    for (const c of this.cars) {
      c.z -= (es * 6 - c.sp) * dt;
      if (!this.inv && Math.abs(c.z - ZP) < 0.1 && Math.abs(c.lane - this.px) < 0.36) {
        c.z = -1; this.lives--; this.flash = 0.35; this.inv = 1.6; this.spd = Math.max(0.5, this.spd * 0.7); this.snd.crash((c.lane - this.px) * 0.6);
        if (this.lives <= 0) { this.dead = 1.0; this.snd.die(); break }
      }
      if (!c.p && c.z < ZP - 0.12) { c.p = 1; this.score += 25; if (c.z > -0.9) this.snd.pass((c.lane - this.px) * 0.5) }
    }
    this.cars = this.cars.filter(c => c.z > -0.15 && c.z < 12);
  }
  hud(g) { ptext(g, Math.round(this.es * 180) + " KMH", 2, 10, 1, "#3fd6e0", "#000") }
  scene(g) {
    // the sky, the sun, hills that slide past on the bends
    const sk = g.createLinearGradient(0, 0, 0, 48); sk.addColorStop(0, "#2a1846"); sk.addColorStop(1, "#ff7a4c"); g.fillStyle = sk; g.fillRect(0, 0, W, 48);
    g.fillStyle = "#ffb04c"; g.beginPath(); g.arc(64, 46, 15, Math.PI, 0); g.fill();
    g.fillStyle = "#ff7a4c"; for (let k = 0; k < 4; k++) g.fillRect(48, 36 + k * 3, 32, 1);
    g.fillStyle = "#2a1846";
    for (let x = 0; x < W; x++) { const q = x + this.sky, h = Math.round(5 + 3 * Math.sin(q * 0.09) + 2.5 * Math.sin(q * 0.23 + 1)); g.fillRect(x, 48 - h, 1, h) }
    // the ground and the road
    for (let y = 48; y < H; y++) {
      const u = (y + 1 - 48) / 48, z = 1 / u - 1, band = Math.floor((Math.min(z, 40) + this.dist) * 1.2) & 1;
      const cx = roadX(this.curve, u), hw = roadW(u), rw = Math.max(1, hw * 0.1);
      g.fillStyle = band ? "#2e2350" : "#3a2a5e"; g.fillRect(0, y, W, 1);
      g.fillStyle = band ? "#e8e8f0" : "#ff3a5a"; g.fillRect(Math.round(cx - hw - rw), y, Math.round((hw + rw) * 2), 1);
      g.fillStyle = band ? "#14101e" : "#19132a"; g.fillRect(Math.round(cx - hw), y, Math.round(hw * 2), 1);
      if (!band) { g.fillStyle = "#ffd84a"; const lw = Math.max(1, Math.round(hw * 0.03)); g.fillRect(Math.round(cx - hw / 3 - lw / 2), y, lw, 1); g.fillRect(Math.round(cx + hw / 3 - lw / 2), y, lw, 1) }
    }
    // the cars, far ones first; yours among them
    const draw = c => { const u = 1 / (1 + c.z); car(g, roadX(this.curve, u) + c.lane * roadW(u), Math.round(48 + u * 48), u / 0.833, c.col) };
    const cs = this.cars.filter(c => c.z > -0.1).sort((a, b) => b.z - a.z);
    cs.filter(c => c.z >= ZP).forEach(draw);
    const pu = 1 / (1 + ZP), off = Math.abs(this.px) > 1 && this.state === "play";
    if (!(this.inv > 0 && Math.floor(this.t * 10) % 2) && !(this.dead > 0 && Math.floor(this.t * 8) % 2))
      car(g, roadX(this.curve, pu) + this.px * roadW(pu), 88 + (off && Math.floor(this.t * 20) % 2 ? 1 : 0), 1, "#ff3a5a", this.steer);
    cs.filter(c => c.z < ZP).forEach(draw);
    if (this.flash > 0) { g.fillStyle = "rgba(255,255,255," + (this.flash / 0.35 * 0.7).toFixed(2) + ")"; g.fillRect(0, 0, W, H) }
  }
}

export function makeArcade(kind) { return kind === "kong" ? new Kong() : kind === "invaders" ? new Invaders() : new Racer() }
