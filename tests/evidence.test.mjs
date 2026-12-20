import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {browser,settle} from './helpers.mjs';
import {cloudFixture} from './cloud-helpers.mjs';
import {protectHistory,verifyFinal} from '../supabase/functions/alien-data/handler.mjs';
import {createGameChatRouter} from '../supabase/functions/experiment-api/game-chat.mjs';
import {aFacts} from '../supabase/functions/experiment-api/a-guidance.mjs';
const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('journal append-only permissions and server counters independent of snapshot',async()=>{
 const db=new PGlite();
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create table public.alien_zoo_sessions(pid uuid primary key);create table public.study2_quotas(quota_key text primary key,used integer);grant select on study2_quotas to service_role;insert into study2_quotas values('alien-zoo-minute:sample:123:2026-12-20',3),('alien-zoo-minute:sample:124:2026-12-20',7);");
  await db.exec(read('supabase/migrations/202612200001_alien_evidence.sql'));
  for(const role of ['anon','authenticated']){
   await db.exec('set role '+role);
   for(const table of ['alien_zoo_request_counts','alien_zoo_evidence'])await assert.rejects(db.query('select * from '+table),/permission denied/);
   await db.exec('reset role');
  }
  await db.exec("insert into public.alien_zoo_sessions values('00000000-0000-4000-8000-000000000001');set role service_role");
  assert.equal(Number((await db.query('select requests from public.alien_zoo_request_counts')).rows[0].requests),10);
  for(const value of [1,2])await db.query("insert into public.alien_zoo_evidence(pid,kind,key,payload) values ('00000000-0000-4000-8000-000000000001','event','1',$1::jsonb) on conflict(pid,kind,key) do nothing",[String(value)]);
  assert.equal((await db.query('select payload from public.alien_zoo_evidence')).rows[0].payload,1);
 }finally{await db.close();}
});
test('consent-bound participant attribution and both AI directions independently archived before return',async()=>{
 const sid=crypto.randomUUID(),turn_id=crypto.randomUUID();
 for(const mode of ['augmentation','delegation']){
  const writes=[];let fails=false;
  const router=createGameChatRouter({ready:async()=>true,capabilities:{verify:async()=>({mode,sid})},store:{quota:async()=>true,canArchive:async(pid,token,m)=>pid===sid&&token==='right'&&m===mode,archive:async(...a)=>writes.push(a)},ai:async()=>{if(fails)throw Object.assign(Error('unavailable'),{status:502});return {text:'已收到',recipe:[1,1,2,2,1],usage:{input:200}}}});
  const send=token=>router(new Request('https://test/game/chat',{method:'POST',headers:{'X-Participant-Token':token},body:JSON.stringify({session_id:sid,turn_id,mode,round:1,recipe:[0,0,0,0,0],history:[],messages:[{role:'user',content:'如何判断？'}]})}),'/game/chat',{});
  assert.equal((await send('wrong')).status,403);assert.equal(writes.length,0);
  const res=await send('right');assert.equal(res.status,200);assert.deepEqual(writes.map(w=>w[2]),['request','reply']);
  assert.equal(writes[0][1],turn_id);assert.equal(writes[1][3].text,'已收到');assert.equal(!!(await res.json()).recipe,mode==='delegation');
  fails=true;assert.equal((await send('right')).status,502);assert.equal(writes.at(-1)[2],'failure');
 }
});
test('snapshot loss, message rewrites and incomplete completion fail closed',()=>{
 const a={events:[{type:'ai_requested'}],chatHistory:[{id:'x',status:'pending',content:'原始问题'}]},b=structuredClone(a);
 b.chatHistory[0].status='sent';protectHistory(a,b);
 assert.throws(()=>protectHistory(b,a));assert.throws(()=>protectHistory(a,{...b,events:[]}));
 b.chatHistory[0].content='修改';assert.throws(()=>protectHistory(a,b));
 assert.throws(()=>verifyFinal(a));
});
test('on demand facts distinguish actual levels and preserve previous verified recommendation',()=>{
 const input={recipe:[0,6,2,4,0],messages:[{role:'assistant',content:JSON.stringify({recipe:[0,4,1,3,0]})}]};
 assert.equal(aFacts({...input,difficulty:'advanced'}).draft_delta,-3);
 assert.equal(aFacts({...input,difficulty:'basic'}).draft_delta,-2);
 assert.deepEqual(aFacts(input).previous_suggestion,[0,4,1,3,0]);
});
test('owner-only balance and evidence, paging, discrepancy warning, conversation and three ZIP scopes',async()=>{
 const f=cloudFixture();f.store.balance=async()=>({model:'fixture',available:true,balances:[{currency:'CNY',total:'1.23'}]});
 assert.equal((await f.req('/research/balance',null)).status,401);
 f.setMember(false);assert.equal((await f.req('/research/balance',null,'','owner')).status,403);f.setMember(true);
 for(let i=1;i<=17;i++){
  const pid=String(i).padStart(8,'0')+'-ccca-4aaa-8aaa-aaaaaaaaaaaa';
  f.rows.set(pid,{pid,group_name:i===1?'A':'B',status:'in_progress',record:{...(i===17?{test_label:'cloud-deployment-verification-1'}:{}),events:[],rounds:[],chatHistory:i===1?[{id:'x',role:'user',round:1,content:'<b>提问</b>'}]:[]}});
 }
 f.store.decorate=async rows=>{for(const r of rows)r.request_count=r.group_name==='A'?10:0;};
 const b=browser('researcher',async(url,init={})=>String(url).includes('/token?')?new Response('{"access_token":"owner"}'):f.handler(new Request(url,init)),{cloud:true});
 try{
 const el=id=>b.document.getElementById(id);
 el('loginForm').dispatchEvent(new b.w.Event('submit',{cancelable:true}));
 await settle(()=>el('rows').children.length===16);
 el('lookup').value='00000001';el('lookup').dispatchEvent(new b.w.Event('input'));
 assert.equal(el('rows').children.length,1);
 el('rows').querySelector('button').click();
 assert.match(el('profileBody').textContent,/服务器请求 10 次/);
 el('tabs').children[1].click();assert.match(el('profileBody').textContent,/<b>提问/);assert.equal(el('profileBody').querySelector('b'),null);
 el('single').click();await settle(()=>b.captures.length===1);
 el('closeProfile').click();el('bundle').click();await settle(()=>b.captures.length===2);
 el('subset').click();await settle(()=>b.captures.length===3);
 for(const [i,count] of [1,16,1].entries()){
  const file=await new Promise(resolve=>{const reader=new b.w.FileReader();reader.onload=()=>resolve(Buffer.from(reader.result));reader.readAsArrayBuffer(b.captures[i]);});
  assert.equal(file.readUInt32LE(0),0x04034b50);
  const start=30+file.readUInt16LE(26);
  assert.equal(JSON.parse(file.subarray(start,start+file.readUInt32LE(18))).records.length,count);
  assert.match(file.toString(),/messages.csv/);
  if(process.env.CHECK_FIXTURE_ZIP&&i===1)fs.writeFileSync(process.env.CHECK_FIXTURE_ZIP,file);
 }
 el('checkBalance').click();await settle(()=>el('balance').textContent.includes('1.23'));
 el('logout').click();assert.equal(el('balance').textContent,'');assert.equal(el('detail').textContent,'');assert.ok(el('bundle').disabled);
 assert.deepEqual(b.errors,[]);
 }finally{b.close();}
});
test('server confirms the exact question, reply, round and recipe; mismatches not silently accepted',async()=>{
 const {confirmTurns}=await import('../supabase/functions/alien-data/handler.mjs');
 const record={chatHistory:[{id:'a',role:'user',round:1,content:'A'},{requestId:'a',role:'assistant',round:1,content:'B',recipe:[1,2,3,4,5]}]};
 const log=[{kind:'request',key:'a',payload:{text:'A',round:1}},{kind:'reply',key:'a',payload:{text:'B',round:1,recipe:[1,2,3,4,5]}}];
 confirmTurns(record,log);
 assert.throws(()=>confirmTurns(record,[]));
 log[1].payload.recipe[1]=3;assert.throws(()=>confirmTurns(record,log));
});
