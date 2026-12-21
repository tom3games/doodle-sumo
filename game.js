import { createMatch, step, P, DT } from './sim.js?v=14'
import { makeBot, botTap } from './bots.js?v=8'
import { Pad, COLORS, WIDTHS } from './pad.js?v=9'
import { Arena, drawPaperDoll, halvesOf, drawHalf } from './arena.js?v=14'
import { paperize, makeDoodle, DOODLES, shapeOf } from './sprite.js?v=14'
import * as store from './store.js?v=8'
import { t, lang, setLang, apply as applyLang, onLang } from './i18n.js?v=15'

const $ = id => document.getElementById(id)
const Snd = window.Snd
Snd.def({
  tap: ['snd/tap1.mp3', 'snd/tap2.mp3', 'snd/tap3.mp3'], bump: ['snd/bump1.mp3', 'snd/bump2.mp3'], fall: ['snd/fall1.mp3', 'snd/fall2.mp3'],
  paper: ['snd/paper1.mp3', 'snd/paper2.mp3', 'snd/paper3.mp3'],
  taku: 'snd/taku.mp3', hane: 'snd/hane.mp3', cheer: 'snd/cheer.mp3', hakkeyoi: 'snd/v_hakkeyoi.mp3', nokotta: 'snd/v_nokotta.mp3',
})
// BGM は大相撲の一番太鼓（実演の録音）。画面ごとに音量だけ変える。決まった瞬間は消して、拍子木と歓声・跳ね太鼓を聞かせる
const BGM = 'snd/bgm_taiko.mp3', BGV = { title: 0.3, draw: 0.14, confirm: 0.26, mode: 0.26, battle: 0.12 }
function bgm(v = BGV[cur]) { if (!Snd.ctx) return; if (!Snd.loops.bgm) Snd.loop('bgm', BGM, v, 1.2); else Snd.vol('bgm', v, 0.6) }
function sndOn() { Snd.init(); bgm() }
let haneS = null
function stopHane() { const h = haneS; haneS = null; if (!h || !Snd.ctx) return; try { const t = Snd.ctx.currentTime; h._g.gain.cancelScheduledValues(t); h._g.gain.setValueAtTime(h._g.gain.value, t); h._g.gain.linearRampToValueAtTime(0.0001, t + 0.4); h.stop(t + 0.45) } catch (e) {} }
for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => { if (!Snd.ctx) sndOn() }, { once: true, capture: true })
Snd.muted = !!store.pref.get('mute', false)
let lastSfx = {}
function sfx(name, o = {}) { const t = performance.now(), gap = o.gap || 0; if (gap && lastSfx[name] && t - lastSfx[name] < gap) return; lastSfx[name] = t; Snd.play(name, o) }

// ---------- 名前 ----------
const NG = /(死ね|しね|殺す|ころす|ちんこ|ちんぽ|まんこ|セックス|キチガイ|きちがい|ガイジ|시발|씨발|병신|좆|fuck|shit|bitch|nigg|cunt|dick|porn|sex)/i
export function cleanName(s) {
  s = String(s || '').normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u206f\ufeff<>&"'`\\]/g, '').trim()
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(s)].map(x => x.segment) : [...s]
  const g = seg.slice(0, 5).join('')
  if (!g || NG.test(g) || NG.test(s)) return t('nobody')
  return g
}

// ---------- 画面 ----------
const screens = ['title', 'draw', 'confirm', 'mode', 'battle']
let cur = 'title'
function show(id) {
  cur = id
  for (const s of screens) $(s).hidden = s !== id
  if (id === 'draw') requestAnimationFrame(fitPad)
  if (id === 'confirm') requestAnimationFrame(drawPreview)
  if (id === 'title') startDemo(); else stopDemo()
  if (id !== 'battle') stopBattle()
  stopHane(); bgm()
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) show(b.dataset.go) })

// ---------- 保存された力士 ----------
const me = { name: t('nobody'), blob: null, paper: null, bmp: null }
async function setMe(blob, name) {
  me.blob = blob; me.name = name; me.bmp = await createImageBitmap(blob); me.paper = paperize(me.bmp)
}
async function loadSaved() {
  const v = await store.get('wrestler')
  if (v && v.png) { try { await setMe(new Blob([v.png], { type: 'image/png' }), cleanName(v.name)) } catch (e) {} }
}

// ---------- お絵描き ----------
const pad = new Pad($('pad'), () => { syncTools(); if (!$('padMsg').hidden) $('padMsg').hidden = true })
const colorsEl = $('colors')
COLORS.forEach((c, i) => { const b = document.createElement('button'); b.className = 'sw' + (i === 0 ? ' on' : ''); b.style.setProperty('--c', c); b.setAttribute('aria-label', t('color') + (i + 1)); b.onclick = () => { pad.color = c; setTool('pen'); colorsEl.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === b)) }; colorsEl.appendChild(b) })
function setTool(t) { pad.tool = t; $('tPen').classList.toggle('on', t === 'pen'); $('tEra').classList.toggle('on', t === 'eraser') }
$('tPen').onclick = () => setTool('pen'); $('tEra').onclick = () => setTool('eraser')
document.querySelectorAll('.wbtn').forEach(b => b.onclick = () => { pad.w = WIDTHS[+b.dataset.w]; document.querySelectorAll('.wbtn').forEach(x => x.classList.toggle('on', x === b)) })
$('tUndo').onclick = () => pad.undo(); $('tRedo').onclick = () => pad.redo(); $('tClear').onclick = () => pad.clear()
function syncTools() { $('tUndo').disabled = !pad.canUndo(); $('tRedo').disabled = !pad.canRedo() }
syncTools()
function fitPad() {
  const box = $('padBox'), cs = getComputedStyle(box), w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
  // 紙は半分に折ってある: 見える紙は幅 s/2・高さ s（縦長）
  const s = Math.max(160, Math.floor(Math.min((w - 56) * 2, h, 640))); const cv = $('pad')
  if (cv.style.height !== s + 'px') { cv.style.width = s / 2 + 'px'; cv.style.height = s + 'px' }
}
new ResizeObserver(() => requestAnimationFrame(fitPad)).observe($('padBox'))
$('btnDone').onclick = async () => {
  const r = await pad.finish()
  if (!r.ok) { const m = $('padMsg'); m.textContent = r.m && r.m.ink === 0 ? t('padNone') : r.why === 'big' ? t('padBig') : t('padSmall'); m.hidden = false; return }
  sfx('paper', { vol: 0.8 })
  pending = { blob: r.blob }
  show('confirm')
}
let pending = null
// ---------- 力士の確認 ----------
// 確認画面: 半分に折った紙（見えるのは右半分・左の端が折り目）を、はさみで切り抜く → 紙くずが落ちる → 裏に畳まれていた左半分がパタンと開いて左右対称の力士になる → 折り目で山折りにして V の字に立つ。1回だけ動く
function outlineOf(spr) {
  if (spr.outline) return spr.outline
  const w = spr.cv.width, h = spr.cv.height, c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d'), t = document.createElement('canvas'); t.width = w; t.height = h
  const tx = t.getContext('2d'); tx.drawImage(spr.cv, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#5a4a36'; tx.fillRect(0, 0, w, h)
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; x.drawImage(t, Math.cos(a) * 3, Math.sin(a) * 3) }
  x.globalCompositeOperation = 'destination-out'; x.drawImage(spr.cv, 0, 0)
  return spr.outline = c
}
async function drawPreview() {
  if (!pending) return
  const bmp = await createImageBitmap(pending.blob); const spr = paperize(bmp), sh = shapeOf(spr), D = sh.draw
  const cv = $('prevCv'), r = cv.getBoundingClientRect(), dpr = Math.min(2.5, devicePixelRatio || 1)
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr)
  const c = cv.getContext('2d'), W = r.width, H = r.height, ky = 0.45
  // 物理の単位 → 画面。紙（折った台紙）ごと入る大きさ
  // 台紙は折り目（絵の幅の真ん中）を中心に左右同じ幅
  const cardW = spr.cv.width * D.k + 16, cardH = sh.h + 22
  const s = Math.min(W * 0.78 / cardW, H * 0.6 / cardH), fy = H * 0.5 + sh.h * s * 0.45
  const k = D.k * s, crx = (spr.cv.width / 2 - D.axis) * k, fx = W / 2 - crx
  const cutL = crx - cardW / 2 * s, cutT = -(sh.h + 0) * s, cw = cardW * s, ch = cardH * s
  const ox = -D.axis * k, oy = -(D.y1 + 1) * k, dw = spr.cv.width * k, dh = spr.cv.height * k
  // 左右に折った紙: 左の面は明るく、右の面は少し奥へ向いて暗い。真ん中に縦の折り目
  // 折った紙（右半分だけ）。左の端が折り目で、折り目のそばは少し陰る
  const sheet = (x, L, T, w, h) => {
    const g = x.createLinearGradient(L + w / 2, 0, L + w, 0); g.addColorStop(0, '#ddd0b0'); g.addColorStop(0.2, '#efe5cf'); g.addColorStop(1, '#f4ecd9')
    x.fillStyle = g; x.fillRect(L + w / 2, T, w / 2, h)
    x.fillStyle = 'rgba(255,252,240,0.85)'; x.fillRect(L + w / 2, T, 1.5, h)
  }
  const H2 = halvesOf(spr)
  const t0 = performance.now(), id = (drawPreview.id = (drawPreview.id || 0) + 1)
  let sCut = 0, sOpen = 0
  // 台紙を切った残り（絵の形をくり抜いた紙）。落ちていく
  const scrap = document.createElement('canvas'); scrap.width = Math.ceil(cw * dpr); scrap.height = Math.ceil(ch * dpr)
  { const x = scrap.getContext('2d'); x.scale(dpr, dpr); sheet(x, 0, 0, cw, ch); x.globalCompositeOperation = 'destination-out'; x.drawImage(spr.cv, ox - cutL, oy - cutT, dw, dh) }
  const ease = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
  let sUnf = 0
  const tick = () => {
    if (id !== drawPreview.id || cur !== 'confirm') return
    const t = (performance.now() - t0) / 1000
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H)
    // 置き台の明かり
    const g = c.createRadialGradient(fx, fy, 4, fx, fy, W * 0.42); g.addColorStop(0, 'rgba(204,159,102,0.5)'); g.addColorStop(1, 'rgba(204,159,102,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(fx, fy, W * 0.42, W * 0.42 * ky, 0, 0, 7); c.fill()
    const cutK = Math.max(0, Math.min(1, (t - 0.45) / 0.8))     // はさみが一周する
    const fall = Math.max(0, Math.min(1, (t - 1.3) / 0.45))     // 切りくずが落ちる
    const unf = Math.max(0, Math.min(1, (t - 1.8) / 0.6))       // 裏に畳まれた左半分が開く
    const ok = Math.max(0, Math.min(1, (t - 2.55) / 0.3)), open = ok < 1 ? Math.max(0, Math.sin(ok * Math.PI / 2) * 1.25 - 0.25 * ok * ok * ok) : 1
    // 影
    c.fillStyle = `rgba(50,30,10,${0.18 + 0.18 * open})`; c.beginPath(); c.ellipse(fx + 2, fy - 6 * ky * s * open, Math.max(sh.base, 10) * s * 1.4, (3 + 8 * open) * ky * s, 0, 0, 7); c.fill()
    c.save(); c.translate(fx, fy)
    if (fall < 1) {
      // 左右に二つ折りして開いた台紙: 真ん中の縦の折り目・右の面は少し暗い
      c.save(); c.globalAlpha = 1 - fall; c.translate(0, fall * fall * 60)
      if (cutK < 1) {
        sheet(c, cutL, cutT, cw, ch)
      } else {
        c.drawImage(scrap, cutL, cutT, cw, ch)
      }
      c.restore()
    }
    if (ok > 0) drawPaperDoll(c, spr, s, open, ky, true)
    else if (fall >= 1) {
      // 左半分は折り目を軸に、裏（PI）から平ら（0）へ開く。開く間はずっと右半分より奥
      const aL = Math.PI * (1 - ease(unf)), sd = Math.sin(aL)
      drawHalf(c, H2, -1, aL, crx, oy, k, ky, 0.25 * sd)
      drawHalf(c, H2, 1, 0, crx, oy, k, ky, 0)
    } else {
      // 折ったままの紙: 見えるのは右半分の絵だけ
      c.save(); c.beginPath(); c.rect(crx, -H * 2, W * 2, H * 4); c.clip()
      c.drawImage(spr.cv, ox, oy, dw, dh)
      // 切り取り線: 中心から一周するように見せる
      if (cutK > 0 && cutK < 1) {
        c.save(); c.beginPath(); c.moveTo(0, -sh.h * s / 2); c.arc(0, -sh.h * s / 2, Math.max(cw, ch), -Math.PI / 2, -Math.PI / 2 + cutK * Math.PI * 2); c.closePath(); c.clip()
        c.drawImage(outlineOf(spr), ox, oy, dw, dh); c.restore()
        // はさみ（刃の先が切り取り線の上を回る）
        const a = -Math.PI / 2 + cutK * Math.PI * 2, rr = Math.max(cardW, sh.h) * s * 0.42
        const hx = Math.cos(a) * rr, hy = -sh.h * s / 2 + Math.sin(a) * rr * (sh.h / Math.max(cardW, sh.h) + 0.2)
        c.save(); c.translate(hx, hy); c.rotate(a + Math.PI / 2); c.scale(1.8, 1.8); c.strokeStyle = '#3a3a40'; c.lineWidth = 2.5; c.fillStyle = '#c8332b'
        const op = Math.abs(Math.sin(t * 22)) * 0.35
        for (const sg of [-1, 1]) { c.save(); c.rotate(sg * op); c.beginPath(); c.moveTo(0, 0); c.lineTo(sg * 3, -22); c.lineTo(0, -24); c.closePath(); c.fillStyle = '#c9cdd4'; c.fill(); c.stroke(); c.beginPath(); c.ellipse(sg * 6, 9, 5, 7, 0, 0, 7); c.fillStyle = '#c8332b'; c.fill(); c.restore() }
        c.restore()
      }
      c.restore()
    }
    c.restore()
    if (unf > 0 && !sUnf) { sUnf = 1; sfx('paper', { vol: 0.8, rate: 0.9 }) }
    if (cutK > 0 && !sCut) { sCut = 1; sfx('paper', { vol: 0.5, rate: 1.4 }) }
    if (ok > 0 && !sOpen) { sOpen = 1; sfx('paper', { vol: 0.9, rate: 1.2 }) }
    if (t < 3.0) requestAnimationFrame(tick)
  }
  tick()
}
$('btnRedraw').onclick = () => { pad.reset(); show('draw') }
$('nameIn').addEventListener('input', e => { const v = e.target.value; const g = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(v)].map(x => x.segment) : [...v]; if (g.length > 5) e.target.value = g.slice(0, 5).join('') })
$('nameIn').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur() })
$('btnGo').onclick = async () => {
  if (!pending) return
  const name = cleanName($('nameIn').value); $('nameIn').value = name
  await setMe(pending.blob, name)
  // Blob のまま入れると WebKit の一部の環境で保存に失敗するので、バイト列で入れる
  await store.put('wrestler', { png: await pending.blob.arrayBuffer(), name, at: Date.now() })
  show('mode')
}

// ---------- 対戦の土台 ----------
function snap(S) { return { w: S.w.map(w => ({ x: w.x, y: w.y, lean: w.lean, z: w.z, spin: w.spin, wob: w.wob })) } }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const doodleCache = {}
function doodleSprite(id) { return doodleCache[id] || (doodleCache[id] = paperize(makeDoodle(id))) }

const END_WAIT = 2.2   // 決まってから結果を出すまでの秒（余韻）
class Match {
  constructor(arena, o) {
    this.arena = arena; this.o = o; this.seed = (Math.random() * 1e9) | 0; this.S = createMatch(this.seed, [o.spriteA && shapeOf(o.spriteA), o.spriteB && shapeOf(o.spriteB)]); this.prev = snap(this.S)
    this.R = mulberry(this.seed ^ 0x5bd1e995); this.acc = 0; this.t = 0; this.q = 0
    this.bots = [o.botA ? makeBot(o.botA.kind, o.botA.rate) : null, makeBot(o.botB.kind, o.botB.rate)]
    arena.setWrestlers(o.spriteA, o.spriteB, o.names); arena.drop = [60, 60]; arena.open = o.autoStart ? [1, 1] : [0, 0]
    this.phase = o.autoStart ? 'run' : 'intro'; this.pt = 0; this.slow = 1; this.endR = 0; this.pressT = 0; this.nk = 0; this.nkT = 0; this.countShown = -1; this.speed = 1; this.paused = false; this.endT = 0; this.landed = [0, 0]; this.firstTap = false
  }
  tapMe() { if (this.phase === 'run') this.q = Math.min(2, this.q + 1) }
  setPhase(p) { this.phase = p; this.pt = 0; this.o.onPhase && this.o.onPhase(p) }
  frame(dtReal) {
    if (this.paused) return
    // 決まった瞬間の間: 0.12秒止め → 0.3倍のスロー → 0.9〜1.4秒で元の速さへ（勝負の一回だけ。CPU 同士のデモはしない）
    if (this.phase === 'end' && !this.o.silent) { const r = this.endR; this.slow = r < 0.12 ? 0 : r < 0.9 ? 0.3 : Math.min(1, 0.3 + (r - 0.9) / 0.5 * 0.7) }
    let dt = Math.min(0.1, dtReal) * this.speed * this.slow; this.t += dt
    this.arena.update(dtReal)
    this.pt += dt
    if (this.phase === 'intro') { // 登場: 閉じたままの紙が土俵に落ち（〜0.7秒）、着いたらパカッと開いて立つ（〜1.1秒）
      const k = Math.min(1, this.pt / 0.7); this.arena.drop = [60 * (1 - k) * (1 - k), 60 * (1 - k) * (1 - k)]
      const ok = Math.max(0, Math.min(1, (this.pt - 0.72) / 0.3)), op = ok < 1 ? Math.sin(ok * Math.PI / 2) * 1.25 - 0.25 * ok * ok * ok : 1
      this.arena.open = [Math.max(0, op), Math.max(0, op)]
      if (this.pt > 0.1 && !this.sIntro) { this.sIntro = 1; if (!this.o.silent) sfx('paper', { vol: 0.6 }) }
      if (this.pt > 0.72 && this.sIntro === 1) { this.sIntro = 2; this.arena.dohyoWob = 1.4; if (!this.o.silent) sfx('paper', { vol: 0.9, rate: 1.3 }) }
      if (this.pt >= 1.2) { this.arena.drop = [0, 0]; this.arena.open = [1, 1]; this.setPhase('count') }
    } else if (this.phase === 'count') {
      const n = 3 - Math.floor(this.pt); if (n !== this.countShown && n >= 1) { this.countShown = n; this.o.onCount && this.o.onCount(String(n)) }
      // 柝（チョン）→ 行司「はっけよーい」→ 立ち合いで「のこった」
      if (!this.o.silent) {
        if (this.pt > 0.05 && !this.sTaku) { this.sTaku = 1; sfx('taku', { vol: 0.85, jitter: 0.02, room: 0.5 }) }
        if (this.pt > 1.25 && !this.sHk) { this.sHk = 1; sfx('hakkeyoi', { vol: 0.75, jitter: 0, room: 0.25 }) }
      }
      if (this.pt >= 3) { this.o.onCount && this.o.onCount(t('go3')); this.setPhase('run'); if (!this.o.silent) { sfx('nokotta', { vol: 0.75, jitter: 0, room: 0.25 }); this.nkT = this.t } }
    }
    this.acc += dt
    const live = this.phase === 'run' || this.phase === 'end'
    let n = 0
    while (this.acc >= DT && n < 600) {
      this.acc -= DT; n++
      if (!live) continue
      this.prev = snap(this.S)
      let a = false, b = false
      if (this.phase === 'run') {
        if (this.bots[0]) a = botTap(this.bots[0], this.S, 0, this.R); else if (this.q > 0) { a = true; this.q-- }
        b = botTap(this.bots[1], this.S, 1, this.R)
      }
      step(this.S, [a, b])
      this.events()
    }
    this.alpha = this.acc / DT
    // 押し合いが続いたら行司がもう一度「のこった」（1番に2回まで・3秒あける）
    if (this.phase === 'run' && !this.o.silent) { this.pressT = this.S.touch ? this.pressT + dt : 0; if (this.pressT > 0.9 && this.nk < 2 && this.t - this.nkT > 3) { this.nk++; this.nkT = this.t; this.pressT = 0; sfx('nokotta', { vol: 0.6, jitter: 0.03, room: 0.25 }) } }
    if (this.phase === 'run' && this.S.phase === 'over') { this.setPhase('end'); this.endR = 0; this.sEnd = 0; if (!this.o.silent) Snd.vol('bgm', 0, 0.25) }
    if (this.phase === 'end') {
      const r = this.endR += Math.min(0.1, dtReal) * Math.max(1, this.speed)
      if (!this.o.silent) {
        if (r > 0.12 && this.sEnd < 1) { this.sEnd = 1; sfx('taku', { vol: 1, jitter: 0, room: 0.7 }) }
        if (r > 0.45 && this.sEnd < 2) { this.sEnd = 2; sfx('cheer', { vol: this.S.winner === 0 ? 0.7 : 0.45, jitter: 0.02 }) }
      }
      if (r > END_WAIT && !this.ended) { this.ended = true; this.o.onEnd && this.o.onEnd(this.S) }
    }
  }
  events() {
    const S = this.S, ar = this.arena
    ar.press = S.touch && S.phase === 'run' ? 1 : 0
    if (this.o.silent) { S.events.length = 0; return }
    for (const e of S.events) {
      if (e.k === 'tap') { const w = S.w[e.i]; if (e.i === 0 || this.o.sfxAll) sfx('tap', { vol: e.i === 0 ? 0.55 : 0.28, gap: 45, jitter: 0.08 }); if (e.i === 0 && !this.o.noRings) ar.addFx('tap', w.x, w.y); ar.tapHop(e.i); ar.dohyoWob = Math.min(1.6, ar.dohyoWob + 0.5) }
      else if (e.k === 'bump') { sfx('bump', { vol: Math.min(1, 0.3 + e.s / 40), gap: 90 }); ar.shake = Math.min(7, ar.shake + e.s * 0.35); const a = S.w[0], b = S.w[1]; ar.addFx('bump', (a.x + b.x) / 2, (a.y + b.y) / 2, e.s, e.h || 20) }
      else if (e.k === 'fall') { sfx('bump', { vol: 0.5, gap: 100, rate: 0.8 }) }
      else if (e.k === 'out') { sfx('fall', { vol: 0.9 }) }
      else if (e.k === 'down') { sfx('fall', { vol: 0.8, rate: 1.15 }); ar.shake = Math.min(7, ar.shake + 4); ar.addFx('land', S.w[e.i].x, S.w[e.i].y) }
    }
    for (let i = 0; i < 2; i++) { const w = S.w[i]; if (w.out && w.z < -20 && !this.landed[i]) { this.landed[i] = 1; ar.addFx('land', w.x, w.y); ar.shake = 4; sfx('bump', { vol: 0.8, rate: 0.6 }) } }
  }
  draw() {
    const S = this.S, ar = this.arena
    let view = S
    if (this.phase === 'intro' || this.phase === 'count') { // 構え: 小さく揺れる
      const k = Math.sin(this.t * 14); view = { ...S, w: S.w.map((w, i) => ({ ...w, lean: this.phase === 'count' ? 0.05 * Math.sin(this.t * 18 + i * 2) : 0 })) }
    }
    ar.draw(view, this.phase === 'run' || this.phase === 'end' ? this.prev : null, this.phase === 'run' || this.phase === 'end' ? Math.min(1, this.alpha || 0) : 1)
  }
}

// ---------- タイトルのデモ ----------
let demo = null, raf = 0, last = 0
function startDemo() {
  if (!demo) {
    const ar = new Arena($('titleArena')); ar.cxFrac = innerWidth > innerHeight * 1.1 ? 0.68 : 0.5; ar.resize = (o => function () { const wide = innerWidth > innerHeight * 1.1; this.cxFrac = wide ? 0.68 : 0.5; return o.call(this) })(ar.resize); ar.W = 0
    demo = { ar, m: null }
  }
  const mk = () => {
    const ids = [0, 1, 2].sort(() => Math.random() - 0.5)
    const m = new Match(demo.ar, { spriteA: doodleSprite(ids[0]), spriteB: doodleSprite(ids[1]), names: ['', ''], botA: { kind: 'cpu-normal' }, botB: { kind: 'cpu-normal' }, autoStart: true, noRings: true, silent: true })
    m.arena.drop = [0, 0]; demo.m = m; m.wait = 0
  }
  mk(); demo.mk = mk
  loop()
}
function stopDemo() { }
function stopBattle() { if (battle) { battle.stopped = true } battleM = null }
let battle = null, battleM = null

function loop(ts) {
  raf = requestAnimationFrame(loop)
  const now = ts || performance.now(); const dt = last ? (now - last) / 1000 : 0.016; last = now
  if (cur === 'title' && demo) {
    const m = demo.m
    m.frame(dt)
    m.draw()
    if (m.S.phase === 'over') { m.wait += dt; if (m.wait > 1.8) demo.mk() }
  } else if (cur === 'battle' && battleM) {
    battleM.frame(dt); battleM.draw()
  }
}

// ---------- 対戦 ----------
let curDiff = 'normal', cpuInfo = null
for (const b of document.querySelectorAll('.diff')) b.onclick = () => startBattle(b.dataset.d)
function startBattle(diff) {
  curDiff = diff; Snd.init(); show('battle')
  const id = DOODLES[(Math.random() * 3) | 0]; cpuInfo = id
  const arena = battleArena || (battleArena = new Arena($('arena')))
  arena.resize(); arena.fx = []
  const m = new Match(arena, {
    spriteA: me.paper, spriteB: doodleSprite(id.id), names: [me.name, t('c' + id.id)], botB: { kind: 'cpu-' + diff },
    onPhase: p => { $('btnTap').disabled = p !== 'run'; if (p === 'run') { setTimeout(() => { if (battleM === m) $('cd').hidden = true }, 500); if (!store.pref.get('tutor', false)) { $('finger').hidden = false } } },
    onCount: t => { const cd = $('cd'); cd.textContent = t; cd.hidden = false; cd.className = 'cd pop' + (t.length > 1 ? ' go' : ''); cd.style.animation = 'none'; void cd.offsetWidth; cd.style.animation = '' },
    onEnd: S => showResult(S),
  })
  battleM = m; battle = m; $('result').hidden = true; $('cd').hidden = true; $('finger').hidden = true; $('btnTap').disabled = true; $('btnTap').style.visibility = ''
}
let battleArena = null, lastRes = null
function showResult(S) {
  const win = S.winner === 0
  $('stamp').textContent = win ? t('win') : t('lose'); $('stamp').className = 'stamp' + (win ? '' : ' lose')
  lastRes = { win, sec: Math.max(1, Math.round(S.endTick / 60)) }
  // 決まり手: 土俵の外＝押し出し・倒れた＝突き倒し（叩きすぎで自分から倒れたら、それと分かる言葉）
  const L = S.w[1 - S.winner], km = S.how === 'down' ? (L && L.fallBy === 'wob' ? 'kSelf' : 'kDown') : 'kOut'
  lastRes.km = km; $('rtime').textContent = t(km) + '　' + t('bout', lastRes.sec)
  $('result').hidden = false; $('btnTap').style.visibility = 'hidden'
  stopHane(); haneS = Snd.play('hane', win ? { vol: 0.85, jitter: 0 } : { vol: 0.6, rate: 0.94, jitter: 0 })
  { const m = battleM; setTimeout(() => { if (battleM === m && cur === 'battle') Snd.vol('bgm', 0.18, 2.5) }, 5200) }
}
$('btnPost').onclick = () => {
  if (!lastRes) return
  const o = cpuInfo ? t('c' + cpuInfo.id) : '', txt = t(lastRes.win ? 'shareWin' : 'shareLose', me.name, o) + '\n' + t('tag')
  window.open('https://x.com/intent/post?text=' + encodeURIComponent(((t, c) => /\n#[^\n]*$/.test(t) ? t.replace(/\n(#[^\n]*)$/, '\n' + c + '\n$1') : t + '\n' + c)(txt, ({ ja: '作', ko: '제작' }[(document.documentElement.lang || '').slice(0, 2)] || 'by') + ' @ktomo_dev')) + '&url=' + encodeURIComponent('https://tom3games.com/play/doodle-sumo/' + (lang === 'ja' ? '' : '?lang=' + lang)), '_blank', 'noopener')
}
$('btnLang').onclick = e => { e.stopPropagation(); const m = $('langMenu'); m.hidden = !m.hidden; $('btnLang').setAttribute('aria-expanded', String(!m.hidden)) }
for (const b of document.querySelectorAll('#langMenu [data-l]')) b.onclick = e => { e.stopPropagation(); setLang(b.dataset.l); $('langMenu').hidden = true; $('btnLang').setAttribute('aria-expanded', 'false') }
document.addEventListener('click', e => { const m = $('langMenu'); if (m.hidden || e.target.closest('#langMenu,#btnLang')) return; m.hidden = true; $('btnLang').setAttribute('aria-expanded', 'false'); e.preventDefault(); e.stopPropagation() }, true)
// 友達対戦・ランダムマッチは未実装。止まらず、ひと言出して CPU 対戦（ソロ）に入る（無料枠が尽きた時と同じ動き）
let toastT = 0
function toast(msg) { const e = $('toast'); e.textContent = msg; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true }, 1800) }
$('btnFriend').onclick = () => { toast(t('soloNow')); startBattle('normal') }
$('btnAgain').onclick = () => startBattle(curDiff)
$('btnTitle').onclick = () => show('title')
$('btnQuit').onclick = () => show('mode')
// トントン: 押した瞬間（pointerdown）に1回。クリックの押しっぱなしは連打にならない
const tapBtn = $('btnTap')
tapBtn.addEventListener('pointerdown', e => { e.preventDefault(); tapBtn.classList.add('down'); if (battleM) { battleM.tapMe(); if (!store.pref.get('tutor', false) && battleM.phase === 'run') { store.pref.set('tutor', true); $('finger').hidden = true } } })
for (const n of ['pointerup', 'pointercancel', 'pointerleave']) tapBtn.addEventListener(n, () => tapBtn.classList.remove('down'))
tapBtn.addEventListener('contextmenu', e => e.preventDefault())
window.addEventListener('keydown', e => { if (cur === 'battle' && (e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); tapBtn.classList.add('down'); battleM && battleM.tapMe() } })
window.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') tapBtn.classList.remove('down') })

// ---------- 起動 ----------
$('btnStart').onclick = () => { sndOn(); show(me.blob ? 'confirm' : 'draw'); if (me.blob) { pending = { blob: me.blob }; $('nameIn').value = me.name } }
$('btnHow').onclick = () => { sndOn(); $('how').hidden = false }
$('btnHowClose').onclick = () => { $('how').hidden = true }
function syncSnd() { $('sndX').hidden = !Snd.muted; $('sndWave').hidden = Snd.muted }
$('btnSnd').onclick = () => { sndOn(); Snd.setMute(!Snd.muted); store.pref.set('mute', Snd.muted); syncSnd() }
syncSnd()
document.addEventListener('visibilitychange', () => { if (document.hidden && battleM) battleM.paused = true; else if (battleM) battleM.paused = false; last = 0 })

window.dsumo = {
  show, me, pad, store, cleanName, get cur() { return cur }, get m() { return battleM }, startBattle, snap,
  async startWithBot(diff, botA, speed = 1) { Snd.init(); await startBattle(diff); const m = battleM; if (botA) m.bots[0] = makeBot(botA.kind, botA.rate); m.speed = speed; return true },
}
onLang(() => { if (!me.blob) me.name = t('nobody'); const ni = $('nameIn'); if (ni && (!ni.value || ['ななし', 'Nobody', 'Nobod', 'Anon', '무명'].includes(ni.value))) ni.value = t('nobody'); if (!$('result').hidden && lastRes) { $('stamp').textContent = t(lastRes.win ? 'win' : 'lose'); $('rtime').textContent = t(lastRes.km) + '　' + t('bout', lastRes.sec) } if (battleM) { battleM.arena.names = [me.name, cpuInfo ? t('c' + cpuInfo.id) : ''] } syncSnd() })
applyLang()
// 古い iOS（15 未満）はトップレベルの await で全体が構文エラーになるので、関数で包む
;(async () => {
  await loadSaved()
  if (['ななし', 'Nobody', 'Nobod', 'Anon', '무명'].includes(me.name)) me.name = t('nobody')
  $('nameIn').value = t('nobody')
  show('title')
  requestAnimationFrame(loop)
  window.__dsumoReady = true
  { const l = $('loading'); l.style.opacity = '0'; setTimeout(() => l.remove(), 400) }
})()
