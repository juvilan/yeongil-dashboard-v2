const MAX_ENTRY = 50 * 1024 * 1024;
const DAYS = { 월: 1, 화: 2, 수: 3, 목: 4, 금: 5 };
const SLOT_RE = /^\s*([월화수목금])\s*(\d{1,2})\s*(?:교시)?\s*$/;
const NAME_HEAD = /^(교사명|교사|이름|성명|선생님)$/;

// ---- xlsx (zip + xml) 최소 읽기 ----
function unzip(buf) {
  const view=new DataView(buf.buffer)
  const decoder=new TextDecoder()
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
  let remaining=MAX_ENTRY
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (u32(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('엑셀(.xlsx) 파일이 아니에요.');
  const count = u16(eocd + 10);
  let p = u32(eocd + 16);
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    if (u32(p) !== 0x02014b50) throw new Error('엑셀 파일이 깨졌어요.');
    const method = u16(p + 10);
    const csize = u32(p + 20);
    const usize = u32(p + 24);
    const nlen = u16(p + 28);
    const elen = u16(p + 30);
    const clen = u16(p + 32);
    const local = u32(p + 42);
    const name = decoder.decode(buf.subarray(p+46,p+46+nlen));
    entries.set(name, { method, csize, usize, local });
    p += 46 + nlen + elen + clen;
  }
  return {
    names: [...entries.keys()],
    async read(name) {
      const e = entries.get(name);
      if (!e) return null;
      if (e.usize > MAX_ENTRY) throw new Error('엑셀 파일 안의 내용이 너무 커요.');
      const start = e.local + 30 + u16(e.local + 26) + u16(e.local + 28);
      const raw = buf.subarray(start, start + e.csize);
      if((e.method!==0&&e.method!==8)||raw.length!==e.csize)throw Error()
      let stream=new Blob([raw]).stream()
      if(e.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
      let size=0
      const chunks=[]
      for await(const chunk of stream){
        size+=chunk.length
        remaining-=chunk.length
        if(size>e.usize||remaining<0)throw Error()
        chunks.push(chunk)
      }
      if(size!==e.usize)throw Error()
      return new Blob(chunks).text()
    },
  };
}

function unxml(s) {
  return s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (m, e) => (
    e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'amp' ? '&' : e === 'quot' ? '"' : e === 'apos' ? "'"
      : String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))));
}
// <si>, <is> 안의 글자 (후리가나 rPh 는 뺀다)
function runText(x) {
  return unxml([...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
}
function colIndex(ref) {
  const m = /^([A-Z]+)/.exec(ref || '');
  if (!m) return -1;
  let n = 0;
  for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

// 시트들: [{ name, rows: string[][] }]
async function readXlsx(buf) {
  const z = unzip(buf);
  const shared = [];
  const ss = await z.read('xl/sharedStrings.xml');
  if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(runText(m[1]));
  const wb = await z.read('xl/workbook.xml') || '';
  const rels = await z.read('xl/_rels/workbook.xml.rels') || '';
  const target = new Map();
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1]);
    const t = /\bTarget="([^"]+)"/.exec(m[1]);
    if (id && t) target.set(id[1], t[1].startsWith('/') ? t[1].slice(1) : `xl/${t[1]}`);
  }
  const sheets = [];
  for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const name = unxml((/\bname="([^"]*)"/.exec(m[1]) || [])[1] || '');
    const rid = (/\br:id="([^"]+)"/.exec(m[1]) || [])[1];
    const xml = rid && target.has(rid) ? await z.read(target.get(rid)) : null;
    if (!xml) continue;
    const rows = [];
    for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const row = [];
      let next = 0;
      for (const c of (r[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const at = colIndex((/\br="([^"]+)"/.exec(c[1]) || [])[1]);
        const col = at >= 0 ? at : next;
        next = col + 1;
        if (col > 200) continue;
        const type = (/\bt="([^"]+)"/.exec(c[1]) || [])[1];
        const body = c[2] || '';
        let v = '';
        if (type === 'inlineStr') v = runText(body);
        else {
          const vm = /<v>([\s\S]*?)<\/v>/.exec(body);
          if (vm && type === 's') {
            const i = Number(vm[1]);
            if (!Number.isInteger(i) || i < 0 || i >= shared.length) throw new Error(`엑셀 "${name}" 시트의 글자 참조가 깨졌어요.`);
            v = shared[i];
          } else if (vm) v = unxml(vm[1]);
        }
        row[col] = v;
      }
      rows.push(Array.from(row, (x) => x ?? ''));
    }
    sheets.push({ name, rows });
  }
  return sheets;
}

// 머리줄에 "월1 … 금7" 이 있는 시트를 찾는다 (가장 많은 칸)
function findTable(sheets) {
  let best = null;
  for (const sh of sheets) {
    for (let h = 0; h < Math.min(5, sh.rows.length); h++) {
      const head = sh.rows[h];
      const slots = [];
      head.forEach((v, col) => {
        const m = SLOT_RE.exec(String(v));
        if (m) slots.push({ col, weekday: DAYS[m[1]], period: Number(m[2]) });
      });
      if (slots.length < 5) continue;
      const seenSlot = new Set();
      for (const s of slots) {
        const k = `${s.weekday}-${s.period}`;
        if (seenSlot.has(k)) throw new Error(`"${sh.name}" 시트 머리줄에 같은 교시(${head[s.col]})가 두 번 있어요.`);
        seenSlot.add(k);
      }
      const slotCols = new Set(slots.map((s) => s.col));
      let nameCol = head.findIndex((v) => NAME_HEAD.test(String(v).trim()));
      if (nameCol < 0) nameCol = head.findIndex((v, i) => !slotCols.has(i));
      if (nameCol < 0) continue;
      const score = slots.length * (sh.rows.length - h);
      if (!best || score > best.score) best = { score, sheet: sh.name, head: h, nameCol, slots };
      break;
    }
  }
  if (!best) throw new Error('"월1, 월2 …" 머리줄이 있는 시트를 찾지 못했어요.');
  const sh = sheets.find((s) => s.name === best.sheet);
  return { ...best, rows: sh.rows.slice(best.head + 1) };
}

// 띄어쓰기를 무시하고 앞부분이 같으면 떼어낸다
function stripPrefix(s, prefix) {
  const p = prefix.replace(/\s/g, '');
  if (!p) return s;
  let i = 0;
  let k = 0;
  while (i < s.length && k < p.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    if (s[i] !== p[k]) return s;
    i++; k++;
  }
  return k === p.length ? s.slice(i).trim() : s;
}

const cut = (s) => s.trim().slice(0, 20).trim();

// 칸 글자 → { subject, klass, room }
//   "1학년 공통국어2(1-6)"                              → 공통국어2 / 1-6
//   "2학년 동아시아 역사 기행(동아시아 역사 기행 2-8 M)"  → 동아시아 역사 기행 / 2-8 M
//   "3학년 물리학Ⅱ(물리학Ⅱ 물리실 A)"                   → 물리학Ⅱ / 물리실 A
//   "1학년 공통영어2_영어AB 5&8반-3(영어이동교실(1학년))" → 공통영어2 / 영어AB 5&8반-3 / 영어이동교실(1학년)
//   그 밖의 글자는 통째로 과목으로
function parseLesson(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const m = /^(\d)\s*학년\s+(.+)$/.exec(s);
  if (!m) return { subject: cut(s), klass: '', room: '' };
  const grade = m[1];
  const rest = m[2];
  const open = rest.indexOf('(');
  const head = (open < 0 ? rest : rest.slice(0, open)).trim();
  let inner = open < 0 ? '' : rest.slice(open + 1).replace(/\)\s*$/, '').trim();
  const us = head.indexOf('_');
  const subject = us < 0 ? head : head.slice(0, us).trim();
  const level = us < 0 ? '' : head.slice(us + 1).trim();
  let klass;
  let room = '';
  if (level) {
    klass = stripPrefix(level, subject);
    room = inner;
  } else if (/^\d-\d+(\(.+\))?$/.test(inner)) {
    klass = inner;
  } else {
    const left = stripPrefix(inner, subject);
    // 칸 글자가 잘려 과목 이름 중간에서 끝난 경우 ("진로와 직업(진로와 ")
    klass = left === inner && subject.replace(/\s/g, '').startsWith(inner.replace(/\s/g, '')) ? '' : left;
  }
  if (!klass) klass = `${grade}학년`;
  return { subject: cut(subject || s), klass: cut(klass), room: cut(room) };
}

const normName = (s) => String(s || '').normalize('NFC').replace(/\s+/g, '');

// 엑셀 → [{ name, cells: [{ weekday, period, lesson|null }] }]
export async function lookup(file,query){
  if(!file||file.size>10000000)throw Error()
  const table=findTable(await readXlsx(new Uint8Array(await file.arrayBuffer())))
  const matches=table.rows.filter(row=>normName(row[table.nameCol])===normName(query))
  if(!matches.length)return {error:'일치하는 이름이 없습니다. 이름과 파일을 확인하세요.'}
  if(matches.length>1)return {error:'같은 이름이 여럿입니다. 나이스 과목·반을 이용하세요.'}
  return {cells:table.slots.map(({weekday,period,col})=>({weekday,period,lesson:parseLesson(matches[0][col])}))}
}
