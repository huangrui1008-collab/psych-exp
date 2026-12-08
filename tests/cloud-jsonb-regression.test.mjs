import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {cloudFixture,cloudRecord} from './cloud-helpers.mjs';
import {acceptedConsent} from './helpers.mjs';

test('PostgreSQL jsonb field order never makes unchanged feeding records or submitted answers look rewritten',async()=>{
 const db=new PGlite();const f=cloudFixture(),pid=crypto.randomUUID(),token='b'.repeat(64);
 const get=f.store.get;
 f.store.get=async id=>{const row=await get(id);if(row)row.record=(await db.query('select $1::jsonb as record',[JSON.stringify(row.record)])).rows[0].record;return row;};
 try{
  await f.req('/start',{pid,entry_mode:'fixed',group:'B'},token);
  const r=cloudRecord(pid,'B',true);r.stage='self_assessment';r.flow_current='self_assessment';r.consent=acceptedConsent();r.flow_steps.ai_literacy.responses=Object.fromEntries(Object.entries(r.flow_steps.ai_literacy.responses).reverse());
  let response=await f.req('/save',{pid,seq:1,record:r},token);assert.equal(response.status,200);
  const stored=await f.store.get(pid);assert.notEqual(JSON.stringify(stored.record.rounds[0]),JSON.stringify(r.rounds[0]));
  r.events.push({type:'page_view',stage:'self_assessment'});
  response=await f.req('/save',{pid,seq:2,record:r},token);assert.equal(response.status,200,await response.text());
  const unchanged=structuredClone(f.rows.get(pid).record);
  // Actually changed historical food quantities remain forbidden even if resulting outcome is identical.
  const changed=structuredClone(r);changed.rounds[0].x[0]=changed.rounds[0].x[0]===0?1:0;
  assert.equal((await f.req('/save',{pid,seq:3,record:changed},token)).status,409);
  const answers=structuredClone(r);answers.flow_steps.ai_literacy.responses.q1=2;
  assert.equal((await f.req('/save',{pid,seq:3,record:answers},token)).status,409);
  assert.deepEqual(f.rows.get(pid).record,unchanged);
 }finally{await db.close();}
});
