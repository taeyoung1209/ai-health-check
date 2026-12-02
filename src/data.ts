export const VERSION='1.0.0'
export type Metric=number|null
export type Result={kind:string;status:'valid'|'failed'|'skipped';at:string;metrics:Record<string,Metric>;detail?:unknown;note?:string}
export type Session={id:string;at:string;version:string;source:'real'|'demo';consent:boolean;environment:string;survey:Record<string,string|number>;results:Result[]}
export const result=(kind:string,metrics:Result['metrics'],detail?:unknown,note?:string,status:Result['status']='valid'):Result=>({kind,at:new Date().toISOString(),status,metrics,detail,note})
export const fresh=():Session=>({id:crypto.randomUUID(),at:new Date().toISOString(),version:VERSION,source:'real',consent:true,environment:navigator.userAgent,survey:{},results:[]})
function open(){return new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('ai-health-check',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('records')
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
})}
export async function local<T>(key:string,mode:'read'|'write'|'delete',value?:T){
  const db=await open()
  try{return await new Promise<T|undefined>((resolve,reject)=>{
    const tx=db.transaction('records',mode==='read'?'readonly':'readwrite'), store=tx.objectStore('records')
    const q=mode==='read'?store.get(key):mode==='delete'?store.delete(key):store.put(value,key)
    tx.oncomplete=()=>resolve(q.result as T|undefined);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)
  })}finally{db.close()}
}
export function download(name:string,content:BlobPart,mime='application/json'){
  const url=URL.createObjectURL(new Blob([content],{type:mime})), a=document.createElement('a')
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export const csv=(rows:(string|number|null)[][])=>rows.map(row=>row.map(value=>{
  const s=typeof value==='string'&&/^[\s]*[=+\-@]/.test(value)?"'"+value:String(value??'')
  return '"'+s.replaceAll('"','""')+'"'
}).join(',')).join('\r\n')
export const asCsv=(sessions:Session[])=>csv([['id','date','version','source','record_json'],...sessions.map(s=>[s.id,s.at,s.version,s.source,JSON.stringify(s)])])
function csvRows(input:string){
  const rows:string[][]=[];let row:string[]=[],field='',quoted=false
  for(let i=0;i<input.length;i++){
    const c=input[i]
    if(c==='"'){
      if(quoted&&input[i+1]==='"'){field+='"';i++}else quoted=!quoted
    }else if(!quoted&&c===','){row.push(field);field=''}
    else if(!quoted&&(c==='\r'||c==='\n')){
      if(c==='\r'&&input[i+1]==='\n')i++
      row.push(field);rows.push(row);row=[];field=''
    }else field+=c
  }
  if(quoted)throw Error('닫히지 않은 CSV 따옴표')
  if(field||row.length)rows.push([...row,field])
  return rows
}
export function parse(input:string){
  const source=input.trim()
  let rows:unknown[]
  if(/^[{[]/.test(source)){const parsed:unknown=JSON.parse(source);rows=Array.isArray(parsed)?parsed:[parsed]}
  else{
    const [header,...body]=csvRows(source), index=header?.indexOf('record_json')??-1
    if(index<0)throw Error('앱에서 내보낸 CSV의 record_json 열이 필요합니다.')
    rows=body.filter(r=>r.some(Boolean)).map(r=>JSON.parse(r[index]))
  }
  const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
  const finite=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)
  const surveyKeys=['age','sleep','usualSleep','fatigue','stress','caffeine','exercise','earbuds','hand','device']
  const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))
  for(const s of rows){
    if(!obj(s)||typeof s.id!=='string'||!/^[\w-]{1,80}$/.test(s.id)||!date(s.at)||typeof s.version!=='string'||(s.source!=='real'&&s.source!=='demo')||s.consent!==true||typeof s.environment!=='string'||!obj(s.survey)||!Object.entries(s.survey).every(([k,v])=>surveyKeys.includes(k)&&(typeof v==='string'||finite(v)))||!Array.isArray(s.results)||!s.results.every(r=>obj(r)&&typeof r.kind==='string'&&date(r.at)&&['valid','failed','skipped'].includes(String(r.status))&&obj(r.metrics)&&Object.values(r.metrics).every(v=>v===null||finite(v))&&(r.note===undefined||typeof r.note==='string')))throw Error('기록 형식 또는 동의 상태가 올바르지 않습니다.')
  }
  return rows as Session[]
}
const encode=(bytes:Uint8Array)=>btoa(Array.from(bytes,x=>String.fromCharCode(x)).join(''))
const decode=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const bytes=(s:string)=>new TextEncoder().encode(s)
async function key(password:string,salt:Uint8Array<ArrayBuffer>){
  const secret=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},secret,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function seal(text:string,password:string){
  if(password.length<12)throw Error('암호를 12자 이상 입력하세요.')
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12))
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes('AHC-v1')},await key(password,salt),bytes(text))
  return JSON.stringify({format:'AHC-v1',salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(data))})
}
export async function unseal(envelope:string,password:string){
  const {format,salt,iv,data}=JSON.parse(envelope)
  if(format!=='AHC-v1'||decode(salt).length!==16||decode(iv).length!==12)throw Error('지원하지 않는 암호화 형식')
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:bytes(format)},await key(password,decode(salt)),decode(data)))
}
