import './neistt-logic.js'
export function timetable({modal,chosen,s,esc,week,iso,date}){
 let pending=null,run=0
 modal('시간표 가져오기',`<div class="line"><button type="button" id="teacher">교사 이름 검색</button><button type="button" id="classes">나이스 과목·반</button></div><div id="lookup"></div><div role="status" id="ttmsg"></div><div id="preview"></div>`,()=>{
  if(!pending)return false
  if(q('teacher').getAttribute('aria-pressed')==='true'&&Object.values(s.tt).some(Boolean)&&!confirm('기존 시간표와 직접 입력한 보강을 교체할까요?'))return false
  s.tt=pending;return true
 })
 const dlg=document.querySelector('#popup'),q=id=>dlg.querySelector('#'+id)
 const area=q('lookup'),msg=q('ttmsg'),preview=q('preview'),apply=dlg.querySelector('.primary')
 apply.textContent='시간표 적용'
 const reset=()=>{pending=null;apply.disabled=true;preview.replaceChildren();msg.textContent=''}
 const valid=n=>dlg.open&&n===run&&area.isConnected
 function show(cells,teacher=false){
  reset()
  let added=0,changed=0,skipped=0
  const next=teacher?{}:{...s.tt}
  for(const {weekday,period,lesson} of cells){
   if(!lesson)continue
   if(weekday<1||weekday>5||period<1||period>7){skipped++;continue}
   const key=week[weekday]+period
   next[key]=[lesson.subject,lesson.klass].filter(Boolean).join(' ')
   added++
  }
  if(!added){msg.textContent='적용할 수업이 없습니다.';return}
  for(const [k,v] of Object.entries(s.tt))if(v&&next[k]!==v)changed++
  msg.textContent=`${added}개 수업 · 기존 칸 ${changed}개 변경${skipped?' · 범위 밖 '+skipped+'개 제외':''}`
  preview.innerHTML='<table><tr><th></th>'+week.slice(1,6).map(w=>'<th>'+w+'</th>').join('')+'</tr>'+Array.from({length:7},(_,i)=>'<tr><th>'+(i+1)+'</th>'+week.slice(1,6).map(w=>{const k=w+(i+1);return '<td>'+esc(next[k]||'–')+'</td>'}).join('')+'</tr>').join('')+'</table><p class="sub">'+(teacher?'기존 주간 시간표 전체를 위 내용으로 교체합니다.':'선택한 수업 칸만 덮어쓰며 나머지는 유지합니다.')+'</p>'
  pending=next;apply.disabled=false
 }
 function mode(teacher){
  ++run;reset()
  q('teacher').setAttribute('aria-pressed',teacher)
  q('classes').setAttribute('aria-pressed',!teacher)
  if(teacher){
   area.innerHTML='<p class="sub">학교에서 받은 전체교사 시간표 엑셀을 선택하세요. 이 기기에서만 검색하며 적용한 수업만 저장합니다.</p><label>이름<input id="who" autocomplete="off" maxlength="40" placeholder="본인 이름"></label><label>전체교사 시간표 (.xlsx)<input type="file" id="book" accept=".xlsx"></label><button type="button" id="find">내 시간표 찾기</button>'
   const who=q('who'),book=q('book')
   who.oninput=book.onchange=()=>{run++;reset()}
   q('find').onclick=async()=>{
    const n=++run;reset()
    if(!who.value.trim()){msg.textContent='이름을 입력하세요.';who.focus();return}
    if(!book.files.length){msg.textContent='학교 시간표 파일을 선택하세요.';return}
    msg.textContent='이 기기에서 시간표를 확인하고 있습니다.'
    try{
     const {lookup}=await import('./teacher-local.js')
     const result=await lookup(book.files[0],who.value)
     if(!valid(n))return
     if(result.error){msg.textContent=result.error;return}
     show(result.cells,true)
    }catch{if(valid(n))msg.textContent='파일을 읽지 못했습니다. 월1~금7 교시가 있는 학교 양식의 .xlsx 파일을 선택하세요.'}
   }
   who.focus()
  }else{
   area.innerHTML='<p class="sub">나이스 공개 시간표에는 교사 이름이 없습니다. 수업이 있는 주를 고르고 담당 과목·반을 선택하세요.</p><label>기준일<input type="date" id="on"></label><button type="button" id="find">해당 주 조회</button><div id="choices"></div>'
   const on=q('on'),choices=q('choices'),logic=window.NeisTtLogic
   on.value=chosen
   on.oninput=()=>{run++;reset();choices.replaceChildren()}
   q('find').onclick=async()=>{
    const n=++run;reset();choices.replaceChildren()
    if(!on.value)return
    const d=date(on.value);d.setDate(d.getDate()-(d.getDay()+6)%7)
    const mon=iso(d)
    msg.textContent='나이스 조회 중…'
    try{
     const weeks=await (await fetch('./weeks.json')).json()
     if(!valid(n))return
     if(!weeks[mon]){
      const dates=Object.keys(weeks).sort().reverse()
      msg.textContent=dates.length?'준비된 주를 선택하세요.':'등록한 주가 없습니다. 시간표에서 수업을 직접 입력할 수 있습니다.'
      for(const date of dates){
       const btn=document.createElement('button');btn.type='button';btn.textContent=date
       btn.onclick=()=>{on.value=date;q('find').click()}
       choices.append(btn)
      }
      return
     }
     const response=Response.json(weeks[mon])
     if(!response.ok)throw Error()
     const rows=logic.oneTerm(await response.json()).rows
     if(!valid(n))return
     const opts=logic.offerings(rows,logic.subjects(rows).map(x=>x.subject))
     reset()
     if(!opts.length){msg.textContent='해당 주에 수업이 없습니다. 다른 주를 선택하세요.';return}
     choices.innerHTML='<p>'+mon+' 시작 주 · 월~금</p><input id="filter" placeholder="과목 또는 반 검색"><div id="options"></div>'
     const list=q('options')
     list.innerHTML=opts.map((o,i)=>'<label><input type="checkbox" value="'+i+'">'+esc(o.subject+' · '+o.label+' ('+o.hours+'교시분)')+'</label>').join('')
     q('filter').oninput=e=>{for(const el of list.children)el.hidden=!el.textContent.includes(e.target.value.trim())}
     list.onchange=()=>{
      const keys=[...list.querySelectorAll(':checked')].map(el=>opts[el.value].key)
      const {cells,conflicts,skipped}=logic.toCells(rows,keys,7)
      reset()
      if(conflicts){msg.textContent='수업 시간이 겹칩니다. 선택한 과목과 반을 확인하세요.';return}
      if(keys.length)show(cells)
      if(skipped)msg.textContent+=' · 7교시 이후 '+skipped+'칸 제외'
     }
    }catch{if(valid(n))msg.textContent='나이스 시간표 조회 실패. 다시 시도하세요.'}
   }
  }
 }
 area.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.tagName==='INPUT'&&e.target.type!=='file'){e.preventDefault();if(e.target.id!=='filter'&&e.target.type!=='checkbox')q('find').click()}}
 dlg.addEventListener('close',()=>{run++;area.replaceChildren();preview.replaceChildren()},{once:true})
 q('teacher').onclick=()=>mode(true);q('classes').onclick=()=>mode(false);mode(true)
}
