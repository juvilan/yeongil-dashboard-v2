const HUB = 'https://open.neis.go.kr/hub/', MAX = 3
let active = 0
const waiting = []
const acquire = () => active < MAX ? void active++ : new Promise(go => waiting.push(go))
const release = () => { const next = waiting.shift(); next ? next() : active-- }

export async function schoolData(m, t, { signal } = {}) {
  if (!/^20\d\d(0[1-9]|1[012])$/.test(m) || !['meal', 'event'].includes(t)) return new Response(null, { status: 400 })
  const meal = t === 'meal', code = meal ? 'mealServiceDietInfo' : 'SchoolSchedule'
  const prefix = meal ? 'MLSV' : 'AA'
  const ctrl = new AbortController()

  const request = async (from, to) => {
    const params = new URLSearchParams({
      Type: 'json', pIndex: 1, pSize: 5, ATPT_OFCDC_SC_CODE: 'B10', SD_SCHUL_CODE: '7010216',
      [prefix + '_FROM_YMD']: m + String(from).padStart(2, '0'),
      [prefix + '_TO_YMD']: m + String(to).padStart(2, '0'),
    })
    await acquire()
    try {
      const signals = [signal, ctrl.signal, AbortSignal.timeout(9000)].filter(Boolean)
      const res = await fetch(HUB + code + '?' + params, { signal: AbortSignal.any(signals) })
      if (!res.ok) throw new Error('나이스 응답 오류: ' + res.status)
      return await res.json()
    } finally { release() }
  }

  const load = async (from, to) => {
    const j = await request(from, to)
    if (j.RESULT?.CODE === 'INFO-200') return []
    const total = Number(j[code]?.[0]?.head?.[0]?.list_total_count), rows = j[code]?.[1]?.row
    if (!Array.isArray(rows) || !Number.isInteger(total)) throw new Error('나이스: ' + (j.RESULT?.MESSAGE ?? '응답 형식 오류'))
    if (rows.length >= total) return rows
    if (from === to) throw new Error(`나이스 자료 누락: ${m}${String(from).padStart(2, '0')} (${rows.length}/${total})`)
    const mid = Math.floor((from + to) / 2)
    const all = (await Promise.all([load(from, mid), load(mid + 1, to)])).flat()
    if (all.length < total) throw new Error(`나이스 자료 누락: ${m} ${from}~${to}일 (${all.length}/${total})`)
    return all
  }

  try {
    const rows = await load(1, new Date(+m.slice(0, 4), +m.slice(4), 0).getDate())
    return Response.json({ time: Date.now(), rows: rows.map(r => ({
      date: (meal ? r.MLSV_YMD : r.AA_YMD).replace(/(....)(..)(..)/, '$1-$2-$3'),
      title: meal ? r.DDISH_NM.replace(/<br\s*\/?>/gi, ' · ') : r.EVENT_NM, label: r.MMEAL_SC_NM,
    })) })
  } catch (e) { ctrl.abort(); throw e }
}
