import {useEffect,useRef,useState,type ReactNode} from 'react'
import {Bar,BarChart,CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis,Legend} from 'recharts'
import type {Result} from './data'
export type TestProps={finish:(r:Result)=>void;practice:boolean}
export function Chart({data,series,x='label',bars=false,unit}:{data:object[];series:string[];x?:string;bars?:boolean;unit?:string}){
  if(!data.length)return null
  const axes=<><CartesianGrid stroke="var(--border)" strokeDasharray="3 4"/><XAxis dataKey={x} tick={{fontSize:11}} minTickGap={20}/><YAxis width={56} tick={{fontSize:11}} unit={unit}/><Tooltip/><Legend/></>
  const colors=['#139885','#4279dc','#b45ea1']
  return <div className="chart"><ResponsiveContainer width="100%" height={235}>{bars?<BarChart data={data}>{axes}{series.map((s,i)=><Bar key={s} dataKey={s} fill={colors[i%3]}/>)}</BarChart>:<LineChart data={data}>{axes}{series.map((s,i)=><Line key={s} dataKey={s} stroke={colors[i%3]} dot={false} isAnimationActive={false}/>)}</LineChart>}</ResponsiveContainer></div>
}
export function Guide({title,steps,duration,children,onSkip,onStop,onPracticeEnd}:{title:string;steps:readonly string[];duration:string;children:(practice:boolean)=>ReactNode;onSkip:()=>void;onStop:()=>void;onPracticeEnd:()=>void}){
  const [mode,setMode]=useState<'practice'|'measure'|null>(null)
  return <section className="panel"><div className="section-head"><div><div className="eyebrow">측정 안내 · {duration}</div><h1>{title}</h1></div><button className="quiet" onClick={onSkip}>건너뛰기</button></div>
    {!mode?<><ol className="steps">{steps.map(x=><li key={x}>{x}</li>)}</ol><div className="actions"><button onClick={()=>setMode('measure')}>검사 시작</button><button className="secondary" onClick={()=>setMode('practice')}>연습하기</button></div></>:<><div className="actions"><span className="status">{mode==='practice'?'연습 · 저장되지 않음':'실제 측정'}</span><button className="quiet" onClick={()=>{if(mode==='measure')onStop();else onPracticeEnd();setMode(null)}}>{mode==='practice'?'연습 끝내기':'검사 중단'}</button></div>{children(mode==='practice')}</>}
  </section>
}
export function useTimers(){
  const timers=useRef<number[]>([])
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;timers.current.forEach(clearTimeout)}},[])
  return {alive,later:(f:()=>void,ms:number)=>{const id=window.setTimeout(()=>{timers.current=timers.current.filter(x=>x!==id);if(alive.current)f()},ms);timers.current.push(id);return id},clear:()=>{timers.current.forEach(clearTimeout);timers.current=[]}}
}
export function useAudio(){
  const ref=useRef<AudioContext|null>(null)
  useEffect(()=>()=>{if(ref.current)void ref.current.close().catch(()=>{});ref.current=null},[])
  return async (frequency:number,pan=0,length=.45)=>{
    const Context=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext
    if(!Context)throw Error('이 브라우저에서는 오디오 재생 기능을 사용할 수 없습니다.')
    const audio=ref.current??=new Context()
    if(audio.state!=='running')await audio.resume()
    if(audio.state!=='running')throw Error('오디오가 차단되었습니다.')
    const osc=audio.createOscillator(),gain=audio.createGain(),start=audio.currentTime
    if(pan&&typeof audio.createStereoPanner!=='function')throw Error('이 브라우저에서 좌우 출력은 지원되지 않습니다.')
    osc.type='sine';osc.frequency.value=frequency;osc.connect(gain)
    if(pan){const output=audio.createStereoPanner();output.pan.value=pan;gain.connect(output);output.connect(audio.destination)}
    else gain.connect(audio.destination)
    gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.035,start+.035)
    gain.gain.setValueAtTime(.035,start+length-.035);gain.gain.linearRampToValueAtTime(0,start+length)
    osc.start(start);osc.stop(start+length)
    return performance.now()
  }
}
export function Progress({value,max,label}:{value:number;max:number;label:string}){
  return <div className="progress-wrap"><div><span>{label}</span><b>{value} / {max}</b></div><progress max={max} value={value} aria-label={label}/></div>
}
