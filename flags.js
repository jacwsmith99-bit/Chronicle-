import {pick,rng} from './world.js'
export const motifs=['Bands','Pales','Cross','Chevron','Bend','Quartered','Saltire','Canton','Field','Bisected','Diamond','Scandinavian cross']
export const emblems=['None','Star','Sun','Disc','Diamond','Crescent','Ring','Four-point star','Triangle','Twin bars']
const fields=['#204354','#983e3e','#2d6153','#263c65','#216679','#933d50','#573e68','#274936','#3c487e','#a64e33','#242f46']
const lights=['#ffda78','#fff1ce','#e6ecdf','#ffbc56','#fae7bb']
export function flag(seed,old,partner){
  const r=rng(seed),a=old&&r()<.75?old.a:pick(r,fields),b=partner?partner.b:pick(r,lights),
    c=partner?partner.a:pick(r,fields.filter(x=>x!==a)),design=old&&r()<.24?old.design:pick(r,motifs),symbol=old&&r()<.54?old.symbol:pick(r,emblems)
  return {a,b,c,design,symbol}
}
// Each flag is a recipe of flat fields and simple geometry on a 48 by 32 grid.
function star(x,y,n,inset){
  let inside=false
  for(let j=0;j<n*2;j++){
    const p=j*Math.PI/n,q=(j+1)*Math.PI/n,t=j%2?inset:1,u=j%2?1:inset
    const x1=Math.sin(p)*t,y1=-Math.cos(p)*t,x2=Math.sin(q)*u,y2=-Math.cos(q)*u
    if((y1>y)!==(y2>y)&&x<(x2-x1)*(y-y1)/(y2-y1)+x1)inside=!inside
  }
  return inside
}
export function drawFlag(canvas,f){
  canvas.width=48;canvas.height=32
  const ctx=canvas.getContext('2d')
  for(let j=0;j<32;j++)for(let i=0;i<48;i++){
    const x=i+.5,y=j+.5,X=x-24,Y=y-16
    let ink=f.a
    switch(f.design){
      case 'Bands':ink=y<10?f.a:y>22?f.c:f.b;break
      case 'Pales':ink=x<16?f.a:x>32?f.c:f.b;break
      case 'Cross':if(Math.abs(X)<4||Math.abs(Y)<4)ink=f.b;break
      case 'Chevron':ink=x<23-Math.abs(Y)*1.3?f.b:y<16?f.a:f.c;break
      case 'Bend':ink=Y-X*.66>4?f.c:Y-X*.66< -4?f.a:f.b;break
      case 'Quartered':if((X>0)===(Y>0))ink=f.b;break
      case 'Saltire':if(Math.abs(Math.abs(Y)-Math.abs(X)*.66)<3)ink=f.b;break
      case 'Canton':ink=x<22&&y<18?f.a:y<10||y>=22?f.c:f.b;break
      case 'Bisected':if(y>16)ink=f.b;break
      case 'Diamond':if(Math.abs(X)*.65+Math.abs(Y)<14)ink=f.b;break
      case 'Scandinavian cross':if(Math.abs(x-16)<3||Math.abs(Y)<3)ink=f.b;break
      case 'Field':if(Math.abs(Y)>12)ink=f.c
    }
    const dx=(x-({'Canton':11,'Chevron':9,'Scandinavian cross':16}[f.design]||24))/6.5,dy=(y-(f.design==='Canton'?9:16))/6.5,d=Math.hypot(dx,dy)
    if(f.symbol!=='None'){
      const bg=['Canton','Field'].includes(f.design)?f.a:f.b
      if(d<1.1&&!['Canton','Field','Chevron','Diamond'].includes(f.design))ink=bg
      const embl={'Disc':d<.71,'Sun':d<.51||(d>.64&&d<.96&&Math.sin(Math.atan2(dx,dy)*12)>-.15),
        'Diamond':Math.abs(dx)+Math.abs(dy)<.94,'Crescent':d<.86&&Math.hypot(dx-.32,dy+.14)>.68,
        'Ring':d>.47&&d<.85,'Triangle':dy<.65&&Math.abs(dx)*1.85<dy+.87,
        'Twin bars':Math.abs(dy)<.59&&Math.abs(dx)<.54&&Math.abs(dx)>.16}
      if(embl[f.symbol]||f.symbol==='Star'&&d<1&&star(dx,dy,5,.45)||f.symbol==='Four-point star'&&d<1&&star(dx,dy,4,.35)) ink=bg===f.b?f.a:f.b
    }
    ctx.fillStyle=ink;ctx.fillRect(i,j,1,1)
  }
}

