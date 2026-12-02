export const mean = (a:number[]) => a.length ? a.reduce((s,x)=>s+x,0)/a.length : null
export function stats(a:number[]) {
  const sorted=[...a].sort((x,y)=>x-y), n=a.length, avg=mean(a)
  const q=(p:number)=>{if(!n)return null; const i=(n-1)*p, lo=Math.floor(i);return sorted[lo]+(sorted[Math.ceil(i)]-sorted[lo])*(i-lo)}
  const variance=avg===null?null:mean(a.map(x=>(x-avg)**2))
  return {n,mean:avg,median:q(.5),variance,sd:variance===null?null:Math.sqrt(variance),min:q(0),q1:q(.25),q3:q(.75),max:q(1)}
}
export function regression(p:{x:number;y:number}[]){
  const x=mean(p.map(v=>v.x)),y=mean(p.map(v=>v.y))
  if(x===null||y===null||p.length<2)return null
  const xx=p.reduce((s,v)=>s+(v.x-x)**2,0), yy=p.reduce((s,v)=>s+(v.y-y)**2,0)
  const xy=p.reduce((s,v)=>s+(v.x-x)*(v.y-y),0)
  if(!xx||!yy)return null
  return {r:xy/Math.sqrt(xx*yy),slope:xy/xx,intercept:y-xy/xx*x}
}
export const shuffle = <T,>(a:T[]) => {
  const b=[...a]
  for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}
  return b
}
export function lab(rgb:number[]){
  const [r,g,b]=rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  const [x,y,z]=[(.4124564*r+.3575761*g+.1804375*b)/.95047,.2126729*r+.7151522*g+.072175*b,(.0193339*r+.119192*g+.9503041*b)/1.08883].map(v=>v>216/24389?Math.cbrt(v):(841/108)*v+4/29)
  return [116*y-16,500*(x-y),200*(y-z)]
}
export const deltaE=(a:number[],b:number[])=>Math.hypot(...lab(a).map((v,i)=>v-lab(b)[i]))
export type Point={x:number;y:number;t:number}
export function motion(points:Point[],guide:Pick<Point,'x'|'y'>[]){
  const distances=points.map(p=>Math.min(...guide.map(g=>Math.hypot(g.x-p.x,g.y-p.y))))
  const rows=points.map((p,i)=>{
    const prev=points[i-1], dt=prev?(p.t-prev.t)/1000:0
    return {...p,deviation:distances[i],speed:prev&&dt>0?Math.hypot(p.x-prev.x,p.y-prev.y)/dt:null}
  }).map((p,i,a)=>({...p,acceleration:i&&p.speed!==null&&a[i-1].speed!==null&&p.t>a[i-1].t?(p.speed-a[i-1].speed!)/((p.t-a[i-1].t)/1000):null}))
  return {rows,deviation:stats(distances),speed:stats(rows.flatMap(p=>p.speed===null?[]:[p.speed])),duration:points.length?points.at(-1)!.t-points[0].t:null}
}
export type Sample={t:number;r:number;g:number;b:number}
export function pulse(samples:Sample[]){
  const span=((samples.at(-1)?.t??0)-(samples[0]?.t??0))/1000
  if(span<12||samples.length/span<12)return {bpm:null,quality:0,reason:'영상 길이 또는 프레임 수 부족',wave:[]}
  const n=Math.floor(span*20), grid=Array.from({length:n},(_,i)=>samples[0].t+i*50)
  let j=0
  const raw=grid.map(t=>{
    while(j+1<samples.length-1&&samples[j+1].t<t)j++
    const a=samples[j],b=samples[j+1]
    return a.g+(b.g-a.g)*(t-a.t)/(b.t-a.t||1)
  })
  const filtered=raw.map((v,i)=>v-mean(raw.slice(Math.max(0,i-15),i+16))!)
  const smooth=filtered.map((_,i)=>mean(filtered.slice(Math.max(0,i-1),i+2))!)
  const wave=smooth.map((value,i)=>({time:i/20,value}))
  const power=Array.from({length:151},(_,k)=>{
    const bpm=40+k
    let re=0,im=0
    smooth.forEach((v,i)=>{
      const w=.5-.5*Math.cos(2*Math.PI*i/(n-1)), angle=2*Math.PI*bpm*i/1200
      re+=v*w*Math.cos(angle);im+=v*w*Math.sin(angle)
    })
    return {bpm,p:re*re+im*im}
  })
  const peak=power.reduce((a,b)=>a.p>b.p?a:b), total=power.reduce((s,v)=>s+v.p,0)
  const quality=total?power.filter(v=>Math.abs(v.bpm-peak.bpm)<=5).reduce((s,v)=>s+v.p,0)/total:0
  const red=mean(samples.map(s=>s.r))!, green=mean(raw)!
  const valid=quality>=.48&&stats(smooth).sd!>=.12&&red>55&&red>green*1.1&&green>4&&green<248&&peak.bpm>40&&peak.bpm<190&&samples.every((s,i)=>!i||s.t-samples[i-1].t<450)
  return {bpm:valid?peak.bpm:null,quality,reason:valid?'':'손가락 위치, 조명 및 움직임을 확인하고 다시 측정하세요.',wave}
}
export function cluster(rows:number[][]){
  if(rows.length<30||!rows[0]?.length||rows.some(row=>row.length!==rows[0].length||row.some(value=>!Number.isFinite(value))))return null
  const columns=rows[0].map((_,i)=>stats(rows.map(row=>row[i])))
  const z=rows.map(row=>row.map((x,i)=>(x-columns[i].mean!)/(columns[i].sd||1)))
  const distance=(a:number[],b:number[])=>a.reduce((s,x,i)=>s+(x-b[i])**2,0)
  let centers=[z[0]]
  while(centers.length<3){
    const next=z.reduce((a,b)=>Math.min(...centers.map(c=>distance(a,c)))>=Math.min(...centers.map(c=>distance(b,c)))?a:b)
    if(centers.some(c=>distance(next,c)===0))return null
    centers.push(next)
  }
  let groups:number[][][]=[]
  for(let i=0;i<25;i++){
    groups=centers.map(()=>[])
    z.forEach(row=>{
      const distances=centers.map(c=>distance(row,c))
      groups[distances.indexOf(Math.min(...distances))].push(row)
    })
    centers=groups.map((group,k)=>group.length?centers[k].map((_,c)=>mean(group.map(r=>r[c]))!):centers[k])
  }
  return groups.some(g=>!g.length)?null:groups.map(group=>({n:group.length,center:rows[0].map((_,i)=>mean(group.map(row=>row[i]))!*columns[i].sd!+columns[i].mean!)}))
}
