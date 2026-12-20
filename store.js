import {Game,layers} from './game.js'
import {usesGeneratedRivers} from './world.js'
export const AUTOSAVE='autosave'
const stores=['heads','worlds','history']
const historyKeys=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER])
let db
function open(){
  return db??=new Promise((ok,fail)=>{
    let q=indexedDB.open('chronicle-worlds',1)
    q.onupgradeneeded=()=>{for(let s of ['worlds','heads','history'])q.result.createObjectStore(s)}
    q.onerror=()=>{db=null;fail(q.error)}
    q.onsuccess=()=>ok(q.result)
  })
}
export async function saves(){
  const conn=await open()
  return new Promise((ok,fail)=>{
    const q=conn.transaction('heads').objectStore('heads').getAll()
    q.onsuccess=()=>ok(q.result.sort((a,b)=>b.time-a.time))
    q.onerror=()=>fail(q.error)
  })
}
function record(g){return {v:1,initial:g.initial,w:g.w,h:g.h,terrain:g.terrain,rivers:g.rivers,land:g.land,id:g.id}}

// Read the current slot and update all three stores in one transaction. A failed
// overwrite (including out-of-space errors) leaves the previous slot intact.
async function editSlot(id,expected,edit){
  const conn=await open()
  return new Promise((ok,fail)=>{
    const tx=conn.transaction(stores,'readwrite')
    const heads=tx.objectStore('heads'),q=heads.get(id)
    let error
    tx.oncomplete=()=>ok(id)
    tx.onabort=()=>fail(error||tx.error||Error('Could not update this save.'))
    q.onsuccess=()=>{
      try{
        if(expected&&(!q.result||q.result.time!==expected.time||q.result.writer!==expected.writer))
          throw Error('This save has changed. Reopen Saved worlds and try again.')
        edit(q.result,heads,tx.objectStore('worlds'),tx.objectStore('history'))
      }catch(e){error=e;tx.abort()}
    }
  })
}
function persist(g,id,label,full,expected){
  const count=g.events.length,auto=id===AUTOSAVE
  const head={id,kind:auto?'auto':'manual',label,writer:g.id,time:Date.now(),
    name:g.c.name,turn:g.turn,y:g.y,n:g.active.length,held:g.held,count}
  return editSlot(id,expected,(old,heads,worlds,history)=>{
    // A different world or tab must replace the entire timeline, even if
    // both games have reached the same turn. Normal turns only append deltas.
    const replace=full||!auto||old?.writer!==head.writer||old.count>count
    if(replace){
      history.delete(historyKeys(id))
      worlds.put(record(g),id)
    }
    for(let j=replace?0:old.count;j<count;j++)history.put(g.events[j],[id,j])
    heads.put(head,id)
  })
}
export function save(g,full=false){return persist(g,AUTOSAVE,null,full)}
export function saveManual(g,label,previous){
  if(previous?.id===AUTOSAVE)throw Error('Choose a manual save.')
  return persist(g,previous?.id??crypto.randomUUID(),label.trim()||g.c.name,true,previous)
}
export function deleteSave(head){
  return editSlot(head.id,head,(_,heads,worlds,history)=>{
    heads.delete(head.id)
    worlds.delete(head.id)
    history.delete(historyKeys(head.id))
  })
}
function hydrate(base,events){
  if(!base||base.v!==1||!events?.length||!Number.isInteger(base.w)||!Number.isInteger(base.h)||base.w*base.h>4500000||base.w<2||base.h<2||base.terrain.length!==base.w*base.h)throw Error('Invalid world file.')
  let g=Object.assign(Object.create(Game.prototype),base,{events})
  g.seek(events.length-1)
  if(!g.n||!g.c||!g.land||layers.some(k=>g[k].length!==g.terrain.length)||g.n.some(a=>a&&(!a.flag||!/^#[0-9a-f]{6}$/i.test(a.color))))throw Error('Invalid world data.')
  // Older saves baked fictional rivers into real maps and custom land masks.
  if(!usesGeneratedRivers(g.c.type))g.rivers?.fill(0)
  return g
}
export async function load(head){
  const conn=await open()
  const [current,base,events]=await new Promise((ok,fail)=>{
    const tx=conn.transaction(stores)
    const h=tx.objectStore('heads').get(head.id)
    const world=tx.objectStore('worlds').get(head.id)
    const history=tx.objectStore('history').getAll(historyKeys(head.id))
    tx.oncomplete=()=>ok([h.result,world.result,history.result])
    tx.onabort=()=>fail(tx.error)
  })
  if(!current||current.time!==head.time||current.writer!==head.writer)
    throw Error('This save has changed. Reopen Saved worlds and try again.')
  if(events.length!==current.count)throw Error('Incomplete world history.')
  const g=hydrate(base,events)
  // Play a separate copy. Future autosaves can never target the manual slot.
  g.id=crypto.randomUUID()
  g.held=current.held||null
  return g
}
export function download(blob,file){
  let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export function backup(g){
  const s=JSON.stringify({...record(g),held:g.held,events:g.events},(_,v)=>ArrayBuffer.isView(v)?Array.from(v):v)
  download(new Blob([s],{type:'application/json'}),g.c.name+'-'+g.y+'.chronicle')
}
export async function importWorld(file){
  if(file.size>128000000)throw Error('This file is too large to import.')
  let {events,initial,terrain,rivers,w,h,land,v,held}=JSON.parse(await file.text())
  for(let k of layers)initial[k]=new Uint16Array(initial[k])
  for(let e of events)if(e.meta&&Object.keys(e.meta).some(k=>!['y','turn','c','cities','forts','cult','faith','seq','focus'].includes(k)))throw Error('Unsupported history data.')
  let g=hydrate({initial,terrain:new Uint8Array(terrain),rivers:new Uint8Array(rivers||0),w,h,land,v,id:crypto.randomUUID()},events);if(held&&g.eligible(held.card,g.n[held.id]))g.held=held;return g
}
