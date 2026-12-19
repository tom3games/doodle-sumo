// 物理だけを Node で何百試合も回す（DOM なし＝Workers と同じ条件）。node simtest.mjs
import { createMatch, step, P } from './sim.js'
import { makeBot, botTap } from './bots.js'
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
export function match(k0, r0, k1, r1, seed, maxS = 120) {
  const S = createMatch(seed), R = mulberry(seed * 7 + 1), b = [makeBot(k0, r0), makeBot(k1, r1)]
  while (S.phase === 'run' && S.tick < maxS * 60) step(S, [botTap(b[0], S, 0, R), botTap(b[1], S, 1, R)])
  return { win: S.winner, t: S.tick / 60, falls: S.stats.falls, bumps: S.stats.bumps, how: S.how || '' }
}
export function many(k0, r0, k1, r1, n = 300) {
  let w0 = 0, w1 = 0, ts = [], falls = 0, downs = 0
  for (let s = 1; s <= n; s++) { const m = match(k0, r0, k1, r1, s); if (m.win === 0) w0++; else if (m.win === 1) w1++; ts.push(m.t); falls += m.falls[0] + m.falls[1]; if (m.how === 'down') downs++ }
  ts.sort((a, b) => a - b)
  return { name: `${k0}${r0 || ''} vs ${k1}${r1 || ''}`, a: w0 / n, b: w1 / n, med: ts[n >> 1], p10: ts[(n * .1) | 0], p90: ts[(n * .9) | 0], max: ts[n - 1], falls: falls / n, down: downs / n, n }
}
// 同じ種と入力なら同じ試合（サーバー権威・再現用）
export function determinism() {
  const hash = () => { const S = createMatch(42), R = mulberry(9), b = [makeBot('human'), makeBot('cpu-hard')]; while (S.phase === 'run' && S.tick < 7200) step(S, [botTap(b[0], S, 0, R), botTap(b[1], S, 1, R)]); return JSON.stringify([S.tick, S.winner, S.w.map(w => [w.x, w.y, w.lean])]) }
  return hash() === hash()
}
if (process.argv[1] && process.argv[1].endsWith('simtest.mjs')) {
  const bots = [['idle', 0], ['mash', 3], ['mash', 6], ['mash', 9], ['mash', 14], ['human', 0], ['smart', 0]]
  const cpus = ['cpu-easy', 'cpu-normal', 'cpu-hard']
  console.log('bot × CPU 勝率（bot側）/ 中央秒 / 倒れで決まった割合')
  for (const [k, r] of bots) {
    const cells = cpus.map(c => { const m = many(k, r, c, 0, +(process.env.N || 300)); return `${(m.a * 100).toFixed(0).padStart(3)}% ${m.med.toFixed(0).padStart(2)}s d${(m.down * 100).toFixed(0)}%` })
    console.log(`${(k + (r || '')).padEnd(8)} ${cells.join(' | ')}`)
  }
  for (const [x, y] of [[['mash', 6], ['mash', 9]], [['mash', 9], ['mash', 14]], [['smart', 0], ['mash', 9]], [['smart', 0], ['human', 0]]]) { const m = many(x[0], x[1], y[0], y[1], 300); console.log(`${m.name.padEnd(20)} A ${(m.a * 100).toFixed(0)}% med ${m.med.toFixed(0)}s falls ${m.falls.toFixed(1)}`) }
  console.log('determinism', determinism())
}
