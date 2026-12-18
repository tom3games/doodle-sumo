// トントン相撲の物理。DOM に触らない純粋な計算（ブラウザ・Node・Cloudflare Workers で同じ結果）
// 固定 60Hz。入力は「この tick に押した人」の配列だけ。乱数は state に持つ（同じ種・同じ入力なら同じ試合）
export const DT = 1 / 60
export const P = {
  R: 100,            // 土俵の半径
  r: 22,             // 力士の足元の半径
  startX: 42,        // 開始位置（中心から。左右に向かい合う）
  // 紙の傾き（ぶつかった衝撃・押されて後ろへ傾く分）: ばね
  K: 404, C: 8.5, tipAt: 0.85,   // これ以上傾くと転ぶ (rad)
  tapKick: 2.2,      // トントン1回の傾きの揺れ（見た目の「トン」）
  tapGap: 4,         // 受け付ける最小の間隔(tick)。60/4=15回/秒まで
  // 押す速さ（回/秒）→ 前に出る力。速いほど強い
  thrust: 25, pow: 0.45, wobSlip: 0.45, nz: 0.08, pulse: 0.5,
  // 速すぎると自分の体勢が崩れる: 速さ(ならした値)が wobFrom を超えた分だけ崩れが溜まり、1 で転ぶ。緩めると戻る
  wobFrom: 6.8, wobGain: 0.16, wobRec: 0.25, wobWin: 0.7,
  mu: 3, visc: 3.0,  // 床の摩擦(減速 u/s^2)・粘り(1/s)
  rimGrip: 1.7,      // 土俵の縁（俵）での粘り倍率＝踏ん張り
  rimZone: 15,
  slide: 85,         // 縁を越えて重心が外へ出た時に落ちる向きの加速
  fallMu: 4,         // 転んだ紙は引きずられる分、摩擦が強い
  getUp: 1.5,        // 転んでから起き上がるまで(秒)。トントンで縮む
  getUpTap: 0.12,
  e: 0.34,           // 当たった時の反発
  kickMax: 5, leanKick: 0.3,    // 当たった時、後ろに傾く量
  leanPress: 0.02,  // 押されている間、後ろに傾く量
  yawK: 60, yawC: 13, // 相手のほうを向く力
  yawNoise: 0.35,     // トントンのたびの向きのぶれ (rad/s)
  hurryFrom: 12,     // これを過ぎると押し合いが激しくなる(秒)
  hurryRate: 0.06,
  shrinkFrom: 45, shrinkRate: 1.6, // 70秒を過ぎたら土俵が狭くなる
  outAt: 0.75,       // 重心が R + r*outAt を超えたら土俵の外
}

function rng(S) { // mulberry32
  let t = (S.seed += 0x6D2B79F5) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d }

export function makeWrestler(i) {
  const sx = i === 0 ? -P.startX : P.startX
  return {
    x: sx, y: 0, vx: 0, vy: 0, yaw: i === 0 ? 0 : Math.PI, yawV: 0,
    lean: 0, leanV: 0, rate: 0, rate2: 0, nz: 0, wob: 0, wobPh: 0, shaky: 0, fallen: 0, fallT: 0, fallDir: 1, out: 0, z: 0, vz: 0, spin: 0, spinV: 0,
    lastTap: -99, lastTap0: -99, taps: 0, push: 0,
  }
}
export function createMatch(seed = 1) {
  return { seed: seed | 0, tick: 0, phase: 'run', winner: -1, endTick: -1, R: P.R, w: [makeWrestler(0), makeWrestler(1)], events: [], stats: { bumps: 0, falls: [0, 0] } }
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
    if (w.out) { w.vz -= 420 * DT; w.z += w.vz * DT; w.spin += w.spinV * DT; w.x += w.vx * DT; w.y += w.vy * DT; w.vx *= 0.99; w.vy *= 0.99; continue }
    // ---- 入力 ----
    const ok = S.phase === 'run' && taps && taps[i] && S.tick - w.lastTap >= P.tapGap
    if (ok) {
      w.lastTap0 = w.lastTap; w.lastTap = S.tick; w.taps++
      if (w.fallen === 1) { w.fallT += P.getUpTap }   // 倒れている間のトントンは起き上がりを早める
      else if (!w.fallen) {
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
      if (tipW || Math.abs(w.lean) > P.tipAt) { w.fallen = 1; w.fallT = 0; w.fallDir = tipW ? 1 : (w.lean > 0 ? 1 : -1); w.wob = 0; w.shaky = tipW ? 0.3 : 0; if (tipW) w.fallT = -1.0; S.stats.falls[i]++; S.events.push({ k: 'fall', i }) }
    } else if (w.fallen === 1) {
      const goal = w.fallDir * 1.45
      w.lean += (goal - w.lean) * Math.min(1, 9 * DT); w.leanV = 0
      w.fallT += DT
      if (w.fallT > P.getUp) { w.fallen = 2; w.fallT = 0 }
    } else {
      w.lean *= Math.max(0, 1 - 8 * DT); w.fallT += DT
      if (Math.abs(w.lean) < 0.04) { w.lean = 0; w.leanV = 0; w.rate = 0; w.rate2 = 0; w.wob = w.shaky || 0; w.shaky = 0; w.fallen = 0; S.events.push({ k: 'getup', i }) }
    }
    // ---- 前進 ----
    const hx = Math.cos(w.yaw), hy = Math.sin(w.yaw)
    if (!w.fallen) {
      const idle = S.tick - w.lastTap
      w.nz = w.nz * 0.99 + (rng(S) * 2 - 1) * P.nz
      const a = P.thrust * Math.pow(w.rate, P.pow) * (1 + w.nz) * (1 - P.wobSlip * Math.min(1, w.wob)) * (1 - P.pulse * 0.5 + P.pulse * Math.exp(-idle / 4)) * hurry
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
    if (d > S.R && S.phase === 'run') { const k = P.slide * (d - S.R) / P.r; w.vx += (w.x / d) * k * DT; w.vy += (w.y / d) * k * DT }
    let mu = P.mu * (w.fallen ? P.fallMu : 1), vis = P.visc
    if (!w.fallen && d > S.R - P.rimZone) vis *= P.rimGrip
    const sp = Math.hypot(w.vx, w.vy)
    if (sp > 0) {
      const ns = Math.max(0, sp - mu * DT) * Math.max(0, 1 - vis * DT)
      w.vx *= ns / sp; w.vy *= ns / sp
    }
    w.x += w.vx * DT; w.y += w.vy * DT
  }
  // ---- 衝突 ----
  const a = W[0], b = W[1]
  if (!a.out && !b.out) {
    let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6
    const min = 2 * P.r
    if (d < min) {
      const nx = dx / d, ny = dy / d, ov = min - d
      a.x -= nx * ov / 2; a.y -= ny * ov / 2; b.x += nx * ov / 2; b.y += ny * ov / 2
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
      if (vn < 0) {
        const j = -(1 + P.e) * vn / 2
        a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny
        const hit = -vn
        // ぶつかった衝撃で、それぞれ後ろに傾く（自分の向きに対して）
        for (const [w, sgn] of [[a, -1], [b, 1]]) {
          if (!w.fallen) {
            const fwd = Math.cos(w.yaw) * nx * -sgn + Math.sin(w.yaw) * ny * -sgn   // 相手が自分の前にいるほど1
            w.leanV -= Math.min(P.kickMax, P.leanKick * hit * Math.max(0.2, fwd))
          }
        }
        // 接線の速さの差が向きを回す（かすった時にくるっと回る）
        const tx = -ny, ty = nx, vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty
        a.yawV += vt * 0.02; b.yawV += vt * 0.02
        if (hit > 5) { S.events.push({ k: 'bump', s: hit }); S.stats.bumps++ }
      }
      // 押し合い中は、相手の前進力の分だけ後ろへ傾く
      if (!a.fallen) a.leanV -= P.leanPress * b.push * Math.max(0, -(Math.cos(b.yaw) * nx + Math.sin(b.yaw) * ny))
      if (!b.fallen) b.leanV -= P.leanPress * a.push * Math.max(0, (Math.cos(a.yaw) * nx + Math.sin(a.yaw) * ny))
    }
  }
  // ---- 場外判定 ----
  if (S.phase === 'run') {
    const dist = W.map(w => Math.hypot(w.x, w.y) - S.R)
    const lim = P.r * P.outAt
    const outs = [0, 1].filter(i => dist[i] > lim)
    if (outs.length) {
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
