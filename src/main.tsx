import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {asCsv,download,fresh,local,result,type Result,type Session} from './data'
import {Heart,Hearing,ColorTest} from './sensory'
import {Motor,PathComparison} from './motor'
import {Cognition} from './cognition'
import {Research,Security,fmt,kindNames,labelMetric,surveyFields} from './research'
import {Chart,Guide,Progress} from './ui'
import './style.css'
const tests={
  heart:{title:'심박수',icon:'pulse',desc:'카메라로 손끝의 맥파를 기록합니다.',duration:'약 1분',component:Heart,steps:['스마트폰을 안정적으로 받치고 후면 카메라에 손가락을 가볍게 올리세요.','카메라 연결 후 화면이 너무 어두우면 지원되는 기기에서 플래시를 켜거나 밝은 장소로 옮기세요.','촬영 시작을 누르고 20초간 손을 움직이지 마세요.']},
  motor:{title:'미세운동',icon:'hand',desc:'경로 오차와 왼손·오른손 움직임을 비교합니다.',duration:'약 2분',component:Motor,steps:['나선, 직선, 한 점 유지 중 과제를 선택하세요.','초록 점에서 시작해 회색 선을 따라가거나 목표 위치를 유지하세요.','같은 자세와 입력 도구로 반대쪽 손을 기록하세요.']},
  hearing:{title:'청각',icon:'sound',desc:'주파수별로 소리가 들렸는지 기록합니다.',duration:'약 2–4분',component:Hearing,steps:['조용한 곳에서 기기 음량을 낮고 편안하게 설정하세요. 좌우 비교에는 스테레오 이어폰이 필요합니다.','재생을 누른 뒤 소리가 들렸는지 응답하세요. 소리가 없는 구간도 있습니다.','기기 음압은 보정되지 않습니다. 이 과제의 지표는 소리 인지 응답률입니다.']},
  color:{title:'색 구별',icon:'vision',desc:'색 차이, 패턴, 배열을 구별합니다.',duration:'약 3분',component:ColorTest,steps:['화면 밝기와 주위 조명을 일정하게 유지하세요.','야간 모드, 색상 필터, 자동 색온도 조정 설정을 확인하세요.','각 문제의 안내에 따라 다른 색, 일치하는 패턴, 색의 순서를 선택하세요.']},
  cognition:{title:'신경계 및 인지 기능',icon:'brain',desc:'반응, 기억, 주의, 인지 부하와 협응을 측정합니다.',duration:'과제당 약 1–3분',component:Cognition,steps:['한 번에 한 과제를 선택하고 화면에 나온 안내를 읽으세요.','검사 중 탭을 전환하지 말고 같은 입력 장치를 사용하세요.','청각 과제는 음량을 낮춰 진행하세요. 장치마다 표시, 출력 및 입력에 지연이 있습니다.']}
} as const
type Test=keyof typeof tests
const keys=Object.keys(tests) as Test[]
const nav=[['home','홈','home'],['consent','검사 시작 및 동의','check'],['survey','사전 설문','list'],...keys.map(k=>[k,tests[k].title+' 검사',tests[k].icon]),['results','개인 검사 결과','chart'],['research','연구자 데이터 분석','research'],['security','정보보안 연구실','lock'],['principles','검사 원리 및 참고 자료','book'],['about','프로젝트 소개','info']]
const icons:Record<string,string>={pulse:'M2 12h5l3-7 4 14 3-7h5',hand:'M8 13V6a1.5 1.5 0 1 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6a7 7 0 0 1-13 4l-3-5a1.5 1.5 0 0 1 2.5-1.5L8 15',sound:'M3 13v-2a9 9 0 0 1 18 0v2M3 13h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z',vision:'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',brain:'M12 5a3 3 0 0 0-6 0 4 4 0 0 0-2 7 4 4 0 0 0 2 6 3 3 0 0 0 6 1zm0 0a3 3 0 0 1 6 0 4 4 0 0 1 2 7 4 4 0 0 1-2 6 3 3 0 0 1-6 1M6 9l2 2m10-2-2 2',home:'m3 10 9-7 9 7v10H3z M9 20v-6h6v6',check:'M5 4h14v16H5z M8 12l3 3 5-6',list:'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',chart:'M3 3v18h18M8 16v-4m5 4V8m5 8V5',research:'M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8',lock:'M5 10h14v11H5z M8 10V6a4 4 0 1 1 8 0v4m-4 4v3',book:'M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4zm8 2v15',info:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-11v6m0-10h.01',moon:'M20 15.5A8.7 8.7 0 0 1 8.5 4 9 9 0 1 0 20 15.5Z'}
function Icon({name}:{name:string}){return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>}
const route=()=>{const id=location.hash.slice(1);return nav.some(([k])=>k===id)?id:'home'}
const go=(id:string)=>{location.hash=id}
const notice='교육 및 학술 연구용 신체 기능 측정 시스템입니다. 의료기관의 건강검진을 대체하지 않습니다.'
function App(){
  const [page,setPage]=useState(route),[menu,setMenu]=useState(false),[theme,setTheme]=useState(()=>{try{return localStorage.getItem('ahc-theme')??'system'}catch{return 'system'}}),[session,setSession]=useState<Session>(),[loading,setLoading]=useState(true),[storageError,setStorageError]=useState('')
  const live=useRef<Session|undefined>(undefined), writes=useRef<Promise<unknown>>(Promise.resolve()), focus=useRef<HTMLElement>(null), errorCount=useRef(0)
  useEffect(()=>{
    let alive=true
    void local<Session>('participant','read').then(record=>{if(alive){live.current=record;setSession(record)}}).catch(()=>{if(alive)setStorageError('기기 저장소를 열 수 없습니다. 검사 결과는 이 탭을 닫기 전에 파일로 저장하세요.')}).finally(()=>{if(alive)setLoading(false)})
    const listener=()=>{setPage(route());setMenu(false);window.scrollTo(0,0);focus.current?.focus({preventScroll:true})}
    addEventListener('hashchange',listener)
    return()=>{alive=false;removeEventListener('hashchange',listener)}
  },[])
  useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem('ahc-theme',theme)}catch{/* Browsing session fallback. */}},[theme])
  function save(s:Session){
    live.current=s;setSession(s)
    const version=++errorCount.current
    writes.current=writes.current.catch(()=>{}).then(()=>local('participant','write',s)).then(()=>{if(version===errorCount.current)setStorageError('')}).catch(()=>{if(version===errorCount.current)setStorageError('기기에 저장하지 못했습니다. 이 탭을 닫기 전에 결과 파일을 저장하세요.')})
  }
  function saveResult(r:Result){
    if(!live.current)return
    save({...live.current,results:[...live.current.results,r]})
  }
  async function clear(){
    const id=++errorCount.current
    const deletion=writes.current.catch(()=>{}).then(()=>local('participant','delete'))
    writes.current=deletion
    await deletion
    if(errorCount.current===id){live.current=undefined;setSession(undefined);setStorageError('')}
  }
  const finished=(k:Test)=>session?.results.some(r=>(r.kind===k||r.kind.startsWith(k+'.'))&&r.status==='valid')??false
  const progress=keys.filter(finished).length
  const test=keys.includes(page as Test)?page as Test:null
  const gated=Boolean(test)||page==='survey'
  const startPage=session?'survey':'consent'
  return <div className="shell"><header className="mobile-head"><a className="brand" href="#home"><span><Icon name="pulse"/></span>AI Health Check</a><button className="secondary" aria-expanded={menu} onClick={()=>setMenu(!menu)}>메뉴</button></header>
  <aside className={`sidebar ${menu?'open':''}`}><a className="brand desktop-brand" href="#home"><span><Icon name="pulse"/></span><div>AI Health Check<small>학술 연구용 측정 플랫폼</small></div></a><nav aria-label="주 메뉴">{nav.map(([id,label,icon],i)=><div key={id} className={i===3||i===8||i===11?'nav-group':''}><a href={'#'+id} aria-current={page===id?'page':undefined} onClick={()=>setMenu(false)}><Icon name={icon}/>{label}</a></div>)}</nav><button className="theme" onClick={()=>setTheme(theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'light':'dark'):theme==='light'?'dark':'light')}><Icon name="moon"/> {theme==='dark'?'라이트 모드':theme==='light'?'다크 모드':'화면 테마 전환'}</button></aside>
  <main ref={focus} tabIndex={-1} id="main"><div className="content">
  {storageError&&<p className="banner error" role="alert">{storageError}</p>}
  {page==='home'&&<><section className="hero"><div className="hero-art" aria-hidden="true"><Icon name="pulse"/></div><div className="eyebrow">AI HEALTH CHECK</div><h1>내 몸을 이해하는<br/>기초 기능 검사</h1><p>카메라, 화면, 이어폰으로 신체 기능을 측정하고 결과를 확인하세요. 기록은 이 기기에 저장됩니다.</p><div className="actions"><button onClick={()=>go(startPage)}>{session?'검사 이어서 하기':'검사 시작'}</button><a className="secondary button" href="#principles">검사 원리 보기</a></div></section>
  <section className="panel overview"><div><div className="eyebrow">MY PROGRESS</div><h2>검사 진행 현황</h2></div><Progress value={progress} max={5} label="유효 결과가 있는 검사 영역"/></section>
  <div className="section-head test-heading"><h2>검사 항목</h2><span>원하는 항목부터 진행할 수 있어요.</span></div><div className="cards">{keys.map((k,i)=><a className="test-card" href={'#'+k} key={k}><span className={'test-icon icon-'+i}><Icon name={tests[k].icon}/></span><div className="card-copy"><h3>{tests[k].title}</h3><p>{tests[k].desc}</p></div><span className="card-time">{finished(k)?'기록 있음':tests[k].duration}</span></a>)}</div></>}
  {page==='consent'&&(loading?<p role="status">기기에 저장된 기록을 불러오는 중입니다.</p>:<Consent session={session} onConsent={()=>{try{if(!live.current)save(fresh());go('survey')}catch{setStorageError('익명 ID를 생성하려면 HTTPS 또는 localhost로 접속하세요.')}}}/>)}
  {gated&&loading&&<p role="status">기기에 저장된 기록을 불러오는 중입니다.</p>}
  {gated&&!loading&&!session&&<section className="panel"><h1>참여 동의가 필요합니다</h1><p>검사 전에 수집되는 정보와 저장 방식을 확인하세요.</p><a className="button" href="#consent">동의 안내 열기</a></section>}
  {page==='survey'&&session&&<Survey key={session.id} initial={session.survey} onSave={survey=>{if(live.current)save({...live.current,survey});go('home')}}/>}
  {test&&session&&<Measurement key={test} kind={test} onSave={saveResult}/>}
  {page==='results'&&<Results session={session}/>}
  {page==='research'&&<Research/>}
  {page==='security'&&<Security session={session} onDelete={clear}/>}
  {page==='principles'&&<Principles/>}
  {page==='about'&&<section className="panel"><h1>프로젝트 소개</h1><p>{notice}</p><p>바이오, 의공학, 컴퓨터공학, 정보보안을 연결하는 고등학교 학술제 프로젝트입니다. 참여자는 다섯 검사 영역을 선택해 수행하고, 연구자는 동의받은 기록으로 측정 조건과 결과 간 관계를 탐색할 수 있습니다.</p><ul><li>수면 시간과 단순 반응 시간</li><li>피로도와 주의 과제 정답률</li><li>카페인 섭취 집단의 맥파 및 미세운동 차이</li><li>이어폰 사용 시간과 청각 응답률</li><li>시각·청각 반응 시간 차이</li><li>단일·복합 과제의 수행 변화</li></ul></section>}
  <footer><Icon name="info"/> {notice}</footer></div></main></div>
}
function Consent({session,onConsent}:{session?:Session;onConsent:()=>void}){
  const [agreed,setAgreed]=useState(false)
  return <section className="panel"><h1>참여 안내 및 동의</h1><p>{notice}</p><ul className="steps"><li>설문은 모두 선택이며 이름, 전화번호, 학교와 같은 직접 식별정보를 요청하지 않습니다.</li><li>카메라 영상은 브라우저에서 처리합니다. 저장되는 정보는 색상 통계와 계산된 맥파, 좌표, 응답, 기기 환경 등입니다.</li><li>언제든 검사를 건너뛰거나 중단할 수 있습니다. 기기 기록은 정보보안 연구실에서 삭제할 수 있습니다.</li><li>연구에 참여하고 싶을 때만 내보낸 파일을 연구자에게 제출하세요. 이미 공유한 파일은 기기 기록을 삭제해도 수신자에게 남습니다.</li></ul>{session?<a className="button" href="#survey">사전 설문으로</a>:<><label className="check consent-check"><input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)}/>안내를 읽었으며 자발적으로 참여하는 데 동의합니다.</label><button disabled={!agreed} onClick={onConsent}>동의하고 계속</button></>}</section>
}
function Survey({initial,onSave}:{initial:Session['survey'];onSave:(s:Session['survey'])=>void}){
  const [draft,setDraft]=useState(initial)
  return <section className="panel"><h1>사전 설문조사</h1><p>모든 문항을 건너뛸 수 있습니다.</p><form onSubmit={e=>{e.preventDefault();onSave(draft)}}><div className="form-grid">{surveyFields.map(([id,label,values])=>{
    const put=(v:string)=>setDraft(s=>{const next={...s};if(v==='')delete next[id];else next[id]=typeof values==='number'?Number(v):v;return next})
    return <label key={id}>{label}{typeof values==='number'?<input type="number" min={values===5?1:0} max={values} step={values===5?1:.1} value={draft[id]??''} onChange={e=>put(e.target.value)} placeholder="선택 입력"/>:<select value={draft[id]??''} onChange={e=>put(e.target.value)}><option value="">응답하지 않음</option>{values.map(x=><option key={x}>{x}</option>)}</select>}</label>
  })}</div><div className="actions"><button>저장하고 검사 선택</button><button type="button" className="secondary" onClick={()=>go('home')}>건너뛰기</button></div></form></section>
}
function Measurement({kind,onSave}:{kind:Test;onSave:(r:Result)=>void}){
  const [done,setDone]=useState<Result|null>(null),[practiceDone,setPracticeDone]=useState(false),[attempt,setAttempt]=useState(0)
  const t=tests[kind],TestComponent=t.component
  if(done)return <section className="panel"><h1>{done.status==='valid'?'검사 결과':'검사를 완료하지 못했습니다'}</h1><ResultCard item={done}/><div className="actions"><a className="button" href="#results">개인 검사 결과 보기</a><button className="secondary" onClick={()=>{setDone(null);setAttempt(a=>a+1)}}>{kind==='cognition'?'다른 인지 과제 선택':'검사 다시 하기'}</button></div></section>
  return <Guide key={attempt} title={t.title+' 검사'} steps={t.steps} duration={t.duration} onPracticeEnd={()=>setPracticeDone(false)} onSkip={()=>{onSave(result(kind,{},undefined,'참가자가 건너뜀','skipped'));go('home')}} onStop={()=>{setPracticeDone(false);onSave(result(kind,{},undefined,'참가자가 측정 중단','failed'))}}>
  {practice=>practice&&practiceDone?<div className="test-body"><p role="status">연습을 마쳤습니다. 연습 결과는 저장되지 않았습니다.</p><button onClick={()=>{setPracticeDone(false);setAttempt(a=>a+1)}}>검사 안내로</button></div>:<TestComponent practice={practice} finish={r=>{if(practice){setPracticeDone(true);return}onSave(r);setDone(r)}}/>}</Guide>
}
function ResultCard({item:r}:{item:Result}){
  const d=r.detail as {wave?:object[];graph?:object[]}|undefined
  return <article className="result-card"><div className="section-head"><h3>{kindNames[r.kind]??(r.kind==='cognition'?'신경계 및 인지 기능':r.kind)}</h3><span className="status">{r.status==='valid'?'측정 완료':r.status==='failed'?'측정 실패':'건너뜀'}</span></div>
  <div className="meta">{new Date(r.at).toLocaleString('ko-KR')}</div>{r.note&&<p>{r.note}</p>}
  <dl className="metrics">{Object.entries(r.metrics).map(([k,v])=><div key={k}><dt>{labelMetric(k)}</dt><dd>{fmt(v)}</dd></div>)}</dl>
  {Array.isArray(d?.wave)&&<Chart data={d.wave} series={['맥파']} x="time"/>}
  {Array.isArray(d?.graph)&&<Chart data={d.graph} series={r.kind==='hearing'?['전체',...(d.graph.some(row=>(row as Record<string,unknown>)['왼쪽']!=null)?['왼쪽','오른쪽']:[])]:['정답률']} bars unit="%"/>}
  {r.kind==='motor'&&<PathComparison detail={r.detail}/>}</article>
}
function Results({session}:{session?:Session}){
  const [history,setHistory]=useState(false)
  const rows=session?.results??[]
  const latest=[...new Map(rows.map(r=>[r.kind,r])).values()]
  const reaction=['simple','choice','audio'].map(k=>({label:kindNames['cognition.'+k],'반응 시간':rows.filter(r=>r.kind==='cognition.'+k&&r.status==='valid').at(-1)?.metrics.reactionMs??null})).filter(r=>r['반응 시간']!==null)
  return <section className="panel"><div className="eyebrow">MY MEASUREMENTS · 실측</div><h1>개인 검사 결과</h1>{!session||!rows.length?<p>아직 저장된 검사 결과가 없습니다.</p>:<>
  <p className="meta">익명 ID {session.id} · 검사 버전 {session.version}</p><details><summary>기기 환경과 설문</summary><p>{session.environment}</p><ul>{surveyFields.filter(([k])=>k in session.survey).map(([k,label])=><li key={k}>{label} · {session.survey[k]}</li>)}</ul></details>
  <div className="actions print-hide"><button onClick={()=>window.print()}>PDF로 인쇄</button><button className="secondary" onClick={()=>download('health-check.csv',asCsv([session]),'text/csv;charset=utf-8')}>CSV 저장</button><button className="secondary" onClick={()=>download('health-check.json',JSON.stringify(session,null,2))}>JSON 저장</button><a href="#security" className="secondary button">암호화 저장</a></div>
  {reaction.length>1&&<><h2>자극별 반응 시간 비교</h2><Chart data={reaction} series={['반응 시간']} bars unit=" ms"/></>}
  <label className="check print-hide"><input type="checkbox" checked={history} onChange={e=>setHistory(e.target.checked)}/> 반복 측정과 전체 시도 표시</label>
  <div className="results-list">{(history?rows:latest).map((r,i)=><ResultCard key={r.kind+r.at+i} item={r}/>)}</div></>}</section>
}
function Principles(){
  return <section className="panel principles"><h1>검사 원리 및 참고 자료</h1><h2>심박수 · 광용적맥파</h2><p>순환에 따라 손끝에서 반사되는 빛의 양이 달라집니다. 카메라 중앙 RGB 평균에서 녹색 채널을 20 Hz로 재표본화하고 이동평균을 빼서 느린 조명 변화를 줄인 뒤 40–190 BPM 범위의 주파수를 비교합니다. 포화, 프레임 간격, 색상, 주파수 집중도 기준을 통과한 경우에만 심박수를 표시합니다.</p><p><a href="https://mhealth.jmir.org/2017/3/e33/" target="_blank" rel="noreferrer">Yan 외 · 스마트폰 손끝 PPG 실험</a></p><h2>움직임 · 포인터 좌표</h2><p>좌표를 캔버스 폭과 높이로 나눕니다. 기준 곡선의 가까운 표본까지의 거리를 계산하고, 시간 간격으로 속도와 가속도를 구합니다. 터치, 트랙패드, 마우스는 같은 조건으로 묶기 어렵습니다.</p><h2>청각 및 색 구별</h2><p>청각 과제는 고정 디지털 이득의 순음과 무음에 대한 응답률을 기록합니다. 실제 음압, 의료용 청력 역치(dB HL), 난청 여부를 측정하는 기능은 제공하지 않습니다. 색 구별은 sRGB를 CIELAB(D65)로 변환하여 ΔE76 거리와 응답 정확도를 기록합니다. 결과는 사용 화면의 색 재현과 조명에 의존하며 자체 제작 과제입니다.</p><h2>인지 과제 · 기기 지연</h2><p>performance.now()로 자극 요청 또는 오디오 예약에서 입력 이벤트까지의 간격을 계산합니다. 화면 갱신 주기, 오디오 버퍼, 포인터 스캔, 브라우저 부하가 실제 자극과 입력의 시각에 영향을 줍니다.</p><p><a href="https://pubmed.ncbi.nlm.nih.gov/33005482/" target="_blank" rel="noreferrer">Bridges 외 · 브라우저 실험 시간 정확도 비교</a></p><h2>통계와 머신러닝</h2><p>정확도, 신호 처리, 색 차이, 기술통계, 회귀는 명시적 계산식으로 구합니다. 완전 기록 30건 이상일 때 연구자 화면에서 생체 신호, 미세운동, 인지 또는 검사 간 지표의 K-means 군집화를 수행합니다. 군집은 관찰된 표본의 비지도 탐색 결과입니다.</p></section>
}
createRoot(document.getElementById('root')!).render(<App/>)
