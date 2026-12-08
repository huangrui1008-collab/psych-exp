import test from 'node:test';import assert from 'node:assert/strict';
import {browser,enterGame,tick} from './helpers.mjs';
const key=e=>'az-flow-v1-session-'+e;
function completed(e){const b=browser('index',async()=>{throw Error('No network expected')},{url:'https://huangrui1008-collab.github.io/psych-exp/'+(e==='random'?'':'?group='+e)});try{enterGame(b);const r=JSON.parse(b.w.localStorage.getItem(key(e)));r.stage='done';r.flow_current='learning_gain';r.flow_status='completed';r.tests={phase:'complete',answers:{},score:{prediction:1,relevance:2,rule:1,predictionKey:[1,-1,0,1]}};return r;}finally{b.close();}}
test('A/B/random completed records remain visible and exact after refresh, with no restart or final reset even for legacy trials',async()=>{
 for(const entry of ['A','B','random'])for(const status of ['completed','walkthrough_complete_with_placeholders']){
  const r=completed(entry);r.flow_status=status;const raw=JSON.stringify(r),local={[key(entry)]:raw};
  for(const manage of [false,true]){const params=new URLSearchParams();if(entry!=='random')params.set('group',entry);if(manage)params.set('manage','1');const url='https://huangrui1008-collab.github.io/psych-exp/?'+params;const b=browser('index',async()=>{throw Error('No new session allowed')},{url,local});try{
   assert.equal(b.w.localStorage.getItem(key(entry)),raw);assert.equal(b.document.querySelector('[data-do="restart-walkthrough"]'),null);assert.equal(b.document.querySelector('[data-do="reset"]'),null);assert.doesNotMatch(b.document.getElementById('app').textContent,/重新开始/);
   // Stale or injected controls cannot reach the removed restart action or reset a completed record.
   for(const action of ['restart-walkthrough','reset','start']){const button=b.document.createElement('button');button.dataset.do=action;b.document.getElementById('app').append(button);button.click();await tick();assert.equal(b.w.localStorage.getItem(key(entry)),raw);}
   assert.equal(Object.keys(b.w.localStorage).some(k=>k.startsWith('az-flow-v1-session-archive-')),false);assert.deepEqual(b.errors,[]);
  }finally{b.close();}}
 }
});
