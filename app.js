import {icon} from './icons.js'
import {Game,Draft,deck,simulate,modes,eras,govs,years} from './game.js'
import {baseConfig,geography,getEarth,colors,clamp,regions,terrainColors,terrains,landCost,usesGeneratedRivers} from './world.js'
import {drawFlag,flag,motifs,emblems} from './flags.js'
import {View,views,paintLand} from './map.js'
import {AUTOSAVE,saves,save,saveManual,deleteSave,load,backup,download,importWorld} from './store.js?v=3'
const $=s=>document.querySelector(s),map=$('#map'),v=new View(map),dlg=$('#dialog')
const esc=x=>String(x??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const caret=icon('down',16),btn=(a,text,cls='',args='')=>'<button data-a="'+esc(a)+'" class="'+cls+'" '+args+'>'+text+'</button>'
const tile=(a,i,t,d='')=>btn(a,icon(i)+'<span>'+esc(t)+(d?'<small>'+esc(d)+'</small>':'')+'</span>','link')
const flagTag=id=>'<canvas class="flag" data-flag="'+Number(id)+'"></canvas>'
const drop=(id,label,arr,val)=>'<label>'+label+'<select id="'+id+'">'+arr.map(x=>{let [a,b]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(a)+'" '+(a==val?'selected':'')+'>'+esc(b)+'</option>'}).join('')+'</select></label>'
const check=(id,label,on)=>'<label class="info">'+label+'<input type="checkbox" id="'+id+'" '+(on?'checked':'')+'></label>'
const textField=(id,label,val)=>'<label>'+label+'<input id="'+id+'" maxlength="40" value="'+esc(val)+'"></label>'
const range=(id,label,val,min,max)=>'<label>'+label+'<input id="'+id+'" type="range" min="'+min+'" max="'+max+'" value="'+val+'"></label>'
const swatch=color=>'<span class="swatch" style="background:'+esc(color)+'"></span>'
let g,tool='cursor',draft=null,brush=7,speed=1,playing=false,tickId,limit=0,toastId,pending,preview=null,historyGame,flagData,cfg,maskImage=null,saveError=false,historyIndex=-1,profileId
const tools={cursor:'Select nation',hand:'Pan map',brush:'Paint territory',erase:'Erase territory',undo:'Undo stroke',redo:'Redo stroke'}
let currentPanel=''
function flags(el=document){el.querySelectorAll('[data-flag]').forEach(c=>{let a=g.n[c.dataset.flag];if(a)drawFlag(c,a.flag)})}
function toast(s,delay=2700){let el=$('#notice');clearTimeout(toastId);el.hidden=false;el.textContent=s;toastId=setTimeout(()=>el.hidden=true,delay)}
function close(){dlg.close();currentPanel=''}
function modal(title,body,wide=false,key=''){
  stop();currentPanel=key
  dlg.className=wide?'wide':''
  $('#dialogContent').innerHTML='<div class="between dhead"><h2>'+esc(title)+'</h2>'+btn('close',icon('close'),'sq','aria-label="Close"')+'</div><div class="body">'+body+'</div>'
  flags(dlg)
  if(!dlg.open)dlg.showModal()
  dlg.scrollTop=0
}
dlg.addEventListener('click',e=>{if(e.target===dlg){let r=dlg.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)close()}})
dlg.addEventListener('close',()=>{if(g&&g.held&&!draft&&!dlg.open)render()})
dlg.addEventListener('cancel',()=>currentPanel='')
const write=(full=false)=>save(g,full).then(()=>saveError=false).catch(()=>{saveError=true;toast('Local save failed. Export a backup from the menu.',6000)})
function init(world,isNew=false){
  stop();g=world;draft=null;pending=g.held?.card||null
  for(let k of ['grid','labels','markers'])v[k]=g.c.display?.[k]??true
  if(g.held)g.focus=g.held.id
  tool='cursor';close()
  $('#loading').hidden=true;v.set(g);render();if(isNew)write(true)
}
function share(id){return (g.stats[id].size/g.land*100).toFixed(1)+'%'}
function toolbar(){
  $('#tools').innerHTML=Object.keys(tools).map(a=>((a==='undo'||a==='brush')?'<i></i>':'')+btn(a,icon(a),tool===a?'active':'','aria-label="'+tools[a]+'" '+(((a==='brush'||a==='erase')&&!draft&&g.c.mode!=='God'||a==='erase'&&draft&&!['free','loss'].includes(draft.k)||a==='undo'&&!draft?.steps.length||a==='redo'&&!draft?.redos.length)?'disabled':''))).join('')
  $('#stage').classList.toggle('paint',!!draft&&tool!=='hand')
}
function simulationBar(){
  $('#sim').innerHTML=btn('play',icon(playing?'pause':'play',17)+'<span class="simLabel">'+(playing?'Pause':'Simulate')+'</span>')+'<i></i>'+btn('speed',speed+'× '+caret)
}
function render(){
  $('#stage').classList.toggle('resolving',!!draft)
  let a=g.current,mode=v.mode
  $('#world').innerHTML='<span>'+esc(g.c.name)+'</span>'+caret
  $('#date').innerHTML='<b>Year '+g.y.toLocaleString()+'</b><em>·</em><span>'+eras[g.era]+' Era</span>'
  $('#view').innerHTML=icon('layers')+mode+caret
  $('#mode').innerHTML='<span>Turn '+(g.turn+1)+'</span><i></i>'+esc(g.c.mode)+caret
  $('#nations').innerHTML=icon('flag',19)+'Nations <span class="count">'+g.active.length+'</span>'
  let legend=legendRows()
  $('#legend').innerHTML=legend.slice(0,10).join('');$('#legend').hidden=!legend.length||!!draft
  simulationBar()
  if(!draft){
    let who=a?flagTag(a.id)+'<span class="copy"><strong>'+esc(a.name)+'</strong><small>'+esc(a.gov)+' · '+share(a.id)+'</small></span>'+caret:icon('globe')+'Empty world'
    let hidden=g.c.mode==='Fate'
    let go=g.held?'Resume card':g.c.mode==='Simulation'?'Step turn':g.c.mode==='God'?'Choose card':'Draw card'
    let context=a?btn('profile',hidden?icon('dice',30)+'Random nation':who,'selected'):'<div class="opening"><strong>'+(g.held?'Found Nation':'An unclaimed world')+'</strong><small>'+(g.c.mode==='Simulation'?'Advance to found the first nation.':'Found your first nation.')+'</small></div>'
    $('#bar').innerHTML='<div class="panel">'+context+'<i></i>'+btn('draw',icon('cards',23)+go,'primary big')+'</div>'
  }else{
    const point=draft.k==='point',free=draft.k==='free'
    $('#bar').innerHTML='<div class="panel resolution"><div class="between"><b>'+esc(draft.card)+'</b><span class="gold" id="power"></span></div><div class="row">'+(draft.child?btn('identity',flagTag(draft.child.id)+'<span>'+esc(draft.child.name)+'</span>'+icon('edit',15),'mini'):a?flagTag(a.id):'')+'<small>'+esc(draft.k==='found'?'Brush over land or tap Auto.':deck[draft.card]?.[3]||'Edit the map freely. Confirm to record the change.')+'</small></div><progress max="100" value="100" id="powerbar"></progress><div class="between">'+(!point?'<input id="brushsize" aria-label="Brush radius" type="range" min="1" max="30" value="'+brush+'">':'')+btn('cancel','Cancel','secondary')+(!free?btn('auto',point?'Place':'Auto','secondary'):'')+btn('finish','Finish','primary')+'</div></div>'
    if($('#brushsize'))$('#brushsize').oninput=e=>brush=+e.target.value
    draftUI()
  }
  flags($('#bar'));toolbar();v.draft=draft;v.update()
}
function draftUI(rebuild=true){
  let d=draft
  $('#power').textContent=d.k==='point'?(d.valid?'Placed':'Tap map'):Number.isFinite(d.budget)?Math.max(0,Math.floor(d.left+.0001))+' / '+d.budget+' power':d.taken.size+' cells'
  $('#powerbar').hidden=!Number.isFinite(d.budget)||d.k==='point'
  $('#powerbar').value=d.left/d.budget*100
  $('[data-a="finish"]').disabled=!d.valid
  if(rebuild)toolbar()
}
function legendRows(){
  let m=v.mode,arr=[]
  if(m==='Terrain')arr=terrains.map((t,i)=>[terrainColors[i],t+' '+landCost[i]+'×']).slice(1)
  if(m==='Culture'||m==='Religion')arr=(m==='Culture'?g.cult:g.faith).map((t,i)=>[colors[(i-1)%colors.length]||'#c5bea2',t])
  if(m==='Diplomacy')arr=[['#ffcf75','Selected'],['#78c3a5','Allied'],['#d67869','Rival'],['#a596d1','Dependent'],['#79afd3','Group'],['#adb1a5','Neutral']]
  if(m==='Government')arr=[...new Set(g.active.map(a=>a.gov))].map(t=>[colors[govs.indexOf(t)],t])
  if(m==='Population')arr=[['#ec965c','Cities'],['#b3cb8c','Settled'],['#c9c5af','Unsettled']]
  if(m==='Unclaimed')arr=[['#ffe0a1','Available land']]
  if(m==='Fortifications')arr=[['#ffdd80','Fort · '+g.fortPower+'×']]
  return arr.map(([c,t])=>'<div>'+swatch(c)+' '+esc(t)+'</div>')
}
function finishEvent(e){
  if(e&&(e.turn>=(g.held?.turn??Infinity)+1||e.title==='Mode changed'))g.held=null
  close();draft=null;pending=g.held?.card||null;v.draft=null;v.cursor=null;tool='cursor';if(!e){g.rollback();toast('No valid location. Try a different card.');render();return}
  render();write();if(!playing)toast(e.text)
}
function cancel(){if(!draft)return;g.rollback();v.mode=draft.previous;draft=null;v.cursor=null;tool='cursor';render()}
function begin(card){
  close();stop();let n=g.current
  if(!card){toast('No eligible cards. Change the deck in Settings.');return}
  pending=card
  if(deck[card]&&!g.eligible(card,n)){toast('This card is unavailable here.');return}
  if(['Classic','Fate'].includes(g.c.mode)&&!g.held){
    g.held={card,id:g.focus,turn:g.turn};write()
  }
  const k=deck[card]?.[1]||'free'
  if(['target','collapse','effect'].includes(k)){
    let targets=k==='target'?drop('target','Choose a nation',g.targets(card,n).map(b=>[b.id,b.name]),''):''
    modal(card,'<div class="row">'+flagTag(n.id)+'<h3>'+esc(n.name)+'</h3></div><p>'+esc(deck[card][3])+'</p>'+targets+'<div class="pair">'+btn('hold','Later','secondary')+btn('resolve','Confirm','primary')+'</div>')
    return
  }
  draft=new Draft(g,card);draft.previous=v.mode
  v.mode=k==='culture'?'Culture':k==='faith'?'Religion':'Political'
  tool=k==='loss'?'erase':'brush'
  render()
  if(k==='restore'){let [x,y]=g.coord(draft.child.last);v.cx=x;v.cy=y;v.schedule();toast('Paint near the former capital or use Auto.')}
}
function draw(){
  if(g.held){
    g.focus=g.held.id;g.randomize()
    if(g.c.mode==='Fate'&&g.active.length)g.chooseNation()
    if(g.active.length)g.draw()
    g.focus=g.held.id;render();return begin(g.held.card)
  }
  if(g.c.mode==='Simulation')return step()
  if(!g.active.length)return begin('Found Nation')
  if(g.c.mode==='God')return chooseCard()
  g.randomize()
  if(g.c.mode==='Fate')g.chooseNation()
  render()
  begin(g.draw())
}
function chooseCard(){
  modal('Choose card','<p class="muted">Available for '+esc(g.current?.name)+'</p><div class="group">'+Object.keys(deck).filter(k=>g.eligible(k,g.current)).map(k=>btn('card:'+k,'<span>'+esc(k)+'<small>'+esc(deck[k][3])+'</small></span>','link')).join('')+'</div>')
}
function step(){
  if(g.held)g.focus=g.held.id
  const e=simulate(g,g.held?.card)
  if(!e){stop();toast('No eligible outcome. Try another nation or edit the deck.');render();return}
  finishEvent(e)
}
function run(){
  if(!playing)return
  step();if(!playing)return
  if(limit&&g.turn>=limit){stop();return}
  tickId=setTimeout(run,Math.max(60,1700/speed))
}
function stop(){playing=false;clearTimeout(tickId);if(g)simulationBar()}
function start(count=0){close();playing=true;limit=count?g.turn+count:0;run()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
function setTool(a){
  if(['undo','redo'].includes(a)){if(draft){draft.undo(a==='redo');v.update();draftUI()}return}
  if(a==='cursor'&&draft){toast('Finish or cancel this event to select a nation.');return}
  if(a==='brush'||a==='erase'){
    if(!draft){
      if(g.c.mode!=='God'){toast('Draw a card to unlock its tools.');return}
      if(!g.current)return begin('Found Nation')
      begin(a==='brush'?'Paint territory':'Erase territory');draft.value=a==='brush'?g.focus:0
    }else if(a==='erase'&&draft.k!=='loss'&&draft.k!=='free'){toast('Use Undo to remove the last stroke.');return}
    if(draft?.k==='free'&&a!==tool&&draft.taken.size){toast('Finish this edit before changing tools.');return}
    if(draft?.k==='free')draft.value=a==='brush'?g.focus:0
  }
  tool=a;toolbar()
}
function select(id,center=false){
  stop();close();g.focus=id
  if(center)v.find(id)
  render()
}
function actions(a){
  if(a==='close'||a==='hold'){close();if(g.held)render();return}
  if(a in tools){stop();setTool(a);return}
  if(a==='in'||a==='out')return v.zoomAt(a==='in'?1.32:1/1.32)
  if(a==='fit')return v.fit()
  if(a==='find'){if(!g.focus)return v.fit();return v.find(g.focus)}
  if(a==='identity'&&draft?.child){
    flagData=null;modal('National identity','<div class="row">'+flagTag(draft.child.id).replace('class="flag','class="flag detailFlag')+btn('remix',icon('dice')+'New flag','secondary')+'</div>'+textField('childname','Nation name',draft.child.name)+drop('childgov','Government',govs,draft.child.gov)+btn('setchild','Use identity','primary'));return
  }
  if(a==='remix'){flagData=flag(randomSeed(),draft.n?.flag);drawFlag(dlg.querySelector('canvas'),flagData);return}
  if(a==='setchild'){draft.child.name=$('#childname').value.trim()||draft.child.name;draft.child.gov=$('#childgov').value;if(flagData)draft.child.flag=flagData;flagData=null;close();render();return}
  if(a==='help')return help()
  if(a==='finish'){v.mode=draft.previous;return finishEvent(draft.finish())}
  if(a==='cancel')return cancel()
  if(a==='auto'){draft.auto();if(!draft.valid)toast('Try a larger connected region.')
    let where=draft.point??draft.taken.values().next().value
    if(where!=null){let [x,y]=v.locate(where);if(x<60||y<65||x>v.W-60||y>v.H-170){let [cx,cy]=g.coord(where);v.cx=cx;v.cy=cy}}
    v.update();draftUI();return}
  if(draft){toast('Finish or cancel your edit first.');return}
  if(a==='play')return playing?stop():start()
  stop()
  if(a==='draw')return draw()
  if(a==='resolve')return finishEvent(g.resolve(pending,Number($('#target')?.value)))
  if(a==='newnation'&&g.c.mode==='God')return begin('Found Nation')
  return menuActions(a)
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]')
  if(b&&g)try{await actions(b.dataset.a)}catch(err){console.error(err);if(dlg.open)modal('Unable to complete action','<p>'+esc(err.message)+'</p>');else toast(err.message)}
})
async function boot(){
  try{
    const list=await saves(),auto=list.find(s=>s.id===AUTOSAVE)
    // Before the shared slot existed, every world was stored independently.
    // Resume the last legacy world without modifying any of those saves.
    const last=auto||list.find(s=>!s.kind)
    if(last)return init(await load(last))
    init(new Game(baseConfig,geography(baseConfig)),!list.length)
  }catch{
    init(new Game(baseConfig,geography(baseConfig)))
    toast('Could not resume your world. Check Saved worlds before playing.',6000)
  }
}
boot().catch(e=>$('#loading').textContent=e.message)


// Pointer capture keeps a stroke continuous when the finger crosses a floating control.
const pointers=new Map(),disks=new Map()
let gesture=null,space=false
function coords(e){let r=map.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
function pinch(){
  let [[x,y],[a,b]]=[...pointers.values()]
  return [(x+a)/2,(y+b)/2,Math.max(1,Math.hypot(x-a,y-b))]
}
function disk(r){
  if(!disks.has(r)){
    let pts=[]
    for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(x*x+y*y<=r*r)pts.push([x,y,x*x+y*y])
    disks.set(r,pts.sort((a,b)=>a[2]-b[2]))
  }
  return disks.get(r)
}
function paint(x,y){
  let [u,w]=v.project(x,y),i=v.index(u,w)
  if(i<0)return
  if(draft.k==='point'){if(draft.cost(i))draft.point=i;v.update();draftUI();return}
  let [px,py]=gesture.last||[u,w],dist=Math.hypot(px-u,py-w),ns=Math.max(1,Math.ceil(dist/Math.max(1,brush*.5)))
  for(let z=1;z<=ns;z++){
    let x0=Math.floor(px+(u-px)*z/ns),y0=Math.floor(py+(w-py)*z/ns)
    let pts=brush===1?[[0,0]]:disk(brush)
    for(let round=0;round<3;round++){
      let n=gesture.step.length
      for(let [dx,dy] of pts)draft.apply(v.index(x0+dx,y0+dy),gesture.step)
      if(n===gesture.step.length)break
    }
  }
  gesture.last=[u,w];v.cursor=[x,y,brush]
  v.stroke(gesture.step);draftUI(false)
}
function abortGesture(){
  if(draft&&gesture?.painting){
    for(let [i,old,c] of gesture.step){g[draft.key][i]=old;draft.spent-=c;draft.taken.delete(i)}
    draft.point=gesture.oldPoint;draftUI();v.update()
  }
  v.cursor=null;gesture=null;v.schedule()
}
map.onpointerdown=e=>{
  if(!g||e.button===2)return
  stop();map.setPointerCapture(e.pointerId)
  const [x,y]=coords(e);pointers.set(e.pointerId,[x,y])
  if(pointers.size>1){abortGesture();gesture={pinch:pinch()};return}
  let painting=draft&&tool!=='hand'&&!space&&e.button===0
  gesture={x,y,painting,step:[],oldPoint:draft?.point,pan:tool==='hand'||space||e.button===1}
  if(painting)paint(x,y)
}
map.onpointermove=e=>{
  let [x,y]=coords(e)
  if(!gesture||!pointers.has(e.pointerId)){
    if(draft&&tool!=='hand'&&e.pointerType==='mouse'){v.cursor=[x,y,brush];v.schedule()}
    return
  }
  let [a,b]=pointers.get(e.pointerId);pointers.set(e.pointerId,[x,y])
  if(gesture.pinch&&pointers.size>1){
    let [cx,cy,d]=gesture.pinch,[nx,ny,z]=pinch()
    v.zoomAt(z/d,cx,cy);v.cx-=(nx-cx)/v.scale;v.cy-=(ny-cy)/v.scale;gesture.pinch=[nx,ny,z]
  }else if(gesture.painting&&draft)paint(x,y)
  else if(!gesture.pinch){
    if(Math.hypot(x-gesture.x,y-gesture.y)>4)gesture.pan=true
    if(gesture.pan){v.cx-=(x-a)/v.scale;v.cy-=(y-b)/v.scale;v.schedule()}
  }
}
map.onpointerup=e=>{
  pointers.delete(e.pointerId)
  if(!gesture)return
  if(gesture.pinch){if(!pointers.size)gesture=null;return}
  if(gesture.painting&&draft){
    if(gesture.step.length)draft.stroke(gesture.step)
    else if(draft.k!=='point'||draft.point==null)toast(draft.left<1?'Drawing power spent. Finish the turn.':deck[draft.card]?.[3]||'Choose land to edit.')
    v.cursor=null;draftUI();v.update()
  }else if(!gesture.pan&&!draft){
    let i=v.index(...v.project(...coords(e))),id=g.o[i]
    if(id&&g.focus===id)profile(id)
    else if(id)select(id)
    else if(g.terrain[i]&&g.c.mode==='God')modal('Unclaimed land','<p>'+terrains[g.terrain[i]]+' · '+landCost[g.terrain[i]]+'× base cost</p>'+btn('newnation','Found nation','primary'))
    else if(g.terrain[i])toast(terrains[g.terrain[i]]+' · Unclaimed land. Draw a card to play.')
  }
  gesture=null
}
map.onpointercancel=e=>{pointers.delete(e.pointerId);abortGesture()}
map.onpointerleave=()=>{if(!gesture){v.cursor=null;v.schedule()}}
map.addEventListener('wheel',e=>{e.preventDefault();v.zoomAt(Math.exp(-e.deltaY*.0014),...coords(e))},{passive:false})
map.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('keydown',e=>{
  if(dlg.open||!g||gesture||e.target.matches('input,select,textarea'))return
  if(e.code==='Space'){e.preventDefault();space=true;return}
  let a=e.key.toLowerCase()
  if(a==='z'&&(e.metaKey||e.ctrlKey)){e.preventDefault();return setTool(e.shiftKey?'redo':'undo')}
  if(e.altKey||e.metaKey||e.ctrlKey)return
  if(a==='escape'){if(draft)cancel();else stop()}
  if(a==='enter'&&draft?.valid){e.preventDefault();actions('finish')}
  if(['b','e','i'].includes(a))actions(({b:'brush',e:'erase',i:'cursor'})[a])
})
window.addEventListener('keyup',e=>{if(e.code==='Space')space=false})
function profile(id){
  let n=g.n[id],s=g.stats[id];profileId=id
  let dead=n.dead!==null,combined=[...n.parents,...g.n.filter(a=>a?.parents.includes(id)).map(a=>a.id)]
  let items={'Capital':g.cities.find(c=>c.i===n.cap)?.name||'None','Ruler':n.ruler+' · '+n.trait,'Dynasty':n.dynasty,'Culture':g.cult[n.culture],'Faith':g.faith[n.faith],'Allies':n.friends.map(i=>g.n[i].name).join(', '),'Rivals':n.rivals.map(i=>g.n[i].name).join(', '),'Overlord':g.n[n.lord]?.name,'Group':n.group,'Related nations':combined.map(i=>g.n[i]?.name).join(', ')}
  modal(n.name,'<div class="row">'+flagTag(id).replace('class="flag','class="flag detailFlag')+'<div><h3>'+esc(n.gov)+'</h3><small>Founded '+n.born+(dead?' · Fell '+n.dead:' · '+share(id)+' of land')+'</small></div></div><div class="group">'+Object.entries(items).filter(([,t])=>t).map(([k,t])=>'<div class="info"><span class="muted">'+k+'</span><span>'+esc(t)+'</span></div>').join('')+'</div><hr>'+
    (dead?'':'<div class="grid">'+[['Stability',n.st],['Expansionism',n.ex],['Cultural unity',s.unity],['Military influence',n.mil]].map(([label,val])=>'<div class="group"><div class="info"><small>'+label+'</small>'+val+'</div><progress value="'+val+'" max="100"></progress></div>').join('')+'</div>')+
    '<div class="pair">'+btn('nationHistory','History','secondary')+(dead?'':btn('edit',icon('edit',17)+'Edit nation','secondary'))+'</div>'+(!dead?btn('select:'+id,id===g.focus?'Locate on map':'Select nation','primary'):''))
}
function edit(){
  const a=g.n[profileId]
  flagData=structuredClone(a.flag)
  modal('Edit nation','<div class="grid">'+textField('ename','Name',a.name)+drop('egov','Government',govs,a.gov)+textField('eruler','Ruler',a.ruler)+'<label>Territory color<input id="ecolor" type="color" value="'+esc(a.color)+'"></label></div><hr><div class="between"><h3>National flag</h3>'+btn('randomflag',icon('dice',18)+'Randomize','secondary')+'</div><canvas class="flag" id="editFlag"></canvas><div class="grid">'+drop('design','Pattern',motifs,a.flag.design)+drop('symbol','Symbol',emblems,a.flag.symbol)+'</div><div class="pair">'+['a','b','c'].map((key,i)=>'<label>'+['Field','Contrast','Accent'][i]+'<input type="color" id="color'+key+'" value="'+esc(a.flag[key])+'"></label>').join('')+'</div><div class="pair">'+btn('flagpng','Export PNG','secondary')+btn('updateNation','Save changes','primary')+'</div>')
  drawFlag($('#editFlag'),flagData)
  dlg.querySelectorAll('input[type=color],select').forEach(el=>el.oninput=()=>{for(let k of ['design','symbol','a','b','c'])flagData[k]=$('#'+(k.length===1?'color':'')+k).value;drawFlag($('#editFlag'),flagData)})
}
function nations(extinct=false){
  const list=g.n.filter(n=>n&&(n.dead!==null)===extinct).sort((a,b)=>g.stats[b.id].size-g.stats[a.id].size)
  modal('Nations','<div class="tabs">'+btn('nations','Active · '+g.active.length,!extinct?'active':'')+btn('archive','Extinct · '+(g.n.length-1-g.active.length),extinct?'active':'')+'</div>'+(!extinct&&g.stats[0].size&&g.c.mode==='God'?btn('newnation',icon('plus',18)+'Found nation','secondary'):'')+(list.length?'<input aria-label="Search nations" placeholder="Search nations" id="searchNation"><div class="group" id="nationList"></div>':'<p>No nations here yet.</p>'))
  if(!list.length)return
  function fill(){
    let q=$('#searchNation').value.toLowerCase()
    $('#nationList').innerHTML=list.filter(n=>n.name.toLowerCase().includes(q)).map(n=>btn('profile:'+n.id,flagTag(n.id)+'<span>'+esc(n.name)+'<small>'+esc(n.gov)+'</small></span>'+swatch(n.color)+(extinct?n.dead:share(n.id)),'link')).join('')
    flags($('#nationList'))
  }
  $('#searchNation').oninput=fill;fill()
}
function copyGame(index){
  let a=Object.assign(Object.create(Game.prototype),{w:g.w,h:g.h,land:g.land,terrain:g.terrain,rivers:g.rivers,initial:g.initial,events:g.events.slice(0,index+1),id:crypto.randomUUID()})
  a.seek(index);return a
}
function history(id=0){
  let end=g.events.length-1
  modal(id?g.n[id].name+' history':'World history','<div class="between"><h3 id="hdate"></h3>'+btn('branch','Branch here','secondary')+'</div><canvas class="preview" id="hmap"></canvas><input aria-label="Historical turn" type="range" id="slider" min="0" max="'+end+'" value="'+end+'"><p id="event"></p><input id="filter" aria-label="Search history" placeholder="Search history"><div id="chronList"></div><div class="pair">'+btn('addnote','Add note','secondary')+btn('log','Export log','secondary')+'</div>',true,'history')
  function list(){
    let q=$('#filter').value.toLowerCase(),rows=[]
    for(let i=end;i>=0&&rows.length<150;i--){
      let e=g.events[i];if(id&&!e.ids.includes(id))continue
      if(!(e.title+' '+e.text+' '+e.y).toLowerCase().includes(q))continue
      rows.push(btn('event:'+i,'<span class="d">'+e.y+'</span><span>'+esc(e.title)+'<small>'+esc(e.text)+'</small></span>','link'))
    }
    $('#chronList').innerHTML=rows.join('')||'<p class="muted">No matching events.</p>'
  }
  $('#filter').oninput=list;list()
  $('#slider').oninput=e=>showEvent(+e.target.value);showEvent(end)
}
function showEvent(index){
  historyIndex=index;let a=historyGame=copyGame(index),e=g.events[index],c=$('#hmap')
  $('#slider').value=index;$('#hdate').textContent='Year '+e.y+' · Turn '+e.turn
  $('#event').textContent=e.title+' — '+e.text
  c.width=g.w;c.height=g.h;c.getContext('2d').drawImage(paintLand(a),0,0)
}
function settings(){
  const c=g.c
  modal('Settings','<div class="grid">'+drop('duration','Years per turn',[1,5,10,25,50,[0,'Variable']],c.years)+drop('age','Current era',eras.map((x,i)=>[i,x]),g.era)+'</div><div class="group">'+check('eras','Advance eras',c.eras)+check('costs','Terrain and fort costs',c.costs)+check('repeat','Avoid repeated cards',c.repeat)+check('mortality','Leader succession',c.mortality)+check('grid','Ocean grid',v.grid)+check('labels','Nation labels',v.labels)+check('markers','Show settlements',v.markers)+'</div>'+btn('apply','Apply settings','primary')+btn('deck','Edit card deck','secondary'))
}
function deckEditor(){
  modal('Card deck','<p>Higher weights draw more often. Set a card to zero to disable it. Events still need an eligible nation.</p><div class="pair">'+btn('defaults','Reset weights','secondary')+btn('weights','Save deck','primary')+'</div><div class="group">'+Object.entries(deck).map(([name,[weight]])=>'<label class="info">'+name+'<input type="number" min="0" max="100" style="width:80px" data-weight="'+name+'" value="'+(g.c.weights[name]??weight)+'"></label>').join('')+'</div>'+btn('weights','Save deck','primary'))
}
const descriptions=['Select a nation, draw a card and shape the outcome.','Let chance choose both the nation and its event.','Choose any eligible card or paint and erase freely.','Advance one automated turn at a time, or press Simulate.']
function modesDialog(){
  modal('Game mode',modes.map((x,i)=>btn('mode:'+x,'<span>'+x+'<small style="white-space:normal">'+descriptions[i]+'</small></span>'+(g.c.mode===x?icon('check'):''),'link')).join(''))
}
function help(){
  modal('How to play','<h3>Found the first nation</h3><p>Classic begins with empty land. Draw your first card and brush over land, or use Auto. Finish to found your nation. Future draws may found another nation, expand a border or change the course of history. A canceled draw waits for you to resume it.</p><h3>Shape the next turn</h3><p>Tap a country to select it. Tap it again or use its flag to view its ruler, relationships and history. Draw a card, then follow its instructions.</p><h3>Paint a border</h3><p>For expansion, start at your highlighted frontier and drag onto nearby land. Green and sandy areas without a border are unclaimed. Mountains and foreign land cost more. Adjust brush size with the slider. Auto fills eligible land for you.</p><p>Undo and redo affect the current edit. Finish records the event. Cancel discards it. God mode unlocks the free brush and eraser.</p><h3>Move around</h3><p>Drag to pan. While painting, use two fingers or the hand tool. Pinch or scroll to zoom. Tap the zoom percentage to fit the world and the target to find your nation.</p><h3>Let history run</h3><p>Simulate plays automatically until paused. Pick a speed or run a fixed number of turns. Open History to scrub through time or start a new timeline.</p><p class="muted">All worlds share one autosave in this browser. Use Save game to keep a separate copy before switching worlds. Export a backup before clearing site data or changing devices.</p><p class="muted">Earth outlines and borders use Natural Earth data from world-atlas. Regional terrain, rulers, flags and dates are fictional.</p>')
}


const types=['Continents','Supercontinent','Archipelago','Inland Sea','Twin Continents','Fragmented World',...Object.keys(regions),'Custom mask']
const randomSeed=()=>Math.random().toString(36).slice(2,10).toUpperCase()
function setup(){
  cfg={...baseConfig,name:'New world',seed:randomSeed()};maskImage=null
  modal('New world','<canvas class="preview" id="preview"></canvas><div class="between"><small id="geoStatus">Generating…</small>'+btn('shuffle',icon('dice',17)+'New seed','secondary')+'</div><div class="grid">'+textField('name','World name',cfg.name)+textField('seed','World seed',cfg.seed)+drop('type','Geography',types,cfg.type)+drop('size','Map size',[[512,'Small'],[1024,'Medium'],[1536,'Large'],[2048,'Enormous']],cfg.size)+drop('modeSelect','Mode',modes,cfg.mode)+drop('populate','Starting nations',[['Empty','Blank map'],['Sparse','Sparse'],['Populated','Populated'],['Borders','Real borders']],cfg.populate)+'</div><div class="group" id="maskTools" hidden>'+'<div class="pair">'+btn('mask','Import land mask','secondary')+btn('editor','Edit coastline','secondary')+'</div>'+'<small>Light areas become land. Dark areas become water. The map uses a 2 to 1 aspect ratio.</small>'+range('threshold','Land threshold',125,1,254)+check('invert','Invert land and water',false)+'</div><details><summary>World settings</summary><div class="grid">'+drop('startAge','Starting era',eras.map((t,i)=>[i,t]),0)+drop('step','Years per turn',[1,5,10,25,50,[0,'Variable']],10)+'<label>Starting year<input id="year" type="number" min="-9999" max="99999" value="1"></label><label>Nation count<input type="number" id="num" min="1" max="40" value="13"></label>'+range('count','Continents',3,2,7)+range('cover','Land coverage',48,12,80)+range('rough','Coastline complexity',55,10,90)+range('islands','Island frequency',12,0,60)+range('peaks','Mountain density',50,1,100)+range('wet','Moisture',50,1,100)+range('temp','Temperature',50,1,100)+range('rivers','River density',48,0,100)+'</div></details>'+btn('create','Create world','primary')+'<small>Creating a world replaces the autosave. Use Save game first to keep your current world.</small>',true,'setup')
  dlg.querySelectorAll('input,select').forEach(el=>el.onchange=previewWorld)
  previewWorld()
}
function exportMap(){
  const canvas=document.createElement('canvas')
  const img=Object.assign(Object.create(View.prototype),{g,mode:v.mode,labels:v.labels,markers:v.markers,
    grid:v.grid,canvas,ctx:canvas.getContext('2d'),zoom:1,cx:g.w/2,cy:g.h/2,dirty:true,W:Math.max(2048,g.w)})
  img.H=Math.ceil(g.h*img.W/g.w)+68
  canvas.width=img.W;canvas.height=img.H;img.draw()
  img.ctx.fillStyle='#f8e7bd';img.ctx.textAlign='left';img.ctx.font='bold 28px Lora, serif'
  img.ctx.fillText(g.c.name+'  ·  Year '+g.y+'  ·  '+v.mode,30,img.H-24)
  canvas.toBlob(blob=>download(blob,g.c.name+'-'+g.y+'.png'));v.schedule()
}
function readCfg(){
  for(let k of ['type','name','seed','populate'])cfg[k]=$('#'+k).value.trim()
  for(let k of ['size','count','cover','rough','islands','peaks','wet','temp','rivers'])cfg[k]=+$('#'+k).value
  cfg.mode=$('#modeSelect').value;cfg.years=+$('#step').value;cfg.era=+$('#startAge').value;cfg.year=clamp(Math.floor(+$('#year').value),-9999,99999)
  cfg.nations=clamp(Math.floor(+$('#num').value),1,40);cfg.seed||='Eldara';cfg.name||=cfg.type
  let real=!!regions[cfg.type],custom=cfg.type==='Custom mask'
  if(!real&&cfg.populate==='Borders')cfg.populate=$('#populate').value='Empty'
  $('#populate option[value="Borders"]').disabled=!real
  $('#maskTools').hidden=!custom
  $('#rivers').closest('label').hidden=!usesGeneratedRivers(cfg.type)
  $('#count').disabled=!['Continents','Fragmented World'].includes(cfg.type)
  $('#num').disabled=['Empty','Borders'].includes(cfg.populate)
  for(let k of ['cover','rough','islands'])$('#'+k).disabled=real||custom
}
function getMask(size){
  if(cfg.type!=='Custom mask')return
  if(!maskImage)throw Error('Choose a land mask to import.')
  let c=document.createElement('canvas');c.width=size;c.height=size/2
  let ctx=c.getContext('2d');ctx.drawImage(maskImage,0,0,c.width,c.height)
  let d=ctx.getImageData(0,0,c.width,c.height).data,level=+$('#threshold').value,inv=$('#invert').checked
  return Uint8Array.from({length:size*size/2},(_,i)=>Number((d[4*i+3]>127&&d[4*i]*.3+d[4*i+1]*.59+d[4*i+2]*.11>level)!==inv))
}
let genKey=0
async function previewWorld(){
  let key=++genKey;readCfg()
  let c={...cfg,size:Math.min(cfg.size,512)},el=$('#preview')
  try{
    let geo=geography(c,regions[c.type]?await getEarth():null,getMask(c.size))
    if(key!==genKey||currentPanel!=='setup')return
    let a=preview=new Game(c,geo)
    el.width=a.w;el.height=a.h;el.getContext('2d').drawImage(paintLand(a),0,0)
    $('#geoStatus').textContent=Math.round(a.land*100/a.terrain.length)+'% land · '+a.active.length+' nations'
    $('[data-a="create"]').disabled=false
  }catch(err){if($('#geoStatus')){$('#geoStatus').textContent=err.message;el.width=el.width;$('[data-a="create"]').disabled=true}}
}
const nextPaint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
async function create(){
  readCfg();let c=structuredClone(cfg)
  let button=$('[data-a="create"]');button.disabled=true;button.textContent='Generating…'
  try{
    let mask=getMask(c.size),topo=regions[c.type]?await getEarth():null
    await nextPaint()
    if(!dlg.open||currentPanel!=='setup')return
    init(new Game(c,geography(c,topo,mask)),true)
  }catch(err){button.disabled=false;button.textContent='Create world';$('#geoStatus').textContent=err.message}
}
$('#importMap').onchange=async e=>{
  let file=e.target.files[0];if(!file)return
  try{
    const im=new Image();im.src=URL.createObjectURL(file);await im.decode();URL.revokeObjectURL(im.src)
    maskImage=im;await previewWorld()
  }catch{$('#geoStatus').textContent='Choose a readable PNG, JPEG or WebP file.'}e.target.value=''
}
$('#import').onchange=async e=>{
  let file=e.target.files[0];if(!file)return
  try{
    const imported=await importWorld(file)
    confirmSlot('Import save?','Open “'+imported.c.name+'” and replace the shared autosave?', 'Import',()=>init(imported,true))
  }catch{modal('Import failed','<p>This file could not be read. Choose an exported .chronicle world.</p>')}
  e.target.value=''
}
const saveName=s=>s.label||s.name
const saveDetails=s=>'Year '+s.y+' · Turn '+(s.turn+1)+' · '+s.n+(s.n===1?' nation':' nations')
function slotRow(s,writing=false){
  const name=saveName(s),auto=s.id===AUTOSAVE
  const stamp=new Date(s.time).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
  const info='<span>'+esc(name)+'<small>'+esc(saveDetails(s))+'</small><small>'+esc(stamp)+'</small></span>'
  const select=btn((writing?'overwrite:':'load:')+s.id,icon(auto?'clock':'globe',18)+info,'link',
    'aria-label="'+(writing?'Overwrite ':'Load ')+(auto?'autosave for ':'')+esc(name)+'"')
  return '<div class="slot">'+select+(writing?'':btn('remove:'+s.id,'Delete','danger','aria-label="Delete '+(auto?'autosave for ':'')+esc(name)+'"'))+'</div>'
}
async function showSaves(writing=false){
  const list=await saves(),auto=list.find(s=>s.id===AUTOSAVE),manual=list.filter(s=>s.id!==AUTOSAVE)
  if(writing){
    const overwrite=manual.length?'<hr><h3>Overwrite a save</h3><div class="group">'+manual.map(s=>slotRow(s,true)).join('')+'</div>':''
    modal('Save game',textField('saveName','Save name',g.c.name)+btn('saveNew',icon('save',18)+'Save as new','primary')+overwrite)
    return
  }
  modal('Saved worlds','<div class="pair">'+btn('saveGame','Save game','primary')+btn('new','New world','secondary')+'</div>'+
    '<div class="group"><h3>Autosave</h3>'+(auto?slotRow(auto):'<small>No autosave yet.</small>')+
    '<small>All worlds share this slot. Each autosave replaces the last one.</small></div><hr>'+
    '<div class="group"><h3>Manual saves</h3>'+(manual.length?manual.map(s=>slotRow(s)).join(''):'<small>Use Save game to keep a world here.</small>')+'</div>'+
    btn('import',icon('load',18)+'Import save','secondary'))
}
function confirmSlot(title,message,action,accept,back='close',danger=false){
  modal(title,'<p>'+esc(message)+'</p><div class="pair">'+btn(back,'Cancel','secondary')+
    '<button id="confirmSlot" class="'+(danger?'danger secondary':'primary')+'">'+esc(action)+'</button></div>')
  const button=$('#confirmSlot')
  button.onclick=async()=>{
    button.disabled=true
    try{await accept()}catch(e){modal('Unable to complete action','<p>'+esc(e.message)+'</p>')}
  }
}
async function keepSave(label,slot){
  try{await saveManual(g,label,slot)}
  catch(e){throw Error('Could not save this world. Check available storage or export a backup.')}
  close();toast('Saved “'+(label.trim()||g.c.name)+'”.')
}
async function slotAction(action,id){
  const slot=(await saves()).find(s=>s.id===id)
  if(!slot)throw Error('This save is no longer available.')
  const auto=id===AUTOSAVE,name=saveName(slot),title=(auto?'the autosave for ':'')+'“'+name+'”'
  if(action==='remove'){
    return confirmSlot('Delete save?','Delete '+title+' and its history? This cannot be undone.'+
      (auto?' Continuing play will create a new autosave.':''),'Delete',async()=>{
      await deleteSave(slot);await showSaves()
    },'worlds',true)
  }
  if(action==='overwrite'){
    return confirmSlot('Overwrite save?','Replace '+title+' with '+g.c.name+' at year '+g.y+'? The previous save will be lost.',
      'Overwrite',()=>keepSave(name,slot),'saveGame',true)
  }
  if(auto)return init(await load(slot))
  confirmSlot('Load save?','Load '+title+' at year '+slot.y+'? This replaces the shared autosave. Your manual save will stay unchanged.',
    'Load',async()=>init(await load(slot),true),'worlds')
}
async function menuActions(a){
  const [key,arg]=a.split(':')
  switch(key){
    case 'menu':
      modal(g.c.name,'<small>'+esc(g.c.type)+' · Seed '+esc(g.c.seed)+' · '+(saveError?'Save unavailable':'Autosaves on this device')+'</small><div class="group">'+tile('saveGame','save','Save game')+tile('worlds','load','Saved worlds')+tile('new','plus','New world')+tile('backup','export','Export save')+tile('import','load','Import save')+tile('png','export','Export map PNG')+'<hr>'+tile('mode','dice','Game mode',g.c.mode)+tile('deck','cards','Card deck')+tile('settings','settings','Settings')+tile('help','help','How to play')+'</div>');break
    case 'worlds':return showSaves()
    case 'saveGame':return showSaves(true)
    case 'saveNew':
      $('[data-a="saveNew"]').disabled=true
      return keepSave($('#saveName').value)
    case 'remove':case 'overwrite':case 'load':return slotAction(key,arg)
    case 'backup':backup(g);close();break
    case 'import':$('#import').click();break
    case 'mask':$('#importMap').click();break
    case 'editor':return coastlineEditor()
    case 'png':exportMap();close();break
    case 'mode':if(!arg)return modesDialog()
      if(arg===g.c.mode)return close()
      g.c.mode=arg;finishEvent(g.commit('Mode changed',arg+' mode enabled.',[],false));break
    case 'step':close();step();break
    case 'speed':
      modal('Simulation','<div class="tabs">'+[.5,1,3,10,25].map(s=>btn('rate:'+s,s+'×',s===speed?'active':'')).join('')+'</div><div class="pair">'+btn('step','One turn','secondary')+btn('run:10','10 turns','secondary')+btn('run:100','100 turns','secondary')+'</div>'+btn('run:0','Start simulation','primary'));break
    case 'rate':speed=+arg;simulationBar();close();break
    case 'run':start(+arg);break
    case 'time':case 'settings':return settings()
    case 'apply':{
      const prev=g.era,c=g.c
      c.years=+$('#duration').value
      if(prev!==+$('#age').value||c.eras!==$('#eras').checked){c.era=+$('#age').value;c.year=g.y}
      for(let k of ['labels','markers','grid'])v[k]=$('#'+k).checked
      for(let k of ['eras','costs','repeat','mortality'])c[k]=$('#'+k).checked
      c.display={labels:v.labels,markers:v.markers,grid:v.grid}
      return finishEvent(g.commit('Settings','World settings updated.',[],false))
    }
    case 'new':return setup()
    case 'create':return create()
    case 'shuffle':$('#seed').value=randomSeed();return previewWorld()
    case 'help':return help()
    case 'deck':return deckEditor()
    case 'defaults':dlg.querySelectorAll('[data-weight]').forEach(el=>el.value=deck[el.dataset.weight][0]);break
    case 'weights':
      dlg.querySelectorAll('[data-weight]').forEach(el=>g.c.weights[el.dataset.weight]=clamp(+el.value,0,100))
      finishEvent(g.commit('Card deck','Card weights updated.',[],false));break
    case 'nations':case 'archive':return nations(a==='archive')
    case 'profile':return profile(+arg||g.focus)
    case 'select':return select(+arg,true)
    case 'edit':return edit()
    case 'randomflag':
      flagData=flag(randomSeed());drawFlag($('#editFlag'),flagData)
      for(let k of ['design','symbol','a','b','c'])$('#'+(k.length===1?'color':'')+k).value=flagData[k]
      break
    case 'flagpng':$('#editFlag').toBlob(blob=>download(blob,$('#ename').value+'.png'));break
    case 'updateNation':{
      let n=g.n[profileId]
      n.name=$('#ename').value.trim()||n.name;n.gov=$('#egov').value;n.ruler=$('#eruler').value.trim()||n.ruler
      n.color=$('#ecolor').value;n.flag=flagData
      finishEvent(g.commit('National identity',n.name+' updated its national identity.',[n.id],false));break
    }
    case 'views':modal('Map layers','<div class="group">'+views.map(m=>btn('view:'+m,'<span>'+m+'</span>'+(m===v.mode?icon('check'):''),'link')).join('')+'</div><div class="grid">'+legendRows().join('')+'</div>');break
    case 'view':v.mode=arg;close();render();break
    case 'card':return begin(arg)
    case 'history':return history()
    case 'nationHistory':return history(profileId)
    case 'event':return showEvent(+arg)
    case 'branch':{
      let a=historyGame
      return confirmSlot('Branch here?','Starting a timeline at year '+a.y+' replaces the autosave. Use Save game first to keep your current timeline.','Branch',()=>{
        a.c.name=g.c.name+' · '+a.y
        a.commit('New timeline','Branched from '+g.c.name+' in year '+a.y+'.',[],false)
        init(a,true);toast('New timeline started.')
      })
    }
    case 'addnote':modal('Historical note','<label>Year '+g.y+'<textarea id="note" maxlength="1200" rows="6"></textarea></label>'+btn('note','Record note','primary'));break
    case 'note':if($('#note').value.trim())finishEvent(g.commit('Note',$('#note').value.trim(),[],false));break
    case 'log':download(new Blob([g.events.map(e=>e.y+' · '+e.title+'\n'+e.text).join('\n\n')],{type:'text/plain'}),g.c.name+'-history.txt');break
  }
}


function coastlineEditor(){
  const host=$('#maskTools'),el=document.createElement('div')
  if($('#editCoast'))return
  el.className='group'
  el.innerHTML='<canvas id="editCoast" class="preview" style="touch-action:none;max-height:none" width="1024" height="512"></canvas><div class="pair"><button class="active" id="landBrush">Land</button><button class="secondary" id="seaBrush">Water</button><button class="secondary" id="coastUndo">Undo</button></div>'+range('coastSize','Brush radius',22,3,100)+'<div class="pair"><button class="secondary" id="maskPng">Export mask</button><button class="primary" id="useMask">Use map</button></div>'
  host.prepend(el)
  const canvas=$('#editCoast'),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  let stack=[],painting=false,land=true
  ctx.fillStyle='black';ctx.fillRect(0,0,w,h)
  if(maskImage)ctx.drawImage(maskImage,0,0,w,h)
  $('#landBrush').onclick=()=>{land=true;$('#landBrush').className='active';$('#seaBrush').className='secondary'}
  $('#seaBrush').onclick=()=>{land=false;$('#seaBrush').className='active';$('#landBrush').className='secondary'}
  $('#coastUndo').onclick=()=>{if(stack.length)ctx.putImageData(stack.pop(),0,0)}
  const point=e=>{let r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width*w,(e.clientY-r.top)/r.height*h]}
  canvas.onpointerdown=e=>{
    if(painting)return
    stack.push(ctx.getImageData(0,0,w,h));if(stack.length>10)stack.shift()
    canvas.setPointerCapture(e.pointerId);painting=true
    ctx.beginPath();ctx.moveTo(...point(e));ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=2*$('#coastSize').value;ctx.strokeStyle=land?'white':'black'
    ctx.lineTo(...point(e));ctx.stroke()
  }
  canvas.onpointermove=e=>{if(painting){ctx.lineTo(...point(e));ctx.stroke()}}
  canvas.onpointerup=canvas.onpointercancel=()=>{painting=false}
  $('#useMask').onclick=()=>{maskImage=canvas;el.remove();previewWorld()}
  $('#maskPng').onclick=()=>canvas.toBlob(blob=>download(blob,'Chronicle-mask.png'))
}
if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('./sw.js').catch(()=>{})
}
