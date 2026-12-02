import {useEffect,useRef,useState} from 'react'
import {result} from './data'
import {deltaE,mean,pulse,shuffle,stats,type Sample} from './math'
import {Chart,Progress,useAudio,useTimers,type TestProps} from './ui'

export function Heart({finish,practice}:TestProps){
  const video=useRef<HTMLVideoElement>(null), feed=useRef<MediaStream|null>(null), raf=useRef(0), active=useRef(false), mounted=useRef(true)
  const [state,setState]=useState<'idle'|'request'|'ready'|'record'>('idle')
  const [flash,setFlash]=useState(false),[torch,setTorch]=useState(false),[seconds,setSeconds]=useState(0),[error,setError]=useState(''),[wave,setWave]=useState<{time:number;value:number}[]>([])
  const stop=()=>{active.current=false;cancelAnimationFrame(raf.current);feed.current?.getTracks().forEach(t=>t.stop());feed.current=null}
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop()}},[])
  function fail(reason:string){stop();setState('idle');setError(reason);finish(result('heart',{bpm:null},undefined,reason,'failed'))}
  useEffect(()=>{
    const hidden=()=>{if(document.hidden&&feed.current)fail('측정 중 화면을 벗어났습니다. 다시 측정하세요.')}
    document.addEventListener('visibilitychange',hidden)
    return()=>document.removeEventListener('visibilitychange',hidden)
  },[finish])
  async function connect(){
    setError('');setFlash(false);setTorch(false);setState('request')
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error('카메라 접근에는 HTTPS 또는 localhost가 필요합니다.')
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:320},height:{ideal:240}}})
      if(!mounted.current){stream.getTracks().forEach(t=>t.stop());return}
      feed.current=stream
      const track=stream.getVideoTracks()[0]
      setFlash(!!(track.getCapabilities?.() as {torch?:boolean}|undefined)?.torch)
      if(!video.current)throw Error('미리보기 화면을 열 수 없습니다.')
      video.current.srcObject=stream
      await video.current.play()
      if(mounted.current&&feed.current===stream)setState('ready')
    }catch(e){if(mounted.current)fail(e instanceof DOMException?'카메라 권한과 다른 앱의 카메라 사용 여부를 확인하세요.':(e as Error).message)}
  }
  async function toggle(){
    try{await feed.current?.getVideoTracks()[0].applyConstraints({advanced:[{torch:!torch} as MediaTrackConstraintSet]});setTorch(!torch)}
    catch{setError('플래시를 켤 수 없습니다. 밝은 주변 조명에서 시도하세요.')}
  }
  function record(){
    const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    if(!ctx){fail('영상 분석용 Canvas를 열 수 없습니다.');return}
    const samples:Sample[]=[], duration=practice?5:20
    const start=performance.now()
    let tick=-1,lastFrame=-1
    active.current=true;setSeconds(0);setWave([]);setState('record')
    const frame=(now:number)=>{
      if(!active.current)return
      const v=video.current
      if(v&&v.readyState>=2&&v.currentTime!==lastFrame){
        lastFrame=v.currentTime
        const w=v.videoWidth,h=v.videoHeight
        if(w&&h){
          ctx.drawImage(v,w*.3,h*.3,w*.4,h*.4,0,0,32,32)
          const a=ctx.getImageData(0,0,32,32).data
          let r=0,g=0,b=0
          for(let i=0;i<a.length;i+=4){r+=a[i];g+=a[i+1];b+=a[i+2]}
          samples.push({t:now-start,r:r/1024,g:g/1024,b:b/1024})
        }
      }
      const elapsed=Math.min(duration,Math.floor((now-start)/1000))
      if(elapsed!==tick){
        tick=elapsed;setSeconds(elapsed)
        const recent=samples.filter(s=>s.t>=now-start-5000), baseline=mean(recent.map(s=>s.g))??0
        setWave(recent.map(s=>({time:+(s.t/1000).toFixed(2),value:+(s.g-baseline).toFixed(3)})))
      }
      if(now-start>=duration*1000){
        stop();setState('idle')
        if(practice){setError('연습이 끝났습니다. 실제 검사에서는 20초 동안 촬영합니다.');return}
        const summary=pulse(samples)
        finish(result('heart',{bpm:summary.bpm,signalQuality:summary.quality*100,waveAmplitude:stats(summary.wave.map(p=>p.value)).sd,frameRate:samples.length>1?(samples.length-1)*1000/(samples.at(-1)!.t-samples[0].t):null},{samples,wave:summary.wave.map(p=>({time:p.time,'맥파':p.value}))},summary.reason||'주파수 집중도 기준 통과',summary.bpm===null?'failed':'valid'))
      }else raf.current=requestAnimationFrame(frame)
    }
    raf.current=requestAnimationFrame(frame)
  }
  return <div className="test-body"><video ref={video} hidden={state==='idle'||state==='request'} playsInline autoPlay muted/><div className="actions">{state==='idle'&&<button onClick={()=>void connect()}>카메라 연결</button>}{state==='request'&&<span>카메라 권한을 기다리는 중입니다.</span>}{state==='ready'&&<><button onClick={record}>촬영 시작</button>{flash?<button className="secondary" onClick={()=>void toggle()}>{torch?'플래시 끄기':'플래시 켜기'}</button>:<span>플래시 제어 미지원 · 밝은 곳에서 측정하세요.</span>}</>}</div>{error&&<p role="alert">{error}</p>}{state==='record'&&<><Progress value={seconds} max={practice?5:20} label={`남은 시간 ${(practice?5:20)-seconds}초`}/><Chart data={wave.map(p=>({time:p.time,'맥파':p.value}))} x="time" series={['맥파']}/></>}</div>
}
const frequencies=[250,500,1000,2000,4000,8000]
type ToneTrial={hz:number;ear:number;heard:boolean;ms:number}
export function Hearing({finish,practice}:TestProps){
  const [stereo,setStereo]=useState(false),[condition,setCondition]=useState('이어폰'),[trial,setTrial]=useState(0),[stage,setStage]=useState<'setup'|'ready'|'playing'|'answer'>('setup')
  const [error,setError]=useState('')
  const plan=useRef<{hz:number;ear:number}[]>([]), answers=useRef<ToneTrial[]>([]), start=useRef(0), sequence=useRef(0)
  const playTone=useAudio(),timers=useTimers()
  function setup(){
    const tones=(stereo?[-1,1]:[0]).flatMap(ear=>[...frequencies.flatMap(hz=>[{hz,ear},{hz,ear}]),{hz:0,ear},{hz:0,ear}])
    plan.current=practice?[{hz:1000,ear:0},{hz:0,ear:0}]:shuffle(tones)
    setStage('ready')
  }
  async function play(){
    setStage('playing');setError('')
    const current=++sequence.current, item=plan.current[trial]
    try{
      if(item.hz)await playTone(item.hz,item.ear)
      if(!timers.alive.current||sequence.current!==current)return
      timers.later(()=>{start.current=performance.now();setStage('answer')},600)
    }catch(e){if(timers.alive.current){setError((e as Error).message);setStage('ready')}}
  }
  function answer(heard:boolean){
    answers.current.push({...plan.current[trial],heard,ms:performance.now()-start.current})
    if(trial+1<plan.current.length){setTrial(trial+1);setStage('ready');return}
    const rows=answers.current, tones=rows.filter(r=>r.hz), sham=rows.filter(r=>!r.hz)
    const rate=(items:ToneTrial[])=>{const avg=mean(items.map(r=>Number(r.heard)));return avg===null?null:avg*100}
    const graph=frequencies.map(hz=>({label:String(hz),'전체':rate(tones.filter(r=>r.hz===hz)),'왼쪽':rate(tones.filter(r=>r.hz===hz&&r.ear===-1)),'오른쪽':rate(tones.filter(r=>r.hz===hz&&r.ear===1))}))
    finish(result('hearing',{hearingRate:rate(tones),shamRate:rate(sham),...Object.fromEntries(graph.map(r=>['hz'+r.label,r['전체']]))},{rows,graph,condition,stereo},'기기 음량 및 실제 음압 미보정'))
  }
  return <div className="test-body">{stage==='setup'?<><label>출력 장치<select value={condition} onChange={e=>setCondition(e.target.value)}><option>이어폰</option><option>헤드폰</option><option>스피커</option></select></label><label className="check"><input type="checkbox" checked={stereo} onChange={e=>setStereo(e.target.checked)}/> 좌우가 구분되는 스테레오 장치로 검사</label><button onClick={setup}>음량과 장치 확인 완료</button></>:<><Progress value={trial} max={plan.current.length} label="응답 진행률"/>{stage==='ready'&&<button onClick={()=>void play()}>시험 재생</button>}{stage==='playing'&&<p role="status">재생 구간입니다. 잠시 기다리세요.</p>}{stage==='answer'&&<div className="actions"><button onClick={()=>answer(true)}>들렸어요</button><button className="secondary" onClick={()=>answer(false)}>들리지 않았어요</button></div>}</>}{error&&<p role="alert">{error}</p>}</div>
}
type ColorQuestion={family:string;task:string;level:number;colors:number[][];choices:number[];correct:number[];difference:number}
const colorFamilies=[[[146,120,99],[1,-1,0],'적색–녹색'],[[117,128,145],[1,1,-1],'청색–황색']] as const
function question(family:number,task:number,level:number):ColorQuestion{
  const [base,axis,name]=colorFamilies[family], step=[19,11,6][level]
  const jitter=base.map(v=>v+Math.floor(Math.random()*17)-8)
  const at=(i:number)=>jitter.map((v,k)=>v+i*axis[k]*step)
  const colors=task===2?[-2,-1,0,1,2].map(at):[at(-1),at(1)]
  const choices=task===2?shuffle([0,1,2,3,4]):task===1?shuffle([1,1,1,0,0,0,0,0,0]):shuffle([0,0,0,0,0,0,0,0,1])
  return {family:name,task:['다른 색 찾기','색상 패턴','색상 순서'][task],level:level+1,colors,choices,correct:task===2?[0,1,2,3,4]:choices.flatMap((v,i)=>v===1?[i]:[]),difference:deltaE(colors[0],colors[1])}
}
export function ColorTest({finish,practice}:TestProps){
  const [plan]=useState(()=>shuffle([0,1].flatMap(f=>[0,1,2].flatMap(t=>[0,1,2].map(l=>question(f,t,l))))).slice(0,practice?3:18))
  const [index,setIndex]=useState(0),[selected,setSelected]=useState<number[]>([])
  const [start,setStart]=useState(()=>performance.now())
  const rows=useRef<(ColorQuestion&{response:number[];correctAnswer:boolean;ms:number})[]>([])
  const q=plan[index], order=q.task==='색상 순서',pattern=q.task==='색상 패턴'
  const rgb=(i:number)=>`rgb(${q.colors[i].join(',')})`
  function answer(response:number[]){
    const expected=order?q.correct: [...q.correct].sort((a,b)=>a-b)
    const actual=order?response.map(i=>q.choices[i]):[...response].sort((a,b)=>a-b)
    rows.current.push({...q,response,correctAnswer:actual.join()===expected.join(),ms:performance.now()-start})
    if(index+1<plan.length){setSelected([]);setStart(performance.now());setIndex(index+1);return}
    const rate=(rowsSubset:typeof rows.current)=>{const v=mean(rowsSubset.map(r=>Number(r.correctAnswer)));return v===null?null:v*100}
    finish(result('color',{colorAccuracy:rate(rows.current),colorMs:mean(rows.current.map(r=>r.ms)),redGreen:rate(rows.current.filter(r=>r.family==='적색–녹색')),blueYellow:rate(rows.current.filter(r=>r.family==='청색–황색'))},{rows:rows.current,graph:[1,2,3].map(l=>({label:'난이도 '+l,'정답률':rate(rows.current.filter(r=>r.level===l))}))},'화면 색상과 주변 조명에 영향을 받습니다.'))
  }
  return <div className="test-body"><Progress value={index} max={plan.length} label="풀이 진행률"/><h2>{q.task} · {q.family}</h2><p>{order?'왼쪽 예시의 색에서 오른쪽 예시의 색으로, 모든 칸을 차례대로 선택하세요.':pattern?'예시와 같은 색의 타일을 모두 선택한 다음 제출하세요.':'다른 색의 타일 하나를 선택하세요.'}</p>{(order||pattern)&&<div className="swatches"><span style={{background:rgb(order?0:1)}}/>{order&&<span style={{background:rgb(4)}}/>}</div>}
  <div className="tiles" style={{gridTemplateColumns:`repeat(${order?5:3},1fr)`}}>{q.choices.map((v,i)=><button key={i} className="tile" style={{background:rgb(v)}} aria-label={`${i+1}번째 색상 칸`} aria-pressed={selected.includes(i)} onClick={()=>{if(!order&&!pattern){answer([i]);return}setSelected(s=>s.includes(i)?s.filter(v=>v!==i):[...s,i])}}>{selected.includes(i)?selected.indexOf(i)+1:''}</button>)}</div>{(order||pattern)&&<button disabled={order?selected.length!==5:!selected.length} onClick={()=>answer(selected)}>응답 제출</button>}</div>
}
