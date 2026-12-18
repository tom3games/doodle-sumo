import './mute-auto.mjs'
import { chromium, webkit } from 'playwright'
const process_diff = 'normal', process_bot = process.argv[3] || 'mash'
const [W, H] = (process.argv[2] || '390x844').split('x').map(Number)
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true })
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.length < 2 && errs.push(e.message + ' | ' + (e.stack || '').split('\n').slice(1, 4).join(' ; ')))
await p.goto('http://localhost:5771/'); await p.waitForFunction(() => window.__dsumoReady)
await p.evaluate(async () => { // 描いた絵を入れる
  const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.lineWidth = 14; x.lineCap = 'round'
  x.strokeStyle = '#1c1c22'; x.fillStyle = '#e8b36a'; x.beginPath(); x.arc(150, 90, 70, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(150, 160); x.lineTo(150, 250); x.moveTo(150, 190); x.lineTo(70, 220); x.moveTo(150, 190); x.lineTo(230, 220); x.stroke()
  x.fillStyle = '#c8332b'; x.fillRect(110, 70, 14, 14); x.fillRect(176, 70, 14, 14)
  const blob = await new Promise(r => c.toBlob(r)); await window.dsumo.me && 0; const bmp = await createImageBitmap(blob)
  window.__blob = blob
})
await p.evaluate(async () => { const m = window.dsumo; const { paperize } = await import('./sprite.js?v=1'); m.me.blob = window.__blob; m.me.bmp = await createImageBitmap(window.__blob); m.me.paper = paperize(m.me.bmp); m.me.name = 'ゴリラ' })
await p.evaluate(([D, B]) => window.dsumo.startWithBot(D, { kind: B, rate: 14 }, 1), [process_diff, process_bot])
const marks = [1, 3, 5, 8, 12, 16]; let mi = 0, t0 = Date.now()
while (Date.now() - t0 < 80000) {
  const st = await p.evaluate(() => { const m = window.dsumo.m; return m ? { t: m.S.tick / 60, ph: m.S.phase, win: m.S.winner } : null })
  if (mi < marks.length && st && st.t >= marks[mi]) { await p.screenshot({ path: `shots/p${mi}-${W}.png` }); mi++ }
  if (st && st.ph === 'over') { await p.waitForTimeout(700); await p.screenshot({ path: `shots/pend-${W}.png` }); await p.waitForTimeout(1800); await p.screenshot({ path: `shots/pres-${W}.png` }); console.log('end', st); break }
  await p.waitForTimeout(150)
}
console.log('errs', errs); await b.close()
