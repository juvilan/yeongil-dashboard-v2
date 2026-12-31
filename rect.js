// Desktop coordinates use half-columns (six units) and two rows per page.
export function overlaps(a,b){
 return a.x<b.x+b.size/2&&b.x<a.x+a.size/2&&a.y<b.y+b.h&&b.y<a.y+a.h
}
export function place(slots){
 let x=0,y=0
 for(const r of slots){
  if(!r.show&&!r.reserved||Number.isInteger(r.x))continue
  if(x+r.size/2>6){y++;x=0}
  while(slots.some(o=>Number.isInteger(o.x)&&overlaps({x,y,size:r.size,h:1},o))){
   if(++x+r.size/2>6){y++;x=0}
  }
  Object.assign(r,{x,y,h:1})
  x+=r.size/2
 }
}
export function put(slots,i,rect){
 const others=slots.filter((o,j)=>i!==j&&Number.isInteger(o.x)&&overlaps(rect,o))
 if(others.some(o=>o.show))return false
 for(const o of others){delete o.x;delete o.y;o.reserved=false}
 Object.assign(slots[i],rect,{show:true,reserved:true})
 return true
}
export function enable(slots,i){
 const r=slots[i]
 if(Number.isInteger(r.x)){r.show=true;return}
 for(let y=0;y<slots.length*2;y++){
  for(let x=0;x<=6-r.size/2;x++){
   const h=r.h||1
   if(h===2&&y%2===1)continue
   if(put(slots,i,{x,y,h,size:r.size}))return
  }
 }
}
export function planner(el,slots,names,select,swap){
 let page=0,start,over,painting=false
 const pages=()=>1+Math.max(0,...slots.map(o=>Math.floor((o.y||0)/2)))
 el.innerHTML='<div class="line plan-title"><strong></strong><button type="button" class="end" aria-label="이전 배치">‹</button><span></span><button type="button" aria-label="다음 배치">›</button></div><div class="plan"></div><details class="size-options"><summary>크기 조절 · 직접 그리기</summary><div class="shapes"></div></details><div class="hint" role="status"></div>'
 const grid=el.querySelector('.plan'),msg=el.querySelector('.hint'),arrows=el.querySelectorAll('button')
 const hint='카드를 격자로 끌어 놓으세요. 카드끼리는 자리를 맞바꿉니다.'
 const shapes=el.querySelector('.shapes')
 function at(k){return {x:k%6,y:page*2+Math.floor(k/6),size:2,h:1}}
 function paint(rect,error=false){
  for(const [k,c] of [...grid.children].entries()){
   c.classList.remove('mark','blocked')
   if(rect&&overlaps(rect,at(k)))c.classList.add(error?'blocked':'mark')
  }
 }
 function sizeControls(){
  const o=slots[select]
  shapes.innerHTML=[[4,1,'기본'],[6,1,'반 너비'],[8,1,'넓게'],[12,1,'한 줄'],[4,2,'세로'],[6,2,'세로 반'],[8,2,'세로 넓게'],[12,2,'전체']].map(([w,h,label])=>`<button type="button" data-w="${w}" data-h="${h}" aria-pressed="${o.show&&o.size===w&&o.h===h}"><i style="width:${w*2}px;height:${h*7}px"></i>${label}</button>`).join('')
  shapes.insertAdjacentHTML('beforeend','<button type="button" id="paint" aria-pressed="false">직접 그리기</button>')
  painting=false
  shapes.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   if(b.id==='paint'){
    painting=!painting;b.setAttribute('aria-pressed',painting)
    paint();msg.textContent=painting?'선택한 카드가 차지할 사각형을 그리세요.':hint
    return
   }
   const size=+b.dataset.w,h=+b.dataset.h
   const r={x:Math.min(o.x??0,6-size/2),y:page*2+(h===2?0:(o.y||0)%2),size,h}
   if(!put(slots,select,r)){
    paint(r,true);msg.textContent='공간이 부족합니다. 먼저 겹치는 카드를 이동하거나 숨겨 주세요.';return
   }
   el.dispatchEvent(new Event('arranged'));draw()
  }
 }
 function drop(i,e,commit){
  const dest=cell(e)
  paint()
  if(!dest){msg.textContent=hint;return false}
  const pos=at(+dest.dataset.cell),o=slots[i]
  const j=slots.findIndex(v=>v.show&&overlaps(v,pos))
  if(j>=0&&j!==i){
   const other=slots[j]
   paint(other,!o.show)
   msg.textContent=o.show?names[o.id]+' ↔ '+names[other.id]:'숨긴 카드는 빈칸에 놓으세요.'
   if(commit&&o.show){swap(i,j);return true}
   return false
  }
  const candidates=[]
  for(let x=0;x<=6-o.size/2;x++){
   const r={x,y:o.h===2?page*2:pos.y,size:o.size,h:o.h||1}
   if(overlaps(r,pos))candidates.push(r)
  }
  candidates.sort((a,b)=>Math.abs(a.x-pos.x)-Math.abs(b.x-pos.x))
  const rect=candidates.find(r=>!slots.some((v,k)=>v.show&&k!==i&&overlaps(v,r)))
  paint(rect||candidates[0],!rect)
  msg.textContent=rect?names[o.id]+' 놓기':'카드가 들어갈 빈칸이 부족합니다.'
  if(commit&&rect&&put(slots,i,rect)){el.dispatchEvent(new Event('arranged'));draw(i);return true}
  return false
 }
 draw.drop=drop
 draw.clear=()=>{paint();msg.textContent=hint}

 function draw(i=select,follow=false){
  select=i
  if(follow)page=Math.floor((slots[i].y||0)/2)
  page=Math.min(page,pages())
  el.querySelector('strong').textContent=names[slots[i].id]+' 배치'
  el.querySelector('span').textContent=page<pages()?(page+1)+' / '+pages():'새 화면'
  arrows[0].disabled=!page;arrows[1].disabled=page>=pages()
  msg.textContent=hint
  sizeControls()
  grid.innerHTML=Array.from({length:12},(_,k)=>{
   const x=k%6,y=2*page+Math.floor(k/6)
   const owner=slots.find(o=>o.show&&overlaps(o,{x,y,h:1,size:2}))
   const name=owner?names[owner.id]:'빈칸'
   return `<div data-cell="${k}" class="${owner===slots[i]?'selected':owner?'occupied':''}" title="${name}">${owner?(owner.x===x&&owner.y===y?name:'·'):'＋'}</div>`
  }).join('')
  for(const row of document.querySelectorAll('#widgets .tile')){
   row.classList.toggle('picked',+row.dataset.idx===i)
   row.querySelector('input').checked=slots[+row.dataset.idx].show
  }
 }
 const cell=e=>{
  const r=grid.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)return null
  return grid.children[Math.floor((e.clientY-r.top)*2/r.height)*6+Math.floor((e.clientX-r.left)*6/r.width)]
 }
 function mark(e){
  over=cell(e)
  for(const c of grid.children)c.classList.remove('mark','blocked')
  if(!over)return
  const a=+start.dataset.cell,b=+over.dataset.cell
  const x=Math.min(a%6,b%6),y=Math.min(a,b)<6?0:1
  const rect={x,y:page*2+y,size:2*(Math.abs(a%6-b%6)+1),h:Math.floor(Math.max(a,b)/6)-y+1}
  const conflict=slots.find((o,i)=>i!==select&&o.show&&overlaps(o,rect))
  const error=rect.size<4?'가로 두 칸 이상을 선택하세요.':conflict?names[conflict.id]+' 카드와 겹칩니다. 먼저 옮기거나 숨겨 주세요.':''
  msg.textContent=error||`${names[slots[select].id]} · 가로 ${rect.size/2}칸 × 세로 ${rect.h}칸`
  for(const [k,c] of [...grid.children].entries())if(overlaps(rect,{x:k%6,y:page*2+Math.floor(k/6),h:1,size:2}))c.classList.add(error?'blocked':'mark')
  return error?null:rect
 }
 grid.onpointerdown=e=>{
  if(e.button||!e.isPrimary||!(start=cell(e)))return
  const from=slots.findIndex(v=>v.show&&overlaps(v,at(+start.dataset.cell)))
  if(from>=0&&!painting&&!e.shiftKey){
   grid.setPointerCapture(e.pointerId)
   grid.onpointermove=ev=>drop(from,ev,false)
   grid.onpointerup=grid.onpointercancel=ev=>{
    grid.onpointermove=grid.onpointerup=grid.onpointercancel=null
    if(ev.type==='pointercancel')return draw.clear()
    if(cell(ev)===start)return draw(from)
    drop(from,ev,true)
   }
   return
  }
  grid.setPointerCapture(e.pointerId);mark(e)
  grid.onpointermove=mark
  grid.onpointerup=grid.onpointercancel=ev=>{
   grid.onpointermove=grid.onpointerup=grid.onpointercancel=null
   const r=ev.type==='pointerup'&&mark(ev)
   if(r&&put(slots,select,r)){
    el.dispatchEvent(new Event('arranged'))
    const tile=document.querySelectorAll('#widgets .tile')[select]
    tile.querySelector('input').checked=true
    draw();msg.textContent='배치를 확인하고 저장하세요.'
   }else if(!over||ev.type==='pointercancel')draw()
  }
 }
 arrows[0].onclick=()=>{page--;draw()}
 arrows[1].onclick=()=>{page++;draw()}
 draw(select,true)
 return draw
}
