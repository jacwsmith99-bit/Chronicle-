export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export function hash(s){
  let h=2166136261
  for(let c of String(s)) h=Math.imul(h^c.charCodeAt(0),16777619)
  return h>>>0
}
export function rng(seed){
  let n=hash(seed)
  return ()=>{n=n+0x6D2B79F5|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
}
export const pick=(r,a)=>a[Math.floor(r()*a.length)]
export const colors=['#d48370','#8eb985','#e6ba66','#9c91c8','#61b6ae','#c487a0','#82aad1','#d29e70','#9bc6af','#d3cc7e','#8f9dd7','#c4875f','#73a0a4','#b0be79','#c4a0c4','#86bfcc','#cb8a89','#9eaed0','#beae8b','#84ae96']
export const regions={
  Earth:[-180,180,85,-62],Europe:[-12,42,72,34],Asia:[22,156,75,-11],Africa:[-23,55,39,-36],
  'North America':[-170,-52,77,6],'South America':[-83,-32,14,-56], Oceania:[110,180,0,-50],
  'British Isles':[-11,2.5,59.5,49.5], Mediterranean:[-7,38,47,29],'Middle East':[24,65,45,12],
  Scandinavia:[3,33,72,54],Japan:[128,147,46,30],'Southeast Asia':[90,143,28,-12],
  'Indian Subcontinent':[60,99,38,5],Caribbean:[-91,-59,28,9]
}
export const usesGeneratedRivers=type=>!regions[type]&&type!=='Custom mask'
export const terrains=['Ocean','Plains','Forest','Hills','Mountains','Desert','Tundra','Wetlands','Ice','Grassland']
export const terrainColors=['','#bbc482','#649673','#ac9b76','#8a827e','#e1c288','#abb8b1','#6ca9a0','#d9e6e9','#93bd79']
export const landCost=[0,1,1.2,1.3,2,1.5,1.7,1.5,3,1]
function field(seed){
  let r=rng(seed),t=Float32Array.from({length:65536},()=>r()*2-1)
  return (x,y)=>{
    let ix=Math.floor(x),iy=Math.floor(y),a=(ix&255)+((iy&255)<<8),b=(a+256)&65535
    let u=x-ix,v=y-iy;u*=u*(3-2*u);v*=v*(3-2*v)
    return ((1-u)*t[a]+u*t[(a+1)&65535])*(1-v)+((1-u)*t[b]+u*t[(b+1)&65535])*v
  }
}
let earth
export async function getEarth(){return earth??=await (await fetch('./earth.json')).json()}
function raster(c,w,h,topo){
  const [left,right,top,bottom]=regions[c.type],out=new Uint16Array(w*h),[sx,sy]=topo.transform.scale,[ox,oy]=topo.transform.translate
  const arcs=topo.arcs.map(arc=>{
    let x=0,y=0
    return arc.map(([a,b])=>[(((x+=a)*sx+ox-left)/(right-left))*w,(top-((y+=b)*sy+oy))/(top-bottom)*h])
  })
  const geo=topo.objects.countries.geometries
  geo.forEach((g,idx)=>{
    for(let poly of g.type==='Polygon'?[g.arcs]:g.arcs){
      // Unwrap a ring crossing the date line before scan conversion. Rasterize
      // both edges of the map so no artificial horizontal land bridge is made.
      const span=w*360/(right-left),edges=new Map()
      for(let ring of poly){
        let last=null,shift=0
        for(let i of ring){
          const arc=arcs[i<0?~i:i]
          for(let j=0;j<arc.length;j++){
            let [x1,y1]=arc[i<0?arc.length-1-j:j]
            x1+=shift
            if(last){
              if(x1-last[0]>span*.5){x1-=span;shift-=span}
              else if(last[0]-x1>span*.5){x1+=span;shift+=span}
              let [x0,y0]=last
              const to=Math.min(h,Math.ceil(Math.max(y0,y1)-.5))
              for(let y=Math.max(0,Math.ceil(Math.min(y0,y1)-.5));y<to;y++){
                if(!edges.has(y)) edges.set(y,[])
                edges.get(y).push(x0+(y+.5-y0)*(x1-x0)/(y1-y0))
              }
            }
            last=[x1,y1]
          }
        }
      }
      for(let [y,xs] of edges){
        xs.sort((a,b)=>a-b)
        for(let k=0;k<xs.length-1;k+=2)for(let copy=-1;copy<=1;copy++){
          let a=xs[k]+copy*span,b=xs[k+1]+copy*span
          if(a<w&&b>0)out.fill(idx+1,w*y+clamp(Math.ceil(a-.5),0,w),w*y+clamp(Math.ceil(b-.5),0,w))
        }
      }
    }
  })
  return {out,geo}
}
const defaults=[[.37,.34,.281,.23],[.56,.28,.203,.174],[.73,.46,.242,.19],[.47,.535,.224,.166],[.635,.69,.19,.174],[.695,.827,.122,.116],[1.18,.31,.2,.19],[1.44,.326,.269,.229],[1.625,.38,.215,.16],[1.32,.547,.27,.179],[1.18,.69,.191,.162],[1.065,.756,.104,.104],[1.71,.724,.168,.118],[1.54,.64,.088,.076],[.916,.227,.034,.089]]
function continents(c,r){
  let a=[]
  if(c.type==='Continents'&&c.seed==='Eldara'&&c.count===3){a=defaults.slice(0,c.islands<12?13:15);for(let i=12;i<c.islands;i++)a.push([.1+r()*1.8,.09+r()*.82,.018+r()*.06,.014+r()*.045]);return a}
  if(c.type==='Supercontinent')a.push([1,.5,.78,.36])
  else if(c.type==='Inland Sea')a.push([1,.5,.91,.436])
  else if(c.type==='Twin Continents')a.push([.51,.5,.37,.35],[1.49,.48,.37,.37])
  else if(c.type==='Archipelago'){
    for(let i=0;i<57;i++)a.push([.15+r()*1.7,.14+r()*.72,.038+r()*.091,.03+r()*.078])
  }else{
    for(let i=0;i<c.count;i++){
      let x=.14+1.72*(i+.5)/c.count,y=.32+.36*r(),rad=.57/Math.sqrt(c.count)
      a.push([x,y,rad,rad*.83])
      for(let j=0;j<3;j++)a.push([clamp(x+(r()-.5)*rad*1.8,.18,1.82),clamp(y+(r()-.5)*rad*2,.18,.82),rad*.63,rad*.55])
    }
  }
  for(let i=0;i<c.islands;i++)a.push([.1+r()*1.8,.09+r()*.82,.018+r()*.06,.014+r()*.045])
  return a
}
export function geography(c,topo,mask){
  let w=c.size,h=w>>1
  if(regions[c.type]){
    const [l,r,t,b]=regions[c.type],ratio=(r-l)*Math.cos((t+b)*Math.PI/360)/(t-b)
    h=Math.round(w/clamp(ratio,1,2));w=Math.round(h*ratio)
  }
  let total=w*h,land=0,terrain=new Uint8Array(total),start=new Uint16Array(total),rand=rng(c.seed),
      n=field(c.seed+'geo'),m=field(c.seed+'alt'),p=field(c.seed+'moist'),a=continents(c,rand),
      geo=regions[c.type]?raster(c,w,h,topo):null,ids=[],sites=[],first=c.type==='Continents'&&c.seed==='Eldara'&&c.count===3,
      blocked=new Set()
  for(let i=0;i<total;i++){
    let x=(i%w)/w*2,y=(i/w|0)/h
    if(mask){if(!mask[i])continue}
    else if(geo){if(!geo.out[i])continue}
    else{
      let u=x+.081*n(x*6,y*6)+.031*p(x*14,y*14),v=y+.078*m(x*6,y*6)+.034*n(x*14,y*14)
      let d=-1
      for(let j=0;j<a.length;j++){
        let b=a[j],dx=(u-b[0])/b[2],dy=(v-b[1])/b[3]
        d=Math.max(d,1-(dx*dx+dy*dy))
      }
      d=Math.max(d,-.86)
      if(c.type==='Inland Sea')d=Math.min(d,((u-1)/.48)**2+((v-.5)/.19)**2-1)
      let f=x*8+16,g=y*8+17,noise=0,amp=c.type==='Fragmented World'?1.02:.66
      for(let k=0;k<7;k++){
        noise+=amp*n(f,g);amp*=.63;let tmp=f*1.78+g*.97;g=g*1.78-f*.97;f=tmp
      }
      const edge=clamp((.073-Math.min(x,y,2-x,1-y))*26,0,2)
      if(d-(c.type==='Fragmented World'?.4:0)+noise*c.rough/55+(c.cover-48)*.018-edge<0)continue
    }
    land++
    let lat=geo?Math.abs(regions[c.type][2]+(regions[c.type][3]-regions[c.type][2])*y)/90:Math.abs(y-.5)*2
    let moist=p(x*6,y*6)+.35*n(x*21,y*21)+.18*p(x*47,y*47)+.11*n(x*102,y*102)+.064*m(x*218,y*218)+(c.wet-50)*.014,alt=m(x*8,y*8)+.48*p(x*19,y*19)+.23*m(x*64,y*64)+.10*p(x*150,y*150)+(c.peaks-50)*.012
    lat+=.085*n(x*9,y*9)+(50-c.temp)*.005
    terrain[i]=lat>.926?8:alt>.83?4:lat>.77?6:alt>.57?3:moist<-.41&&lat<.55?5:moist>.82?7:moist>.22?2:moist>-.13?9:1
    if(c.populate==='Borders'&&geo) {
      if(!ids[geo.out[i]]){ids[geo.out[i]]=sites.length+1;sites.push({name:geo.geo[geo.out[i]-1].properties.name,i})}
      start[i]=ids[geo.out[i]]
    }
  }
  if(!land)throw Error('The map needs some land. Adjust the map settings.')
  if(c.populate!=='Empty'&&!sites.length){
    let count=c.populate==='Sparse'?Math.min(c.nations,6):c.nations
    const home=first&&count===13&&c.populate==='Populated'&&!mask
    const anchors=[[.587,.297],[.28,.31],[.734,.506],[.412,.54],[.638,.72],[1.12,.28],[1.403,.207],[1.675,.36],[1.44,.421],[1.225,.472],[1.19,.665],[1.692,.729],[1.513,.619]]
    for(let k=0;k<count;k++){
      let best=-1,score=-Infinity
      for(let j=0;j<(home?2800:180);j++){
        let i=rand()*total|0
        if(!terrain[i]||blocked.has(i))continue
        let x=(i%w)/w*2,y=(i/w|0)/h,dist=10
        for(let q of sites)dist=Math.min(dist,(q.x-x)**2+(q.y-y)**2)
        let s=home?-((anchors[k][0]-x)**2+(anchors[k][1]-y)**2):dist*(.7+.3*rand())/landCost[terrain[i]]
        if(s>score){best=i;score=s}
      }
      if(best<0)continue
      blocked.add(best)
      sites.push({i:best,x:best%w/w*2,y:(best/w|0)/h,home})
    }
    for(let i=0;i<total;i++)if(terrain[i]){
      const x=(i%w)/w*2,y=(i/w|0)/h
      let u=x+.048*m(x*7,y*7)+.019*n(x*26,y*26)+.007*m(x*73,y*73)+.003*p(x*165,y*165),
          v=y+.047*p(x*7,y*7)+.02*m(x*26,y*26)+.008*p(x*72,y*72)+.003*n(x*165,y*165)
      let d=c.populate==='Sparse'?.011:home?.048:1.1/count
      for(let k=0;k<sites.length;k++){
        let q=sites[k],s=(q.x-u)**2+(q.y-v)**2
        if(s<d){d=s;start[i]=k+1}
      }
    }
    sites.forEach((s,k)=>start[s.i]=k+1)
  }
  return {terrain,start,land,w,h,sites,rivers:drainage(terrain,w,c)}
}
export const baseConfig={name:'Eldara',seed:'Eldara',size:1024,type:'Continents',populate:'Empty',count:3,nations:13,cover:48,rough:55,peaks:50,wet:50,temp:50,rivers:48,islands:12,mode:'Classic',year:1,years:10,era:0,eras:true,costs:true,repeat:true,mortality:true,weights:{}}

// Accumulate downhill flow from the interior to the nearest coast or lake.
// The routing cost varies with slope, bedrock and the world's seed.
function drainage(terrain,w,c){
  const count=terrain.length,rivers=new Uint8Array(count)
  if(!c.rivers||!usesGeneratedRivers(c.type))return rivers
  const r=rng(c.seed+'rivers'),d=new Uint16Array(count),offset=[1,-1,w,-w,w+1,w-1,1-w,-w-1]
  let noise=field(c.seed+'drainage')
  for(let i=0;i<count;i++){
    if(terrain[i]&&i>=w&&i%w)d[i]=1+Math.min(d[i-w],d[i-1])
  }
  for(let i=count-1;i>=0;i--)if(d[i])d[i]=Math.min(d[i],1+(d[i+1]||0),1+(d[i+w]||0))
  let springs=[]
  const scale=w/1024
  for(let j=0;j<Math.round(c.rivers*.5);j++){
    let best=0,score=0
    for(let k=0;k<110;k++){
      let i=r()*count|0
      if(d[i]<26*scale||terrain[i]===5)continue
      let weight=(terrain[i]===4?1.6:1)*(r()*.7+.3)*Math.min(95,d[i]/scale)
      if(weight>score&&springs.every(q=>Math.hypot((q%w-i%w),Math.floor(q/w)-Math.floor(i/w))>w*.057)){best=i;score=weight}
    }
    if(!best)continue
    springs.push(best)
    let i=best,last=0,path=[],seen=new Set()
    for(let k=0;terrain[i]&&!rivers[i]&&k<w*.4;k++){
      path.push(i);seen.add(i)
      let low=Infinity,next=i
      for(let dir of offset){
        let q=i+dir
        if(q<0||q>=count||seen.has(q)||Math.abs(q%w-i%w)>1)continue
        let cost=d[q]+1.13*r()+(dir===last?-.11:0)+(terrain[q]===4?.32:0)+noise((q%w)/scale*.14,(q/w|0)/scale*.14)*5*scale+(Math.abs(dir)===1||Math.abs(dir)===w?0:.39)
        if(cost<low){next=q;low=cost}
      }
      if(next===i)break
      last=next-i;i=next
    }
    if(!terrain[i]||rivers[i])path.forEach((p,j)=>rivers[p]=j>path.length*.57?2:1)
  }
  return rivers
}
