// 描いた絵を「紙の力士」にする。絵そのものは加工しない。まわりに白い紙の縁・縁の影・厚みを足すだけ
const RING = 12
let grain = null
function grainTile() {
  if (grain) return grain
  const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d')
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(90,70,40,${0.05 + r() * 0.07})`; x.fillRect(r() * 96, r() * 96, 1 + r() * 2, 1 + r() * 1.5) }
  return grain = c
}
function tint(src, color) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height
  const x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c
}
function dilate(src, r, color) {
  const t = tint(src, color), c = document.createElement('canvas'); c.width = src.width; c.height = src.height
  const x = c.getContext('2d')
  for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; x.drawImage(t, Math.cos(a) * r, Math.sin(a) * r) }
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + 0.26; x.drawImage(t, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55) }
  x.drawImage(t, 0, 0); return c
}
// 輪の中などに閉じた穴があれば、紙で埋める（切り抜いた1枚の紙にする）。外側から塗りつぶして届かない所が穴
function fillHoles(cv) {
  const w = cv.width, h = cv.height, x = cv.getContext('2d'), id = x.getImageData(0, 0, w, h), d = id.data
  const out = new Uint8Array(w * h), st = []
  const push = (px, py) => { if (px < 0 || py < 0 || px >= w || py >= h) return; const k = py * w + px; if (out[k] || d[k * 4 + 3] > 40) return; out[k] = 1; st.push(k) }
  for (let i = 0; i < w; i++) { push(i, 0); push(i, h - 1) } for (let j = 0; j < h; j++) { push(0, j); push(w - 1, j) }
  while (st.length) { const k = st.pop(), px = k % w, py = (k / w) | 0; push(px + 1, py); push(px - 1, py); push(px, py + 1); push(px, py - 1) }
  for (let k = 0; k < w * h; k++) if (!out[k] && d[k * 4 + 3] <= 40) { d[k * 4] = 251; d[k * 4 + 1] = 246; d[k * 4 + 2] = 234; d[k * 4 + 3] = 255 }
  x.putImageData(id, 0, 0)
}
// img: ImageBitmap / canvas / img。返り値: { cv, w, h }（紙の縁を含む大きさ）
export function paperize(img) {
  const P = RING + 6, w = img.width + P * 2, h = img.height + P * 2
  const base = document.createElement('canvas'); base.width = w; base.height = h
  base.getContext('2d').drawImage(img, P, P)
  const white = dilate(base, RING, '#fbf6ea'), edge = dilate(base, RING + 2.5, '#b9a98a'), thick = dilate(base, RING + 1, '#8f7f62')
  fillHoles(white)
  const out = document.createElement('canvas'); out.width = w; out.height = h
  const x = out.getContext('2d')
  x.drawImage(thick, 3, 5)           // 紙の厚み（右下にずれた影の縁）
  x.drawImage(edge, 0, 0)
  x.drawImage(white, 0, 0)
  x.drawImage(base, 0, 0)
  x.globalCompositeOperation = 'source-atop'
  x.fillStyle = x.createPattern(grainTile(), 'repeat'); x.fillRect(0, 0, w, h)
  // 右下に薄い影（光は左上）
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(60,40,20,0.12)')
  x.fillStyle = g; x.fillRect(0, 0, w, h)
  return { cv: out, w, h }
}

// ---- CPU の力士: 手描き風の落書き（3種） ----
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 }
export const DOODLES = [{ name: 'おにぎり', id: 0 }, { name: 'ねこ丸', id: 1 }, { name: 'だいこん', id: 2 }]
export function makeDoodle(id) {
  const c = document.createElement('canvas'); c.width = 360; c.height = 420
  const x = c.getContext('2d'), R = rnd(31 + id * 17), INK = '#1c1c22'
  x.lineCap = x.lineJoin = 'round'; x.lineWidth = 7; x.strokeStyle = INK
  const j = v => v + (R() - 0.5) * 5
  const poly = (pts, fill) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(j(p[0]), j(p[1])) : x.moveTo(j(p[0]), j(p[1]))); x.closePath(); if (fill) { x.fillStyle = fill; x.fill() } x.stroke() }
  const blob = (cx, cy, rx, ry, fill) => { x.beginPath(); for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, k = 1 + (R() - 0.5) * 0.05; const px = cx + Math.cos(a) * rx * k, py = cy + Math.sin(a) * ry * k; i ? x.lineTo(px, py) : x.moveTo(px, py) } x.closePath(); x.fillStyle = fill; x.fill(); x.stroke() }
  const line = (a, b) => { x.beginPath(); x.moveTo(j(a[0]), j(a[1])); x.lineTo(j(b[0]), j(b[1])); x.stroke() }
  const dot = (px, py, r) => { x.fillStyle = INK; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill() }
  const belt = (y) => { x.fillStyle = '#c8332b'; poly([[95, y], [265, y], [255, y + 44], [105, y + 44]], '#c8332b'); }
  if (id === 0) { // おにぎり
    line([100, 300], [60, 360]); line([260, 300], [300, 360]); line([140, 380], [130, 410]); line([220, 380], [230, 410])
    poly([[180, 20], [330, 300], [320, 360], [40, 360], [30, 300]], '#f7f2e4')
    poly([[110, 270], [250, 270], [255, 360], [105, 360]], '#1f2a44')
    belt(318); dot(145, 175, 8); dot(215, 175, 8); x.beginPath(); x.arc(180, 215, 16, 0.15, Math.PI - 0.15); x.stroke()
    x.fillStyle = '#e9a0a0'; x.beginPath(); x.arc(118, 205, 14, 0, 7); x.fill(); x.beginPath(); x.arc(242, 205, 14, 0, 7); x.fill()
  } else if (id === 1) { // ねこ
    line([105, 290], [55, 345]); line([255, 290], [305, 345]); line([140, 385], [135, 412]); line([220, 385], [225, 412])
    poly([[78, 60], [120, 120], [80, 130]], '#e8b36a'); poly([[282, 60], [240, 120], [280, 130]], '#e8b36a')
    blob(180, 330, 105, 72, '#e8b36a'); blob(180, 160, 110, 92, '#e8b36a')
    belt(305); dot(140, 150, 9); dot(220, 150, 9); poly([[170, 182], [190, 182], [180, 194]], '#e46a96')
    line([180, 194], [160, 212]); line([180, 194], [200, 212]); line([95, 172], [30, 160]); line([95, 188], [30, 196]); line([265, 172], [330, 160]); line([265, 188], [330, 196])
  } else { // だいこん
    line([160, 20], [130, 0]); line([180, 24], [180, 0]); line([200, 20], [235, 2])
    poly([[130, 28], [230, 28], [255, 190], [240, 360], [120, 360], [105, 190]], '#f2f4ea')
    line([100, 230], [50, 300]); line([260, 230], [310, 300]); line([150, 385], [145, 412]); line([210, 385], [215, 412])
    poly([[150, 28], [170, 6], [180, 28]], '#3f9d5c'); poly([[185, 28], [205, 4], [215, 28]], '#3f9d5c')
    belt(285); dot(150, 120, 8); dot(210, 120, 8); line([160, 160], [200, 160]); line([140, 100], [165, 94]); line([220, 100], [195, 94])
  }
  return c
}

// ---- 切り抜いた紙の形（当たり判定と見た目の共通の物差し） ----
// 紙の力士を boxW×boxH（物理の単位）に収め、下から N 段ごとに左右の端を測る。axis は足元の真ん中
// 紙は真ん中の縦の折り目（xc＝絵の幅の真ん中）で山折りにして V の字に立つ。左右の半分は FOLD だけ奥へ傾くので、
// 正面から見た横幅は cos(FOLD) 倍。当たり判定の左右の端も同じだけ縮める（見た目と判定をそろえる）
import { FOLD } from './sim.js?v=14'
export { FOLD }
export const FOLD_C = Math.cos(FOLD)
export const BOX_W = 66, BOX_H = 90, ROWS = 24
export function shapeOf(spr) {
  if (spr.shape) return spr.shape
  const cv = spr.cv, w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data
  const xc = w / 2, fx = x => xc + (x - xc) * FOLD_C
  const A = (x, y) => d[(y * w + x) * 4 + 3] > 60
  let x0 = w, x1 = -1, y0 = h, y1 = -1
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 2) if (A(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 < 0) { x0 = 0; x1 = w - 1; y0 = 0; y1 = h - 1 }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, k = Math.min(BOX_W / bw, BOX_H / bh)
  // 段ごとの左右の端（px）。段の中の行をまとめて見る
  const rowsPx = []
  for (let j = 0; j < ROWS; j++) {
    const ya = Math.round(y1 - (j + 1) * bh / ROWS) + 1, yb = Math.round(y1 - j * bh / ROWS)
    let l = Infinity, r = -Infinity
    for (let y = Math.max(y0, ya); y <= yb; y++) for (let x = x0; x <= x1; x++) if (A(x, y)) { if (x < l) l = x; break }
    for (let y = Math.max(y0, ya); y <= yb; y++) for (let x = x1; x >= x0; x--) if (A(x, y)) { if (x > r) r = x; break }
    rowsPx.push(l <= r ? [l, r] : null)
  }
  // 足元: 一番下の 8% の行に出ている紙の左右
  let fl = Infinity, fr = -Infinity
  for (let y = y1; y >= y1 - Math.max(2, bh * 0.08); y--) for (let x = x0; x <= x1; x++) if (A(x, y)) { if (x < fl) fl = x; if (x > fr) fr = x }
  fl = fx(fl); fr = fx(fr)
  const axis = (fl + fr) / 2
  // 面積・重心の高さ
  let area = 0, my = 0
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) if (A(x, y)) { area++; my += (y1 - y) }
  const H = bh * k, cg = area ? (my / area) * k : H * 0.45
  const areaU = area * 4 * k * k   // 物理の単位での面積
  const prof = rowsPx.map(p => p ? [+((axis - fx(p[0])) * k).toFixed(2), +((fx(p[1]) - axis) * k).toFixed(2)] : null)
  return spr.shape = {
    h: +H.toFixed(2), cg: +cg.toFixed(2), base: +Math.max(6, (fr - fl) / 2 * k).toFixed(2),
    mass: +Math.max(0.82, Math.min(1.22, Math.pow(areaU / 2600, 0.3))).toFixed(3),
    prof, // 下から ROWS 段: [左の端, 右の端]（axis から）
    draw: { k, x0, y0, x1, y1, axis, xc },  // 見た目用（物理では使わない）。axis は折った後の足元の真ん中、xc は折り目（元の絵の px）
  }
}
