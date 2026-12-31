import {schoolData} from './school.js'
import {lounge} from './lounge.js'
import {calendar} from './calendar.js'
import {place,planner,enable} from './rect.js'
import {timetable} from './import-tt.js'
import {renderProjects,projectTasks} from './projects.js'
const $=q=>document.querySelector(q),main=$('main'),pop=$('#popup')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=n=>`<i class="ico" style="--i:url(./icons/${n}.svg)"></i>`
const btn=(id,n,label,more='')=>`<button class="ib ${more}" data-a="${id}" title="${label}" aria-label="${label}">${icon(n)}</button>`
const pad=n=>String(n).padStart(2,'0'),iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-'),today=()=>iso(new Date()),date=s=>new Date(s+'T12:00:00'),week=[...'일월화수목금토']
let rangeStart,rangeDays=30
let chosen=today(),page='',serial=0,timer
const names={cal:'월간 달력',agenda:'다가오는 일정',tt:'주간 시간표',meal:'급식',note:'메모',clip:'복사 보관함',news:'교무실 소식'}
const defaults=()=>Object.keys(names).map(id=>({id,size:['cal','agenda'].includes(id)?6:4,show:id!=='clip'&&id!=='news'}))
const key='yi-home-v1'
let s=JSON.parse(localStorage.getItem(key)||'null')||{layout:defaults(),items:[],note:'',tt:{},clips:[]}
function migrate(){
 if(!s.layout.some(x=>x.id==='todo'))return
 const standard=s.layout.every(x=>x.size===4)&&s.layout.map(x=>x.id).join()==='cal,agenda,todo,tt,meal,note,clip'
 s.layout=s.layout.filter(x=>x.id!=='todo')
 for(const x of s.layout)if(standard&&['cal','agenda'].includes(x.id))x.size=6
 if(!s.layout.some(x=>x.show))s.layout.find(x=>x.id==='agenda').show=true
 save()
}
migrate()
function tell(m){const o=$('output');o.hidden=false;o.textContent=m;clearTimeout(timer);timer=setTimeout(()=>o.hidden=true,3000)}
function save(){try{localStorage.setItem(key,JSON.stringify(s))}catch{tell('저장 공간이 부족합니다. 변경을 저장하지 못했습니다.')}}
const palette={학사:['#129478','#edf9f4'],개인:['#574cde','#f0efff'],프로젝트:['#df8524','#fff5e6']}
const dot=k=>`<i class="dot" style="--dot:${palette[k][0]}"></i>`
const cache={},pending=new Set(),failed=new Map()
let activeKeys=new Set()
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&iso(date(v))===v
const validRows=v=>Array.isArray(v?.rows)&&v.rows.every(r=>r&&validDate(r.date)&&typeof r.title==='string')
const cleanRows=rows=>rows.map(r=>({date:r.date,title:r.title,label:typeof r.label==='string'?r.label:''}))
function data(m,t,retry=false){
 const k=m+t
 if(!cache[k]&&!failed.has(k))try{const v=JSON.parse(localStorage.getItem('yi-'+k)||'null');if(validRows(v)&&Number.isFinite(v.time)&&v.time<=Date.now())cache[k]={time:v.time,rows:cleanRows(v.rows)}}catch{}
 if(!pending.has(k)&&(retry||!failed.has(k)||performance.now()-failed.get(k)>=60000)&&(failed.has(k)||!cache[k]||Date.now()-cache[k].time>3600000)){
 pending.add(k)
 const ctl=new AbortController(),limit=setTimeout(()=>ctl.abort(),30000);schoolData(m,t,{signal:ctl.signal}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{if(!validRows(v))throw Error();cache[k]={time:Date.now(),rows:cleanRows(v.rows)};failed.delete(k);try{localStorage.setItem('yi-'+k,JSON.stringify(cache[k]))}catch{}}).catch(()=>{const at=performance.now(),quiet=retry&&failed.has(k);failed.set(k,at);setTimeout(()=>{if(page==='home'&&activeKeys.has(k)&&failed.get(k)===at)data(m,t,true)},60000);return quiet}).then(quiet=>{clearTimeout(limit);pending.delete(k);if(page==='home'&&!quiet)board(true)})
 }
 return cache[k]?.rows||[]
}
function menu(text){
 if(s.numbers)return text
 return text.replace(/\s*\(\s*(?:[1-9]|1\d)(?:\s*\.\s*(?:[1-9]|1\d))*\s*\.?\s*\)/g,'').replace(/\s*·\s*/g,' · ').trim()
}
function lessonCell(k){
 const full=s.tt[k]||''
 const code=full.match(/\s([A-Z])$/u)?.[1]||''
 const base=code?full.slice(0,-2).trim():full
 const parts=base.match(/^(.+?)\s+((?:\S+\/)?\d+(?:-\d+|학년).*?)$/u)||(code?base.match(/^(.+)\s+(\S+)$/u):null)
 const subject=parts?parts[1]:base
 const short=subject.replace(/인공지능\s*수학/g,'AI수학')
 const group=parts?parts[2]:''
 const label=k[0]+'요일 '+k[1]+'교시 · '+(full||'수업 추가')
 const main=short===subject?esc(subject):`<span class="subject-long">${esc(subject)}</span><span class="subject-short">${esc(short)}</span>`
 return `<td><button data-a="tt:${k}" title="${esc(label)}" aria-label="${esc(label)}" class="${full?'filled':''}"><span class="subject">${main}</span>${group||code?`<span class="classroom"><span>${esc(group)}</span>${code?`<b class="tt-block" aria-label="${code} 블록">${code}</b>`:""}</span>`:''}</button></td>`
}
function board(part=false){
 place(s.layout)
 const d=date(chosen),y=d.getFullYear(),m=d.getMonth(),start=new Date(y,m,1),last=new Date(y,m+1,0).getDate(),prefix=chosen.slice(0,8),month=y+pad(m+1)
 if(rangeStart!==chosen){rangeStart=chosen;rangeDays=30}
 const endDate=date(chosen)
 endDate.setDate(endDate.getDate()+rangeDays-1)
 const until=iso(endDate)
 const months=[]
 for(let cursor=new Date(y,m,1);cursor<=endDate;cursor.setMonth(cursor.getMonth()+1)){
  months.push(cursor.getFullYear()+pad(cursor.getMonth()+1))
 }
 activeKeys=new Set([...months.map(k=>k+'event'),month+'meal'])
 const school=months.flatMap(k=>data(k,'event')).filter(r=>r.title!=='토요휴업일')
 const events=[...school.map(r=>({...r,k:'학사'})),...s.items.map(r=>({...r,k:'개인'})),...projectTasks().filter(r=>!r.example).map(r=>({...r,k:'프로젝트'}))].filter(r=>r.date&&!r.done).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
 const list=events.filter(r=>r.date>=chosen&&r.date<=until)
 const earlier=s.items.filter(r=>r.task&&!r.done&&r.date<chosen).sort((a,b)=>a.date.localeCompare(b.date))
 const complete=s.items.filter(r=>r.task&&r.done).sort((a,b)=>b.date.localeCompare(a.date))
 const taskRow=(r,stamp=false)=>`<div class="task-row"><input type="checkbox" aria-label="완료" data-check="${r.id}" ${r.done?'checked':''}><button class="event ${r.done?'done':''}" data-a="edit:${r.id}">${stamp?esc(r.date)+' ':''}${esc(r.time||'')} ${esc(r.title)}<small>할 일</small></button></div>`
 const group=(rows,label)=>rows.length?`<details class="task-group"><summary>${label} · ${rows.length}</summary>${rows.map(r=>taskRow(r,true)).join('')}</details>`:''
 const meals=data(month,'meal').filter(r=>r.date===chosen)
 const status=t=>(t==='event'?months:[month]).some(k=>failed.has(k+t))?'<button data-a="retry">나이스 갱신 실패 · 재시도</button>':(t==='event'?months:[month]).some(k=>pending.has(k+t))?'나이스 조회 중…':''
 const title=(n,label,actions='')=>`<h2>${icon(n)}${label}<span class="end line">${actions}</span></h2>`
 const cards={
 cal:()=>title('calendar-days',`${y}년 ${m+1}월`,btn('prev','chevron-left','이전 달')+'<button data-a="today">오늘</button>'+btn('next','chevron-right','다음 달'))+calendar({week,start,last,prefix,pad,chosen,today,events,dot,palette,esc}),
 agenda:()=>title('list-filter',names.agenda,'<button class="newtask" data-a="newtask">＋ 할 일</button>'+btn('add','plus','일정 추가'))+`<div class="scroll">${status('event')}${group(earlier,'선택일 이전 미완료')}${group(complete,'완료한 할 일')}${list[0]?.date!==chosen?'<div class="day">'+chosen.slice(5).replace('-','.')+' · 일정 없음</div>':''}${list.map((r,i)=>{
  const c=palette[r.k],a=r.k==='개인'?'edit:'+r.id:r.k==='프로젝트'?(r.sharedId?'shared:'+r.sharedId:'projects'):'school:'+r.date
  const label=r.date===today()?'오늘':r.date.slice(5).replace('-','.')
  const when=r.date!==list[i-1]?.date?`${label} <small>${week[date(r.date).getDay()]}</small>`:''
  const entry=r.task?taskRow(r):`<button class="event" data-a="${esc(a)}" style="--dot:${c[0]};--bg:${c[1]}"><span>${r.sharedId?esc(r.project)+' · ':''}${esc(r.time||'')} ${esc(r.title)}</span><small>${r.k}</small></button>`
  return `<div class="dated ${r.date===today()?'is-today':''}"><time datetime="${esc(r.date)}" title="${esc(r.date)}">${when}</time>${entry}</div>`
 }).join('')}<div class="range-end"><div class="sub">${chosen} ~ ${until} · ${rangeDays}일</div><button data-a="more">다음 30일 더 보기</button>${rangeDays>30?'<button data-a="less">처음 30일만</button>':''}</div></div>`,
 tt:()=>title('school',names.tt,'<button class="newtask" data-a="importtt">시간표 가져오기</button>')+'<table><tr><th></th>'+week.slice(1,6).map(w=>'<th>'+w+'</th>').join('')+'</tr>'+Array.from({length:7},(_,i)=>'<tr><th>'+(i+1)+'</th>'+week.slice(1,6).map(w=>lessonCell(w+(i+1))).join('')+'</tr>').join('')+'</table>',
 meal:()=>title('utensils',`${m+1}월 ${d.getDate()}일 급식`,meals.length?`<button data-a="numbers" aria-pressed="${!!s.numbers}">알레르기 번호 ${s.numbers?'숨기기':'보기'}</button>`:'나이스')+status('meal')+(meals.map(r=>`<div class="meal"><b>${esc(r.label)}</b><br>${esc(menu(r.title))}</div>`).join('')||(!status('meal')?'<div class="empty">등록된 급식이 없습니다.</div>':'')),
 note:()=>title('sticky-note',names.note,'<small class="sub">자동 저장</small>')+`<textarea id="note" placeholder="잊지 말아야 할 내용을 적어두세요.">${esc(s.note)}</textarea>`,
 news:()=>title('messages-square',names.news,'<button data-room>대화 열기</button>')+'<div id="news-feed"></div>',
 clip:()=>title('clipboard',names.clip,btn('clip','plus','문구 추가'))+'<div class="scroll">자주 쓰는 문구를 눌러 복사하세요.'+s.clips.map((v,i)=>`<div class="row"><button data-a="copy:${i}">${esc(v)}</button>${btn('remove:'+i,'x','지우기','end')}</div>`).join('')+'</div>'
 }
 const card=id=>cards[id]().replace('</h2>',btn('hide:'+id,'x',names[id]+' 카드 숨기기','hide-card')+'</h2>')
 if(part){for(const id of ['agenda','cal','meal']){const el=$('#card-'+id);if(el)el.innerHTML=card(id)}return}
 $('.board').innerHTML=s.layout.map((x,i)=>{
  if(!x.show&&!x.reserved)return ''
  const size=`data-slot="${i}" class="${x.show?'panel':'vacant'} ${x.size>6?'wide':''}" style="--size:${x.size}"`
  return x.show?`<section id="card-${x.id}" ${size}>${card(x.id)}</section>`:`<div ${size}><span>여기에 놓기</span></div>`
 }).join('')
 paginate()
 room.feed()

}
function modal(title,html,submit,del){
 pop.innerHTML=`<form><h2>${title}</h2>${html}<footer class="line">${del?'<button type="button" id="del">삭제</button>':''}<button class="end" type="button" id="cancel">취소</button><button class="primary">저장</button></footer></form>`
 $('#cancel').onclick=()=>pop.close()
 if(del)$('#del').onclick=()=>{if(confirm('삭제할까요?')){del();pop.close();save();if(page==='home')board();else tell('개인 일정에 저장했습니다.')}}
 pop.querySelector('form').onsubmit=e=>{e.preventDefault();if(submit(Object.fromEntries(new FormData(e.target)))===false)return;pop.close();save();if(page==='home')board();else tell('개인 일정에 저장했습니다.')}
 pop.showModal()
}
function edit(id,task=false,text=""){
 const r=s.items.find(v=>v.id===id)||{date:chosen,task,title:text.replace(/\s+/g,' ').trim().slice(0,100)}
 modal((r.task?'할 일':'일정')+(id?' 수정':' 추가'),`${text?'<p class="sub">Slack 글에서 가져온 첫 100자입니다. 저장하면 이 브라우저의 개인 일정에만 남습니다.</p>':''}<label>내용<input name="title"  maxlength="100" required pattern=".*\\S.*" value="${esc(r.title)}"></label><label>${r.task?"마감일":"날짜"}<input type="date" min="2000-01-01" max="2099-12-31" name="date" required value="${r.date}"></label><label>시각 (선택)<input type="time" name="time" value="${r.time||''}"></label>${r.task?'<p class="sub">마감일에 달력과 일정표에도 표시됩니다. 완료한 항목은 일정표에서 다시 열 수 있습니다.</p>':'<label class="taskcheck"><input id="task" type="checkbox" name="task" > 할 일로 등록 (완료 체크 가능)</label>'}`,v=>{Object.assign(r,v,{task:!!(r.task||v.task),done:!!r.done});if(!id){r.id=crypto.randomUUID();s.items.push(r)}chosen=r.date},id?()=>s.items=s.items.filter(x=>x!==r):null)
}
// Width belongs to the slot, not its contents.
function swapSlots(slots,i,j){
 const a=slots[i],b=slots[j]
 const at=(r,pos)=>({...r,size:pos.size,x:pos.x,y:pos.y,h:pos.h,reserved:Number.isInteger(pos.x)})
 slots[i]=at(b,a);slots[j]=at(a,b)
 for(const index of [i,j])if(slots[index].show&&!slots[index].reserved)enable(slots,index)
}
main.addEventListener('pointerdown',e=>{
 const heading=e.target.closest('.board .panel h2')
 if(!heading||e.target.closest('button,input,select,a')||!e.isPrimary||e.button!==0)return
 const source=heading.closest('[data-slot]'),grid=source.parentElement
 const i=+source.dataset.slot
 let target,ghost
 source.setPointerCapture(e.pointerId)
 function hover(ev){
  if(!ghost){
   if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<6)return
   ghost=document.createElement('div')
   ghost.className='drag-label'
   ghost.textContent=names[s.layout[i].id]
   document.body.append(ghost)
   grid.classList.add('dragging')
   source.classList.add('lifting')
  }
  ghost.style.transform=`translate(${ev.clientX+10}px,${ev.clientY+10}px)`
  target?.classList.remove('landing')
  target=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('.board [data-slot]')
  if(target!==source)target?.classList.add('landing')
 }
 function finish(ev){
  if(ev.pointerId!==undefined&&ev.pointerId!==e.pointerId)return
  if(ev.type==='pointerup')hover(ev)
  ghost?.remove()
  source.classList.remove('lifting')
  target?.classList.remove('landing')
  grid.classList.remove('dragging')
  listeners.abort()
  if(source.hasPointerCapture(e.pointerId))source.releasePointerCapture(e.pointerId)
  if(ghost&&ev.type==='pointerup'&&target&&target!==source&&grid.isConnected){
   swapSlots(s.layout,i,+target.dataset.slot)
   save();board()
  }
 }
 const listeners=new AbortController(),opts={signal:listeners.signal}
 window.addEventListener('pointermove',ev=>{if(ev.pointerId===e.pointerId)hover(ev)},opts)
 for(const type of ['pointerup','pointercancel','lostpointercapture','blur'])window.addEventListener(type,finish,opts)
 window.addEventListener('keydown',ev=>{if(ev.key==='Escape')finish(ev)},opts)
})
function layout(){
 let draft=structuredClone(s.layout)
 if(!draft.some(o=>o.id==='news'))draft.push(defaults().find(o=>o.id==='news'))
 let picked=Math.max(0,draft.findIndex(x=>x.id==='agenda'))
 const templates=[
  ['reset','기본형','달력과 일정 나란히',[['cal',0,0,3],['agenda',3,0,3],['tt',0,1,2],['meal',2,1,2],['note',4,1,2]]],
  ['tall','일정 중심','오른쪽에 긴 일정표',[['cal',0,0,2],['tt',2,0,2],['agenda',4,0,2,2],['meal',0,1,2],['note',2,1,2]]],
  ['bigcal','달력 중심','큰 달력과 일정·시간표',[['cal',0,0,3,2],['agenda',3,0,3],['tt',3,1,3]]],
  ['staffday','교무실 중심','왼쪽에 긴 소식함',[['news',0,0,2,2],['cal',2,0,2],['agenda',4,0,2],['tt',2,1,2],['note',4,1,2]]],
  ['allcards','한눈에 보기','기본 카드와 복사 보관함',[['cal',0,0,2],['agenda',2,0,2],['tt',4,0,2],['meal',0,1,2],['note',2,1,2],['clip',4,1,2]]],
  ['classday','수업 중심','큰 시간표와 달력·일정',[['tt',0,0,3,2],['cal',3,0,3],['agenda',3,1,3]]],
  ['deskday','메모 중심','긴 메모와 복사 보관함',[['note',0,0,2,2],['agenda',2,0,2],['cal',4,0,2],['clip',2,1,2],['meal',4,1,2]]]
 ]
 function preset(cells){
  const cards=cells.map(([id,x,y,w,h=1])=>({id,x,y,size:2*w,h,show:true}))
  return cards.concat(defaults().filter(o=>!cards.some(c=>c.id===o.id)).map(o=>({...o,show:false})))
 }
 const shortNames={cal:"달력",agenda:"일정",tt:"시간표",note:"메모",clip:"복사",news:"소식",meal:"급식"}
 const choices=templates.map(([id,label,description,cells])=>`<button type="button" id="${id}"><span class="thumb" aria-hidden="true">${cells.map(([k,x,y,w,h=1])=>`<i class="mini-${k}" style="grid-column:${x+1}/span ${w};grid-row:${y+1}/span ${h}">${shortNames[k]}</i>`).join('')}</span><b>${label}</b><small>${description}</small></button>`).join('')
 modal('화면 편집',`<div class="templates">${choices}</div><p class="sub">좁은 화면에서는 카드가 여러 쪽으로 나뉩니다. 숨긴 카드의 내용은 유지됩니다.</p><div id="widgets"></div><div id="matrix"></div>`,()=>{
  if(!draft.some(x=>x.show)){alert('한 개 이상 선택하세요.');return false}
  s.layout=draft;sheet=0
 })
 const grid=$('#widgets')
 function customized(){
  for(const b of pop.querySelectorAll('.templates button'))b.setAttribute('aria-pressed','false')
 }
 grid.onchange=customized
 $('#matrix').addEventListener('arranged',customized)
 function move(i,j){
  if(i===j||j<0||j>=draft.length)return
  swapSlots(draft,i,j);picked=j;draw()
 }
 function draw(){
  grid.innerHTML=draft.map((x,i)=>`<section class="tile" data-idx="${i}" style="--span:${x.size}">
   <div class="line"><input aria-label="${names[x.id]}" type="checkbox" ${x.show?'checked':''}>
   <div class="grip">${icon('grip-vertical')}${names[x.id]}</div></div>
   <div class="line"><button type="button" class="end" aria-label="앞으로" ${i?'':'disabled'}>←</button><button type="button" aria-label="뒤로" ${i===draft.length-1?'disabled':''}>→</button></div></section>`).join('')
  place(draft)
  for(const [id,,,cells] of templates){
   const match=draft.filter(o=>o.show).length===cells.length&&cells.every(([k,x,y,w,h=1])=>draft.some(o=>o.show&&o.id===k&&o.x===x&&o.y===y&&o.h===h&&o.size===2*w))
   $('#'+id).setAttribute('aria-pressed',match)
  }
  const update=planner($('#matrix'),draft,names,picked,move)
  Array.from(grid.children).forEach((tile,i)=>{
   tile.querySelector('input').onchange=e=>{
    if(e.target.checked)enable(draft,i)
    else {draft[i].show=false;draft[i].reserved=true}
    picked=i;update(i,true)
   }

   tile.querySelectorAll('button').forEach((button,j)=>button.onclick=()=>move(i,i+(j?1:-1)))
   const grip=tile.querySelector('.grip')
   grip.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return
    grip.setPointerCapture(e.pointerId)
    tile.classList.add('moving')
    let target,dragging=false
    function locate(ev){
     if(!dragging&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<5)return
     dragging=true
     update.drop(i,ev,false)
     target?.classList.remove('dropzone')
     target=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('#widgets .tile')
     if(target!==tile)target?.classList.add('dropzone')
    }
    grip.onpointermove=locate
    grip.onlostpointercapture=grip.onpointercancel=grip.onpointerup=ev=>{
     if(ev.type==='pointerup')locate(ev)
     tile.classList.remove('moving');target?.classList.remove('dropzone')
     grip.onpointermove=grip.onpointerup=grip.onlostpointercapture=grip.onpointercancel=null
     if(ev.type!=='pointerup')return update.clear()
     if(!dragging){picked=i;update(i,true);return}
     if(target)move(i,+target.dataset.idx)
     else if(update.drop(i,ev,true))picked=i
    }
   }
  })
 }
 for(const [id,,,cells] of templates){
  $('#'+id).onclick=()=>{
   draft=preset(cells)
   picked=draft.findIndex(o=>o.id===(({staffday:'news',bigcal:'cal',classday:'tt',deskday:'note'}[id]||'agenda')))
   draw()
  }
 }
 draw()
}
main.addEventListener('input',e=>{if(e.target.id==='note'){s.note=e.target.value;save()}})
main.addEventListener('change',e=>{if(e.target.dataset.check){s.items.find(r=>r.id===e.target.dataset.check).done=e.target.checked;save();board(true)}})
main.addEventListener('click',e=>{
 if(page!=='home')return
 const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return
 const [k,v]=a.split(':')
 if(k==='more'||k==='less'){
  rangeDays=k==='more'?rangeDays+30:30
  const scroll=$('#card-agenda')
  const pos=scroll.scrollTop
  board(true)
  scroll.scrollTop=k==='more'?pos:0
  return
 }
 if(['today','day','prev','next','school'].includes(k)){rangeDays=30;$('#card-agenda')?.scrollTo(0,0)}
 if(k==='backSheet'||k==='nextSheet')return showSheet(sheet+(k==='nextSheet'?1:-1))
 if(k==='hide'){
  const previous=sheet
  if(s.layout.filter(x=>x.show).length===1){tell('마지막 카드입니다. 화면 편집에서 다른 카드를 먼저 켜세요.');return}
  Object.assign(s.layout.find(x=>x.id===v),{show:false,reserved:true})
  save();board()
  tell(names[v]+' 카드를 숨겼습니다.')
  const undo=document.createElement('button')
  undo.textContent='되돌리기'
  const out=$('output')
  undo.onclick=()=>{
   s.layout.find(x=>x.id===v).show=true
   save();out.hidden=true
   if(page==='home'){sheet=previous;board()}
  }
  out.append(undo)
  clearTimeout(timer);timer=setTimeout(()=>out.hidden=true,7000)
  return
 }
 if(k==='layout')return layout()
 if(k==='newtask')return edit(null,true)
 if(k==='add'||k==='edit')return edit(v)

 if(k==='projects'){location.hash='projects';return}
 if(k==='importtt')return timetable({modal,chosen,s,esc,week,iso,date})
 if(k==='tt')return modal(v[0]+'요일 '+v[1]+'교시',`<label>수업명 · 반 · 블록 (비우면 삭제)<input placeholder="예) 인공지능 수학 2-1 L" maxlength="64" name="text" value="${esc(s.tt[v])}"></label>`,o=>s.tt[v]=o.text.trim())
 if(k==='clip')return modal('문구 추가','<label>복사할 문구<textarea name="text" required maxlength="3000"></textarea></label>',o=>s.clips.unshift(o.text))
 if(k==='copy')return (navigator.clipboard?.writeText?.(s.clips[v])??Promise.reject()).then(()=>tell('복사했습니다')).catch(()=>tell('복사 권한을 확인하세요'))
 if(k==='remove'){s.clips.splice(+v,1);save()}
 if(k==='numbers'){s.numbers=!s.numbers;save();return board(true)}
 if(k==='retry')failed.clear()
 if(k==='today')chosen=today()
 if(k==='day'||k==='school'){chosen=v;$('#card-agenda')?.scrollTo(0,0)}
 if(['next','prev'].includes(k)){let d=date(chosen);d.setDate(1);d.setMonth(d.getMonth()+(k==='next'?1:-1));if(d.getFullYear()>=2000&&d.getFullYear()<2100)chosen=iso(d)}
 board()
})
function tick(){const c=$('#clock');if(c)c.textContent=new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})}
async function render(){

 const n=++serial
 page=['projects','tools'].includes(location.hash.slice(1))?location.hash.slice(1):'home'
 $('nav').innerHTML=[['home','layout-dashboard','홈'],['projects','folders','프로젝트'],['room','messages-square','교무실'],['tools','wrench','사무 도구']].map(([p,i,t])=>`<button class="ib ${page===p?'active':''}" data-p="${p}">${icon(i)}${t}</button>`).join('')
 resizeGrid.disconnect();main.replaceChildren();window.scrollTo(0,0)
 if(page==='projects')return renderProjects(main,{shared:true})
 if(page==='tools'){const mod=await import('./tools.js');if(n===serial)mod.renderTools(main);return}
 main.innerHTML=`<div class="line headline"><h1>${new Date().toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'long'})}</h1><span class="clock" id="clock"></span><span class="end"></span><span id="pager" hidden></span><button class="action" data-a="layout">${icon('sliders-horizontal')}화면 편집</button><button class="action primary" data-a="add">${icon('plus')}일정 추가</button></div><div class="board"></div>`
 tick();board();;resizeGrid.observe($(".board"))
}
$('nav').onclick=e=>{const p=e.target.closest('button')?.dataset.p;if(p==='room')return room.toggle();if(p)location.hash=p}
window.onhashchange=render
window.onstorage=e=>{if(e.key===key&&e.newValue){s=JSON.parse(e.newValue);migrate();if(page==='home')board()}else if(page==='home'&&e.key==='yi-projects')board(true)}
let day=today(),stale=false
setInterval(()=>{tick();if(day!==today()){if(chosen===day)chosen=today();day=today();stale=true}if(stale&&!pop.open){stale=false;if(page==='home')render()}},15000)

// Keep cards on fixed-height sheets. Narrow windows use fewer columns.
let sheet=0, pages=[]
function paginate(){
 const grid=$('.board')
 if(!grid)return
 const mobile=matchMedia('(max-width:730px)').matches
 const mid=matchMedia('(max-width:1050px)').matches
 const maxRows=grid.clientHeight<(mobile?525:395)?1:2
 pages=[[]]
 const desktop=!mid&&maxRows===2
 grid.classList.toggle('fixed-grid',desktop)
 for(const el of grid.children){el.style.removeProperty('grid-column');el.style.removeProperty('grid-row')}
 if(desktop){
  const byPage=new Map()
  for(const el of grid.children){
   const slot=s.layout[+el.dataset.slot],index=Math.floor(slot.y/2)
   if(!byPage.has(index))byPage.set(index,[])
   el.style.gridColumn=(slot.x*2+1)+' / span '+slot.size
   el.style.gridRow=(slot.y%2+1)+' / span '+slot.h
   byPage.get(index).push({el,row:2})
  }
  pages=[...byPage.keys()].sort((a,b)=>a-b).map(k=>byPage.get(k))
  showSheet(Math.min(sheet,pages.length-1));return
 }
 let row=1,used=0
 for(const el of grid.children){
  const width=mobile?12:mid?(el.classList.contains('wide')?12:6):Number(el.style.getPropertyValue('--size'))
  if(used+width>12){row++;used=0}
  if(row>maxRows){pages.push([]);row=1}
  pages.at(-1).push({el,row})
  used+=width
 }
 sheet=Math.min(sheet,pages.length-1)
 showSheet(sheet)
}
function showSheet(index){
 sheet=index
 const grid=$('.board'),pager=$('#pager')
 for(const [i,group] of pages.entries())for(const {el} of group)el.hidden=i!==sheet
 grid.style.gridTemplateRows='repeat('+pages[sheet].at(-1).row+',minmax(0,1fr))'
 pager.hidden=pages.length===1
 pager.innerHTML=btn('backSheet','chevron-left','이전 카드 화면')+'<span>'+(sheet+1)+' / '+pages.length+'</span>'+btn('nextSheet','chevron-right','다음 카드 화면')
 for(const [i,b] of [...pager.querySelectorAll('button')].entries()){
  const target=sheet+(i?1:-1)
  b.disabled=!pages[target]
  if(!b.disabled)b.title=pages[target].map(({el})=>names[el.id.slice(5)]||'빈칸').join(' · ')
 }
}
const room=lounge((text,task)=>edit(null,task,text),()=>{if(page==='home'){board();}},()=>{
 const i=pages.findIndex(g=>g.some(({el})=>el.id==='card-news'&&el.isConnected))
 if(page!=='home'||i<0)return false
 showSheet(i);return true
})
const resizeGrid=new ResizeObserver(paginate)

render()
