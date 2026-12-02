import {useEffect,useRef,useState,type PointerEvent as PE} from 'react'
import {result} from './data'
import {motion,mean,type Point} from './math'
import {Progress,type TestProps} from './ui'
type Shape='spiral'|'line'|'hold'
const shapes:Record<Shape,string>={spiral:'나선 따라 그리기',line:'직선 따라 그리기',hold:'중앙에 유지하기'}
type XY=Pick<Point,'x'|'y'>
const path=(shape:Shape):XY[]=>Array.from({length:241},(_,i)=>{
  const p=i/240, a=p*Math.PI*5, r=.035+.39*p
  return shape==='line'?{x:.1+.8*p,y:.5}:shape==='hold'?{x:.5,y:.5}:{x:.5+r*Math.cos(a),y:.5+r*Math.sin(a)}
})
export function draw(canvas:HTMLCanvasElement,guide:XY[],points:XY[]){
  const box=canvas.getBoundingClientRect(), dpr=window.devicePixelRatio||1
  const w=Math.round(box.width*dpr),h=Math.round(box.height*dpr)
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const c=canvas.getContext('2d');if(!c)return
  c.clearRect(0,0,w,h)
  const plot=(rows:XY[],color:string,width:number)=>{
    if(!rows.length)return
    c.beginPath();c.strokeStyle=color;c.lineWidth=width*dpr;c.lineCap='round';c.lineJoin='round'
    rows.forEach((p,i)=>i?c.lineTo(p.x*w,p.y*h):c.moveTo(p.x*w,p.y*h));c.stroke()
  }
  plot(guide,'#839aab',3);plot(points,'#0da592',2.5)
  for(const [i,p] of [guide[0],guide.at(-1)].entries())if(p){c.beginPath();c.fillStyle=i?'#4279dc':'#139885';c.arc(p.x*w,p.y*h,(i?4:7)*dpr,0,Math.PI*2);c.fill()}
}
export function Motor({finish,practice}:TestProps){
  const [shape,setShape]=useState<Shape>('spiral'),[second,setSecond]=useState(false),[count,setCount]=useState(0),[message,setMessage]=useState('')
  const [firstHand,setFirstHand]=useState('왼손')
  const canvas=useRef<HTMLCanvasElement>(null), pointer=useRef<number|null>(null), samples=useRef<Point[]>([]), start=useRef(0), last=useRef(0), timer=useRef(0), latest=useRef<XY>({x:0,y:0})
  const left=useRef<ReturnType<typeof motion>|null>(null)
  const guide=path(shape)
  const redraw=()=>{if(canvas.current)draw(canvas.current,guide,samples.current)}
  useEffect(()=>{
    redraw()
    const resize=new ResizeObserver(redraw)
    if(canvas.current)resize.observe(canvas.current)
    return()=>{resize.disconnect();clearInterval(timer.current)}
  },[shape,second])
  function reset(){clearInterval(timer.current);pointer.current=null;samples.current=[];setCount(0);setMessage('');redraw()}
  function position(e:PE){
    const bounds=e.currentTarget.getBoundingClientRect()
    return {x:(e.clientX-bounds.left)/bounds.width,y:(e.clientY-bounds.top)/bounds.height}
  }
  function add(p:XY){
    const t=performance.now()-start.current
    if(t-last.current<8&&samples.current.length)return
    last.current=t;samples.current.push({...p,t});setCount(samples.current.length);redraw()
  }
  function end(e:PE,canceled=false){
    if(pointer.current!==e.pointerId)return
    clearInterval(timer.current);pointer.current=null
    if(canceled){reset();setMessage('입력이 중단됐습니다. 다시 시작하세요.');return}
    if(shape==='hold'){
      if(performance.now()-start.current<(practice?1500:5000)){reset();setMessage('목표 시간까지 유지한 다음 손을 떼세요.');return}
    }else{
      add(position(e))
      const ending=samples.current.at(-1), target=guide.at(-1)!
      if(!ending||Math.hypot(ending.x-target.x,ending.y-target.y)>.09||samples.current.length<12){reset();setMessage('파란 점까지 끊지 않고 따라 그려 주세요.');return}
      const coverage=guide.filter(p=>samples.current.some(s=>Math.hypot(s.x-p.x,s.y-p.y)<.07)).length/guide.length
      if(coverage<.75){reset();setMessage('기준 경로를 처음부터 끝까지 따라가 주세요.');return}
    }
    setMessage('기록했습니다. 이 경로를 저장하거나 다시 그릴 수 있습니다.')
  }
  function next(){
    const summary=motion(samples.current,guide)
    if(!second){left.current=summary;setSecond(true);reset();return}
    const a=firstHand==='왼손'?left.current!:summary,b=firstHand==='왼손'?summary:left.current!
    finish(result('motor',{motionError:mean([a.deviation.mean!,b.deviation.mean!]),leftError:a.deviation.mean,rightError:b.deviation.mean,handDifference:a.deviation.mean!-b.deviation.mean!,maxDeviation:Math.max(a.deviation.max!,b.deviation.max!),deviationSd:mean([a.deviation.sd!,b.deviation.sd!]),speedSd:mean([a.speed.sd??0,b.speed.sd??0]),motionMs:mean([a.duration!,b.duration!])},{shape,guide,left:a,right:b,firstHand},'정규화 좌표 기준 · 경로 이탈은 임상적 떨림 지표와 별개입니다.'))
  }
  const completed=pointer.current===null&&count>10&&message.startsWith('기록')
  return <div className="test-body"><div className="form-grid"><label>과제<select value={shape} disabled={second||count>0} onChange={e=>setShape(e.target.value as Shape)}>{Object.entries(shapes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>먼저 사용할 손<select value={firstHand} disabled={second||count>0} onChange={e=>setFirstHand(e.target.value)}><option>왼손</option><option>오른손</option></select></label></div><h2>{second?(firstHand==='왼손'?'오른손':'왼손'):firstHand}</h2><p>{shape==='hold'?`초록 점에서 ${practice?'1.5':'5'}초간 누르고 손을 떼세요.`:'초록 점에서 시작해 회색 경로를 따라 파란 점까지 그리세요.'}</p>
  <canvas className="drawing" aria-label="기준 경로를 따라 그리는 캔버스" ref={canvas} onPointerDown={e=>{
    if(pointer.current!==null||e.button!==0)return
    const p=position(e)
    if(Math.hypot(p.x-guide[0].x,p.y-guide[0].y)>.09){setMessage('초록 점 가까이에서 시작하세요.');return}
    reset();e.currentTarget.setPointerCapture(e.pointerId);pointer.current=e.pointerId;start.current=performance.now();last.current=0;latest.current=p;add(p)
    if(shape==='hold')timer.current=window.setInterval(()=>{
      add(latest.current)
      if(performance.now()-start.current>=(practice?1500:5000)){clearInterval(timer.current);setMessage('목표 시간에 도달했습니다. 손을 떼세요.')}
    },30)
  }} onPointerMove={e=>{if(pointer.current===e.pointerId){latest.current=position(e);if(shape!=='hold')add(latest.current)}}} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}/>
  <Progress value={Number(second)} max={2} label="양손 진행률"/>{message&&<p role="status">{message}</p>}<div className="actions"><button onClick={next} disabled={!completed}>{second?'결과 저장':'다른 손 검사'}</button><button className="secondary" onClick={reset}>다시 그리기</button></div></div>
}
export function PathComparison({detail}:{detail:unknown}){
  const d=detail as {guide:XY[];left:{rows:XY[]};right:{rows:XY[]}}
  const svgPath=(p:XY[])=>p.map((point,i)=>`${i?'L':'M'} ${point.x*100} ${point.y*100}`).join(' ')
  if(!Array.isArray(d?.guide)||!Array.isArray(d?.left?.rows)||!Array.isArray(d?.right?.rows))return null
  return <div className="form-grid">{([[d.left,'왼손'],[d.right,'오른손']] as const).map(([hand,name])=><figure key={name}><figcaption>{name} · 회색 기준 / 청록 실제</figcaption><svg className="path-chart" viewBox="0 0 100 100" role="img" aria-label={name+' 기준 경로와 실제 경로'}><path d={svgPath(d.guide)} stroke="#8294a6" fill="none"/><path d={svgPath(hand.rows)} stroke="#079b89" fill="none"/></svg></figure>)}</div>
}
