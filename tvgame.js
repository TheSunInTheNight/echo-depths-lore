// The game on the big TV in the Echo Depths game room: CAVE BRAWL, a dark pixel fighting game (an original one, in the
// spirit of the old arcade fighters). Mimic (M4) and Pixel (M5) play it on the couch, so the two fighters are pixel
// versions of them. Best of three rounds, then the VS screen again. Black blood only.
//   const g = new FightGame(canvas, onEvent); g.update(dt); g.draw();   events: {type:"hit"|"ko"|"round"|"match", who, ...}

const F5 = {   // a 5x7 pixel font: 7 rows per glyph, bit 4 = the left column
  A:"0E11111F111111",B:"1E11111E11111E",C:"0E11101010110E",D:"1E11111111111E",E:"1F10101E10101F",F:"1F10101E101010",
  G:"0E11101711110F",H:"1111111F111111",I:"0E04040404040E",J:"0702020202120C",K:"11121418141211",
  L:"1010101010101F",M:"111B1515111111",N:"11111915131111",O:"0E11111111110E",P:"1E11111E101010",Q:"0E11111115120D",
  R:"1E11111E141211",S:"0F10100E01011E",T:"1F040404040404",U:"1111111111110E",V:"11111111110A04",
  W:"1111111515150A",X:"11110A040A1111",Y:"1111110A040404",Z:"1F01020408101F",
  0:"0E11131519110E",1:"040C040404040E",2:"0E11010204081F",3:"1F02040201110E",
  4:"02060A121F0202",5:"1F101E0101110E",6:"0608101E11110E",7:"1F010204080808",8:"0E11110E11110E",9:"0E11110F01020C",
  "!":"04040404040004",".":"00000000000C0C",":":"000C0C000C0C00","-":"0000001F000000"," ":"00000000000000"
};
export function ptext(g, s, x, y, k = 1, col = "#fff", shadow = "#000", align = "left") {
  s = String(s).toUpperCase();
  const w = s.length * 6 * k - k;
  if (align === "center") x -= Math.round(w / 2);
  else if (align === "right") x -= w;
  for (const pass of shadow ? [1, 0] : [0]) {
    g.fillStyle = pass ? shadow : col;
    let cx = x + pass * k;
    for (const ch of s) {
      const gl = F5[ch] || F5[" "];
      for (let r = 0; r < 7; r++) {
        const v = parseInt(gl.substr(r * 2, 2), 16);
        for (let c = 0; c < 5; c++) if (v & (16 >> c)) g.fillRect(cx + c * k, y + pass * k + r * k, k, k);
      }
      cx += 6 * k;
    }
  }
  return w;
}

const W = 192, H = 108, GROUND = 92;
const PAL = {
  mimic: { name: "MIMIC", skin: "#f2f0ea", hair: "#141018", hat: "#3a2c5c", keys: "#f4f4f4", coat: "#2e2448", trim: "#7cf05a", pants: "#1a1626", shirt: "#e8e0c8" },
  pixel: { name: "PIXEL", skin: "#7a6a9e", hair: "#241c38", hat: null, keys: null, coat: "#2a2236", trim: "#5af07c", pants: "#181420", shirt: "#ece6d2" }
};
const rnd = (a, b) => a + Math.random() * (b - a);

class Fighter {
  constructor(kind, x, dir) { this.kind = kind; this.p = PAL[kind]; this.x = x; this.dir = dir; this.reset(x, dir) }
  reset(x, dir) { this.x = x; this.dir = dir; this.hp = 100; this.shown = 100; this.st = "idle"; this.t = 0; this.cd = rnd(0.2, 0.6); this.vx = 0; this.flash = 0; this.y = 0; this.vy = 0 }
  set(st) { this.st = st; this.t = 0 }
}

export class FightGame {
  constructor(canvas, onEvent = () => {}) {
    this.c = canvas; this.g = canvas.getContext("2d"); this.ev = onEvent;
    this.a = new Fighter("mimic", 60, 1); this.b = new Fighter("pixel", 132, -1);
    this.parts = []; this.shots = []; this.shake = 0; this.white = 0;
    this.phase = "vs"; this.pt = 0; this.round = 1; this.wins = { mimic: 0, pixel: 0 }; this.timer = 60; this.time = 0;
    this.color = [0.55, 0.3, 0.8];        // (roughly the screen's colour, for the TV's light in the room)
    this.bg = this.makeBg();
  }
  makeBg() {
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#120a1c"); sky.addColorStop(0.7, "#2a1430"); sky.addColorStop(1, "#1a0c14");
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // the cave: far rock wall, stalactites, a lava glow far back, torches
    g.fillStyle = "#241830";
    for (let x = 0; x < W; x += 8) { const h = 30 + 10 * Math.sin(x * 0.11) + 6 * Math.sin(x * 0.37); g.fillRect(x, H - 40 - h, 8, h + 40) }
    g.fillStyle = "#3a1420"; g.fillRect(0, 70, W, 8);
    g.fillStyle = "#6a1a14"; for (let x = 0; x < W; x += 4) g.fillRect(x, 72 + ((x * 7) % 3), 4, 2);
    g.fillStyle = "#0e0814";
    for (let x = 4; x < W; x += 14) { const h = 6 + ((x * 13) % 11); for (let k = 0; k < h; k++) g.fillRect(x + Math.floor(k / 3), k, Math.max(1, 6 - Math.floor(k / 2)), 1) }
    // crowd silhouettes on a ledge
    g.fillStyle = "#170e1c"; g.fillRect(0, 62, W, 10);
    for (let x = 2; x < W; x += 7) { g.fillRect(x, 56 + ((x * 5) % 4), 5, 8); g.fillRect(x + 1, 53 + ((x * 5) % 4), 3, 3) }
    // the floor: stone tiles
    g.fillStyle = "#2c2232"; g.fillRect(0, GROUND, W, H - GROUND);
    g.fillStyle = "#1a1220"; for (let x = 0; x < W; x += 16) g.fillRect(x, GROUND, 1, H - GROUND);
    g.fillRect(0, GROUND, W, 1); g.fillRect(0, GROUND + 8, W, 1);
    g.fillStyle = "#3e3046"; for (let x = 8; x < W; x += 16) g.fillRect(x, GROUND + 9, 1, H - GROUND - 9);
    return c;
  }
  // ---------------------------------------------------------------- the fight
  update(dt) {
    dt = Math.min(dt, 0.05); this.pt += dt; this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 30); this.white = Math.max(0, this.white - dt * 4);
    const A = this.a, B = this.b;
    if (this.phase === "vs" && this.pt > 2.6) { this.phase = "round"; this.pt = 0; A.reset(60, 1); B.reset(132, -1); this.timer = 60; this.ev({ type: "round", n: this.round }) }
    else if (this.phase === "round" && this.pt > 1.2) { this.phase = "fight"; this.pt = 0 }
    else if (this.phase === "fight" && this.pt > 0.7) { this.phase = "play"; this.pt = 0 }
    else if (this.phase === "ko" && this.pt > 2.4) { this.phase = "win"; this.pt = 0 }
    else if (this.phase === "win" && this.pt > 1.8) {
      if (this.wins.mimic >= 2 || this.wins.pixel >= 2) { this.phase = "match"; this.pt = 0; this.ev({ type: "match", who: this.wins.mimic >= 2 ? "mimic" : "pixel" }) }
      else { this.round++; this.phase = "round"; this.pt = 0; A.reset(60, 1); B.reset(132, -1); this.timer = 60; this.ev({ type: "round", n: this.round }) }
    } else if (this.phase === "match" && this.pt > 2.6) { this.phase = "vs"; this.pt = 0; this.round = 1; this.wins = { mimic: 0, pixel: 0 } }
    if (this.phase === "play") {
      this.timer -= dt * 2;
      if (this.timer <= 0) { this.timer = 0; this.ko(A.hp >= B.hp ? A : B, A.hp >= B.hp ? B : A) }
    }
    for (const [f, o] of [[A, B], [B, A]]) this.think(f, o, dt);
    // keep them apart and on screen
    if (B.x - A.x < 14 && A.st !== "ko" && B.st !== "ko") { const m = (14 - (B.x - A.x)) / 2; A.x -= m; B.x += m }
    for (const f of [A, B]) { f.x = Math.max(12, Math.min(W - 12, f.x)); f.shown += (f.hp - f.shown) * Math.min(1, dt * 3); f.flash = Math.max(0, f.flash - dt) }
    for (const s of this.shots) {
      s.x += s.v * dt; s.t += dt;
      const o = s.from === A ? B : A;
      if (!s.dead && Math.abs(s.x - o.x) < 8 && o.st !== "ko" && this.phase === "play") {
        s.dead = true;
        if (o.st === "block") { this.spark(o.x - 6 * o.dir, 70, "#9ad8ff", 5); o.hp -= 2 }
        else this.hurt(s.from, o, 12, true);
      }
      if (s.x < -10 || s.x > W + 10) s.dead = true;
    }
    this.shots = this.shots.filter(s => !s.dead);
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; p.t += dt; if (p.y > GROUND + 2 && p.stick) { p.y = GROUND + 2 + Math.random() * 6; p.vx = 0; p.vy = 0; p.ground = true } }
    this.parts = this.parts.filter(p => p.t < (p.ground ? 6 : p.life));
    // the screen's colour
    const hot = this.white > 0.2 ? [1, 1, 1] : this.phase === "vs" ? [0.6, 0.25, 0.9] : [0.55 + 0.2 * (this.shake > 0), 0.25, 0.55];
    for (let i = 0; i < 3; i++) this.color[i] += (hot[i] - this.color[i]) * Math.min(1, dt * 6);
  }
  think(f, o, dt) {
    f.t += dt;
    if (f.st === "ko") { f.y = 0; return }
    if (f.st === "win") { f.y = Math.max(0, Math.sin(f.t * 7) * 6); return }
    if (this.phase !== "play") { if (f.st !== "idle") f.set("idle"); return }
    f.dir = o.x > f.x ? 1 : -1;
    const d = Math.abs(o.x - f.x);
    if (f.st === "hit") { f.x -= f.dir * 26 * dt * Math.max(0, 1 - f.t / 0.3); if (f.t > 0.38) f.set("idle"); return }
    if (f.st === "block") { if (f.t > 0.45) f.set("idle"); return }
    if (f.st === "walk") { f.x += f.vx * dt; if (f.t > 0.4) f.set("idle"); return }
    if (f.st === "punch" || f.st === "kick" || f.st === "special") {
      const hitAt = f.st === "special" ? 0.22 : 0.12, end = f.st === "special" ? 0.55 : f.st === "kick" ? 0.42 : 0.32;
      if (!f.done && f.t >= hitAt) {
        f.done = true;
        if (f.st === "special") this.shots.push({ x: f.x + f.dir * 10, v: f.dir * 85, from: f, t: 0, kind: f.kind });
        else {
          const reach = f.st === "kick" ? 23 : 18;
          if (d < reach && o.st !== "ko") {
            if (o.st === "block") { this.spark(o.x - 6 * o.dir, f.st === "kick" ? 82 : 72, "#9ad8ff", 6); o.hp -= 1; o.x += f.dir * 3 }
            else this.hurt(f, o, f.st === "kick" ? rnd(9, 13) : rnd(6, 10), false, f.st === "kick" ? 82 : 72);
          }
        }
      }
      if (f.t > end) { f.done = false; f.set("idle"); f.cd = rnd(0.15, 0.5) }
      return;
    }
    f.cd -= dt;
    if (f.cd > 0) return;
    const r = Math.random();
    if (d > 32) {
      if (r < 0.2) f.set("special");
      else { f.set("walk"); f.vx = f.dir * rnd(34, 48) }
    } else {
      if (o.st === "punch" || o.st === "kick") { if (r < 0.45) { f.set("block"); return } }
      if (r < 0.42) f.set("punch"); else if (r < 0.7) f.set("kick"); else if (r < 0.82) f.set("block");
      else { f.set("walk"); f.vx = -f.dir * 40 }
    }
  }
  hurt(f, o, dmg, proj, hy = 72) {
    o.hp = Math.max(0, o.hp - dmg); o.set("hit"); o.flash = 0.12; this.shake = dmg > 10 ? 6 : 3;
    // black blood: a spray from where it landed, some of it staying on the floor
    for (let i = 0; i < (dmg > 10 ? 14 : 8); i++)
      this.parts.push({ x: o.x - 2 * o.dir, y: hy - 4 + Math.random() * 6, vx: f.dir * rnd(20, 70), vy: rnd(-70, -10), t: 0, life: 1.2, col: Math.random() < 0.7 ? "#050307" : "#2a2230", stick: true, s: Math.random() < 0.3 ? 2 : 1 });
    this.spark(o.x - 4 * o.dir, hy, "#fff2c0", 5);
    this.ev({ type: "hit", who: f.kind, heavy: dmg > 10 });
    if (o.hp <= 0) this.ko(f, o);
  }
  spark(x, y, col, n) { for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: rnd(-60, 60), vy: rnd(-60, 20), t: 0, life: 0.25, col, s: 1 }) }
  ko(w, l) {
    if (this.phase !== "play") return;
    this.phase = "ko"; this.pt = 0; l.set("ko"); w.set("win"); this.white = 1; this.shake = 8;
    this.wins[w.kind]++; this.winner = w;
    for (let i = 0; i < 24; i++) this.parts.push({ x: l.x, y: 74 + Math.random() * 8, vx: rnd(-80, 80), vy: rnd(-110, -20), t: 0, life: 1.5, col: "#050307", stick: true, s: Math.random() < 0.4 ? 2 : 1 });
    this.ev({ type: "ko", who: w.kind, loser: l.kind });
  }
  // ---------------------------------------------------------------- drawing
  drawFighter(f) {
    const g = this.g, p = f.p, d = f.dir, st = f.st, t = f.t;
    const R = (x, y, w, h, c) => { g.fillStyle = f.flash > 0 ? "#ffffff" : c; g.fillRect(Math.round(d > 0 ? f.x + x : f.x - x - w), Math.round(GROUND - f.y - y - h), w, h) };
    if (st === "ko") {                                    // (flat on the floor)
      R(-14, 0, 9, 3, p.pants); R(-5, 0, 10, 4, p.coat); R(5, 0, 8, 5, p.skin); R(5, 4, 8, 2, p.hat || p.hair);
      return;
    }
    const bob = st === "idle" ? Math.round(Math.sin(this.time * 6 + (f.kind === "pixel" ? 1 : 0))) : 0;
    const lean = st === "hit" ? -2 : st === "punch" || st === "kick" ? 1 : 0;
    const step = st === "walk" ? Math.round(Math.sin(t * 18) * 2) : 0;
    // legs
    if (st === "kick" && t > 0.08 && t < 0.3) { R(-3, 0, 3, 11, p.pants); R(1, 7, 12, 3, p.pants); R(12, 7, 3, 3, "#0c0a10") }
    else { R(-4 + step, 0, 3, 11, p.pants); R(1 - step, 0, 3, 11, p.pants); R(-5 + step, 0, 4, 2, "#0c0a10"); R(1 - step, 0, 4, 2, "#0c0a10") }
    // body
    const by = 11 - bob;
    R(-5 + lean, by, 10, 11, p.coat); R(-2 + lean, by + 3, 4, 8, p.shirt); R(-5 + lean, by, 1, 11, p.trim);
    if (f.kind === "pixel") R(-1 + lean, by + 5, 2, 2, "#5af07c");
    // arms
    const punching = st === "punch" && t > 0.06 && t < 0.24, casting = st === "special" && t > 0.12 && t < 0.4;
    if (punching || casting) { R(3 + lean, by + 7, 11, 3, p.coat); R(14 + lean, by + 6, 3, 4, p.skin) }
    else if (st === "block") { R(3 + lean, by + 4, 3, 8, p.coat); R(4 + lean, by + 11, 3, 3, p.skin) }
    else if (st === "win") { R(3, by + 9, 3, 9, p.coat); R(3, by + 18, 3, 3, p.skin); R(-6, by + 3, 3, 7, p.coat) }
    else { R(4 + lean, by + 2, 3, 8, p.coat); R(4 + lean, by + 1, 3, 2, p.skin) }
    R(-7 + lean, by + 2, 3, 8, p.coat);
    // head
    const hy = by + 11;
    R(-4 + lean, hy, 9, 9, p.skin);
    if (f.kind === "mimic") {
      R(-5 + lean, hy + 6, 11, 5, p.hat); R(-4 + lean, hy + 6, 9, 1, p.keys);
      for (let k = 0; k < 4; k++) R(-3 + lean + k * 2, hy + 6, 1, 1, "#111");
      R(-5 + lean, hy + 1, 2, 6, p.hair); R(1 + lean, hy + 4, 3, 1, "#111"); R(-2 + lean, hy + 4, 2, 1, "#111"); R(0 + lean, hy + 1, 4, 1, "#111");
    } else {
      for (let k = 0; k < 6; k++) R(-5 + lean + k * 2, hy + 8 + (k % 2), 2, 3, p.hair);
      R(-5 + lean, hy + 7, 11, 2, p.hair); R(-5 + lean, hy + 2, 1, 6, p.hair);
      R(0 + lean, hy + 4, 4, 2, "#f4f2ea"); R(1 + lean, hy + 4, 1, 1, "#111"); R(-3 + lean, hy + 4, 2, 2, "#f4f2ea"); R(0 + lean, hy + 1, 3, 1, "#1a1424");
    }
  }
  draw() {
    const g = this.g;
    g.save();
    if (this.shake > 0) g.translate(Math.round(rnd(-1, 1) * this.shake * 0.5), Math.round(rnd(-1, 1) * this.shake * 0.3));
    g.drawImage(this.bg, 0, 0);
    // flicker of the lava far back
    g.fillStyle = `rgba(255,90,40,${0.08 + 0.05 * Math.sin(this.time * 3)})`; g.fillRect(0, 66, W, 12);
    if (this.phase === "vs" || this.phase === "match") this.drawVs();
    else {
      for (const p of this.parts) if (p.ground) { g.fillStyle = p.col; g.fillRect(Math.round(p.x), Math.round(p.y), p.s + 1, 1) }
      for (const f of [this.a, this.b]) { g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(Math.round(f.x - 7), GROUND + 1, 14, 2) }
      for (const f of [this.a, this.b]) this.drawFighter(f);
      for (const s of this.shots) {
        if (s.kind === "pixel") { g.fillStyle = "#5af07c"; g.fillRect(Math.round(s.x) - 3, 69, 6, 6); g.fillStyle = "#0e3a14"; g.fillRect(Math.round(s.x) - 2, 71, 1, 1); g.fillRect(Math.round(s.x) + 1, 71, 1, 1); g.fillRect(Math.round(s.x) - 1, 73, 3, 1) }
        else { g.fillStyle = "#ffe04a"; const x = Math.round(s.x), y = 70 + Math.round(Math.sin(s.t * 20) * 2); g.fillRect(x, y, 3, 3); g.fillRect(x + 2, y - 6, 1, 7); g.fillRect(x + 2, y - 6, 3, 1) }
      }
      for (const p of this.parts) if (!p.ground) { g.fillStyle = p.col; g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s) }
      this.drawHud();
      const big = (s, col, y = 40) => ptext(g, s, W / 2, y, 3, col, "#000", "center");
      if (this.phase === "round") big("ROUND " + this.round, "#f0e6c8");
      if (this.phase === "fight") big("FIGHT!", this.pt % 0.2 < 0.1 ? "#ff3a2a" : "#ffd24a");
      if (this.phase === "ko") big("K.O.", "#ff3a2a");
      if (this.phase === "win") { ptext(g, this.winner.p.name + " WINS", W / 2, 38, 2, "#ffd24a", "#000", "center"); if (this.winner.hp >= 100) ptext(g, "PERFECT!", W / 2, 56, 1, "#fff", "#000", "center") }
    }
    if (this.white > 0) { g.fillStyle = `rgba(255,255,255,${this.white * 0.7})`; g.fillRect(0, 0, W, H) }
    g.restore();
    // scanlines
    g.fillStyle = "rgba(0,0,0,.18)"; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
  }
  drawHud() {
    const g = this.g;
    const bar = (x, f, right) => {
      g.fillStyle = "#000"; g.fillRect(x - 1, 5, 76, 7);
      g.fillStyle = "#7a1010"; g.fillRect(x, 6, 74, 5);
      const w = Math.round(74 * Math.max(0, f.shown) / 100), w2 = Math.round(74 * Math.max(0, f.hp) / 100);
      g.fillStyle = "#c8c040"; right ? g.fillRect(x + 74 - w, 6, w, 5) : g.fillRect(x, 6, w, 5);
      g.fillStyle = f.hp > 30 ? "#3ad04a" : "#e8a020"; right ? g.fillRect(x + 74 - w2, 6, w2, 5) : g.fillRect(x, 6, w2, 5);
      ptext(g, f.p.name, right ? x + 74 : x, 14, 1, "#f0e6c8", "#000", right ? "right" : "left");
    };
    bar(6, this.a, false); bar(112, this.b, true);
    ptext(g, String(Math.ceil(this.timer)).padStart(2, "0"), W / 2, 5, 1, "#ffd24a", "#000", "center");
    for (let i = 0; i < this.wins.mimic; i++) { g.fillStyle = "#ffd24a"; g.fillRect(70 - i * 5, 15, 3, 3) }
    for (let i = 0; i < this.wins.pixel; i++) { g.fillStyle = "#ffd24a"; g.fillRect(119 + i * 5, 15, 3, 3) }
  }
  drawVs() {
    const g = this.g, t = this.pt;
    g.fillStyle = "rgba(10,4,20,.75)"; g.fillRect(0, 0, W, H);
    // the two of them, big, sliding in
    const sl = Math.min(1, t * 3);
    const portrait = (f, x) => {
      const keep = { x: f.x, dir: f.dir, st: f.st, y: f.y, flash: f.flash };
      g.save(); g.translate(x, -46); g.scale(2, 2); g.translate(-f.x, -GROUND + 54);
      f.st = "idle"; f.dir = f === this.a ? 1 : -1; f.y = 0; f.flash = 0;
      this.drawFighter(f); Object.assign(f, keep); g.restore();
    };
    portrait(this.a, -60 + 100 * sl); portrait(this.b, 252 - 100 * sl);
    if (this.phase === "match") {
      const w = this.wins.mimic >= 2 ? this.a : this.b;
      ptext(g, w.p.name, W / 2, 20, 3, "#ffd24a", "#000", "center");
      ptext(g, "WINS THE MATCH", W / 2, 48, 1, "#f0e6c8", "#000", "center");
    } else {
      ptext(g, "CAVE BRAWL", W / 2, 6, 2, "#ff3a2a", "#000", "center");
      if (t > 0.4) ptext(g, "VS", W / 2, 44, 3, t % 0.3 < 0.15 ? "#ffd24a" : "#ff7a2a", "#000", "center");
      ptext(g, "MIMIC", 46, 92, 1, "#f0e6c8", "#000", "center"); ptext(g, "PIXEL", 146, 92, 1, "#f0e6c8", "#000", "center");
    }
  }
}
