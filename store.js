import {Game,layers} from './game.js'
import {usesGeneratedRivers} from './world.js'
let db
async function open(){
  if(db)return db
  db=await new Promise((ok,fail)=>{
    let q=indexedDB.open('chronicle-worlds',1)
    q.onupgradeneeded=()=>{for(let s of ['worlds','heads','history'])q.result.createObjectStore(s)}
    q.onerror=()=>fail(q.error);q.onsuccess=()=>ok(q.result)
  })
  return db
}
async function read(s,key,all=false){
  let conn=await open()
  return new Promise((ok,fail)=>{
    let t=conn.transaction(s).objectStore(s),q=all?t.getAll(key):t.get(key)
    q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error)
  })
}
export async function saves(){return (await read('heads',null,true)).sort((a,b)=>b.time-a.time)}
function record(g){return {v:1,initial:g.initial,w:g.w,h:g.h,terrain:g.terrain,rivers:g.rivers,land:g.land,id:g.id}}
export async function save(g,full=false){
  let conn=await open()
  return new Promise((ok,fail)=>{
    let t=conn.transaction(['heads','worlds','history'],'readwrite')
    if(full||g.events.length===1)t.objectStore('worlds').put(record(g),g.id)
    let start=full?0:Math.max(0,g.events.length-1)
    for(let j=start;j<g.events.length;j++)t.objectStore('history').put(g.events[j],[g.id,j])
    t.objectStore('heads').put({id:g.id,time:Date.now(),name:g.c.name,turn:g.turn,y:g.y,n:g.active.length,held:g.held,count:g.events.length},g.id)
    t.oncomplete=ok;t.onabort=()=>fail(t.error)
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
  const g=hydrate(await read('worlds',head.id),await read('history',IDBKeyRange.bound([head.id,0],[head.id,head.count-1]),true))
  if(g.events.length!==head.count)throw Error('Incomplete world history.')
  g.held=head.held||null;return g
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
