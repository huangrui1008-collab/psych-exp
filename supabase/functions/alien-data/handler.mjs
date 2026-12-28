import './consultation.js';
const survey=globalThis.AlienStudy;
const liveRelease=value=>value==='2026.12.20'||survey.hasConsultation(value);
import {STUDY2_CONSENT,STUDY2_CONSENT_MATERIALS} from '../_shared/consent-material.mjs';
import {STUDY2_SCALES} from '../_shared/alien-scales.mjs';
import {recipeOutcome} from '../experiment-api/game-plans.mjs';
const owner='huangrui1008@gmail.com';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const tokenPattern=/^[0-9a-f]{64}$/;
const stages=['consent','ai_literacy','feeding_game','independent_test','self_assessment','manipulation_check','agency','visual_difference','psychological_ownership','learning_gain'];
const visibleStages=[...stages,'play','feedback','test','done','exited','final_recipe_selection','final_recipe_display'];
class DataError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new DataError(status,message);};
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
const selfEstimateOptions=['0-2题','3-5题','6-8题','9-10题'];
// jsonb does not preserve object-key order. Arrays remain ordered and values remain exact.
const stableJSON=value=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const sameJSON=(a,b)=>stableJSON(a)===stableJSON(b);
const validRecipe=x=>Array.isArray(x)&&x.length===5&&x.every(n=>Number.isInteger(n)&&n>=0&&n<=6);
// The only mutable message field is a pending request's terminal status.
export function protectHistory(old,next){
 if((old.events||[]).some((ev,i)=>!sameJSON(ev,next.events[i])))fail(409,'操作记录不连续，请保留此页面并联系研究者');
 for(const [i,msg] of (old.chatHistory||[]).entries()){
   const fresh=next.chatHistory[i];
   if(!fresh||!(msg.status===fresh.status||msg.status==='pending'&&['sent','failed'].includes(fresh.status))||
       !sameJSON({...msg,status:fresh.status},fresh))fail(409,'对话记录不连续，请保留此页面并联系研究者');
 }
}
export function confirmTurns(record,archive){
 const requests=new Map(archive.filter(e=>e.kind==='request').map(e=>[e.key,e.payload]));
 const replies=new Map(archive.filter(e=>e.kind==='reply').map(e=>[e.key,e.payload]));
 for(const [i,m] of record.chatHistory.entries()){
  if(m.role!=='assistant')continue;
  const previous=record.chatHistory[i-1],ask=requests.get(m.requestId),reply=replies.get(m.requestId);
  if(!previous||m.requestId!==previous.id||ask?.text!==previous.content||reply?.text!==m.content||
    ask?.round!==m.round||reply?.round!==m.round||!sameJSON(reply?.recipe??null,m.recipe??null))fail(409,'请保持页面打开，正在核对已收到的 AI 回复');
 }
}
export function verifyFinal(record){
 const events=record.events,chat=record.chatHistory;
 const byId=new Map(chat.map(m=>[m.id,m]));
 const asked=new Map(events.filter(e=>e.type==='ai_requested').map(e=>[e.message_id,e]));
 const answered=new Map(events.filter(e=>e.type==='ai_response_shown').map(e=>[e.message_id,e]));
 const feeds=events.filter(e=>e.type==='feeding_complete');
 const bad=()=>fail(409,'记录核对未通过，请保留页面并联系研究者');
 if(byId.size!==chat.length||asked.size+answered.size!==chat.length||feeds.length!==10)bad();
 for(const [i,m] of chat.entries()){
  const user=m.role==='user',ev=(user?asked:answered).get(m.id);
  if(!m.content||!ev||m.round!==ev.round||m.content!==(user?ev.message:ev.text)||m.status==='pending')bad();
  if(user&&m.status==='sent'&&(chat[i+1]?.role!=='assistant'||chat[i+1].round!==m.round))bad();
  if(!user&&(m.role!=='assistant'||chat[i-1]?.role!=='user'||chat[i-1]?.status!=='sent'))bad();
 }
 let consultations=0;
 for(const [i,row] of record.rounds.entries()){
   const n=i+1;
   if(!sameJSON(feeds[i].row,row))bad();
   if(survey.hasConsultation(record.release)&&(row.aiRequested!==chat.some(m=>m.role==='user'&&m.round===n)||row.aiConsulted!==chat.some(m=>m.role==='assistant'&&m.round===n)))bad();
   if(row.aiConsulted){
     consultations++;
     if(!row.aiAcknowledged||!chat.some(m=>m.round===n&&m.role==='assistant'&&m.content===row.aiText)||
        !events.some(e=>e.round===n&&e.type==='ai_acknowledged'&&e.yes))bad();
   }else if((record.mode!=='augmentation'&&!survey.hasConsultation(record.release))||consultations<3||!row.selfDecidedWithoutReply||
      !events.some(e=>e.round===n&&e.type==='round_self_decision_selected'))bad();
   if(row.adoptedMessageId&&byId.get(row.adoptedMessageId)?.round!==n)bad();
 }
 if(Object.keys(record.tests?.answers||{}).length!==10||!record.consent?.obtained)bad();
}
export function validateSnapshot(record,row,receivedAt=new Date().toISOString()){
 if(record?.review_only===true||record?.test_label==='researcher-review')fail(400,'研究者审阅不能保存为被试数据');
 if(!record||record.kind!=='alien-zoo'||record.version!=='0.6.0'||record.flow_version!=='alien-zoo-flow-v1'||record.id!==row.pid||record.mode!==(row.group_name==='A'?'delegation':'augmentation')||record.entry_mode!==row.entry_mode)fail(400,'参与记录与本次分组不匹配');
 const current=survey.hasConsultation(record.release);
 if(!(visibleStages.includes(record.stage)||current&&record.stage==='consultation')||!(stages.includes(record.flow_current)||current&&record.flow_current==='consultation')||!['basic','advanced'].includes(record.difficulty)||!Array.isArray(record.rounds)||record.rounds.length>10||!Array.isArray(record.chatHistory)||!Array.isArray(record.events))fail(400,'游戏记录格式无效');
 let count=20;
 for(const [i,r]of record.rounds.entries()){
  if(r.id!==`R${i+1}`||!validRecipe(r.x))fail(400,'实际投喂食谱格式无效');
  const delta=recipeOutcome(r.x,record.difficulty),after=Math.max(0,count+delta);
  if(r.delta!==delta||r.before!==count||r.after!==after)fail(400,'投喂结果与原有游戏规则不一致');
  count=after;
 }
 if(record.pack!==count)fail(400,'动物数量与投喂记录不一致');
 for(const [stage,cfg]of [...Object.entries(STUDY2_SCALES.scales),['visual_difference',STUDY2_SCALES.graphics]]){
  const step=record.flow_steps?.[stage];if(!step)continue;
  if(step.source_version&&step.source_version!==STUDY2_SCALES.version)fail(400,'作答版本不匹配');
  for(const key of ['draft','responses'])if(step[key]!=null){
   if(typeof step[key]!=='object'||Array.isArray(step[key]))fail(400,'量表作答格式无效');
   for(const [id,v]of Object.entries(step[key]))if(!cfg.questions.some(q=>q.id===id)||!cfg.options.some(o=>o.value===v))fail(400,'量表作答超出原有量尺');
   if(key==='responses'&&cfg.questions.some(q=>step[key][q.id]===undefined))fail(400,'已提交量表存在缺失作答');
  }
 }
 if(current){
  const step=record.flow_steps?.consultation;
  if(!step)fail(400,'缺少任务体验环节');
  if(record.flow_current==='consultation'||record.stage==='consultation'||record.stage==='done'||step.branch||step.draft||step.responses){
   const usage=survey.usage(record.rounds);
   if(!usage||step.source_version!==record.release||step.branch!==usage.branch||!sameJSON(step.usage,usage))fail(400,'任务体验与咨询记录不一致');
   if(step.draft!=null&&!survey.valid(usage.branch,step.draft,true)||step.responses!=null&&!survey.valid(usage.branch,step.responses))fail(400,'任务体验选项无效');
   if(record.release===survey.release){
    if(step.draft?.student_status!=null&&!survey.validStudent(step.draft.student_status))fail(400,'在读身份选项无效');
    if(step.responses!=null&&!survey.validStudent(step.responses.student_status))fail(400,'请选择是否为在读大学生');
   }
   if(record.stage==='done'&&(record.flow_current!=='consultation'||step.status!=='completed'||!step.responses))fail(400,'任务体验尚未完成');
  }
 }
 const estimate=record.flow_steps?.self_assessment;
 if(estimate?.source_version){
  if(estimate.source_version!=='self-estimate-four-bands-v1')fail(400,'自我评估版本不匹配');
  for(const key of ['draft','responses'])if(estimate[key]!=null&&(typeof estimate[key]!=='object'||Array.isArray(estimate[key])||Object.keys(estimate[key]).some(id=>id!=='q1')||!selfEstimateOptions.includes(estimate[key].q1)))fail(400,'自我评估选项无效');
  if(record.self_estimate!=null&&(!selfEstimateOptions.includes(record.self_estimate)||estimate.responses?.q1!==record.self_estimate))fail(400,'自我评估关联不一致');
  if(record.stage==='done'&&!estimate.responses)fail(400,'自我评估尚未完成');
 }
 if(record.ownership_target){const t=record.ownership_target;if(t.kind!=='all_executed_recipes'||t.participant_id!==row.pid||t.mode!==record.mode||t.source!=='rounds.x'||JSON.stringify(t.round_ids)!==JSON.stringify(record.rounds.map(r=>r.id))||record.rounds.length!==10)fail(400,'心理所有权食谱关联不一致');}
 if(record.stage==='done'){
  if(record.consent?.material_version===STUDY2_CONSENT.version&&(!estimate?.source_version||!estimate.responses||estimate.placeholder===true))fail(400,'自我评估尚未完成');
  const missing=[...Object.keys(STUDY2_SCALES.scales),'visual_difference'].filter(stage=>!record.flow_steps?.[stage]?.responses);
  const legacyPlaceholders=row.record_origin==='existing_browser'&&missing.every(stage=>record.flow_steps?.[stage]?.placeholder===true);
  if(record.rounds.length!==10||record.tests?.phase!=='complete'||stages.some(stage=>!record.flow_steps?.[stage])||missing.length&&!legacyPlaceholders)fail(400,'流程尚未完成，不能标记结束');
 }
 const consent=record.consent||{},material=Object.hasOwn(STUDY2_CONSENT_MATERIALS,consent.material_version)?STUDY2_CONSENT_MATERIALS[consent.material_version]:null;let verifiedConsent={...consent,obtained:false};
 if(consent.obtained===true){
  if(consent.decision!=='agreed'||!material||consent.text_sha256!==material.text_sha256||consent.source_pdf_sha256!==material.source_pdf_sha256||typeof consent.accepted_at!=='string'||Number.isNaN(Date.parse(consent.accepted_at)))fail(400,'知情同意版本或明确同意记录无效');
  const previous=row.record?.consent;
  if(previous?.obtained===true&&(previous.accepted_at!==consent.accepted_at||previous.material_version!==consent.material_version||previous.text_sha256!==consent.text_sha256))fail(409,'已记录的知情同意不能改写');
  verifiedConsent={...consent,received_at:previous?.obtained===true&&previous.received_at?previous.received_at:receivedAt};
 }else{
  if(consent.obtained!=null&&consent.obtained!==false)fail(400,'知情同意选择无效');
  if(row.record?.consent?.obtained===true)fail(409,'已同意的原始记录不能抹去；退出通过退出状态记录');
  if(material&&record.stage!=='consent'&&!(record.stage==='exited'&&record.exit_info?.kind==='declined_consent'))fail(400,'尚未明确同意，不能继续采集问卷或游戏作答');
 }
 // Preserve existing trial flags and historical placeholders; never invent consent or self-assessment answers.
 const retainedMetadata=Object.hasOwn(row.record||{},'consent_material_version')?{consent_material_version:row.record.consent_material_version}:{};
 return {...record,is_test:row.record?.is_test??(!liveRelease(record.release)||!!record.test_label||record.is_test===true),consent:verifiedConsent,schema_version:'alien-zoo-cloud-v1',...retainedMetadata};
}
export function createAlienDataHandler({store,auth,ready,origins,random=()=>crypto.getRandomValues(new Uint32Array(1))[0]<2147483648?'A':'B',now=()=>new Date().toISOString()}){
 return async req=>{
  const origin=req.headers.get('Origin');const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type, apikey, Authorization, X-Participant-Token'};
  const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(origin&&!origins.includes(origin))return response({error:'来源未获允许'},403);
  if(origin)headers['Access-Control-Allow-Origin']=origin;
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  try{
   const url=new URL(req.url),route=url.pathname.split('/alien-data')[1]||'/';
   if(route==='/health'&&req.method==='GET')return await ready()?response({ready:true,version:'alien-zoo-cloud-v1',consent_material_version:STUDY2_CONSENT.version}):response({error:'游戏数据服务尚未完成设置'},503);
   if(route.startsWith('/research/')){
    const jwt=req.headers.get('Authorization')?.replace(/^Bearer /,'');const user=jwt?await auth(jwt):null;
    if(!user)fail(401,'请先登录研究者账号');
    if(user.email?.trim().toLowerCase()!==owner||!user.email_confirmed_at||!await store.isResearcher(user.id))fail(403,'仅已授权的研究者可查看和下载');
    if(req.method!=='GET')fail(405,'研究者接口仅允许读取');
    if(route==='/research/balance')return response(await store.balance());
    if(route==='/research/schema')return response(await store.schema());
    if(route!=='/research/records')fail(404,'接口不存在');
    const source=url.searchParams.get('source')||'alien',offset=Number(url.searchParams.get('offset')||0),before=url.searchParams.get('before');
    if(source!=='alien'||!Number.isSafeInteger(offset)||offset<0||before&&Number.isNaN(Date.parse(before)))fail(400,'分页参数无效');
    const snapshot=before||now();const limit=url.searchParams.get('audit')==='1'?15:200;
    const rows=await store.list(offset,limit+1,snapshot);
    if(limit===15&&store.decorate)await store.decorate(rows.slice(0,limit));
    return response({rows:rows.slice(0,limit).map(({token_hash,snapshot_hash,...safe})=>safe),has_more:rows.length>limit,offset,source:'alien',before:snapshot});
   }
   if(req.method!=='POST'||!['/start','/save','/journal'].includes(route))fail(404,'接口不存在');
   if(Number(req.headers.get('Content-Length')||0)>5000000)fail(413,'记录过大');
   const raw=await req.text();if(new TextEncoder().encode(raw).length>5000000)fail(413,'记录过大');
   let b;try{b=JSON.parse(raw);}catch{fail(400,'请求格式无效');}
   const token=req.headers.get('X-Participant-Token')||'';
   if(!uuid.test(b?.pid||'')||!tokenPattern.test(token))fail(401,'本次参与凭据无效');
   if(!await ready())fail(503,'游戏数据服务尚未完成设置');
   const tokenHash=await hash(token);let row=await store.get(b.pid);
   if(row&&row.token_hash!==tokenHash)fail(403,'参与凭据不匹配');
   if(route==='/start'){
    if(!row){
     if(!['random','fixed'].includes(b.entry_mode)||b.entry_mode==='fixed'&&!['A','B'].includes(b.group)||b.existing===true&&!['A','B'].includes(b.group))fail(400,'分组入口无效');
     if(!await store.quota('alien-data-start',5000))fail(429,'本日参与登记次数已达服务上限');
     row=await store.create({pid:b.pid,token_hash:tokenHash,entry_mode:b.entry_mode,group_name:b.existing===true||b.entry_mode==='fixed'?b.group:random(),record_origin:b.existing===true?'existing_browser':'cloud_session'});
     if(row.token_hash!==tokenHash)fail(403,'参与凭据不匹配');
    }
    return response({pid:row.pid,group:row.group_name,entry_mode:row.entry_mode,client_seq:row.client_seq,status:row.status});
   }
   if(!row)fail(409,'本次参与尚未登记');
   if(route==='/journal'){
    if(row.record?.consent?.obtained!==true||!['in_progress','exited'].includes(row.status))fail(409,'请先同步参与状态');
    if(!Number.isSafeInteger(b.offset)||b.offset<0||b.offset>200000||!Array.isArray(b.events)||!b.events.length||b.events.length>100||
      b.events.some(e=>!e||typeof e.type!=='string'||typeof e.time!=='string')||raw.length>250000)fail(400,'操作批次无效');
    if(!await store.quota('alien-journal:'+row.pid+':'+Math.floor(Date.now()/60000),180))fail(429,'稍后重试');
    await store.append(row.pid,b.offset,b.events);
    return response({through:b.offset+b.events.length});
   }
   if(!Number.isSafeInteger(b.seq)||b.seq<1)fail(400,'保存版本无效');
   if(b.compact&&b.record?.events===null&&row.record?.consent?.obtained===true){
     const journal=await store.journal(row.pid);
     b.record.events=journal.slice(0,b.compact).map(e=>e.payload);
     if(b.record.events.length!==b.compact||await hash(stableJSON(b.record.events))!==b.eventHash)fail(409,'操作记录校验失败');
   }
   const record=validateSnapshot(b.record,row,now()),digest=await hash(JSON.stringify(record));
   if(b.seq===row.client_seq&&digest!==row.snapshot_hash)fail(409,'另一页面更新了本次记录，请关闭重复页面后刷新');
   if(b.seq<row.client_seq)fail(409,'当前页面记录较旧，请关闭重复页面后刷新');
   if(b.seq===row.client_seq)return response({saved:true,client_seq:row.client_seq,status:row.status});
   if(row.status==='finished_with_placeholders'||row.status==='completed'){
    if(digest!==row.snapshot_hash)fail(409,'云端流程已结束，不能覆盖原有作答');
    const acknowledged=await store.update(row,{client_seq:b.seq});
    if(!acknowledged)fail(409,'保存确认发生并发冲突，请重试');
    return response({saved:true,pid:row.pid,client_seq:b.seq,status:row.status,updated_at:row.updated_at});
   }
   protectHistory(row.record||{},record);
   if(row.record?.release&&row.record.release!==record.release)fail(409,'记录版本不一致');
   if(record.stage==='done'&&liveRelease(record.release)){
    verifyFinal(record);
    if(store.turns)confirmTurns(record,await store.turns(row.pid));
    if(store.journal){
     const history=await store.journal(row.pid);
     if(history.length!==record.events.length||!history.every((e,i)=>sameJSON(e.payload,record.events[i])))fail(409,'操作记录待核对，请保留页面并联系研究者');
    }
   }
   if((row.record?.rounds?.length||0)>record.rounds.length||row.record?.rounds?.some((r,i)=>!sameJSON(r,record.rounds[i])))fail(409,'原有投喂记录不能回退或改写');
   for(const [stage,step]of Object.entries(row.record?.flow_steps||{}))if(step.responses&&!sameJSON(step.responses,record.flow_steps?.[stage]?.responses))fail(409,'已提交作答不能改写');
   if(!await store.quota('alien-data-save:'+row.pid+':'+Math.floor(Date.now()/60000),180))fail(429,'保存请求过于频繁，请稍后重试');
   const status=record.stage==='done'?(record.consent?.obtained===true&&Object.values(record.flow_steps||{}).every(x=>x.placeholder!==true)?'completed':'finished_with_placeholders'):record.stage==='exited'?'exited':'in_progress';
   const updated=await store.update(row,{record,client_seq:b.seq,snapshot_hash:digest,status,current_step:record.flow_current,updated_at:now(),...(record.stage==='done'?{finished_at:now()}:{} )});
   if(!updated)fail(409,'保存发生并发冲突，请重试');
   return response({saved:true,pid:row.pid,client_seq:b.seq,status,updated_at:updated.updated_at});
  }catch(e){return response({error:e instanceof DataError?e.message:'游戏数据暂时无法保存或读取，请重试'},e instanceof DataError?e.status:503);}
 };
}
