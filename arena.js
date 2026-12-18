// 土俵と力士の描画（Canvas 2D・固定カメラ）。物理は sim.js。ここは表示だけ
import { P } from './sim.js'
const THICK = 20, SPR_H = 74, SPR_W = 48
const C = { floor: '#2b3250', floor2: '#232a44', clay: '#cc9f66', clay2: '#b98c56', side: '#94693a', side2: '#7c5730', straw: '#dcb85f', strawD: '#a98534', line: '#f6efde', ink: '#1c1c22', paper: '#e9dfc8', red: '#b8312f' }
const lerp = (a, b, t) => a + (b - a) * t

export class Arena {
  constructor(cv) {
    this.cv = cv; this.ctx = cv.getContext('2d'); this.W = 0; this.H = 0; this.dpr = 1
    this.sprites = [null, null]; this.names = ['', '']; this.fx = []; this.shake = 0; this.dohyoWob = 0
    this.speck = []; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 160; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (P.R - 8); this.speck.push([Math.cos(a) * d, Math.sin(a) * d, 0.4 + r() * 0.9, r() < 0.5 ? 0 : 1]) }
    this.drop = [0, 0]  // 登場の高さ
    this.resize()
  }
  resize() {
    const r = this.cv.getBoundingClientRect(); const W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height))
    const dpr = Math.min(2.5, window.devicePixelRatio || 1)
    if (W === this.W && H === this.H && dpr === this.dpr) return
    this.W = W; this.H = H; this.dpr = dpr; this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr)
    const R = P.R
    this.ky = Math.max(0.62, Math.min(0.9, 0.62 + (H / W - 1.0) * 0.55))
    this.s = Math.min((W * 0.37) / (R + 10), (H * 0.95) / (2 * R * this.ky + SPR_H + THICK + 20))
    const up = R * this.ky * this.s + SPR_H * this.s * 0.95
    this.cx = W * (this.cxFrac || 0.5); this.cy = Math.max(up + 6, H * 0.5 - (THICK * this.s) / 2 + (SPR_H * this.s) / 2 * 0.2)
    if (this.cy + R * this.ky * this.s + (THICK + 20) * this.s > H) this.cy = H - (R * this.ky + THICK + 20) * this.s
  }
  f(y) { return Math.max(0.6, Math.min(1.5, 1 + 0.09 * (y / P.R))) }
  pt(x, y, z = 0) { const f = this.f(y); return [this.cx + x * this.s * f + this.shake * (Math.random() - 0.5) * 0, this.cy + y * this.ky * this.s * f - z * this.s * 0.95] }
  setWrestlers(a, b, names) { this.sprites = [a, b]; this.names = names }
  addFx(k, x, y, s) {
    if (k === 'bump') for (let i = 0; i < 6; i++) this.fx.push({ k: 'bit', x, y, z: 6, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 40, vz: 40 + Math.random() * 50, life: 0.6, rot: Math.random() * 6 })
    if (k === 'land') for (let i = 0; i < 8; i++) this.fx.push({ k: 'dust', x, y, z: -THICK, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 50, vz: 15 + Math.random() * 25, life: 0.7, rot: 0 })
    if (k === 'tap') this.fx.push({ k: 'ring', x, y, z: 0, vx: 0, vy: 0, vz: 0, life: 0.25, rot: 0 })
  }
  ringPoly(R, z = 0, n = 72) { const out = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; out.push(this.pt(Math.cos(a) * R, Math.sin(a) * R, z)) } return out }
  path(poly) { const c = this.ctx; c.beginPath(); poly.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath() }
  drawDohyo(R) {
    const c = this.ctx, top = this.ringPoly(R + 5, 0), low = this.ringPoly(R + 5, -THICK)
    // 床の影
    c.save(); c.fillStyle = 'rgba(8,10,24,0.45)'; c.beginPath(); c.ellipse(this.cx, this.cy + (THICK + 3) * this.s * 0.95 * 0.5 + 4, (R + 14) * this.s, (R + 8) * this.ky * this.s, 0, 0, 7); c.fill(); c.restore()
    // 側面（手前半分）
    c.fillStyle = C.side; c.beginPath()
    const n = top.length, half = []
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; if (Math.sin(a) >= -0.05) half.push(i) }
    c.moveTo(top[half[0]][0], top[half[0]][1]); half.forEach(i => c.lineTo(top[i][0], top[i][1])); for (let k = half.length - 1; k >= 0; k--) c.lineTo(low[half[k]][0], low[half[k]][1]); c.closePath(); c.fill()
    c.fillStyle = C.side2; c.beginPath(); c.moveTo(low[half[0]][0], low[half[0]][1]); half.forEach(i => c.lineTo(low[i][0], low[i][1])); for (let k = half.length - 1; k >= 0; k--) c.lineTo(lerp(low[half[k]][0], this.cx, 0), lerp(low[half[k]][1], low[half[k]][1] - 7 * this.s * 0.5, 1)); c.closePath(); c.fill()
    // 上面
    this.path(top); c.fillStyle = C.clay; c.fill()
    for (const sp of this.speck) { if (Math.hypot(sp[0], sp[1]) > R - 6) continue; const p = this.pt(sp[0], sp[1]); c.fillStyle = sp[3] ? 'rgba(122,86,44,0.30)' : 'rgba(255,240,205,0.28)'; c.fillRect(p[0], p[1], sp[2] * this.s, sp[2] * this.s * 0.6) }
    // 箒の跡（薄い同心円）
    c.strokeStyle = 'rgba(122,86,44,0.14)'; c.lineWidth = Math.max(1, this.s * 0.7)
    for (const rr of [R * 0.45, R * 0.7]) { this.path(this.ringPoly(rr, 0)); c.stroke() }
    // 仕切り線
    c.strokeStyle = C.line; c.lineCap = 'round'; c.lineWidth = Math.max(2, this.s * 2.2)
    for (const xx of [-22, 22]) { const a = this.pt(xx, -15), b = this.pt(xx, 15); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke() }
    // 俵（円周の藁の輪）
    const w = 9 * this.s
    this.path(this.ringPoly(R, 0)); c.strokeStyle = C.strawD; c.lineWidth = w + 3; c.stroke()
    this.path(this.ringPoly(R, 0)); c.strokeStyle = C.straw; c.lineWidth = w; c.stroke()
    c.strokeStyle = C.strawD; c.lineWidth = Math.max(1, this.s * 0.9)
    for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, p0 = this.pt(Math.cos(a) * (R - 4.5), Math.sin(a) * (R - 4.5)), p1 = this.pt(Math.cos(a) * (R + 4.5), Math.sin(a) * (R + 4.5)); c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke() }
  }
  // 力士1体: 影 → 紙の台座 → 絵
  drawWrestler(i, w, seatSide, phase) {
    const c = this.ctx, spr = this.sprites[i]; if (!spr) return
    const f = this.f(w.y), s = this.s * f
    const dropZ = this.drop[i] || 0
    const z = w.z + dropZ
    // 影（土俵の上）
    const onTop = !w.out || Math.hypot(w.x, w.y) < P.R + 4
    const fp = this.pt(w.x, w.y, 0)
    if (onTop && z > -2) { const k = 1 / (1 + Math.max(0, z) * 0.02); c.fillStyle = `rgba(60,38,14,${0.32 * k})`; c.beginPath(); c.ellipse(fp[0] + 2 * s, fp[1] + 1.5 * s, P.r * s * 1.15 * k, P.r * s * this.ky * 1.15 * k, 0, 0, 7); c.fill() }
    const gz = Math.max(w.z, -THICK - 4) + dropZ
    const p = this.pt(w.x, w.y, gz)
    const alive = !w.out
    const hx = Math.cos(w.yaw), hy = Math.sin(w.yaw)
    const lean = w.lean
    c.save(); c.translate(p[0], p[1])
    // 紙の台座
    if (alive) {
      c.fillStyle = '#8f7f62'; c.beginPath(); c.ellipse(1.2 * s, 2.2 * s, P.r * s, P.r * s * this.ky, 0, 0, 7); c.fill()
      c.fillStyle = '#efe5cd'; c.beginPath(); c.ellipse(0, 0, P.r * s, P.r * s * this.ky, 0, 0, 7); c.fill()
      c.strokeStyle = '#b9a98a'; c.lineWidth = Math.max(1, s * 0.5); c.stroke()
    }
    // 絵（足元を軸に傾く）
    const asp = spr.w / spr.h, hh = Math.min(SPR_H, SPR_W / asp), ww = hh * asp
    const rz = lean * 0.78 * hx + (w.out ? w.spin : 0) + (alive && !w.fallen ? Math.sin(w.wobPh || 0) * Math.min(1, w.wob || 0) * 0.3 : 0)
    const pitch = 1, sway = 1
    c.translate(0, -0.6 * s); c.rotate(rz); c.scale(sway, pitch * (0.97 + 0.03 * sway))
    c.imageSmoothingQuality = 'high'
    c.drawImage(spr.cv, -ww * s / 2, -hh * s, ww * s, hh * s)
    c.restore()
    // 名前札・体勢ゲージ（左右の固定位置）。汗のしずく
    if (alive && !phase.noNames && (w.wob || 0) > 0.4 && !w.fallen) {
      const k = Math.min(1, (w.wob - 0.4) / 0.6), tt = performance.now() / 1000
      c.fillStyle = `rgba(150,205,240,${0.5 + 0.4 * k})`
      for (let d = 0; d < 3; d++) { const ph = (tt * 2.2 + d * 0.37) % 1, dx = (d - 1) * 15 * s + (i ? 8 : -8) * s, dy = -hh * s * 0.8 + ph * 16 * s; c.beginPath(); c.ellipse(p[0] + dx, p[1] + dy, 2.2 * s, 3.4 * s, 0, 0, 7); c.fill() }
    }
    if (this.names[i] && !phase.noNames) {
      const label = this.names[i], fs = Math.max(11, Math.round(this.s * 6.6)), cxT = this.W * (i === 0 ? 0.31 : 0.69), ty0 = Math.max(fs * 1.1, 12) + 2, wob = alive ? Math.min(1, w.wob || 0) : 0
      this._tags.push(() => {
        c.save(); c.font = `800 ${fs}px "Hiragino Kaku Gothic ProN","Yu Gothic","Apple SD Gothic Neo","Malgun Gothic",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
        const tw = Math.max(this.W * 0.28, c.measureText(label).width + fs * 0.9)
        c.fillStyle = 'rgba(251,246,234,0.94)'; c.fillRect(cxT - tw / 2, ty0 - fs * 0.62, tw, fs * 1.24); c.strokeStyle = C.ink; c.lineWidth = 1.5; c.strokeRect(cxT - tw / 2, ty0 - fs * 0.62, tw, fs * 1.24)
        c.fillStyle = C.ink; c.fillText(label, cxT, ty0 + 0.5)
        // 体勢ゲージ: 満タン＝安定・減るほど崩れている（0で転ぶ）
        const gy = ty0 + fs * 0.62 + 5, gh = Math.max(6, fs * 0.5), gw = tw
        c.fillStyle = 'rgba(8,10,24,0.55)'; c.fillRect(cxT - gw / 2, gy, gw, gh)
        const v = 1 - wob, col = v > 0.55 ? '#7fd36b' : v > 0.3 ? '#f0c53d' : '#e5533d'
        c.fillStyle = col; c.fillRect(cxT - gw / 2 + 1, gy + 1, (gw - 2) * v, gh - 2)
        c.strokeStyle = C.line; c.lineWidth = 1; c.strokeRect(cxT - gw / 2, gy, gw, gh)
        c.restore()
      })
    }
  }
  // S: sim の状態。prev: 1つ前の写し（補間用）。a: 0..1
  draw(S, prev, a, phase = {}) {
    const c = this.ctx; this.resize()
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    c.clearRect(0, 0, this.W, this.H)
    const g = c.createLinearGradient(0, 0, 0, this.H); g.addColorStop(0, C.floor2); g.addColorStop(1, C.floor); c.fillStyle = g; c.fillRect(0, 0, this.W, this.H)
    const sh = this.shake > 0.01 ? [(Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake] : [0, 0]
    this._tags = []
    c.save(); c.translate(sh[0], sh[1] + this.dohyoWob)
    const W = S.w.map((w, i) => { const q = prev ? prev.w[i] : w; return { ...w, x: lerp(q.x, w.x, a), y: lerp(q.y, w.y, a), lean: lerp(q.lean, w.lean, a), z: lerp(q.z, w.z, a), yaw: w.yaw, spin: lerp(q.spin, w.spin, a) } })
    // 土俵の後ろに落ちた物を先に描く
    const all = W.map((w, i) => ({ w, i })), behind = all.filter(o => o.w.out && o.w.y < 0 && Math.hypot(o.w.x, o.w.y) > P.R)
    behind.forEach(o => this.drawWrestler(o.i, o.w, o.i === 0 ? 1 : -1, phase))
    this.drawDohyo(S.R < P.R ? S.R : P.R)
    const rest = all.filter(o => !behind.includes(o)).sort((p, q) => p.w.y - q.w.y)
    rest.forEach(o => this.drawWrestler(o.i, o.w, o.i === 0 ? 1 : -1, phase))
    for (const f of this._tags) f(); 
    // 粒
    for (const f of this.fx) {
      const p = this.pt(f.x, f.y, f.z), t = Math.max(0, f.life)
      if (f.k === 'ring') { c.strokeStyle = `rgba(251,246,234,${t * 3})`; c.lineWidth = 2; c.beginPath(); c.ellipse(p[0], p[1], this.s * (14 + (0.25 - t) * 40), this.s * this.ky * (14 + (0.25 - t) * 40), 0, 0, 7); c.stroke() }
      else if (f.k === 'bit') { c.save(); c.translate(p[0], p[1]); c.rotate(f.rot); c.fillStyle = `rgba(251,246,234,${Math.min(1, t * 2)})`; c.fillRect(-2.2, -1.4, 4.4, 2.8); c.restore() }
      else { c.fillStyle = `rgba(200,170,120,${t * 0.6})`; c.beginPath(); c.arc(p[0], p[1], this.s * (2 + (0.7 - t) * 4), 0, 7); c.fill() }
    }
    c.restore()
  }
  update(dt) {
    for (const f of this.fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vz -= 200 * dt; f.rot += dt * 8; if (f.k === 'dust' && f.z < -THICK) { f.z = -THICK; f.vz = 0 } }
    this.fx = this.fx.filter(f => f.life > 0)
    this.shake *= Math.pow(0.0008, dt); this.dohyoWob *= Math.pow(0.0001, dt)
  }
}
