// TapTapSumo の物理。DOM に触らない純粋な計算（ブラウザ・Node・Cloudflare Workers で同じ結果）
// 固定 60Hz。入力は「この tick に押した人」の配列だけ。乱数は state に持つ（同じ種・同じ入力なら同じ試合）
export const DT = 1 / 60
// 紙の V の字: 左右の半分が奥へ傾く角度（FOLD）と、2体が相手のほうへ体をひねる角度（YAW）。見た目（arena.js）と当たり判定で共通
// 12-20 本人「山折りが外側になるように」: 山折りの折り目（胸の真ん中）は外（背中側）へ、谷の側（V の開いた側）を相手へ向ける。YAW は 90 度より少し小さく、こちらに半分の絵が見える
export const FOLD = 0.62, YAW = 1.15
// 外側（背中側）に出る幅: 背中側の半分は折り目より前へ回り込むので、ほぼ折り目まで（紙の厚みのぶんだけ残す）。相手側の半分は手前に開いて見える
const FRONT = Math.max(0.06, Math.cos(FOLD + YAW)) / Math.cos(FOLD), BACK = Math.cos(FOLD - YAW) / Math.cos(FOLD)
export const P = {
  R: 130,            // 土俵の半径（12-19 本人「ステージ狭い」で 100→130）
  r: 22,             // 力士の足元の半径
  startX: 42,        // 開始位置（中心から。左右に向かい合う）
  // 紙の傾き（ぶつかった衝撃・押されて後ろへ傾く分）: ばね
  K: 300, C: 8.5,
  tapKick: 2.2,      // トントン1回の傾きの揺れ（見た目の「トン」）
  tapGap: 4,         // 受け付ける最小の間隔(tick)。60/4=15回/秒まで
  // 押す速さ（回/秒）→ 前に出る力。速いほど強い
  thrust: 30, pow: 0.45, wobSlip: 0.45, nz: 0.08, pulse: 0.5,
  // 速すぎると自分の体勢が崩れる: 速さ(ならした値)が wobFrom を超えた分だけ崩れが溜まり、1 で転ぶ。緩めると戻る
  wobFrom: 7.0, wobGain: 0.18, wobRec: 0.25, wobWin: 0.7,
  mu: 3, visc: 3.0,  // 床の摩擦(減速 u/s^2)・粘り(1/s)
  rimGrip: 1.7,      // 土俵の縁（俵）での粘り倍率＝踏ん張り
  rimZone: 15,
  slide: 85,         // 縁を越えて重心が外へ出た時に落ちる向きの加速
  fallMu: 4,         // 転んだ紙は引きずられる分、摩擦が強い
  // 転倒: 傾きが tipOf を越えたら倒れ始め、もう起き上がらない。紙が土俵に着いた（downAt）所で負け
  fallG: 4.5, downAt: 1.75, flat: 1.95,
  e: 0.34,           // 当たった時の反発
  kickMax: 6, leanKick: 0.22,    // 当たった時、後ろに傾く量
  leanPress: 0.03,  // 押されている間、後ろに傾く量
  yawK: 60, yawC: 13, // 相手のほうを向く力
  yawNoise: 0.35,     // トントンのたびの向きのぶれ (rad/s)
  hurryFrom: 10,     // これを過ぎると押し合いが激しくなる(秒)
  hurryRate: 0.09,
  shrinkFrom: 40, shrinkRate: 2.1, // 40秒を過ぎたら土俵が狭くなる
  outAt: 0.75,       // 重心が R + r*outAt を超えたら土俵の外
}

// 形が渡されない時の力士（検査用）。下から24段の [左の端, 右の端]
const DEF_PROF = Array.from({ length: 24 }, (_, j) => { const f = j / 24; const w = f < 0.3 ? 13 : f < 0.5 ? 20 : f < 0.68 ? 27 : f < 0.74 ? 16 : 14; return [w, w] })
export const DEFAULT_SHAPE = { h: 84, cg: 38, base: 16, mass: 1, prof: DEF_PROF }
// 形から決まる強さ: 足を広く・重心を低くすると転びにくい。大きい（面積が広い）ほど重い
export function tipOf(sh) { return clamp(0.35 + 0.9 * sh.base / sh.cg * 1.15, 0.55, 0.95) }
export function footOf(sh) { return clamp(sh.base, 10, 30) }
// 見た目と当たり判定で共通の、紙の傾き（画面の上で時計回りが正）
export function rotOf(w) { const c0 = Math.cos(w.yaw), c = w.fallen ? (c0 >= 0 ? 1 : -1) : c0; return w.lean * 0.78 * c + (!w.out && !w.fallen ? (c >= 0 ? 1 : -1) * Math.sin(w.wobPh || 0) * Math.min(1, w.wob || 0) * 0.3 : 0) }
const BH = 3, NB = 44, RD = 10, HCK = 1.1
// 相手のいる側（sgn=+1 なら右）へ、高さごとに紙がどこまで出ているか
function reach(w, sh, sgn) {
  const th = rotOf(w), c = Math.cos(th), s = Math.sin(th), out = new Array(NB).fill(-1e9), n = sh.prof.length, dh = sh.h / n
  for (let j = 0; j < n; j++) {
    const p = sh.prof[j]; if (!p) continue
    for (const hh of [(j + 0.25) * dh, (j + 0.75) * dh]) for (const ex of [-p[0], p[1]]) {
      const x = ex * c + hh * s, y = hh * c - ex * s, b = Math.floor(y / BH)
      if (b < 0 || b >= NB) continue
      const v = x * sgn; if (v > out[b]) out[b] = v
    }
  }
  return out
}
// 2体の紙がどれだけ重なっているか。返り値 { ov, nx, ny, hc }（重なっていなければ null）
export function contact(S) {
  const a = S.w[0], b = S.w[1], dx = b.x - a.x, dy = b.y - a.y, sg = dx >= 0 ? 1 : -1
  const penY = 2 * RD - Math.abs(dy); if (penY <= 0) return null
  const Ea = reach(a, S.sh[0], sg), Eb = reach(b, S.sh[1], -sg)
  let best = -1e9
  for (let k = 0; k < NB; k++) if (Ea[k] > -1e8 && Eb[k] > -1e8) best = Math.max(best, Ea[k] + Eb[k])
  const penX = best - Math.abs(dx); if (penX <= 0) return null
  let hs = 0, hn = 0
  for (let k = 0; k < NB; k++) if (Ea[k] > -1e8 && Eb[k] > -1e8 && Ea[k] + Eb[k] >= best - 1.5) { hs += (k + 0.5) * BH; hn++ }
  // 折り目どうしは上から下まで一度に当たるので、当たった帯の真ん中より少し下を押す所にする。12-20 折り目を相手へ向けた時、てこが重心の1.5倍になって倒れで決まる試合が7割に増えた。0.86 で前の3割台に戻る。12-20 夕 V の開いた側（絵の輪郭）を相手へ向け直したら倒れが2割前後に減ったので 1.1（初心者の bot の倒れ 34〜40%＝前と同じ）
  const hc = hs / hn * HCK
  if (penX <= penY) return { ov: penX, nx: sg, ny: 0, hc }
  return { ov: penY, nx: 0, ny: dy >= 0 ? 1 : -1, hc }
}

function rng(S) { // mulberry32
  let t = (S.seed += 0x6D2B79F5) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d }

export function makeWrestler(i, sx = i === 0 ? -P.startX : P.startX) {
  return {
    x: sx, y: 0, vx: 0, vy: 0, yaw: i === 0 ? 0 : Math.PI, yawV: 0,
    lean: 0, leanV: 0, rate: 0, rate2: 0, nz: 0, wob: 0, wobPh: 0, fallen: 0, fallT: 0, fallDir: 1, fallBy: '', downT: -1, out: 0, z: 0, vz: 0, spin: 0, spinV: 0,
    lastTap: -99, lastTap0: -99, taps: 0, push: 0,
  }
}
// shapes: [左の力士の形, 右の力士の形]（sprite.js の shapeOf。物理に使う h・cg・base・mass・prof だけ見る）
export function createMatch(seed = 1, shapes) {
  const sh = [0, 1].map(i => { const s = shapes && shapes[i]; const b = s ? { h: s.h, cg: s.cg, base: s.base, mass: s.mass, prof: s.prof } : DEFAULT_SHAPE
    // 折り目を外へ YAW だけひねるので、相手側の半分は広く、背中側の半分は細く見える。判定の左右の端も同じだけ変える
    const fr = i === 0 ? [FRONT, BACK] : [BACK, FRONT]
    return { ...b, prof: b.prof.map(p => p ? [+(p[0] * fr[0]).toFixed(2), +(p[1] * fr[1]).toFixed(2)] : null) } })
  // 腕の長い絵どうしでも、始まりは少し離れて向かい合う
  const ext = sh.map((s, i) => Math.max(...s.prof.map(p => p ? p[i === 0 ? 1 : 0] : 0)))
  const sx = Math.max(P.startX, (ext[0] + ext[1]) / 2 + 7)
  return { seed: seed | 0, tick: 0, phase: 'run', winner: -1, endTick: -1, R: P.R, sh, w: [makeWrestler(0, -sx), makeWrestler(1, sx)], events: [], stats: { bumps: 0, falls: [0, 0] } }
}

export const timeOf = S => S.tick * DT

// 1 tick 進める。taps = [bool, bool]（この tick に押したか）。返り値は S
export function step(S, taps) {
  S.events.length = 0
  const t = S.tick * DT, W = S.w
  const hurry = 1 + Math.max(0, t - P.hurryFrom) * P.hurryRate
  if (t > P.shrinkFrom && S.phase === 'run') S.R = Math.max(30, P.R - (t - P.shrinkFrom) * P.shrinkRate)
  const acc = [[0, 0], [0, 0]]
  for (let i = 0; i < 2; i++) {
    const w = W[i], o = W[1 - i]
    if (w.out) { w.vz -= 420 * DT; w.z += w.vz * DT; w.spin += w.spinV * DT; w.x += w.vx * DT; w.y += w.vy * DT; w.vx *= 0.97; w.vy *= 0.97; continue }
    // ---- 入力 ----
    const ok = S.phase === 'run' && taps && taps[i] && S.tick - w.lastTap >= P.tapGap
    if (ok) {
      w.lastTap0 = w.lastTap; w.lastTap = S.tick; w.taps++
      if (!w.fallen) {
        const iv = S.tick - w.lastTap0, inst = iv > 60 ? 2 : 60 / Math.max(P.tapGap, iv)
        w.rate = iv > 60 ? inst : w.rate * 0.6 + inst * 0.4
        w.leanV += P.tapKick; w.yawV += (rng(S) * 2 - 1) * P.yawNoise
      }
      S.events.push({ k: 'tap', i })
    }
    // 押す速さのならし（止めると下がる）
    { const idle = S.tick - w.lastTap
      if (w.fallen || idle > Math.max(10, 80 / Math.max(1, w.rate))) w.rate *= Math.exp(-DT / (w.fallen ? 0.12 : 0.35))
      w.rate2 += (w.rate - w.rate2) * DT / P.wobWin }
    // ---- 体勢の崩れ: 速すぎる分が溜まり、緩めると戻る ----
    if (w.fallen === 0) {
      const g = Math.max(0, w.rate2 - P.wobFrom)
      w.wob = Math.max(0, w.wob + (P.wobGain * g - P.wobRec) * DT)
      w.wobPh += DT * (9 + 12 * w.wob)
    } else w.wob = 0
    // ---- 傾き ----
    if (w.fallen === 0) {
      w.leanV += (-P.K * w.lean - P.C * w.leanV) * DT
      w.lean += w.leanV * DT
      const tipW = w.wob >= 1
      // 勝負が決まった後は新しく倒れ始めない（決まり手が出た後に勝った方が倒れて見えないように）
      if (S.phase === 'run' && (tipW || Math.abs(w.lean) > tipOf(S.sh[i]))) { w.fallen = 1; w.fallT = 0; w.fallDir = tipW ? 1 : (w.lean > 0 ? 1 : -1); w.fallBy = tipW ? 'wob' : 'hit'; w.wob = 0; w.leanV = w.fallDir * Math.min(2.5, Math.abs(w.leanV)); S.stats.falls[i]++; S.events.push({ k: 'fall', i }) }
    } else {
      // 倒れ始めたら起き上がらない。重さで加速しながら倒れ、紙が土俵に着いたら負け（判定と見た目を同じ角度で）
      const goal = w.fallDir * P.flat
      if (Math.abs(w.lean) < P.flat) { w.leanV += w.fallDir * P.fallG * (0.35 + Math.sin(Math.min(1.5, Math.abs(w.lean) * 0.78))) * DT; w.lean += w.leanV * DT }
      if (Math.abs(w.lean) >= P.flat) { w.lean = goal; w.leanV *= -0.25; if (Math.abs(w.leanV) < 0.3) w.leanV = 0 }
      w.fallT += DT
    }
    // ---- 前進 ----
    const hx = Math.cos(w.yaw), hy = Math.sin(w.yaw)
    if (!w.fallen) {
      const idle = S.tick - w.lastTap
      w.nz = w.nz * 0.99 + (rng(S) * 2 - 1) * P.nz
      const a = P.thrust / Math.sqrt(S.sh[i].mass) * Math.pow(w.rate, P.pow) * (1 + w.nz) * (1 - P.wobSlip * Math.min(1, w.wob)) * (1 - P.pulse * 0.5 + P.pulse * Math.exp(-idle / 4)) * hurry
      acc[i][0] += hx * a; acc[i][1] += hy * a; w.push = a
    } else w.push = 0
    // ---- 向き ----
    const toO = Math.atan2(o.y - w.y, o.x - w.x)
    w.yawV += (-P.yawK * angDiff(w.yaw, toO) - P.yawC * w.yawV) * DT
    w.yaw += w.yawV * DT
  }
  // 加速・摩擦・移動
  for (let i = 0; i < 2; i++) {
    const w = W[i]; if (w.out) continue
    w.vx += acc[i][0] * DT; w.vy += acc[i][1] * DT
    const d = Math.hypot(w.x, w.y)
    // 縁の外へ重心が出たら、外向きに滑る
    const fr = footOf(S.sh[i])
    if (d > S.R && S.phase === 'run') { const k = P.slide * (d - S.R) / fr; w.vx += (w.x / d) * k * DT; w.vy += (w.y / d) * k * DT }
    let mu = P.mu * (w.fallen ? P.fallMu : 1), vis = P.visc
    if (!w.fallen && d > S.R - P.rimZone) vis *= P.rimGrip
    const sp = Math.hypot(w.vx, w.vy)
    if (sp > 0) {
      const ns = Math.max(0, sp - mu * DT) * Math.max(0, 1 - vis * DT)
      w.vx *= ns / sp; w.vy *= ns / sp
    }
    w.x += w.vx * DT; w.y += w.vy * DT
  }
  // ---- 衝突: 切り抜いた紙の形どうしが重なったら当たる ----
  const a = W[0], b = W[1]
  if (!a.out && !b.out) {
    const ct = contact(S)
    if (ct) {
      const nx = ct.nx, ny = ct.ny, ov = ct.ov, hc = ct.hc, ma = S.sh[0].mass, mb = S.sh[1].mass, ia = 1 / ma, ib = 1 / mb
      a.x -= nx * ov * ia / (ia + ib); a.y -= ny * ov * ia / (ia + ib); b.x += nx * ov * ib / (ia + ib); b.y += ny * ov * ib / (ia + ib)
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
      if (vn < 0) {
        const j = -(1 + P.e) * vn / (ia + ib)
        a.vx -= j * nx * ia; a.vy -= j * ny * ia; b.vx += j * nx * ib; b.vy += j * ny * ib
        const hit = -vn
        // ぶつかった衝撃で後ろに傾く。当たった所が自分の重心より高いほど、軽いほど大きく傾く
        for (let k = 0; k < 2; k++) {
          const w = k ? b : a, sgn = k ? 1 : -1
          if (!w.fallen) {
            const fwd = Math.cos(w.yaw) * nx * -sgn + Math.sin(w.yaw) * ny * -sgn
            const lev = clamp(hc / S.sh[k].cg, 0.3, 2.6)
            w.leanV -= Math.min(P.kickMax, P.leanKick * hit * Math.max(0.2, fwd) * lev / Math.sqrt(S.sh[k].mass))
          }
        }
        const tx = -ny, ty = nx, vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty
        a.yawV += vt * 0.02; b.yawV += vt * 0.02
        if (hit > 5) { S.events.push({ k: 'bump', s: hit, h: hc }); S.stats.bumps++ }
      }
      if (ny === 0) {
        const la = clamp(hc / S.sh[0].cg, 0.3, 2.6) / Math.sqrt(ma), lb = clamp(hc / S.sh[1].cg, 0.3, 2.6) / Math.sqrt(mb)
        if (!a.fallen) a.leanV -= P.leanPress * la * b.push * Math.max(0, -(Math.cos(b.yaw) * nx))
        if (!b.fallen) b.leanV -= P.leanPress * lb * a.push * Math.max(0, (Math.cos(a.yaw) * nx))
      }
      S.touch = hc
    } else S.touch = 0
  }
  // ---- 倒れ: 紙が土俵に着いたら（傾き downAt＝見た目 約78度）負け。両方なら先に深く倒れた方 ----
  if (S.phase === 'run') {
    const downs = [0, 1].filter(i => W[i].fallen && Math.abs(W[i].lean) >= P.downAt)
    if (downs.length) {
      const loser = downs.length === 2 ? (W[0].fallT >= W[1].fallT ? 0 : 1) : downs[0]
      S.phase = 'over'; S.winner = 1 - loser; S.endTick = S.tick; S.how = 'down'; W[loser].downT = S.tick
      S.events.push({ k: 'down', i: loser })
    }
  }
  // ---- 場外判定 ----
  if (S.phase === 'run') {
    const dist = W.map(w => Math.hypot(w.x, w.y) - S.R)
    // どちらかが倒れ始めた（死に体）後は場外で決めない。倒れた方が土俵に着いた所で決まる（両者が倒れ始めても同じ）
    const outs = W[0].fallen || W[1].fallen ? [] : [0, 1].filter(i => dist[i] > footOf(S.sh[i]) * P.outAt)
    if (outs.length) {
      S.how = 'out'
      const loser = outs.length === 2 ? (dist[0] > dist[1] ? 0 : 1) : outs[0]
      S.phase = 'over'; S.winner = 1 - loser; S.endTick = S.tick
      const w = W[loser]; w.out = 1; w.vx *= 0.4; w.vy *= 0.4; w.vz = 55; w.spinV = (w.x >= 0 ? 1 : -1) * 3.2
      S.events.push({ k: 'out', i: loser })
      if (outs.length === 2) { const v = W[1 - loser]; v.out = 1; v.vz = 30; v.spinV = (v.x >= 0 ? 1 : -1) * 2.4; S.events.push({ k: 'out', i: 1 - loser }) }
    }
  }
  S.tick++
  return S
}
