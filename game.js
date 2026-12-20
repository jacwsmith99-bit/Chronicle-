import {rng,clamp,pick,colors,landCost,geography} from './world.js'
import {flag} from './flags.js'
export const eras=['Tribal','Ancient','Classical','Medieval','Exploration','Industrial','Modern','Future']
export const years=[0,500,1000,1500,2000,2400,2700,3000]
export const govs=['Kingdom','Republic','Empire','Confederation','City-state','Chiefdom','Theocracy','Federation','Military government','Parliamentary monarchy','Merchant republic','Tribal confederation','Feudal monarchy','Revolutionary state']
export const modes=['Classic','Fate','God','Simulation']
const firstNames=['Veloria','Aster','Solmere','Orinth','Talora','Calden','Esmar','Durn','Lyssia','Veyra','Sareth','Ostara','Khar']
const roots='Aer Al Ar As Bel Bre Cael Cor Dal Dor El Es Fen Gal Hael Har Ir Is Kae Kel Khar Lor Lys Mar Mer Mir Mor Naer Nor Or Os Pel Rae Ren Sar Sel Sor Tal Tor Ul Vael Val Vel Ven Vor Ys Ze'.split(' ')
const suffixes='ara en an ia on eth or ien ar ea is os um ath eia orn esh el un ora iria'.split(' ')
const traits=['Ambitious','Cautious','Diplomatic','Militaristic','Unifier','Tyrannical','Charismatic','Religious','Traditionalist','Reformer','Incompetent','Visionary','Isolationist']
const leader=r=>pick(r,roots)+pick(r,suffixes)
const religion=r=>pick(r,roots)+pick(r,['ism','an faith','ian order','ic rites','ian way'])
export const deck={
  'Found Nation':[12,'found',.0025,'Start a new nation on unclaimed land.'],
  'Small Expansion':[22,'expand',.0015,'Paint outward from the border.'],
  'Medium Expansion':[15,'expand',.004,'Extend a frontier into neighboring land.'],
  'Great Expansion':[6,'expand',.009,'Claim a broad stretch of neighboring territory.'],
  'Exceptional Expansion':[1,'expand',.015,'Lead an extraordinary wave of expansion.'],
  'Border Adjustment':[4,'expand',.0009,'Redraw a short stretch of the frontier.'],
  'Colonization':[4,'colony',.002,'Establish a detached settlement on an unclaimed coast.'],
  'Migration':[2,'migrate',.001,'Settle another region with your people.'],
  'Annexation':[2,'target',0,'Absorb a smaller neighbor and its settlements.'],
  'Territorial Loss':[4,'loss',.08,'Abandon a portion of the nation.'],
  'Secession':[5,'split',.3,'Separate 5–30% of the nation as an independent state.'],
  'Civil War':[3,'split',.5,'Draw a rival state on 5–50% of the territory.'],
  'Collapse':[2,'collapse',0,'Divide the land among successor nations.'],
  'Union':[3,'target',0,'Unite two nations under the selected banner.'],
  'Restoration':[2,'restore',.002,'Reestablish a vanished nation on its former land.'],
  'New Leader':[10,'effect',0,'Install a new ruler with a new trait.'],
  'New Dynasty':[3,'effect',0,'A new family takes the throne.'],
  'Revolution':[4,'effect',0,'Replace the government, ruler and flag.'],
  'Government Reform':[3,'effect',0,'Adopt a different form of government.'],
  'Succession Crisis':[3,'effect',0,'Disputed succession reduces stability by 20.'],
  'Alliance':[5,'target',0,'Form a mutual alliance with another nation.'],
  'Alliance Dissolution':[2,'target',0,'End an existing alliance.'],
  'Rivalry':[4,'target',0,'Establish a rivalry with another nation.'],
  'Reconciliation':[2,'target',0,'End a rivalry and recover stability.'],
  'Vassalization':[2,'target',0,'Bring a smaller state under your protection.'],
  'Independence':[4,'effect',0,'End the nation’s dependency.'],
  'Federation':[2,'target',0,'Create a federation with another nation.'],
  'Political Group':[2,'target',0,'Found a league with a second member.'],
  'Join Political Group':[2,'target',0,'Join the selected member’s organization.'],
  'Leave Political Group':[2,'effect',0,'Withdraw from the current organization.'],
  'Cultural Divergence':[3,'culture',.26,'Give a region a distinct cultural identity.'],
  'Cultural Assimilation':[3,'culture',.35,'Spread the national culture.'],
  'Cultural Revival':[2,'culture',.32,'Return a local ancestral culture to prominence.'],
  'Found Religion':[3,'faith',.42,'Establish a new faith.'],
  'Religious Conversion':[3,'faith',.34,'Spread another nation’s faith to a region.'],
  'Religious Schism':[2,'faith',.35,'Create a separate denomination.'],
  'Religious Revival':[2,'faith',.45,'Restore the state faith in a region.'],
  'Religious Decline':[2,'faith',.24,'A region becomes secular.'],
  'Found City':[7,'point',0,'Place a new city inside the nation.'],
  'Establish Capital':[2,'point',0,'Choose a new seat of government.'],
  'Fortification':[6,'point',0,'Protect a frontier with a fortification.'],
  'Fortification Decline':[2,'effect',0,'The oldest national fortification falls into ruin.'],
  'Golden Age':[3,'effect',0,'Boost stability and double drawing power for five turns.'],
  'Prosperity':[5,'effect',0,'Increase stability by 12 and grow the capital.'],
  'Disaster':[3,'effect',0,'Lose stability and population in the capital.'],
  'Decline':[4,'effect',0,'Reduce stability and military influence.'],
  'Population Growth':[4,'effect',0,'Double the population around the capital.']
}
export const layers=['o','u','f','p']
const clone=structuredClone
const unique=(a)=>[...new Set(a)]
function diff(a,b){
  let out=[]
  for(let i=0;i<b.length;i++)if(a[i]!==b[i]){
    let start=i,v=b[i]
    while(i+1<b.length&&b[i+1]===v&&a[i+1]!==v)i++
    out.push(start,i+1,v)
  }
  return out
}
export const offsets=(w)=>[-1,1,-w,w]
export class Game{
  constructor(c,geo){
    this.c=clone(c);this.w=geo.w;this.h=geo.h;this.terrain=geo.terrain;this.rivers=geo.rivers;this.land=geo.land
    this.o=geo.start;this.u=this.o.slice();this.f=this.o.slice();this.p=Uint16Array.from(this.o,x=>x?8:0)
    this.y=c.year;this.turn=0;this.n=[null];this.cities=[];this.forts=[];this.cult=['Unsettled'];this.faith=['Secular'];this.events=[]
    this.seq=0;this.id=crypto.randomUUID();this.focus=0
    this.randomize()
    for(let s of geo.sites){
      const n=this.make(s.name||(s.home?firstNames[this.n.length-1]:null))
      n.cap=s.i
      this.city(s.i)
    }
    this.focus=this.n[1]?1:0
    this.refresh()
    this.begin()
  }
  randomize(){this.r=rng(this.c.seed+'@'+this.turn+':'+this.seq)}
  make(name,parent){
    let r=this.r,id=this.n.length
    if(!name){let tries=0;do{name=leader(r)}while(this.n.some(n=>n?.name===name)&&++tries<30)}
    if(this.n.some(n=>n?.name===name))name+=' '+id
    let color=colors[(id-1)%colors.length]
    if(parent&&parent.color===color)color=colors[(id+2)%colors.length]
    let culture=parent?.culture||this.cult.push(name.replace(/a$/,'')+'an')-1
    let faith=parent?.faith||this.faith.push(religion(r))-1
    let n={id,name,color,flag:flag(this.c.seed+id,parent?.flag),born:this.y,cap:-1,dead:null,parents:parent?[parent.id]:[],culture,faith,
      gov:pick(r,govs.slice(0,6)),st:55+Math.floor(r()*33),mil:35+Math.floor(r()*51),ex:30+Math.floor(r()*60),
      dynasty:parent?.dynasty||leader(r),friends:[],rivals:[],lord:0,group:'',golden:0}
    this.lead(n);this.n.push(n);return n
  }
  lead(n){n.ruler=leader(this.r);n.trait=pick(this.r,traits);n.since=this.y;n.end=this.y+15+Math.floor(this.r()*41)}
  city(i){if(!this.cities.some(c=>c.i===i))this.cities.push({i,name:leader(this.r),born:this.y});this.p[i]=Math.max(90,this.p[i])}
  get era(){if(!this.c.eras)return this.c.era
    const t=years[this.c.era]+this.y-this.c.year
    return Math.max(0,years.findLastIndex(x=>x<=t))
  }
  get active(){return this.n.filter(x=>x&&x.dead===null&&this.stats[x.id]?.size)}
  get current(){return this.n[this.focus]||null}
  get radius(){return Math.round(this.w/48)}
  get fortPower(){return [1.25,1.5,1.5,2,2.25,2,1.75,1.75][this.era]}
  get neighbors(){return offsets(this.w)}
  near(i,d){return i+d>=0&&i+d<this.o.length&&(Math.abs(d)!==1||Math.floor(i/this.w)===Math.floor((i+d)/this.w))}
  coord(i){return [i%this.w,Math.floor(i/this.w)]}
  dist(i,j){return Math.hypot(i%this.w-j%this.w,Math.floor(i/this.w)-Math.floor(j/this.w))}
  refresh(){
    const {o,w,h,n,terrain,u,f}=this,stats=this.stats=n.map(()=>({size:0,own:0,coast:false,front:[],adj:new Set(),interior:0,depth:0,foreign:0,mixed:0})),ds=this.neighbors
    let dmap=new Uint16Array(o.length)
    for(let i=0;i<o.length;i++){
      let id=o[i],s=stats[id]
      if(!terrain[i])continue
      s.size++
      if(!id){s.interior=i;if(!terrain[i-1]||!terrain[i+1]||!terrain[i-w]||!terrain[i+w])s.coast=true;continue}
      if(u[i]===n[id].culture)s.own++
      if(f[i]!==n[id].faith)s.mixed++
      if(s.size===1)s.interior=i
      let around=true,front=false
      for(let d of ds){
        let j=i+d
        if(Math.abs(d)===1&&Math.floor(i/w)!==Math.floor(j/w)){around=false;continue}
        if(o[j]===id)continue
        around=false
        if(!terrain[j])s.coast=true
        else {front=true;if(o[j])s.adj.add(o[j])}
      }
      if(front)s.front.push(i)
      dmap[i]=around?Math.min(dmap[i-1],dmap[i-w])+1:1
    }
    for(let i=o.length-1;i>=0;i--){
      let id=o[i];if(!id)continue
      let s=stats[id],d=dmap[i]
      if(d>1)d=dmap[i]=Math.min(d,1+dmap[i+1],1+dmap[i+w])
      if(d>s.depth){s.interior=i;s.depth=d}
    }
    this.depth=dmap
    for(let a of n)if(a){
      const s=stats[a.id]
      s.unity=Math.round(s.own*100/(s.size||1))
      if(!s.size){if(a.dead===null){a.dead=this.y;a.last=a.cap};a.cap=-1;continue}
      a.dead=null
      if(o[a.cap]!==a.id){
        if(a.cap>=0)a.st=Math.max(0,a.st-12)
        a.cap=this.cities.find(c=>o[c.i]===a.id)?.i??s.interior
        this.city(a.cap)
      }
      if(!stats[a.lord]?.size)a.lord=0
      for(let key of ['friends','rivals'])a[key]=a[key].filter(j=>stats[j]?.size)
    }
    if(!stats[this.focus]?.size||!this.focus)this.focus=this.active[0]?.id||0
  }
  meta(){return clone({n:this.n,cities:this.cities,forts:this.forts,cult:this.cult,faith:this.faith,y:this.y,turn:this.turn,seq:this.seq,focus:this.focus,c:this.c})}
  snap(){return {...this.meta(),...Object.fromEntries(layers.map(k=>[k,this[k].slice()]))}}
  begin(){
    this.initial=this.snap()
    this.events=[{title:'World founded',text:this.active.length?this.active.length+' nations begin their history.':'A blank world awaits its first nation.',y:this.y,turn:0,ids:[],focus:this.focus}]
    this.before=this.initial
  }
  restore(s){Object.assign(this,clone(s));this.refresh();this.randomize()}
  seek(index){
    let data=clone(this.initial)
    for(let j=1;j<=index;j++){
      let e=this.events[j]
      for(let [k,v] of Object.entries(e.meta))data[k]=v
      for(let n of e.changed)data.n[n.id]=n
      for(let k of layers){let arr=e[k];if(arr)for(let i=0;i<arr.length;i+=3)data[k].fill(arr[i+2],arr[i],arr[i+1])}
    }
    this.restore(data);this.before=this.snap()
  }
  rollback(){let id=this.focus;this.restore(this.before);if(id&&this.stats[id]?.size)this.focus=id}
  commit(title,text,ids,advance=true){
    let prev=this.before
    this.refresh()
    const fallen=this.n.filter(a=>a&&a.dead!==null&&prev.n[a.id]?.dead===null)
    if(fallen.length)text+=' '+fallen.map(a=>a.name).join(', ')+' fell.'
    if(advance){
      this.turn++
      const dt=this.c.years||({expand:12,split:6,point:3,faith:5}[deck[title]?.[1]]||8)
      this.y+=dt
      for(let a of this.active){
        if(this.c.mortality)while(a.end<=this.y){
          let yr=a.end,current=this.y;this.y=yr;this.lead(a);this.y=current
        }
        a.st=clamp(a.st,0,100);a.mil=clamp(a.mil,0,100)
      }
      for(let c of this.cities)if(this.o[c.i])this.p[c.i]=Math.min(65535,this.p[c.i]+Math.ceil(dt/5))
    }
    this.seq++
    const e={turn:this.turn,y:this.y,ids:unique(ids.filter(Boolean)),title,text,meta:{},changed:[]}
    const now=this.meta()
    for(let k in now)if(k!=='n'&&JSON.stringify(now[k])!==JSON.stringify(prev[k]))e.meta[k]=now[k]
    for(let a of now.n)if(a&&JSON.stringify(a)!==JSON.stringify(prev.n[a.id]))e.changed.push(a)
    for(let k of layers){let d=diff(prev[k],this[k]);if(d.length)e[k]=d}
    this.events.push(e);this.before=this.snap();this.randomize()
    return e
  }
  targets(card,n){
    return this.active.filter(b=>{
      if(!n||b.id===n.id)return false
      let id=b.id,fr=n.friends.includes(id),rv=n.rivals.includes(id)
      switch(card){
        case 'Union':return !rv&&(fr||this.stats[n.id].adj.has(id))
        case 'Annexation':return !fr&&this.stats[n.id].adj.has(id)&&this.stats[n.id].size>2*this.stats[id].size&&n.mil>=b.mil*.7
        case 'Alliance':return !fr&&!rv
        case 'Rivalry':return !rv&&!fr
        case 'Reconciliation':return rv
        case 'Alliance Dissolution':return fr
        case 'Vassalization':return !b.lord&&!n.lord&&this.stats[id].size<this.stats[n.id].size
        case 'Join Political Group':return b.group&&!n.group
        default:return !b.group&&!n.group
      }
    })
  }
  eligible(card,n){
    if(card==='Found Nation')return !!this.stats[0].size
    if(!n)return false
    let k=deck[card][1],s=this.stats[n.id]
    if(k==='target')return this.targets(card,n).length>0
    if(k==='expand')return s.front.length>0
    if(k==='point')return s.size>this.cities.length+this.forts.length+1
    if(k==='split'||k==='collapse')return s.size>=40
    if(k==='loss')return s.size>=15
    if(k==='restore')return this.n.some(a=>a&&a.dead!==null&&a.last>=0)
    if(k==='colony')return s.coast&&this.stats[0].coast&&this.stats[0].size>0&&(this.era>=4||this.c.mode==='God')
    if(k==='migrate')return this.stats[0].size>0
    if(card==='Independence')return !!n.lord
    if(card==='Leave Political Group')return !!n.group
    if(card==='Cultural Revival'||card==='Cultural Assimilation')return s.unity<100
    if(card==='Religious Conversion')return this.faith.length>2&&s.mixed<s.size
    if(card==='Religious Revival')return !!s.mixed
    if(card==='Fortification Decline')return this.forts.some(i=>this.o[i]===n.id)
    return true
  }
  chooseNation(){
    let list=this.active
    const weight=a=>(1+Math.sqrt(this.stats[a.id].size/this.land)*3+(100-a.st)/100)*(this.events.slice(-3).some(e=>e.ids.includes(a.id))?.28:1)
    let d=this.r()*list.reduce((s,n)=>s+weight(n),0)
    this.focus=(list.find(a=>(d-=weight(a))<=0)||list[0])?.id||0
  }
  draw(){
    let n=this.current,total=0,choices=[]
    for(let [card,[base,k]] of Object.entries(deck)){
      if(!this.eligible(card,n))continue
      let v=this.c.weights[card]??base
      if(this.c.repeat&&this.events.slice(-5).some(e=>e.title===card))v*=.3
      if(n){
        let s=this.stats[n.id]
        if(k==='expand')v*=(.6+n.ex/75)*(n.trait==='Ambitious'?1.5:n.trait==='Cautious'?.6:1)
        if(['split','collapse'].includes(k))v*=(.4+(100-n.st)/50+(100-s.unity)/85+s.size/this.land*4)*(n.trait==='Tyrannical'?1.4:1)
        if(k==='target')v*=n.trait==='Diplomatic'?1.7:n.trait==='Isolationist'?.3:1
        if(k==='faith')v*=n.trait==='Religious'||n.gov==='Theocracy'?2:1
        if(card==='Fortification'&&this.era===3)v*=2
        if(card==='Revolution'&&this.era>=5)v*=2
        if(this.c.mode!=='God'&&this.active.length<8){
          let young=this.active.length<4
          if(k==='expand')v*=young?1.8:1.35
          else if(k!=='found')v*=young?.23:.62
        }
        if(card==='Found Nation')v*=Math.min(1,6*this.stats[0].size/this.land)*(this.active.length<4?4:this.active.length<8?2.2:1)
        if(card==='Golden Age'&&n.trait==='Visionary')v*=2
      }
      if(v>0)choices.push([card,total+=v])
    }
    const ticket=this.r()*total
    return choices.find(a=>a[1]>ticket)?.[0]||null
  }

  resolve(card,target,i){
    let a=this.current,b=this.n[target],s=this.stats[a.id],r=this.r,ids=[a.id],title=a.name,detail=''
    const relate=(key,v)=>{for(let [x,y] of [[a,b],[b,a]])x[key]=v?unique(x[key].concat(y.id)):x[key].filter(id=>id!==y.id)}
    if(b)ids.push(target)
    switch(card){
      case 'New Dynasty':a.dynasty=leader(r)
      case 'New Leader':this.lead(a);detail=a.ruler+' took office.';break
      case 'Revolution':this.lead(a);a.flag=flag(a.name+this.turn,a.flag);a.st-=10
      case 'Government Reform':a.gov=pick(r,govs.filter(t=>t!==a.gov));detail='The new government is a '+a.gov.toLowerCase()+'.';break
      case 'Succession Crisis':a.st-=20;break
      case 'Prosperity':a.st+=12;this.p[a.cap]=Math.min(this.p[a.cap]+60,65535);break
      case 'Population Growth':this.p[a.cap]=Math.min(65535,this.p[a.cap]*2);break
      case 'Disaster':a.st-=14;this.p[a.cap]>>=1;break
      case 'Decline':a.st-=10;a.mil-=8;break
      case 'Golden Age':a.st+=24;a.golden=this.turn+6;break
      case 'Independence':a.lord=0;a.st+=5;break
      case 'Fortification Decline':this.forts.splice(this.forts.findIndex(i=>this.o[i]===a.id),1);break
      case 'Fortification':this.forts.push(i);break
      case 'Found City':this.city(i);detail=this.cities.find(c=>c.i===i).name+' was founded.';break
      case 'Establish Capital':this.city(i);a.cap=i;detail=this.cities.find(c=>c.i===i).name+' became the capital.';break
      case 'Reconciliation':relate('rivals',false);a.st+=5;b.st+=5;break
      case 'Alliance':relate('friends',true);break
      case 'Rivalry':relate('rivals',true);break
      case 'Alliance Dissolution':relate('friends',false);break
      case 'Vassalization':b.lord=a.id;break
      case 'Federation':case 'Political Group':a.group=b.group=a.name+(card==='Federation'?' Federation':' League');break
      case 'Leave Political Group':a.group='';break
      case 'Join Political Group':a.group=b.group;break
      case 'Union':case 'Annexation':
        for(let j=0;j<this.o.length;j++)if(this.o[j]===b.id)this.o[j]=a.id
        if(card==='Union'){a.flag=flag(a.name+b.name+this.turn,a.flag,b.flag);a.st+=7;a.parents=unique([...a.parents,b.id])}
        else a.st-=6
        break
      case 'Collapse':{
        let points=[a.cap],pool=[]
        for(let j=0;j<this.o.length;j++)if(this.o[j]===a.id)pool.push(j)
        let num=clamp(2+Math.floor(s.size/this.land*15),2,6),states=[a]
        for(let k=1;k<num;k++){
          let best=-1,max=-1
          for(let l=0;l<60;l++){
            let z=pick(r,pool),score=Math.min(...points.map(t=>this.dist(z,t)))
            if(score>max){best=z;max=score}
          }
          if(max<=0)break
          points.push(best);const child=this.make(null,a);child.cap=best;this.city(best);ids.push(child.id);states.push(child)
        }
        for(let j of pool){
          let best=0,min=Infinity
          for(let k=0;k<points.length;k++){
            let d=this.dist(j,points[k])*(this.u[j]===this.u[points[k]]?.91:1)
            if(d<min){min=d;best=k}
          }
          this.o[j]=states[best].id
        }
        a.st=50;detail=states.slice(1).map(x=>x.name).join(', ')+' broke away.';break
      }
    }
    return this.commit(card,title+(b?' and '+b.name:'')+' · '+(detail||card),ids)
  }
}
export class Draft{
  constructor(g,card){
    this.g=g;this.card=card;this.n=g.current;this.taken=new Set();this.steps=[];this.redos=[]
    let [,k,pct]=deck[card]||[0,'free',0];this.k=k
    const n=this.n,s=n&&g.stats[n.id]
    this.budget=k==='free'||g.c.mode==='God'&&k!=='split'?Infinity:Math.max(['found','expand','restore','migrate','colony'].includes(k)?12:1,Math.round(pct*(['split','loss','culture','faith'].includes(k)?s.size:g.land)*(k==='expand'&&n.golden>g.turn?2:1)))
    this.min=k==='split'?Math.ceil(s.size*.05):1;this.spent=0
    this.key=({culture:'u',faith:'f'})[k]||'o'
    const cult=g.cult,faith=g.faith,r=g.r
    if(k==='found'||k==='split'){
      this.child=g.make(null,k==='split'?n:null)
      if(card==='Civil War'){this.child.rivals.push(n.id);n.rivals.push(this.child.id);this.child.name='Free '+n.name}
    }
    if(k==='restore'){
      this.child=pick(r,g.n.filter(x=>x&&x.dead!==null&&x.last>=0))
      this.child.cap=-1;this.child.st=60;g.lead(this.child)
    }
    this.value=this.child?.id||n?.id||0
    if(k==='loss')this.value=0
    if(k==='culture')this.value=card==='Cultural Divergence'?cult.push(leader(r)+'i')-1:card==='Cultural Revival'?g.u.find((v,i)=>v&&g.o[i]===n.id&&v!==n.culture)||n.culture:n.culture
    if(k==='faith')this.value=card==='Religious Decline'?0:card==='Religious Revival'?n.faith:card==='Religious Conversion'?pick(r,faith.map((_,i)=>i).filter(i=>i&&i!==n.faith)):faith.push(card==='Religious Schism'?'New '+faith[n.faith]:religion(r))-1
  }
  get valid(){return this.k==='point'?this.point!=null:this.taken.size>=this.min}
  get left(){return this.budget-this.spent}
  cost(i){
    let {g,n,k,value,key,taken}=this,id=g.o[i],tid=g.terrain[i]
    if(!tid||taken.has(i))return 0
    if(k==='point')return id===n.id&&!g.forts.includes(i)&&!g.cities.some(c=>c.i===i)?1:0
    if(g[key][i]===value)return 0
    if(k==='free')return 1
    const connected=()=>g.neighbors.some(d=>g.near(i,d)&&(k==='expand'?g.o[i+d]===value:taken.has(i+d)))
    if(k==='expand'&&!connected())return 0
    if(['culture','faith','split','loss'].includes(k)){
      if(id!==n.id)return 0
      if(k==='split'&&taken.size&&!connected()&&!this.detached)return 0
      return 1
    }
    if(['migrate','colony','found'].includes(k)){
      if(id||taken.size&&!connected())return 0
      if(k==='colony'&&!taken.size&&!g.neighbors.some(d=>!g.terrain[i+d]))return 0
    }
    if(k==='restore'&&(taken.size?!connected():g.dist(i,this.child.last)>g.w*.075&&g.u[i]!==this.child.culture))return 0
    let base=g.c.costs?landCost[tid]*(g.rivers?.[i]?1.12:1):1
    if(id&&n){
      base*=1.5*clamp(1+(g.n[id].mil-n.mil)/180,.6,1.5)
      if(g.c.costs&&g.forts.some(f=>g.o[f]===id&&g.dist(i,f)<=g.radius))base*=g.fortPower
    }
    return Math.round(base*100)/100
  }
  apply(i,step){
    let cost=this.cost(i)
    if(!cost||cost>this.left+.00001)return false
    let array=this.g[this.key]
    step.push([i,array[i],cost]);array[i]=this.value;this.taken.add(i);this.spent+=cost;return true
  }
  stroke(step){if(step.length){this.steps.push(step);this.redos=[]}}
  undo(redo=false){
    let step=(redo?this.redos:this.steps).pop();if(!step)return
    for(let [i,old,c] of step){
      this.g[this.key][i]=redo?this.value:old
      if(redo)this.taken.add(i);else this.taken.delete(i)
      this.spent+=redo?c:-c
    }
    ;(redo?this.steps:this.redos).push(step)
  }
  auto(){
    const {g,k,n,taken}=this,o=g.o,r=g.r,ds=g.neighbors
    if(k==='expand'&&this.left<1)return
    let seed=-1,best=-Infinity
    const search=(i)=>{
      let cost=this.cost(i);if(!cost||cost>this.left)return
      let score=1.7*r()-cost*.45
      if(k==='expand')score+=o[i]?(n.friends.includes(o[i])?-10:n.rivals.includes(o[i])?1:0):.68
      if(k==='split')score+=g.dist(i,n.cap)/g.h
      if(score>best){seed=i;best=score}
    }
    if(k==='expand'){
      let f=g.stats[n.id].front
      for(let j=0;j<Math.min(90,f.length);j++){
        let i=pick(r,f);for(let d of ds)search(i+d)
      }
      if(seed<0)for(let i of f)for(let d of ds)search(i+d)
    }else{
      for(let j=0;j<1600;j++)search(Math.floor(r()*o.length))
      if(seed<0)for(let i=0;i<o.length;i++)search(i)
    }
    if(seed<0&&k==='split'&&this.taken.size&&!this.valid){this.detached=true;for(let j=0;j<o.length;j++)if(o[j]===n.id){seed=j;break}}
    if(seed<0)return
    if(k==='point'){this.point=seed;return}
    let step=[],queue=[seed],queued=new Set(queue),limit=taken.size+Math.round(deck[this.card][2]*(['split','loss','culture','faith'].includes(k)?g.stats[n.id].size:g.land))
    if(Number.isFinite(this.budget))limit=this.budget
    for(let j=0;j<queue.length&&this.left>=.5&&taken.size<Math.max(1,limit);j++){
      const z=j+Math.floor(r()*Math.min(queue.length-j,14));[queue[j],queue[z]]=[queue[z],queue[j]]
      let i=queue[j]
      if(!this.apply(i,step))continue
      for(let d of ds)if(g.near(i,d)&&!queued.has(i+d)){queued.add(i+d);queue.push(i+d)}
    }
    this.stroke(step)
    if(!this.valid&&k==='split'){
      let more=[]
      // If an entire island is smaller than the minimum size, add one
      // connected piece at a time from the remaining islands.
      for(let j=0;j<o.length&&taken.size<this.min;j++)if(o[j]===n.id){
        this.detached=true;this.apply(j,more);this.detached=false
        const fringe=[j]
        for(let z=0;z<fringe.length&&taken.size<this.min;z++){
          for(let d of ds)if(g.near(fringe[z],d)&&this.apply(fringe[z]+d,more))fringe.push(fringe[z]+d)
        }
      }
      this.stroke(more)
    }
  }
  finish(){
    if(!this.valid)return
    let {g,card,k,n,child,taken,value}=this
    if(k==='point')return g.resolve(card,0,this.point)
    let ids=[n?.id],name=n?.name||'',first=taken.values().next().value
    if(child){
      child.cap=first;g.city(first);ids.push(child.id);g.focus=child.id
      name=child.name+(k==='split'?' left '+name:'')
    }
    if(k==='colony'||k==='migrate')g.city(first)
    if(this.key==='o')for(let i of taken){
      let p=g.before.o[i]
      if(p&&!ids.includes(p))ids.push(p)
      if(value){
        if(!g.u[i]||k==='migrate')g.u[i]=g.n[value].culture
        if(!g.f[i]&&k==='found')g.f[i]=g.n[value].faith
        if(!g.f[i]&&!g.p[i])g.f[i]=g.n[value].faith
        if(!g.p[i])g.p[i]=8
      }
    }
    if(card==='Found Religion')n.faith=value
    if(k==='culture'||k==='faith')name+=' · '+(k==='faith'?g.faith:g.cult)[value]
    return g.commit(card,name+' · '+taken.size.toLocaleString()+' land cells changed.',ids)
  }
}
export function simulate(g,card){
  if(!card){g.chooseNation();card=!g.current?'Found Nation':g.draw()}
  if(!card)return null
  let kind=deck[card][1]
  if(kind==='effect')return g.resolve(card)
  if(kind==='target')return g.resolve(card,pick(g.r,g.targets(card,g.current)).id)
  let d=new Draft(g,card);d.auto()
  if(!d.valid){g.rollback();return null}
  return d.finish()
}

