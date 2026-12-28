'use strict';
const $ = id => document.getElementById(id);
const ownerEmail = 'huangrui1008@gmail.com';
const alienCloudMode=!!APP_CONFIG.ALIEN_DATA_API_BASE;
const alienPhases={consent:'知情同意',ai_literacy:'AI素养',feeding_game:'喂养游戏',independent_test:'独立测试',self_assessment:'自我评估',manipulation_check:'AI使用行为',agency:'代理感',visual_difference:'图形判断',psychological_ownership:'心理所有权',learning_gain:'学习获得感',consultation:'任务体验'};
const recoveryRedirect = 'https://huangrui1008-collab.github.io/psych-exp/researcher.html';
let recoveryToken = '';
// Consume recovery credentials before any requests; never retain them in the URL or storage.
const recoveryParams = new URLSearchParams(location.hash.slice(1));
const recoveryAttempt = recoveryParams.has('access_token') || recoveryParams.has('error');
if (recoveryAttempt) history.replaceState(null, '', location.pathname + location.search);
if (recoveryParams.get('type') === 'recovery') recoveryToken = recoveryParams.get('access_token') || '';
const recoveryExpired = recoveryParams.has('error') || (recoveryAttempt && !recoveryToken);
if (recoveryAttempt || new URLSearchParams(location.search).has('account')) document.getElementById('legacyData').open=true;
recoveryParams.delete('access_token'); recoveryParams.delete('refresh_token');
let accessToken = ''; // Memory only: no credentials in localStorage or URLs.
let loaded = false;
let records = [];
let viewSource = '';
let operation = 0;
const phases = ['前测','报告与 AI 对话','操纵检验','代理感','填充任务','报告心理所有权','学习获得感','脱机测试','自估正确率'];
const groupLabel = g => g === 'A' ? 'A · 依赖型' : g === 'B' ? 'B · 增强型' : '未记录';
const dateText = x => x && !Number.isNaN(Date.parse(x)) ? new Date(x).toLocaleString() : '未记录';
const statusLabel = r => r.source==='alien'?((isDeploymentCheck(r)?'部署验收 · ':'')+(r.status==='finished_with_placeholders'?'流程走完（含占位）':r.status==='completed'?'已完成':r.status==='exited'?'已退出':'进行中')+' · '+(alienPhases[r.current_step]||r.current_step)+' · '+(r.data?.rounds?.length||0)+'/10轮'+(r.data?.consent?.obtained===true?' · 已同意':r.data?.consent?.decision==='declined'?' · 未同意':' · 尚未取得同意')):(r.data?.is_test?'本人试跑 · ':'')+(r.status==='completed' ? '已完成（服务端确认）' : r.status==='in_progress' ? '进行中 · '+(phases[r.current_step]||'阶段未知') : r.status==='legacy' ? '历史提交 · 过程状态未知' : '本地备份 · 云端收件未验证');
function normalize(row, source) {
  if(source==='alien')return {...row,source,data:row.record||{},completed_at:row.finished_at};
  if (source==='current') return {...row, source, group_name:row.group_name, data:row.record||{}};
  return {source,status:source==='legacy'?'legacy':'local',pid:row.pid||'未记录',group_name:row.group_name||row.group,entry_mode:row.entry_mode||'',created_at:row.started_at||'',updated_at:row.timestamp||'',data:row};
}
const isDeploymentCheck=r=>r.source==='alien'&&String(r.data?.test_label||'').startsWith('cloud-deployment-verification-');
const plantNames=['雾绒草','蓝铃叶','星冠蕨','珊瑚枝','月芽藤'];
const recipe=x=>Array.isArray(x)?x.map((v,i)=>plantNames[i]+' × '+v).join('　'):'—';
const list=v=>Array.isArray(v)?v:[];
const roleLabel=v=>v==='user'?'被试':'AI';
const auditCache=new WeakMap();
function audit(r){
 if(auditCache.has(r))return auditCache.get(r);
 const d=r.data, messages=list(d.chatHistory), turns=messages.filter(m=>m.role==='user'), replies=messages.filter(m=>m.role==='assistant');
 const log=list(d.events),feeds=list(d.rounds),archive=list(r.evidence);
 const reasons=[], done=['completed','finished_with_placeholders'].includes(r.status);
 const aiEvents=new Map(log.filter(e=>['ai_requested','ai_response_shown'].includes(e.type)).map(e=>[e.message_id,e]));
 if(r.request_count!=null&&turns.length!==r.request_count)reasons.push('服务器请求 '+r.request_count+' 次，客户端提问 '+turns.length+' 次，请核对网络失败或缺失');
 if(messages.some(m=>!m.content||!m.at||!m.id||aiEvents.get(m.id)?.round!==m.round||(aiEvents.get(m.id)?.message??aiEvents.get(m.id)?.text)!==m.content)||aiEvents.size!==messages.length||new Set(messages.map(m=>m.id)).size!==messages.length)reasons.push('消息与操作日志未完全匹配');
 if(turns.some(m=>m.status==='failed'))reasons.push('存在失败或被中断的提问');
 if(turns.filter(m=>m.status==='sent').length!==replies.length)reasons.push('问答数量待核对');
 const fed=log.filter(e=>e.type==='feeding_complete');
 if(fed.length!==feeds.length||feeds.some((v,i)=>v.id!=='R'+(i+1)||!Array.isArray(v.x)||v.x.length!==5||JSON.stringify(v.x)!==JSON.stringify(fed[i]?.row?.x)))reasons.push('食谱与投喂事件有差异');
 const shadow=archive.filter(e=>e.kind==='event');
 if(shadow.length>log.length||d.release&&done&&shadow.length!==log.length)reasons.push('独立操作备份与进度未同步');
 const req=archive.filter(e=>e.kind==='request'),resp=archive.filter(e=>e.kind==='reply');
 if(req.some(e=>!turns.some(m=>m.id===e.key&&m.content===e.payload.text))||resp.some(e=>!replies.some(m=>m.requestId===e.key&&m.content===e.payload.text))||d.release&&done&&(resp.length!==replies.length||req.length!==turns.length))reasons.push('服务器对话与页面记录不一致');
 if(done){
  if(feeds.length!==10||Object.keys(d.tests?.answers||{}).length!==10)reasons.push('投喂或独立测试不完整');
  if(globalThis.AlienStudy?.hasConsultation(d.release)){
   const step=d.flow_steps?.consultation,usage=globalThis.AlienStudy.usage(feeds);
   if(!usage||usage.branch!==step?.branch||!globalThis.AlienStudy.valid(usage.branch,step.responses))reasons.push('任务体验缺少作答或分支不符');
   if(d.release===globalThis.AlienStudy.release&&!globalThis.AlienStudy.validStudent(step?.responses?.student_status))reasons.push('缺少在读身份');
  }
  if(!d.consent?.obtained)reasons.push('未记录同意');
  for(const [stage,n]of Object.entries({ai_literacy:7,manipulation_check:12,agency:13,visual_difference:5,psychological_ownership:3,learning_gain:5,self_assessment:1})){
   const step=d.flow_steps?.[stage];
   if(Object.keys(step?.responses||{}).length!==n)reasons.push(alienPhases[stage]+(step?.placeholder?'为旧版占位':'缺少作答'));
  }
 }
 const kind=reasons.length?'warn':done&&r.status==='completed'&&r.request_count!=null?'ok':'pending';
 const label=kind==='warn'?'需核对':kind==='ok'?'未见缺项':done?'待核验':'尚未完成';
 const result={kind,label,reasons,turns,replies,feeds,log,archive};
 auditCache.set(r,result);return result;
}
function consultationFields(d){
 const step=d?.flow_steps?.consultation,study=globalThis.AlienStudy;
 if(!step||!study)return {};
 const usage=study.usage(d.rounds),q=study.questions[step.branch],a=step.responses;
 const student=study.validStudent(a?.student_status)?a.student_status:'';
 return {student_status:student,student_status_label:study.student.options[student]||'',consultation_branch:step.branch||'',consultation_question:q?.title||'',
  r4_10_consulted:usage?.consulted.join('、'),r4_10_unanswered:usage?.unanswered.join('、'),r4_10_skipped:usage?.skipped.join('、'),
  consultation_codes:a?.choices?.join('|')||'',consultation_reasons:a?.choices?.map(c=>q?.options[c]||c).join('、')||'',consultation_other:a?.other||''};
}
function answers(r){
 const d=r.data,rows=[];
 for(const [step,info] of Object.entries(d.flow_steps||{})){
  const cfg=typeof STUDY2_SCALES==='undefined'?null:step==='visual_difference'?STUDY2_SCALES.graphics:STUDY2_SCALES.scales[step];
  for(const [state,values] of [['已提交',info.responses],['草稿',info.responses?null:info.draft]]){
   if(step==='consultation'){
    const study=globalThis.AlienStudy,q=study?.questions[info.branch];
    if(values?.choices?.length)rows.push({step,stage:alienPhases[step],item:info.branch,question:q?.title||'任务体验',value:values.choices.join('|'),label:values.choices.map(c=>q?.options[c]||c).join('、')+(values.other?'（'+values.other+'）':''),state});
    if(study?.validStudent(values?.student_status))rows.push({step,stage:alienPhases[step],item:'student_status',question:study.student.title,value:values.student_status,label:study.student.options[values.student_status],state});
    continue;
   }
   for(const [item,value] of Object.entries(values||{})){
    const q=cfg?.questions.find(q=>q.id===item);
    rows.push({step,stage:alienPhases[step]||step,item,question:q?.text||q?.label||(step==='self_assessment'?'你觉得自己刚才能答对几道题？':item),value,label:cfg?.options.find(o=>o.value===value)?.label||'',state});
   }
  }
 }
 for(const [item,value] of Object.entries(d.tests?.answers||{})){
  const question=item==='rule'?'规律判断':item.startsWith('q')?'食谱 '+(Number(item.slice(1))+1):plantNames[Number(item.slice(1))];
  rows.push({step:'independent_test',stage:'独立测试',item,question,value,state:'已提交'});
 }
 return rows;
}
function comparison(d,row){
 const src=row.adoptedMessageId&&list(d.chatHistory).find(x=>x.id===row.adoptedMessageId);
 const chosen=src?.recipe||row.aiRecipe;
 const same=chosen&&JSON.stringify(chosen)===JSON.stringify(row.x);
 const method=row.selfDecidedWithoutReply?'自行决定':src?(same?'一键填入后原样投喂':'一键填入后有调整'):chosen?(same?'与建议一致，未点填入':'与建议不同，未点填入'):row.aiConsulted?'咨询后自行填写':'未记录建议';
 return {chosen,method};
}
const labels={ai_requested:'向 AI 提问',ai_response_shown:'收到 AI 回复',ai_recipe_adopted:'一键填入',recipe_input:'修改份数',ai_acknowledged:'确认查看',round_self_decision_selected:'自行决定',feeding_complete:'完成投喂',real_ai_failed:'请求失败',flow_step_entered:'进入环节',flow_step_finished:'完成环节',study_questionnaire_submitted:'提交量表',test_section_submitted:'提交测试',chat_prompt_filled:'使用快捷提问',session_start:'开始',consent_agreed:'同意参与',round_open:'进入新一轮',session_exited:'退出',session_resumed_after_exit:'恢复参与',ai_sheet_opened:'打开对话',ai_sheet_closed:'关闭对话',flow_walkthrough_complete:'结束',self_assessment_submitted:'提交自我评估'};
function node(tag,value='',cls=''){
 const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;return el;
}
let selected=null;
function dismiss(){
 const dlg=$('profile');
 if(dlg.open&&dlg.close)dlg.close();else dlg.removeAttribute('open');
 selected=null;$('profileBody').replaceChildren();$('detail').textContent='';$('tabs').replaceChildren();$('who').textContent='参与详情';$('profileMeta').textContent='';
}
function inspect(r){
 selected=r;
 const a=audit(r),d=r.data,panel=$('profileBody'),dlg=$('profile');
 $('who').textContent=r.pid;$('profileMeta').textContent=groupLabel(r.group_name)+'　'+statusLabel(r);
 $('recordDetail').open=false;$('detail').textContent=JSON.stringify(r,null,2);
 $('tabs').replaceChildren();
 function show(name,button){
  panel.replaceChildren();dlg.scrollTop=0;$('recordDetail').open=false;
  for(const b of $('tabs').children)b.setAttribute('aria-pressed',String(b===button));
  const line=t=>panel.append(node('div',t,'line'));
  const card=(title,content,cls='')=>{const box=node('article','',cls);box.append(node('h3',title),node('p',content));panel.append(box);};
  if(name==='概览'){
   card(a.label,a.reasons.join('\n')||'仅核对已收到的记录，无法排除设备未上传的操作。',a.kind);
   line('开始　'+dateText(r.created_at)+'　最后保存　'+dateText(r.updated_at));
   line('版本　'+(d.release||'旧版，未标记')+'　入口　'+(r.entry_mode==='random'?'随机':'指定')+'　知情同意　'+(d.consent?.obtained?'已同意':'未确认'));
   line('提问 '+a.turns.length+' 次　回复 '+a.replies.length+' 次　服务器计数 '+(r.request_count??'未记录')+'　操作 '+a.log.length+' 条');
   line('投喂 '+a.feeds.length+' 轮　咨询 '+a.feeds.filter(x=>x.aiConsulted).length+' 轮　自行决定 '+a.feeds.filter(x=>x.selfDecidedWithoutReply).length+' 轮　最终数量 '+(d.pack??'—'));
   const score=d.tests?.score;
   line('独立测试　'+(score?'食谱 '+score.prediction+'/4　植物 '+score.relevance+'/5　规律 '+score.rule+'/1':'尚未完成')+'　自评 '+(d.self_estimate||'未记录'));
   if(d.flow_steps?.consultation){
    const c=consultationFields(d);
    line('在读大学生　'+(c.student_status_label||(d.release===globalThis.AlienStudy?.release?'未提交':'旧版未采集')));
    line('第4–10轮　已获回复 '+(c.r4_10_consulted||'—')+'　未获回复 '+(c.r4_10_unanswered||'—')+'　未咨询 '+(c.r4_10_skipped||'—'));
    if(c.consultation_question)line('任务体验　'+c.consultation_question+'\n'+(c.consultation_reasons||'未提交')+(c.consultation_other?'（'+c.consultation_other+'）':''));
   }
   for(const [k,v] of Object.entries(d.flow_steps||{}))line((alienPhases[k]||k)+'　'+(v.placeholder?'旧版占位':v.status||'—')+'　'+dateText(v.entered_at)+' → '+dateText(v.exited_at));
  }else if(name==='AI 对话'){
   for(const m of list(d.chatHistory))card('第 '+m.round+' 轮 · '+roleLabel(m.role)+'　'+dateText(m.at)+(m.status==='failed'?'　发送失败':''),[m.content,m.recipe&&recipe(m.recipe),m.model,m.policyVersion||m.guidanceVersion].filter(Boolean).join('\n'),m.role);
   for(const e of a.archive.filter(e=>['request','reply'].includes(e.kind)&&!list(d.chatHistory).some(m=>(e.kind==='reply'?m.requestId:m.id)===e.key)))card('服务器单独留存 · 第 '+e.payload.round+' 轮 · '+(e.kind==='reply'?'AI 回复，未确认展示':'提问'),e.payload.text,'warn');
  }else if(name==='投喂'){
   for(const v of a.feeds){
    const {chosen,method}=comparison(d,v);
    card('第 '+v.id.slice(1)+' 轮 · '+method+'　'+v.before+' → '+v.after+' 只　'+(v.roundSeconds??'—')+' 秒','参考食谱　'+recipe(chosen)+'\n实际投喂　'+recipe(v.x));
   }
  }else if(name==='问卷与测试'){
   for(const v of answers(r))line(v.stage+' · '+v.item+'　'+v.question+'\n'+v.state+'　'+v.value+' '+(v.label||''));
  }else if(name==='操作时间线'){
   for(const [i,e] of a.log.entries()){
    const info=e.type==='recipe_input'?plantNames[e.plant-1]+' × '+e.value:e.row?recipe(e.row.x):e.text||e.message||e.error||alienPhases[e.step]||(e.recipe?recipe(e.recipe):e.yes===false?'取消':'');
    line((i+1)+'　'+dateText(e.time)+'　'+(e.stage==='play'||e.row?'第 '+(e.row?.id?.slice(1)||e.round)+' 轮　':'')+(labels[e.type]||e.type)+'　'+info);
   }
  }else for(const e of a.archive)line(dateText(e.received_at)+'　'+e.kind+'　'+e.key+'\n'+JSON.stringify(e.payload));
  if(!panel.childNodes.length)line('尚未收到该类记录');
 }
 for(const name of ['概览','AI 对话','投喂','问卷与测试','操作时间线','独立备份']){
  const b=node('button',name);b.onclick=()=>show(name,b);$('tabs').append(b);
 }
 $('tabs').firstChild.click();if(!dlg.open){if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');}
}
// Store UTF-8 files without external libraries or sending participant data off site.
function zip(files){
 const bytes=s=>typeof TextEncoder==='function'?new TextEncoder().encode(s):Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0));
 const words=(...values)=>new Uint8Array(values.flatMap(n=>[n&255,n>>>8&255]));
 const long=n=>words(n,n>>>16);
 const chunks=[],directory=[];let offset=0,central=0;
 const table=Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n;});
 for(const [filename,s] of Object.entries(files)){
  const name=bytes(filename),data=bytes(s);let crc=-1;
  for(const c of data)crc=table[(crc^c)&255]^(crc>>>8);
  const common=[words(20,2048,0,0,33),long(~crc),long(data.length),long(data.length),words(name.length,0)];
  if(offset+data.length+name.length+30>=4294967295)throw Error('文件过大，请按组筛选下载');
  chunks.push(long(0x04034b50),...common,name,data);
  directory.push(long(0x02014b50),words(20),...common,words(0,0,0),long(0),long(offset),name);
  offset+=30+name.length+data.length;central+=46+name.length;
 }
 const n=Object.keys(files).length;
 return new Blob([...chunks,...directory,long(0x06054b50),words(0,0,n,n),long(central),long(offset),words(0)],{type:'application/zip'});
}
function exportTables(rows,scope){
 const tables={participants:[],messages:[],rounds:[],answers:[],events:[],stages:[],evidence:[]};
 for(const r of rows){
  const d=r.data,a=audit(r);
  const ids={pid:r.pid,group:r.group_name,version:d.release||'legacy',qa:isDeploymentCheck(r)};
  tables.participants.push({...ids,...consultationFields(d),status:r.status,entry:r.entry_mode,stage:r.current_step,consent:d.consent?.obtained,created:r.created_at,updated:r.updated_at,completed:r.completed_at,requests:r.request_count,questions:a.turns.length,replies:a.replies.length,feeds:a.feeds.length,events:a.log.length,animals:d.pack,self_estimate:d.self_estimate,...d.tests?.score,check:a.label,issues:a.reasons.join('；')});
  for(const [i,m]of list(d.chatHistory).entries())tables.messages.push({...ids,sequence:i+1,...m});
  for(const v of a.feeds){
   const {chosen,method}=comparison(d,v),values={};
   plantNames.forEach((name,i)=>{values['建议_'+name]=chosen?.[i];values['实际_'+name]=v.x?.[i]});
   tables.rounds.push({...ids,method,...values,...v});
  }
  for(const item of answers(r))tables.answers.push({...ids,...item});
  for(const [i,e] of a.log.entries())tables.events.push({...ids,sequence:i+1,...e,round:e.row?.id?.slice(1)||e.round,original_round:e.round});
  for(const [k,v] of Object.entries(d.flow_steps||{}))tables.stages.push({...ids,phase:k,...v});
  for(const e of a.archive)tables.evidence.push({...ids,kind:e.kind,key:e.key,received_at:e.received_at,payload:e.payload});
 }
 const files={'records.json':JSON.stringify({scope,exported_at:new Date().toISOString(),records:rows.map(({record,...rest})=>rest)},null,2),
 '说明.txt':'以 pid 关联全部表。participants 参与记录，messages 对话，rounds 每轮建议及实际份数，answers 作答和未完成草稿，events 操作及原始轮次，stages 环节时间，evidence 独立备份。records.json 为完整记录。student_status 为在读大学生身份，yes 表示是，no 表示否，空值表示未采集或未提交。旧版缺项不补填。服务器回复不代表已阅读。qa 为部署验收，旧版 is_test 不能单独作为排除依据。请妥善保管原始数据。'};
 for(const [name,table] of Object.entries(tables)){
  const columns=table.length?[...new Set(table.flatMap(row=>Object.keys(row)))]:['pid','group','version','qa'];
  files[name+'.csv']='\uFEFF'+[columns.map(csvCell).join(','),...table.map(row=>columns.map(c=>csvCell(row[c])).join(','))].join('\r\n');
 }
 return files;
}
async function bundle(scope){
 const id=selected?.pid,token=accessToken;
 if(!token||!loaded||viewSource!=='cloud'||!await authorizeExport()||token!==accessToken||!loaded||viewSource!=='cloud')return;
 const rows=scope==='all'?records.filter(r=>!isDeploymentCheck(r)):scope==='one'?records.filter(r=>r.pid===id):filtered();
 if(!rows.length)return;
 try{
  const blob=zip(exportTables(rows,scope));
  download('AlienZoo-'+(scope==='one'?id:scope)+'-'+Date.now()+'.zip',blob,'application/zip');
 }catch(error){$('scope').textContent='导出失败，'+error.message;}
}
$('single').onclick=()=>bundle('one');$('bundle').onclick=()=>bundle('all');$('subset').onclick=()=>bundle('filtered');
$('lookup').oninput=render;$('quality').onchange=render;
$('closeProfile').onclick=dismiss;
$('profile').addEventListener('cancel',dismiss);
$('checkBalance').onclick=async()=>{
 const session=accessToken;if(!session||!loaded)return;
 $('balance').textContent='查询中…';$('checkBalance').disabled=true;
 try{
  const data=await research('balance');
  if(session===accessToken&&loaded)$('balance').textContent=(data.available?'账户可用':'账户不可用')+' · '+data.model+' · '+data.balances.map(v=>v.total+' '+v.currency).join(' / ')+' · '+dateText(Date.now());
 }catch{if(session===accessToken)$('balance').textContent='余额暂时无法核实，请到 DeepSeek 开放平台查看。';}
 finally{$('checkBalance').disabled=false;}
};
function filtered() { return records.filter(r => String(r.pid).toLowerCase().includes($('lookup').value.trim().toLowerCase())&&(!$('quality').value||audit(r).kind===$('quality').value)&& (!isDeploymentCheck(r)||$('includeQA').checked)&& (!$('groupFilter').value || r.group_name===$('groupFilter').value) && (!$('statusFilter').value || r.status===$('statusFilter').value) && (!$('sourceFilter').value || r.source===$('sourceFilter').value)); }
function render() {
  const rows=filtered().sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||'')));
  const online=!!accessToken&&loaded&&viewSource==='cloud';
  for(const id of ['reviewPanel','extras','billing'])$(id).hidden=!online;
  $('bundle').disabled=!online||!records.some(r=>!isDeploymentCheck(r));$('subset').disabled=!online||!rows.length;
  $('single').disabled=!online; $('rows').replaceChildren();
  if (!rows.length) { const tr=document.createElement('tr'); const td=document.createElement('td'); td.colSpan=6; td.textContent=loaded?'当前筛选没有记录':'尚未加载数据'; tr.appendChild(td); $('rows').appendChild(tr); }
  for (const r of rows) {
    const tr=document.createElement('tr');
    for (const value of [r.pid,groupLabel(r.group_name),audit(r).turns.length+' 问 / '+audit(r).replies.length+' 答',statusLabel(r),dateText(r.updated_at)]) {
      const td=document.createElement('td'); td.textContent=value; tr.appendChild(td);
    }
    const td=document.createElement('td'); const b=document.createElement('button'); b.textContent='查看';
    b.addEventListener('click',()=>inspect(r));
    td.appendChild(b);const a=audit(r);td.append(node('span',a.label,a.kind));tr.appendChild(td);$('rows').appendChild(tr);
  }
  $('rowCount').textContent=loaded?'显示 '+rows.length+' / '+records.length+' 条（导出应用当前筛选）':'';
  $('exportCsv').disabled=!loaded||!rows.length; $('exportJson').disabled=!loaded||!rows.length;
  $('metrics').hidden=!loaded; $('metrics').replaceChildren();
  if (loaded) {
    const metrics = viewSource==='local' ? [
      ['本地导入 · A 组',records.filter(r=>r.group_name==='A').length],
      ['本地导入 · B 组',records.filter(r=>r.group_name==='B').length],
      ['本地导入 · 未验证收件',records.length]
    ] : [
      ['当前流程 · A 组',records.filter(r=>['current','alien'].includes(r.source)&&!isDeploymentCheck(r)&&r.group_name==='A').length],
      ['当前流程 · B 组',records.filter(r=>['current','alien'].includes(r.source)&&!isDeploymentCheck(r)&&r.group_name==='B').length],
      ['当前流程 · 已完成',records.filter(r=>!isDeploymentCheck(r)&&r.status==='completed').length],
      ['流程走完 · 含占位',records.filter(r=>!isDeploymentCheck(r)&&r.status==='finished_with_placeholders').length],
      ['已退出',records.filter(r=>!isDeploymentCheck(r)&&r.status==='exited').length],
      ['当前流程 · 进行中',records.filter(r=>!isDeploymentCheck(r)&&r.status==='in_progress').length],
      ['部署验收 · 不计入参与',records.filter(isDeploymentCheck).length],
      ['需核对',records.filter(r=>!isDeploymentCheck(r)&&audit(r).kind==='warn').length]];
    for (const [label,n] of metrics) {
      const d=document.createElement('div');d.className='metric';d.textContent=label; const strong=document.createElement('strong');strong.textContent=n;d.appendChild(strong);$('metrics').appendChild(d);
    }
  }
}
async function jsonFetch(url, init={}) {
  const r=await fetch(url,{...init,signal:AbortSignal.timeout(20000)}); let data;
  if (r.status === 204) return null;
  try {data=await r.json();} catch {throw new Error('服务未返回有效响应');}
  if (!r.ok) throw new Error(data.error_description||data.error||data.msg||'请求失败（'+r.status+'）');
  return data;
}
function authRequest(path,init={},token='') {
  return jsonFetch(APP_CONFIG.SUPABASE_URL+'/auth/v1/'+path,{...init,headers:{'Content-Type':'application/json',apikey:APP_CONFIG.SUPABASE_KEY,...(token?{Authorization:'Bearer '+token}:{}),...init.headers}});
}
function loginError(error) {
  if (/Invalid login credentials/i.test(error.message)) return '邮箱或密码未通过验证。请使用创建研究者账号时的密码，或点击下方“忘记密码”。';
  if (/Email not confirmed/i.test(error.message)) return '该账号尚未完成邮箱确认，请先确认邮箱。';
  return error.message;
}
$('recoverBtn').addEventListener('click',async()=>{
  $('recoverBtn').disabled=true;$('recoveryMessage').textContent='正在请求恢复邮件…';
  try {
    await authRequest('recover?redirect_to='+encodeURIComponent(recoveryRedirect),{method:'POST',body:JSON.stringify({email:ownerEmail})});
    $('recoveryMessage').textContent='恢复请求已受理。请检查 huangrui1008@gmail.com 的收件箱及垃圾邮件，使用最新邮件中的链接。若未收到，可能受邮件服务限额或收件人限制影响。';
  } catch(error) {$('recoveryMessage').textContent='无法发送恢复邮件：'+error.message;}
  finally {$('recoverBtn').disabled=false;}
});
function leaveRecovery() {
  const token=recoveryToken;recoveryToken='';$('newPassword').value='';$('confirmPassword').value='';
  $('resetCard').hidden=true;$('authCard').hidden=false;$('savePassword').disabled=true;
  if(token)authRequest('logout?scope=global',{method:'POST'},token).catch(()=>{});
}
$('cancelRecovery').addEventListener('click',leaveRecovery);
$('resetForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!recoveryToken){$('resetMessage').textContent='恢复链接无效或已失效，请重新请求恢复邮件。';return;}
  if($('newPassword').value.length<8 || $('newPassword').value!==$('confirmPassword').value){$('resetMessage').textContent='请使用至少8位的新密码，两次输入须一致。';return;}
  $('savePassword').disabled=true;$('resetMessage').textContent='正在保存新密码…';
  try {
    await authRequest('user',{method:'PUT',body:JSON.stringify({password:$('newPassword').value})},recoveryToken);
    leaveRecovery();$('authMessage').textContent='密码已更新。请使用新密码登录。';$('password').focus();
  } catch(error) {$('newPassword').value='';$('confirmPassword').value='';$('resetMessage').textContent='密码未更新：'+error.message;$('savePassword').disabled=false;}
});
async function prepareRecovery() {
  if(recoveryExpired){$('authMessage').textContent='恢复链接无效、已使用或已过期，请重新请求恢复邮件。';return;}
  if(!recoveryToken)return;
  $('authCard').hidden=true;$('resetCard').hidden=false;$('resetMessage').textContent='正在验证恢复链接…';
  try {
    const user=await authRequest('user',{},recoveryToken);
    if(user.email?.trim().toLowerCase()!==ownerEmail || !user.email_confirmed_at)throw new Error('恢复链接不属于已确认的研究者邮箱。');
    $('savePassword').disabled=false;$('resetMessage').textContent='邮箱身份已验证，请设置至少8位的新密码。';
  } catch(error) {recoveryToken='';$('resetMessage').textContent='恢复链接验证失败：'+error.message+'。请返回登录，重新请求恢复邮件。';}
}
function research(path) {return jsonFetch((alienCloudMode?APP_CONFIG.ALIEN_DATA_API_BASE:APP_CONFIG.RESEARCH_API_BASE)+'/research/'+path,{headers:{apikey:APP_CONFIG.SUPABASE_KEY,Authorization:'Bearer '+accessToken}});}
function clearView() {if(!recoveryToken)$('authCard').hidden=false;dismiss();$('lookup').value='';$('balance').textContent='';loaded=false;records=[];viewSource='';$('detail').textContent='';$('recordDetail').open=false;$('actualSchema').textContent='尚未连接，无法核对数据库实际列结构。';render();}
async function loadCloud() {
  const op=++operation;if(viewSource!=='cloud')clearView();$('scope').textContent='正在完整读取云端记录，读取失败不会显示部分人数。';$('refresh').disabled=true;
  try {
    const all=[];
    for (const source of (alienCloudMode?['alien']:['current','legacy'])) {
      let before='';
      for (let offset=0;;) {
        const page=await research('records?audit=1&source='+source+'&offset='+offset+(before?'&before='+encodeURIComponent(before):''));
        before=page.before||before;
        if (op!==operation) return;
        all.push(...page.rows.map(r=>normalize(r,source)));
        if (!page.has_more) break;if(!page.rows.length)throw Error('分页记录不完整');offset+=page.rows.length;
      }
    }
    const schema=await research('schema'); if (op!==operation) return;
    if(new Set(all.map(r=>r.source+'|'+r.pid)).size!==all.length)throw Error('分页期间记录变化，请重新刷新');
    records=all; loaded=true; viewSource='cloud';
    $('actualSchema').textContent=JSON.stringify(schema,null,2);
    $('scope').textContent='云端读取成功 · '+new Date().toLocaleString()+'。统计为本次分页读取结果；招募期间状态可能继续变化，导出保留来源字段。';
    $('authMessage').textContent='研究者身份与授权已验证。';
    $('connection').textContent='已登录授权研究者。研究数据由服务端校验身份后提供。';
    $('authCard').hidden=true;$('logout').hidden=false;reviewEnabled(true);render();
  } catch(e) {
    if(op!==operation)return;
    closeReview();reviewEnabled(false);clearView();$('scope').textContent='无法读取云端数据：'+e.message+'。当前没有可用的汇总结果。';throw e;
  } finally {if(op===operation)$('refresh').disabled=!accessToken;}
}
$('loginForm').addEventListener('submit',async e=>{
  e.preventDefault();const loginOp=++operation;accessToken='';closeReview();reviewEnabled(false);clearView();$('logout').hidden=true;$('refresh').disabled=true;$('loginBtn').disabled=true;$('authMessage').textContent='正在登录…';
  try {
    const data=await jsonFetch(APP_CONFIG.SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json',apikey:APP_CONFIG.SUPABASE_KEY},body:JSON.stringify({email:$('email').value.trim(),password:$('password').value})});
    if(loginOp!==operation)return;
    accessToken=data.access_token; $('password').value='';
    await loadCloud();
  } catch(err) {accessToken='';$('password').value='';$('authMessage').textContent='登录或授权失败：'+loginError(err);$('refresh').disabled=true;}
  finally {$('loginBtn').disabled=false;}
});
$('refresh').addEventListener('click',()=>loadCloud().catch(e=>{$('authMessage').textContent=e.message;}));
$('logout').addEventListener('click',()=>{
  const oldToken=accessToken; accessToken='';++operation;closeReview();reviewEnabled(false);clearView();$('logout').hidden=true;$('refresh').disabled=true;
  $('scope').textContent='已退出；当前浏览器中的数据视图已清空。';$('connection').textContent='未登录。';
  if(oldToken)jsonFetch(APP_CONFIG.SUPABASE_URL+'/auth/v1/logout',{method:'POST',headers:{apikey:APP_CONFIG.SUPABASE_KEY,Authorization:'Bearer '+oldToken}}).catch(()=>{});
});
for(const id of ['groupFilter','statusFilter','sourceFilter','includeQA'])$(id).addEventListener('change',render);
function csvCell(value) {
  let s=value===null||value===undefined?'':typeof value==='object'?JSON.stringify(value):String(value);
  if (typeof value==='string'&&/^[\s]*[=+@-]/.test(s)) s="'"+s; // Prevent formula execution in spreadsheet apps.
  return '"'+s.replaceAll('"','""')+'"';
}
function flatten(value,prefix='',out={}) {
  for(const [key,v] of Object.entries(value)) {
    if(['__proto__','constructor','prototype'].includes(key))continue;
    const name=prefix?prefix+'.'+key:key;
    if (v && typeof v==='object'&&!Array.isArray(v)) flatten(v,name,out); else out[name]=v;
  }
  return out;
}
function download(name,content,type) {
  const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function authorizeExport(){try{await research('schema');return true;}catch(e){closeReview();reviewEnabled(false);clearView();$('authMessage').textContent='导出授权未通过：'+e.message;return false;}}
$('exportJson').addEventListener('click',async()=>{if(alienCloudMode&&(!accessToken||!await authorizeExport()||!accessToken||!loaded))return;download('study2-'+viewSource+'.json',JSON.stringify({exported_at:new Date().toISOString(),scope:viewSource,filters:{group:$('groupFilter').value,status:$('statusFilter').value,source:$('sourceFilter').value},records:filtered()},null,2),'application/json');});
$('exportCsv').addEventListener('click',async()=>{
  if(alienCloudMode&&(!accessToken||!await authorizeExport()||!accessToken||!loaded))return;
  const flat=filtered().map(r=>flatten({source:r.source,pid:r.pid,group_name:r.group_name,entry_mode:r.entry_mode,status:r.status,current_step:r.current_step,created_at:r.created_at,updated_at:r.updated_at,completed_at:r.completed_at,...consultationFields(r.data),data:r.data}));
  const keys=[...new Set(flat.flatMap(r=>Object.keys(r)))];
  download('study2-'+viewSource+'.csv','\uFEFF'+[keys.map(csvCell).join(','),...flat.map(r=>keys.map(k=>csvCell(r[k])).join(','))].join('\r\n'),'text/csv;charset=utf-8');
});
$('importFile').addEventListener('change',async e=>{
  const op=++operation;clearView();
  try {
    const imported=[];
    for(const file of e.target.files) {
      if(file.size>20000000)throw new Error('单个文件不能超过20 MB');
      const data=JSON.parse(await file.text());
      const list=Array.isArray(data)?data:Array.isArray(data.records)?data.records:[data];
      for(const item of list) {
        const row=item.data||item.record||item;
        if(item.pid&&row?.id===item.pid){imported.push({...item,data:row,source:'local'});continue;}
        if(!row || typeof row!=='object'||!row.pid)throw new Error('文件不包含可识别的参与编号');
        imported.push(normalize(row,'local'));
      }
    }
    if(op!==operation)return;
    // Duplicate files are not counted twice; historical duplicates remain visible in cloud mode.
    records=[...new Map(imported.map(r=>[r.pid,r])).values()];loaded=true;viewSource='local';
    $('scope').textContent='仅本地导入 · '+records.length+' 条；不代表全部参与者，也未验证云端收件。';render();
  } catch(err) {$('scope').textContent='导入失败：'+err.message;}
  finally {e.target.value='';}
});
function dictionary() {
  if(alienCloudMode){const p=document.createElement('p');p.textContent='每条记录关联参与编号、A/B组、入口方式、服务器登记/保存时间、当前环节、10轮实际投喂、完整对话、独立测试和各量表原始作答。新版任务体验按第4–10轮是否主动跳过咨询分题，未获回复单列，最多两项，不计分。student_status 记录在读身份，yes 为是，no 为否，空值表示未采集或未提交。responses为已提交回答，draft为尚未提交选择。心理所有权评价对象为全部10轮实际食谱；不计算未确定的总分或反向分。JSON保留完整记录；CSV展开作答字段，并保留完整记录数组。服务器校验逐轮投喂结果；独立测试score是原页面计算值。旧浏览器补传会标记existing_browser，不伪造此前云端收件时间。';$('dictionary').appendChild(p);return;}
  const fields=[['pid / group_name / entry_mode','匿名参与编号、组别、随机或固定分配'],['status / current_step / created_at / updated_at / completed_at','同意参与后建档、阶段、服务端开始/保存/完成时间'],['essay / chatHistory','任务形成的报告与 AI 对话原始记录'],['duration / timestamp / step_times','总时长（秒）、最终提交时间、浏览器阶段进入时间（未经服务器验证）'],['offline_test_responses / offline_test_score','10题原始选项与服务端计算正确数（0–10）；未完成时不计分'],['self_estimate','原有四档自估正确数'],['is_test / test_label','本人试跑标记；这类记录用于程序验收，不能混入正式样本'],['schema_version','study2-report-v2；历史记录可能缺失']];
  const table=document.createElement('table');
  for(const [key,desc]of fields){const tr=document.createElement('tr');for(const value of [key,desc]){const td=document.createElement('td');td.textContent=value;tr.appendChild(td);}table.appendChild(tr);}$('dictionary').appendChild(table);
  for(const [name,cfg]of [['前测',SNAIL_CFG],['操纵检验',HOU_CFG],['代理感',SOA_CFG],['报告心理所有权',PO_CFG],['学习获得感',CAP_CFG],['脱机测试',{key:'offline_test_responses',questions:OFFLINE_TEST_QUESTIONS}],['填充任务',{key:'filler_responses',questions:FILLER_QUESTIONS}]]) {
    const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent=name+' · '+cfg.key+' · '+cfg.questions.length+'题';details.appendChild(summary);
    if(cfg.scale){const p=document.createElement('p');p.textContent=cfg.scale.map((x,i)=>(i+1)+'='+x).join('；');details.appendChild(p);}
    for(const q of cfg.questions){const p=document.createElement('p');p.textContent=cfg.key+'.'+q.id+' — '+(q.text||q.left+' / '+q.right);details.appendChild(p);if(q.options){const options=document.createElement('p');options.textContent=q.options.map(o=>o.value+'：'+o.label).join('；');details.appendChild(options);}}
    $('dictionary').appendChild(details);
  }
}
dictionary();render();
prepareRecovery();
jsonFetch((alienCloudMode?APP_CONFIG.ALIEN_DATA_API_BASE:APP_CONFIG.RESEARCH_API_BASE)+'/health',{headers:{apikey:APP_CONFIG.SUPABASE_KEY}}).then(()=>{$('connection').textContent='研究服务已连接。请登录后查看云端数据。';}).catch(()=>{$('connection').textContent='安全后端暂未连接或尚未完成设置。当前不能查看云端汇总；仍可核对字段、导入本地备份。';});

// Refresh only the authorized game cloud view; imported backups remain in the selected view.
let alienRefreshBusy=false;const alienRefreshTimer=alienCloudMode?setInterval(async()=>{if(!accessToken||viewSource!=='cloud'||document.visibilityState==='hidden'||alienRefreshBusy||$('profile').open||$('refresh').disabled)return;alienRefreshBusy=true;try{await loadCloud();}catch(e){$('authMessage').textContent=e.message;}finally{alienRefreshBusy=false;}},20000):null;
window.addEventListener('pagehide',()=>{if(alienRefreshTimer)clearInterval(alienRefreshTimer);});

const reviewSteps=[['home','首页'],['consent','知情同意'],['ai_literacy','AI素养'],['feeding_game','喂养游戏'],['feedback','投喂结果'],['test_prediction','独立测试：食谱预测'],['test_relevance','独立测试：植物判断'],['test_rule','独立测试：规律判断'],['self_assessment','自我评估'],['manipulation_check','AI使用行为'],['agency','代理感'],['visual_difference','图形找不同'],['psychological_ownership','心理所有权'],['learning_gain','学习获得感'],['consultation_some','任务体验 · 部分轮次未咨询'],['consultation_all','任务体验 · 每轮均咨询'],['done','结束页']];
for(const [id,label]of reviewSteps){const option=document.createElement('option');option.value=id;option.textContent=label;$('reviewStage').append(option);}
function reviewEnabled(yes){$('reviewA').disabled=!yes;$('reviewB').disabled=!yes;}
function closeReview(){const frame=$('reviewFrame');if(!frame)return;frame.hidden=true;frame.removeAttribute('src');$('reviewNavigation').hidden=true;$('reviewClose').hidden=true;$('reviewExamples').hidden=true;$('reviewMessage').textContent='审阅已关闭，审阅操作未保存为被试数据。';}
async function openReview(group){try{await research('schema');if(!accessToken)return;const frame=$('reviewFrame');$('reviewMessage').textContent='正在打开'+group+'组实际页面…';$('reviewStage').value='home';$('reviewClose').hidden=false;frame.hidden=false;frame.src='./?group='+group+'&review=1';}catch(error){closeReview();reviewEnabled(false);$('reviewMessage').textContent='请登录已授权研究者账号后重试：'+error.message;}}
$('reviewA').addEventListener('click',()=>openReview('A'));$('reviewB').addEventListener('click',()=>openReview('B'));$('reviewClose').addEventListener('click',closeReview);
function reviewJump(stage){$('reviewFrame').contentWindow?.postMessage({type:'alien-review-jump',stage},location.origin);}
$('reviewStage').addEventListener('change',()=>reviewJump($('reviewStage').value));
for(const [button,delta]of [['reviewPrevious',-1],['reviewNext',1]])$(button).addEventListener('click',()=>{const i=reviewSteps.findIndex(x=>x[0]===$('reviewStage').value);reviewJump(reviewSteps[Math.max(0,Math.min(reviewSteps.length-1,i+delta))][0]);});
window.addEventListener('message',async event=>{
 const frame=$('reviewFrame');if(frame.hidden||event.source!==frame.contentWindow||event.origin!==location.origin)return;
 if(event.data?.type==='alien-review-ready'){
  if(!accessToken)return closeReview();
  const child=event.source;try{await research('schema');if(!accessToken||frame.hidden||child!==frame.contentWindow)return;child.postMessage({type:'alien-review-token',nonce:event.data.nonce,token:accessToken},location.origin);}catch{closeReview();reviewEnabled(false);}
 }else if(event.data?.type==='alien-review-state'){
  $('reviewNavigation').hidden=false;$('reviewStage').value=event.data.stage==='play'?'feeding_game':event.data.stage;$('reviewExamples').hidden=!event.data.examples;$('reviewMessage').textContent='正在审阅被试实际页面。可直接跳过；审阅内容仅在当前窗口中保留。';
 }else if(event.data?.type==='alien-review-denied'){closeReview();reviewEnabled(false);$('reviewMessage').textContent='研究者授权失效，请重新登录。';}
});
