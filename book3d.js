// The lore book as ONE real 3D object (no web page laid over the picture any more): leather boards modelled in
// Blender, page blocks whose pages arc down into the gutter, and a leaf that bends as it turns and throws a shadow.
// The pages are the book's real pages (same drawings, notes, stamps): each is laid out off-screen as HTML and then
// painted onto a texture, so text stays crisp and the special pages (Knox's mask, Artemiy's photo) still animate.
//   const B = makeBook({ THREE, renderer, host, coverTex, onTurn, onChapter, onStrike })
//   B.group  B.open(key)  B.close(done)  B.go(key)  B.turn(+1|-1)  B.update(dt)  B.pointer(type, x, y, cam)  B.setBoards(L, R)
const PW = 0.30, PH = 0.30 * 760 / 560, BOARD = 0.006, LIP = 0.008, NS = 44, NV = 12, EPX = 560, EPY = 760, TS = 2.4;
const A0 = 0.62, LAM = 0.022, KLAG = 0.6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const eout = u => 1 - (1 - u) * (1 - u);                     // (a turn: moves at once, slows to land)
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) };

export function makeBook({ THREE, renderer, host, coverTex, onTurn, onChapter, onStrike }) {
  const LB = window.LORE.book, ORDER = LB.ORDER;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  // ================================================================== pages -> textures
  const stage = document.createElement("div"); stage.className = "b3stage"; stage.setAttribute("aria-hidden", "true"); stage.inert = true; host.appendChild(stage);
  const grain = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), d = g.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = 150 + Math.random() * 105; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 } g.putImageData(d, 0, 0); return c })();
  const strip = new Image(); strip.src = "img/v3/artemiy_gif.webp";
  const FM = new Map();
  class Page {
    constructor() {
      this.cv = document.createElement("canvas"); this.cv.width = EPX * TS; this.cv.height = EPY * TS; this.g = this.cv.getContext("2d");
      this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = maxAniso;
      this.el = null; this.list = null; this.live = []; this.regions = []; this.sig = ""; this.dirty = false;
      this.g.fillStyle = "#e2d0a8"; this.g.fillRect(0, 0, this.cv.width, this.cv.height);
    }
    copy(src) { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.drawImage(src.cv, 0, 0); this.tex.needsUpdate = true; this.el = null; this.live = []; this.regions = [] }
    set(el) { this.el = el; this.build(); this.draw() }
    build() {
      const el = this.el, wrap = el.parentNode; wrap.classList.add("b3m");
      const pr = el.getBoundingClientRect(), range = document.createRange(); this.live = []; this.regions = [];
      const walk = n => {
        const cs = getComputedStyle(n);
        if (cs.display === "none") return { none: true };
        const r = n.getBoundingClientRect(), node = { el: n, cs, x: r.left - pr.left, y: r.top - pr.top, w: r.width, h: r.height, kids: [], tag: n.tagName.toUpperCase() };
        const href = node.tag === "A" ? n.getAttribute("href") || "" : "";
        if (href.startsWith("#")) this.regions.push({ x: node.x, y: node.y, w: node.w, h: node.h, key: href.slice(1) });
        if (n.classList.contains("turnc")) { this.regions.push({ x: node.x, y: node.y, w: node.w, h: node.h, step: +n.dataset.step }); node.fold = n.classList.contains("nx") ? 1 : -1; return node }
        if (node.tag === "IMG" || cs.animationName !== "none" || n.classList.contains("arf")) this.live.push(node);
        if (node.tag === "SVG" || node.tag === "IMG") return node;
        for (const ch of n.childNodes) {
          if (ch.nodeType === 1) node.kids.push(walk(ch));
          else if (ch.nodeType === 3 && ch.data.trim()) {
            const words = [], re = /\S+/g; let m;
            while ((m = re.exec(ch.data))) { range.setStart(ch, m.index); range.setEnd(ch, m.index + m[0].length); const q = range.getClientRects()[0]; if (q) words.push({ t: m[0], x: q.left - pr.left, y: q.top - pr.top, w: q.width, h: q.height }) }
            node.kids.push({ text: words, cs });
          }
        }
        return node;
      };
      this.list = walk(el); wrap.classList.remove("b3m");
    }
    signature() { return this.live.map(n => n.cs.opacity + n.cs.transform + (n.tag === "IMG" ? n.el.complete : n.cs.backgroundPositionX)).join("|") }
    tick() { if (!this.el) return; if (this.dirty) { this.dirty = false; this.redo(); return } if (this.live.length) { const t = performance.now(); if (t - (this.at || 0) > 40 && this.signature() !== this.sig) { this.at = t; this.draw() } } }   // (moving drawings: about 25 times a second)
    redo() { if (this.el.isConnected) this.build(); this.draw() }
    draw() {
      const g = this.g; g.setTransform(TS, 0, 0, TS, 0, 0); g.globalAlpha = 1; g.shadowColor = "transparent";
      g.fillStyle = getComputedStyle(this.el).backgroundColor || "#e2d0a8"; g.fillRect(0, 0, EPX, EPY);
      g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.35; g.fillStyle = g.createPattern(grain, "repeat"); g.fillRect(0, 0, EPX, EPY);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      const left = this.el.classList.contains("l");
      g.strokeStyle = "rgba(140,96,50,.15)"; g.lineWidth = 3; g.beginPath(); g.arc(EPX * (left ? 0.7 : 0.3), EPY * (left ? 0.64 : 0.72), left ? 54 : 46, 0, 7); g.stroke();
      const ed = g.createRadialGradient(EPX / 2, EPY / 2, EPY * 0.35, EPX / 2, EPY / 2, EPY * 0.75);
      const dr = document.documentElement.dataset.ch === "dr";
      ed.addColorStop(0, "rgba(0,0,0,0)"); ed.addColorStop(1, dr ? "rgba(96,22,18,.42)" : "rgba(90,60,30,.22)"); g.fillStyle = ed; g.fillRect(0, 0, EPX, EPY);
      this.paint(this.list, true); this.sig = this.signature(); this.tex.needsUpdate = true;
    }
    rr(x, y, w, h, r) { const g = this.g; g.beginPath(); if (r > 0 && g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h) }
    paint(n, root) {
      if (n.none) return;
      const g = this.g;
      if (n.text) { this.words(n); return }
      const cs = n.cs; if (cs.visibility === "hidden") return;
      g.save();
      const op = +cs.opacity; if (op < 0.999) g.globalAlpha *= op;
      const tf = cs.transform;
      if (tf && tf !== "none") { const m = tf.match(/^matrix\(([^)]+)\)/); if (m) { const v = m[1].split(",").map(Number), o = cs.transformOrigin.split(" ").map(parseFloat), ox = n.x + o[0], oy = n.y + o[1]; g.translate(ox, oy); g.transform(v[0], v[1], v[2], v[3], v[4], v[5]); g.translate(-ox, -oy) } }
      if (n.fold) {                                        // a turned-up page corner: click it to turn
        const s = 26, x = n.fold > 0 ? n.x + n.w : n.x, y = n.y + n.h, d = -n.fold;
        g.fillStyle = "#f1e2bf"; g.beginPath(); g.moveTo(x + d * s, y); g.lineTo(x, y - s); g.lineTo(x + d * s, y - s); g.fill();
        g.strokeStyle = "rgba(90,60,30,.5)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + d * s, y); g.lineTo(x, y - s); g.stroke(); g.restore(); return;
      }
      const el = n.el, cl = el.classList;
      if (!root) {
        const bg = cs.backgroundColor, rad = parseFloat(cs.borderTopLeftRadius) || 0;
        if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
          if (cs.boxShadow !== "none") { g.shadowColor = "rgba(40,24,10,.45)"; g.shadowBlur = 18 * TS; g.shadowOffsetY = 8 * TS }
          g.fillStyle = bg; this.rr(n.x, n.y, n.w, n.h, rad); g.fill(); g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0;
        }
        const bw = ["Top", "Right", "Bottom", "Left"].map(s => cs["border" + s + "Style"] === "none" ? 0 : parseFloat(cs["border" + s + "Width"]) || 0);
        if (bw[0] > 0 && bw[0] === bw[1] && bw[0] === bw[2] && bw[0] === bw[3]) { g.strokeStyle = cs.borderTopColor; g.lineWidth = bw[0]; this.rr(n.x + bw[0] / 2, n.y + bw[0] / 2, n.w - bw[0], n.h - bw[0], Math.max(0, rad - bw[0] / 2)); g.stroke() }
        else ["Top", "Right", "Bottom", "Left"].forEach((s, i) => {
          if (!bw[i]) return; g.strokeStyle = cs["border" + s + "Color"]; g.lineWidth = bw[i]; g.setLineDash(cs["border" + s + "Style"] === "dashed" ? [bw[i] * 3, bw[i] * 2.5] : []);
          g.beginPath();
          if (i === 0) { g.moveTo(n.x, n.y + bw[i] / 2); g.lineTo(n.x + n.w, n.y + bw[i] / 2) } else if (i === 2) { g.moveTo(n.x, n.y + n.h - bw[i] / 2); g.lineTo(n.x + n.w, n.y + n.h - bw[i] / 2) }
          else if (i === 1) { g.moveTo(n.x + n.w - bw[i] / 2, n.y); g.lineTo(n.x + n.w - bw[i] / 2, n.y + n.h) } else { g.moveTo(n.x + bw[i] / 2, n.y); g.lineTo(n.x + bw[i] / 2, n.y + n.h) }
          g.stroke(); g.setLineDash([]);
        });
      }
      if (cl.contains("arp")) for (const s of [-1, 1]) { g.save(); g.translate(s < 0 ? n.x + 28 : n.x + n.w - 28, n.y); g.rotate(s * 0.4); g.fillStyle = "rgba(236,222,180,.8)"; g.fillRect(-43, -13, 86, 26); g.restore() }
      if (cl.contains("arf")) {
        g.fillStyle = "#000"; g.fillRect(n.x, n.y, n.w, n.h);
        if (strip.complete && strip.naturalWidth) { const f = clamp(Math.round((parseFloat(cs.backgroundPositionX) || 0) / 100 * 14), 0, 14), fw = strip.naturalWidth / 15; g.drawImage(strip, f * fw, 0, fw, strip.naturalHeight, n.x, n.y, n.w, n.h) }
      } else if (n.tag === "IMG") {
        if (el.complete && el.naturalWidth) {
          let dx = n.x, dy = n.y, dw = n.w, dh = n.h;
          if (cs.objectFit === "contain") { const k = Math.min(n.w / el.naturalWidth, n.h / el.naturalHeight), p = cs.objectPosition.split(" ").map(parseFloat); dw = el.naturalWidth * k; dh = el.naturalHeight * k; dx = n.x + (n.w - dw) * (isNaN(p[0]) ? 50 : p[0]) / 100; dy = n.y + (n.h - dh) * (isNaN(p[1]) ? 50 : p[1]) / 100 }
          g.drawImage(el, dx, dy, dw, dh);
        } else if (!el._b3) { el._b3 = 1; el.addEventListener("load", () => { for (const q of Object.values(P)) if (q.el && q.el.contains(el)) q.dirty = true }, { once: true }) }
      } else if (n.tag === "SVG") {
        const vb = (el.getAttribute("viewBox") || "0 0 100 100").split(/[\s,]+/).map(Number); let sx = n.w / vb[2], sy = n.h / vb[3], tx = n.x, ty = n.y;
        if (el.getAttribute("preserveAspectRatio") !== "none") { const k = Math.min(sx, sy); tx += (n.w - vb[2] * k) / 2; ty += (n.h - vb[3] * k) / 2; sx = sy = k }
        g.translate(tx, ty); g.scale(sx, sy); g.translate(-vb[0], -vb[1]); const ga = g.globalAlpha, col = c => c === "currentColor" ? cs.color : c;
        for (const p of el.querySelectorAll("path,circle")) {
          let path; if (p.tagName === "circle") { path = new Path2D(); path.arc(+p.getAttribute("cx"), +p.getAttribute("cy"), +p.getAttribute("r"), 0, 7) } else path = new Path2D(p.getAttribute("d"));
          const st = p.getAttribute("stroke"), fl = p.getAttribute("fill"); g.globalAlpha = ga * (+(p.getAttribute("opacity") || 1));
          if (fl && fl !== "none") { g.fillStyle = col(fl); g.fill(path) }
          if (st && st !== "none") { g.strokeStyle = col(st); g.lineWidth = +(p.getAttribute("stroke-width") || 1); g.lineCap = p.getAttribute("stroke-linecap") || "butt"; g.lineJoin = p.getAttribute("stroke-linejoin") || "miter"; g.stroke(path) }
        }
      }
      for (const k of n.kids) this.paint(k);
      g.restore();
    }
    words(n) {
      const g = this.g, cs = n.cs, font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      g.font = font; g.fillStyle = cs.color; g.textBaseline = "alphabetic";
      try { g.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing } catch (e) {}
      let m = FM.get(font); if (!m) { const t = g.measureText("Hg"), fs = parseFloat(cs.fontSize); m = { a: t.fontBoundingBoxAscent || fs * 0.8, d: t.fontBoundingBoxDescent || fs * 0.2 }; FM.set(font, m) }
      const strike = (cs.textDecorationLine || "").includes("line-through");
      for (const w of n.text) { g.fillText(w.t, w.x, w.y + (w.h - (m.a + m.d)) / 2 + m.a); if (strike) g.fillRect(w.x - 4, w.y + w.h * 0.5, w.w + 8, 3) }
    }
  }
  function spreadDom(key) { const w = document.createElement("div"); w.className = "b3w"; const [l, r] = LB.pages(key); w.innerHTML = l + r; stage.appendChild(w); LB.fit(w); return w }

  // ================================================================== the object
  const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0 }, o));
  const leather = std({ color: 0x4a2617, roughness: 0.62 }), brass = std({ color: 0xc9a24a, roughness: 0.32, metalness: 1 });
  const cover = std({ map: coverTex, roughness: 0.62 });
  const edgeTex = (() => { const c = document.createElement("canvas"); c.width = 8; c.height = 64; const g = c.getContext("2d"); g.fillStyle = "#d9c69a"; g.fillRect(0, 0, 8, 64); for (let y = 0; y < 64; y += 2) { g.fillStyle = `rgba(110,82,46,${0.18 + Math.random() * 0.3})`; g.fillRect(0, y, 8, 1) } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t })();
  const edgeM = std({ map: edgeTex, side: THREE.DoubleSide });
  const P = { L: new Page(), R: new Page(), A: new Page(), B: new Page() };
  const pageMat = (pg, side, off) => { const m = std({ map: pg.tex, emissive: 0xffffff, emissiveMap: pg.tex, emissiveIntensity: 0.16, side, polygonOffset: !!off, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); (pg.mats = pg.mats || []).push(m); return m };
  // two page surfaces trade their painted pictures (and what's on them): nothing is painted or sent to the GPU again
  const FIELDS = ["cv", "g", "tex", "el", "list", "live", "regions", "sig", "dirty"];
  function swap(a, b) { for (const k of FIELDS) { const v = a[k]; a[k] = b[k]; b[k] = v } for (const q of [a, b]) for (const m of q.mats || []) { m.map = q.tex; m.emissiveMap = q.tex } }
  const group = new THREE.Group(), pivot = new THREE.Group(), right = new THREE.Group(), hinge = new THREE.Group(), left = new THREE.Group();
  group.add(pivot); pivot.add(right); pivot.add(hinge); hinge.add(left);
  const HY = BOARD + 0.011; hinge.position.set(0, HY, 0); left.position.set(0, -HY, 0);
  let TL = 0.011, TR = 0.011, U = 0, C = 0;
  const fallback = sx => { const m = new THREE.Mesh(new THREE.BoxGeometry(PW + LIP, BOARD, PH + 2 * LIP), sx < 0 ? [leather, leather, leather, cover, leather, leather] : leather); m.position.set(sx * (PW + LIP) / 2, BOARD / 2, 0); return m };
  let boardL = fallback(-1), boardR = fallback(1); left.add(boardL); right.add(boardR);
  // (the brass corners and rivets belong to the outside of the cover: with the book open they only poke out
  // from under the pages, so they're shown while it is shut)
  const trims = [];
  function setBoards(L, R) {
    for (const [o, par, old] of [[L, left, boardL], [R, right, boardR]]) {
      o.position.set(0, 0, 0); o.traverse(m => { if (/_corner\d+$/.test(m.name)) trims.push(m); if (m.isMesh) { const n = m.material.name || ""; m.material = n.startsWith("cover") ? cover : n.startsWith("brass") ? brass : leather; m.castShadow = true; m.receiveShadow = true } });
      par.remove(old); par.add(o);
    }
    boardL = L; boardR = R; for (const m of trims) m.visible = U < 0.9;
  }
  function prof(c) { const xs = new Float32Array(NS + 1), ys = new Float32Array(NS + 1), ph = new Float32Array(NS + 1), ds = PW / NS; let x = 0, y = 0; ph[0] = c * A0; for (let i = 1; i <= NS; i++) { const a = c * A0 * Math.exp(-((i - 0.5) * ds) / LAM); x += Math.cos(a) * ds; y += Math.sin(a) * ds; xs[i] = x; ys[i] = y; ph[i] = c * A0 * Math.exp(-(i * ds) / LAM) } return { xs, ys, ph, drop: y } }
  function side(sgn, pg, parent) {
    const top = new THREE.BufferGeometry(), n = (NS + 1) * 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
    for (let i = 0; i <= NS; i++) for (let j = 0; j < 2; j++) { const k = i * 2 + j; uv[k * 2] = sgn > 0 ? i / NS : 1 - i / NS; uv[k * 2 + 1] = 1 - j }
    for (let i = 0; i < NS; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; if (sgn > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d) }
    top.setAttribute("position", new THREE.BufferAttribute(pos, 3)); top.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); top.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); top.setIndex(idx);
    const tm = new THREE.Mesh(top, pageMat(pg, THREE.FrontSide)); tm.receiveShadow = true; tm.frustumCulled = false; parent.add(tm);
    // the block's edges: head, tail, fore-edge
    const eg = new THREE.BufferGeometry(), en = (NS + 1) * 4 + 4, ep = new Float32Array(en * 3), enr = new Float32Array(en * 3), euv = new Float32Array(en * 2), ei = [];
    for (let e = 0; e < 2; e++) for (let i = 0; i < NS; i++) { const a = e * (NS + 1) * 2 + i * 2; ei.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    const f0 = (NS + 1) * 4; ei.push(f0, f0 + 1, f0 + 2, f0 + 1, f0 + 3, f0 + 2);
    eg.setAttribute("position", new THREE.BufferAttribute(ep, 3)); eg.setAttribute("normal", new THREE.BufferAttribute(enr, 3)); eg.setAttribute("uv", new THREE.BufferAttribute(euv, 2)); eg.setIndex(ei);
    const em = new THREE.Mesh(eg, edgeM); em.castShadow = true; em.receiveShadow = true; em.frustumCulled = false; parent.add(em);
    return { sgn, tm, pos, nor, ep, enr, euv, top, eg, yg: 0, T: 0 };
  }
  const SR = side(1, P.R, right), SL = side(-1, P.L, left);
  function shape(S, T, pr) {
    S.T = T; S.yg = BOARD + T - pr.drop;
    for (let i = 0; i <= NS; i++) for (let j = 0; j < 2; j++) {
      const k = (i * 2 + j) * 3; S.pos[k] = S.sgn * pr.xs[i]; S.pos[k + 1] = S.yg + pr.ys[i]; S.pos[k + 2] = (j - 0.5) * PH;
      S.nor[k] = -S.sgn * Math.sin(pr.ph[i]); S.nor[k + 1] = Math.cos(pr.ph[i]); S.nor[k + 2] = 0;
    }
    S.top.attributes.position.needsUpdate = true; S.top.attributes.normal.needsUpdate = true;
    for (let e = 0; e < 2; e++) for (let i = 0; i <= NS; i++) for (let j = 0; j < 2; j++) {
      const k = e * (NS + 1) * 2 + i * 2 + j, y = j ? S.yg + pr.ys[i] : BOARD;
      S.ep[k * 3] = S.sgn * pr.xs[i]; S.ep[k * 3 + 1] = y; S.ep[k * 3 + 2] = (e - 0.5) * PH; S.enr[k * 3 + 2] = e ? 1 : -1; S.euv[k * 2] = i / NS * 3; S.euv[k * 2 + 1] = y / 0.012;
    }
    const f0 = (NS + 1) * 4, xe = S.sgn * pr.xs[NS], yt = S.yg + pr.ys[NS];
    [[-0.5, BOARD], [-0.5, yt], [0.5, BOARD], [0.5, yt]].forEach(([z, y], q) => { const k = f0 + q; S.ep[k * 3] = xe; S.ep[k * 3 + 1] = y; S.ep[k * 3 + 2] = z * PH; S.enr[k * 3] = S.sgn; S.enr[k * 3 + 2] = 0; S.euv[k * 2] = (z + 0.5) * 8; S.euv[k * 2 + 1] = y / 0.012 });
    S.eg.attributes.position.needsUpdate = true; S.eg.attributes.normal.needsUpdate = true; S.eg.attributes.uv.needsUpdate = true;
  }
  // How deep a side curves into the gutter follows how thick that side is: a thin stack lies flat, a thick one
  // rolls down. Both sides then meet in the gutter just above the board (never under it).
  const D1 = prof(1).drop, GAP = 0.0012, cOf = T => C * clamp((T - GAP) / D1, 0.04, 1.3);
  let PR = prof(0), PRL = PR;
  function reshape() { PR = prof(cOf(TR)); PRL = prof(cOf(TL)); shape(SR, TR, PR); shape(SL, TL, PRL) }
  // the spine: a soft leather back from one board's edge round to the other's
  const spG = new THREE.BufferGeometry(), SPN = 10, spP = new Float32Array((SPN + 1) * 2 * 3), spI = [];
  for (let i = 0; i < SPN; i++) { const a = i * 2; spI.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  spG.setAttribute("position", new THREE.BufferAttribute(spP, 3)); spG.setIndex(spI);
  const spine = new THREE.Mesh(spG, std({ color: 0x3e2014, roughness: 0.6, side: THREE.DoubleSide })); spine.frustumCulled = false; spine.castShadow = true; pivot.add(spine);
  function setOpen(u) {
    U = u; C = sstep(0.6, 1, u); const th = -Math.PI * (1 - u); for (const m of trims) m.visible = u < 0.9; hinge.rotation.z = th; pivot.position.x = -(PW + LIP) / 2 * (1 - u);
    const bx = HY * Math.sin(th), by = HY - HY * Math.cos(th), len = Math.hypot(bx, by), nx = len > 1e-5 ? -by / len : -1, ny = len > 1e-5 ? bx / len : 0, bul = Math.min(0.012, len * 0.3);
    for (let i = 0; i <= SPN; i++) { const t = i / SPN, k = 4 * t * (1 - t), x = bx * t + nx * bul * k - 0.0008, y = by * t + ny * bul * k - 0.0006; for (let j = 0; j < 2; j++) { const q = (i * 2 + j) * 3; spP[q] = x; spP[q + 1] = y; spP[q + 2] = (j - 0.5) * (PH + 2 * LIP) } }
    spG.attributes.position.needsUpdate = true; spG.computeVertexNormals(); spine.visible = u < 0.985; reshape();
  }
  // the turning leaf
  const LN = (NS + 1) * (NV + 1), lp = new Float32Array(LN * 3), ln = new Float32Array(LN * 3), uvA = new Float32Array(LN * 2), uvB = new Float32Array(LN * 2), li = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NS; i++) { const k = j * (NS + 1) + i; uvA[k * 2] = i / NS; uvB[k * 2] = 1 - i / NS; uvA[k * 2 + 1] = uvB[k * 2 + 1] = 1 - j / NV }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NS; i++) { const a = j * (NS + 1) + i, b = a + NS + 1; li.push(a, b, a + 1, b, b + 1, a + 1) }
  const posA = new THREE.BufferAttribute(lp, 3), norA = new THREE.BufferAttribute(ln, 3);
  const gA = new THREE.BufferGeometry(), gB = new THREE.BufferGeometry();
  for (const [g, uv] of [[gA, uvA], [gB, uvB]]) { g.setAttribute("position", posA); g.setAttribute("normal", norA); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(li) }
  const leafA = new THREE.Mesh(gA, pageMat(P.A, THREE.FrontSide, true)), leafB = new THREE.Mesh(gB, pageMat(P.B, THREE.BackSide, true));
  for (const m of [leafA, leafB]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.visible = false; pivot.add(m) }
  function leafPose(t) {
    const ds = PW / NS, yg = SR.yg + (SL.yg - SR.yg) * t + 0.0012, cR = cOf(TR), cL = cOf(TL);
    for (let j = 0; j <= NV; j++) {
      const v = j / NV, tv = clamp(t + 0.14 * (v - 0.5) * Math.sin(Math.PI * t), 0, 1); let x = 0, y = yg;
      for (let i = 0; i <= NS; i++) {
        const s = i * ds, e0 = A0 * Math.exp(-s / LAM), p = ease(clamp(tv * (1 + KLAG) - KLAG * (1 - s / PW), 0, 1)), ph = cR * e0 + (Math.PI - (cR + cL) * e0) * p;
        if (i) { const sm = (i - 0.5) * ds, f0 = A0 * Math.exp(-sm / LAM), pm = ease(clamp(tv * (1 + KLAG) - KLAG * (1 - sm / PW), 0, 1)), pa = cR * f0 + (Math.PI - (cR + cL) * f0) * pm; x += Math.cos(pa) * ds; y += Math.sin(pa) * ds }
        const k = (j * (NS + 1) + i) * 3; lp[k] = x; lp[k + 1] = y; lp[k + 2] = (v - 0.5) * PH; ln[k] = -Math.sin(ph); ln[k + 1] = Math.cos(ph); ln[k + 2] = 0;
      }
    }
    posA.needsUpdate = true; norA.needsUpdate = true;
  }
  // Artemiy's lightning: the storm from the lore book (forked bolts that strike again and crackle), drawn on a
  // glowing sheet just above the pages and reaching past them onto the desk
  const ZW = 1536, ZH = 1040, ZM = 15;                          // (the sheet covers the spread plus 15% all round)
  const bcv = document.createElement("canvas"); bcv.width = ZW; bcv.height = ZH; const bg = bcv.getContext("2d"), btex = new THREE.CanvasTexture(bcv);
  const bolt = new THREE.Mesh(new THREE.PlaneGeometry(PW * 2 * (100 + 2 * ZM) / 100, PH * (100 + 2 * ZM) / 100), new THREE.MeshBasicMaterial({ map: btex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  bolt.rotation.x = -Math.PI / 2; bolt.position.y = 0.05; bolt.visible = false; bolt.renderOrder = 5; pivot.add(bolt);
  let boltT = -1, storm = null, zapEnv = 0, zapDark = 0, zapHold = false;
  const zx = x => (x + ZM) / (100 + 2 * ZM) * ZW, zy = y => (y + ZM) / (100 + 2 * ZM) * ZH;
  function drawBolt() {
    const f = storm.at(boltT); zapEnv = f.env; zapDark = sstep(0, 0.04, boltT) * (1 - sstep(storm.T - 0.7, storm.T, boltT));
    for (const q of Object.values(P)) for (const m of q.mats || []) m.emissiveIntensity = 0.16 * (1 - 0.8 * zapDark);     // (the pages stop glowing in the dark)
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.globalCompositeOperation = "source-over"; bg.clearRect(0, 0, ZW, ZH);
    bg.globalCompositeOperation = "lighter"; bg.lineJoin = "round"; bg.lineCap = "round";
    const pass = (l, col, a, w) => { bg.globalAlpha = Math.min(1, a); bg.strokeStyle = col; bg.lineWidth = w; bg.beginPath(); l.p.forEach(([x, y], i) => i ? bg.lineTo(zx(x), zy(y)) : bg.moveTo(zx(x), zy(y))); bg.stroke() };
    for (const l of f.lines) if (l.after) pass(l, "#8f74ff", l.a * 0.45, 14 * l.w);
    for (const l of f.lines) if (!l.after) pass(l, "#7d5cff", l.a * 0.22, 56 * l.w);
    for (const l of f.lines) if (!l.after) pass(l, "#c9b8ff", l.a * 0.65, 24 * l.w);
    for (const l of f.lines) if (!l.after) pass(l, "#ffffff", l.a, 8 * l.w);
    if (f.env > 0.05) {                                          // the whole sheet lights up with the flash
      const g = bg.createRadialGradient(ZW / 2, ZH * 0.42, 0, ZW / 2, ZH * 0.42, ZW * 0.6); g.addColorStop(0, "rgba(235,228,255,1)"); g.addColorStop(1, "rgba(160,140,255,0)");
      bg.globalAlpha = 0.05 * f.env; bg.fillStyle = g; bg.fillRect(0, 0, ZW, ZH);
    }
    bg.globalAlpha = 1; bg.globalCompositeOperation = "source-over"; btex.needsUpdate = true;
    return f.done;
  }
  function zap(at = 0, hold = false) { storm = LB.ZAP.storm(Math.random() * 1e9); boltT = at; zapHold = hold; bolt.visible = true; drawBolt(); onStrike && onStrike() }

  // ================================================================== turning
  let cur = null, curW = null, isOpen = false, anim = null, turn_ = null, want = null, shownAt = 0, strikeT = 0, thunderT = 0;
  function blocks(key) { const f = ORDER.indexOf(key) / Math.max(1, ORDER.length - 1); TL = 0.004 + 0.014 * f; TR = 0.004 + 0.014 * (1 - f) }
  const pre = new Set();
  function preload(key) {
    const i = ORDER.indexOf(key);
    for (const k of [ORDER[i + 1], ORDER[i - 1], ORDER[i + 2], ORDER[i + 3], ORDER[i - 2]]) if (k) for (const m of LB.pages(k).join("").matchAll(/src="([^"]+)"/g)) if (!pre.has(m[1])) { pre.add(m[1]); const im = new Image(); im.decoding = "async"; im.src = m[1] }
  }
  function landed() { shownAt = performance.now(); arm(); setTimeout(() => preload(cur), 60); onTurn && onTurn(cur, LB.labelText(cur), ORDER.indexOf(cur), ORDER.length) }
  function showNow(key) {
    if (curW) curW.remove(); cur = key; curW = spreadDom(key); blocks(key); reshape();
    P.L.set(curW.children[0]); P.R.set(curW.children[1]); landed();
  }
  function begin(key, manual) {
    const dist = ORDER.indexOf(key) - ORDER.indexOf(cur), fwd = dist > 0, nw = spreadDom(key);
    if (fwd) { swap(P.A, P.R); P.R.set(nw.children[1]); P.B.set(nw.children[0]) } else { swap(P.B, P.L); P.L.set(nw.children[0]); P.A.set(nw.children[1]) }
    turn_ = { key, fwd, nw, t: fwd ? 0 : 1, manual, dur: Math.abs(dist) > 1 ? 0.42 : 0.55, u: 0, from: cur, tl0: TL, tr0: TR, settle: null };
    blocks(key); turn_.tl1 = TL; turn_.tr1 = TR; TL = turn_.tl0; TR = turn_.tr0;
    leafA.visible = leafB.visible = true; leafPose(turn_.t);
    if (!manual && LB.turnSound) LB.turnSound(Math.abs(dist));
    const c = key !== "contents" ? LB.chOf(key) : null; onChapter && onChapter(c ? c.k : null);
  }
  function finish(done) {
    const T = turn_; turn_ = null; leafA.visible = leafB.visible = false;
    if (done) {
      if (curW) curW.remove(); cur = T.key; curW = T.nw; stage.appendChild(curW);          // (put back in: its animations start now)
      TL = T.tl1; TR = T.tr1; reshape(); if (T.fwd) swap(P.L, P.B); else swap(P.R, P.A); landed();   // (the leaf already shows the new page)
    } else { T.nw.remove(); TL = T.tl0; TR = T.tr0; reshape(); if (T.fwd) swap(P.R, P.A); else swap(P.L, P.B); const c = cur !== "contents" ? LB.chOf(cur) : null; onChapter && onChapter(c ? c.k : null) }
    const w = want; want = null; if (w && w !== cur) go(w);
  }
  function go(key) {
    key = LB.fix(key);
    if (!isOpen || anim) return;
    if (turn_) { want = key; return }
    if (key === cur) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { const c = key !== "contents" ? LB.chOf(key) : null; onChapter && onChapter(c ? c.k : null); showNow(key); return }
    begin(key, false);
  }
  function turn(d) { const base = turn_ ? (want || turn_.key) : cur, i = ORDER.indexOf(base) + d; if (i >= 0 && i < ORDER.length) go(ORDER[i]) }
  function arm() {
    clearTimeout(strikeT); clearTimeout(thunderT);
    const p = LB.byKey[cur]; if (!p || p.anim !== "artemiy" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    LB.armThunder(); const at = shownAt;
    thunderT = setTimeout(() => { if (shownAt === at && isOpen && !turn_) LB.thunder() }, 25720);
    strikeT = setTimeout(() => { if (shownAt === at && isOpen && !turn_) zap() }, 26000);
  }
  function open(key) {
    isOpen = true; const k = LB.fix(key || "contents"); const c = k !== "contents" ? LB.chOf(k) : null; onChapter && onChapter(c ? c.k : null);
    showNow(k); anim = { t: 0, dur: 1.25, from: U, to: 1, end: null }; LB.turnSound && LB.turnSound(1);
  }
  function close(done) {
    clearTimeout(strikeT); clearTimeout(thunderT); if (turn_) finish(turn_.t > 0.5 === turn_.fwd);
    anim = { t: 0, dur: 1.0, from: U, to: 0, end: () => { isOpen = false; done && done() } }; LB.turnSound && LB.turnSound(2);
  }
  function update(dt) {
    if (anim) { anim.t += dt; const u = Math.min(1, anim.t / anim.dur); setOpen(anim.from + (anim.to - anim.from) * ease(u)); if (u >= 1) { const e = anim.end; anim = null; e && e() } }
    if (turn_) {
      const T = turn_;
      if (!T.manual) { T.u = Math.min(1, T.u + dt / T.dur * (want && want !== T.key ? 2.5 : 1)); const e = eout(T.u); T.t = T.settle ? T.settle.from + (T.settle.to - T.settle.from) * e : (T.fwd ? e : 1 - e) }
      const k = T.fwd ? T.t : 1 - T.t; TL = T.tl0 + (T.tl1 - T.tl0) * k; TR = T.tr0 + (T.tr1 - T.tr0) * k; reshape(); leafPose(T.t);
      if (!T.manual && T.u >= 1) finish(T.settle ? T.settle.done : true);
    }
    if (isOpen) { P.L.tick(); P.R.tick() }
    if (turn_) for (const q of [P.A, P.B]) if (q.dirty && q.el) { q.dirty = false; q.redo() }       // (a picture that loads mid-turn)
    if (boltT >= 0) { if (!zapHold) boltT += dt; if (drawBolt()) { boltT = -1; zapEnv = zapDark = 0; bolt.visible = false; for (const q of Object.values(P)) for (const m of q.mats || []) m.emissiveIntensity = 0.16 } }
  }
  // ---------------------------------------------------------------- the mouse: links, corners, click or drag a page to turn it
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(); let down = null;
  function hit(x, y, cam) {
    v2.set(x, y); ray.setFromCamera(v2, cam); const h = ray.intersectObjects([SL.tm, SR.tm], false)[0]; if (!h) return null;
    const sideK = h.object === SL.tm ? "L" : "R", px = h.uv.x * EPX, py = (1 - h.uv.y) * EPY, pg = P[sideK];
    return { side: sideK, reg: pg.regions.find(r => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) || null };
  }
  function pointer(type, x, y, cam) {
    if (!isOpen || anim) return "default";
    if (type === "down") { const h = hit(x, y, cam); down = h ? { x, h, drag: false } : null; return "pointer" }
    if (type === "move") {
      if (down && !turn_ && !down.drag) {
        const dx = x - down.x, dir = down.h.side === "R" ? 1 : -1, i = ORDER.indexOf(cur) + dir;
        if (dx * dir < -0.03 && i >= 0 && i < ORDER.length) { down.drag = true; begin(ORDER[i], true); LB.turnSound && LB.turnSound(1) }
      }
      if (down && down.drag && turn_ && turn_.manual) { const k = clamp(Math.abs(x - down.x) / 0.9, 0, 1); turn_.t = turn_.fwd ? k : 1 - k; return "grabbing" }
      const h = hit(x, y, cam); return h ? (h.reg ? "pointer" : "grab") : "default";
    }
    if (type === "up" || type === "cancel") {
      const d = down; down = null; if (!d) return "default";
      if (d.drag && turn_ && turn_.manual) { const T = turn_, k = T.fwd ? T.t : 1 - T.t, done = k > 0.28 && type === "up"; T.manual = false; T.u = 0; T.dur = 0.32; T.settle = { from: T.t, to: done === T.fwd ? 1 : 0, done }; return "default" }
      if (type === "up") { const h = hit(x, y, cam); if (h && h.side === d.h.side) { const r = h.reg; if (r && r.key) go(r.key); else if (r && r.step) turn(r.step); else turn(h.side === "R" ? 1 : -1) } }
    }
    return "default";
  }
  setOpen(0);
  return { group, open, close, go, turn, update, pointer, setBoards, get isOpen() { return isOpen }, get key() { return cur }, get busy() { return !!anim || !!turn_ }, get flash() { return boltT >= 0 ? zapEnv : 0 }, get storm() { return boltT >= 0 ? zapDark : 0 }, zap, PW, PH };
}
