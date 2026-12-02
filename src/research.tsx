import {useMemo,useRef,useState} from 'react'
import {CartesianGrid,Line,ComposedChart,Scatter,XAxis,YAxis,Tooltip,ResponsiveContainer,Bar,BarChart} from 'recharts'
import {asCsv,csv,download,parse,seal,unseal,type Session} from './data'
import {cluster,mean,regression,stats} from './math'
import {Chart} from './ui'

export const surveyFields=[
  ['age','연령대',['10대','20대','30대','40대','50대 이상']],
  ['sleep','전날 수면 시간 (시간)',24],['usualSleep','평균 수면 시간 (시간)',24],
  ['fatigue','현재 피로도 (1–5)',5],['stress','현재 스트레스 (1–5)',5],
  ['caffeine','오늘 카페인 섭취',['예','아니요']],['exercise','평소 운동 빈도',['거의 없음','주 1–2회','주 3회 이상']],
  ['earbuds','하루 평균 이어폰 사용 (시간)',24],['hand','주로 사용하는 손',['왼손','오른손','양손']],
  ['device','사용 기기 유형',['스마트폰','태블릿','PC']]
] as const
export const metricNames:Record<string,string>={
  bpm:'추정 심박수 (BPM)',waveAmplitude:'맥파 표준편차 (RGB 밝기)',frameRate:'평균 프레임률 (Hz)',signalQuality:'주파수 집중도 (%)',motionError:'평균 경로 이탈 (정규화)',leftError:'왼손 이탈 (정규화)',rightError:'오른손 이탈 (정규화)',handDifference:'왼손 − 오른손 이탈 (정규화)',maxDeviation:'최대 이탈 (정규화)',deviationSd:'이탈 표준편차 (정규화)',speedSd:'속도 표준편차 (정규화/초)',motionMs:'평균 완료 시간 (ms)',hearingRate:'순음 인지 응답률 (%)',shamRate:'무음 구간 인지 응답률 (%)',colorAccuracy:'색 구별 정답률 (%)',colorMs:'색 구별 응답 시간 (ms)',redGreen:'적색–녹색 정답률 (%)',blueYellow:'청색–황색 정답률 (%)',accuracy:'정답률 (%)',reactionMs:'평균 반응 시간 (ms)',medianMs:'반응 중앙값 (ms)',sdMs:'반응 표준편차 (ms)',errorRate:'오답·조기 반응률 (%)',missRate:'무응답률 (%)',memorySpan:'정답을 맞힌 최대 항목 수',singleMs:'단일 과제 반응 (ms)',dualMs:'복합 과제 반응 (ms)',singleAccuracy:'단일 과제 정답률 (%)',dualAccuracy:'복합 반응 정답률 (%)',loadIncrease:'반응 시간 증가율 (%)',accuracyDrop:'반응 정확도 감소율 (%)',secondaryAccuracy:'복합 보조 과제 정답률 (%)',trackingError:'평균 추적 오차 (정규화)',trackingLag:'추적 지연 추정 (ms)'
}
export const labelMetric=(key:string)=>metricNames[key]??(/^hz\d+$/.test(key)?key.slice(2)+' Hz 응답률 (%)':key)
export const kindNames:Record<string,string>={heart:'심박수',motor:'미세운동',hearing:'청각',color:'색 구별','cognition.simple':'단순 반응','cognition.choice':'선택 반응','cognition.audio':'청각 반응','cognition.memory':'단기 기억','cognition.attention':'선택적 주의','cognition.load':'인지 부하','cognition.coordination':'눈과 손의 협응'}
export const fmt=(value:number|null|undefined)=>value===null||value===undefined?'—':new Intl.NumberFormat('ko-KR',{maximumFractionDigits:4}).format(value)
const fields:Record<string,string>=Object.fromEntries(surveyFields.map(([key,label])=>[key,label]))
const standard=['heart:bpm','motor:motionError','motor:speedSd','hearing:hearingRate','color:colorAccuracy','cognition.simple:reactionMs','cognition.choice:reactionMs','cognition.audio:reactionMs','cognition.memory:accuracy','cognition.attention:accuracy','cognition.load:loadIncrease','cognition.coordination:trackingError']
function feature(session:Session,key:string){
  if(key.startsWith('survey:')){
    const v=session.survey[key.split(':')[1]]
    return typeof v==='number'?v:null
  }
  const [kind,metric]=key.split(':')
  return session.results.findLast(r=>r.kind===kind&&r.status==='valid')?.metrics[metric]??null
}
const fieldName=(key:string)=>{const [k,m]=key.split(':');return k==='survey'?fields[m]:`${kindNames[k]??k} · ${labelMetric(m)}`}
function demo():Session[]{
  return Array.from({length:42},(_,i)=>{
    const at=new Date(Date.UTC(2026,0,1+i)).toISOString(),sleep=4+(i%13)*.4
    const values:Pick<Session['results'][number],'kind'|'metrics'>[]=[{kind:'heart',metrics:{bpm:62+(i*13%30)}},{kind:'motor',metrics:{motionError:.011+(i*17%20)/900,speedSd:.2+(i*7%20)/50,maxDeviation:.07+(i*19%31)/900}},{kind:'cognition.simple',metrics:{reactionMs:430-15*sleep+i*11%53}},{kind:'cognition.attention',metrics:{accuracy:50+(i*7%51)}}]
    return {id:'demo-'+(i+1),at,version:'1.0.0',source:'demo',consent:true,environment:'가상 환경',survey:{sleep,fatigue:1+i%5,caffeine:i%2?'예':'아니요'},results:values.map(v=>({...v,status:'valid',at}))}
  })
}
export function Research(){
  const [real,setReal]=useState<Session[]>([]),[mode,setMode]=useState<'real'|'demo'>('real'),[error,setError]=useState(''),[pending,setPending]=useState(false)
  const simulated=useMemo(demo,[]), sessions=mode==='real'?real:simulated
  const [x,setX]=useState('survey:sleep'),[y,setY]=useState('cognition.simple:reactionMs'),[group,setGroup]=useState('fatigue'),[excluded,setExcluded]=useState<string[]>([]),[manage,setManage]=useState(false)
  const chart=useRef<HTMLDivElement>(null)
  const options=[...new Set([...surveyFields.filter(f=>typeof f[2]==='number').map(f=>'survey:'+f[0]),...standard,...sessions.flatMap(s=>s.results.flatMap(r=>Object.keys(r.metrics).map(m=>r.kind+':'+m)))])]
  const included=sessions.filter(s=>!excluded.includes(s.id))
  const values=included.flatMap(s=>{const v=feature(s,y);return v===null?[]:[v]})
  const summary=stats(values)
  const points=included.flatMap(s=>{const a=feature(s,x),b=feature(s,y);return a===null||b===null?[]:[{x:a,y:b,id:s.id}]})
  const fit=regression(points), fitted=fit?[Math.min(...points.map(p=>p.x)),Math.max(...points.map(p=>p.x))].map(xv=>({x:xv,fit:fit.intercept+fit.slope*xv})):[]
  const grouped=new Map<string,number[]>()
  for(const s of included){
    const label=String(s.survey[group]??'미응답'), list=grouped.get(label)??[], value=feature(s,y)
    if(value!==null)list.push(value)
    grouped.set(label,list)
  }
  const groups=[...grouped].map(([label,list])=>({label,...stats(list)}))
  const min=summary.min??0,max=summary.max??0,width=(max-min)/8||1
  const histogram=Array.from({length:max===min?1:8},(_,i)=>({label:`${fmt(min+i*width)}–${fmt(min+(i+1)*width)}`,'빈도':values.filter(v=>v>=min+i*width&&(i===7?v<=max:v<min+(i+1)*width)).length}))
  const repeats=included.flatMap(s=>{
    const [kind,metric]=y.split(':')
    const rows=s.results.filter(r=>r.kind===kind&&r.status==='valid'&&r.metrics[metric]!=null)
    return rows.length>1?[{id:s.id,first:rows[0].metrics[metric]!,last:rows.at(-1)!.metrics[metric]!,n:rows.length}]:[]
  })
  const profiles={
    motion:{label:'미세운동 패턴',metrics:['motor:motionError','motor:speedSd','motor:maxDeviation']},
    pulse:{label:'생체 신호 패턴',metrics:['heart:bpm','heart:signalQuality','heart:waveAmplitude','heart:frameRate']},
    cognition:{label:'인지 과제 특성',metrics:['cognition.simple:reactionMs','cognition.choice:errorRate','cognition.memory:accuracy','cognition.attention:accuracy']},
    mixed:{label:'검사 간 패턴',metrics:['heart:bpm','motor:motionError','hearing:hearingRate','color:colorAccuracy','cognition.simple:reactionMs']}
  } as const
  const [profile,setProfile]=useState<keyof typeof profiles>('motion')
  const selectedProfile=profiles[profile]
  const vectors=included.flatMap(s=>{
    const row=selectedProfile.metrics.map(metric=>feature(s,metric))
    return row.every((v):v is number=>v!==null)?[row]:[]
  })
  const clusters=useMemo(()=>cluster(vectors),[JSON.stringify(vectors)])
  async function read(files:FileList|null){
    if(!files?.length)return
    setPending(true);setError('')
    const valid:Session[]=[];const errors:string[]=[]
    try{
      for(const file of files){
        try{
          if(file.size>20_000_000)throw Error('20 MB 이하의 파일만 지원합니다.')
          const rows=parse(await file.text())
          if(rows.some(s=>s.source!=='real'))throw Error('실측 모드에는 실측 파일만 가져올 수 있습니다.')
          valid.push(...rows)
        }catch(e){errors.push(file.name+' · '+(e as Error).message)}
      }
      setReal(current=>{
        const map=new Map(current.map(s=>[s.id,s]))
        for(const s of valid){
          const prev=map.get(s.id)
          if(!prev){map.set(s.id,s);continue}
          const results=new Map(prev.results.map(r=>[r.kind+'|'+r.at,r]))
          s.results.forEach(r=>results.set(r.kind+'|'+r.at,r))
          map.set(s.id,{...prev,...s,survey:{...prev.survey,...s.survey},results:[...results.values()].sort((a,b)=>a.at.localeCompare(b.at))})
        }
        return [...map.values()]
      })
      setError(errors.join('\n'))
    }finally{setPending(false)}
  }
  function saveGraph(){
    const svg=chart.current?.querySelector('svg.recharts-surface')
    if(!svg)return
    const copy=svg.cloneNode(true) as SVGElement
    copy.setAttribute('xmlns','http://www.w3.org/2000/svg')
    copy.querySelectorAll('text').forEach(t=>t.setAttribute('fill','#243849'))
    copy.querySelectorAll('[stroke="var(--border)"]').forEach(t=>t.setAttribute('stroke','#c7d5df'))
    download(mode+'-scatter.svg',new XMLSerializer().serializeToString(copy),'image/svg+xml')
  }
  function exportAnalysis(){
    download(mode+'-analysis.csv',csv([['section','label','n','mean','median','sd','variance','min','q1','q3','max','extra'],['summary',fieldName(y),summary.n,summary.mean,summary.median,summary.sd,summary.variance,summary.min,summary.q1,summary.q3,summary.max,`missing=${included.length-summary.n}`],['correlation',fieldName(x)+' / '+fieldName(y),points.length,null,null,null,null,null,null,null,null,fit?.r??null],...groups.map(g=>['group',g.label,g.n,g.mean,g.median,g.sd,g.variance,g.min,g.q1,g.q3,g.max,null]),['pairs','id','x','y'],...points.map(p=>['pair',p.id,p.x,p.y]),['repeat','id','n','first','last','change'],...repeats.map(p=>['repeat',p.id,p.n,p.first,p.last,p.last-p.first])]),'text/csv;charset=utf-8')
  }
  return <><section className="panel"><div className="section-head"><div><div className="eyebrow">RESEARCH WORKSPACE</div><h1>연구자 데이터 분석</h1></div><button className="secondary" onClick={()=>{setMode(mode==='real'?'demo':'real');setError('')}}>{mode==='real'?'가상 데모 열기':'실측 모드로 돌아가기'}</button></div>
  <p>{mode==='demo'?'가상 데이터 전용 데모입니다. 내보낸 파일에도 가상 데이터 출처가 표시됩니다.':'동의받아 제출된 AI Health Check CSV 또는 JSON을 불러오세요. 가져온 자료는 이 탭의 메모리에만 유지됩니다.'}</p>
  {mode==='real'&&<label className="import-box">참가자 파일 선택<input type="file" accept=".json,.csv" multiple disabled={pending} onChange={e=>{void read(e.target.files);e.target.value=''}}/></label>}
  {error&&<p role="alert" className="error">{error}</p>}
  <div className="stats"><div><b>{sessions.length}</b><span>전체 참가자</span></div><div><b>{summary.n}</b><span>유효한 종속변인</span></div><div><b>{included.length-summary.n}</b><span>결측·실패</span></div><div><b>{fmt(fit?.r)}</b><span>Pearson r</span></div></div>
  {sessions.length>0&&<><div className="actions"><button className="quiet" onClick={()=>setManage(!manage)}>익명 ID 관리</button><button className="secondary" onClick={exportAnalysis}>분석 CSV</button><button className="secondary" onClick={()=>download(mode+'-participants.csv',asCsv(included),'text/csv;charset=utf-8')}>참가자 CSV</button></div>{manage&&<div className="id-list">{sessions.map(s=><label className="check" key={s.id}><input type="checkbox" checked={!excluded.includes(s.id)} onChange={()=>setExcluded(v=>v.includes(s.id)?v.filter(id=>id!==s.id):[...v,s.id])}/>{s.id}</label>)}</div>}</>}
  </section>
  <section className="panel"><h2>변인 선택</h2><div className="form-grid">{([[x,setX,'독립변인'],[y,setY,'종속변인']] as const).map(([value,setter,label])=><label key={label}>{label}<select value={value} onChange={e=>setter(e.target.value)}>{options.map(k=><option key={k} value={k}>{fieldName(k)}</option>)}</select></label>)}<label>설문 집단<select value={group} onChange={e=>setGroup(e.target.value)}>{surveyFields.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>
  <p>완전한 두 측정값이 있는 쌍 {points.length}개를 사용합니다. 상관관계만으로 인과관계를 판단할 수 없습니다.</p>
  {points.length>0&&<><div ref={chart} className="chart"><ResponsiveContainer width="100%" height={280}><ComposedChart><CartesianGrid stroke="var(--border)"/><XAxis dataKey="x" type="number" name={fieldName(x)} domain={['auto','auto']}/><YAxis dataKey="y" type="number" name={fieldName(y)} domain={['auto','auto']}/><Tooltip/><Scatter data={points} fill="#129987" isAnimationActive={false}/>{fit&&<Line data={fitted} dataKey="fit" stroke="#4279dc" dot={false} isAnimationActive={false}/>}</ComposedChart></ResponsiveContainer></div><button className="secondary" onClick={saveGraph}>산점도 이미지 저장</button></>}
  </section>
  <section className="panel"><h2>분포와 집단 비교</h2>{values.length===0?<p>선택한 변인의 유효한 값이 없습니다.</p>:<><p>평균 {fmt(summary.mean)} · 중앙값 {fmt(summary.median)} · 모집단 표준편차 {fmt(summary.sd)} · 분산 {fmt(summary.variance)}</p><Chart data={histogram} series={['빈도']} bars/><div className="table-scroll"><table><thead><tr><th>집단</th><th>유효 n</th><th>평균</th><th>최소</th><th>Q1</th><th>중앙값</th><th>Q3</th><th>최대</th><th>상자그림</th></tr></thead><tbody>{groups.map(g=><tr key={g.label}><td>{g.label}</td><td>{g.n}</td><td>{fmt(g.mean)}</td><td>{fmt(g.min)}</td><td>{fmt(g.q1)}</td><td>{fmt(g.median)}</td><td>{fmt(g.q3)}</td><td>{fmt(g.max)}</td><td><Box row={g} min={min} max={max}/></td></tr>)}</tbody></table></div></>}
  <h3>반복 측정 비교</h3>{repeats.length?<p>{repeats.length}명 · 최초 {fmt(mean(repeats.map(p=>p.first)))} · 최근 {fmt(mean(repeats.map(p=>p.last)))} · 평균 변화 {fmt(mean(repeats.map(p=>p.last-p.first)))}</p>:<p>같은 ID 안에 선택한 지표의 유효한 측정이 두 건 이상 있으면 비교합니다.</p>}</section>
  <section className="panel"><h2>머신러닝 탐색</h2><p>완전한 관측값 30건 이상에서 지표를 표준화하고 비지도 K-means 군집화(k=3)를 수행합니다. 군집은 이 표본의 패턴을 요약합니다. PPG 신호 품질은 별도의 고정 규칙으로 판정합니다.</p>
  <label>분석할 패턴<select value={profile} onChange={e=>setProfile(e.target.value as keyof typeof profiles)}>{Object.entries(profiles).map(([key,value])=><option key={key} value={key}>{value.label}</option>)}</select></label>
  {clusters?<><p>완전한 연구 기록 {vectors.length}건</p><ResponsiveContainer width="100%" height={210}><BarChart data={clusters.map((c,i)=>({name:'군집 '+(i+1),인원:c.n}))}><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="인원" fill="#139885"/></BarChart></ResponsiveContainer>{clusters.map((c,i)=><p key={i}>군집 {i+1} · {c.center.map((v,j)=>fieldName(selectedProfile.metrics[j])+' '+fmt(v)).join(' · ')}</p>)}</>:<p>분석에 필요한 데이터가 부족하거나 값의 변이가 충분하지 않습니다. 완전한 관측값 {vectors.length} / 최소 30건.</p>}</section></>
}
function Box({row,min,max}:{row:ReturnType<typeof stats>;min:number;max:number}){
  if(!row.n)return <span>—</span>
  const x=(v:number)=>max===min?70:8+124*(v-min)/(max-min)
  return <svg width="140" height="28" role="img" aria-label="최솟값과 최댓값을 수염으로 표시한 상자그림"><line x1={x(row.min!)} x2={x(row.max!)} y1="14" y2="14" stroke="#347a91"/><rect x={x(row.q1!)} y="6" height="16" width={Math.max(1,x(row.q3!)-x(row.q1!))} fill="#8ed9cf" stroke="#347a91"/><line x1={x(row.median!)} x2={x(row.median!)} y1="4" y2="24" stroke="#114e61"/>{[row.min!,row.max!].map((v,i)=><line key={i} x1={x(v)} x2={x(v)} y1="9" y2="19" stroke="#347a91"/>)}</svg>
}
export function Security({session,onDelete}:{session?:Session;onDelete:()=>Promise<void>}){
  const [password,setPassword]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[report,setReport]=useState<{json:number;encrypted:number;verified:boolean;tampered:boolean}|null>(null)
  async function run(action:()=>Promise<void>){setBusy(true);setNotice('');try{await action()}catch(e){setNotice(e instanceof Error?e.message:'작업에 실패했습니다.')}finally{setBusy(false)}}
  return <section className="panel"><div className="eyebrow">DATA PRIVACY</div><h1>정보보안 연구실</h1><p>영상과 소리는 전송되지 않습니다. 측정 결과는 익명 ID와 함께 이 브라우저의 IndexedDB에 저장됩니다.</p>
  <ol className="flow"><li>참여 동의</li><li>기기 내 측정</li><li>익명 기록 저장</li><li>동의 시 파일 제출</li></ol>
  <h2>AES-GCM 암호화</h2><p>PBKDF2-SHA-256으로 입력한 암호에서 키를 만들고, 무작위 솔트와 IV를 사용합니다. 복호화에 같은 암호가 필요합니다.</p>
  <label>파일 암호 (12자 이상)<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
  <div className="actions"><button disabled={busy||!session?.results.length} onClick={()=>void run(async()=>download('health-check.ahc',await seal(JSON.stringify(session),password)))}>암호화 파일 저장</button>
  <label className="file-button">암호화 파일 확인<input type="file" accept=".ahc" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void run(async()=>{if(f.size>30_000_000)throw Error('30 MB 이하의 파일만 지원합니다.');const records=parse(await unseal(await f.text(),password));setNotice(`인증 및 복호화 성공 · 기록 ${records.length}건`)})}}/></label></div>
  <h2>가상 데이터 무결성 실험</h2><p>이 실험에서는 정해진 가상 레코드만 사용합니다. 암호화 시간에는 키 유도와 인증 태그 생성이 포함됩니다.</p>
  <button disabled={busy} className="secondary" onClick={()=>void run(async()=>{
    const test={source:'demo',metric:42,task:'integrity'}, t=performance.now(), plain=JSON.stringify(test), json=performance.now()-t
    const a=performance.now(), enc=await seal(plain,password), encrypted=performance.now()-a
    const verified=await unseal(enc,password)===plain
    const changed=JSON.parse(enc);changed.data=(changed.data[0]==='A'?'B':'A')+changed.data.slice(1)
    let tampered=false;try{await unseal(JSON.stringify(changed),password)}catch{tampered=true}
    setReport({json,encrypted,verified,tampered})
  })}>위변조 실험 실행</button>
  {report&&<p>평문 직렬화 {fmt(report.json)} ms · 암호화 {fmt(report.encrypted)} ms · 원본 복호화 {report.verified?'성공':'실패'} · 조작 데이터 {report.tampered?'거부':'검증 실패'}</p>}
  <h2>기기 저장 데이터</h2><button className="danger" disabled={busy||!session} onClick={()=>{if(window.confirm('이 기기의 참여 기록과 동의를 삭제할까요?'))void run(async()=>{await onDelete();setNotice('저장 기록을 삭제했습니다.')})}}>저장 데이터 삭제</button>{notice&&<p role="status">{notice}</p>}</section>
}
