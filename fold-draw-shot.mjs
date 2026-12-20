// node fold-draw-shot.mjs [WxH] : 半分に折った紙に指で半身を描く → 完成 → 切る・開く・立つを撮る（shots/fd-*）
import './mute-auto.mjs'
import { chromium, webkit } from 'playwright'
const [W, H] = (process.argv[2] || '390x844').split('x').map(Number), eng = process.argv[3] === 'webkit' ? webkit : chromium
const b = await eng.launch(); const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: eng === chromium })
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto('http://localhost:5771/?lang=ja'); await p.waitForFunction(() => window.__dsumoReady)
await p.evaluate(() => window.dsumo.show('draw')); await p.waitForTimeout(400)
const r = await p.evaluate(() => { const s = document.querySelector('.sheet').getBoundingClientRect(), c = document.querySelector('#pad').getBoundingClientRect(); return { s: [s.left, s.top, s.width, s.height], c: [c.left, c.top, c.width, c.height] } })
const [sl, st, sw, sh] = r.s
// 折り目（左の端）から、頭・胴・腕・脚の半分を描く
const P = (fx, fy) => [sl + fx * sw, st + fy * sh]
const line = async (pts) => { await p.mouse.move(...P(...pts[0])); await p.mouse.down(); for (const q of pts.slice(1)) { await p.mouse.move(...P(...q), { steps: 6 }) } await p.mouse.up() }
await line([[0, 0.12], [0.35, 0.13], [0.5, 0.22], [0.42, 0.33], [0, 0.35]])            // 頭の半分
await line([[0.16, 0.2], [0.2, 0.22]])                                                   // 目
await line([[0, 0.38], [0.55, 0.42], [0.6, 0.62], [0.3, 0.68], [0, 0.68]])               // 胴
await line([[0.5, 0.45], [0.9, 0.38], [0.95, 0.3]])                                      // 腕
await line([[0.3, 0.68], [0.4, 0.9], [0.55, 0.92]])                                      // 脚
await line([[0.08, 0.6], [0.45, 0.6]])                                                   // まわし
await p.waitForTimeout(200)
await p.screenshot({ path: `shots/fd-draw-${W}.png` })
const sym = await p.evaluate(() => { const x = window.dsumo.pad.ctx, d = x.getImageData(0, 0, 512, 512).data; let diff = 0, ink = 0
  for (let y = 0; y < 512; y++) for (let i = 0; i < 256; i++) { const a = d[(y * 512 + i) * 4 + 3] > 24, bb = d[(y * 512 + 511 - i) * 4 + 3] > 24; if (a || bb) ink++; if (a !== bb) diff++ } return { ink, diff } })
await p.click('#btnDone'); const t0 = Date.now()
for (const ms of [300, 900, 1500, 2000, 2300, 2700, 3200]) { await p.waitForTimeout(Math.max(0, ms - (Date.now() - t0))); await p.screenshot({ path: `shots/fd-conf-${ms}-${W}.png` }) }
console.log(W + 'x' + H, '紙', r.s.map(Math.round).join(','), 'キャンバス', r.c.map(Math.round).join(','), '左右の違い', sym, 'errors', errs.length, errs.slice(0, 2).join(' | '))
await b.close()
