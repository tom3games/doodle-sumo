import { createMatch, step, P, DT } from './sim.js?v=1'
import { makeBot, botTap } from './bots.js?v=1'
import { Pad, COLORS, WIDTHS } from './pad.js?v=1'
import { Arena } from './arena.js?v=1'
import { paperize, makeDoodle, DOODLES } from './sprite.js?v=1'
import * as store from './store.js?v=1'
import { t, lang, setLang, apply as applyLang, onLang } from './i18n.js?v=2'

const $ = id => document.getElementById(id)
const Snd = window.Snd
Snd.def({
  tap: ['snd/tap1.mp3', 'snd/tap2.mp3', 'snd/tap3.mp3'], bump: ['snd/bump1.mp3', 'snd/bump2.mp3'], fall: ['snd/fall1.mp3', 'snd/fall2.mp3'],
  paper: ['snd/paper1.mp3', 'snd/paper2.mp3', 'snd/paper3.mp3'], win: 'snd/win.mp3', lose: 'snd/lose.mp3',
})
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
  const s = Math.max(120, Math.floor(Math.min(w, h, 560))); const cv = $('pad')
  if (cv.style.width !== s + 'px') { cv.style.width = cv.style.height = s + 'px' }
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
async function drawPreview() {
  if (!pending) return
  const bmp = await createImageBitmap(pending.blob); const spr = paperize(bmp)
  const cv = $('prevCv'), r = cv.getBoundingClientRect(), dpr = Math.min(2.5, devicePixelRatio || 1)
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr)
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height)
  const k = Math.min((r.width * 0.8) / spr.w, (r.height * 0.82) / spr.h), w = spr.w * k, h = spr.h * k, cx = r.width / 2, by = r.height * 0.5 + h / 2
  c.fillStyle = 'rgba(60,38,14,.25)'; c.beginPath(); c.ellipse(cx + 4, by + 8, Math.max(40, w * 0.34), 14, 0, 0, 7); c.fill()
  c.fillStyle = '#8f7f62'; c.beginPath(); c.ellipse(cx + 3, by + 3, Math.max(36, w * 0.3), 13, 0, 0, 7); c.fill()
  c.fillStyle = '#efe5cd'; c.beginPath(); c.ellipse(cx, by, Math.max(36, w * 0.3), 13, 0, 0, 7); c.fill(); c.strokeStyle = '#b9a98a'; c.lineWidth = 2; c.stroke()
  c.drawImage(spr.cv, cx - w / 2, by - h - 2, w, h)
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

class Match {
  constructor(arena, o) {
    this.arena = arena; this.o = o; this.seed = (Math.random() * 1e9) | 0; this.S = createMatch(this.seed); this.prev = snap(this.S)
    this.R = mulberry(this.seed ^ 0x5bd1e995); this.acc = 0; this.t = 0; this.q = 0
    this.bots = [o.botA ? makeBot(o.botA.kind, o.botA.rate) : null, makeBot(o.botB.kind, o.botB.rate)]
    arena.setWrestlers(o.spriteA, o.spriteB, o.names); arena.drop = [60, 60]
    this.phase = o.autoStart ? 'run' : 'intro'; this.pt = 0; this.countShown = -1; this.speed = 1; this.paused = false; this.endT = 0; this.landed = [0, 0]; this.firstTap = false
  }
  tapMe() { if (this.phase === 'run') this.q = Math.min(2, this.q + 1) }
  setPhase(p) { this.phase = p; this.pt = 0; this.o.onPhase && this.o.onPhase(p) }
  frame(dtReal) {
    if (this.paused) return
    let dt = Math.min(0.1, dtReal) * this.speed; this.t += dt
    this.arena.update(dtReal)
    this.pt += dt
    if (this.phase === 'intro') { // 登場: 紙がひらひら落ちてくる
      const k = Math.min(1, this.pt / 0.9); this.arena.drop = [60 * (1 - k) * (1 - k), 60 * (1 - k) * (1 - k)]
      if (this.pt > 0.15 && !this.sIntro) { this.sIntro = 1; sfx('paper', { vol: 0.7 }) }
      if (this.pt > 0.55 && this.sIntro === 1) { this.sIntro = 2; sfx('paper', { vol: 0.6 }) }
      if (this.pt >= 1.0) { this.arena.drop = [0, 0]; this.arena.dohyoWob = 1.4; this.setPhase('count') }
    } else if (this.phase === 'count') {
      const n = 3 - Math.floor(this.pt); if (n !== this.countShown && n >= 1) { this.countShown = n; this.o.onCount && this.o.onCount(String(n)) }
      if (this.pt >= 3) { this.o.onCount && this.o.onCount(t('go3')); this.setPhase('run'); sfx('tap', { vol: 0.9, rate: 0.8 }) }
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
    if (this.phase === 'run' && this.S.phase === 'over') { this.setPhase('end'); this.endT = 0 }
    if (this.phase === 'end') { this.endT += dt; if (this.endT > 1.7 && !this.ended) { this.ended = true; this.o.onEnd && this.o.onEnd(this.S) } }
  }
  events() {
    const S = this.S, ar = this.arena
    if (this.o.silent) { S.events.length = 0; return }
    for (const e of S.events) {
      if (e.k === 'tap') { const w = S.w[e.i]; if (e.i === 0 || this.o.sfxAll) sfx('tap', { vol: e.i === 0 ? 0.55 : 0.28, gap: 45, jitter: 0.08 }); if (e.i === 0 && !this.o.noRings) ar.addFx('tap', w.x, w.y); ar.dohyoWob = Math.min(1.6, ar.dohyoWob + 0.5) }
      else if (e.k === 'bump') { sfx('bump', { vol: Math.min(1, 0.3 + e.s / 40), gap: 90 }); ar.shake = Math.min(7, ar.shake + e.s * 0.35); const a = S.w[0], b = S.w[1]; ar.addFx('bump', (a.x + b.x) / 2, (a.y + b.y) / 2, e.s) }
      else if (e.k === 'fall') { sfx('bump', { vol: 0.5, gap: 100, rate: 0.8 }) }
      else if (e.k === 'out') { sfx('fall', { vol: 0.9 }) }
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
  lastRes = { win, sec: Math.max(1, Math.round(S.endTick / 60)) }; $('rtime').textContent = t('bout', lastRes.sec)
  $('result').hidden = false; $('btnTap').style.visibility = 'hidden'; sfx(win ? 'win' : 'lose', { vol: 0.8 })
}
$('btnPost').onclick = () => {
  if (!lastRes) return
  const o = cpuInfo ? t('c' + cpuInfo.id) : '', txt = t(lastRes.win ? 'shareWin' : 'shareLose', me.name, o) + '\n' + t('tag')
  window.open('https://x.com/intent/post?text=' + encodeURIComponent(txt) + '&url=' + encodeURIComponent('https://tom3games.com/play/doodle-sumo/' + (lang === 'ja' ? '' : '?lang=' + lang)), '_blank', 'noopener')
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
$('btnStart').onclick = () => { Snd.init(); show(me.blob ? 'confirm' : 'draw'); if (me.blob) { pending = { blob: me.blob }; $('nameIn').value = me.name } }
$('btnHow').onclick = () => { Snd.init(); $('how').hidden = false }
$('btnHowClose').onclick = () => { $('how').hidden = true }
function syncSnd() { $('sndX').hidden = !Snd.muted; $('sndWave').hidden = Snd.muted }
$('btnSnd').onclick = () => { Snd.init(); Snd.setMute(!Snd.muted); store.pref.set('mute', Snd.muted); syncSnd() }
syncSnd()
document.addEventListener('visibilitychange', () => { if (document.hidden && battleM) battleM.paused = true; else if (battleM) battleM.paused = false; last = 0 })

window.dsumo = {
  show, me, pad, store, cleanName, get cur() { return cur }, get m() { return battleM }, startBattle, snap,
  async startWithBot(diff, botA, speed = 1) { Snd.init(); await startBattle(diff); const m = battleM; if (botA) m.bots[0] = makeBot(botA.kind, botA.rate); m.speed = speed; return true },
}
onLang(() => { if (!me.blob) me.name = t('nobody'); const ni = $('nameIn'); if (ni && (!ni.value || ['ななし', 'Nobody', '무명'].includes(ni.value))) ni.value = t('nobody'); if (!$('result').hidden && lastRes) { $('stamp').textContent = t(lastRes.win ? 'win' : 'lose'); $('rtime').textContent = t('bout', lastRes.sec) } if (battleM) { battleM.arena.names = [me.name, cpuInfo ? t('c' + cpuInfo.id) : ''] } syncSnd() })
applyLang()
await loadSaved()
if (['ななし', 'Nobody', '무명'].includes(me.name)) me.name = t('nobody')
$('nameIn').value = t('nobody')
show('title')
requestAnimationFrame(loop)
window.__dsumoReady = true
{ const l = $('loading'); l.style.opacity = '0'; setTimeout(() => l.remove(), 400) }
