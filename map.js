import {colors,clamp,terrainColors} from './world.js'
import {govs} from './game.js'
export const views=['Political','Terrain','Culture','Religion','Diplomacy','Government','Population','Fortifications','Unclaimed']
const colorCache=new Map()
function rgb(color){
  if(!colorCache.has(color))colorCache.set(color,parseInt(color.slice(1),16))
  return colorCache.get(color)
}
const sea='#1b3849',empty='#c5bea2'
export function paintLand(g,mode='Political',focus=0,draft=null){
  let {w,h,terrain,o,u,f,p,n}=g,canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d'),data=ctx.createImageData(w,h),buf=data.data
  const table=n.map(a=>{
    if(!a)return rgb(empty)
    let b=g.n[focus],color=a.color
    if(mode==='Diplomacy')color=a.id===focus?'#ffcf75':b?.friends.includes(a.id)?'#78c3a5':b?.rivals.includes(a.id)?'#d67869':b?.lord===a.id||a.lord===focus&&focus?'#a596d1':b?.group&&b.group===a.group?'#79afd3':'#adb1a5'
    if(mode==='Government')color=colors[govs.indexOf(a.gov)%colors.length]||empty
    if(mode==='Unclaimed')color='#647f80'
    return rgb(color)
  })
  table[0]=rgb(mode==='Unclaimed'?'#ffe0a1':empty)
  const landTones=['','#bbc28a','#83ab79','#b3b07c','#b8b2a1','#dbbe83','#b1c5ad','#81b097','#e2e4d3','#9fbb78'].map(rgb)
  const a=terrainColors.map(rgb),b=colors.map(rgb),dist=new Uint8Array(o.length),alt=mode==='Culture'?u:mode==='Religion'?f:null
  for(let i=0;i<o.length;i++){
    if(!terrain[i])dist[i]=Math.min(dist[i-1]??25,dist[i-w]??25,24)+1
  }
  for(let i=o.length-1;i>=0;i--){
    let j=i*4,col=0,shade=1,t=terrain[i],id=o[i]
    if(!t){
      let d=dist[i]=Math.min(dist[i],(dist[i+1]??25)+1,(dist[i+w]??25)+1)
      if(d>w*.012)continue
      col=d<w*.004?0x335767:d<w*.008?0x294b5d:0x224253
      buf[j+3]=255
    }else{
      col=mode==='Terrain'?a[t]:alt?(alt[i]?b[(alt[i]-1)%b.length]:table[0]):mode==='Population'?(p[i]>85?0xec965c:p[i]>0?0xb3cb8c:0xc9c5af):!id&&mode==='Political'?landTones[t]:table[id]
      if(!terrain[i-1]||!terrain[i+1]||!terrain[i-w]||!terrain[i+w])shade=.88
      if(id&&(o[i-1]!==id||o[i-w]!==id))shade=.47
      if(id&&(o[i+1]!==id||o[i+w]!==id))shade=Math.min(shade,.76)
      if(alt&&(alt[i]!==alt[i+1]||alt[i]!==alt[i+w]))shade=.68
      if(focus&&id===focus&&mode==='Political'){
        if(o[i-1]!==id||o[i+1]!==id||o[i-w]!==id||o[i+w]!==id||o[i-2]!==id||o[i+2]!==id||o[i-2*w]!==id||o[i+2*w]!==id){col=0xffebad;shade=1}
      }
      if(g.rivers?.[i]&&(mode==='Terrain'||!id&&mode==='Political'))col=g.rivers[i]>1?0x557f93:0x6c939b
      if(draft?.taken.has(i))shade=1.2
      buf[j+3]=255
    }
    buf[j]=(col>>16)*shade;buf[j+1]=((col>>8)&255)*shade;buf[j+2]=(col&255)*shade
  }
  ctx.putImageData(data,0,0)
  return canvas
}
export class View{
  constructor(canvas){
    this.canvas=canvas;this.ctx=canvas.getContext('2d');this.zoom=1;this.mode='Political';this.labels=true;this.grid=true;this.markers=true
    new ResizeObserver(()=>this.resize()).observe(canvas)
    document.fonts.ready.then(()=>this.schedule())
  }
  resize(){
    const rect=this.canvas.getBoundingClientRect()
    this.W=rect.width;this.H=rect.height;this.dpr=Math.min(2,window.devicePixelRatio||1)
    this.canvas.width=this.W*this.dpr;this.canvas.height=this.H*this.dpr
    this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0)
    if(this.g)this.draw()
  }
  set(g){
    this.g=g;this.mode='Political';this.zoom=1;this.cx=g.w/2;this.cy=g.h/2;this.draft=null;this.cursor=null
    this.update();this.resize()
    if(this.W<650&&this.W<this.H){
      this.zoom=Math.min(2.8,(this.H-140)/(this.scale*g.h))
      let [x,y]=g.current?g.coord(g.stats[g.focus].interior):[g.w*.47,g.h*.5]
      this.cx=x;this.cy=y
    }
    this.draw()
  }
  get scale(){return Math.min(this.W/this.g.w,Math.max(120,this.H-(this.W<680?122:68))/this.g.h)*this.zoom}
  get left(){return this.W/2-this.cx*this.scale}
  get top(){return this.H/2-this.cy*this.scale-(this.W<680?43:18)}
  locate(i){return [this.left+(i%this.g.w+.5)*this.scale,this.top+((i/this.g.w|0)+.5)*this.scale]}
  project(x,y){return [(x-this.left)/this.scale,(y-this.top)/this.scale]}
  index(x,y){return x<0||y<0||x>=this.g.w||y>=this.g.h?-1:Math.floor(x)+Math.floor(y)*this.g.w}
  zoomAt(mult,x=this.W/2,y=this.H/2){
    let [a,b]=this.project(x,y);this.zoom=clamp(this.zoom*mult,.65,22)
    let [u,v]=this.project(x,y);this.cx+=a-u;this.cy+=b-v;this.schedule()
  }
  fit(){this.cx=this.g.w/2;this.cy=this.g.h/2;this.zoom=1;this.schedule()}
  find(id){let g=this.g;if(!g.stats[id]?.size)return
    const [a,b]=g.coord(g.stats[id].interior)
    this.cx=a;this.cy=b;this.zoom=Math.max(1.65,Math.min(10,Math.sqrt(g.terrain.length/g.stats[id].size)/2));this.schedule()
  }
  update(){this.dirty=true;this.schedule()}
  schedule(){if(!this.queued)this.queued=requestAnimationFrame(()=>{this.queued=null;this.draw()})}
  draw(){
    if(!this.g||!this.W)return
    const c=this.ctx,g=this.g,w=this.W,h=this.H,s=this.scale
    if(this.dirty){this.land=paintLand(g,this.mode,g.focus,this.draft);this.dirty=false}
    let dx=Math.min(g.w*.5,w*.39/s),dy=Math.min(g.h*.5,h*.34/s)
    this.cx=clamp(this.cx,dx,g.w-dx);this.cy=clamp(this.cy,dy,g.h-dy)
    c.fillStyle=sea;c.fillRect(0,0,w,h)
    if(this.grid){
      let step=g.w*s/16
      while(step>146)step/=2
      while(step<53)step*=2
      c.lineWidth=1;c.strokeStyle='rgba(165,204,211,.087)';c.beginPath()
      for(let i=this.left%step;i<w;i+=step){c.moveTo(Math.round(i)+.5,0);c.lineTo(Math.round(i)+.5,h)}
      for(let j=this.top%step;j<h;j+=step){c.moveTo(0,Math.round(j)+.5);c.lineTo(w,Math.round(j)+.5)}
      c.stroke()
    }
    c.imageSmoothingEnabled=false;c.drawImage(this.land,this.left,this.top,g.w*s,g.h*s)
    this.annotations(c)
    if(this.cursor&&this.draft){
      let [x,y,r]=this.cursor;c.beginPath();c.arc(x,y,Math.max(3,r*s),0,Math.PI*2)
      c.fillStyle='#fffcdf33';c.fill();c.strokeStyle='#13222c';c.lineWidth=3;c.stroke();c.strokeStyle='#fff7db';c.lineWidth=1.5;c.stroke()
    }
    if(this.draft?.point!=null){
      const [x,y]=this.locate(this.draft.point);c.strokeStyle='#fffbcb';c.lineWidth=3;c.beginPath();c.arc(x,y,10,0,Math.PI*2);c.stroke()
    }
    const z=document.getElementById('percent');if(z)z.textContent=Math.round(this.zoom*100)+'%'
  }
  stroke(step){
    if(!this.land||!this.draft)return
    const d=this.draft,ctx=this.land.getContext('2d')
    ctx.fillStyle=d.key==='o'?(this.g.n[d.value]?.color||empty):colors[(d.value-1)%colors.length]||empty
    if(this.currentStep!==step){this.currentStep=step;this.painted=0}
    for(let k=this.painted;k<step.length;k++){let i=step[k][0];ctx.fillRect(i%this.g.w,i/this.g.w|0,1,1)}
    this.painted=step.length;this.schedule()
  }
  annotations(c){
    const g=this.g,s=this.scale,occupied=[],labels=[],capitals=new Set()
    let nations=g.active.sort((a,b)=>g.stats[b.id].size-g.stats[a.id].size)
    const visible=(x,y)=>x> -100&&x<this.W+100&&y> -60&&y<this.H+60
    const dot=(x,y,r,fill,stroke,line)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}}
    for(let a of nations){
      let t=g.stats[a.id], [x,y]=this.locate(t.interior),[cx,cy]=this.locate(a.cap)
      if(!visible(x,y)&&!visible(cx,cy))continue
      let d=t.depth*s
      if(this.markers&&a.cap>=0&&(d>11||a.id===g.focus)){
        capitals.add(a.cap)
        dot(cx,cy,4.1,'#fff1c0','#243139',1.5);dot(cx,cy,1.95,'#283035')
        occupied.push([cx-6,cy-6,cx+6,cy+6])
      }
      if(!this.labels||d<13)continue
      let name=a.name.toUpperCase(),size=clamp(Math.min(2.55*d/(name.length*.81),Math.sqrt(d)*1.78),11,24)
      c.font='bold '+size+'px Lora, Georgia, serif'
      c.letterSpacing=Math.round(size*.1)+'px'
      let half=c.measureText(name).width/2
      if(half>Math.max(d*1.65,24)&&a.id!==g.focus)continue
      let space=size*.69
      if(Math.abs(y-cy)<space+10&&Math.abs(x-cx)<half+8)y=cy+(y<cy?-1:1)*(space+9)
      const rect=[x-half-3,y-space,x+half+3,y+space]
      if(occupied.some(o=>o[0]<rect[2]&&o[2]>rect[0]&&o[1]<rect[3]&&o[3]>rect[1]))continue
      occupied.push(rect);labels.push({name,size,x,y})
    }
    c.textAlign='center';c.textBaseline='middle'
    for(let {x,y,size,name} of labels){
      c.font='bold '+size+'px Lora, Georgia, serif';c.letterSpacing=Math.round(size*.1)+'px'
      c.fillStyle='#202d2d';c.shadowColor='#fff8dc70';c.shadowBlur=2;c.fillText(name,x,y);c.shadowBlur=0
    }
    c.letterSpacing='0px'
    if(this.markers){
      for(let a of g.cities){
        let [x,y]=this.locate(a.i);if(!visible(x,y))continue
        if(!capitals.has(a.i)&&this.zoom>1.12)dot(x,y,2.5,'#202d2d','#fff3d2',1)
        if(this.zoom>2.35){
          c.font='bold 13px DM, sans-serif';c.fillStyle='#17232b';c.strokeStyle='#f2e4c1bb';c.lineWidth=2.5;c.strokeText(a.name,x,y+15);c.fillText(a.name,x,y+15)
        }
      }
    }
    if(this.mode==='Population'){
      for(let a of g.cities){let [x,y]=this.locate(a.i);dot(x,y,Math.sqrt(g.p[a.i])*1.15,'#d24a3677','#812c23',1)}
    }
    for(let i of g.forts){
      let [x,y]=this.locate(i)
      if(this.mode==='Fortifications')dot(x,y,g.radius*s,'#fbe7a842','#fbe7a8',1.5)
      if(this.markers||this.mode==='Fortifications'){c.fillStyle='#182830';c.fillRect(x-4,y-4,8,8);c.strokeStyle='#ffdd80';c.lineWidth=1.5;c.strokeRect(x-4,y-4,8,8)}
    }
  }
}

