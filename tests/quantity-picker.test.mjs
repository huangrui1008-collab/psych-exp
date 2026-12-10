import test from 'node:test';import assert from 'node:assert/strict';
import {browser,enterGame} from './helpers.mjs';
const base='https://huangrui1008-collab.github.io/psych-exp/';
const noNetwork=async()=>{throw Error('Changing a quantity must not call AI');};
const state=(b,g)=>JSON.parse(b.w.localStorage.getItem('az-flow-v1-session-'+g));
test('A/B quantity controls offer 0 through 6 directly on desktop/tablet/phone, without a typing field, keyboard-clear step or page jump',()=>{
 for(const g of ['A','B'])for(const device of [{width:390,hover:'none',pointer:'coarse'},{width:1280,hover:'none',pointer:'coarse'},{width:1280,hover:'hover',pointer:'fine'}]){
  const b=browser('index',noNetwork,{url:base+'?group='+g,mediaMatch:device});try{enterGame(b);const card=b.document.querySelector('.recipe-card'),chat=b.document.getElementById('chatInput');let jumps=0;b.w.scrollTo=()=>jumps++;
   assert.equal(card.querySelectorAll('input[type=number],input[type=text]').length,0);assert.equal(card.querySelectorAll('select').length,5);
   for(let i=0;i<5;i++){const select=b.document.getElementById('p'+i);assert.equal(select.tagName,'SELECT');assert.deepEqual([...select.options].filter(x=>!x.disabled).map(x=>x.value),['0','1','2','3','4','5','6']);assert.ok(select.getAttribute('aria-label'));select.value=String(i+1);select.dispatchEvent(new b.w.Event('change',{bubbles:true}));}
   assert.deepEqual(state(b,g).draft,[1,2,3,4,5]);assert.equal(b.document.querySelector('.recipe-card'),card);assert.equal(b.document.getElementById('chatInput'),chat);assert.equal(jumps,0);assert.equal(b.document.querySelector('[data-do=feed]').disabled,true);assert.deepEqual(b.errors,[]);
   const local=Object.fromEntries(Object.entries(b.w.localStorage));const resumed=browser('index',noNetwork,{url:base+'?group='+g,local,mediaMatch:device});try{assert.deepEqual([...resumed.document.querySelectorAll('.plant select')].map(x=>Number(x.value)),[1,2,3,4,5]);assert.deepEqual(state(resumed,g).draft,[1,2,3,4,5]);assert.deepEqual(resumed.errors,[]);}finally{resumed.close();}
  }finally{b.close();}
 }
});
test('B distinguishes choosing zero from the untouched default and deduplicates select input/change events',()=>{
 const b=browser('index',noNetwork,{url:base+'?group=B'});try{enterGame(b);const select=b.document.getElementById('p0');assert.equal(select.selectedOptions[0].textContent,'0');assert.equal(state(b,'B').draft[0],0);assert.equal(state(b,'B').recipeSelection.selected[0],false);
  const before=state(b,'B').events.filter(e=>e.type==='recipe_input').length;select.value='0';select.dispatchEvent(new b.w.Event('input',{bubbles:true}));select.dispatchEvent(new b.w.Event('change',{bubbles:true}));assert.equal(state(b,'B').recipeSelection.selected[0],true);assert.equal(state(b,'B').draft[0],0);assert.equal(state(b,'B').events.filter(e=>e.type==='recipe_input').length,before+1);
  select.value='6';select.dispatchEvent(new b.w.Event('change',{bubbles:true}));assert.equal(state(b,'B').draft[0],6);assert.equal(state(b,'B').events.filter(e=>e.type==='recipe_input').length,before+2);assert.deepEqual(b.errors,[]);
 }finally{b.close();}
});
