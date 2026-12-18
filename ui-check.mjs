// UI の数値検査: 全画面 x 言語 x サイズで、画面外・ボタン同士の重なり・文字のあふれを測る。広告の仮枠（320x100）も入れる
import './mute-auto.mjs'
import { chromium } from 'playwright'
const URL0 = 'http://localhost:5771/'
const sizes = (process.argv[2] || '375x553,360x640,390x844,1280x800').split(',').map(s => s.split('x').map(Number))
const langs = ['ja', 'en', 'ko']
const out = []; const b = await chromium.launch()
for (const [W, H] of sizes) for (const L of langs) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: W < 800, isMobile: W < 800 })
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()))
  await p.goto(URL0 + '?lang=' + L); await p.waitForFunction(() => window.__dsumoReady)
  const measure = (scr) => p.evaluate((scr) => {
    const bad = [], vw = innerWidth, vh = innerHeight
    const root = document.getElementById(scr.startsWith('how') ? 'how' : scr)
    const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let a = e; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden') return false } return true }
    const els = [...root.querySelectorAll('button,input,h1,h2,h3,p,.namebox,#tmSupport,#tmHome,#fakeAd,canvas')].filter(vis)
    for (const e of els) { const r = e.getBoundingClientRect(); const id = e.id || e.className || e.tagName
      if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) bad.push(`offscreen ${id} ${r.left|0},${r.top|0},${r.right|0},${r.bottom|0}`)
      if (e.tagName !== 'CANVAS' && e.tagName !== 'INPUT' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) && getComputedStyle(e).overflow !== 'visible') bad.push(`clip ${id}`)
      if (e.tagName === 'BUTTON' && !e.closest('.diff') && !e.closest('#langMenu')) { const lh = parseFloat(getComputedStyle(e).fontSize) * 1.6; const sp = e.querySelector('span') || e; const rr = sp.getClientRects(); if (rr.length > 1 && sp !== e) bad.push(`wrap ${id}`); if (sp === e && e.classList.contains('big') && e.clientHeight > 62) bad.push(`wrap ${id}`) } }
    const btns = els.filter(e => e.tagName !== 'CANVAS').filter(e => /BUTTON|INPUT|A/.test(e.tagName) || e.id === 'tmSupport' || e.id === 'tmHome' || e.id === 'fakeAd')
    for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) { if (btns[i].contains(btns[j]) || btns[j].contains(btns[i])) continue; const a = btns[i].getBoundingClientRect(), c = btns[j].getBoundingClientRect(); const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left), oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (ox > 1 && oy > 1) bad.push(`overlap ${btns[i].id || btns[i].className} x ${btns[j].id || btns[j].className}`) }
    const sh = document.documentElement.scrollHeight > vh + 1 ? ['page scroll ' + document.documentElement.scrollHeight] : []
    return [...bad, ...sh]
  }, scr)
  // スタート画面: 広告の仮枠（320x100＋ラベル、上 34px）を .t-foot に入れる
  await p.evaluate(() => { const s = document.createElement('div'); s.id = 'fakeAd'; s.style.cssText = 'flex:none;width:320px;height:118px;margin:34px auto 0;background:#888'; s.id = 'tmStartAd'; document.querySelector('.t-foot').appendChild(s) })
  await p.waitForTimeout(200)
  out.push([`${W}x${H} ${L} title`, await measure('title')])
  const tb = await p.evaluate(() => { const h = document.querySelector('.banner').getBoundingClientRect(), f = document.getElementById('btnStart').getBoundingClientRect(); return [Math.round(h.bottom), Math.round(f.top)] }); out.push([`${W}x${H} ${L} title banner.bottom/start.top`, tb])
  await p.evaluate(() => document.getElementById('tmStartAd').remove())
  if (W === 390 || W === 375) await p.screenshot({ path: `shots/u-title-${L}-${W}.png` })
  await p.click('#btnHow'); out.push([`${W}x${H} ${L} how`, await measure('how')]); if (W === 375) await p.screenshot({ path: `shots/u-how-${L}-${W}.png` }); await p.click('#btnHowClose')
  for (const s of ['draw', 'confirm', 'mode']) { await p.evaluate(s => window.dsumo.show(s), s); await p.waitForTimeout(150); out.push([`${W}x${H} ${L} ${s}`, await measure(s)]); if (W === 375 || (W === 390 && L !== 'ja')) await p.screenshot({ path: `shots/u-${s}-${L}-${W}.png` }) }
  // 結果
  await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.lineWidth = 14; x.beginPath(); x.arc(150, 90, 70, 0, 7); x.stroke(); const blob = await new Promise(r => c.toBlob(r)); const { paperize } = await import('./sprite.js?v=1'); const m = window.dsumo; m.me.blob = blob; m.me.bmp = await createImageBitmap(blob); m.me.paper = paperize(m.me.bmp) })
  await p.evaluate(() => window.dsumo.startWithBot('easy', { kind: 'smart' }, 8)); await p.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 60000 })
  // 結果の広告の仮枠（result-ad.js と同じ: 支援リンクの列の後ろ、上 22px、320x(100+ラベル)）
  await p.evaluate(() => { const ref = document.getElementById('tmHome') || document.getElementById('tmSupport'); const s = document.createElement('div'); s.id = 'fakeAd'; s.style.cssText = 'flex:none;align-self:center;width:320px;min-width:320px;height:118px;margin:22px auto 0;background:#888'; ref.parentElement.insertBefore(s, ref.nextSibling) })
  await p.waitForTimeout(900)
  out.push([`${W}x${H} ${L} result`, await measure('battle')])
  if (W <= 390) await p.screenshot({ path: `shots/u-result-${L}-${W}.png` })
  if (errs.length) out.push([`${W}x${H} ${L} errs`, errs])
  await ctx.close()
}
await b.close()
let n = 0; for (const [k, v] of out) { if (Array.isArray(v) && v.length && typeof v[0] === 'string') { n++; console.log('NG', k, v.join(' | ')) } else if (k.includes('banner')) { if (v[0] > v[1] - 8) { n++; console.log('NG', k, v) } } }
console.log(n ? `NG ${n}` : 'ALL OK', out.length)
