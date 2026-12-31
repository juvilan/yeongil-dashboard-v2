import {clientId,team} from './config.js'
const sk='yi-slack-session'
sessionStorage.removeItem(sk)
let live=null,attempt=0
function disconnect(){live=null;sessionStorage.removeItem(sk)}
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)))
async function request(method,params,token){
 const res=await fetch('https://slack.com/api/'+method,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',body:new URLSearchParams(token?{...params,token}:params),signal:AbortSignal.timeout(15000)})
 if(res.status===429)throw Error('ratelimited')
 const data=await res.json()
 if(!data.ok){
  if(token&&live?.token===token&&['token_expired','invalid_auth','token_revoked','account_inactive'].includes(data.error)){disconnect();throw Error('expired')}
  throw Error(data.error||'network')
 }
 return data
}
export async function connectAccount(active,progress=()=>{}){
 if(!clientId||!team)throw Error('unconfigured')
 const current=++attempt,win=window.open('about:blank','_blank','popup,width=620,height=760')
 if(!win)throw Error('popup_blocked')
 win.opener=null
 const verifier=random(),state=random(),redirect_uri=new URL('./callback.html',location.href).href
 const bus=new BroadcastChannel('yi-auth-'+state)
 let timer
 try{
  const code_challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))
  const params=new URLSearchParams({client_id:clientId,team,redirect_uri,state,code_challenge,code_challenge_method:'S256',scope:'',user_scope:'channels:read,groups:read,chat:write,channels:history,groups:history,users:read'})
  const code=await new Promise((ok,fail)=>{
   const until=Date.now()+300000
   timer=setInterval(()=>{if(current!==attempt||!active()||Date.now()>=until)fail(Error('expired'))},800)
   bus.onmessage=e=>e.data?.code?ok(e.data.code):fail(Error('denied'))
   win.location.replace('https://slack.com/oauth/v2/authorize?'+params)
   progress('Slack 창에서 연결을 허용하세요.')
  })
  const result=await request('oauth.v2.access',{client_id:clientId,code,redirect_uri,code_verifier:verifier})
  const u=result.authed_user
  if(!u?.access_token)throw Error('missing_user')
  const info=await request('auth.test',{},u.access_token)
  if(info.team_id!==team||info.user_id!==u.id)throw Error('wrong_team')
  if(current!==attempt||!active())return false
  live={token:u.access_token,uid:u.id,user:info.user,team:info.team,names:new Map(),channels:new Map(),sent:new Set()}
  sessionStorage.setItem(sk,random())
  return true
 }finally{clearInterval(timer);bus.close();win.close()}
}
export async function slackRequest(method,{channel,thread,cursor,text,id}={}){
 if(method==='logout'){disconnect();return {}}
 const s=live
 if(!s||!sessionStorage.getItem(sk))throw Error('expired')
 const api=async(name,data)=>{
  if(s!==live)throw Error('expired')
  const r=await request(name,data,s.token)
  if(s!==live)throw Error('expired')
  return r
 }
 if(method==='channels'){
  const channels=new Map()
  let next=''
  do{
   const page=await api('users.conversations',{types:'public_channel,private_channel',exclude_archived:true,limit:200,cursor:next})
   for(const v of page.channels)if(internal(v))channels.set(v.id,{id:v.id,name:v.name,private:!!v.is_private})
   next=page.response_metadata?.next_cursor
  }while(next&&channels.size<1000)
  s.channels=channels
  return {channels:[...channels.values()],team:s.team,user:s.user}
 }
 if(!s.channels.has(channel))throw Error('channel_changed')
 const v=(await api('conversations.info',{channel})).channel
 if(!internal(v)||!v.is_member||v.name!==s.channels.get(channel)?.name)throw Error('channel_changed')
 if(method==='history'||method==='replies'){
  const r=await api('conversations.'+method,{channel,limit:15,...(cursor?{cursor}:{}),...(thread?{ts:thread}:{})})
  const rows=r.messages.filter(m=>m.type==='message'&&!m.hidden&&m.subtype!=='message_deleted'&&m.ts!==thread)
  await senderNames(api,s,rows)
  return {messages:rows.map(m=>message(m,s)).sort((a,b)=>a.ts.localeCompare(b.ts)),cursor:r.response_metadata?.next_cursor||''}
 }
 if(method!=='send'||!id||s.sent.has(id)||!text?.trim()||text.length>4000)throw Error('invalid')
 s.sent.add(id)
 try{
  await api('chat.postMessage',{channel,...(thread?{thread_ts:thread}:{}),text:text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),mrkdwn:false,parse:'none',unfurl_links:false,unfurl_media:false})
  return {ok:true}
 }catch(e){if(e.name==='Error')s.sent.delete(id);throw e}
}

const internal=v=>v&&!v.is_archived&&!v.is_ext_shared&&!v.is_im&&!v.is_mpim&&!v.is_pending_ext_shared
async function senderNames(api,s,rows){
 s.names??=new Map()
 const ids=[...new Set(rows.map(m=>m.user).filter(id=>id&&id!==s.uid&&!s.names.has(id)))]
 // Avoid requesting the entire workspace directory or retaining message content.
 for(let i=0;i<ids.length;i+=4){
  const batch=await Promise.all(ids.slice(i,i+4).map(async id=>{
   const r=await api('users.info',{user:id},s.token)
   if(!r.ok)return r.error
   const u=r.user
   s.names.set(id,u.profile?.display_name||u.real_name||u.name||id)
  }))
  if(batch.includes('ratelimited'))break
  if(batch.includes('missing_scope'))return 'missing_scope'
 }
}
function message(m,s){
 const mine=!!m.user&&m.user===s.uid
 const text=(m.text||'').replace(/<@([UW][A-Z0-9]+)>/g,(_,id)=>'@'+(id===s.uid?s.user:s.names.get(id)||id))
  .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')
 return {ts:m.ts,mine,name:mine?s.user:m.bot_profile?.name||s.names.get(m.user)||m.username||m.user||'Slack',
  text:text||(m.files?.length?'[첨부 파일 · Slack에서 확인]':'[Slack에서 확인할 수 있는 메시지]'),replies:m.reply_count||0}
}
