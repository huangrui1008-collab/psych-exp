import test from 'node:test';import assert from 'node:assert/strict';import {browser,enterGame,tick} from './helpers.mjs';
const root='https://huangrui1008-collab.github.io/psych-exp/';
const read=(b,g)=>JSON.parse(b.w.localStorage.getItem('az-flow-v1-session-'+g));
const noAI=async()=>{throw Error('Number selection must not call AI');};
const pointer=(b,target,type,properties)=>{const e=new b.w.Event(type,{bubbles:true});for(const[k,v]of Object.entries(properties))Object.defineProperty(e,k,{value:v});target.dispatchEvent(e);};
test('both groups have the same 0-6 on-page wheel at phone, tablet and desktop sizes; touch scrolling and refresh preserve choices without moving the page',()=>{
 for(const g of ['A','B'])for(const device of [{width:390,hover:'none',pointer:'coarse'},{width:1280,hover:'none',pointer:'coarse'},{width:1280,hover:'hover',pointer:'fine'}]){
  const b=browser('index',noAI,{url:root+'?group='+g,mediaMatch:device});try{enterGame(b);assert.equal(b.document.querySelectorAll('.quantity-wheel').length,5);assert.equal(b.document.querySelectorAll('.quantity-wheel-number').length,35);const wheel=b.document.getElementById('qw0'),card=b.document.querySelector('.recipe-card'),chat=b.document.getElementById('chatInput');let pageJumps=0;b.w.scrollTo=()=>pageJumps++;
   wheel.dispatchEvent(new b.w.Event('scroll'));if(g==='B')assert.equal(read(b,g).recipeSelection.selected[0],false);
   wheel.dispatchEvent(new b.w.Event('touchstart'));wheel.scrollTop=4*44;wheel.dispatchEvent(new b.w.Event('scroll'));assert.equal(read(b,g).draft[0],4);assert.equal(b.document.getElementById('p0').value,'4');assert.equal(wheel.getAttribute('aria-activedescendant'),'qw0-n4');assert.equal(b.document.getElementById('qw0-n4').getAttribute('aria-selected'),'true');assert.equal(b.document.querySelector('.recipe-card'),card);assert.equal(b.document.getElementById('chatInput'),chat);assert.equal(pageJumps,0);assert.equal(b.document.querySelector('[data-do=feed]').disabled,true);
   const local=Object.fromEntries(Object.entries(b.w.localStorage)),restored=browser('index',noAI,{url:root+'?group='+g,mediaMatch:device,local});try{assert.equal(restored.document.getElementById('qw0').scrollTop,4*44);assert.equal(read(restored,g).draft[0],4);assert.deepEqual(restored.errors,[]);}finally{restored.close();}assert.deepEqual(b.errors,[]);
  }finally{b.close();}
 }
});
test('computer mouse wheel, clicking and keyboard select exact bounded values; native select remains synchronized and explicit zero remains distinguishable',()=>{
 const b=browser('index',noAI,{url:root+'?group=B'});try{enterGame(b);const wheel=b.document.getElementById('qw0');b.document.getElementById('qw0-n0').click();assert.equal(read(b,'B').recipeSelection.selected[0],true);
  const event=new b.w.WheelEvent('wheel',{deltaY:120,bubbles:true,cancelable:true});wheel.dispatchEvent(event);assert.equal(event.defaultPrevented,true);assert.equal(read(b,'B').draft[0],1);assert.equal(wheel.scrollTop,44);
  for(let i=0;i<10;i++)wheel.dispatchEvent(new b.w.WheelEvent('wheel',{deltaY:120,cancelable:true}));
  assert.equal(read(b,'B').draft[0],1);assert.equal(wheel.scrollTop,44);
  for(let i=1;i<=6;i++){
   const notch=new b.w.WheelEvent('wheel',{deltaMode:1,deltaY:1,cancelable:true});
   Object.defineProperty(notch,'timeStamp',{value:event.timeStamp+200*i});wheel.dispatchEvent(notch);
  }
  assert.equal(read(b,'B').draft[0],6);assert.equal(wheel.scrollTop,264);
  const ctrl=new b.w.WheelEvent('wheel',{deltaY:-100,ctrlKey:true,cancelable:true});wheel.dispatchEvent(ctrl);assert.equal(ctrl.defaultPrevented,false);assert.equal(read(b,'B').draft[0],6);
  for(const [key,n]of [['Home',0],['End',6],['ArrowUp',5],['ArrowDown',6]]){wheel.dispatchEvent(new b.w.KeyboardEvent('keydown',{key,cancelable:true}));assert.equal(read(b,'B').draft[0],n);}
  const select=b.document.getElementById('p0');select.value='3';select.dispatchEvent(new b.w.Event('change',{bubbles:true}));assert.equal(wheel.scrollTop,132);b.document.getElementById('qw0-n2').click();assert.equal(select.value,'2');assert.equal(read(b,'B').draft[0],2);assert.deepEqual(b.errors,[]);
 }finally{b.close();}
});
test('mouse drag scrolls and snaps, while ordinary clicks are never captured before dragging starts',async()=>{
 const b=browser('index',noAI,{url:root+'?group=A'});try{enterGame(b);const wheel=b.document.getElementById('qw0');let captures=0;wheel.setPointerCapture=()=>captures++;
  pointer(b,wheel,'pointerdown',{pointerType:'mouse',pointerId:1,clientY:200});assert.equal(captures,0);pointer(b,wheel,'pointermove',{pointerId:1,clientY:24});assert.equal(captures,1);pointer(b,wheel,'pointerup',{pointerId:1});assert.equal(read(b,'A').draft[0],4);assert.equal(wheel.scrollTop,176);
  await tick();b.document.getElementById('qw0-n6').click();assert.equal(read(b,'A').draft[0],6);assert.equal(wheel.scrollTop,264);assert.deepEqual(b.errors,[]);
 }finally{b.close();}
});
test('one trackpad flick is one logged change even with a long tail, and reversing or pausing allows correction',()=>{
 for(const g of ['A','B']){
  const b=browser('index',noAI,{url:root+'?group='+g});try{
   enterGame(b);
   const wheel=b.document.getElementById('qw3');
   const move=(time,deltaY)=>{
    const event=new b.w.WheelEvent('wheel',{deltaY,cancelable:true});
    Object.defineProperty(event,'timeStamp',{value:time});
    wheel.dispatchEvent(event);
   };
   move(0,1);move(16,4);assert.equal(read(b,g).draft[3],0);
   if(g==='B')assert.equal(read(b,g).recipeSelection.selected[3],false);
   move(32,8);
   for(let i=3;i<=30;i++)move(16*i,31-i);
   assert.equal(read(b,g).draft[3],1);
   move(620,80);assert.equal(read(b,g).draft[3],2);
   move(650,-30);assert.equal(read(b,g).draft[3],1);
   assert.deepEqual(read(b,g).events.filter(e=>e.type==='recipe_input').map(e=>e.value),[1,2,1]);
   assert.deepEqual(b.errors,[]);
  }finally{b.close();}
 }
});
