// 入力を作る側（CPU と検証の bot が使う）。DOM に触らない。tick ごとに呼んで true なら「押した」
// kind: 'cpu-easy' | 'cpu-normal' | 'cpu-hard' | 'mash'(一定の連打。rate=回/秒) | 'smart'(体勢を見て緩める) | 'human'(人の速さ) | 'idle'
// CPU も同じ物理: 難しさごとに「押す速さ」と「体勢の崩れを見て緩める」判断が違う
export const CPU = {
  easy:   { fast: 5.9, slow: 5.9, hi: 9, lo: 9, jit: 0.4, miss: 0.12, wake: 0.9 },
  normal: { fast: 6.1, slow: 4.2, hi: 0.85, lo: 0.4, jit: 0.3, miss: 0.06, wake: 0.6 },
  hard:   { fast: 6.5, slow: 4.5, hi: 0.55, lo: 0.25, jit: 0.2, miss: 0.02, wake: 0.3 },
}
export function makeBot(kind, rate) {
  const b = { kind, rate, next: 0 }
  b.cfg = CPU[kind.replace('cpu-', '')]
  return b
}
// S: 試合の状態 / i: 自分の番号 / R: 0〜1 の乱数を返す関数
export function botTap(b, S, i, R) {
  const w = S.w[i], t = S.tick / 60
  if (b.kind === 'idle') return false
  const go = (rate, jit) => { if (t >= b.next) { b.next = t + (1 / rate) * (1 - jit + 2 * jit * R()); return true } return false }
  if (w.fallen) return false                       // 倒れたら起き上がれないので押さない
  if (b.kind === 'mash') return go(b.rate, 0.15)
  if (b.kind === 'human') { // 人間: 平均 5.5回/秒 前後でばらつく。たまに一瞬止まり、たまに焦って速く押す
    if (b.burstAt === undefined) b.burstAt = 3 + 4 * R()
    let rate = 5.3
    if (t >= b.burstAt) { if (t < b.burstAt + 3) rate = 10; else b.burstAt = t + 3 + 5 * R() }
    if (t >= b.next) { b.next = t + (1 / rate) * (0.7 + 0.6 * R()) + (R() < 0.05 ? 0.5 : 0); return true }
    return false
  }
  if (b.kind === 'smart') { // 体勢を見て、崩れそうなら緩め、戻ったらまた速く押す
    const k = w.wob < 0.2 ? 10.5 : w.wob < 0.5 ? 8.5 : 6
    return go(k, 0.2)
  }
  // cpu
  const c = b.cfg
  if (S.tick < 60 * c.wake) return false
  if (b.slow === undefined) b.slow = false
  if (!b.slow && w.wob > c.hi) b.slow = true; else if (b.slow && w.wob < c.lo) b.slow = false
  if (t < b.next) return false
  b.next = t + (1 / (b.slow ? c.slow : c.fast)) * (1 - c.jit + 2 * c.jit * R())
  return R() > c.miss
}
