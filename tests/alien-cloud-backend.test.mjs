import vm from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {PGlite} from '@electric-sql/pglite';
import {createAlienDataHandler} from '../supabase/functions/alien-data/handler.mjs';
import {STUDY2_SCALES} from '../supabase/functions/_shared/alien-scales.mjs';
import {recipeOutcome} from '../supabase/functions/experiment-api/game-plans.mjs';
import {cloudFixture,cloudRecord} from './cloud-helpers.mjs';
test('new cloud sessions receive server random or fixed A/B; only their secret can write; participants cannot read any rows',async()=>{
 const f=cloudFixture();const a=crypto.randomUUID(),b=crypto.randomUUID();
 const random=await f.req('/start',{pid:a,entry_mode:'random'},'a'.repeat(64));assert.equal(random.status,200);assert.equal((await random.json()).group,'B');
 assert.equal((await f.req('/start',{pid:b,entry_mode:'fixed',group:'A'},'b'.repeat(64))).status,200);
 assert.equal((await f.req('/start',{pid:a,entry_mode:'fixed',group:'A'},'b'.repeat(64))).status,403);
 const r=cloudRecord(b,'A');assert.equal((await f.req('/save',{pid:b,seq:1,record:r},'a'.repeat(64))).status,403);
 assert.equal((await f.req('/save',{pid:b,seq:1,record:r},'b'.repeat(64))).status,200);
 for(const path of ['/research/records','/research/schema'])assert.equal((await f.req(path,null,'b'.repeat(64))).status,401);
 assert.equal(f.reads,0);assert.equal((await f.req('/save',null,'b'.repeat(64))).status,404);
});
test('partial drafts, full A/B rounds and source answers persist; saves are idempotent, immutable after completion and never masquerade as formal consent',async()=>{
 for(const group of ['A','B']){const f=cloudFixture(),pid=crypto.randomUUID(),token='c'.repeat(64);await f.req('/start',{pid,entry_mode:'fixed',group},token);
  const r=cloudRecord(pid,group);r.flow_steps.ai_literacy.draft={q1:7};assert.equal((await f.req('/save',{pid,seq:1,record:r},token)).status,200);assert.deepEqual(f.rows.get(pid).record.flow_steps.ai_literacy.draft,{q1:7});
  assert.equal((await f.req('/save',{pid,seq:1,record:r},token)).status,200);
  assert.equal((await f.req('/save',{pid,seq:1,record:{...r,pack:30}},token)).status,400);
  const done=cloudRecord(pid,group,true);done.ownership_target={kind:'all_executed_recipes',participant_id:pid,mode:done.mode,source:'rounds.x',round_ids:done.rounds.map(r=>r.id)};
  assert.equal((await f.req('/save',{pid,seq:2,record:done},token)).status,200);const row=structuredClone(f.rows.get(pid));assert.equal(row.status,'finished_with_placeholders');assert.equal(row.record.consent.obtained,false);assert.deepEqual(row.record.rounds,done.rounds);assert.deepEqual(row.record.flow_steps.agency.responses,done.flow_steps.agency.responses);
  assert.equal((await f.req('/save',{pid,seq:2,record:done},token)).status,200);
  assert.equal((await f.req('/save',{pid,seq:3,record:r},token)).status,409);assert.deepEqual(f.rows.get(pid),row);
 }
});
test('owner reads and schema require verified current identity plus membership; no credentials in exports; pagination includes all 205 participants',async()=>{
 const f=cloudFixture();for(let i=0;i<205;i++)await f.req('/start',{pid:crypto.randomUUID(),entry_mode:'fixed',group:i%2?'A':'B'},'d'.repeat(64));
 for(const u of [null,{id:'owner',email:'other@example.com',email_confirmed_at:'2026-12-08'},{id:'owner',email:'huangrui1008@gmail.com'}]){f.setUser(u);assert.ok([401,403].includes((await f.req('/research/records',null,'','owner')).status));}
 f.setUser({id:'owner',email:'huangrui1008@gmail.com',email_confirmed_at:'2026-12-08'});f.setMember(false);assert.equal((await f.req('/research/schema',null,'','owner')).status,403);f.setMember(true);
 const p=await (await f.req('/research/records',null,'','owner')).json();assert.equal(p.rows.length,200);assert.equal(p.has_more,true);assert.equal(JSON.stringify(p).includes('token_hash'),false);assert.equal(JSON.stringify(p).includes('snapshot_hash'),false);
 const q=await (await f.req('/research/records?offset=200&before='+encodeURIComponent(p.before),null,'','owner')).json();assert.equal(q.rows.length,5);assert.equal(q.has_more,false);assert.equal(new Set([...p.rows,...q.rows].map(r=>r.pid)).size,205);
 assert.equal((await f.req('/research/records?offset=-1',null,'','owner')).status,400);
});
test('forged groups, results, out-of-range questionnaires and overwritten submitted answers are rejected; stale snapshots cannot claim save success',async()=>{
 const f=cloudFixture(),pid=crypto.randomUUID(),t='e'.repeat(64);await f.req('/start',{pid,entry_mode:'fixed',group:'B'},t);const r=cloudRecord(pid);
 for(const altered of [{...r,mode:'delegation'},{...r,pack:999},{...r,flow_steps:{...r.flow_steps,ai_literacy:{draft:{q1:8}}}}])assert.equal((await f.req('/save',{pid,seq:1,record:altered},t)).status,400);
 r.flow_steps.ai_literacy.responses=Object.fromEntries(STUDY2_SCALES.scales.ai_literacy.questions.map(q=>[q.id,7]));assert.equal((await f.req('/save',{pid,seq:2,record:r},t)).status,200);
 const changed=structuredClone(r);changed.flow_steps.ai_literacy.responses.q1=1;assert.equal((await f.req('/save',{pid,seq:3,record:changed},t)).status,409);
 assert.equal((await f.req('/save',{pid,seq:1,record:r},t)).status,409);
 r.stage='exited';assert.equal((await f.req('/save',{pid,seq:3,record:r},t)).status,200);assert.equal(f.rows.get(pid).status,'exited');r.stage='ai_literacy';assert.equal((await f.req('/save',{pid,seq:4,record:r},t)).status,200);assert.equal(f.rows.get(pid).status,'in_progress');
});
test('additive cloud migration is repeatable, preserves existing rows, revokes table/column/RPC browser access, and readiness fails closed',async()=>{
 const db=new PGlite();try{await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create table experiment_data(pid int,essay text);insert into experiment_data values(1,'历史数据');");const sql=fs.readFileSync(new URL('../supabase/migrations/202612080001_alien_cloud.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);assert.equal((await db.query('select essay from experiment_data')).rows[0].essay,'历史数据');assert.equal((await db.query('select alien_zoo_backend_ready() as ready')).rows[0].ready,true);
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);for(const query of ['select * from alien_zoo_sessions','select token_hash from alien_zoo_sessions','select alien_zoo_field_schema()','select alien_zoo_backend_ready()'])await assert.rejects(db.query(query),/permission denied/);await db.exec('reset role');}
 await db.exec('grant select(record) on alien_zoo_sessions to anon');assert.equal((await db.query('select alien_zoo_backend_ready() as ready')).rows[0].ready,false);await db.exec(sql);assert.equal((await db.query('select alien_zoo_backend_ready() as ready')).rows[0].ready,true);
 }finally{await db.close();}
});

test('backend scale schema is exactly the currently served finalized questionnaire schema',()=>{const browserSchema=JSON.parse(vm.runInNewContext(fs.readFileSync(new URL('../study2-scales.js',import.meta.url),'utf8')+';JSON.stringify(STUDY2_SCALES)'));assert.deepEqual(STUDY2_SCALES,browserSchema);});

test('historical finished placeholder records can be uploaded as existing-browser data without invented answers or formal completion',async()=>{
 const f=cloudFixture(),pid=crypto.randomUUID(),token='9'.repeat(64);const r=cloudRecord(pid,'B',true);for(const step of Object.values(r.flow_steps)){step.placeholder=true;step.responses=null;delete step.source_version;}
 await f.req('/start',{pid,entry_mode:'fixed',group:'B',existing:true},token);assert.equal((await f.req('/save',{pid,seq:1,record:r},token)).status,200);assert.equal(f.rows.get(pid).status,'finished_with_placeholders');assert.equal(f.rows.get(pid).record.flow_steps.agency.responses,null);assert.equal(f.rows.get(pid).record_origin,'existing_browser');
 const next=crypto.randomUUID();await f.req('/start',{pid:next,entry_mode:'fixed',group:'B'},token);const forged={...r,id:next};assert.equal((await f.req('/save',{pid:next,seq:1,record:forged},token)).status,400);
});

test('completion acknowledgment can be recovered after response loss without overwriting final data',async()=>{
 const f=cloudFixture(),pid=crypto.randomUUID(),token='8'.repeat(64);await f.req('/start',{pid,entry_mode:'fixed',group:'A'},token);const record=cloudRecord(pid,'A',true);await f.req('/save',{pid,seq:1,record},token);const before=structuredClone(f.rows.get(pid).record);const response=await f.req('/save',{pid,seq:2,record},token);assert.equal(response.status,200);assert.equal((await response.json()).saved,true);assert.deepEqual(f.rows.get(pid).record,before);assert.equal(f.rows.get(pid).client_seq,2);
});
