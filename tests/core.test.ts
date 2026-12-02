import test from 'node:test'
import assert from 'node:assert/strict'
import {cluster,deltaE,motion,pulse,regression,stats} from '../src/math.ts'
import {asCsv,csv,parse,seal,unseal,type Session} from '../src/data.ts'

test('summary statistics exclude no numeric values and handle empty input',()=>{
  const s=stats([1,2,3,4])
  assert.equal(s.mean,2.5);assert.equal(s.median,2.5);assert.equal(s.variance,1.25);assert.equal(s.q1,1.75)
  assert.equal(stats([]).mean,null)
})
test('correlation and line fit use complete nonconstant pairs',()=>{
  assert.deepEqual(regression([{x:1,y:2},{x:2,y:4},{x:3,y:6}]),{r:1,slope:2,intercept:0})
  assert.equal(regression([{x:1,y:2},{x:1,y:4}]),null)
})
test('CIELAB distance is symmetric with zero for identical colors',()=>{
  assert.equal(deltaE([255,10,1],[255,10,1]),0)
  assert.equal(deltaE([255,10,1],[1,10,2]),deltaE([1,10,2],[255,10,1]))
})
test('movement analysis returns normalized distance, speed and elapsed time',()=>{
  const r=motion([{x:.1,y:.2,t:100},{x:.1,y:.4,t:300}],[{x:.1,y:.1}])
  assert.ok(Math.abs(r.deviation.mean!-.2)<1e-9)
  assert.equal(r.rows[1].speed,1);assert.equal(r.duration,200)
})
test('PPG resolves a clean 78 BPM trace and rejects blank or gapped input',()=>{
  const samples=Array.from({length:601},(_,i)=>({t:i*1000/30,r:170,g:75+2*Math.sin(2*Math.PI*1.3*i/30),b:45}))
  assert.equal(pulse(samples).bpm,78)
  assert.equal(pulse(samples.map(v=>({...v,g:75}))).bpm,null)
  assert.equal(pulse(samples.filter(s=>s.t<5000||s.t>6500)).bpm,null)
  assert.equal(pulse(samples.slice(0,40)).bpm,null)
})
test('clustering requires enough distinguishable complete records',()=>{
  const rows=Array.from({length:36},(_,i)=>[Math.floor(i/12)*7,Math.floor(i/12)*4+i%12/100])
  assert.equal(cluster(rows.slice(0,29)),null)
  assert.deepEqual(cluster(rows)?.map(s=>s.n),[12,12,12])
  assert.equal(cluster(rows.map(()=>[1,1])),null)
})
test('CSV and JSON preserve missing values, status and escaped content',()=>{
  const at='2026-12-02T00:00:00.000Z'
  const record:Session={id:'id-1',at,version:'1.0.0',source:'real',consent:true,environment:'test,device',survey:{sleep:0},results:[{kind:'heart',at,status:'failed',metrics:{bpm:null},note:'오류, "권한"\n두 번째 줄'}]}
  assert.deepEqual(parse(asCsv([record])),[record]);assert.deepEqual(parse(JSON.stringify(record)),[record])
  assert.throws(()=>parse(JSON.stringify({...record,consent:false})))
  assert.throws(()=>parse('invalid,data'))
  assert.equal(csv([['=1+1']]),"\"'=1+1\"")
})
test('AES-GCM uses independent randomness and rejects wrong passwords and modified ciphertext',async()=>{
  const password='test password 123', sample='{"source":"demo"}'
  const a=await seal(sample,password),b=await seal(sample,password)
  assert.notEqual(a,b);assert.equal(await unseal(a,password),sample)
  await assert.rejects(unseal(a,'wrong password'))
  const tampered=JSON.parse(a);tampered.data=(tampered.data[0]==='A'?'B':'A')+tampered.data.slice(1)
  await assert.rejects(unseal(JSON.stringify(tampered),password))
})
