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
// ぶつかった瞬間（squash が高い）と、離れている時の絵をキャンバスからそのまま取る（撮る遅れで戻ってしまうため）
const shots = await p.evaluate(() => new Promise(res => { const out = {}; let n = 0, t0 = performance.now()
  const loop = () => { const m = window.dsumo.m, ar = m && m.arena; if (ar) { const q = Math.max(...(ar.squash || [0, 0]))
      if (q > 0.6 && !out.hit) out.hit = { q, img: document.getElementById('arena').toDataURL('image/png') }
      if (q < 0.01 && !ar.press && m.S.tick > 90 && !out.calm) out.calm = { q, img: document.getElementById('arena').toDataURL('image/png') }
      if (ar.press && q < 0.3 && !out.press && m.S.tick > 90) out.press = { q, img: document.getElementById('arena').toDataURL('image/png') } }
    if ((out.hit && out.calm && out.press) || performance.now() - t0 > 30000) return res(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { q: v.q, img: v.img }])))
    requestAnimationFrame(loop) }
  requestAnimationFrame(loop) }))
const fs = await import('fs')
for (const [k, v] of Object.entries(shots)) { fs.writeFileSync(`shots/sq-${k}.png`, Buffer.from(v.img.split(',')[1], 'base64')); console.log(k, v.q.toFixed(2)) }
console.log('errs', errs); await b.close()
