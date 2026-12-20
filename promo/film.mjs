import '../mute-auto.mjs'   // ブラウザでは音を出さない。音は記録して後から重ねる
// X 用の縦動画（1080x1920・30fps）。node promo/film.mjs  （PROBE=1 で撮らずに勝ち負けだけ見る・SEED で乱数の種）
// 半分に折った紙に力士の半身を描く（途中から早送り）→ 切って開くと左右対称の力士 → 対戦相手の画面で「オンライン対戦 バズったら搭載」を指さす
// → ふつうの CPU とトントン → 結果 → 題名の一枚。字幕は結果の予告1つ
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve, open, Recorder, mix, encode, inspect, stills } from '../../_shared/promo-film.mjs'
import { TAP_HAND_INIT } from '../../_shared/tap-hand.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = new URL('..', import.meta.url).pathname
const SEED = +(process.env.SEED || 1), PROBE = !!process.env.PROBE
const TMP = process.env.FRAMES || join(tmpdir(), 'dsumo-frames-' + Date.now()); mkdirSync(TMP, { recursive: true })
const OUT_DIR = join(homedir(), 'Desktop/バカゲー動画'); mkdirSync(OUT_DIR, { recursive: true })
const OUT = join(OUT_DIR, 'doodle-sumo-x-1080x1920.mp4')
const srv = await serve(ROOT, {})
const { b, p, errs } = await open({ chromium, port: srv.port, path: '/?lang=ja', ready: '__dsumoReady' })
await p.context().addInitScript(TAP_HAND_INIT)
await p.reload(); await p.waitForFunction(() => window.__dsumoReady, null, { timeout: 60000 }); await p.waitForTimeout(1200)
await p.evaluate(seed => {
  const F = window.__film
  // 乱数の種を変える（対戦の結果を選ぶため）
  { let q = (987654321 + seed * 7919) | 0; Math.random = () => { q ^= q << 13; q ^= q >>> 17; q ^= q << 5; return (q >>> 0) / 4294967296 } }
  const st = document.createElement('style')
  st.textContent = `#tmSupport,[id*=upport],ins,iframe,#finger,[data-ad-slot],.tm-ad{display:none!important}
  #__cap{position:fixed;left:0;right:0;top:4px;z-index:60;text-align:center;font:900 26px/1.45 var(--serif),"Hiragino Mincho ProN",serif;color:#fff;-webkit-text-stroke:7px #1d1410;paint-order:stroke fill;pointer-events:none;white-space:nowrap;letter-spacing:.04em}
  #__dom{position:fixed;left:0;right:0;bottom:120px;z-index:60;text-align:center;font:800 22px/1 var(--sans),sans-serif;color:#fff;-webkit-text-stroke:6px #1d1410;paint-order:stroke fill;pointer-events:none;opacity:0}`
  document.head.appendChild(st)
  F.hookSnd(); F.on()
  Snd.init(); dsumo.show('draw')
  const cap = document.createElement('div'); cap.id = '__cap'; cap.innerHTML = '半分に折った紙に描いた絵で<br>相撲をとった結果'; document.body.appendChild(cap)
  const dom = document.createElement('div'); dom.id = '__dom'; dom.textContent = 'tom3games.com'; document.body.appendChild(dom)
  const $ = id => document.getElementById(id)
  const pe = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, isPrimary: true, pointerType: 'touch', bubbles: true, cancelable: true }))
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
  const tapEl = el => { if (!el) return; const c = center(el); __hand.tap(c.x, c.y); el.click() }
  const Q = []; F.speed = 1
  const wait = n => Q.push(k => k >= n)
  const until = fn => Q.push(() => fn())
  const doo = fn => Q.push(() => { fn(); return true })
  const speed = v => doo(() => { F.speed = v })
  // 紙の上の線（x: 折り目 0 → 右の端 1・y: 上 0 → 下 1）を n コマでなぞる
  const stroke = (pts, n0) => { let r, seg, tot, n; Q.push(k => {
    const cv = $('pad')
    if (k === 0) { r = cv.getBoundingClientRect(); seg = []; tot = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot((pts[i][0] - pts[i - 1][0]) * r.width, (pts[i][1] - pts[i - 1][1]) * r.height); seg.push(d); tot += d } n = n0 || Math.max(6, Math.round(tot / 14)) }
    const at = u => { let d = u * tot; for (let i = 0; i < seg.length; i++) { if (d <= seg[i] || i === seg.length - 1) { const e = seg[i] ? Math.min(1, d / seg[i]) : 1, a = pts[i], c = pts[i + 1]; return [r.left + (a[0] + (c[0] - a[0]) * e) * r.width, r.top + (a[1] + (c[1] - a[1]) * e) * r.height] } d -= seg[i] } }
    const [x, y] = at(Math.min(1, k / n))
    if (k === 0) { pe(cv, 'pointerdown', x, y); __hand.move(x, y); return false }
    pe(cv, 'pointermove', x, y); __hand.move(x, y)
    if (k >= n) { pe(cv, 'pointerup', x, y); return true }
    return false }) }
  const color = i => doo(() => tapEl(document.querySelectorAll('#colors .sw')[i]))
  const width = i => doo(() => tapEl(document.querySelector(`.wbtn[data-w="${i}"]`)))
  const hideHand = () => doo(() => __hand.hide())

  // 1 描く（最初の3本は人の速さ・あとは4倍速）
  wait(4)
  stroke([[0, 0.17], [0.2, 0.17], [0.34, 0.24], [0.36, 0.32], [0.28, 0.39], [0, 0.4]])                       // 頭
  wait(3)
  stroke([[0, 0.4], [0.3, 0.42], [0.62, 0.5], [0.8, 0.62], [0.78, 0.74], [0.55, 0.81], [0, 0.82]])               // 大きなおなか
  wait(3)
  stroke([[0.55, 0.49], [0.8, 0.44], [0.92, 0.34], [0.86, 0.29]])                                              // 上げた腕
  speed(4); wait(2)
  stroke([[0, 0.06], [0.08, 0.05], [0.12, 0.1], [0.08, 0.15], [0, 0.17]])                                       // まげ
  stroke([[0.4, 0.8], [0.5, 0.92], [0.7, 0.95]])                                                               // 脚
  stroke([[0.1, 0.24], [0.2, 0.22]])                                                                           // まゆ
  stroke([[0.13, 0.28], [0.15, 0.28]])                                                                         // 目
  stroke([[0, 0.34], [0.08, 0.33]])                                                                            // 口
  stroke([[0, 0.6], [0.05, 0.62]])                                                                             // へそ
  color(1); width(2)
  stroke([[0, 0.71], [0.74, 0.71]]); stroke([[0, 0.75], [0.7, 0.76]])                                          // まわし
  color(6); stroke([[0.24, 0.32], [0.26, 0.32]])                                                               // ほっぺ
  speed(1); wait(6); hideHand(); wait(4)
  doo(() => { const c = $('__cap'); c.style.transition = 'opacity .3s'; c.style.opacity = '0' })
  // 2 完成 → 切って開く（等速）
  doo(() => tapEl($('btnDone'))); wait(4); hideHand()
  until(() => dsumo.cur === 'confirm'); doo(() => { $('nameIn').value = 'ぺら山' }); wait(100)
  doo(() => tapEl($('btnGo'))); wait(6); hideHand()
  // 3 対戦相手の画面: オンライン対戦の札を指さしてから、ふつうの CPU
  until(() => dsumo.cur === 'mode'); wait(10)
  doo(() => { const r = $('btnFriend').querySelector('.soon').getBoundingClientRect(); __hand.move(r.left + r.width * 0.5, r.bottom + 5) }); wait(40); hideHand(); wait(5)
  doo(() => tapEl(document.querySelector('.diff[data-d=normal]'))); wait(6); hideHand()
  // 4 対戦。数える所は2倍速。崩れが小さい間だけ速く押す
  until(() => dsumo.m); speed(2); until(() => dsumo.m.phase === 'run'); speed(1)
  Q.push(k => {
    const m = dsumo.m; if (!m || m.phase !== 'run') { __hand.hide(); return !!m && m.phase === 'end' }
    const w = m.S.w[0]
    const gap = (w.wob || 0) < 0.2 ? 3 : (w.wob || 0) < 0.5 ? 4 : 5
    if (k === 0) F.nt = 0
    if (k >= F.nt) { F.nt = k + gap; const bt = $('btnTap'), c = center(bt), j = (k * 37 % 11) - 5; __hand.tap(c.x + j * 6, c.y + (k * 13 % 7) * 4 - 10); pe(bt, 'pointerdown', c.x, c.y); pe(bt, 'pointerup', c.x, c.y) }
    if (k > 30 * 4) F.speed = 4
    return false
  })
  speed(1)
  until(() => !$('result').hidden); doo(() => { F.res = { win: dsumo.m.S.winner === 0, how: dsumo.m.S.how, sec: dsumo.m.S.endTick / 60 } }); wait(80)
  // 5 題名の一枚
  doo(() => { dsumo.show('title'); $('__dom').style.transition = 'opacity .4s'; $('__dom').style.opacity = '1' }); wait(75)
  F.Q = Q; F.qi = 0; F.qk = 0
  F.tick = () => { const s = Q[F.qi]; if (!s) return true; F.cur = s; if (s(F.qk)) { F.qi++; F.qk = 0 } else F.qk++; return false }
}, SEED)
for (let i = 0; i < 4; i++) await p.evaluate(() => window.__film.adv())
if (PROBE) {
  // 撮らずに進める（コマ数は撮った時と同じ数え方）
  let n = 0, done = false
  for (; n < 30 * 120 && !done; n++) done = await p.evaluate(() => { const F = window.__film; let d = F.tick(); for (let i = 1; i < F.speed && !d; i++) { F.adv(1000 / 30); d = F.tick() } F.adv(1000 / 30); F.f++; return d })
  console.log('SEED', SEED, JSON.stringify({ res: await p.evaluate(() => window.__film.res), sec: (n / 30).toFixed(1) }), errs.slice(0, 3))
  await b.close(); srv.close(); process.exit(0)
}
const rec = new Recorder(p, TMP)
await rec.run(F => { let done = F.tick(); for (let i = 1; i < F.speed && !done; i++) { F.adv(1000 / 30); done = F.tick() } return done }, { max: 30 * 70 })
const { recs, gains, res } = await p.evaluate(() => ({ recs: __film.rec, gains: __film.gains, res: __film.res }))
console.log(JSON.stringify({ sec: rec.sec, errs, res }))
await b.close(); srv.close()
const wav = join(TMP, 'a.wav')
mix({ rec: recs, gains, dur: rec.sec, root: ROOT, out: wav })
encode({ frames: TMP, wav, out: OUT, crf: 19 })
stills(OUT, Array.from({ length: Math.floor(rec.sec / 2) }, (_, i) => i * 2 + 0.3), join(TMP, 's'))
console.log(JSON.stringify(inspect(OUT)))
console.log('stills', TMP)
