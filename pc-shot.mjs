import './mute-auto.mjs'
import { chromium } from 'playwright'
const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage()
await p.goto('http://localhost:5771/'); await p.waitForFunction(() => window.__dsumoReady); await p.waitForTimeout(1500); await p.screenshot({ path: 'shots/pc-title.png' })
await p.click('#btnStart'); await p.waitForTimeout(300); await p.screenshot({ path: 'shots/pc-draw.png' })
await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.lineWidth = 14; x.lineCap = 'round'; x.beginPath(); x.arc(150, 90, 70, 0, 7); x.stroke(); x.moveTo(150, 160); x.lineTo(150, 260); x.stroke(); const blob = await new Promise(r => c.toBlob(r)); const { paperize } = await import('./sprite.js?v=1'); const m = window.dsumo; m.me.blob = blob; m.me.bmp = await createImageBitmap(blob); m.me.paper = paperize(m.me.bmp); m.me.name = 'ためし' })
await p.evaluate(() => window.dsumo.startWithBot('normal', { kind: 'rhythm' }, 4)); await p.waitForTimeout(6500); await p.screenshot({ path: 'shots/pc-play.png' }); await b.close()
