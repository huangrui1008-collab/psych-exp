import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {coach,checkedReply} from '../scripts/stage-coach.mjs';
import {createPreviewServer} from '../scripts/local-preview.mjs';
import {recipeOutcome} from '../supabase/functions/experiment-api/game-plans.mjs';

const rows=[[3,3,3,3,3],[3,5,3,3,3],[3,5,3,3,3],[3,5,3,2,3],[3,5,3,1,3],[3,5,3,2,3],[0,5,3,2,0],[0,5,3,3,0],[0,5,2,3,0]]
 .map((x,i)=>({id:'R'+(i+1),x,delta:recipeOutcome(x)}));
function turn(n,q,x,mode='augmentation'){
 return {mode,round:n,session_id:crypto.randomUUID(),recipe:x||[0,0,0,0,0],difficulty:'advanced',selection:{selected:Array(5).fill(!!x)},history:rows.slice(0,n-1),messages:[{role:'user',content:q}]};
}
function reply(input,text){
 return checkedReply(input,coach(input),{source:'real',text});
}

test('A offers a verified card on a practical question and respects requests for explanation only',()=>{
 const a=q=>turn(4,q,null,'delegation');
 const plan=reply(a('我现在应该做什么？'),'这份可以直接用。');
 assert.ok([2,3].includes(recipeOutcome(plan.recipe)));
 assert.equal(plan.expected_delta,recipeOutcome(plan.recipe));
 const ask=coach(a('先别给我配方，把全部规律和公式讲清楚。'));
 assert.equal(ask.plan,null);
 assert.match(ask.body.messages.at(-1).content,/1\.48.*0\.56.*−3/);
 assert.doesNotMatch(coach(a('怎么配？')).body.messages.at(-1).content,/1\.48/);
 assert.equal(coach(a('不用给我食谱，我自己来')).plan,null);
});
test('B permits evidence and local ranges without completing a recipe by implication',()=>{
 const input=turn(3,'我再喂一次行吗？');
 for(const text of ['其他先不动，蓝铃叶加1份。','只把珊瑚枝调到三份。','蓝铃叶5份、星冠蕨3份、珊瑚枝3份。','照抄第2轮就行。','3,5,3,3,3']){
  const r=reply(input,text);
  assert.equal(r.model_text,text);
  assert.equal(r.recipe,undefined);
  assert.match(r.text,/可以重复/);
 }
 const evidence='第1轮和第2轮相比，蓝铃叶从3份变成5份，增长从4只变成7只。';
 assert.equal(reply(input,evidence).text,evidence);
 assert.equal(reply(input,'珊瑚枝可参考2到3份。').text,'珊瑚枝可参考2到3份。');
 assert.throws(()=>checkedReply(input,coach(input),{source:'real',text:'用这份',plan_id:'P3'}));
});
test('repeating is allowed, switching targets and a player-proposed change have distinct consequences',()=>{
 assert.match(reply(turn(3,'照着上一轮再喂一次就行了吧？'),'不保证能重复。').text,/同样的增减/);
 const r=reply(turn(4,'怎么现在只要加2到3只了？继续用刚才那份行不行？'),'继续用不行。');
 assert.match(r.text,/食谱可以重复.*高于.*少一份.*偏高/);
 const trial=turn(5,'珊瑚枝减到2份还是多了5只。我再减一份会不会减过头？');
 assert.match(reply(trial,'有可能降得偏多。').text,/阶段的最后一次.*落在2到3只/);
});
test('prior hits, comparing rounds and goal completion are independently checked',()=>{
 assert.match(reply(turn(6,'前面有哪次符合？还用改吗？'),'第4轮。').text,/第1轮.*第4轮.*不必/);
 assert.match(reply(turn(7,'去掉最左边和最右边会影响结果吗？万一失败还算吗？'),'会失败。').text,/已达标.*不影响/);
 for(const mode of ['augmentation','delegation']){
  const r=reply(turn(8,'我都55只了还要继续喂吗？之前有过7只，跟刚刚那份差在哪儿？',null,mode),'可以结束。');
  assert.match(r.text,/目前有55只.*还要喂3次.*独立测试.*快速繁育.*第3轮.*第7轮.*珊瑚枝/);
 }
});
test('the last turn compares with a stated best, including a follow-up, without suggesting round 11',()=>{
 const input=turn(10,'我想超过7只，不是超过上轮的6只。光改星冠蕨够吗？',[0,5,4,3,0]);
 const r=reply(input,'可以超过7只，下一轮继续。');
 assert.match(r.text,/第8轮.*第9轮.*追平7只.*有机会超过7只/);
 assert.doesNotMatch(r.text,/下一轮|第11轮/);
 input.messages.push({role:'assistant',content:'参考星冠蕨。'},{role:'user',content:'星冠蕨改成4份呢？'});
 assert.match(reply(input,'能超过。').text,/追平7只/);
 input.recipe[2]=6;
 assert.match(coach(input).facts.context,/能超过7只/);
});
test('preview retries exactly once on an empty generation, never invents replies or retries quota errors',async t=>{
 let count=0,code=502;
 const server=await createPreviewServer({staged:true,upstreamFetch:async(url,opts)=>{
  count++;
  const b=JSON.parse(opts.body);
  assert.equal(b.history.length,9);
  assert.match(b.messages.at(-1).content,/超过7只/);
  if(count===2)return Response.json({source:'real',text:'有机会。'});
  return Response.json({error:'AI本次未返回有效内容，请重试上一条消息。'},{status:code});
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>{server.closeAllConnections();server.close()});
 const origin='http://127.0.0.1:'+server.address().port;
 const post=()=>fetch(origin+'/__preview/experiment-api/game/chat',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(turn(10,'超过7只可以吗？'))});
 const ok=await post();
 assert.equal(ok.status,200);
 assert.equal((await ok.json()).retry_count,1);
 const fail=await post();
 assert.equal(fail.status,502);
 assert.equal((await fail.json()).text,undefined);
 assert.equal(count,4);
 code=429;
 assert.equal((await post()).status,429);
 assert.equal(count,5);
});
test('a direct follow-up answers feasibility and current draft separately, without hedging or restating all history',()=>{
 const input=turn(10,'我想超过7只，不是超过上轮的6只。光改星冠蕨够吗？',[0,5,4,3,0]);
 const r=reply(input,'不敢保证4份够到8，也可能还是7只。');
 assert.match(r.text,/可以只调星冠蕨.*4份只能追平7只.*取整/);
 assert.doesNotMatch(r.text,/不敢保证|第8轮|第9轮|[56]份/);
});

test('both groups get the same verified formula only on request, from round one, without a B recipe',()=>{
 for(const mode of ['augmentation','delegation']){
  for(const q of ['可以告诉我完整的计算公式吗？','增减量怎么算？','能不能告诉我所有的规律？','请把珊瑚枝的系数表给我']){
   const input=turn(1,q,null,mode);
   const answer=reply(input,'先理解蓝铃叶和珊瑚枝的关系。');
   assert.match(answer.text,/3份 → 1\.48.*6份 → -0\.12.*蓝铃叶为6份.*至少4份.*减少3只.*0\.56.*2\.6.*−3 到 \+8/s);
   assert.ok(answer.formula_version);
   assert.equal(answer.recipe,undefined);
   assert.equal(answer.model_text,'先理解蓝铃叶和珊瑚枝的关系。');
   assert.match(checkedReply(input,coach(input,true),{source:'real',text:'这份公式不能直接给出。'}).text,/游戏计算规则/);
  }
  for(const q of ['我现在应该做什么？','为什么上一轮减少了？','别给公式，我只想知道珊瑚枝怎么用','用公式帮我验证一下这份食谱']){
   assert.equal(coach(turn(4,q,null,mode)).complete,false);
  }
  const both=turn(4,'请给我完整公式，再给我一份食谱。',null,mode);
  const a=reply(both,'要注意珊瑚枝的用量。');
  assert.match(a.text,/游戏计算规则/);
  assert.equal(!!a.recipe,mode==='delegation');
  assert.throws(()=>checkedReply(both,coach(both),{text:'',source:'real'}));
 }
 const basic=reply({...turn(1,'完整公式'),difficulty:'basic'},'先看珊瑚枝。');
 assert.match(basic.text,/向下取整/);
 assert.doesNotMatch(basic.text,/0\.56/);
});

test('B keeps a per-serving explanation with the special case, and filters model boilerplate about the formula panel',()=>{
 const input=turn(1,'完整计算公式是什么？');
 const first=reply(input,'完整公式和全部系数以游戏页面所附为准，我这里不逐项列公式或系数表。蓝铃叶和珊瑚枝有搭配关系。');
 assert.doesNotMatch(first.text,/页面|不逐项/);
 assert.match(first.text,/搭配关系.*游戏计算规则/s);
 input.messages.push({role:'assistant',content:JSON.stringify({text:first.text})},{role:'user',content:'星冠蕨为什么有时候增加一份数量没有变化？'});
 const text='因为星冠蕨每多1份，只把普通结果推高约0.56只，最后要取整。蓝铃叶6份且珊瑚枝至少4份时直接定为减少3只。';
 assert.equal(reply(input,text).text,text);
});
