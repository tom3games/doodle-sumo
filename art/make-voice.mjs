// 行司の掛け声を VOICEVOX（localhost:50021）で作る。node art/make-voice.mjs → art/voice/v_*.wav（あとで ffmpeg で mp3）
// 棒読みに聞こえないよう、母音を伸ばし高さを手で付ける（行司の高く張った声）
import fs from 'node:fs'
const H = 'http://localhost:50021', SP = +(process.env.SP || 13)
async function q(text) { return (await fetch(`${H}/audio_query?speaker=${SP}&text=${encodeURIComponent(text)}`, { method: 'POST' })).json() }
async function synth(aq, out) { const r = await fetch(`${H}/synthesis?speaker=${SP}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(aq) }); fs.writeFileSync(out, Buffer.from(await r.arrayBuffer())) }
const moras = aq => aq.accent_phrases.flatMap(p => p.moras)
// はっけよーい: 「は」短く高く→「っけ」→「よー」を長く張って→「い」で落とす
{
  const aq = await q('ハッケヨーイ'); const m = moras(aq); console.log(m.map(x => x.text + ':' + x.pitch.toFixed(2) + '/' + x.vowel_length.toFixed(2)).join(' '))
  const base = Math.max(...m.map(x => x.pitch)) || 5.8
  const plan = [[1.0, 0.10], [0, 0], [1.02, 0.09], [1.06, 0.45], [1.07, 0.45], [0.96, 0.22]]
  m.forEach((x, i) => { const p = plan[i] || [1, 0.12]; if (x.pitch > 0) { x.pitch = base * p[0] + 0.25; if (p[1]) x.vowel_length = p[1] } })
  aq.speedScale = 1.0; aq.intonationScale = 1.6; aq.volumeScale = 1.2; aq.prePhonemeLength = 0.05; aq.postPhonemeLength = 0.15
  await synth(aq, 'art/voice/v_hakkeyoi.wav')
}
// のこった のこった: 速く2回、2回目は少し高く
for (const [name, txt, up] of [['v_nokotta', 'ノコッタノコッタ', 0.3]]) {
  const aq = await q(txt); const m = moras(aq); console.log(m.map(x => x.text + ':' + x.pitch.toFixed(2)).join(' '))
  const base = Math.max(...m.map(x => x.pitch)) || 5.8
  const shape = [0.98, 1.04, 0, 1.0]
  m.forEach((x, i) => { const k = i % 4, two = i >= 4 ? up : 0; if (x.pitch > 0) x.pitch = base * shape[k] + 0.25 + two; x.vowel_length = Math.min(x.vowel_length || 0.1, 0.11) })
  aq.speedScale = 1.12; aq.intonationScale = 1.5; aq.volumeScale = 1.2; aq.prePhonemeLength = 0.05; aq.postPhonemeLength = 0.12
  await synth(aq, `art/voice/${name}.wav`)
}
console.log('ok')
