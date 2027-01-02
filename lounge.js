import {sameWindow,hasResponse,explain} from './direct.js'
import {clientId} from './config.js'
import {connectAccount,slackRequest as api} from './projects.js'
import {mountChat} from './chat.js'
const sid=()=>sessionStorage.getItem('yi-slack-session')
const key='yi-brief-channel'
const nameKey='yi-brief-label'
const homeKey='yi-login-home' // 홈 카드에서 시작한 로그인 표시
const draftKey='yi-brief-drafts' // 로그인이 끊긴 동안만 이 탭에 쓰던 글 보관
const lostRoom=['channel_changed','not_in_channel','missing_scope','invalid','channel_not_found','is_archived']
const roomKey='yi-brief-room' // 이 기기에서 마지막으로 고른 업무방 번호만 기억
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el}
export function lounge(capture,onLogin,reveal=()=>true){
 const panel=document.createElement('aside')
 panel.id='lounge'
 panel.hidden=true
 panel.setAttribute('aria-label','교무실')
 document.body.append(panel)
 let account=sid(),stop,round=0,seq=0,last=null
 const channel=()=>sessionStorage.getItem(key)||''
 function close(){
  if([...panel.querySelectorAll('textarea')].some(t=>t.value.trim())&&!confirm('작성 중인 글을 지우고 닫을까요?'))return
  round++;stop?.();stop=null;panel.hidden=true;panel.replaceChildren()
  document.querySelector('[data-p=room]')?.focus()
  last=null;feed()
 }
 function show(focusTs){
  const id=++round
  stop?.();stop=null
  panel.hidden=false
  panel.innerHTML=`<div class="line room-top"><strong>교무실</strong><button class="end" aria-label="교무실 닫기">닫기 ×</button>${sid()?'<button class="room-logout">이 탭 연결 해제</button>':''}</div>
  <details><summary>Slack이 처음이세요? 가입 안내</summary>
  <ol><li>학교 담당자에게 <b>JUVILAN</b> 초대 메일을 요청하세요. 이미 받았다면 메일에서 초대를 수락하세요.</li>
  <li>초대받은 이메일로 가입하거나 로그인하세요. 새 워크스페이스를 만들 필요가 없습니다.</li>
  <li>JUVILAN에 참여한 뒤 이 화면에서 <b>Slack 계정 연결</b>을 누르세요. 연결 창에서 JUVILAN과 권한을 확인하고 허용하세요.</li></ol>
  <a href="https://slack.com/intl/ko-kr/help/articles/212675257" target="_blank" rel="noopener noreferrer">Slack 공식 참여 안내 ↗</a></details><div class="room-body"></div>`
  panel.querySelector('button').onclick=close
  panel.querySelector('button').focus()
  const out=panel.querySelector('.room-logout')
  if(out)out.onclick=()=>{if(confirm('작성 중인 Slack 초안을 삭제하고 이 탭의 연결만 해제합니다. 다른 탭과 브라우저의 Slack 로그인은 그대로 남습니다. 해제할까요?'))api('logout')}
  const body=panel.querySelector('.room-body')
  if(!sid()){
   panel.querySelector('details').open=true
   const login=node('button','Slack 계정 연결'),status=node('p','이미 JUVILAN에 참여했다면 바로 연결하세요.')
   status.setAttribute('role','status')
   login.className='action primary'
   if(!clientId){login.hidden=true;status.textContent='학교 관리자가 Slack 연결을 마치면 여기서 로그인할 수 있습니다. '
    const guide=node('a','관리자 설정 안내 ↗')
    guide.href='./slack-guide.html';guide.target='_blank';guide.rel='noopener';status.append(guide)}
   const here=node('button','Slack 계정 연결')
   login.textContent='팝업으로 연결'
   login.className='room-popup'
   here.className='action primary'
   here.hidden=!clientId
   here.onclick=async()=>{
    if([...document.querySelectorAll('main textarea')].some(t=>t.id!=='note'&&t.value.trim())&&!confirm('저장하지 않은 입력이 사라질 수 있습니다. 같은 창에서 Slack을 열까요?'))return
    status.textContent='이 창에서 Slack 로그인 화면으로 이동합니다…'
    here.disabled=true
    sessionStorage.removeItem(homeKey)
    setTimeout(()=>{if(here.isConnected&&here.disabled){here.disabled=false;status.textContent='화면이 바뀌지 않으면 팝업으로 연결해 주세요.'}},8000)
    try{await sameWindow()}catch(e){here.disabled=false;status.textContent=explain(e)}
   }
   body.append(status,here,login)
   const link=node('a','Slack에서 JUVILAN 열기 ↗')
   link.href='https://app.slack.com/client/T0997P26GKW'
   link.target='_blank';link.rel='noopener noreferrer';body.append(link)
   login.onclick=async()=>{
    login.disabled=true;status.textContent='Slack 인증을 확인하고 있습니다…'
    try{
     if(await connectAccount(()=>id===round,m=>status.textContent=m)&&id===round){
      editors.clear();account=sid();last=null;sessionStorage.removeItem(key);sessionStorage.removeItem(nameKey);show();onLogin()
     }
    }catch(e){if(id===round)status.textContent=explain(e)}
    finally{login.disabled=false}
   }
   return
  }
  const session=sid()
  stop=mountChat(body,{api:async(method,args)=>{
   if(session!==sid())throw Error('expired')
   const result=await api(method,args)
   if(session!==sid())throw Error('expired')
   return result
  },capture,focusTs,channel:channel()||localStorage.getItem(roomKey)||'',saveChannel:(id,name)=>setRoom({id,name}),connect:async()=>{
   if(id===round){if(session===sid())sessionStorage.removeItem('yi-slack-session');sync()}
  }})
 }
 function toggle(){panel.hidden?show():close()}
 function sync(){
  if(account===sid())return
  const rooms={}
  for(const [id,e] of editors){const d=e.keep();if(d)rooms[id]=d}
  if(uid&&Object.keys(rooms).length)sessionStorage.setItem(draftKey,JSON.stringify({uid,rooms}))
  editors.clear();roomsLoad=null;uid='';retried='';autoRoom=true;account=sid();last=null;sessionStorage.removeItem(key);sessionStorage.removeItem(nameKey)
  if(!panel.hidden)show()
  feed()
 }
 let loginBusy=false,loginMsg='',roomsLoad=null,autoRoom=true,uid='',retried=''
 // 홈 카드 안에서 로그인. resume: Slack 로그인 화면에서 돌아온 직후
 async function homeLogin(resume){
  if(loginBusy)return
  loginBusy=true
  try{
   if(!resume&&typeof sameWindow==='function'){
    loginMsg='이 창에서 Slack 로그인 화면으로 이동합니다…';feed()
    sessionStorage.setItem(homeKey,'1')
    await sameWindow()
    await new Promise(ok=>setTimeout(ok,8000))
    loginMsg='화면이 바뀌지 않으면 다시 눌러 주세요.'
    return
   }
   loginMsg='Slack 연결을 확인하고 있습니다…';feed()
   if(resume)for(let i=0;i<20&&!reveal();i++)await new Promise(ok=>setTimeout(ok,50))
   const ok=await connectAccount(()=>true,m=>{loginMsg=m;feed()})
   loginMsg=''
   if(ok){sync();onLogin()}
  }catch(e){loginMsg=typeof explain==='function'?explain(e):'연결하지 못했습니다. 팝업을 허용하고 다시 시도하세요.'}
  finally{loginBusy=false;if(!sid())feed()}
 }
 function loginCard(box){
  const status=node('p',loginMsg||'Slack에서 함께 일하는 선생님들의 글을 확인하고 바로 쓰세요.')
  status.setAttribute('role','status')
  const go=node('button','Slack 계정 연결'),help=node('button','처음이세요? 가입 안내')
  go.className='action primary';go.disabled=loginBusy
  go.hidden=typeof clientId!=='undefined'&&!clientId
  go.onclick=()=>homeLogin()
  help.className='brief-reply';help.onclick=()=>{if(panel.hidden)show()}
  box.replaceChildren(status,go,help)
 }
 function setRoom({id,name}){
  sessionStorage.setItem(key,id);sessionStorage.setItem(nameKey,name);localStorage.setItem(roomKey,id)
  autoRoom=true;last=null
  if(roomsLoad?.list&&!roomsLoad.list.some(c=>c.id===id))roomsLoad.at=0
  feed()
 }
 function loadRooms(session){
  const old=roomsLoad?.session===session?roomsLoad:null
  if(old&&Date.now()-old.at<55000)return old.promise
  const load={session,at:Date.now(),list:old?.list}
  load.promise=api('channels').then(r=>{uid=r.uid||'';return load.list=r.channels}).catch(e=>{
   if(load.list&&e.message!=='expired')return load.list // 잠깐 실패하면 알던 목록을 쓰고 다음 갱신 때 다시 받음
   if(roomsLoad===load)roomsLoad=null
   throw e
  })
  roomsLoad=load
  return load.promise
 }
 function roomSelect(rooms,room){
  const pick=node('select','')
  pick.className='brief-room';pick.dataset.rooms=JSON.stringify(rooms);pick.setAttribute('aria-label','업무방 선택')
  const add=(value,text)=>{const o=node('option',text);o.value=value;pick.append(o)}
  if(!room)add('','업무방을 선택하세요')
  else if(!rooms.some(c=>c.id===room))add(room,'#'+(sessionStorage.getItem(nameKey)||room))
  for(const c of rooms)add(c.id,(c.private?'🔒 ':'#')+c.name)
  pick.value=room
  pick.onchange=()=>{
   const c=rooms.find(c=>c.id===pick.value)
   if(!c)return
   const open=!panel.hidden
   if(open&&[...panel.querySelectorAll('textarea')].some(t=>t.value.trim())&&!confirm('교무실 창에 작성 중인 글이 지워집니다. 업무방을 바꿀까요?')){pick.value=room;return}
   setRoom(c)
   if(open){show();pick.focus({preventScroll:true})}
  }
  return pick
 }
 const editors=new Map()
 function composer(room,session){
  const saved=editors.get(room)
  if(saved?.session===session)return saved
  const form=node('form',''),note=node('small','')
  const target=node('div',''),quote=node('span',''),cancel=node('button','취소')
  const input=node('textarea',''),send=node('button','보내기'),line=node('div','')
  const label=()=>sessionStorage.getItem(nameKey)||room
  form.className='brief-compose'
  note.setAttribute('role','status')
  cancel.type='button';target.className='brief-target';target.append(quote,cancel)
  input.rows=2;input.maxLength=4000;send.className='action primary';send.type='submit'
  line.append(input,send);line.className='brief-line'
  form.append(target,line,note)
  const kept=JSON.parse(sessionStorage.getItem(draftKey)||'null')
  const back=uid&&kept?.uid===uid?kept.rooms[room]:null
  const drafts=new Map(back?.drafts||[])
  if(back){delete kept.rooms[room];Object.keys(kept.rooms).length?sessionStorage.setItem(draftKey,JSON.stringify(kept)):sessionStorage.removeItem(draftKey)}
  let message=null,busy=false,uncertain=false,first=true
  const current=()=>session===sid()&&room===channel()&&form.isConnected
  function update(){
   input.readOnly=busy;cancel.disabled=busy
   send.disabled=busy||!input.value.trim()
   send.textContent=busy?'전송 중':message?'댓글 보내기':'보내기'
  }
  function choose(m,focus=true){
   if(busy)return
   const old=message?.ts||''
   if(input.value)drafts.set(old,input.value);else if(!first)drafts.delete(old)
   first=false
   message=m
   target.hidden=!m
   quote.textContent=m?(m.name||'선생님')+' · '+m.text:''
   quote.title=quote.textContent
   input.value=drafts.get(m?.ts||'')||''
   input.placeholder=m?'댓글을 입력하세요':'업무방에 새 글 쓰기'
   input.setAttribute('aria-label','#'+label()+(m?' 댓글':' 새 글'))
   note.textContent='';uncertain=false;update()
   if(focus)input.focus({preventScroll:true})
  }
  cancel.onclick=()=>choose(null)
  input.oninput=()=>{note.textContent='';update()}
  input.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing&&(e.ctrlKey||e.metaKey)){
    e.preventDefault()
    if(!send.disabled)form.requestSubmit()
   }
  }
  form.onsubmit=async e=>{
   e.preventDefault()
   const text=input.value.trim(),thread=message?.ts
   if(!text||busy||!current())return
   if(uncertain&&!confirm('이전 글이 이미 전송됐을 수 있습니다. 다시 보낼까요?'))return
   busy=true;update();note.textContent='Slack에 보내는 중…'
   try{
    await api('send',{channel:room,text,id:crypto.randomUUID(),...(thread?{thread}:{})})
    if(session!==sid())return
    busy=false;input.value='';choose(null,false)
    note.textContent=thread?'댓글을 보냈습니다.':'새 글을 보냈습니다.'
    last=null
    if(current())feed()
   }catch(err){
    uncertain=![...lostRoom,'ratelimited','expired'].includes(err.message)
    note.textContent=uncertain?'전송 결과를 확인할 수 없습니다. 다시 보내기 전에 Slack을 확인하세요.':
     err.message==='ratelimited'?'잠시 후 다시 보내 주세요.':'전송하지 못했습니다. 업무방과 권한을 확인하세요.'
    if(lostRoom.includes(err.message)){last=null;if(current())feed()}
   }finally{busy=false;update()}
  }
  choose(null,false)
  const editor={form,session,reply:m=>{if(current())choose(m)},resume:back?.active,
   restore:m=>{editor.resume=null;if(!message&&input.value===(drafts.get('')||''))choose(m,false)},
   keep:()=>{const all=new Map(drafts),ts=message?.ts||'';input.value.trim()?all.set(ts,input.value):all.delete(ts);return all.size?{drafts:[...all],active:ts}:null}}
  editors.set(room,editor)
  return editor
 }
 async function feed(){
  const box=document.querySelector('#news-feed'),room=channel(),session=sid(),stamp=++seq
  if(!box)return
  if(!session)return loginCard(box)
  const fresh=()=>stamp===seq&&box.isConnected&&session===sid()&&room===channel()
  if(!box.childNodes.length)box.textContent='업무방을 확인하는 중…'
  let rooms
  try{rooms=await loadRooms(session)}
  catch(e){
   if(!fresh())return
   if(e.message==='expired'){sessionStorage.removeItem('yi-slack-session');sync();return}
   if(!room){
    const retry=node('button','업무방을 불러오지 못했습니다 · 다시 시도')
    retry.onclick=()=>feed();box.replaceChildren(retry)
    return
   }
   rooms=[]
  }
  if(!fresh())return
  const kept=JSON.parse(sessionStorage.getItem(draftKey)||'null')
  if(kept&&uid&&kept.uid!==uid)sessionStorage.removeItem(draftKey) // 다른 계정이면 버림
  const known=rooms.find(c=>c.id===room)
  if(known)sessionStorage.setItem(nameKey,known.name)
  if(!room){
   const saved=localStorage.getItem(roomKey)
   const auto=autoRoom&&(rooms.find(c=>c.id===saved)||(rooms.length===1&&rooms[0]))
   if(auto)return setRoom(auto)
   if(rooms.length){
    const shown=box.querySelector('.brief-room')
    if(!shown||shown!==document.activeElement&&shown.dataset.rooms!==JSON.stringify(rooms))box.replaceChildren(node('p',autoRoom?'글을 보고 쓸 업무방을 고르세요.':'업무방을 열 수 없습니다. 다른 방을 고르세요.'),roomSelect(rooms,''))
    return
   }
   const again=node('button','다시 확인')
   again.className='action primary';again.onclick=()=>{roomsLoad=null;feed()}
   box.replaceChildren(node('p','참여 중인 업무방이 없습니다. Slack에서 업무방에 참여한 뒤 다시 확인하세요.'),again)
   return
  }
  const editor=composer(room,session)
  if(editor.form.parentNode!==box){
   const focused=box.contains(document.activeElement)&&document.activeElement.matches('.brief-room')
   const list=node('div','소식을 불러오는 중…'),pick=roomSelect(rooms,room)
   list.className='brief-list'
   box.replaceChildren(pick,editor.form,list)
   if(focused)pick.focus({preventScroll:true})
  }else{
   const pick=box.querySelector('.brief-room')
   if(pick!==document.activeElement&&pick.dataset.rooms!==JSON.stringify(rooms))pick.replaceWith(roomSelect(rooms,room))
  }
  const list=box.querySelector('.brief-list')
  try{
   const cached=last&&last.room===room&&last.session===session&&Date.now()-last.at<30000
   const {messages}=cached?last:await api('history',{channel:room})
   if(!fresh())return
   retried=''
   if(!cached)last={messages,session,room,at:Date.now()}
   if(editor.resume){const m=messages.find(m=>m.ts===editor.resume);if(m)editor.restore(m);else editor.resume=null}
   const items=messages.slice(-6).reverse()
   const scroll=list.scrollTop
   list.replaceChildren()
   if(!items.length)list.append(node('p','아직 작성된 글이 없습니다.'))
   for(const m of items){
    const b=node('button','')
    b.className='brief'
    b.append(node('b',m.name||'선생님'),node('small',new Date(Number(m.ts)*1000).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})),node('span',m.text||'첨부된 글'))
    b.onclick=()=>{if(panel.hidden)show(m.ts)
     else{
      const target=[...panel.querySelectorAll('[data-ts]')].find(el=>el.dataset.ts===m.ts)
      if(target){
       panel.querySelector('.room-selected')?.classList.remove('room-selected')
       target.classList.add('room-selected');target.scrollIntoView({block:'center'})
      }else panel.querySelector('.yc-head button')?.click()
     }}
    const row=node('article',''),reply=node('button',m.replies?'댓글 '+m.replies+' · 답글 쓰기':'댓글 쓰기')
    reply.className='brief-reply'
    reply.onclick=()=>editor.reply(m)
    row.append(b,reply);list.append(row)
   }
   list.scrollTop=scroll
  }catch(e){
   if(!fresh())return
   if(e.message==='expired'){sessionStorage.removeItem('yi-slack-session');sync();return}
   if(lostRoom.includes(e.message)){
    last=null;if(roomsLoad)roomsLoad.at=0
    if(retried!==room){retried=room;return feed()} // 방 이름만 바뀐 경우 목록을 새로 받아 한 번 더
    autoRoom=false
    sessionStorage.removeItem(key);sessionStorage.removeItem(nameKey);box.replaceChildren()
    return feed()
   }
   const retry=node('button','소식 갱신 실패 · 다시 시도')
   retry.onclick=()=>{last=null;feed()}
   list.replaceChildren(retry)
  }
 }
 document.addEventListener('click',e=>{if(e.target.closest('[data-room]')&&panel.hidden)show()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden&&!document.querySelector('dialog[open]'))close()})
 setInterval(()=>{if(!document.hidden){sync();if(document.querySelector('#news-feed')?.getClientRects().length)feed()}},60000)
 setInterval(sync,1500)
 // 직접 해제하면 sync가 초안을 보관하기 전에 편집기부터 비운다. 만료 때는 이 신호가 오지 않는다
 globalThis.addEventListener?.('yi-slack-logout',()=>{editors.clear();localStorage.removeItem(roomKey);loginMsg='';sync()})
 if(hasResponse())setTimeout(()=>{if(sessionStorage.getItem(homeKey)){sessionStorage.removeItem(homeKey);return homeLogin(true)}show();panel.querySelector('.room-popup')?.click()},0)
 return {feed,toggle}
}
