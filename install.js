;(()=>{
 const key='yi-install-until-v1'
 const standalone=matchMedia('(display-mode: standalone)')
 const wrap=document.getElementById('yi-install')
 const [install,later,never]=wrap.querySelectorAll('button')
 let pending,installed=false
 function update(){
  let until=0
  try{until=Number(localStorage.getItem(key))}catch{}
  wrap.hidden=!pending||installed||standalone.matches||navigator.standalone||until>Date.now()||['#projects','#tools'].includes(location.hash)
  if(wrap.hidden)wrap.open=false
 }
 function hide(until){
  try{localStorage.setItem(key,String(until))}catch{}
  wrap.hidden=true;wrap.open=false;pending=null
 }
 later.onclick=()=>hide(Date.now()+7*86400000)
 never.onclick=()=>hide(Number.MAX_SAFE_INTEGER)
 install.onclick=async()=>{
  if(!pending)return
  const e=pending
  pending=null;update()
  try{
   await e.prompt()
   if((await e.userChoice).outcome==='dismissed')hide(Date.now()+7*86400000)
  }catch{
   const msg=document.getElementById('yi-install-status')
   msg.textContent='Chrome 메뉴에서 이 페이지를 앱으로 설치해 주세요.'
   msg.hidden=false
   setTimeout(()=>msg.hidden=true,6000)
  }
 }
 addEventListener('beforeinstallprompt',e=>{
  if(standalone.matches||installed)return
  e.preventDefault();pending=e;update()
 })
 addEventListener('appinstalled',()=>{installed=true;pending=null;update()})
 for(const ev of ['storage','hashchange','pageshow'])addEventListener(ev,update)
 standalone.addEventListener('change',update)
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&wrap.open){wrap.open=false;wrap.querySelector('summary').focus()}})
 document.addEventListener('click',e=>{if(!wrap.contains(e.target))wrap.open=false})
})()
