// 日本語・英語・韓国語。画面の文は data-i（本文）・data-ia（aria-label）で鍵を引く
export const LANGS = ['ja', 'en', 'ko']
const D = {
  title: { ja: 'TapTapSumo', en: 'TapTapSumo', ko: 'TapTapSumo' },
  desc: { ja: '自分で描いた絵が紙の力士になる。ボタンをトントンして、土俵の外へ押し出せ。速く押すほど効くけど、速すぎると自分が転ぶ。', en: 'Your own drawing becomes a paper sumo wrestler. Tap to push your rival out of the ring. Faster taps push harder, but tap too fast and you tumble.', ko: '내가 그린 그림이 종이 스모 선수가 돼요. 버튼을 통통 눌러 상대를 밀어내세요. 빠를수록 세게 밀지만 너무 빠르면 내가 넘어져요.' },
  loading: { ja: '土俵をならし中', en: 'Raking the ring', ko: '씨름판을 고르는 중' },
  kicker: { ja: 'おえかき', en: 'DOODLE', ko: '그림' },
  logo: { ja: 'TapTap<br>Sumo', en: 'TapTap<br>Sumo', ko: 'TapTap<br>Sumo' },
  start: { ja: 'はじめる', en: 'Start', ko: '시작' },
  how: { ja: '遊び方', en: 'How to play', ko: '게임 방법' },
  sound: { ja: '音', en: 'Sound', ko: '소리' },
  lang: { ja: '言語', en: 'Language', ko: '언어' },
  back: { ja: 'もどる', en: 'Back', ko: '뒤로' },
  foldTag: { ja: '折り目', en: 'FOLD', ko: '접힌 선' },
  drawH: { ja: '折り目から力士の半分をかこう', en: 'Draw half a wrestler from the fold', ko: '접힌 선에서 선수의 반쪽을 그려요' },
  pen: { ja: 'ペン', en: 'Pen', ko: '펜' },
  eraser: { ja: '消しゴム', en: 'Eraser', ko: '지우개' },
  thin: { ja: '細い', en: 'Thin', ko: '가늘게' },
  mid: { ja: 'ふつう', en: 'Medium', ko: '보통' },
  thick: { ja: '太い', en: 'Thick', ko: '굵게' },
  undo: { ja: 'ひとつ戻す', en: 'Undo', ko: '되돌리기' },
  redo: { ja: 'やり直す', en: 'Redo', ko: '다시 실행' },
  clear: { ja: '全部消す', en: 'Clear all', ko: '모두 지우기' },
  color: { ja: '色', en: 'Color', ko: '색' },
  done: { ja: 'かんせい', en: 'Done', ko: '완성' },
  confirmH: { ja: 'この力士でいく？', en: 'Fight with this one?', ko: '이 선수로 갈까요?' },
  nameLabel: { ja: 'しこ名', en: 'Ring name', ko: '씨름 이름' },
  redraw: { ja: '描き直す', en: 'Redraw', ko: '다시 그리기' },
  go: { ja: 'この力士で進む', en: 'Fight!', ko: '이 선수로 진행' },
  modeH: { ja: '対戦相手', en: 'Opponent', ko: '상대' },
  vsCpu: { ja: 'CPUと対戦', en: 'Play the CPU', ko: 'CPU와 대결' },
  easy: { ja: 'やさしい', en: 'Easy', ko: '쉬움' },
  normal: { ja: 'ふつう', en: 'Normal', ko: '보통' },
  hard: { ja: 'つよい', en: 'Hard', ko: '강함' },
  friend: { ja: 'オンライン対戦', en: 'Online match', ko: '온라인 대전' },
  soon: { ja: 'バズったら搭載', en: 'If this goes viral', ko: '뜨면 추가' },
  soloNow: { ja: 'バズったら搭載。今はCPUと対戦', en: 'Coming if this goes viral. CPU for now', ko: '뜨면 추가할게요. 지금은 CPU와 대결' },
  quit: { ja: 'やめる', en: 'Quit', ko: '그만두기' },
  how1: { ja: '絵を描く。それが力士になる', en: 'Draw a picture. It becomes your wrestler', ko: '그림을 그려요. 그게 선수가 돼요' },
  how2: { ja: 'ボタンをトントン。速いほど強く押せる。でも速すぎると体勢が崩れて自分が倒れる。名札の下の点が減ったら少し緩める', en: 'Tap the button. Faster taps push harder, but too fast and you lose balance and fall. When the dots under your name drop, ease off', ko: '버튼을 통통 눌러요. 빠를수록 세게 밀지만 너무 빠르면 중심이 무너져 내가 넘어져요. 이름 아래 점이 줄면 조금 늦춰요' },
  how3: { ja: '相手を土俵の外へ出すか、倒せば勝ち。倒れたら起き上がれない', en: 'Push your rival out of the ring or knock them down to win. Once down, no getting up', ko: '상대를 씨름판 밖으로 밀어내거나 넘어뜨리면 승리. 넘어지면 못 일어나요' },
  howOk: { ja: 'わかった', en: 'Got it', ko: '알겠어요' },
  cred: { ja: 'VOICEVOX:青山龍星', en: 'VOICEVOX: Aoyama Ryusei', ko: 'VOICEVOX: Aoyama Ryusei' },
  nobody: { ja: 'ななし', en: 'Anon', ko: '무명' },
  padNone: { ja: '先に絵を描いてね', en: 'Draw something first', ko: '먼저 그림을 그려 주세요' },
  padBig: { ja: '絵が大きすぎるよ。もう少しシンプルに', en: 'Too detailed. Keep it simpler', ko: '그림이 너무 커요. 조금 단순하게' },
  padSmall: { ja: 'もう少し大きく描いてね', en: 'Draw a bit bigger', ko: '조금 더 크게 그려 주세요' },
  tap: { ja: 'トン', en: 'TAP', ko: '통' },
  go3: { ja: 'のこった！', en: 'Fight!', ko: '시작!' },
  win: { ja: '勝ち', en: 'WIN', ko: '승리' },
  lose: { ja: '負け', en: 'LOSE', ko: '패배' },
  kOut: { ja: '押し出し', en: 'Pushed out', ko: '밀어내기' },
  kDown: { ja: '突き倒し', en: 'Knocked down', ko: '넘어뜨리기' },
  kSelf: { ja: '叩きすぎて転倒', en: 'Tapped too fast and fell', ko: '너무 빨리 눌러 넘어짐' },
  bout: { ja: n => `勝負 ${n}秒`, en: n => `Bout: ${n}s`, ko: n => `승부 ${n}초` },
  again: { ja: 'もう一番', en: 'One more bout', ko: '한 판 더' },
  toTitle: { ja: 'タイトルへ', en: 'Title', ko: '타이틀로' },
  post: { ja: 'Xでポスト', en: 'Post on X', ko: 'X에 올리기' },
  shareWin: { ja: (n, c) => `${c}に勝った！ 自分で描いた「${n}」が土俵で戦う。`, en: (n, c) => `My own drawing "${n}" beat ${c}!`, ko: (n, c) => `내가 그린 "${n}"이(가) ${c}에게 이겼어요!` },
  shareLose: { ja: (n, c) => `${c}に負けた… 自分で描いた「${n}」が土俵で戦う。`, en: (n, c) => `My own drawing "${n}" lost to ${c}...`, ko: (n, c) => `내가 그린 "${n}"이(가) ${c}에게 졌어요...` },
  tag: { ja: '#TapTapSumo', en: '#TapTapSumo', ko: '#TapTapSumo' },
  c0: { ja: 'おにぎり', en: 'Onigiri', ko: '주먹밥' },
  c1: { ja: 'ねこ丸', en: 'Nekomaru', ko: '네코마루' },
  c2: { ja: 'だいこん', en: 'Daikon', ko: '무' },
}
const q = new URLSearchParams(location.search).get('lang')
const nav = (navigator.language || 'en').toLowerCase()
let saved = null; try { saved = localStorage.getItem('ds_lang') } catch (e) {}
export let lang = LANGS.includes(q) ? q : LANGS.includes(saved) ? saved : nav.startsWith('ja') ? 'ja' : nav.startsWith('ko') ? 'ko' : 'en'
export const t = (k, ...a) => { const v = D[k][lang]; return typeof v === 'function' ? v(...a) : v }
export function setLang(l) { lang = l; try { localStorage.setItem('ds_lang', l) } catch (e) {} apply() }
const fns = []
export const onLang = f => fns.push(f)
export function apply() {
  document.documentElement.lang = lang
  document.title = t('title')
  for (const el of document.querySelectorAll('[data-i]')) el.innerHTML = t(el.dataset.i)
  for (const el of document.querySelectorAll('[data-ia]')) el.setAttribute('aria-label', t(el.dataset.ia))
  const lb = document.getElementById('langName'); if (lb) lb.textContent = { ja: 'JA', en: 'EN', ko: '한국' }[lang]
  for (const b of document.querySelectorAll('#langMenu [data-l]')) b.setAttribute('aria-checked', String(b.dataset.l === lang))
  for (const f of fns) f()
}
