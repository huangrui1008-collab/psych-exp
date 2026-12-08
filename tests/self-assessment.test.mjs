import test from 'node:test';import assert from 'node:assert/strict';
import {browser,acceptedConsent} from './helpers.mjs';
import {cloudRecord,cloudFixture} from './cloud-helpers.mjs';
import {STUDY2_CONSENT_MATERIALS} from '../supabase/functions/_shared/consent-material.mjs';
const key=g=>'az-flow-v1-session-'+g;
const read=(b,g)=>JSON.parse(b.w.localStorage.getItem(key(g)));
function state(g){const r=cloudRecord(crypto.randomUUID(),g,true);r.stage='self_assessment';r.flow_current='self_assessment';r.flow_status='in_progress';r.consent=acceptedConsent();return r;}
const open=(r,g)=>browser('index',async()=>{throw Error('No AI expected')},{url:'https://huangrui1008-collab.github.io/psych-exp/?group='+g,local:{[key(g)]:JSON.stringify(r)}});
function submit(b){b.document.getElementById('selfEstimateForm').dispatchEvent(new b.w.Event('submit',{bubbles:true,cancelable:true}));}
test('both groups use the original four bands, require an answer, restore drafts and link the response without changing tests or recipes',()=>{
 for(const g of ['A','B']){const r=state(g),b=open(r,g);let local;
  try{assert.equal(b.document.getElementById('selfEstimateHeading').textContent,'你觉得自己刚才能答对几道题？');assert.deepEqual([...b.document.querySelectorAll('#selfEstimateForm input')].map(x=>x.value),['0-2题','3-5题','6-8题','9-10题']);assert.equal(b.document.querySelector('input:checked'),null);assert.doesNotMatch(b.document.getElementById('app').textContent,/占位|食谱判断 \d|植物判断 \d|规律判断 \d/);submit(b);assert.equal(read(b,g).stage,'self_assessment');assert.match(b.document.getElementById('selfEstimateError').textContent,/请选择/);
   const radio=b.document.querySelector('[value="3-5题"]');radio.checked=true;radio.dispatchEvent(new b.w.Event('change',{bubbles:true}));assert.equal(read(b,g).self_estimate,undefined);local=Object.fromEntries(Object.entries(b.w.localStorage));assert.deepEqual(b.errors,[]);
  }finally{b.close();}
  const resumed=browser('index',async()=>{throw Error('No request')},{url:'https://huangrui1008-collab.github.io/psych-exp/?group='+g,local});try{assert.equal(resumed.document.querySelector('[value="3-5题"]').checked,true);submit(resumed);const saved=read(resumed,g);assert.equal(saved.stage,'manipulation_check');assert.equal(saved.self_estimate,'3-5题');assert.deepEqual(saved.flow_steps.self_assessment.responses,{q1:'3-5题'});assert.equal(saved.flow_steps.self_assessment.score,null);assert.equal(saved.flow_steps.self_assessment.placeholder,false);assert.equal(saved.flow_steps.self_assessment.status,'completed');assert.deepEqual(saved.rounds,r.rounds);assert.deepEqual(saved.tests,r.tests);assert.equal(saved.id,r.id);assert.deepEqual(resumed.errors,[]);}finally{resumed.close();}
 }
});
test('previous v1 consent remains valid and unchanged on browser resume and on the server',async()=>{
 const m=STUDY2_CONSENT_MATERIALS['study2-consent-20261208-v1'];const r=state('A');r.consent={...acceptedConsent(),material_version:m.version,text_sha256:m.text_sha256};
 const b=open(r,'A');try{assert.ok(b.document.getElementById('selfEstimateForm'));assert.equal(b.document.getElementById('consentCard'),null);assert.equal(b.w.localStorage.getItem(key('A')),JSON.stringify(r));}finally{b.close();}
 const f=cloudFixture(),token='c'.repeat(64);await f.req('/start',{pid:r.id,entry_mode:'fixed',group:'A'},token);assert.equal((await f.req('/save',{pid:r.id,seq:1,record:r},token)).status,200);assert.equal(f.rows.get(r.id).record.consent.material_version,m.version);
 const bad={...r,consent:{obtained:true,decision:'agreed',material_version:'toString',accepted_at:r.consent.accepted_at}};assert.equal((await f.req('/save',{pid:r.id,seq:2,record:bad},token)).status,400);
});
test('backend validates the four-band answer and export retains its association',async()=>{
 const f=cloudFixture(),token='d'.repeat(64),r=state('B');await f.req('/start',{pid:r.id,entry_mode:'fixed',group:'B'},token);
 r.stage='done';r.flow_current='learning_gain';r.flow_steps.consent.placeholder=false;r.flow_steps.self_assessment={placeholder:false,source_version:'self-estimate-four-bands-v1',responses:{q1:'9-10题'},draft:{q1:'9-10题'},score:null};r.self_estimate='9-10题';
 assert.equal((await f.req('/save',{pid:r.id,seq:1,record:{...r,self_estimate:'0-2题'}},token)).status,400);assert.equal((await f.req('/save',{pid:r.id,seq:1,record:r},token)).status,200);assert.equal(f.rows.get(r.id).status,'completed');
 const payload=await(await f.req('/research/records',null,'','owner')).json();assert.equal(payload.rows[0].record.self_estimate,'9-10题');assert.deepEqual(payload.rows[0].record.flow_steps.self_assessment.responses,{q1:'9-10题'});
});
