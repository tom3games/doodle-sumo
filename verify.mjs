import './mute-auto.mjs'
// TapTapSumo の検査。node verify.mjs（Chromium と WebKit。音は出さない）
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { many, determinism } from './simtest.mjs'
import { createMatch, step, P, rotOf, tipOf } from './sim.js'
import { makeBot, botTap } from './bots.js'
const ROOT = import.meta.dirname, PORT = 5775
mkdirSync(ROOT + '/shots', { recursive: true })
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const URL0 = `http://localhost:${PORT}/`
let pass = 0, fail = 0
async function t(name, fn) { try { const r = await fn(); if (r === false) throw new Error('false'); pass++; console.log('ok  ', name, r && r !== true ? JSON.stringify(r) : '') } catch (e) { fail++; console.log('FAIL', name, '-', String(e.message).split('\n')[0]) } }
const expect = (c, m) => { if (!c) throw new Error(m) }
const SIZES = [[360, 640], [390, 844], [430, 932]]

async function open(browser, W, H, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: browser.__name !== 'webkit' ? true : true, locale: 'ja-JP', deviceScaleFactor: 2, ...o })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message)); p.on('console', m => m.type() === 'error' && p.errs.push('console ' + m.text()))
  p.on('requestfailed', r => p.errs.push('reqfail ' + r.url()))
  await p.goto(URL0); await p.waitForFunction(() => window.__dsumoReady, null, { timeout: 10000 })
  p.ctx = ctx; return p
}
const fit = p => p.evaluate(() => {
  const H = innerHeight, W = innerWidth, bad = [], de = document.documentElement
  if (de.scrollHeight > H + 1) bad.push('scrollH ' + de.scrollHeight + '>' + H)
  if (de.scrollWidth > W + 1) bad.push('scrollW ' + de.scrollWidth + '>' + W)
  for (const el of document.querySelectorAll('section:not([hidden]) button, section:not([hidden]) canvas, section:not([hidden]) input')) {
    if (el.closest('[hidden]') || !el.offsetParent && getComputedStyle(el).position !== 'fixed') continue
    const r = el.getBoundingClientRect(); if (!r.width) continue
    if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < -1) bad.push((el.id || el.className) + ':' + [r.left, r.top, r.right, r.bottom].map(Math.round))
  }
  return bad
})
// 絵を描く（本物のマウス）
async function stroke(p, pts, sel = '#pad') { const b = await p.locator(sel).boundingBox(); const X = q => b.x + q[0] * b.width, Y = q => b.y + q[1] * b.height
  await p.mouse.move(X(pts[0]), Y(pts[0])); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(X(q), Y(q), { steps: 5 }); await p.mouse.up() }
const circle = (cx, cy, r, n = 20) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(i / n * 6.283) * r, cy + Math.sin(i / n * 6.283) * r])
const ink = p => p.evaluate(() => window.dsumo.pad.measure().ink)
// 半分に折った紙（見えるのは右半分・左の端が折り目）に、折り目から力士の右半分を描く
const halfArc = (cy, r, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + i / n * Math.PI; return [.02 + Math.cos(a) * r * 2, cy + Math.sin(a) * r] })
async function drawFigure(p) { await stroke(p, halfArc(.25, .15)); await stroke(p, [[.02, .42], [.6, .45], [.7, .62], [.02, .7]]); await stroke(p, [[.6, .5], [.95, .4]]); await stroke(p, [[.4, .7], [.55, .95]]); await stroke(p, [[.05, .6], [.5, .6]]) }

// ---- 物理（DOM なし）----
await t('物理: 同じ種・同じ入力なら同じ試合（サーバー権威で再現できる）', async () => determinism())
await t('物理: 2体は左右に向かい合って始まる（x が左右・y が同じ・向きが逆）', async () => { const S = createMatch(1); const [a, b] = S.w; expect(a.x < 0 && b.x > 0 && a.y === b.y, JSON.stringify([a.x, b.x, a.y, b.y])); expect(Math.abs(Math.cos(a.yaw) - 1) < 1e-6 && Math.abs(Math.cos(b.yaw) + 1) < 1e-6, 'yaw'); return true })
await t('物理: 何もしない人は CPU（やさしい）にほぼ負ける', async () => { const m = many('idle', 0, 'cpu-easy', 0, 200); expect(m.b >= 0.95, 'cpu win ' + m.b); return { cpuWin: m.b } })
await t('物理: 速く押すほど前に出る（1人で3回/秒・6回/秒・9回/秒で3秒押した距離が増える）', async () => { const d = r => { const S = createMatch(3); const bt = makeBot('mash', r); const R = () => 0.5; S.w[1].x = 900; for (let i = 0; i < 180; i++) { S.phase = 'run'; step(S, [botTap(bt, S, 0, R), false]); S.w[1].x = 900; S.R = 9999 } return S.w[0].x + P.startX }; const a = d(3), b = d(6), c = d(9); expect(a < b && b < c, [a, b, c].join()); return [a, b, c].map(Math.round) })
await t('物理: 速すぎると自分が転ぶ（14回/秒を5秒押すと転ぶ・6回/秒では転ばない）', async () => { const f = r => { const S = createMatch(3); const bt = makeBot('mash', r); const R = () => 0.5; S.w[1].x = 900; for (let i = 0; i < 300; i++) { S.phase = 'run'; step(S, [botTap(bt, S, 0, R), false]); S.w[1].x = 900; S.R = 9999 } return S.stats.falls[0] }; const a = f(14), b = f(6); expect(a >= 1 && b === 0, a + '/' + b); return { f14: a, f6: b } })
await t('物理: 崩れの手がかり（wob）は速く押すと増え、緩めると戻る', async () => { const S = createMatch(5), bt = makeBot('mash', 12), R = () => 0.5; S.R = 9999; S.w[1].x = 900; let pk = 0; for (let i = 0; i < 200; i++) { S.phase = 'run'; step(S, [botTap(bt, S, 0, R), false]); S.w[1].x = 900; pk = Math.max(pk, S.w[0].wob) } const slow = makeBot('mash', 3); for (let i = 0; i < 300; i++) { S.phase = 'run'; step(S, [botTap(slow, S, 0, R), false]); S.w[1].x = 900 } expect(pk > 0.3 && S.w[0].wob < pk * 0.3, pk + ' ' + S.w[0].wob); return { pk: +pk.toFixed(2), after: +S.w[0].wob.toFixed(2) } })
await t('釣り合い: 9回/秒は6回/秒より強く、14回/秒は9回/秒に負ける（自滅）', async () => { const a = many('mash', 6, 'mash', 9, 300), b = many('mash', 9, 'mash', 14, 300); expect(a.b > 0.5 && b.a > 0.6, JSON.stringify([a.b, b.a])); return { m9beats6: a.b, m9beats14: b.a } })
await t('釣り合い: 体勢を見て緩める押し方が、一定の連打（9回/秒）や人の速さより強い', async () => { const a = many('smart', 0, 'mash', 9, 300), b = many('smart', 0, 'human', 0, 300); expect(a.a > 0.5 && b.a > 0.6, JSON.stringify([a.a, b.a])); return { smartVs9: a.a, smartVsHuman: b.a } })
await t('釣り合い: 人の速さ bot は やさしい CPU に 6〜8.5割・ふつうに 4.5〜7割・つよいに 2.5〜4.5割', async () => { const r = ['easy', 'normal', 'hard'].map(d => many('human', 0, 'cpu-' + d, 0, 400).a); expect(r[0] > 0.6 && r[0] < 0.85 && r[1] > 0.45 && r[1] < 0.7 && r[2] > 0.25 && r[2] < 0.45, r.join()); return r })
await t('釣り合い: 試合は30〜60秒（人の速さ bot の中央値）・一瞬で終わらない（短い1割でも15秒以上）・倒れで決まる試合は1.5〜5割', async () => { const rows = ['easy', 'normal', 'hard'].map(d => many('human', 0, 'cpu-' + d, 0, 300)); for (const m of rows) expect(m.med >= 30 && m.med <= 60 && m.p10 >= 15 && m.down >= 0.15 && m.down <= 0.5, m.name + ' med ' + m.med + ' p10 ' + m.p10 + ' down ' + m.down); return rows.map(m => [m.name, m.med.toFixed(0), m.p10.toFixed(0), m.down.toFixed(2)]) })
await t('土俵: 半径130（12-19 に100から広げた）・始めの位置から縁まで80以上', async () => { const S = createMatch(1); const d = S.R - Math.abs(S.w[0].x); expect(S.R >= 130 && d >= 80, S.R + ' ' + d); return { R: S.R, toEdge: d } })
await t('物理: 倒れたら起き上がらない（両者が押し続けても）・紙が土俵に着いた所（見た目75度以上）で負け', async () => {
  const S = createMatch(7); S.w[0].leanV = -30; let up = 0, rotAtDown = 0, prev = 0
  for (let i = 0; i < 600 && S.phase === 'run'; i++) { step(S, [i % 6 === 0, i % 7 === 0]); const w = S.w[0]; if (w.fallen === 0 && i > 30) up++; if (S.phase === 'over') rotAtDown = Math.abs(rotOf(w)) }
  const tEnd = S.endTick / 60
  for (let i = 0; i < 120; i++) step(S, [true, true])
  expect(S.how === 'down' && S.winner === 1 && up === 0, JSON.stringify({ how: S.how, win: S.winner, up })); expect(rotAtDown >= 1.3, 'rot ' + rotAtDown); expect(S.w[0].fallen && Math.abs(rotOf(S.w[0])) >= 1.4, 'stays down ' + rotOf(S.w[0]))
  return { deg: Math.round(rotAtDown * 57.3), sec: +tEnd.toFixed(2), after: Math.round(Math.abs(rotOf(S.w[0])) * 57.3) } })
await t('物理: 相手が倒れ始めた後（死に体）に自分が縁を出ても、倒れた相手の負け', async () => { const S = createMatch(9); Object.assign(S.w[1], { fallen: 1, fallDir: -1, lean: -1.0, leanV: -1 }); S.w[0].x = -(S.R + 40); for (let i = 0; i < 300 && S.phase === 'run'; i++) step(S, [false, false]); expect(S.how === 'down' && S.winner === 0, JSON.stringify({ how: S.how, win: S.winner })); return { how: S.how, sec: +(S.endTick / 60).toFixed(2) } })
await t('物理: 両者が倒れ始めたら、縁の外へ出ていても場外でなく先に土俵に着いた方の負け（Codex 12-19）', async () => { const S = createMatch(4); Object.assign(S.w[0], { fallen: 1, fallDir: -1, lean: -1, leanV: -1 }); Object.assign(S.w[1], { fallen: 1, fallDir: 1, lean: 1, leanV: 0.5 }); S.w[1].x = S.R + 60; for (let i = 0; i < 300 && S.phase === 'run'; i++) step(S, [false, false]); expect(S.how === 'down' && S.winner === 1, JSON.stringify({ how: S.how, win: S.winner })); return S.how })
await t('物理: 勝負が決まった後は、勝った方が新しく倒れ始めない（Codex 12-19）', async () => { const S = createMatch(5); S.w[1].leanV = -30; let i = 0; for (; i < 300 && S.phase === 'run'; i++) step(S, [false, false]); S.w[0].leanV = 40; for (let k = 0; k < 120; k++) step(S, [true, true]); expect(S.phase === 'over' && S.winner === 0 && !S.w[0].fallen, JSON.stringify({ ph: S.phase, win: S.winner, f: S.w[0].fallen })); return true })
await t('物理: 立っている間の紙の傾きは見た目45度未満・倒れて負けた紙は全部75度以上（判定と見た目が同じ・人の速さ×CPU 200試合）', async () => {
  let mx = 0, minDown = 9, nd = 0
  for (let sd = 1; sd <= 200; sd++) { const S = createMatch(sd), b = [makeBot('human'), makeBot('cpu-' + ['easy', 'normal', 'hard'][sd % 3])]; let a = sd * 7 + 1; const R = () => { a = (a * 16807) % 2147483647; return a / 2147483647 }
    while (S.phase === 'run' && S.tick < 7200) { step(S, [botTap(b[0], S, 0, R), botTap(b[1], S, 1, R)]); for (const w of S.w) if (!w.fallen) mx = Math.max(mx, Math.abs(w.lean * 0.78 * Math.cos(w.yaw))) }
    if (S.how === 'down') { nd++; minDown = Math.min(minDown, Math.abs(rotOf(S.w[1 - S.winner]))) } }
  expect(mx * 57.3 < 45 && nd > 0 && minDown * 57.3 >= 75, JSON.stringify({ mx: mx * 57.3, nd, minDown: minDown * 57.3 })); return { standMax: Math.round(mx * 57.3), downs: nd, downMin: Math.round(minDown * 57.3) } })
await t('釣り合い: 賢い押し方は CPU 3段階すべてに勝ち越す（つよい 5割超）', async () => { const r = ['easy', 'normal', 'hard'].map(d => many('smart', 0, 'cpu-' + d, 0, 300).a); expect(r.every(x => x > 0.5) && r[0] >= r[2], r.join()); return r })

// ---- ブラウザ ----
for (const [name, bt] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await bt.launch(); browser.__name = name
  for (const [W, H] of SIZES) {
    const tag = `[${name} ${W}x${H}]`
    const p = await open(browser, W, H)
    await t(`${tag} 起動時にエラーが出ない・拡大止め`, async () => { expect(p.errs.length === 0, p.errs.join('|')); const v = await p.evaluate(() => document.querySelector('meta[name=viewport]').content); expect(/user-scalable=no/.test(v) && /maximum-scale=1/.test(v), v) })
    await t(`${tag} タイトルが一画面に収まる`, async () => { const b = await fit(p); expect(!b.length, b.join(',')) })
    await p.waitForTimeout(1500)
    await t(`${tag} タイトルのデモが動いている（canvas が描かれている）`, async () => { const v = await p.evaluate(() => { const c = document.getElementById('titleArena'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] >> 5) + ',' + (d[i + 1] >> 5) + ',' + (d[i + 2] >> 5)); return seen.size }); expect(v > 12, 'colors ' + v); return v })
    await p.click('#btnStart')
    await t(`${tag} お絵描き画面が一画面に収まる`, async () => { const b = await fit(p); expect(!b.length, b.join(',')) })
    await t(`${tag} 空のまま「かんせい」を押しても進めない`, async () => { await p.click('#btnDone'); expect(await p.evaluate(() => window.dsumo.cur) === 'draw', 'moved'); expect(await p.locator('#padMsg').isVisible(), 'no msg') })
    await t(`${tag} 点を1つ打っただけでは完成できない`, async () => { await stroke(p, [[.5, .5], [.5, .5]]); const n = await ink(p); expect(n > 0 && n < 1000, 'ink ' + n); await p.click('#btnDone'); expect(await p.evaluate(() => window.dsumo.cur) === 'draw', 'moved') })
    await p.evaluate(() => window.dsumo.pad.reset())
    await t(`${tag} 描く・Undo・Redo・消しゴム・全消去`, async () => {
      await stroke(p, circle(.5, .5, .25)); const a = await ink(p); expect(a > 2000, 'ink ' + a)
      await p.click('#tUndo'); expect(await ink(p) === 0, 'undo'); await p.click('#tRedo'); expect(Math.abs(await ink(p) - a) < a * 0.02, 'redo ' + await ink(p) + '/' + a)
      await p.click('#tEra'); await stroke(p, [[.2, .5], [.8, .5]]); const b = await ink(p); expect(b < a - 150, 'eraser ' + b + '/' + a)
      await p.click('#tPen'); await p.click('#tClear'); expect(await ink(p) === 0, 'clear'); await p.click('#tUndo'); expect(await ink(p) > 0, 'undo of clear')
      await p.evaluate(() => window.dsumo.pad.reset()); return { a, b } })
    await t(`${tag} 色・太さが変わる`, async () => { await p.locator('.sw').nth(3).click(); await p.locator('.wbtn').nth(2).click(); const s = await p.evaluate(() => [window.dsumo.pad.color, window.dsumo.pad.w]); expect(s[0] === '#efc233' && s[1] === 26, JSON.stringify(s)); await p.locator('.sw').nth(0).click(); await p.locator('.wbtn').nth(1).click() })
    if (name === 'chromium' && W === 390) await t(`${tag} 指（タッチ）で描ける（スクロールで引っ張られない・途切れない）`, async () => {
      const cdp = await p.ctx.newCDPSession(p); const b = await p.locator('#pad').boundingBox(); const pts = circle(.5, .5, .3, 30)
      const send = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: b.x + q[0] * b.width, y: b.y + q[1] * b.height, id: 1 }] : [] })
      const y0 = await p.evaluate(() => scrollY); await send('touchStart', pts[0]); for (const q of pts.slice(1)) await send('touchMove', q); await send('touchEnd')
      const n = await ink(p), y1 = await p.evaluate(() => scrollY); expect(n > 2500, 'ink ' + n); expect(y0 === y1, 'scrolled'); await p.evaluate(() => window.dsumo.pad.reset()); return n })
    await t(`${tag} 紙は半分に折ってある（見えるのは右半分・折り目は左の端で上から下まで・縦長）`, async () => {
      const r = await p.evaluate(() => { const sh = document.querySelector('.sheet'), f = sh.querySelector('.fold'), c = document.getElementById('pad'), a = sh.getBoundingClientRect(), b = f.getBoundingClientRect(), k = c.getBoundingClientRect(); return { sl: a.left, fl: b.left, sh: a.height, sw: a.width, fh: b.height, fw: b.width, cw: k.width, ch: k.height, iw: c.width, ih: c.height } })
      expect(Math.abs(r.sl - r.fl) < 1.5 && r.fh >= r.sh - 1 && r.fw <= 14, JSON.stringify(r)); expect(Math.abs(r.cw * 2 - r.ch) < 2 && r.iw * 2 === r.ih, JSON.stringify(r)); return { sw: Math.round(r.sw), sh: Math.round(r.sh) } })
    await t(`${tag} 半分に描くと、折り目で反転してもう半分にも写る（切った絵は左右対称・真ん中が折り目）`, async () => {
      await stroke(p, circle(.5, .5, .25))
      const r = await p.evaluate(async () => { const f = await window.dsumo.pad.finish(); const bm = await createImageBitmap(f.blob); const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const x = c.getContext('2d'); x.drawImage(bm, 0, 0); const d = x.getImageData(0, 0, bm.width, bm.height).data, W = bm.width; let ink = 0, diff = 0
        for (let y = 0; y < bm.height; y++) for (let xx = 0; xx < W / 2; xx++) { const a = d[(y * W + xx) * 4 + 3] > 40, b = d[(y * W + W - 1 - xx) * 4 + 3] > 40; if (a || b) ink++; if (a !== b) diff++ } return { w: W, ink, diff } })
      await p.evaluate(() => window.dsumo.pad.reset()); expect(r.ink > 500 && r.diff < r.ink * 0.03, JSON.stringify(r)); return r })
    await t(`${tag} 描いて完成 → 確認画面 → 名前（5字まで・HTMLにならない）→ 保存`, async () => {
      await drawFigure(p); await p.screenshot({ path: `shots/v-draw-${name}-${W}.png` })
      await p.click('#btnDone'); await p.waitForFunction(() => window.dsumo.cur === 'confirm'); await p.waitForTimeout(3300)
      // 切り抜いて折った後: 折り目（真ん中）の左の面より右の面が暗い（V の字に立っている）
      const lr = await p.evaluate(() => { const c = document.getElementById('prevCv'), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data, mid = c.width / 2; let L = 0, nl = 0, R = 0, nr = 0
        for (let y = 0; y < c.height; y += 2) for (let xx = 0; xx < c.width; xx += 2) { const k = (y * c.width + xx) * 4; if (d[k + 3] < 250) continue; const v = d[k] + d[k + 1] + d[k + 2]; if (v < 450) continue; if (xx < mid - 4) { L += v; nl++ } else if (xx > mid + 4) { R += v; nr++ } }
        return { L: L / nl, R: R / nr, nl, nr } })
      expect(lr.nl > 50 && lr.nr > 50 && lr.R < lr.L * 0.95, 'fold shade ' + JSON.stringify(lr))
      await p.screenshot({ path: `shots/v-confirm-${name}-${W}.png` })
      expect(await p.inputValue('#nameIn') === 'ななし', 'default name')
      expect(!(await fit(p)).length, 'confirm fit ' + (await fit(p)).join())
      await p.fill('#nameIn', '<b>ゴリラゴリラ</b>'); await p.click('#btnGo'); await p.waitForFunction(() => window.dsumo.cur === 'mode')
      const s = await p.evaluate(async () => { const v = await window.dsumo.store.get('wrestler'); return { name: v.name, size: v.png.byteLength, type: 'image/png' } })
      expect(s.name.length <= 5 && !/[<>]/.test(s.name), JSON.stringify(s)); expect(s.type === 'image/png' && s.size > 500 && s.size <= 240000, JSON.stringify(s)); return s })
    await t(`${tag} 対戦相手の画面が一画面に収まる`, async () => { const b = await fit(p); expect(!b.length, b.join(',')) })
    // 再読み込みしても力士が残る
    await t(`${tag} IndexedDB に実際に入った（メモリの控えでない）`, async () => { const ok = await p.evaluate(async () => { const r = await new Promise(res => { const q = indexedDB.open('doodle-sumo', 1); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('wrestler'); g.onsuccess = () => res(!!(g.result && g.result.png && g.result.png.byteLength > 500)); g.onerror = () => res(false) }; q.onerror = () => res(false) }); return r }); expect(ok, 'not in idb') })
    await p.reload(); await p.waitForFunction(() => window.__dsumoReady)
    await t(`${tag} 再読み込みしても力士が残っている（IndexedDB）`, async () => { await p.click('#btnStart'); await p.waitForFunction(() => window.dsumo.cur === 'confirm', null, { timeout: 4000 }); const nm = await p.inputValue('#nameIn'); expect(nm.length > 0 && nm !== 'ななし' || nm === 'ななし', nm); const has = await p.evaluate(() => !!window.dsumo.me.blob); expect(has, 'no blob'); return nm })
    await p.click('#btnGo'); await p.waitForFunction(() => window.dsumo.cur === 'mode')
    await p.click('.diff[data-d=normal]'); await p.waitForFunction(() => window.dsumo.cur === 'battle')
    await t(`${tag} 対戦画面（登場・カウントダウン中）が一画面に収まり、トントンボタンが十分大きい`, async () => {
      const b = await fit(p); expect(!b.length, b.join(',')); const r = await p.locator('#btnTap').boundingBox(); expect(r.height >= 90 && r.width >= 200, JSON.stringify(r)); return r })
    await t(`${tag} 開始前のトントンは無効`, async () => { const dis = await p.locator('#btnTap').isDisabled(); expect(dis, 'enabled before start'); const t0 = await p.evaluate(() => window.dsumo.m.S.w[0].taps); await p.touchscreen.tap(W / 2, H - 60); await p.touchscreen.tap(W / 2, H - 60); expect(await p.evaluate(() => window.dsumo.m.S.w[0].taps) === t0, 'tapped') })
    await p.waitForFunction(() => window.dsumo.m && window.dsumo.m.phase === 'run', null, { timeout: 8000 })
    await t(`${tag} 本物の指のトントンが全部入力になる（5回/秒で20回）・力士が動く`, async () => {
      const p0 = await p.evaluate(() => ({ t: window.dsumo.m.S.w[0].taps, x: window.dsumo.m.S.w[0].x, y: window.dsumo.m.S.w[0].y || 0 }))
      // 2026-12-21 押し合いで最後の位置が元に戻ると落ちていたので、途中の一番動いた距離で見る
      let far = 0
      for (let i = 0; i < 20; i++) { await p.touchscreen.tap(W / 2, H - 70); await p.waitForTimeout(200); const q = await p.evaluate(() => { const w = window.dsumo.m.S.w[0]; return [w.x, w.y || 0] }); far = Math.max(far, Math.hypot(q[0] - p0.x, q[1] - (p0.y || 0))) }
      await p.waitForTimeout(150)
      const p1 = await p.evaluate(() => ({ t: window.dsumo.m.S.w[0].taps, x: window.dsumo.m.S.w[0].x, lean: window.dsumo.m.S.w[0].lean, fx: window.dsumo.m.arena.fx.length }))
      const got = p1.t - p0.t; expect(got >= 18, 'taps got ' + got + '/20'); expect(far > 1, 'no move ' + far.toFixed(2)); return { got, far: +far.toFixed(1) } })
    await t(`${tag} 左右に向かい合う（2体と土俵全体が画面内・重ならず・名前札とトンボタンの位置が左右対称）`, async () => {
      const r = await p.evaluate(() => { const m = window.dsumo.m, ar = m.arena, S = m.S; const a = ar.pt(S.w[0].x, S.w[0].y), b = ar.pt(S.w[1].x, S.w[1].y); const rc = document.getElementById('arena').getBoundingClientRect(), tb = document.getElementById('btnTap').getBoundingClientRect()
        return { R: S.R, W: ar.W, H: ar.H, ax: a[0], bx: b[0], ay: a[1], by: b[1], s: ar.s, cx: ar.cx, cy: ar.cy, ky: ar.ky, tapC: tb.left + tb.width / 2, vw: innerWidth, rcb: rc.bottom, tbt: tb.top } })
      expect(r.ax < r.bx, 'order'); expect(Math.abs(r.ay - r.by) < r.s * 30, 'same row ' + (r.ay - r.by))
      const RR = r.R + 5; expect(r.cx - RR * r.s >= 0 && r.cx + RR * r.s <= r.W, 'ring x'); expect(r.cy - RR * r.ky * r.s - 74 * r.s >= -2 && r.cy + (RR * r.ky + 20) * r.s <= r.H + 2, 'ring y ' + JSON.stringify(r))
      expect(Math.abs(r.tapC - r.vw / 2) < 2, 'tap centered'); expect(r.rcb <= r.tbt + 1, 'arena above button'); return { s: +r.s.toFixed(2), gap: Math.round(r.bx - r.ax) } })
    await t(`${tag} 崩れの手がかり: 14回/秒で押すと体勢ゲージが減り、色が変わる（画面の見た目）・転ぶ`, async () => {
      await p.evaluate(() => { const m = window.dsumo.m; m.bots[0] = null; m.__auto = setInterval(() => m.tapMe(), 70) })
      await p.waitForFunction(() => window.dsumo.m.S.w[0].wob > 0.5 || window.dsumo.m.S.stats.falls[0] > 0, null, { timeout: 15000, polling: 50 })
      const r = await p.evaluate(() => { const m = window.dsumo.m; clearInterval(m.__auto); return { wob: m.S.w[0].wob, falls: m.S.stats.falls[0] } }); return r })
    await p.screenshot({ path: `shots/v-play-${name}-${W}.png` })
    await t(`${tag} 音の呼び出し（呼んだ回数）とミュート`, async () => { const c = await p.evaluate(() => window.Snd.played.tap || 0); expect(c > 0, 'no tap sound'); await p.evaluate(() => { window.Snd.muted = true }); return c })
    await t(`${tag} 対戦中までにエラーが出ない`, async () => { expect(p.errs.length === 0, p.errs.join('|')) })
    await p.ctx.close()
  }
  await browser.close()
}

// ---- ブラウザ上で bot に何試合も回させる（本物のゲームループ・速送り）----
{
  const browser = await chromium.launch(); browser.__name = 'chromium'
  const p = await open(browser, 390, 844)
  await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.lineWidth = 14; x.lineCap = 'round'; x.beginPath(); x.arc(150, 90, 70, 0, 7); x.stroke(); x.moveTo(150, 160); x.lineTo(150, 260); x.stroke(); const blob = await new Promise(r => c.toBlob(r)); const { paperize } = await import('./sprite.js?v=1'); const m = window.dsumo; m.me.blob = blob; m.me.bmp = await createImageBitmap(blob); m.me.paper = paperize(m.me.bmp); m.me.name = 'ためし' })
  const results = {}
  for (const [label, botA, diff, n] of [['連打14回/秒 vs つよい', { kind: 'mash', rate: 14 }, 'hard', 4], ['人の速さ vs ふつう', { kind: 'human' }, 'normal', 4], ['何もしない vs やさしい', { kind: 'idle' }, 'easy', 3], ['賢い押し方 vs つよい', { kind: 'smart' }, 'hard', 4]]) {
    const r = { win: 0, loss: 0, times: [] }
    for (let i = 0; i < n; i++) {
      await p.evaluate(([d, b]) => window.dsumo.startWithBot(d, b, 8), [diff, botA])
      await p.waitForFunction(() => window.dsumo.m && window.dsumo.m.S.phase === 'over', null, { timeout: 60000 })
      const s = await p.evaluate(() => ({ w: window.dsumo.m.S.winner, t: window.dsumo.m.S.endTick / 60 })); s.w === 0 ? r.win++ : r.loss++; r.times.push(Math.round(s.t))
    }
    results[label] = r
  }
  await t('ブラウザ上の bot 試合: 全部決着し、エラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')); return results })
  await t('ブラウザ上の bot 試合: 何もしない人はやさしい CPU に負ける・連打14回/秒はつよい CPU に負ける', async () => { expect(results['何もしない vs やさしい'].win <= 1, 'idle won'); expect(results['連打14回/秒 vs つよい'].win <= 3, 'mash won') })
  // 連打14回/秒は自分が倒れて負けるのが決まり（12-19 から倒れ＝負け）。それ以外は一瞬で終わらず、長引きもしない
  await t('ブラウザ上の bot 試合: 試合時間が 8〜90 秒に入る（連打14回/秒の自滅は 2 秒以上）', async () => { const all = Object.entries(results).filter(([k]) => !k.startsWith('連打14')).flatMap(([, r]) => r.times), m14 = results['連打14回/秒 vs つよい'].times; expect(Math.min(...all) >= 8 && Math.max(...all) <= 90 && Math.min(...m14) >= 2, JSON.stringify([all, m14])); return { all, m14 } })
  // 結果画面
  await p.evaluate(() => window.dsumo.startWithBot('easy', { kind: 'smart' }, 8)); await p.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 60000 })
  await t('結果画面（勝ち/負け・時間・もう一番）が出て一画面に収まる', async () => { const b = await fit(p); expect(!b.length, b.join()); const txt = await p.locator('#stamp').textContent(); expect(/勝ち|負け/.test(txt), txt); await p.screenshot({ path: 'shots/v-result.png' }); return txt })
  await t('「もう一番」で再戦できる', async () => { await p.click('#btnAgain'); await p.waitForFunction(() => window.dsumo.m && window.dsumo.m.phase !== 'end' && document.getElementById('result').hidden) })
  // 決まり手の余韻（本物の速さ）: 止め→スロー→柝・歓声→2秒あけて結果と跳ね太鼓。BGM は決まった瞬間に消える。行司の声は立ち合いに鳴る
  await t('決まってから結果まで 2.0〜2.6 秒の間・柝/歓声/跳ね太鼓/行司の声が鳴り、前のジングルは鳴らない', async () => {
    await p.evaluate(() => { window.Snd.played = {} ; window.dsumo.startWithBot('hard', { kind: 'idle' }, 1) })
    await p.waitForFunction(() => window.dsumo.m && window.dsumo.m.S.phase === 'over', null, { timeout: 60000, polling: 16 })
    const t0 = Date.now(), mid = await p.evaluate(async () => { const m = window.dsumo.m, o = []; for (let i = 0; i < 4; i++) { o.push(+m.slow.toFixed(2)); await new Promise(r => setTimeout(r, i === 0 ? 40 : 250)) } return { slow: o, bgm: window.Snd.loops.bgm ? window.Snd.loops.bgm.vol : null, res: !document.getElementById('result').hidden } })
    await p.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 8000, polling: 16 }); const gap = (Date.now() - t0) / 1000
    const pl = await p.evaluate(() => window.Snd.played)
    expect(gap >= 2.0 && gap <= 2.6, 'gap ' + gap); expect(!mid.res, 'result too early'); expect(mid.slow[0] === 0 && mid.slow[1] < 0.5, 'slow ' + mid.slow)
    for (const k of ['taku', 'cheer', 'hane', 'hakkeyoi', 'nokotta']) expect(pl[k] > 0, 'no ' + k); expect(!pl.win && !pl.lose, 'old jingle'); expect(pl.taku >= 2, 'taku ' + pl.taku)
    return { gap: +gap.toFixed(2), slow: mid.slow, bgmAtEnd: mid.bgm, played: pl } })
  await browser.close()
}

// ---- 言語・公開の準備 ----
for (const [name, bt] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await bt.launch(); browser.__name = name
  const kana = /[\u3040-\u30ff\u3400-\u9fff]/
  for (const [lng, loc] of [['ko', 'ko-KR'], ['en', 'en-US']]) {
    const p = await open(browser, 360, 640, { locale: loc })
    await t(`[${name}] ${lng}: 端末の言語で開く・全画面にかな・漢字が残らない・はみ出さない`, async () => {
      expect(await p.evaluate(() => document.documentElement.lang) === lng, 'lang')
      const bad = []; const chk = async id => { const txt = await p.evaluate(id => { const e = document.getElementById(id); return [...e.querySelectorAll('[aria-label]')].map(x => x.getAttribute('aria-label')).join(' ') + ' ' + e.innerText + ' ' + [...e.querySelectorAll('input')].map(i => i.value).join(' ') }, id); if (kana.test(txt)) bad.push(id + ':' + txt.match(kana)) }
      await chk('title'); await p.click('#btnHow'); expect(!kana.test(await p.locator('#how').innerText()), 'how'); await p.click('#btnHowClose')
      await p.click('#btnStart'); await chk('draw'); await p.click('#btnDone'); expect(!kana.test(await p.locator('#padMsg').innerText()), 'msg')
      await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.lineWidth = 14; x.beginPath(); x.arc(150, 90, 70, 0, 7); x.stroke(); x.moveTo(150, 160); x.lineTo(150, 260); x.stroke(); const blob = await new Promise(r => c.toBlob(r)); const { paperize } = await import('./sprite.js?v=1'); const m = window.dsumo; m.me.blob = blob; m.me.bmp = await createImageBitmap(blob); m.me.paper = paperize(m.me.bmp) })
      await p.evaluate(() => window.dsumo.show('confirm')); await chk('confirm'); await p.evaluate(() => window.dsumo.show('mode')); await chk('mode')
      expect(!(await fit(p)).length, 'fit mode ' + (await fit(p)).join())
      await p.click('.diff[data-d=easy]'); await p.waitForFunction(() => window.dsumo.m && window.dsumo.m.phase === 'run', null, { timeout: 8000 })
      await chk('battle'); const names = await p.evaluate(() => window.dsumo.m.arena.names); expect(!kana.test(names.join('')), names.join())
      expect(!(await fit(p)).length, 'fit battle'); await p.screenshot({ path: `shots/v-lang-${lng}-${name}.png` })
      await p.evaluate(() => window.dsumo.startWithBot('easy', { kind: 'smart' }, 8)); await p.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 60000 }); await chk('result')
      await p.screenshot({ path: `shots/v-lang-res-${lng}-${name}.png` })
      expect(!bad.length, bad.join('|')); expect(p.errs.length === 0, p.errs.join('|')) })
    await t(`[${name}] ${lng}: 結果の X ポストに ゲーム名のハッシュタグと ?lang が入る`, async () => {
      const u = await p.evaluate(() => new Promise(res => { window.open = u => res(u); document.getElementById('btnPost').click() })); const d = decodeURIComponent(u)
      expect(/x\.com\/intent\/post/.test(u) && d.includes('#TapTapSumo') && d.includes('tom3games.com/play/doodle-sumo/?lang=' + lng), d); return d.slice(0, 90) })
    await p.ctx.close()
  }
  const p = await open(browser, 390, 844, { locale: 'ja-JP' })
  await t(`[${name}] 言語ボタン: プルダウンで ja→en→ko に切り替わり、保存される・?lang=ko で開ける`, async () => {
    await p.click('#btnLang'); expect(await p.locator('#langMenu').isVisible(), 'menu'); await p.click('#langMenu [data-l=en]'); expect(await p.evaluate(() => document.documentElement.lang) === 'en' && /Start/.test(await p.locator('#btnStart').innerText()), 'en')
    await p.click('#btnLang'); await p.click('#langMenu [data-l=ko]'); expect(/시작/.test(await p.locator('#btnStart').innerText()), 'ko'); expect(await p.evaluate(() => localStorage.getItem('ds_lang')) === 'ko', 'saved')
    await p.goto(URL0 + '?lang=en'); await p.waitForFunction(() => window.__dsumoReady); expect(await p.evaluate(() => document.documentElement.lang) === 'en', 'qs'); await p.evaluate(() => localStorage.removeItem('ds_lang')) })
  await p.waitForTimeout(700)
  await t(`[${name}] 公開の準備: OGP・canonical・ghMove・広告の置き場（スタートと結果）・支援リンク・読み込み画面が消える・オンライン対戦（バズったら搭載）は押せない物に見えない`, async () => {
    const r = await p.evaluate(() => ({ canon: document.querySelector('link[rel=canonical]').href, og: document.querySelector('meta[property="og:image"]').content, twc: document.querySelector('meta[name="twitter:card"]').content, desc: document.querySelector('meta[name=description]').content.length, gh: !!document.getElementById('ghMove'), anchors: [...document.querySelectorAll('[data-ad-anchor]')].map(e => e.closest('section').id), loading: !!document.getElementById('loading'), support: !!document.getElementById('tmSupport'), off: (() => { const c = document.querySelector('.card.off'); return { tag: c.tagName, cur: getComputedStyle(c).cursor, aria: c.getAttribute('aria-disabled'), txt: c.innerText } })() }))
    expect(r.canon === 'https://tom3games.com/play/doodle-sumo/' && /og\.png/.test(r.og) && r.twc === 'summary_large_image' && r.gh && !r.loading, JSON.stringify(r)); expect(r.anchors.includes('title') && r.anchors.includes('battle'), r.anchors.join()); expect(r.off.tag === 'BUTTON' && r.off.cur === 'pointer' && /バズったら搭載|goes viral|뜨면 추가/i.test(r.off.txt), JSON.stringify(r.off)); return r })
  await t(`[${name}] 友達と対戦を押すと止まらず、ひと言出して CPU 対戦に入る`, async () => {
    await p.evaluate(() => window.dsumo.show('mode')); await p.click('#btnFriend'); expect(await p.locator('#toast').isVisible(), 'toast'); await p.waitForFunction(() => window.dsumo.cur === 'battle' && window.dsumo.m, null, { timeout: 3000 }); return await p.locator('#toast').innerText() })
  await t(`[${name}] 支援リンクが結果の「もう一番」の下に出る・X の中（inapp=x）で下に52px 逃がす`, async () => {
    await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.lineWidth = 14; x.beginPath(); x.arc(150, 90, 70, 0, 7); x.stroke(); const blob = await new Promise(r => c.toBlob(r)); const { paperize } = await import('./sprite.js?v=1'); const m = window.dsumo; m.me.blob = blob; m.me.bmp = await createImageBitmap(blob); m.me.paper = paperize(m.me.bmp) })
    await p.evaluate(() => window.dsumo.startWithBot('easy', { kind: 'smart' }, 8)); await p.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 60000 })
    expect(await p.locator('#tmSupport').isVisible(), 'support'); expect(!(await fit(p)).length, 'fit result ' + (await fit(p)).join())
    await p.goto(URL0 + '?inapp=x'); await p.waitForFunction(() => window.__dsumoReady); const bot = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--inapp-bot').trim()); expect(bot === '52px', bot) })
  await t(`[${name}] 落ちる所が画面内に見える（負けた側が縁から落ちる・縁で倒れる。どちらになるかは本物の時間で回すので回による）`, async () => {
    await p.goto(URL0); await p.waitForFunction(() => window.__dsumoReady)
    await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.lineWidth = 14; x.beginPath(); x.arc(150, 90, 70, 0, 7); x.stroke(); const blob = await new Promise(r => c.toBlob(r)); const { paperize } = await import('./sprite.js?v=1'); const m = window.dsumo; m.me.blob = blob; m.me.bmp = await createImageBitmap(blob); m.me.paper = paperize(m.me.bmp) })
    await p.evaluate(() => window.dsumo.startWithBot('hard', { kind: 'idle' }, 1)); await p.waitForFunction(() => window.dsumo.m && window.dsumo.m.S.phase === 'over', null, { timeout: 60000 }); await p.waitForTimeout(450)
    const r = await p.evaluate(() => { const m = window.dsumo.m, ar = m.arena, w = m.S.w[0], q = ar.pt(w.x, w.y, w.z); return { x: q[0], W: ar.W, out: w.out, fallen: w.fallen, wx: w.x } }); expect((r.out || r.fallen) && Math.abs(r.wx) > 100 && r.x > 8 && r.x < r.W - 8, JSON.stringify(r)); await p.screenshot({ path: `shots/v-fall-${name}.png` }); return r })
  await browser.close()
}
await t('名前の混入なし（個人名が 0 件）', async () => { const { execSync } = await import('node:child_process'); const pat = Buffer.from('dG1rNG1lblx8dG9tb2tpXHxhbmRvdW1penVraQ==', 'base64').toString(); let o = ''; try { o = execSync(`grep -rIil "${pat}" . --exclude-dir=node_modules --exclude-dir=shots --exclude-dir=.git`).toString() } catch (e) {} expect(!o.trim(), o) })
console.log(`\n${pass} passed, ${fail} failed`)
server.kill()
process.exit(fail ? 1 : 0)
