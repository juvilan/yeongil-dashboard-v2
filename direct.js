import {clientId,team} from './config.js'
const sk='yi-slack-session'
// 새로고침해도 이어지도록 이 탭의 sessionStorage 에만 둔다. 탭·앱을 닫으면 사라진다.
const ak='yi-slack-auth'
let live=null,attempt=0
function disconnect(){live=null;sessionStorage.removeItem(sk);sessionStorage.removeItem(ak)}
function start(auth){live={...auth,names:new Map(),channels:new Map(),sent:new Set()}}
try{
 const saved=JSON.parse(sessionStorage.getItem(ak)||'null')
 if(saved?.token&&saved.uid&&saved.team_id===team&&saved.sid===sessionStorage.getItem(sk))start(saved)
 else disconnect()
}catch{disconnect()}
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
const key='yi-v2-auth'
const redirect_uri=new URL('./callback.html',location.href).href
async function authURL(verifier,state){
 const code_challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))
 const params=new URLSearchParams({client_id:clientId,team,redirect_uri,state,code_challenge,code_challenge_method:'S256',user_scope:'channels:read,groups:read,chat:write,channels:history,groups:history,users:read'})
 return 'https://slack.com/oauth/v2/authorize?'+params
}
export async function sameWindow(){
 if(!clientId)throw Error('unconfigured')
 const current=++attempt
 const verifier=random(),state=random(),url=await authURL(verifier,state)
 if(current!==attempt)return
 const hash=['#projects','#tools'].includes(location.hash)?location.hash:''
 sessionStorage.setItem(key,JSON.stringify({verifier,state,hash,until:Date.now()+300000}))
 location.assign(url)
}
export function hasResponse(){
 const saved=JSON.parse(sessionStorage.getItem(key)||'null')
 if(!saved?.response||saved.until<=Date.now()){sessionStorage.removeItem(key);return false}
 return true
}
export function explain(e){
 const code=e.name==='TypeError'?'network':e.name==='TimeoutError'?'timeout':/^[a-z_]{2,45}$/.test(e.message)?e.message:'unknown'
 const reason=({expired:'인증 시간이 지났습니다. 다시 시작하세요.',wrong_team:'JUVILAN 워크스페이스를 선택하세요.',bad_redirect_uri:'Slack 앱의 Redirect URL을 확인해 주세요.',invalid_code_verifier:'인증 확인에 실패했습니다. 같은 창에서 다시 연결해 주세요.',invalid_code:'인증 코드가 만료되었습니다. 다시 연결하세요.',bad_client_secret:'관리자가 Slack V2 앱의 PKCE 설정을 확인해야 합니다.',invalid_client_id:'Slack 앱의 Client ID를 확인하세요.',missing_user:'Slack 사용자 권한이 발급되지 않았습니다.',denied:'Slack 권한 승인이 취소되었습니다.',access_denied:'Slack 권한 승인이 취소되었습니다.',popup_blocked:'팝업이 차단됐습니다. 같은 창에서 연결해 주세요.',network:'Slack API에 접속할 수 없습니다. 네트워크 연결을 확인하세요.',timeout:'Slack 응답 시간이 초과되었습니다.',ratelimited:'잠시 후 다시 시도하세요.',unconfigured:'Slack 앱 설정을 확인하세요.'})[code]
 return (reason||'Slack 연결에 실패했습니다. 아래 오류 이름만 관리자에게 알려 주세요.')+' ('+code+')'
}
async function finish(response,verifier,active,progress){
 if(!response?.code)throw Error(response?.error||'denied')
 progress('Slack에서 사용자 권한을 확인하고 있습니다.')
 const result=await request('oauth.v2.access',{client_id:clientId,code:response.code,redirect_uri,code_verifier:verifier})
 const u=result.authed_user
 const token=u?.access_token||(result.token_type==='user'?result.access_token:null)
 if(!token)throw Error('missing_user')
 const info=await request('auth.test',{},token)
 if(info.team_id!==team||(u?.id&&info.user_id!==u.id)||!info.user_id||info.bot_id)throw Error('wrong_team')
 if(!active())return false
 const auth={token,uid:info.user_id,user:info.user,team:info.team,team_id:info.team_id,sid:random()}
 sessionStorage.setItem(sk,auth.sid)
 sessionStorage.setItem(ak,JSON.stringify(auth))
 start(auth)
 return true
}
export async function connectAccount(active,progress=()=>{}){
 if(!clientId||!team)throw Error('unconfigured')
 const current=++attempt,valid=()=>current===attempt&&active()
 if(hasResponse()){
  const saved=JSON.parse(sessionStorage.getItem(key))
  sessionStorage.removeItem(key)
  return finish(saved.response,saved.verifier,valid,progress)
 }
 const win=window.open('about:blank','_blank','popup,width=620,height=760')
 if(!win)throw Error('popup_blocked')
 win.opener=null
 const verifier=random(),state=random()
 const bus=new BroadcastChannel('yi-auth-'+state)
 let timer
 try{
  const url=await authURL(verifier,state)
  const response=await new Promise((ok,fail)=>{
   const until=Date.now()+300000
   timer=setInterval(()=>{if(!valid()||Date.now()>=until)fail(Error('expired'))},800)
   bus.onmessage=e=>{bus.postMessage({received:true});ok(e.data)}
   win.location.replace(url)
   progress('Slack 창에서 연결을 허용하세요. 창이 닫혔거나 계속 대기 중이면 기본 Slack 계정 연결 버튼을 눌러 주세요.')
  })
  if(!valid())return false
  return await finish(response,verifier,valid,progress)
 }finally{clearInterval(timer);bus.close();win.close()}
}
export async function slackRequest(method,{channel,thread,cursor,text,id}={}){
 if(method==='logout'){
  // 직접 해제: 진행 중인 인증을 무효로 하고 이 탭에 남긴 방·초안까지 지운 뒤 화면에 알린다
  ++attempt
  disconnect()
  for(const k of [key,'yi-brief-channel','yi-brief-label','yi-brief-drafts','yi-login-home'])sessionStorage.removeItem(k)
  globalThis.dispatchEvent?.(new Event('yi-slack-logout'))
  return {}
 }
 const s=live
 if(!s||!sessionStorage.getItem(sk)){disconnect();throw Error('expired')}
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
  return {channels:[...channels.values()],team:s.team,user:s.user,uid:s.uid}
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
