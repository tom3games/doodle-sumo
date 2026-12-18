// 力士の保存（IndexedDB。使えない環境ではメモリだけ）。設定は localStorage
const DB = 'doodle-sumo', ST = 'kv'
let mem = {}
function open() {
  return new Promise((ok, ng) => {
    let r; try { r = indexedDB.open(DB, 1) } catch (e) { return ng(e) }
    r.onupgradeneeded = () => r.result.createObjectStore(ST)
    r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); r.onblocked = () => ng(new Error('blocked'))
  })
}
export async function put(key, val) {
  mem[key] = val
  try {
    const db = await open()
    await new Promise((ok, ng) => { const tx = db.transaction(ST, 'readwrite'); tx.objectStore(ST).put(val, key); tx.oncomplete = ok; tx.onerror = () => ng(tx.error); tx.onabort = () => ng(tx.error) })
    db.close(); return true
  } catch (e) { return false }
}
export async function get(key) {
  try {
    const db = await open()
    const v = await new Promise((ok, ng) => { const q = db.transaction(ST).objectStore(ST).get(key); q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error) })
    db.close(); return v === undefined ? mem[key] : v
  } catch (e) { return mem[key] }
}
export async function del(key) { delete mem[key]; try { const db = await open(); await new Promise(ok => { const tx = db.transaction(ST, 'readwrite'); tx.objectStore(ST).delete(key); tx.oncomplete = ok; tx.onerror = ok }); db.close() } catch (e) {} }
export const pref = {
  get(k, d) { try { const v = localStorage.getItem('dsumo.' + k); return v == null ? d : JSON.parse(v) } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem('dsumo.' + k, JSON.stringify(v)) } catch (e) {} },
}
