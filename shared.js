// Slack holds the source posts. Only retain the visible messages in this view.
export function mountShared(el,{api}){
 const sid=()=>sessionStorage.getItem('yi-slack-session')
 let session=sid(),rev=0
 const add=(parent,tag,text)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n}
 const action=(parent,label,handler)=>{const b=add(parent,'button',label);b.type='button';b.className='yp-btn';b.onclick=handler;return b}
 const alive=r=>el.isConnected&&r===rev&&sid()===session
 function problem(e){
  el.replaceChildren()
  const login=!session||e.message==='expired'
  add(el,'b','공동 프로젝트')
  add(el,'p',login?'교무실에서 Slack을 연결하면 참여 중인 업무방의 프로젝트를 볼 수 있어요.':'업무방을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
  action(el,login?'가입 안내 · Slack 연결':'다시 시도',login?()=>{if(document.querySelector('#lounge')?.hidden)document.querySelector('[data-p=room]').click()}:init)
 }
 async function init(){
  session=sid()
  const r=++rev
  el.replaceChildren()
  if(!session)return problem(new Error('expired'))
  add(el,'p','Slack 업무방을 확인하는 중…')
  try{
   const {channels}=await api('channels')
   if(!alive(r))return
   el.replaceChildren()
   add(el,'h3','공동 프로젝트')
   add(el,'p','Slack 업무방에 [프로젝트]로 시작하는 글을 올리세요. 개인 프로젝트에서 공유한 글도 함께 표시됩니다. 진행 상황은 원글의 댓글에서 확인하세요.')
   const line=add(el,'div','');line.className='yp-row'
   const select=add(line,'select','')
   select.setAttribute('aria-label','프로젝트 업무방')
   select.add(new Option(channels.length?'업무방 선택':'참여 중인 업무방이 없습니다',''))
   for(const c of channels)select.add(new Option((c.private?'🔒 ':'#')+c.name,c.id))
   const refresh=action(line,'새로고침',()=>load())
   const list=add(el,'div',''),more=action(el,'이전 글 더 보기',()=>load(cursor))
   let cursor=''
   async function load(next=''){
    const id=select.value,token=++rev
    refresh.disabled=!id;more.hidden=true
    if(!next)list.replaceChildren()
    if(!id)return
    refresh.disabled=true
    const wait=add(list,'p','Slack에서 글을 불러오는 중…')
    try{
     const data=await api('history',{channel:id,...(next?{cursor:next}:{})})
     if(!alive(token))return
     wait.remove()
     for(const m of data.messages.slice().reverse()){
      if(!/^\s*(?:\[프로젝트\]|\[[^\n]+\] 업무 공유)/.test(m.text))continue
      const block=document.createElement('details')
      list.append(block)
      const title=m.text.split('\n')[0].replace(/^\s*\[프로젝트\]\s*/,'')
      add(block,'summary',(title||'프로젝트')+' · '+m.name+' · 댓글 '+(m.replies||0))
      add(block,'p',m.text)
      const replies=add(block,'div','')
      let after='',read=false
      const readMore=action(block,'댓글 더 보기',comments)
      readMore.hidden=true
      async function comments(){
       if(!block.isConnected||!alive(token))return
       readMore.disabled=true
       const note=add(replies,'p','댓글을 불러오는 중…')
       try{
        const result=await api('replies',{channel:id,thread:m.ts,...(after?{cursor:after}:{})})
        if(!alive(token))return
        note.remove()
        for(const item of result.messages)add(replies,'p',item.name+' · '+item.text)
        after=result.cursor;readMore.hidden=!after
       }catch(e){if(alive(token)){if(['expired','channel_changed','not_in_channel'].includes(e.message))return problem(e);note.remove();readMore.hidden=false;readMore.textContent='댓글 다시 불러오기'}}
       finally{readMore.disabled=false}
      }
      block.ontoggle=()=>{if(block.open&&m.replies&&!read){read=true;comments()}}
     }
     cursor=data.cursor;more.hidden=!cursor
     if(!list.querySelector('details')&&!list.querySelector('.empty-reader'))add(list,'p','조회한 글에 프로젝트가 없습니다.').className='empty-reader'
     if(list.querySelector('details'))list.querySelector('.empty-reader')?.remove()
    }catch(e){if(alive(token))problem(e)}
    finally{if(alive(token))refresh.disabled=false}
   }
   select.onchange=()=>load()
   const preferred=sessionStorage.getItem('yi-brief-channel')
   if(channels.some(c=>c.id===preferred))select.value=preferred
   load()
  }catch(e){if(alive(r))problem(e)}
 }
 const watch=setInterval(()=>{if(!el.isConnected)clearInterval(watch);else if(session!==sid())init()},1000)
 init()
}
