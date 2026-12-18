import './mute-auto.mjs'
import { chromium } from 'playwright'
const URL0 = 'http://localhost:5771/'
const [W, H] = (process.argv[2] || '390x844').split('x').map(Number)
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ja-JP' })
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()))
await p.goto(URL0); await p.waitForFunction(() => window.__dsumoReady)
await p.waitForTimeout(2500); await p.screenshot({ path: `shots/s1-title-${W}.png` })
await p.click('#btnStart'); await p.waitForTimeout(300)
const box = await p.locator('#pad').boundingBox()
const stroke = async (pts, ) => { await p.mouse.move(box.x + pts[0][0] * box.width, box.y + pts[0][1] * box.height); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(box.x + q[0] * box.width, box.y + q[1] * box.height, { steps: 6 }); await p.mouse.up() }
const circle = (cx, cy, r, n = 24) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(i / n * 6.283) * r, cy + Math.sin(i / n * 6.283) * r])
await stroke(circle(.5, .3, .18)); await stroke([[.5, .48], [.5, .75]]); await stroke([[.5, .55], [.25, .65]]); await stroke([[.5, .55], [.75, .65]]); await stroke([[.5, .75], [.38, .95]]); await stroke([[.5, .75], [.62, .95]])
await p.locator('.sw').nth(1).click(); await stroke([[.43, .27], [.44, .27]]); await stroke([[.56, .27], [.57, .27]]); await stroke([[.44, .36], [.5, .39], [.56, .36]])
await p.screenshot({ path: `shots/s2-draw-${W}.png` })
await p.click('#btnDone'); await p.waitForTimeout(500); await p.screenshot({ path: `shots/s3-confirm-${W}.png` })
await p.click('#btnGo'); await p.waitForTimeout(300); await p.screenshot({ path: `shots/s4-mode-${W}.png` })
await p.click('.diff[data-d=normal]'); await p.waitForTimeout(1300); await p.screenshot({ path: `shots/s5-intro-${W}.png` })
await p.waitForTimeout(1800); await p.screenshot({ path: `shots/s6-count-${W}.png` })
await p.waitForTimeout(1600)
for (let i = 0; i < 40; i++) { await p.touchscreen.tap(W / 2, H - 80); await p.waitForTimeout(140) }
await p.screenshot({ path: `shots/s7-play-${W}.png` })
console.log('errs', errs)
await b.close()
