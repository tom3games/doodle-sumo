import './mute-auto.mjs'
// SNS 用の og.png（1200x630）。体勢が崩れて汗をかく力士＋タイトル。node og.mjs
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
const ROOT = import.meta.dirname, PORT = 5779
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch(MUTE_LAUNCH)
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP', hasTouch: true, isMobile: true }); await muteContext(ctx)
const p = await ctx.newPage()
await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__dsumoReady); await p.waitForTimeout(400)
await p.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.lineWidth = 14; x.lineCap = 'round'
  x.strokeStyle = '#1c1c22'; x.fillStyle = '#e8b36a'; x.beginPath(); x.arc(150, 90, 70, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(150, 160); x.lineTo(150, 250); x.moveTo(150, 190); x.lineTo(70, 220); x.moveTo(150, 190); x.lineTo(230, 220); x.stroke()
  x.fillStyle = '#c8332b'; x.fillRect(110, 70, 14, 14); x.fillRect(176, 70, 14, 14)
  const blob = await new Promise(r => c.toBlob(r)); const { paperize } = await import('./sprite.js?v=1'); const m = window.dsumo; m.me.blob = blob; m.me.bmp = await createImageBitmap(blob); m.me.paper = paperize(m.me.bmp); m.me.name = 'ゴリラ'
})
await p.evaluate(() => window.dsumo.startWithBot('normal', { kind: 'mash', rate: 11 }, 1))
await p.waitForFunction(() => { const m = window.dsumo.m; return m && m.phase === 'run' && m.S.w[0].wob > 0.62 && !m.S.w[0].fallen }, null, { timeout: 40000, polling: 40 })
await p.evaluate(() => { document.getElementById('btnQuit').style.display = 'none' })
const shot = await p.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 390, height: 540 } })
const img = 'data:image/png;base64,' + shot.toString('base64')
const og = await b.newPage({ viewport: { width: 1200, height: 630 } })
await og.setContent(`<!doctype html><html><head><style>
body{margin:0;width:1200px;height:630px;overflow:hidden;background:linear-gradient(#232a44,#1A237E);position:relative;font-family:"Hiragino Mincho ProN","Yu Mincho",serif}
.shot{position:absolute;left:70px;top:30px;height:570px;transform:rotate(-2deg);box-shadow:0 20px 50px rgba(0,0,0,.6);border:6px solid #f6efde}
.r{position:absolute;left:560px;right:40px;top:70px;bottom:60px;display:flex;flex-direction:column;justify-content:center;color:#f6efde}
.k{align-self:flex-start;background:#b8312f;font-weight:900;font-size:36px;letter-spacing:.3em;padding:8px 22px;transform:rotate(-3deg)}
h1{margin:26px 0 0;font-weight:900;font-size:130px;line-height:1.02;text-shadow:0 5px 0 #0d1130}
.q{margin-top:34px;font-family:sans-serif;font-weight:800;font-size:34px;color:#ffd700;line-height:1.4}
</style></head><body><img class="shot" src="${img}"><div class="r"><div class="k">おえかき</div><h1>TapTap<br>Sumo</h1><div class="q">速く押すほど効く。<br>でも速すぎると、自分が転ぶ。</div></div></body></html>`)
await og.waitForTimeout(800)
await og.screenshot({ path: `${ROOT}/og.png` })
await b.close(); server.kill()
console.log('og.png')
