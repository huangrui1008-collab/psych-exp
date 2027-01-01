import test from 'node:test';
import assert from 'node:assert/strict';
import {browser,settle,fillStudyForm,fetchHandler} from './helpers.mjs';
import {cloudFixture} from './cloud-helpers.mjs';
import {createGameChatRouter,createGameCapabilities} from '../supabase/functions/experiment-api/game-chat.mjs';
import {validateSnapshot} from '../supabase/functions/alien-data/handler.mjs';
import {phases} from '../scripts/stage-coach.mjs';
const study=globalThis.AlienStudy;
test('rounds 4 and 10 included; unsuccessful requests do not count as deliberate skips',()=>{
 assert.deepEqual(study.phases,phases);
 const rows=Array.from({length:10},(_,i)=>({id:'R'+(i+1),aiConsulted:i>=3,selfDecidedWithoutReply:i<3}));
 for(const index of [3,9]){
  rows[index]={...rows[index],aiConsulted:false,aiRequested:true,selfDecidedWithoutReply:true};
  assert.equal(study.usage(rows).branch,'all');
  assert.deepEqual(study.usage(rows).unanswered,[index+1]);
  rows[index].aiRequested=false;
  assert.equal(study.usage(rows).branch,'some');
  rows[index].aiConsulted=true;
 }
});
for(const group of ['A','B'])test('random '+group+' production flow: archive, reload, survey, cloud validation and console export',async()=>{
 const f=cloudFixture({random:()=>group}),archive=[],errors=[];
 const store={quota:async()=>true,canArchive:async()=>true,archive:async(pid,key,kind,payload)=>archive.push({key,kind,payload})};
 f.store.turns=async()=>archive;
 const router=createGameChatRouter({ready:async()=>true,capabilities:createGameCapabilities('test'),store,
  ai:async input=>{assert.match(input.messages.at(-1).content,new RegExp('第'+input.round+'轮'));return {text:'测试反馈'};}});
 const fetcher=async(url,init)=>{
  const path=new URL(url).pathname;
  const r=path.includes('/game/')?await router(new Request(url,init),path.slice(path.indexOf('/game/')),{}):await fetchHandler(f.handler)(url,init);
  if(!r.ok)errors.push([path,await r.clone().text()]);
  return r;
 };
 const open=local=>browser('index',fetcher,{cloud:true,newRelease:true,local});
 let b=open();
 const el=q=>b.document.querySelector(q),click=id=>el('[data-do="'+id+'"]').click();
 const submit=id=>el('#'+id).dispatchEvent(new b.w.Event('submit',{bubbles:true,cancelable:true}));
 try{
  click('start');await settle(()=>el('#consentCard'));click('consent-agree');fillStudyForm(b);
  for(let n=1;n<=10;n++){
   if(group==='A'&&n===10)click('self-decide');
   else{
    el('#chatInput').value=group==='A'?'给我食谱':'我应该怎么做？';
    el('#chatInput').dispatchEvent(new b.w.Event('input',{bubbles:true}));
    submit('chatForm');await settle(()=>el('#aiAck')||errors.length);
    assert.deepEqual(errors,[]);
    el('#aiAck').click();
   }
   click('feed');click('next');
  }
  for(let i=0;i<3;i++){
   const form=el('#testForm');
   for(const name of new Set([...form.querySelectorAll('input[type=radio]')].map(x=>x.name)))form.querySelector('[name="'+name+'"]').checked=true;
   for(const select of form.querySelectorAll('select'))select.selectedIndex=1;
   submit('testForm');
  }
  el('#selfEstimateForm input').click();submit('selfEstimateForm');
  for(let i=0;i<5;i++)fillStudyForm(b);
  const branch=group==='A'?'some':'all',q=study.questions[branch],choice=Object.keys(q.options)[0];
  assert.equal(el('#consultationForm legend').textContent,q.title);
  el('#consultationForm input').click();el('[value=other]').click();
  const student=group==='A'?'yes':'no';
  assert.equal(el('[name=student_status]:checked'),null);
  submit('consultationForm');
  assert.ok(el('#consultationForm'));
  el('[name=student_status][value="'+student+'"]').click();
  el('textarea').value='补充理由';el('textarea').dispatchEvent(new b.w.Event('input'));
  const row=()=>[...f.rows.values()][0];
  await settle(()=>row().record?.flow_steps?.consultation?.draft?.other||errors.length);
  assert.deepEqual(errors,[]);
  await settle(()=>el("#cloudSaveStatus").textContent.includes("已自动保存到云端"));
  const local=Object.fromEntries(Object.entries(b.w.localStorage));b.close();b=open(local);
  assert.equal(el('textarea').value,'补充理由');
  assert.equal(b.document.querySelectorAll('#consultationForm input[type=checkbox]:checked').length,2);
  assert.equal(el('[name=student_status]:checked').value,student);
  submit('consultationForm');
  await settle(()=>row().status==='completed'||errors.length);
  assert.deepEqual(errors,[]);
  await settle(()=>el("#cloudSaveStatus").textContent.includes("本次数据已保存到云端"));
  const record=row().record;
  const completedLocal=Object.fromEntries(Object.entries(b.w.localStorage));b.close();b=open(completedLocal);
  assert.equal(el('[data-do=start]'),null);
  assert.match(el('#app').textContent,/本次任务已完成/);
  assert.equal(f.rows.size,1);
  assert.equal(record.is_test,false);
  assert.equal(record.flow_steps.consultation.branch,branch);
  assert.deepEqual(record.flow_steps.consultation.responses,{choices:[choice,'other'],other:'补充理由',student_status:student});
  for(const value of [undefined,null,'',false,'other']){
   const bad=structuredClone(record);
   bad.flow_steps.consultation.responses.student_status=value;
   assert.throws(()=>validateSnapshot(bad,row()),/在读大学生/);
  }
  const old=structuredClone(record);
  old.release=old.flow_steps.consultation.source_version='stage-survey-v1';
  delete old.flow_steps.consultation.responses.student_status;
  assert.equal(validateSnapshot(old,row()).is_test,false);
  for(const choices of [[],[choice,choice],Object.keys(q.options).slice(0,3),['invalid']]){
   const bad=structuredClone(record);bad.flow_steps.consultation.responses={choices,other:''};
   assert.throws(()=>validateSnapshot(bad,row()),/任务体验/);
  }
  const mis=structuredClone(record);mis.flow_steps.consultation.branch=group==='A'?'all':'some';
  assert.throws(()=>validateSnapshot(mis,row()),/咨询记录/);
  assert.deepEqual(b.errors,[]);
  const consolePage=browser('researcher',fetcher,{cloud:true,newRelease:true});
  try{
   const r={pid:record.id,group_name:group,data:record,source:'alien',status:'completed',evidence:[]};
   const fields=consolePage.w.consultationFields(record);
   assert.equal(consolePage.w.consultationFields(old).student_status,'');
   assert.equal(fields.student_status,student);
   assert.equal(fields.student_status_label,student==='yes'?'是':'否');
   assert.equal(fields.consultation_question,q.title);
   assert.equal(fields.consultation_reasons,q.options[choice]+'、其他');
   const files=consolePage.w.exportTables([r],'all');
   assert.match(files['participants.csv'],/补充理由/);
   assert.ok(files['answers.csv'].includes(q.title));
   assert.ok(files['participants.csv'].includes('"student_status"'));
   assert.ok(files['answers.csv'].includes(study.student.title));
   assert.ok(files['answers.csv'].includes('"'+student+'"'));
   assert.ok(!consolePage.w.exportTables([{...r,data:old}],'all')['answers.csv'].includes(study.student.title));
   await new Promise(resolve=>setTimeout(resolve,30));
   assert.deepEqual(consolePage.errors,[]);
  }finally{consolePage.close();}
 }finally{b.close();}
});
