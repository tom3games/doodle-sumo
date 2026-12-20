// お絵描きキャンバス（内部 512x512・透明）。ストロークの一覧を持ち、Undo/Redo は描き直しで行う
// 紙は真ん中（x=SIZE/2）で半分に折ってあり、見えるのは右半分だけ。描いた線は折り目で反転して、裏に畳まれた左半分にも写る
export const SIZE = 512
export const COLORS = ['#1c1c22', '#c8332b', '#e48a2a', '#efc233', '#3f9d5c', '#2f6fb8', '#e46a96', '#7a4a2b']
export const WIDTHS = [5, 12, 26]
export class Pad {
  constructor(cv, onChange) {
    // 見えるキャンバス（cv）は折った紙の右半分だけ（SIZE/2 x SIZE）。左右そろった全体の絵は裏のキャンバス（full）に持つ
    this.cv = cv; this.vctx = cv.getContext('2d'); cv.width = SIZE / 2; cv.height = SIZE
    this.full = document.createElement('canvas'); this.full.width = this.full.height = SIZE
    this.ctx = this.full.getContext('2d', { willReadFrequently: true })
    this.strokes = []; this.redoStack = []; this.cur = null; this.pid = null
    this.tool = 'pen'; this.color = COLORS[0]; this.w = WIDTHS[1]
    this.onChange = onChange || (() => {})
    cv.style.touchAction = 'none'
    cv.addEventListener('pointerdown', e => this.down(e))
    cv.addEventListener('pointermove', e => this.move(e))
    cv.addEventListener('pointerup', e => this.up(e))
    cv.addEventListener('pointercancel', e => this.up(e))
    cv.addEventListener('lostpointercapture', e => this.up(e))
    cv.addEventListener('contextmenu', e => e.preventDefault())
  }
  // 折り目より左（裏に畳まれた半分）へは描けない。指が出ても折り目の上で止める
  pt(e) { const r = this.cv.getBoundingClientRect(); return [SIZE / 2 + Math.max(0, (e.clientX - r.left) * (SIZE / 2) / r.width), (e.clientY - r.top) * SIZE / r.height] }
  // 裏の全体の絵の右半分を、見える紙へ写す
  show() { const v = this.vctx; v.globalCompositeOperation = 'copy'; v.drawImage(this.full, SIZE / 2, 0, SIZE / 2, SIZE, 0, 0, SIZE / 2, SIZE); v.globalCompositeOperation = 'source-over' }
  // 同じ線を、そのままと折り目で反転した形の2回描く
  both(f) { const c = this.ctx; f(); c.save(); c.translate(SIZE, 0); c.scale(-1, 1); f(); c.restore() }
  down(e) {
    if (this.pid !== null && this.pid !== e.pointerId) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault(); this.pid = e.pointerId
    try { this.cv.setPointerCapture(e.pointerId) } catch (er) {}
    this.cur = { tool: this.tool, color: this.color, w: this.w, pts: [this.pt(e)] }
    this.drawStroke(this.cur, true); this.onChange('stroke-start')
  }
  move(e) {
    if (!this.cur || e.pointerId !== this.pid) return
    e.preventDefault()
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null
    for (const ev of (list && list.length ? list : [e])) {
      const p = this.pt(ev), q = this.cur.pts[this.cur.pts.length - 1]
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.8) continue
      this.cur.pts.push(p); this.drawTail(this.cur)
    }
  }
  up(e) {
    if (!this.cur || (e && e.pointerId !== undefined && e.pointerId !== this.pid)) return
    const s = this.cur; this.cur = null; this.pid = null
    this.strokes.push(s); this.redoStack.length = 0; this.onChange('stroke-end')
  }
  style(s) {
    const c = this.ctx; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = s.w
    if (s.tool === 'eraser') { c.globalCompositeOperation = 'destination-out'; c.strokeStyle = c.fillStyle = '#000' }
    else { c.globalCompositeOperation = 'source-over'; c.strokeStyle = c.fillStyle = s.color }
  }
  // 1点だけなら点を描く（丸い筆先）
  drawStroke(s, first) {
    const c = this.ctx, p = s.pts; this.style(s)
    if (p.length === 1) { this.both(() => { c.beginPath(); c.arc(p[0][0], p[0][1], s.w / 2, 0, 7); c.fill() }); this.show(); return }
    this.both(() => {
      c.beginPath(); c.moveTo(p[0][0], p[0][1])
      for (let i = 1; i < p.length - 1; i++) { const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2; c.quadraticCurveTo(p[i][0], p[i][1], mx, my) }
      const l = p[p.length - 1]; c.lineTo(l[0], l[1]); c.stroke()
    })
    this.show()
  }
  // 描いている最中は、最後の3点だけを足して描く（遅れない）
  drawTail(s) {
    const c = this.ctx, p = s.pts, n = p.length; this.style(s)
    this.both(() => {
      c.beginPath()
      if (n === 2) { c.moveTo(p[0][0], p[0][1]); c.lineTo(p[1][0], p[1][1]) }
      else {
        const a = p[n - 3], b = p[n - 2], d = p[n - 1]
        const m0x = n === 3 ? a[0] : (a[0] + b[0]) / 2, m0y = n === 3 ? a[1] : (a[1] + b[1]) / 2
        c.moveTo(m0x, m0y); c.quadraticCurveTo(b[0], b[1], (b[0] + d[0]) / 2, (b[1] + d[1]) / 2); c.lineTo(d[0], d[1])
      }
      c.stroke()
    })
    this.show()
  }
  redraw() {
    this.ctx.globalCompositeOperation = 'source-over'; this.ctx.clearRect(0, 0, SIZE, SIZE)
    for (const s of this.strokes) { if (s.tool === 'clear') this.ctx.clearRect(0, 0, SIZE, SIZE); else this.drawStroke(s) }
    this.show()
  }
  undo() { if (this.cur || !this.strokes.length) return false; this.redoStack.push(this.strokes.pop()); this.redraw(); this.onChange('undo'); return true }
  redo() { if (this.cur || !this.redoStack.length) return false; this.strokes.push(this.redoStack.pop()); this.redraw(); this.onChange('redo'); return true }
  clear() { if (this.cur) return; if (!this.hasInk()) return; this.strokes.push({ tool: 'clear' }); this.redoStack.length = 0; this.redraw(); this.onChange('clear') }
  canUndo() { return this.strokes.length > 0 } canRedo() { return this.redoStack.length > 0 }
  reset() { this.strokes = []; this.redoStack = []; this.redraw(); this.onChange('reset') }
  // インクの量と範囲
  measure() {
    const d = this.ctx.getImageData(0, 0, SIZE, SIZE).data; let n = 0, x0 = SIZE, y0 = SIZE, x1 = -1, y1 = -1
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (d[(y * SIZE + x) * 4 + 3] > 24) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    return { ink: n, x0, y0, x1, y1, bw: x1 - x0 + 1, bh: y1 - y0 + 1 }
  }
  hasInk() { return this.measure().ink > 0 }
  // 完成: 空ならダメ。小さすぎる点だけでもダメ（線は折り目で反転して2つ描かれるので、インクの量は半分の紙の2倍で見る）。描いた範囲で切り抜く（縦横比そのまま・余白つき）
  async finish(maxSide = 400, maxBytes = 240000) {
    const m = this.measure()
    if (m.ink < 1000 || Math.max(m.bw, m.bh) < 40) return { ok: false, why: 'tiny', m }
    const pad = Math.round(Math.max(m.bw, m.bh) * 0.04) + 4
    // 横は紙の折り目（真ん中）を中心に左右同じ幅で切る。切った絵の真ん中＝折り目
    const hx = Math.min(SIZE / 2, Math.max(SIZE / 2 - (m.x0 - pad), m.x1 + pad + 1 - SIZE / 2))
    const sx = Math.round(SIZE / 2 - hx), sy = Math.max(0, m.y0 - pad), sw = Math.round(SIZE / 2 + hx) - sx, sh = Math.min(SIZE, m.y1 + pad + 1) - sy
    let side = Math.min(maxSide, Math.max(sw, sh))
    for (let tries = 0; tries < 5; tries++) {
      const k = side / Math.max(sw, sh), o = document.createElement('canvas'); o.width = Math.max(1, Math.round(sw * k)); o.height = Math.max(1, Math.round(sh * k))
      const c = o.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(this.full, sx, sy, sw, sh, 0, 0, o.width, o.height)
      const blob = await new Promise(ok => o.toBlob(ok, 'image/png'))
      if (blob && blob.size <= maxBytes) return { ok: true, blob, w: o.width, h: o.height, m }
      side = Math.round(side * 0.75)
    }
    return { ok: false, why: 'big', m }
  }

}
