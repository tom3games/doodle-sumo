// 土俵と力士の描画（Canvas 2D・固定カメラ）。物理は sim.js。ここは表示だけ
// 世界は「紙工作の国技館」: 吊り屋根・水引幕・四色の房・切り絵の観客。力士は左右に二つ折りにした紙（V の字）で立つ
import { P, rotOf, YAW } from './sim.js?v=14'
import { shapeOf, FOLD } from './sprite.js?v=14'
const THICK = 22
const C = { clay: '#cc9f66', side: '#94693a', side2: '#7c5730', straw: '#dcb85f', strawD: '#a98534', line: '#f6efde', ink: '#1c1c22', red: '#b8312f' }
const lerp = (a, b, t) => a + (b - a) * t
const FUSA = ['#2f5b8a', '#a8322c', '#ece4d0', '#26262b'] // 青・赤・白・黒

function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 }
function grain(ctx, w, h, n, seed, a0 = 0.05) {
  const r = rnd(seed)
  for (let i = 0; i < n; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '255,240,210' : '40,24,10'},${a0 + r() * a0})`; ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 1.4) }
}
// 二つ折りの紙の力士。紙は左右に二つ折り（真ん中の縦の折り目で山折り）にして、V の字に開いて立つ
// 折り目で左右の半分に分けた絵・裏（紙の色）・影の濃さ用の型・折り目の筋を一度だけ作る
function tintC(src, color) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height
  const x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c
}
export function halvesOf(spr) {
  if (spr.halves) return spr.halves
  const w = spr.cv.width, h = spr.cv.height, xc = Math.round(w / 2)
  const cut = (src, x0, x1) => { const c = document.createElement('canvas'); c.width = Math.max(1, x1 - x0); c.height = h; c.getContext('2d').drawImage(src, -x0, 0); return c }
  const dark = tintC(spr.cv, '#2e1c0c'), back = tintC(spr.cv, '#c9b68e')
  // 折り目の筋: 左は光る山・右は影（紙のある所だけ）
  const cr = document.createElement('canvas'); cr.width = 8; cr.height = h
  { const x = cr.getContext('2d'); x.drawImage(spr.cv, -(xc - 4), 0); x.globalCompositeOperation = 'source-in'
    const g = x.createLinearGradient(0, 0, 8, 0); g.addColorStop(0, 'rgba(255,250,235,0)'); g.addColorStop(0.38, 'rgba(255,250,235,0.6)'); g.addColorStop(0.5, 'rgba(70,45,20,0.6)'); g.addColorStop(1, 'rgba(70,45,20,0)')
    x.fillStyle = g; x.fillRect(0, 0, 8, h) }
  return spr.halves = { xc, w, h, L: cut(spr.cv, 0, xc), R: cut(spr.cv, xc, w), dL: cut(dark, 0, xc), dR: cut(dark, xc, w), bL: cut(back, 0, xc), bR: cut(back, xc, w), cr }
}
// 片方の半分を、折り目（x=cx）を軸に a（0=正面・FOLD=立った時・PI=裏に畳まれた）だけ回して描く
export function drawHalf(c, H, side, a, cx, oy, k, ky, shade) {
  const ca = Math.cos(a), sa = Math.sin(a), face = ca >= 0
  const img = side < 0 ? (face ? H.L : H.bL) : (face ? H.R : H.bR), dk = side < 0 ? H.dL : H.dR
  const pw = (side < 0 ? H.xc : H.w - H.xc) * k, ph = H.h * k
  c.save(); c.translate(cx, 0)
  // 右の半分: (u,v)→(u cos a, v − u sin a ky)。左の半分は u<0 なので y の向きを逆に
  c.transform(ca, -side * sa * ky, 0, 1, 0, 0)
  const x0 = side < 0 ? -pw : 0
  c.drawImage(img, x0, oy, pw, ph)
  if (shade > 0.005) { c.globalAlpha = Math.min(0.6, shade); c.drawImage(dk, x0, oy, pw, ph) }
  c.restore()
}
// 原点は足元の真ん中。open: 0=閉じて（右の半分が裏に畳まれて）平ら 1=V の字に開いて立つ（1を少し越えてもよい）
// flat=true の時は open: 0=平らに広げた紙 1=V の字（切り抜いた直後に折って立てる）
// yaw: 体のひねり（正=右を向く）。折り目を軸に、左の半分は手前へ・右の半分は奥へ回る
// fold: 折りの角度（ぶつかった瞬間は浅くなる＝山折りの折り目がつぶれて V が開く）
export function drawPaperDoll(c, spr, s, open, ky, flat = false, yaw = 0, fold = FOLD) {
  const sh = shapeOf(spr), D = sh.draw, k = D.k * s, H = halvesOf(spr)
  const Hs = (D.y1 + 1 - D.y0) * k, cx = (H.xc - D.axis) * k, oy = -(D.y1 + 1) * k
  const aL = Math.max(0, open) * fold - yaw, aR = (flat ? Math.max(0, open) * fold : Math.PI - Math.max(0, open) * (Math.PI - fold)) + yaw
  c.imageSmoothingQuality = 'high'
  // 光は左上: 左の半分は明るいまま、右の半分は奥へ向くほど暗い。裏は暗め
  const shR = Math.cos(aR) >= 0 ? Math.max(0, 0.08 + 0.42 * Math.sin(aR)) : 0.3, shL = Math.cos(aL) >= 0 ? Math.max(0, 0.4 * Math.sin(aL) - 0.12) : 0.3
  // 奥にある半分から描く（右の半分が裏に畳まれている間は右が奥）
  const crease = () => { if (Math.cos(aR) >= 0 && Math.cos(aL) >= 0 && aL + aR > 0.05) c.drawImage(H.cr, cx - 4 * k, oy, 8 * k, H.h * k) }
  if (Math.cos(aR) < 0) { drawHalf(c, H, 1, aR, cx, oy, k, ky, shR); drawHalf(c, H, -1, aL, cx, oy, k, ky, shL) }
  else if (Math.sin(aL) > Math.sin(aR)) { drawHalf(c, H, -1, aL, cx, oy, k, ky, shL); drawHalf(c, H, 1, aR, cx, oy, k, ky, shR); crease() }
  else { drawHalf(c, H, 1, aR, cx, oy, k, ky, shR); drawHalf(c, H, -1, aL, cx, oy, k, ky, shL); crease() }
  return Hs
}

export class Arena {
  constructor(cv) {
    this.cv = cv; this.ctx = cv.getContext('2d'); this.W = 0; this.H = 0; this.dpr = 1
    this.sprites = [null, null]; this.names = ['', '']; this.fx = []; this.shake = 0; this.dohyoWob = 0
    this.speck = []; const r = rnd(5)
    for (let i = 0; i < 180; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (P.R - 8); this.speck.push([Math.cos(a) * d, Math.sin(a) * d, 0.4 + r() * 0.9, r() < 0.5 ? 0 : 1]) }
    this.drop = [0, 0]; this.open = [1, 1]; this.hop = [0, 0]
    // 折り目のつぶれ（見た目だけ）: squash はぶつかった瞬間に上がってすぐ戻る・press は押し合っている間の分
    this.resize()
  }
  resize() {
    const r = this.cv.getBoundingClientRect(); const W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height))
    const dpr = Math.min(2.5, window.devicePixelRatio || 1)
    if (W === this.W && H === this.H && dpr === this.dpr && this.cxFrac === this._cxf) return
    this._cxf = this.cxFrac
    this.W = W; this.H = H; this.dpr = dpr; this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr)
    const R = P.R
    // 横から少し見下ろす。縦長の画面ほど少し上から
    this.ky = Math.max(0.4, Math.min(0.56, 0.4 + (H / W - 1.2) * 0.18))
    const need = 2 * R * this.ky + 96 + THICK + 18
    this.s = Math.min((W * (this.cxFrac && this.cxFrac !== 0.5 ? 0.3 : 0.43)) / (R + 6), (H * 0.86) / need)
    this.cx = W * (this.cxFrac || 0.5)
    // 土俵は画面の下に寄せ、上に吊り屋根と客席の空きを取る
    this.cy = H - (R * this.ky + THICK + 22) * this.s
    this.bg = null
  }
  f(y) { return Math.max(0.6, Math.min(1.5, 1 + 0.08 * (y / P.R))) }
  pt(x, y, z = 0) { const f = this.f(y); return [this.cx + x * this.s * f, this.cy + y * this.ky * this.s * f - z * this.s] }
  setWrestlers(a, b, names) { this.sprites = [a, b]; this.names = names; for (const s of [a, b]) if (s) shapeOf(s) }
  addFx(k, x, y, s, z = 6) {
    if (k === 'bump') { const q = Math.min(1, 0.35 + (s || 0) / 14); this.squash = (this.squash || [0, 0]).map(v => Math.max(v, q)) }
    if (k === 'bump') for (let i = 0; i < 7; i++) this.fx.push({ k: 'bit', x, y, z, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 30, vz: 30 + Math.random() * 50, life: 0.6, rot: Math.random() * 6 })
    if (k === 'land') for (let i = 0; i < 8; i++) this.fx.push({ k: 'dust', x, y, z: -THICK, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 50, vz: 15 + Math.random() * 25, life: 0.7, rot: 0 })
    if (k === 'tap') for (let i = 0; i < 3; i++) this.fx.push({ k: 'dust', x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 8, z: 0, vx: (Math.random() - 0.5) * 30, vy: 0, vz: 8 + Math.random() * 10, life: 0.35, rot: 0 })
  }
  tapHop(i) { this.hop[i] = 1 }

  // ---- 背景（大きさが変わった時だけ描き直す） ----
  makeBg() {
    const W = this.W, H = this.H, c = document.createElement('canvas'); c.width = Math.round(W * this.dpr); c.height = Math.round(H * this.dpr)
    const x = c.getContext('2d'); x.scale(this.dpr, this.dpr)
    const s = this.s, cx = this.cx, ringW = (P.R + 6) * s, backY = this.cy - P.R * this.ky * s
    // 館内の暗がり（暖かい焦げ茶）
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b1512'); g.addColorStop(0.6, '#2a1f18'); g.addColorStop(1, '#1d1612')
    x.fillStyle = g; x.fillRect(0, 0, W, H)
    // 観客席: 切り絵の人の列（奥ほど暗い）。土俵の奥の縁の後ろ
    const r = rnd(11), rows = Math.max(5, Math.min(16, Math.ceil(backY / (14 * s)) + 1))
    for (let k = 0; k < rows; k++) {
      const t = k / (rows - 1), y0 = backY - (rows - k) * 14 * s + 8 * s, hs = (6 + 4 * t) * s
      x.fillStyle = `rgb(${Math.round(lerp(36, 58, t))},${Math.round(lerp(26, 40, t))},${Math.round(lerp(21, 30, t))})`
      x.fillRect(0, y0 + hs * 0.9, W, H)
      x.fillStyle = `rgb(${Math.round(lerp(48, 80, t))},${Math.round(lerp(35, 56, t))},${Math.round(lerp(29, 42, t))})`
      let px = -r() * hs * 2
      while (px < W + hs) {
        const hw = hs * (0.8 + r() * 0.35), hh = hs * (0.95 + r() * 0.4)
        x.beginPath(); x.arc(px, y0 - hh * 0.55, hw * 0.55, 0, 7); x.fill()
        x.beginPath(); x.ellipse(px, y0 + hh * 0.35, hw * 1.05, hh * 0.75, 0, Math.PI, 0); x.fill()
        x.fillRect(px - hw * 1.05, y0 + hh * 0.35, hw * 2.1, hs)
        px += hw * 2.25 + r() * hs * 0.4
      }
      x.fillStyle = `rgba(255,220,170,${0.04 + 0.05 * t})`; x.fillRect(0, y0 + hs * 0.9, W, 1.2)
    }
    // 土俵に落ちる明かり
    const lg = x.createRadialGradient(cx, this.cy, ringW * 0.2, cx, this.cy, ringW * 1.6)
    lg.addColorStop(0, 'rgba(255,214,150,0.22)'); lg.addColorStop(1, 'rgba(255,214,150,0)')
    x.fillStyle = lg; x.fillRect(0, 0, W, H)
    x.fillStyle = '#1a1411'; x.fillRect(0, this.cy + (P.R * this.ky + THICK * 0.5) * s, W, H)
    // 吊り屋根。幕の下の端は力士の頭より上
    const topW = ringW * 1.3, mb = Math.min(this.cy - 112 * s, backY - 30 * s), mh = 15 * s, roofH = 26 * s, ry = mb - mh
    const fusa = (fx, top, len, col, sc) => {
      x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 1.2 * sc; x.beginPath(); x.moveTo(fx, top); x.lineTo(fx, top + len * 0.45); x.stroke()
      x.fillStyle = col; x.beginPath(); x.arc(fx, top + len * 0.45, 3.2 * s * sc, 0, 7); x.fill()
      x.beginPath(); x.moveTo(fx - 2.6 * s * sc, top + len * 0.5); x.lineTo(fx + 2.6 * s * sc, top + len * 0.5); x.lineTo(fx + 4.4 * s * sc, top + len); x.lineTo(fx - 4.4 * s * sc, top + len); x.closePath(); x.fill()
      x.strokeStyle = 'rgba(0,0,0,0.2)'; x.lineWidth = 0.8
      for (let q = -3; q <= 3; q++) { x.beginPath(); x.moveTo(fx + q * 0.6 * s * sc, top + len * 0.53); x.lineTo(fx + q * 1.15 * s * sc, top + len); x.stroke() }
    }
    fusa(cx - topW * 0.36, mb - 2, 26 * s, FUSA[3], 0.8); fusa(cx + topW * 0.36, mb - 2, 26 * s, FUSA[2], 0.8)
    const shadowOn = () => { x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 6; x.shadowOffsetY = 3 }
    x.save(); shadowOn()
    x.fillStyle = '#3a2a1e'; x.beginPath(); x.moveTo(cx - topW * 0.62, ry); x.lineTo(cx - topW * 0.5, ry - roofH * 0.55); x.lineTo(cx, ry - roofH * 1.25); x.lineTo(cx + topW * 0.5, ry - roofH * 0.55); x.lineTo(cx + topW * 0.62, ry); x.closePath(); x.fill()
    x.restore()
    x.fillStyle = '#4a3626'; x.beginPath(); x.moveTo(cx - topW * 0.44, ry - roofH * 0.5); x.lineTo(cx, ry - roofH * 1.1); x.lineTo(cx + topW * 0.44, ry - roofH * 0.5); x.closePath(); x.fill()
    x.strokeStyle = '#c9a54e'; x.lineWidth = Math.max(1, 1.1 * s); x.beginPath(); x.moveTo(cx - topW * 0.3, ry - roofH * 0.6); x.lineTo(cx, ry - roofH * 0.95); x.lineTo(cx + topW * 0.3, ry - roofH * 0.6); x.stroke()
    x.strokeStyle = '#3a2a1e'; x.lineWidth = 2.4 * s; x.beginPath(); x.moveTo(cx - 5 * s, ry - roofH * 1.55); x.lineTo(cx + 3 * s, ry - roofH * 1.05); x.moveTo(cx + 5 * s, ry - roofH * 1.55); x.lineTo(cx - 3 * s, ry - roofH * 1.05); x.stroke()
    // 水引幕（紫）。下の端は波形にたるむ
    x.save(); shadowOn()
    x.fillStyle = '#4b3b6a'; x.beginPath(); x.moveTo(cx - topW * 0.58, ry); x.lineTo(cx + topW * 0.58, ry); x.lineTo(cx + topW * 0.58, mb)
    const nW = 4
    for (let k = nW; k > 0; k--) { const xa = cx - topW * 0.58 + topW * 1.16 * k / nW, xb = cx - topW * 0.58 + topW * 1.16 * (k - 1) / nW; x.quadraticCurveTo((xa + xb) / 2, mb + mh * 0.55, xb, mb) }
    x.closePath(); x.fill(); x.restore()
    x.strokeStyle = 'rgba(0,0,0,0.22)'; x.lineWidth = 1
    for (let k = 1; k < 16; k++) { const xx = cx - topW * 0.58 + topW * 1.16 * k / 16; x.beginPath(); x.moveTo(xx, ry + 2); x.lineTo(xx, mb - 1); x.stroke() }
    x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(cx - topW * 0.58, ry, topW * 1.16, 2)
    fusa(cx - topW * 0.58, mb - 4, 40 * s, FUSA[0], 1.15); fusa(cx + topW * 0.58, mb - 4, 40 * s, FUSA[1], 1.15)
    grain(x, W, H, Math.round(W * H / 260), 3, 0.025)
    const vg = x.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75)
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)'); x.fillStyle = vg; x.fillRect(0, 0, W, H)
    return c
  }

  ringPoly(R, z = 0, n = 72) { const out = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; out.push(this.pt(Math.cos(a) * R, Math.sin(a) * R, z)) } return out }
  path(poly) { const c = this.ctx; c.beginPath(); poly.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath() }
  drawDohyo(R) {
    const c = this.ctx, top = this.ringPoly(R + 6, 0), low = this.ringPoly(R + 6, -THICK)
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(this.cx, this.cy + THICK * this.s + 3, (R + 20) * this.s, (R + 10) * this.ky * this.s, 0, 0, 7); c.fill()
    const n = top.length, half = []
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; if (Math.sin(a) >= -0.05) half.push(i) }
    const side = c.createLinearGradient(0, this.cy, 0, this.cy + (R * this.ky + THICK) * this.s)
    side.addColorStop(0, C.side); side.addColorStop(1, C.side2)
    c.fillStyle = side; c.beginPath()
    c.moveTo(top[half[0]][0], top[half[0]][1]); half.forEach(i => c.lineTo(top[i][0], top[i][1])); for (let k = half.length - 1; k >= 0; k--) c.lineTo(low[half[k]][0], low[half[k]][1]); c.closePath(); c.fill()
    c.strokeStyle = 'rgba(60,36,14,0.35)'; c.lineWidth = Math.max(1, this.s * 0.8)
    { const ln = this.ringPoly(R + 6, -THICK * 0.45); c.beginPath(); half.forEach((i, k) => k ? c.lineTo(ln[i][0], ln[i][1]) : c.moveTo(ln[i][0], ln[i][1])); c.stroke() }
    this.path(top); c.fillStyle = C.clay; c.fill()
    for (const sp of this.speck) { if (Math.hypot(sp[0], sp[1]) > R - 6) continue; const p = this.pt(sp[0], sp[1]); c.fillStyle = sp[3] ? 'rgba(122,86,44,0.30)' : 'rgba(255,240,205,0.28)'; c.fillRect(p[0], p[1], sp[2] * this.s, sp[2] * this.s * 0.6) }
    c.strokeStyle = 'rgba(122,86,44,0.14)'; c.lineWidth = Math.max(1, this.s * 0.7)
    for (const rr of [R * 0.45, R * 0.7]) { this.path(this.ringPoly(rr, 0)); c.stroke() }
    c.strokeStyle = C.line; c.lineCap = 'round'; c.lineWidth = Math.max(2, this.s * 2.2)
    for (const xx of [-22, 22]) { const a = this.pt(xx, -15), b = this.pt(xx, 15); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke() }
    const w = 8 * this.s
    this.path(this.ringPoly(R, 0)); c.strokeStyle = C.strawD; c.lineWidth = w + 3; c.stroke()
    this.path(this.ringPoly(R, 0)); c.strokeStyle = C.straw; c.lineWidth = w; c.stroke()
    c.strokeStyle = C.strawD; c.lineWidth = Math.max(1, this.s * 0.9)
    for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, p0 = this.pt(Math.cos(a) * (R - 4), Math.sin(a) * (R - 4)), p1 = this.pt(Math.cos(a) * (R + 4), Math.sin(a) * (R + 4)); c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke() }
  }
  // 力士1体: 足元の影 → 紙の裏（テントの奥の足）→ 絵の面
  drawWrestler(i, w) {
    const c = this.ctx, spr = this.sprites[i]; if (!spr) return
    const sh = shapeOf(spr), D = sh.draw
    const f = this.f(w.y), s = this.s * f
    const lift = (this.drop[i] || 0) + (this.hop[i] || 0) * 1.6
    const alive = !w.out, open = this.open[i] ?? 1
    const tent = (alive && !w.fallen ? 1 : w.fallen ? 0.5 : 0.6) * open
    const fp = this.pt(w.x, w.y, 0), z = w.z + lift
    if ((alive || Math.hypot(w.x, w.y) < P.R + 4) && z > -2) {
      const k = 1 / (1 + Math.max(0, z) * 0.03), bw = Math.max(sh.base, 10) * s * 1.3 * k
      const dep = sh.base * Math.sin(FOLD) * Math.max(0, tent); c.fillStyle = `rgba(50,30,10,${0.36 * k})`; c.beginPath(); c.ellipse(fp[0] + 2 * s, fp[1] - dep * 0.5 * this.ky * s, bw, (3 + dep * 0.6) * this.ky * s, 0, 0, 7); c.fill()
    }
    const p = this.pt(w.x, w.y, Math.max(w.z, -THICK - 4) + lift)
    c.save(); c.translate(p[0], p[1]); c.rotate(rotOf(w) + (w.out ? w.spin : 0))
    // 山折りの折り目は外（背中側）・V の開いた側を相手へ（12-20 夕 本人）。立っている間だけ、ぶつかると相手側の紙の端が押されて V が少し閉じ、体が少し後ろへ下がる
    const sq = alive && !w.fallen ? Math.min(1, ((this.squash || [0, 0])[i] || 0) + 0.2 * (this.press || 0)) : 0
    if (sq > 0.01) c.translate(-(i === 0 ? 1 : -1) * sq * 2 * s, 0)
    const Hs = drawPaperDoll(c, spr, s, tent, this.ky, false, (i === 0 ? -1 : 1) * YAW * Math.max(0, tent), FOLD * (1 + 0.3 * sq))
    c.restore()
    if (alive && (w.wob || 0) > 0.4 && !w.fallen) {
      const kk = Math.min(1, (w.wob - 0.4) / 0.6), tt = performance.now() / 1000
      c.fillStyle = `rgba(150,205,240,${0.5 + 0.4 * kk})`
      for (let d = 0; d < 3; d++) { const ph = (tt * 2.2 + d * 0.37) % 1, ddx = (d - 1) * 15 * s, ddy = -Hs * 0.8 + ph * 16 * s; c.beginPath(); c.ellipse(p[0] + ddx, p[1] + ddy, 2.2 * s, 3.4 * s, 0, 0, 7); c.fill() }
    }
  }
  // 名札（番付の木札）と体勢の目盛り
  drawTags(W) {
    const c = this.ctx
    for (let i = 0; i < 2; i++) {
      const label = this.names[i]; if (!label) continue
      const w = W[i], wob = !w.out ? Math.min(1, w.wob || 0) : 0
      const fs = Math.max(12, Math.min(20, Math.round(this.W * 0.042))), cxT = this.W * (i === 0 ? 0.27 : 0.73), ty0 = fs * 1.2 + 8
      c.save(); c.font = `900 ${fs}px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Apple SD Gothic Neo",serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
      const tw = Math.max(this.W * 0.3, c.measureText(label).width + fs * 1.4), th = fs * 1.55
      c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 5; c.shadowOffsetY = 2
      c.fillStyle = '#e9dcc0'; c.beginPath(); c.moveTo(cxT - tw / 2, ty0 - th / 2 + 4); c.lineTo(cxT - tw / 2 + 4, ty0 - th / 2); c.lineTo(cxT + tw / 2 - 4, ty0 - th / 2); c.lineTo(cxT + tw / 2, ty0 - th / 2 + 4); c.lineTo(cxT + tw / 2, ty0 + th / 2); c.lineTo(cxT - tw / 2, ty0 + th / 2); c.closePath(); c.fill()
      c.shadowColor = 'transparent'
      c.strokeStyle = 'rgba(28,28,34,0.8)'; c.lineWidth = 1; c.strokeRect(cxT - tw / 2 + 3, ty0 - th / 2 + 3, tw - 6, th - 6)
      c.fillStyle = i === 0 ? '#2f5b8a' : C.red; c.fillRect(cxT - tw / 2 + 3, ty0 - th / 2 + 3, 4, th - 6)
      c.fillStyle = C.ink; c.fillText(label, cxT + 2, ty0 + 1)
      const v = 1 - wob, n = 5, gap = fs * 0.9, gy = ty0 + th / 2 + fs * 0.6
      for (let k = 0; k < n; k++) {
        const on = v * n > k + 0.15, px = cxT + (k - (n - 1) / 2) * gap
        c.fillStyle = on ? (v > 0.55 ? '#e9dcc0' : v > 0.3 ? '#efc233' : '#e5533d') : 'rgba(233,220,192,0.18)'
        c.beginPath(); c.arc(px, gy, fs * 0.2, 0, 7); c.fill()
      }
      c.restore()
    }
  }
  // S: sim の状態。prev: 1つ前の写し（補間用）。a: 0..1
  draw(S, prev, a, phase = {}) {
    const c = this.ctx; this.resize()
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    c.clearRect(0, 0, this.W, this.H)
    if (!this.bg) this.bg = this.makeBg()
    c.drawImage(this.bg, 0, 0, this.W, this.H)
    const sh = this.shake > 0.01 ? [(Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake] : [0, 0]
    c.save(); c.translate(sh[0], sh[1] + this.dohyoWob)
    const W = S.w.map((w, i) => { const q = prev ? prev.w[i] : w; return { ...w, x: lerp(q.x, w.x, a), y: lerp(q.y, w.y, a), lean: lerp(q.lean, w.lean, a), z: lerp(q.z, w.z, a), spin: lerp(q.spin, w.spin, a) } })
    const all = W.map((w, i) => ({ w, i })), behind = all.filter(o => o.w.out && o.w.y < 0 && Math.hypot(o.w.x, o.w.y) > P.R)
    behind.forEach(o => this.drawWrestler(o.i, o.w))
    this.drawDohyo(S.R < P.R ? S.R : P.R)
    const rest = all.filter(o => !behind.includes(o)).sort((p, q) => p.w.y - q.w.y)
    rest.forEach(o => this.drawWrestler(o.i, o.w))
    for (const f of this.fx) {
      const p = this.pt(f.x, f.y, f.z), t = Math.max(0, f.life)
      if (f.k === 'bit') { c.save(); c.translate(p[0], p[1]); c.rotate(f.rot); c.fillStyle = `rgba(251,246,234,${Math.min(1, t * 2)})`; c.fillRect(-2.4, -1.5, 4.8, 3); c.restore() }
      else { c.fillStyle = `rgba(214,180,128,${t * 0.6})`; c.beginPath(); c.arc(p[0], p[1], this.s * (1.6 + (0.7 - t) * 4), 0, 7); c.fill() }
    }
    c.restore()
    if (!phase.noNames) this.drawTags(W)
  }
  update(dt) {
    for (const f of this.fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vz -= 200 * dt; f.rot += dt * 8; if (f.k === 'dust' && f.z < -THICK) { f.z = -THICK; f.vz = 0 } }
    this.fx = this.fx.filter(f => f.life > 0)
    this.hop = this.hop.map(h => h * Math.pow(0.0005, dt))
    this.squash = (this.squash || [0, 0]).map(v => v * Math.pow(0.0003, dt))
    this.shake *= Math.pow(0.0008, dt); this.dohyoWob *= Math.pow(0.0001, dt)
  }
}
