import {useEffect,useRef,useState} from 'react'
import {result} from './data'
import {mean,shuffle,stats} from './math'
import {Progress,useAudio,useTimers,type TestProps} from './ui'

const names={simple:'단순 반응',choice:'선택 반응',audio:'청각 반응',memory:'단기 기억',attention:'선택적 주의',load:'인지 부하',coordination:'눈과 손의 협응'} as const
type Kind=keyof typeof names
type Trial={phase:string;correct:boolean;ms:number|null;outcome:string;level?:number;secondary?:boolean;error?:number;lag?:number}
type Stimulus={target:boolean;code:string;cells:string[];index:number;x:number;y:number;level:number}
const blank:Stimulus={target:true,code:'',cells:[],index:0,x:0,y:0,level:0}
export function Cognition(props:TestProps){
  const [kind,setKind]=useState<Kind|null>(null)
  return <div className="test-body">{kind?<><button className="quiet" onClick={()=>setKind(null)}>과제 선택으로</button><Task key={kind} {...props} kind={kind}/></>:<div className="form-grid">{(Object.keys(names) as Kind[]).map(k=><button key={k} className="secondary" onClick={()=>setKind(k)}>{names[k]}</button>)}</div>}</div>
}
const instructions:Record<Kind,string>={
  simple:'준비 화면이 초록으로 바뀌면 즉시 반응 버튼을 누르세요.',
  choice:'초록 ○에는 반응하고, 주황 △에는 누르지 마세요.',
  audio:'기기 음량을 낮게 설정한 뒤 순음이 들리면 반응 버튼을 누르세요.',
  memory:'숫자를 기억하세요. 숫자가 사라지면 순서대로 입력하세요.',
  attention:'여러 칸 중 목표 문자 Q를 찾아 누르세요.',
  load:'반응 버튼을 최대한 빠르게 누르세요. 복합 과제에서는 함께 나타난 숫자도 기억하여 입력하세요.',
  coordination:'파란 목표를 누른 뒤 이동하는 목표를 손가락 또는 포인터로 따라가세요.'
}
function Task({kind,finish,practice}:TestProps&{kind:Kind}){
  const [stage,setStage]=useState('idle'),stageRef=useRef('idle'),[index,setIndex]=useState(0),[stim,setStim]=useState(blank),[input,setInput]=useState(''),[message,setMessage]=useState(''),[p,setP]=useState({x:.5,y:.5})
  const rows=useRef<Trial[]>([]), when=useRef(0), latest=useRef<{x:number;y:number}|null>(null), trail=useRef<{t:number;x:number;y:number;px:number|null;py:number|null}[]>([]), raf=useRef(0), levelRef=useRef(0)
  const timers=useTimers(), tone=useAudio()
  const total=practice?2:kind==='load'?8:kind==='memory'||kind==='attention'||kind==='coordination'?6:10
  const phase=kind==='load'&&index>=total/2?'복합':'단일'
  const set=(v:string)=>{stageRef.current=v;setStage(v)}
  function fail(reason:string){
    timers.clear();cancelAnimationFrame(raf.current);set('failed');setMessage(reason)
    finish(result('cognition.'+kind,{}, {rows:rows.current},reason,'failed'))
  }
  useEffect(()=>{
    const hidden=()=>{if(document.hidden&&!['idle','done','failed'].includes(stageRef.current))fail('측정 중 다른 화면으로 전환했습니다.')}
    document.addEventListener('visibilitychange',hidden)
    return()=>{document.removeEventListener('visibilitychange',hidden);cancelAnimationFrame(raf.current)}
  })
  function complete(trial:Trial){
    timers.clear();rows.current.push(trial);setInput('')
    if(rows.current.length<total){setIndex(rows.current.length);set('idle');setMessage(trial.outcome);return}
    set('done')
    const r=rows.current, correct=r.filter(t=>t.correct), response=stats(correct.flatMap(t=>t.ms===null?[]:[t.ms]))
    const accuracy=(ts:Trial[])=>{const avg=mean(ts.map(t=>Number(t.correct)));return avg===null?null:100*avg}
    const single=r.filter(t=>t.phase==='단일'), dual=r.filter(t=>t.phase==='복합')
    const rt=(ts:Trial[])=>mean(ts.flatMap(t=>t.correct&&t.ms!==null?[t.ms]:[]))
    const singleMs=rt(single),dualMs=rt(dual),singleAccuracy=accuracy(single),dualAccuracy=accuracy(dual)
    const metrics:Record<string,number|null>={accuracy:accuracy(r),reactionMs:response.mean,medianMs:response.median,sdMs:response.sd,errorRate:r.filter(t=>['오답','조기 반응'].includes(t.outcome)).length/r.length*100,missRate:r.filter(t=>t.outcome==='무응답').length/r.length*100}
    if(kind==='memory')metrics.memorySpan=correct.length?Math.max(...correct.map(t=>t.level!)):0
    if(kind==='load')Object.assign(metrics,{singleMs,dualMs,singleAccuracy,dualAccuracy,loadIncrease:singleMs&&dualMs!==null?(dualMs/singleMs-1)*100:null,accuracyDrop:singleAccuracy&&dualAccuracy!==null?(1-dualAccuracy/singleAccuracy)*100:null,secondaryAccuracy:dual.length?dual.filter(t=>t.secondary).length/dual.length*100:null})
    if(kind==='coordination')Object.assign(metrics,{trackingError:mean(r.flatMap(t=>t.error===undefined?[]:[t.error])),trackingLag:mean(r.flatMap(t=>t.lag===undefined?[]:[t.lag]))})
    finish(result('cognition.'+kind,metrics,{rows:r,graph:[...new Set(r.map(t=>t.level??1))].map(l=>({label:String(l),'정답률':accuracy(r.filter(t=>(t.level??1)===l)),'반응 시간':rt(r.filter(t=>(t.level??1)===l))}))},response.n?'브라우저 시간 기준 · 기기 지연 미보정':'유효한 반응 시간 없음'))
  }
  function record(correct:boolean,outcome:string,ms:number|null=when.current?performance.now()-when.current:null,extra:Partial<Trial>={}){
    complete({phase,correct,outcome,ms,level:levelRef.current,...extra})
  }
  async function start(){
    setMessage('');when.current=0
    const level=kind==='memory'?3+index%3:kind==='attention'?8+index%3*4:kind==='coordination'?1+index%3:phase==='복합'?2:1
    levelRef.current=level
    const code=Array.from({length:kind==='memory'?level:1},()=>Math.floor(Math.random()*10)).join('')
    const cells=shuffle(['Q',...Array(level-1).fill('O')])
    const s={target:kind!=='choice'||index%3!==1,code,cells,index:cells.indexOf('Q'),x:.11+Math.random()*.78,y:.15+Math.random()*.7,level}
    setStim(s)
    if(kind==='audio'){
      set('audio-setup')
      try{await tone(750,0,.14)}catch(e){if(timers.alive.current)fail((e as Error).message);return}
      if(!timers.alive.current)return
    }
    if(kind==='memory'){
      set('show');timers.later(()=>{when.current=performance.now();set('recall');timers.later(()=>record(false,'무응답',null),12000)},1000+level*330)
    }else if(kind==='attention'||kind==='coordination'){
      set('go');when.current=performance.now();timers.later(()=>record(false,'무응답',null),8000)
    }else{
      set('wait');timers.later(async()=>{
        if(kind==='audio'){
          try{when.current=await tone(1000,0,.23)}catch(e){if(timers.alive.current)fail((e as Error).message);return}
          if(!timers.alive.current||stageRef.current!=='wait')return
        }else when.current=performance.now()
        set('go');timers.later(()=>record(!s.target,s.target?'무응답':'정답',null),1800)
      },(kind==='audio'?850:0)+900+Math.random()*1700)
    }
  }
  const firstRT=useRef(0)
  function react(){
    if(stageRef.current==='wait'){record(false,'조기 반응',null);return}
    if(stageRef.current!=='go')return
    if(kind==='load'&&phase==='복합'){firstRT.current=performance.now()-when.current;timers.clear();set('recall');timers.later(()=>record(true,'보조 과제 무응답',firstRT.current,{secondary:false}),7500);return}
    record(stim.target,stim.target?'정답':'오답')
  }
  function track(){
    if(stageRef.current!=='go')return
    firstRT.current=performance.now()-when.current;timers.clear()
    const startAt=performance.now(), speed=.65+stim.level*.42
    latest.current=null;trail.current=[];set('track')
    const frame=(now:number)=>{
      const t=(now-startAt)/1000, x=.5+.31*Math.sin(t*speed*2),y=.5+.27*Math.sin(t*speed*2.6)
      trail.current.push({t:now-startAt,x,y,px:latest.current?.x??null,py:latest.current?.y??null});setP({x,y})
      if(t<3.4){raf.current=requestAnimationFrame(frame);return}
      const points=trail.current.filter(v=>v.px!==null&&v.py!==null)
      if(points.length<trail.current.length/2){record(false,'추적 표본 부족',firstRT.current);return}
      const error=mean(points.map(v=>Math.hypot(v.x-v.px!,v.y-v.py!)))!
      const lag=[0,50,100,150,200,250,300,350,400].map(delay=>{
        const comparisons=points.filter(v=>v.t>=400).map(v=>{
          const t=(v.t-delay)/1000
          return Math.hypot(.5+.31*Math.sin(t*speed*2)-v.px!,.5+.27*Math.sin(t*speed*2.6)-v.py!)
        })
        return {delay,error:mean(comparisons)??Infinity}
      }).reduce((a,b)=>a.error<=b.error?a:b).delay
      record(true,'정답',firstRT.current,{error,lag})
    }
    raf.current=requestAnimationFrame(frame)
  }
  return <section><h2>{names[kind]}</h2><p>{instructions[kind]}</p><Progress value={index} max={total} label={kind==='load'?phase+' 과제':'시행 진행률'}/>{message&&<p role="status">{message}</p>}
  {stage==='idle'&&<button onClick={()=>void start()}>{kind==='audio'?'준비음 듣고 시행 시작':'다음 시행 시작'}</button>}
  {stage==='audio-setup'&&<p>준비음 구간</p>}
  {(stage==='wait'||stage==='go')&&['simple','choice','audio','load'].includes(kind)&&<button className={'stimulus '+(kind==='audio'||stage==='wait'?'waiting':stim.target?'go':'nogo')} onPointerDown={e=>{if(e.button===0)react()}} onKeyDown={e=>{if(!e.repeat&&(e.key===' '||e.key==='Enter')){e.preventDefault();react()}}}>{kind==='audio'?'반응':stage==='wait'?'기다리세요':stim.target?`○ 반응${kind==='load'&&phase==='복합'?' · '+stim.code:''}`:'△ 누르지 마세요'}</button>}
  {stage==='show'&&<div className="stimulus memory">{stim.code}</div>}
  {stage==='recall'&&<form className="actions" onSubmit={e=>{e.preventDefault();const ok=input===stim.code;if(kind==='load')record(true,ok?'정답':'보조 과제 오답',firstRT.current,{secondary:ok});else record(ok,ok?'정답':'오답')}}><label>기억한 숫자<input autoComplete="off" inputMode="numeric" value={input} onChange={e=>setInput(e.target.value.replace(/[^0-9]/g,''))}/></label><button disabled={!input}>제출</button></form>}
  {kind==='attention'&&stage==='go'&&<div className="attention">{stim.cells.map((c,i)=><button className="secondary" key={i} onClick={()=>record(i===stim.index,i===stim.index?'정답':'오답')}>{c}</button>)}</div>}
  {kind==='coordination'&&(stage==='go'||stage==='track')&&<div className="tracking" onPointerDown={e=>{if(stageRef.current==='track')e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();latest.current={x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height}}} onPointerCancel={()=>fail('포인터 추적이 중단되었습니다.')} onPointerLeave={()=>{latest.current=null}}>
    {stage==='go'?<button aria-label="목표물" className="target" style={{left:stim.x*100+'%',top:stim.y*100+'%'}} onPointerDown={e=>{if(e.button===0){e.currentTarget.parentElement?.setPointerCapture(e.pointerId);track()}}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();track()}}}/>:<span className="target" style={{left:p.x*100+'%',top:p.y*100+'%'}}/>}
  </div>}
  </section>
}
