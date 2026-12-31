import {sameWindow,hasResponse,explain} from './direct.js'
import {clientId} from './config.js'
import {connectAccount,slackRequest as api} from './projects.js'
import {mountChat} from './chat.js'
const sid=()=>sessionStorage.getItem('yi-slack-session')
const key='yi-brief-channel'
const nameKey='yi-brief-label'
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el}
export function lounge(capture,onLogin){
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
  panel.innerHTML=`<div class="line room-top"><strong>교무실</strong><button class="end" aria-label="교무실 닫기">닫기 ×</button></div>
  <details><summary>Slack이 처음이세요? 가입 안내</summary>
  <ol><li>학교 담당자에게 <b>JUVILAN</b> 초대 메일을 요청하세요. 이미 받았다면 메일에서 초대를 수락하세요.</li>
  <li>초대받은 이메일로 가입하거나 로그인하세요. 새 워크스페이스를 만들 필요가 없습니다.</li>
  <li>JUVILAN에 참여한 뒤 이 화면에서 <b>Slack 계정 연결</b>을 누르세요. 연결 창에서 JUVILAN과 권한을 확인하고 허용하세요.</li></ol>
  <a href="https://slack.com/intl/ko-kr/help/articles/212675257" target="_blank" rel="noopener noreferrer">Slack 공식 참여 안내 ↗</a></details><div class="room-body"></div>`
  panel.querySelector('button').onclick=close
  panel.querySelector('button').focus()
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
  },capture,focusTs,channel:channel(),saveChannel:(c,label)=>{sessionStorage.setItem(key,c);sessionStorage.setItem(nameKey,label);last=null;feed()},connect:async()=>{
   if(id===round){sessionStorage.removeItem('yi-slack-session');sync()}
  }})
 }
 function toggle(){panel.hidden?show():close()}
 function sync(){
  if(account===sid())return
  editors.clear();account=sid();last=null;sessionStorage.removeItem(key);sessionStorage.removeItem(nameKey)
  if(!panel.hidden)show()
  feed()
 }
 const editors=new Map()
 function composer(room,session){
  const saved=editors.get(room)
  if(saved?.session===session)return saved
  const form=node('form',''),dest=node('strong',''),note=node('small','')
  const target=node('div',''),quote=node('span',''),cancel=node('button','취소')
  const input=node('textarea',''),send=node('button','보내기'),line=node('div','')
  const label=sessionStorage.getItem(nameKey)||room
  dest.textContent='#'+label
  form.className='brief-compose'
  note.setAttribute('role','status')
  cancel.type='button';target.className='brief-target';target.append(quote,cancel)
  input.rows=2;input.maxLength=4000;send.className='action primary';send.type='submit'
  line.append(input,send);line.className='brief-line'
  form.append(dest,target,line,note)
  const drafts=new Map()
  let message=null,busy=false,uncertain=false
  const current=()=>session===sid()&&room===channel()&&form.isConnected
  function update(){
   input.readOnly=busy;cancel.disabled=busy
   send.disabled=busy||!input.value.trim()
   send.textContent=busy?'전송 중':message?'댓글 보내기':'보내기'
  }
  function choose(m,focus=true){
   if(busy)return
   const old=message?.ts||''
   if(input.value)drafts.set(old,input.value);else drafts.delete(old)
   message=m
   target.hidden=!m
   quote.textContent=m?(m.name||'선생님')+' · '+m.text:''
   quote.title=quote.textContent
   input.value=drafts.get(m?.ts||'')||''
   input.placeholder=m?'댓글을 입력하세요':'업무방에 새 글 쓰기'
   input.setAttribute('aria-label','#'+label+(m?' 댓글':' 새 글'))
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
    uncertain=!['channel_changed','ratelimited','expired','missing_scope','invalid','not_in_channel'].includes(err.message)
    note.textContent=uncertain?'전송 결과를 확인할 수 없습니다. 다시 보내기 전에 Slack을 확인하세요.':
     err.message==='ratelimited'?'잠시 후 다시 보내 주세요.':'전송하지 못했습니다. 교무실에서 업무방과 권한을 확인하세요.'
   }finally{busy=false;update()}
  }
  choose(null,false)
  const editor={form,session,reply:m=>{if(current())choose(m)}}
  editors.set(room,editor)
  return editor
 }
 async function feed(){
  const box=document.querySelector('#news-feed'),room=channel(),session=sid(),stamp=++seq
  if(!box)return
  function invite(msg,label){
   const b=node('button',label)
   b.className='action primary';b.onclick=()=>{if(panel.hidden)show();else panel.querySelector('button').focus()}
   box.replaceChildren(node('p',msg),b)
  }
  if(!session)return invite('Slack에서 함께 일하는 선생님들의 글을 확인하세요.','가입 안내 · 계정 연결')
  if(!room)return invite('소식을 받아 볼 업무방을 선택하세요.','업무방 선택')
  const editor=composer(room,session)
  if(editor.form.parentNode!==box){
   const list=node('div','소식을 불러오는 중…')
   list.className='brief-list'
   box.replaceChildren(editor.form,list)
  }
  const list=box.querySelector('.brief-list')
  const valid=()=>stamp===seq&&box.isConnected&&session===sid()&&room===channel()
  try{
   const cached=last&&last.room===room&&last.session===session&&Date.now()-last.at<30000
   const {messages}=cached?last:await api('history',{channel:room})
   if(!valid())return
   if(!cached)last={messages,session,room,at:Date.now()}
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
   if(!valid())return
   if(e.message==='expired'){sessionStorage.removeItem('yi-slack-session');sync();return}
   if(['channel_changed','not_in_channel','missing_scope','invalid'].includes(e.message)){
    editors.delete(room);last=null
    invite('업무방 접근 권한을 확인하세요.','교무실 열기')
    return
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
 if(hasResponse())setTimeout(()=>{show();panel.querySelector('.room-popup')?.click()},0)
 return {feed,toggle}
}
