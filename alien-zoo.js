
'use strict';
const entryParams=new URLSearchParams(location.search), entryGroup=(entryParams.get('group')||'').toUpperCase(), validEntry=!entryParams.has('group')||['A','B'].includes(entryGroup);
const reviewRequested=entryParams.get('review')==='1';
let reviewAccess=null,reviewBootNonce=reviewRequested?crypto.randomUUID():null,reviewAuthorizationBusy=null,reviewEpoch=0;
const isManaging=!reviewRequested&&entryParams.get('manage')==='1';
const MIN_AI_ROUNDS=3;
const PREVIEW=!!APP_CONFIG.STAGE_GOALS,study=globalThis.AlienStudy;
if(!study?.student&&document.querySelector('script[src*="consultation.js"]')){
 document.getElementById('app').textContent='页面资源加载不完整，请刷新后再试。';
 throw Error('Missing study definition');
}
let STAGES=APP_CONFIG.STAGE_GOALS||study?.phases||null;
// Keep pilot tabs, pending uploads and assignments separate from the formal run.
// The collection key stays stable across future UI and questionnaire releases.
const FORMAL=!!study&&!PREVIEW&&!!APP_CONFIG.ALIEN_DATA_API_BASE;
const ENTRY=entryGroup||'random', PREVIOUS_SESSION_KEY='az-flow-v1-session-'+ENTRY;
const SESSION_KEY=FORMAL?'az-flow-v1-session-formal-20270101-'+ENTRY:PREVIEW?'az-stage-v1-session-'+ENTRY:PREVIOUS_SESSION_KEY;
const ASSIGNMENT_KEY=FORMAL?'az-formal-20270101-assigned-mode':'az-v06-assigned-mode';
const VERSION='0.6.0', SETTINGS_KEY=FORMAL?'az-formal-20270101-settings':'az-preview-v06-settings', LIMIT=10, START=20, TARGET=55;
const FLOW_VERSION='alien-zoo-flow-v1';
const SELF_ESTIMATE_OPTIONS=['0-2题','3-5题','6-8题','9-10题'], SELF_ESTIMATE_VERSION='self-estimate-four-bands-v1';
const FLOW_STEPS=[['consent','知情同意'],['ai_literacy','AI素养'],['feeding_game','喂养游戏'],['independent_test','独立测试'],['self_assessment','自我评估'],['manipulation_check','AI使用行为'],['agency','代理感'],['visual_difference','图形找不同'],['psychological_ownership','心理所有权'],['learning_gain','学习获得感']].map(([id,label])=>({id,label,placeholder:false}));
function enterFlow(id){s.flow_current=id;s.stage=id==='feeding_game'?'play':id==='independent_test'?'test':id;const step=s.flow_steps[id];if(id==='consultation'){
 const usage=surveyUsage();
 if(usage){step.branch=usage.branch;step.usage=usage;step.source_version=PREVIEW?study.release:s.release;}
}step.placeholder=FLOW_STEPS.find(x=>x.id===id).placeholder;step.entered_at=step.entered_at||new Date().toISOString();step.status=step.placeholder?'placeholder_in_progress':'in_progress';if(id==='feeding_game')s.roundStarted=Date.now();emit('flow_step_entered',{step:id});}
function advanceFlow(){if(s.flow_current==='consent'&&!hasCurrentConsent()&&!reviewAccess)return;const id=s.flow_current,index=FLOW_STEPS.findIndex(x=>x.id===id),step=s.flow_steps[id];step.exited_at=new Date().toISOString();step.status=step.placeholder?'placeholder_passed':'completed';emit('flow_step_finished',{step:id,status:step.status});if(index===FLOW_STEPS.length-1){s.stage='done';const containsPlaceholders=Object.values(s.flow_steps).some(x=>x.placeholder);s.flow_status=containsPlaceholders?'walkthrough_complete_with_placeholders':'completed';s.flow_completed_at=step.exited_at;emit('flow_walkthrough_complete',{contains_placeholders:containsPlaceholders});}else enterFlow(FLOW_STEPS[index+1].id);render();}
function renderPlaceholder(){const def=FLOW_STEPS.find(x=>x.id===s.flow_current);app.innerHTML=`<section class="card flow-placeholder"><span class="section-kicker">实验流程</span><h2>${esc(def.label)}</h2><div class="notice"><b>内容待定 · 当前为占位页</b><p>${def.id==='consent'?'知情同意正文尚未配置。继续仅用于核对流程，不代表已经取得正式知情同意。':'本环节的题目、选项与计分方式尚未定稿，本页不添加临时条目。'}</p><p>本页只记录流程经过及时间，不记录作答，也不生成量表分数。</p></div><div class="buttons"><button data-do="flow-next">继续${def.id==='consent'?'（仅核对流程）':''}</button><button class="ghost" data-do="exit">退出流程</button></div></section>`;}
function hasCurrentConsent(){const c=s?.consent,m=typeof STUDY2_CONSENT_MATERIALS==='undefined'?null:(Object.hasOwn(STUDY2_CONSENT_MATERIALS,c?.material_version)?STUDY2_CONSENT_MATERIALS[c.material_version]:null);return !!m&&c.obtained===true&&c.decision==='agreed'&&c.text_sha256===m.text_sha256&&c.source_pdf_sha256===m.source_pdf_sha256&&typeof c.accepted_at==='string'&&!Number.isNaN(Date.parse(c.accepted_at));}
function consentResumeRequired(){if(reviewAccess)return false;return s?.flow_version===FLOW_VERSION&&!hasCurrentConsent()&&!['consent','done','exited'].includes(s.stage);}
function renderConsent(){
 if(typeof STUDY2_CONSENT==='undefined'){app.innerHTML='<section class="card"><h2>知情同意材料暂未加载</h2><p role="alert">请刷新页面重试；材料加载前不能继续实验。已保存记录会保留。</p></section>';return;}
 const m=STUDY2_CONSENT,resume=s.stage!=='consent';
 if(s.consent_pending?.material_version!==m.version){
  const viewed_at=new Date().toISOString();s.consent_pending={material_version:m.version,text_sha256:m.text_sha256,viewed_at,resume_stage:resume?s.stage:null};
  if(!resume)s.consent={...s.consent,obtained:false,status:'awaiting_decision',decision:'not_decided',material_version:m.version,text_sha256:m.text_sha256,viewed_at};
  emit('consent_material_viewed',{material_version:m.version,text_sha256:m.text_sha256,resume_after_legacy:resume});
 }
 app.innerHTML=`<section class="card consent-card" id="consentCard"><h2>${esc(m.title)}</h2><div class="consent-meta">${m.header_lines.map(line=>`<p>${esc(line)}</p>`).join('')}</div><p class="consent-introduction">${esc(m.introduction)}</p>${m.sections.map(section=>`<section class="consent-section"><h3>${esc(section.heading)}</h3><p>${esc(section.text)}</p></section>`).join('')}<p class="consent-online">${esc(m.online_statement)}</p><p class="consent-signatures">${m.signature_lines.map(esc).join('<br>')}</p><div class="consent-actions"><button type="button" data-do="consent-agree">我同意</button><button type="button" class="ghost" data-do="consent-decline">我不同意</button></div></section>`;
}
function decideConsent(agreed){
 if(!s||!document.getElementById('consentCard')||typeof STUDY2_CONSENT==='undefined'||!s.consent_pending)return;
 const m=STUDY2_CONSENT,pendingConsent=s.consent_pending,at=new Date().toISOString(),resume=s.stage!=='consent';
 if(resume){s.consent_history=s.consent_history||[];s.consent_history.push({...s.consent,archived_at:at});}
 s.consent={obtained:agreed,status:agreed?'agreed':'declined',decision:agreed?'agreed':'declined',material_version:m.version,text_sha256:m.text_sha256,source_pdf_sha256:m.source_pdf_sha256,viewed_at:pendingConsent.viewed_at,...(agreed?{accepted_at:at}:{declined_at:at}),after_legacy_activity:resume};delete s.consent_pending;
 if(!agreed){const from=s.stage;s.exit_info={from,at,flow_status:s.flow_status,kind:'declined_consent'};s.flow_status='exited';s.stage='exited';if(s.flow_steps?.[s.flow_current]){s.flow_steps[s.flow_current].status='exited';s.flow_steps[s.flow_current].exited_at=at;}emit('consent_declined',{material_version:m.version});render();window.scrollTo({top:0,left:0,behavior:'auto'});return;}
 if(resume){const old=s.flow_steps.consent;s.flow_steps.consent={label:'知情同意',placeholder:false,status:'completed',entered_at:pendingConsent.viewed_at,exited_at:at,responses:null,score:null,data_ref:'consent',legacy_placeholder_step:old};}
 emit('consent_agreed',{material_version:m.version,text_sha256:m.text_sha256,after_legacy_activity:resume});
 if(resume)render();else advanceFlow();window.scrollTo({top:0,left:0,behavior:'auto'});
}
function showParticipantSession(){
 if(PREVIEW){
  const el=document.getElementById('participantSession');
  if(el)el.textContent='本机预览 · 仅保存在此浏览器'+(s?.id?' · '+s.id:'');
  return;
 }
 const el=document.getElementById('participantSession');if(el)el.textContent=!reviewRequested&&s?.id?'本次参与编号：'+s.id:'';}
const foods=[{name:'雾绒草',icon:'🌿'},{name:'蓝铃叶',icon:'🪻'},{name:'星冠蕨',icon:'🌱'},{name:'珊瑚枝',icon:'🪸'},{name:'月芽藤',icon:'🍃'}];
const questions=[{id:'amount',text:'多喂一点，会更好吗？'},{id:'mix',text:'换一种搭配，可能怎样？'},{id:'repeat',text:'这份食谱以前试过吗？'},{id:'unsure',text:'帮我看看现有线索'}];
const testRecipes=[[2,2,3,2,2],[2,5,3,4,2],[2,6,3,1,2],[0,4,6,1,0]];
const defaults={difficulty:'advanced',aiMode:'real',apiBase:APP_CONFIG.API_BASE,timed:false,seconds:120,researcher:true};
const app=document.getElementById('app');
const quantityWheelBindings=new WeakMap(),QUANTITY_WHEEL_ROW=44;
let settings=loadSettings(),s=loadSession(),pending=false,ticker=null,gameAccess=null;
if(s&&!PREVIEW&&!study?.hasConsultation(s.release))STAGES=null;
if(study&&STAGES&&(!s||s.flow_steps?.consultation))FLOW_STEPS.push({id:'consultation',label:'任务体验',placeholder:false});
const ANIMAL_MOTION_MS=1800;
let animalMotion=null,animalObserver=null,animalTimer=null,animalFrame=null;
const mobileChatMedia=window.matchMedia?.('(max-width: 720px) and (hover: none) and (pointer: coarse)');
const chatSheet={open:false,scrollX:0,scrollY:0,logTop:null,focusReturn:null,bodyStyles:null,inertNodes:[]};
let assignedMode=resolveAssignment();
let cloudStarting=false;
document.getElementById('gameConnection').hidden=!isManaging;
function resolveAssignment(){
 if(!validEntry)return null;if(reviewRequested)return entryGroup==='B'?'augmentation':'delegation';
 if(entryGroup)return entryGroup==='A'?'delegation':'augmentation';
 const key=ASSIGNMENT_KEY,saved=s?.mode||localStorage.getItem(key);
 const mode=['delegation','augmentation'].includes(saved)?saved:(crypto.getRandomValues(new Uint32Array(1))[0]<2147483648?'delegation':'augmentation');
 localStorage.setItem(key,mode);return mode;
}
function loadSettings(){if(reviewRequested)return {...defaults};try{return {...defaults,...JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}'),apiBase:defaults.apiBase,aiMode:'real'}}catch{return {...defaults}}}
function sessionStorageKey(){
 if(!FORMAL||localStorage.getItem(SESSION_KEY)!==null)return SESSION_KEY;
 // Only sessions registered between the cloud clean-up and this rollout can
 // continue from the old key. No pilot used the student survey release.
 const raw=localStorage.getItem(PREVIOUS_SESSION_KEY);
 if(!raw)return SESSION_KEY;
 const old=JSON.parse(raw);
 if(old?.kind!=='alien-zoo'||old.version!==VERSION||old.release!=='stage-survey-v2'||
    !old.id||!(Date.parse(old.createdAt)>=Date.parse('2027-01-01T15:14:24Z')))return SESSION_KEY;
 const registration=JSON.parse(localStorage.getItem('az-cloud-v1-credential-'+old.id)||'null');
 if(!registration?.registered||!registration.token)return SESSION_KEY;
 try{localStorage.setItem(SESSION_KEY,raw);}catch{return PREVIOUS_SESSION_KEY;}
 return SESSION_KEY;
}
function loadSession(){if(reviewRequested||!validEntry)return null;try{const v=JSON.parse(localStorage.getItem(sessionStorageKey())||'null');if(v?.version!==VERSION)return null;v.chatHistory=v.chatHistory||[];for(const message of v.chatHistory)if(message.status==='pending')message.status='failed';
 return v}catch{return null}}
function persist(){
 if(reviewRequested)return;
 try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));if(s)localStorage.setItem(SESSION_KEY,JSON.stringify(s));else localStorage.removeItem(SESSION_KEY)}
 catch{showToast('本机存储不足，请勿关闭页面，等待云端确认。')}
 if(s)window.AlienCloud?.queue(s);
}
function esc(t){return String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]))}
function showToast(t){const e=document.getElementById('toast');e.textContent=t;e.style.display='block';setTimeout(()=>e.style.display='none',3000)}
function emit(type,data={}){if(!s)return;s.events.push({type,time:new Date().toISOString(),stage:s.stage,round:type==='feeding_complete'?s.rounds.length:s.rounds.length+1,...data});persist()}
function outcome(x,difficulty){if(difficulty==='basic')return x[1]===6?-2:Math.floor(((x[1]+1)*[0,6,7,8,0,0,0][x[3]]+3)/6)-2;
  const dose=x[1],partner=x[3],third=x[2];if(dose===6&&partner>=4)return -3;
  const w=[0,.7,1.2,1.48,.55,.1,-.12][partner];return Math.max(-3,Math.min(8,Math.round((dose+1)*w+(third-2)*.56-2.6)))}
function foodCards(recipe,compact=true){return `<div class="recipe-mini">${recipe.map((n,i)=>`<span class="food" title="${foods[i].name}"><span class="emoji">${foods[i].icon}</span>${compact?'':`<span>${foods[i].name}</span>`}<b>×${n}</b></span>`).join('')}</div>`}
function recipeTable(rows){return `<div class="table-scroll"><table class="table-recipes"><thead><tr><th>轮次</th><th>食谱（名称＋图标＋份数）</th><th>数量变化</th></tr></thead><tbody>${rows.map(r=>{const delta=rowPopulationChange(r);return `<tr><td>${esc(r.id)}</td><td>${foodCards(r.x,false)}</td><td><b class="${delta>0?'success':delta<0?'error':''}">${delta>0?'+':''}${delta}</b></td></tr>`;}).join('')}</tbody></table></div>`}
function configPanel(){return `<details id="researcher" ${settings.researcher?'open':''}><summary>研究者设置</summary><div class="settings" style="margin-top:13px">
<label>规则难度<select id="setDifficulty"><option value="advanced" ${settings.difficulty==='advanced'?'selected':''}>进阶：三种植物参与规则</option><option value="basic" ${settings.difficulty==='basic'?'selected':''}>基础：两种植物参与规则</option></select></label>
<div><b>AI连接</b><p>真实AI对话 · 由服务器连接</p></div>
<label>API 后端地址<input id="setApiBase" type="url" readonly value="${esc(settings.apiBase)}" placeholder="https://your-server.example"></label>
<label>每轮限时<select id="setTimed"><option value="no" ${!settings.timed?'selected':''}>关闭</option><option value="yes" ${settings.timed?'selected':''}>开启：120秒／轮</option></select></label>
</div><div class="buttons"><button class="secondary" data-do="save-settings">保存设置</button><button class="ghost" data-do="reset">重置本机记录</button></div>
<p class="muted">仅用于预测试。正式版需要由服务器分组、保存数据、计算结果并锁定一次性参与链接。API密钥仅存服务器。</p></details>`}
function home(){showParticipantSession();
 if(s?.stage==='exited')return locked('你已退出本次任务。');if(s)return render();
 const resume=!!s;
 app.innerHTML=`<section class="card intro-card"><span class="section-kicker">外星饲养站</span><h2>欢迎来到外星饲养站</h2><p>你要照顾一群叫“星绒兽”的外星小动物。从20只开始，通过10次投喂，尽量让它们达到55只。</p>${STAGES?missionIntro():''}<p>每轮从5种植物中选择份数，每种可选0—6份。${assignedMode==='delegation'?'AI会提供完整食谱建议，你可以填入食谱，也可以自行修改。':'请先与AI交流并决定食谱。'}</p><div class="buttons"><button data-do="${resume?'resume':'start'}">${resume?'继续任务':'开始游戏'}</button></div></section>${isManaging?'<section class="card"><a href="researcher.html">返回研究者工作台</a>'+configPanel()+'</section>':''}`;
}
function exitOrigin(){if(s?.stage!=='exited')return null;const from=s.exit_info?.from||[...(s.events||[])].reverse().find(e=>e.type==='session_exited'&&e.from&&e.from!=='exited')?.from;return ['play','feedback','test','done','final_recipe_selection','final_recipe_display',...FLOW_STEPS.map(x=>x.id)].includes(from)?from:null;}
function locked(reason){if(s?.consent?.decision==='declined'){app.innerHTML='<section class="card lock"><h2>您未同意参与</h2><p>本次任务已停止，您可以关闭页面。</p><button type="button" class="ghost" data-do="recover-exit">返回知情同意</button></section>';return;}const recoverable=!!exitOrigin();app.innerHTML=`<section class="card lock"><h2>本次任务已结束</h2><p>${esc(reason)}</p>${recoverable?'<p>如果是误操作，可继续原任务，已保存的内容会保留。如果决定退出，直接关闭页面即可。</p><button data-do="recover-exit">误退出，继续原任务</button>':''}${isManaging?'<a href="researcher.html">返回研究者工作台</a><button class="secondary" data-do="reset">重置本机记录</button>':''}</section>`;}
function recoverExit(){const from=exitOrigin();if(!from)return;if(pending){showToast('上一条AI请求正在结束，请稍后再继续。');return}const exitEvent=[...(s.events||[])].reverse().find(e=>e.type==='session_exited');const resumedAt=new Date().toISOString();s.interruptions=s.interruptions||[];s.interruptions.push({from,exited_at:s.exit_info?.at||exitEvent?.time||null,resumed_at:resumedAt,kind:'participant_resumed_after_exit'});s.stage=from;s.flow_status=from==='done'?'walkthrough_complete_with_placeholders':'in_progress';if(s.flow_steps?.[s.flow_current]&&from!=='done'){s.flow_steps[s.flow_current].status=s.flow_steps[s.flow_current].placeholder?'placeholder_in_progress':'in_progress';s.flow_steps[s.flow_current].exited_at=null;}for(const m of s.chatHistory||[])if(m.status==='pending')m.status='failed';emit('session_resumed_after_exit',{restored_stage:from,exited_at:s.exit_info?.at||exitEvent?.time||null});s.exit_info=null;render();}
function makeSession(mode){return {version:VERSION,kind:'alien-zoo',release:PREVIEW?'stage-v4-preview':study?.release||'2026.12.20',is_test:!!reviewRequested||!window.AlienCloud||isManaging,entry_mode:entryGroup?'fixed':'random',id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),mode,createdAt:new Date().toISOString(),stage:'play',difficulty:settings.difficulty,aiMode:settings.aiMode,apiBase:settings.apiBase,timed:settings.timed,pack:START,lastDelta:null,rounds:[],history:[],events:[],draft:[0,0,0,0,0],...(mode==='augmentation'?{recipeSelection:{version:'b-selection-context-v1',selected:[false,false,false,false,false]}}:{}),goal:null,ai:null,aiSeen:false,aiAcknowledged:false,chatHistory:[],chatDraft:'',chatError:'',adoptedMessageId:null,roundStarted:Date.now(),tests:null}}
async function start(){if(reviewRequested&&!reviewAccess)return;if(s)return render();if(cloudStarting)return;let candidate=makeSession(assignedMode);if(window.AlienCloud){cloudStarting=true;try{const registered=await window.AlienCloud.begin(candidate.id,entryGroup?'fixed':'random',entryGroup||undefined);assignedMode=registered.group==='A'?'delegation':'augmentation';candidate=makeSession(assignedMode);candidate.id=registered.pid;if(!entryGroup)localStorage.setItem(ASSIGNMENT_KEY,assignedMode);}catch(error){showToast(error.message||'数据保存服务尚未接通，请重试。');return;}finally{cloudStarting=false;}}s=candidate;if(reviewAccess){s.entry_mode='review';s.review_only=true;s.test_label='researcher-review';}s.flow_version=FLOW_VERSION;s.flow_status='in_progress';s.flow_steps=Object.fromEntries(FLOW_STEPS.map(x=>[x.id,{label:x.label,placeholder:x.placeholder,status:'pending',entered_at:null,exited_at:null,responses:null,score:null,...(!x.placeholder?{data_ref:x.id==='feeding_game'?'rounds':x.id==='independent_test'?'tests':x.id}:{})}]));s.consent={obtained:false,status:'awaiting_decision',material_version:typeof STUDY2_CONSENT==='undefined'?null:STUDY2_CONSENT.version};emit('session_start',{mode:assignedMode,settings:{difficulty:s.difficulty,aiMode:s.aiMode},flow_version:FLOW_VERSION});enterFlow('consent');render()}
function startRound(){s.draft=[0,0,0,0,0];if(s.mode==='augmentation')s.recipeSelection={version:'b-selection-context-v1',selected:[false,false,false,false,false]};s.goal=null;s.ai=null;s.aiSeen=false;s.aiAcknowledged=false;s.roundStarted=Date.now();s.stage='play';s.chatError='';s.adoptedMessageId=null;s.selfDecideRound=null;emit('round_open');render()}
function rowPopulationChange(row){return row&&Number.isFinite(row.before)&&Number.isFinite(row.after)?row.after-row.before:row?.delta??null;}
function populationChange(){if(reviewAccess&&s?.stage==='feedback'&&!s.rounds.length)return 0;return s?.rounds?.length?rowPopulationChange(s.rounds[s.rounds.length-1]):s?.lastDelta??null;}
function clearAnimalRuntime(){animalObserver?.disconnect();animalObserver=null;if(animalTimer!==null)clearTimeout(animalTimer);animalTimer=null;if(animalFrame!==null)window.cancelAnimationFrame?.(animalFrame);animalFrame=null;}
function prepareAnimalMotion(row){
 clearAnimalRuntime();animalMotion=null;
 if(row.after===row.before||window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
 animalMotion={sessionId:s.id,round:row.id,before:row.before,after:row.after,change:row.after-row.before,status:'waiting',node:null};
}
function currentAnimalMotion(){return animalMotion&&s?.stage==='feedback'&&animalMotion.sessionId===s.id&&animalMotion.round===s.rounds[s.rounds.length-1]?.id&&animalMotion.status==='waiting'?animalMotion:null;}
function animalSkin(index){const coat=[1,2].includes(index%4)?'yellow':'green';return `<span class="animal-skin" data-coat="${coat}"><span class="animal-fallback">•ᴗ•</span><img class="animal-image" src="assets/sub/sub-${coat}-icon.png" alt="" width="30" height="30" loading="eager" decoding="async"></span>`;}
function animalImageEvent(event){const img=event.target;if(!img.matches?.('img.animal-image'))return;const skin=img.parentElement;if(event.type==='load'){img.hidden=false;skin.dataset.ready='true';return;}skin.dataset.ready='false';img.hidden=true;if(img.dataset.retried)return;img.dataset.retried='true';setTimeout(()=>{if(img.isConnected)img.src=img.getAttribute('src').split('?')[0]+'?retry=1';},1000);}
function newAnimals(n,motion=null){
 const count=Math.max(0,Math.min(140,n));
 const living=Array.from({length:count},(_,i)=>{const arriving=motion?.change>0&&i>=motion.before;return `<span class="critter${arriving?' arriving':''}" ${arriving?`style="--animal-delay:${(i-motion.before)*70}ms"`:''} aria-hidden="true">${animalSkin(i)}</span>`;}).join('');
 const lost=motion?.change<0?Math.min(motion.before-motion.after,140-count):0;
 return living+Array.from({length:lost},(_,i)=>`<span class="departing-critter" style="--animal-delay:${i*70}ms" aria-hidden="true"><span class="animal-alive-face">${animalSkin(count+i)}</span><span class="animal-dead-face">×_×</span></span>`).join('');
}
function finishAnimalMotion(){
 const motion=animalMotion;clearAnimalRuntime();if(!motion)return;motion.status='done';
 const node=motion.node;if(!node?.isConnected)return;
 node.dataset.phase='done';const count=node.querySelector('[data-animal-count]');if(count)count.textContent=String(motion.after);
 node.querySelectorAll('.departing-critter').forEach(critter=>critter.remove());node.querySelectorAll('.arriving').forEach(critter=>critter.classList.remove('arriving'));
}
function startAnimalMotion(){
 const motion=currentAnimalMotion();if(!motion||!motion.node?.isConnected)return;
 animalObserver?.disconnect();animalObserver=null;
 const creatures=motion.node.querySelector('.creatures'),height=creatures.getBoundingClientRect().height;
 if(height>0)creatures.style.minHeight=height+'px';
 motion.status='running';motion.node.dataset.phase='running';
 const count=motion.node.querySelector('[data-animal-count]');
 if(typeof window.requestAnimationFrame==='function'){
  let started=null;const update=time=>{if(animalMotion!==motion||motion.status!=='running'||!motion.node.isConnected)return;if(started===null)started=time;const fraction=Math.min(1,(time-started)/1500);count.textContent=String(motion.before+Math.round(motion.change*fraction));if(fraction<1)animalFrame=window.requestAnimationFrame(update);};
  animalFrame=window.requestAnimationFrame(update);
 }else count.textContent=String(motion.after);
 animalTimer=setTimeout(finishAnimalMotion,ANIMAL_MOTION_MS);
}
function observeAnimalMotion(){
 const motion=currentAnimalMotion();if(!motion)return;
 motion.node=app.querySelector('.animal-card[data-phase="waiting"]');if(!motion.node)return;
 const changed=motion.node.querySelector('.arriving,.departing-critter');if(!changed)return finishAnimalMotion();
 if(typeof window.IntersectionObserver==='function'){
  animalObserver=new window.IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting&&entry.intersectionRatio>=0.4))startAnimalMotion();},{threshold:0.4});animalObserver.observe(changed);
 }else startAnimalMotion();
}
const phaseAt=n=>STAGES?.find(p=>p.start<=n&&n<=p.end);
function phaseLabel(p){return p.min?'增加 '+p.min+'—'+p.max+' 只':'尽可能多地增加'}
function phaseState(p,rows){
 const slice=rows.slice(p.start-1,p.end);
 const hit=slice.findIndex(r=>rowPopulationChange(r)>=p.min&&rowPopulationChange(r)<=p.max);
 return {name:p.name,start:p.start,end:p.end,min:p.min,max:p.max,firstHit:hit<0?null:p.start+hit,
  status:hit>=0?'已完成':rows.length>=p.end?'未达标':rows.length+1>=p.start?'进行中':'待开始'};
}
function missionState(rows,count){
 const phases=STAGES.filter(p=>p.min).map(p=>phaseState(p,rows));
 const completed=phases.filter(p=>p.firstHit).length;
 return {phases,completed,quantityMet:count>=TARGET,allMet:rows.length===LIMIT&&completed===3&&count>=TARGET};
}
function missionIntro(){
 return '<p>投喂目标会分阶段变化，喂养规律始终不变。同一份食谱可以重复使用。未达标也可以继续，任务表现不影响报酬。</p>'+missionGuide();
}
function missionGuide(round=0){
 const expanded=round&&app.querySelector('.mission-guide[open]')?.dataset.round===String(round);
 const steps=STAGES.map(p=>{
  const span=p.start===p.end?''+p.start:p.start+'–'+p.end;
  const state=round&&p.min?phaseState(p,s.rounds):null;
  const status=state?.firstHit?'已完成':state?.status==='未达标'?'未达标':'';
  return `<li><span>第 ${span} 轮</span><strong>${p.min?phaseLabel(p):'尽量多增加'}</strong>${status?'<span>'+status+'</span>':''}</li>`;
 }).join('');
 return `<details class="mission-guide" data-round="${round}"${expanded?' open':''}>
 <summary>全部任务说明</summary><div>
 <p>完成 ${LIMIT} 轮投喂，争取养到 ${TARGET} 只。中间有三个阶段，每个阶段两轮，任一轮的增量落在指定范围内就算完成。</p>
 <ul>${steps}</ul>
 <p>已完成的阶段不会因后续结果而失效。提前达到 ${TARGET} 只也请喂满 ${LIMIT} 轮。</p>
 </div></details>`;
}
function missionSummary(){
 const state=missionState(s.rounds,s.pack);
 return `<p class="mission-end">三个阶段完成了 ${state.completed} 个。${state.allMet?'数量目标和阶段任务均已完成。':'未完成全部饲养目标，不影响实验报酬。'}</p>`;
}
function currentMission(n){
 const p=phaseAt(n);
 if(n===LIMIT)return {title:'最后一次喂养',detail:'根据之前的经验，尽量增加星绒兽的数量。',short:'最后一轮，尽量多增加'};
 if(!p.min)return {title:'尽量增加星绒兽的数量',detail:'尝试不同的食物搭配，观察星绒兽的数量变化。',short:'尽量多增加'};
 if(phaseState(p,s.rounds).firstHit)return {title:'✓ 本阶段目标已完成',detail:'可以沿用之前的食谱，也可以尝试新的搭配。',short:'本阶段目标已完成'};
 const detail=n===p.start?p.story+'<span>第'+p.start+'、'+p.end+'轮达到一次即可。</span>':'上一轮没有达到目标，这轮可以再试一次。';
 return {title:'本轮目标　'+phaseLabel(p),detail,short:phaseLabel(p)};
}
function missionBar(){
 const feedback=s.stage==='feedback',n=Math.max(1,s.rounds.length+(feedback?0:1));
 const current=feedback?null:currentMission(n);
 const progress=Math.min(s.pack,TARGET);
 return `<section class="goal mission" aria-label="任务目标">
 <div class="mission-totals"><span>第 <b>${n}</b> / ${LIMIT} 轮</span><span>当前 <b>${s.pack}</b> / ${TARGET} 只</span></div>
 <div class="meter" role="progressbar" aria-label="星绒兽数量" aria-valuenow="${progress}" aria-valuemax="${TARGET}" aria-valuetext="当前 ${s.pack} 只，目标 ${TARGET} 只"><span style="width:${progress/TARGET*100}%"></span></div>
 ${current?`<h2 class="mission-head">${current.title}</h2><p>${current.detail}</p>`:n===LIMIT?missionSummary():''}
 </section>`;
}
function missionFeedback(change){
 const n=s.rounds.length,p=phaseAt(Math.max(n,1));
 if(n===LIMIT)return '投喂已结束，请进入独立测试。';
 if(!p.min)return n===p.end?'下一轮会有新的投喂目标。':'请对照食谱和结果，再决定下一轮的选择。';
 const hit=phaseState(p,s.rounds).firstHit;
 if(hit)return hit===n?'本阶段目标已完成。':'第'+hit+'轮已达标，本阶段仍算完成。';
 const comparison=change>p.max?'高于':'低于';
 return '本轮增长'+comparison+'目标范围。'+(n===p.end?'本阶段已结束，可以继续投喂。':'下一轮还可以再试一次。');
}
function roundMetrics(round,row){
 const phase=phaseAt(round),d=rowPopulationChange(row),prev=s.rounds[s.rounds.length-1];
 const turns=s.chatHistory.filter(m=>m.round===round&&m.role==='user');
 const first=turns[0],reply=s.chatHistory.find(m=>m.round===round&&m.role==='assistant');
 const base=reply&&s.events.find(e=>e.message_id===reply.requestId&&e.type==='ai_requested')?.recipe;
 const changed=x=>x.flatMap((v,i)=>v===row.x[i]?[]:[i+1]);
 const earlier=s.rounds.find(r=>!changed(r.x).length);
 const state=phase.min?phaseState(phase,[...s.rounds,row]):null;
 return {phase:phase.name,targetMin:phase.min??null,targetMax:phase.max??null,
  targetHit:phase.min?d>=phase.min&&d<=phase.max:null,phaseFirstHit:state?.firstHit??null,
  attemptsToHit:state?.firstHit?state.firstHit-phase.start+1:null,phaseChanged:round===phase.start,
  repeatedFrom:earlier?.id??null,plantsChanged:prev?changed(prev.x):null,
  firstQuestionAt:first?.at??null,firstQuestionMs:first?Math.max(0,Date.parse(first.at)-s.roundStarted):null,
  changedAfterReply:reply?s.events.some(e=>e.round===round&&e.type==='recipe_input'&&e.time>=reply.at):null,
  changedSinceQuestion:base?changed(base):null};
}

function goalBar(){if(STAGES)return missionBar();const remaining=Math.max(0,LIMIT-s.rounds.length);return `<section class="goal" aria-label="任务目标"><div class="row between"><b class="goal-title">目标：${TARGET}只星绒兽</b><span class="goal-summary">当前 <b>${s.pack}</b> 只 · 剩余 ${remaining} 轮</span></div><div class="meter"><span style="width:${Math.min(100,Math.max(0,(s.pack-START)/(TARGET-START)*100))}%"></span></div><small>${s.pack>=TARGET?'已达到目标，请继续完成剩余轮次。':`距离目标还差 ${TARGET-s.pack} 只。`}</small></section>`}
function recipeInputs(){return `<div class="plants">${foods.map((f,i)=>{const value=s.draft[i],validValue=Number.isInteger(value)&&value>=0&&value<=6,unselected=s.mode==='augmentation'&&s.recipeSelection?.selected?.[i]!==true,placeholder=unselected||!validValue;return `<div class="plant"><b>${f.name}</b><span class="icon">${f.icon}</span>${quantityWheelMarkup(i,f,value)}<details class="quantity-direct"><summary>点选数字</summary><select id="p${i}" aria-label="${f.name}份数">${placeholder?`<option value="" disabled hidden selected>${validValue?value:'请选择'}</option>`:''}${Array.from({length:7},(_,n)=>`<option value="${n}" ${!placeholder&&value===n?'selected':''}>${n}</option>`).join('')}</select></details><span class="note">上下滑动 · 0—6份</span></div>`;}).join('')}</div>`}

function assistantPanel(includeRoundControls=true){
 const messages=s.chatHistory||[];
 return `<div class="chat-log" role="log" aria-label="AI对话记录" aria-live="polite">${messages.length?messages.map(m=>`<article class="chat-message ${m.role==='user'?'chat-user':'chat-assistant'}"><div class="chat-meta"><b>${m.role==='user'?'你':'AI助手'}</b><span>第${m.round}轮${m.role==='assistant'?(STAGES&&m.ruleChecked?' · AI与规则核对':' · 真实AI'):''}</span></div><p class="chat-text">${esc(m.content)}</p>${s.mode==='delegation'&&m.recipe?foodCards(m.recipe,false):''}${m.role==='assistant'&&m.recipe&&s.mode==='delegation'&&m.round===s.rounds.length+1?`<button class="secondary" data-do="adopt" data-message-id="${esc(m.id)}" ${pending?'disabled':''}>一键填入食谱</button>`:''}${m.status==='failed'?'<small class="error">这条消息未获得AI回复。</small>':''}</article>`).join(''):''}${pending?'<div class="chat-waiting" role="status"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span> AI正在回复…</div>':''}</div><div class="chat-error" role="alert">${s.chatError?esc(s.chatError)+' <button class="ghost" data-do="retry-chat">重试上一条</button>':''}</div><form id="chatForm" class="chat-composer">${s.mode==='delegation'?`<div class="chat-shortcuts"><span class="muted">快捷提问</span><button type="button" class="secondary" data-do="fill-recipe-prompt" ${pending?'disabled':''}>请给我提供一份成功喂养的食谱。</button></div>`:''}<label class="sr-only" for="chatInput">向AI发送消息</label><textarea id="chatInput" rows="3" maxlength="2000" placeholder="输入你想问AI的问题…" ${pending?'disabled':''}>${esc(s.chatDraft||'')}</textarea><div class="row between"><small>Enter发送 · Shift+Enter换行</small><button type="submit" ${pending?'disabled':''}>${pending?'回复中…':'发送'}</button></div></form>${includeRoundControls?roundAIControls():''}`;
}
function roundAIControls(){return `${canChooseSelfDecision()&&!hasRoundReply()?`<div class="self-decide-option"><button type="button" class="ghost" data-do="self-decide" ${pending||selfDeciding()?'disabled':''}>${selfDeciding()?'本轮自行决定（已选择）':'本轮自行决定，不咨询AI'}</button></div>`:''}${hasRoundReply()?`<label class="row chat-ack"><input type="checkbox" id="aiAck" ${s.aiAcknowledged?'checked':''}><span>我已查看本轮AI回复</span></label>`:''}`;}
function mobileChat(){return ['delegation','augmentation'].includes(s?.mode)&&s.stage==='play'&&!!mobileChatMedia?.matches}
function releaseChatInert(){for(const [node,wasInert]of chatSheet.inertNodes)if(!wasInert)node.removeAttribute('inert');chatSheet.inertNodes=[];}
function lockChatBackground(){
 releaseChatInert();
 const card=app.querySelector('.chat-sheet-card');
 const nodes=[...app.children].filter(node=>node!==card);
 if(card)nodes.push(...[...card.children].filter(node=>!node.classList.contains('chat-sheet-surface')&&!node.classList.contains('chat-sheet-backdrop')));
 nodes.push(...document.querySelectorAll('body > header,body > #gameConnection'));
 for(const node of nodes){chatSheet.inertNodes.push([node,node.hasAttribute('inert')]);node.setAttribute('inert','');}
}
function updateChatViewport(){
 const surface=document.getElementById('aiChatSheet');if(!surface||!chatSheet.open)return;
 const viewport=window.visualViewport;
 surface.style.setProperty('--chat-sheet-max-height',Math.max(140,(viewport?.height||window.innerHeight)-12)+'px');
 surface.style.setProperty('--chat-sheet-bottom',Math.max(0,window.innerHeight-(viewport?.height||window.innerHeight)-(viewport?.offsetTop||0))+'px');
}
function syncChatLayout(){
 const surface=document.getElementById('aiChatSheet'),opener=app.querySelector('[data-do="open-ai-sheet"]');if(!surface)return;
 if(!mobileChat()&&chatSheet.open)closeChatSheet(false);
 const mobile=mobileChat();surface.closest('.chat-sheet-card').classList.toggle('mobile-chat-layout',mobile);surface.hidden=mobile&&!chatSheet.open;
 const close=surface.querySelector('[data-do="close-ai-sheet"]');if(close)close.hidden=!mobile;
 if(mobile){surface.setAttribute('role','dialog');surface.setAttribute('aria-labelledby','aiSheetTitle');}else{surface.removeAttribute('role');surface.removeAttribute('aria-labelledby');}
 if(chatSheet.open){surface.setAttribute('aria-modal','true');lockChatBackground();updateChatViewport();const log=surface.querySelector('.chat-log');if(log)log.scrollTop=chatSheet.logTop??log.scrollHeight;surface.querySelector('[data-do="close-ai-sheet"]')?.focus({preventScroll:true});}else surface.removeAttribute('aria-modal');
 const backdrop=app.querySelector('.chat-sheet-backdrop');if(backdrop)backdrop.hidden=!chatSheet.open;
 if(opener){opener.hidden=!mobile;opener.setAttribute('aria-expanded',String(chatSheet.open));}
}
function openChatSheet(){
 if(!mobileChat()||chatSheet.open)return;
 const surface=document.getElementById('aiChatSheet');if(!surface)return;
 chatSheet.scrollX=window.scrollX;chatSheet.scrollY=window.scrollY;chatSheet.focusReturn=app.querySelector('[data-do="open-ai-sheet"]');
 const body=document.body;chatSheet.bodyStyles={position:body.style.position,top:body.style.top,left:body.style.left,width:body.style.width,overflow:body.style.overflow,paddingRight:body.style.paddingRight};
 const scrollbarGap=window.innerWidth-document.documentElement.clientWidth;
 if(scrollbarGap>0&&document.documentElement.clientWidth>0)body.style.paddingRight=(parseFloat(getComputedStyle(body).paddingRight)||0)+scrollbarGap+'px';
 body.style.position='fixed';body.style.top=-chatSheet.scrollY+'px';body.style.left=-chatSheet.scrollX+'px';body.style.width='100%';body.style.overflow='hidden';
 chatSheet.open=true;syncChatLayout();emit('ai_sheet_opened');
}
function closeChatSheet(restoreFocus=true){
 if(!chatSheet.open)return;
 const surface=document.getElementById('aiChatSheet'),input=document.getElementById('chatInput'),log=surface?.querySelector('.chat-log');
 if(log)chatSheet.logTop=log.scrollTop;
 if(s&&input){s.chatDraft=input.value;if(document.activeElement===input)input.blur();}
 chatSheet.open=false;releaseChatInert();
 if(surface){surface.hidden=mobileChat();surface.removeAttribute('aria-modal');}
 const backdrop=app.querySelector('.chat-sheet-backdrop');if(backdrop)backdrop.hidden=true;
 const opener=app.querySelector('[data-do="open-ai-sheet"]');opener?.setAttribute('aria-expanded','false');
 if(chatSheet.bodyStyles)Object.assign(document.body.style,chatSheet.bodyStyles);chatSheet.bodyStyles=null;
 window.scrollTo({left:chatSheet.scrollX,top:chatSheet.scrollY,behavior:'instant'});
 if(restoreFocus&&(chatSheet.focusReturn?.isConnected||opener))(chatSheet.focusReturn?.isConnected?chatSheet.focusReturn:opener).focus({preventScroll:true});
 emit('ai_sheet_closed');
}
function responsiveAssistantCard(){return `<section class="card conversation-card chat-sheet-card" aria-labelledby="conversationHeading"><span class="section-kicker">AI助手</span><h2 id="conversationHeading">向AI询问什么？</h2><p class="muted">${s.mode==='delegation'?'你可以请AI提供一份本轮食谱，再决定是否采用。':'还没想好食谱，也可以先和AI讨论；填写后可以继续追问，食谱由你决定。'}</p><button type="button" class="chat-sheet-open" data-do="open-ai-sheet" aria-haspopup="dialog" aria-controls="aiChatSheet" aria-expanded="false" hidden>打开AI助手</button><p class="chat-round-status" aria-live="polite">${pending?'AI正在回复，你可以稍后打开查看。':hasRoundReply()?'已收到本轮AI回复，可以打开查看。':'可随时打开AI助手，继续当前对话。'}</p><div class="chat-sheet-backdrop" data-do="close-ai-sheet" aria-hidden="true" hidden></div><div class="chat-sheet-surface" id="aiChatSheet"><div class="chat-sheet-heading"><h3 id="aiSheetTitle">AI助手${STAGES?' · '+currentMission(s.rounds.length+1).short:''}</h3><span class="chat-recipe-status" role="status"></span><button type="button" class="ghost" data-do="close-ai-sheet" aria-label="关闭AI助手" hidden>关闭</button></div><div class="chat-sheet-body">${assistantPanel(false)}</div></div><div class="chat-round-controls">${roundAIControls()}</div></section>`;}
mobileChatMedia?.addEventListener('change',()=>syncChatLayout());
window.visualViewport?.addEventListener('resize',updateChatViewport);
window.visualViewport?.addEventListener('scroll',updateChatViewport);
document.addEventListener('keydown',event=>{
 if(!chatSheet.open)return;
 if(event.key==='Escape'){event.preventDefault();closeChatSheet();return;}
 if(event.key!=='Tab')return;
 const surface=document.getElementById('aiChatSheet');
 const controls=[...surface.querySelectorAll('button:not(:disabled),textarea:not(:disabled),input:not(:disabled),a[href]')].filter(node=>node.tabIndex>=0&&!node.hidden&&!node.closest('[hidden]'));
 const first=controls[0],last=controls[controls.length-1];if(!first)return;
 if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus({preventScroll:true});}
 else if(!event.shiftKey&&document.activeElement===last||!surface.contains(document.activeElement)){event.preventDefault();first.focus({preventScroll:true});}
});
function hasRoundReply(){return s?.ai?.source==='real'&&s.ai.round===s.rounds.length+1}
function completedAIConsultationRounds(){return new Set((s?.rounds||[]).filter(r=>r.aiSource==='real'&&r.aiConsulted!==false).map(r=>r.id)).size}
function optionalAfterMinimum(){return s?.mode==='augmentation'||(!!STAGES&&s?.mode==='delegation')}
function canChooseSelfDecision(){return optionalAfterMinimum()&&completedAIConsultationRounds()>=MIN_AI_ROUNDS}
function selfDeciding(){return canChooseSelfDecision()&&s.selfDecideRound===s.rounds.length+1&&!hasRoundReply()}
function canFeed(){return s?.stage==='play'&&!pending&&((hasRoundReply()&&s.aiAcknowledged)||selfDeciding())}
function feedingHint(){return s.mode==='delegation'&&!canChooseSelfDecision()?'请先查看并确认AI回复，再提交本轮食谱。你可以自行修改AI建议。':hasRoundReply()?'请查看并确认本轮AI反馈，再决定食谱并投喂。':!canChooseSelfDecision()?'请先与AI交流，并查看确认本轮回复后投喂。':selfDeciding()?'本轮由你自行决定食谱。你仍可向AI提问，下一轮也可以重新咨询。':'你可以向AI提问，或选择“本轮自行决定，不咨询AI”后投喂。'}
function animalPanel(currentRound=false){
 const motion=currentRound?currentAnimalMotion():null,change=populationChange();
 const label=change===null?'':change===0?`${currentRound?'本轮':'上一轮'}数量不变`:`${currentRound?'本轮':'上一轮'}${change>0?'增加':'减少'} ${Math.abs(change)} 只`;
 return `<section class="card animal-card${motion?' animal-motion':''}" ${motion?`data-phase="waiting" data-motion="${change>0?'increase':'decrease'}"`:''}><div class="row between"><h2>星绒兽</h2><span class="large"><span data-animal-count>${motion?motion.before:s.pack}</span><small> 只</small></span></div>${label?`<p class="delta ${change<0?'down':'up'}">${label}</p>`:''}<div class="zoo"><div class="creatures" aria-label="当前共有${s.pack}只星绒兽">${newAnimals(s.pack,motion)}</div>${motion?`<span class="animal-change-burst" aria-hidden="true">${change>0?'+':''}${change}</span>`:''}</div></section>`;
}
function renderPlay(){
 const n=s.rounds.length+1;
 const enteringRound=STAGES&&!app.querySelector('.mission-guide[data-round="'+n+'"]');
 if(chatSheet.open){const log=app.querySelector('.chat-log');if(log)chatSheet.logTop=log.scrollTop;}
 const recipe=`<section class="card recipe-card" aria-labelledby="recipeHeading"><span class="section-kicker">本轮选择</span><h2 id="recipeHeading">请选择你此轮的食谱</h2>${STAGES?'<p class="recipe-mission">'+currentMission(n).short+'</p>':''}${recipeInputs()}<div id="formError" class="error" aria-live="polite"></div></section>`;
 const heading=STAGES?`<div class="mission-tools">${missionGuide(n)}<button class="exit-button" data-do="exit">退出任务</button></div>`:`<div class="row between round-heading"><span class="tag">第 ${n} / ${LIMIT} 轮</span><button class="exit-button" data-do="exit">退出任务</button></div>`;
 app.innerHTML=`${heading}${goalBar()}${historyPanel()}${responsiveAssistantCard()}${recipe}<section class="card feeding-card">${feedControls()}</section>${animalPanel()}`;
 syncChatLayout();updateClock();
 if(enteringRound&&!chatSheet.open)window.scrollTo({top:0,left:0,behavior:'auto'});
}
function historyPanel(){return `<section class="card history-card" aria-labelledby="historyHeading"><h2 id="historyHeading">投喂记录</h2>${s.rounds.length?recipeTable(s.rounds):'<p class="muted">完成首次投喂后，这里会显示你的食谱和结果。</p>'}</section>`}
function feedControls(){return `<div class="buttons feed-actions">${isManaging?'<button class="secondary" data-do="export">导出记录</button>':''}<button data-do="feed" ${!canFeed()?'disabled':''}>确认投喂</button></div>${s.timed?'<div id="clock" class="muted" aria-live="polite"></div>':''}<p class="muted" id="feedingHint" aria-live="polite">${feedingHint()}</p>`}
function updateClock(){if(ticker)clearInterval(ticker);if(!s?.timed||s.stage!=='play')return;const clock=document.getElementById('clock');if(!clock)return;function tick(){if(s?.stage!=='play'){clearInterval(ticker);return}const elapsed=Math.floor((Date.now()-s.roundStarted)/1000);const remaining=120-elapsed;clock.textContent=remaining>=0?`本轮剩余：${remaining}秒`:'本轮已超时，已记录用时。';if(remaining===-1){emit('round_time_limit_reached')}}tick();ticker=setInterval(tick,1000)}
function renderFeedback(){const change=populationChange();app.innerHTML=`${goalBar()}${historyPanel()}<section class="card"><h2>本轮结果</h2><p class="delta ${change>=0?'up':'down'}">${change===0?'本轮数量不变':`小动物${change>0?'增加':'减少'} ${Math.abs(change)} 只`}，目前共 ${s.pack} 只。</p><p>${STAGES?missionFeedback(change):'请对照食谱与结果，再决定下一轮的选择。'}</p><div class="buttons"><button data-do="next">${s.rounds.length>=LIMIT?'进入独立测试':'继续投喂'}</button>${isManaging?'<button class="secondary" data-do="export">导出记录</button>':''}</div></section>${animalPanel(true)}`;observeAnimalMotion();}
// Ownership refers to the participant's full executed recipe set after independent testing.
function executedRecipesValid(){return Array.isArray(s.rounds)&&s.rounds.length===LIMIT&&s.rounds.every((row,i)=>row&&row.id===`R${i+1}`&&Array.isArray(row.x)&&row.x.length===foods.length&&row.x.every(n=>Number.isInteger(n)&&n>=0&&n<=6));}
function postTestComplete(){if(reviewAccess)return true;return s.tests?.phase==='complete'&&!!s.tests.score&&s.flow_steps?.independent_test?.status==='completed';}
function ownershipTargetValid(){if(reviewAccess)return true;const target=s.ownership_target;return postTestComplete()&&executedRecipesValid()&&(!target||(target.kind==='all_executed_recipes'&&target.participant_id===s.id&&target.mode===s.mode&&target.source==='rounds.x'&&Array.isArray(target.round_ids)&&target.round_ids.length===LIMIT&&target.round_ids.every((id,i)=>id===s.rounds[i].id)));}
function prepareOwnershipReview(){if(reviewAccess)return true;if(!ownershipTargetValid())return false;if(!s.ownership_target){s.ownership_target={version:'all-executed-recipes-v1',kind:'all_executed_recipes',participant_id:s.id,mode:s.mode,source:'rounds.x',round_ids:s.rounds.map(row=>row.id)};emit('ownership_target_set',{kind:'all_executed_recipes',source:'rounds.x',round_ids:[...s.ownership_target.round_ids]});}return true;}
function renderRecipeError(){app.innerHTML=`<section class="card"><h2>食谱记录暂时无法核对</h2><p role="alert">十轮投喂记录、独立测试状态或食谱关联信息缺失或不一致，暂不能继续。请联系研究者核对；已保存的原始记录会保留。</p><div class="buttons"><button class="secondary" data-do="recipe-recheck">重新核对</button><button class="secondary" data-do="export">导出本次记录</button><button class="ghost" data-do="exit">退出流程</button></div></section>`;}
function ownershipReview(){return `<section class="card ownership-review" id="ownershipRecipePanel" role="region" aria-labelledby="ownershipReviewHeading"><div class="ownership-panel-heading"><h2 id="ownershipReviewHeading">10轮食谱</h2><button class="ghost ownership-close" type="button" data-ownership="close">返回作答</button></div><div class="ownership-recipe-list" role="region" aria-label="全部10轮食谱记录" tabindex="0"><div class="ownership-recipe-grid">${(reviewAccess?.exampleRounds||s.rounds).map((row,i)=>`<article class="ownership-recipe-card" data-round="${esc(row.id)}"><h3>第${i+1}轮</h3>${foodCards(row.x,false)}</article>`).join('')}</div></div></section>`;}
function resumeLegacyRecipeStage(){if(!ownershipTargetValid()||!s.flow_steps?.psychological_ownership)return renderRecipeError();const from=s.stage;s.flow_current='psychological_ownership';s.stage='psychological_ownership';s.flow_steps.psychological_ownership.placeholder=false;emit('ownership_review_replaced_selection',{from,kind:'all_executed_recipes'});return renderQuestionnaire();}
function studyConfig(){return s.stage==='visual_difference'?STUDY2_SCALES.graphics:STUDY2_SCALES.scales[s.stage];}
function scaleLabel(label){return esc(label).replace(/^(非常|有点|强烈|完全)(不同意|同意)$/,'$1<wbr>$2');}
function questionnaireScaleGuide(cfg){return `<div class="study-scale-head" aria-hidden="true"><span></span><div class="study-scale-head-options" style="--option-count:${cfg.options.length}">${cfg.options.map(option=>`<div><b>${esc(option.value)}</b>${option.label?`<span>${scaleLabel(option.label)}</span>`:''}</div>`).join('')}</div></div>`;}
function questionnaireOptions(question,cfg,answers){return `<div class="study-response-options" style="--option-count:${cfg.options.length}">${cfg.options.map(option=>`<label class="study-response"><input type="radio" name="${question.id}" value="${esc(option.value)}" aria-label="${esc(String(option.value)+(option.label&&String(option.value)!==option.label?' '+option.label:''))}" ${answers[question.id]===option.value?'checked':''} required><span class="study-response-value">${esc(option.value)}</span>${option.label&&String(option.value)!==option.label?`<span class="study-response-label">${esc(option.label)}</span>`:''}</label>`).join('')}</div>`;}
function questionnaireEndpoints(cfg){const first=cfg.options[0],last=cfg.options[cfg.options.length-1];return `<div class="study-scale-endpoints" aria-hidden="true"><span>${esc(first.value)} ${esc(first.label)}</span><span>${esc(last.value)} ${esc(last.label)}</span></div>`;}
function renderQuestionnaire(){
 if(s.stage==='psychological_ownership'&&!ownershipTargetValid())return renderRecipeError();
 const cfg=studyConfig(),step=s.flow_steps[s.stage],graphics=s.stage==='visual_difference';
 if(step.source_version&&step.source_version!==STUDY2_SCALES.version){app.innerHTML='<section class="card"><h2>作答版本需要核对</h2><p role="alert">本次记录使用的条目版本与当前页面不同。请联系研究者；原有作答会保留。</p><button data-do="export">导出本次记录</button></section>';return;}
 step.placeholder=false;step.source_version=STUDY2_SCALES.version;step.item_ids=cfg.questions.map(question=>question.id);step.material_source=graphics?{kind:'existing_graphics',reference:cfg.source}:{kind:'docx',name:STUDY2_SCALES.source_name,sha256:STUDY2_SCALES.source_sha256};step.response_format=graphics?{type:'same_different',values:cfg.options.map(x=>x.value)}:{type:'likert',min:cfg.min,max:cfg.max,labels:cfg.options};
 if(s.stage==='psychological_ownership'&&!prepareOwnershipReview())return renderRecipeError();
 const answers=step.draft||step.responses||{},title=graphics?'图形判断':'请根据实际情况作答';
 const form=`<form id="studyForm" class="${graphics?'study-form-graphics':'study-form-likert'}" data-stage="${esc(s.stage)}" novalidate>${cfg.lead_in?`<p class="study-lead-in">${esc(cfg.lead_in)}</p>`:''}${graphics?'':questionnaireScaleGuide(cfg)}${cfg.questions.map(question=>{const text=graphics?'请判断两组符号是否完全相同。':question.text;return `<fieldset class="study-question" data-question="${esc(question.id)}" aria-labelledby="study-${esc(s.stage)}-${esc(question.id)}"><div class="study-question-body"><div class="study-question-statement"><p class="study-question-text" id="study-${esc(s.stage)}-${esc(question.id)}">${esc(text)}</p>${graphics?`<div class="study-symbol-pair"><div>${esc(question.left)}</div><div>${esc(question.right)}</div></div>`:''}</div><div class="study-question-answers">${questionnaireOptions(question,cfg,answers)}${graphics?'':questionnaireEndpoints(cfg)}</div></div></fieldset>`;}).join('')}<p id="studyFormError" class="error" role="alert"></p><div class="buttons"><button type="submit">提交并继续</button><button type="button" class="ghost" data-do="exit">退出流程</button></div></form>`;
 if(s.stage==='psychological_ownership')app.innerHTML=`<section class="card ownership-introduction"><h2>任务体验</h2><p class="study-instructions">${esc(cfg.intro)}</p></section><div class="ownership-layout">${ownershipReview()}<section class="card ownership-questionnaire" id="ownershipQuestions"><button class="secondary ownership-open" type="button" data-ownership="open" aria-haspopup="dialog" aria-controls="ownershipRecipePanel" aria-expanded="false">查看全部10轮食谱</button><h2>请根据实际感受作答</h2>${form}</section></div>`;
 else app.innerHTML=`<section class="card study-questionnaire"><h2>${title}</h2><p class="study-instructions">${esc(cfg.intro)}</p>${form}</section>`;
 document.getElementById('studyForm').addEventListener('submit',event=>{event.preventDefault();const cfg=studyConfig(),responses=Object.fromEntries(new FormData(event.target));const invalid=cfg.questions.find(question=>!cfg.options.some(option=>String(option.value)===responses[question.id]));if(invalid){document.getElementById('studyFormError').textContent='请完成本页所有题目后继续。';const field=event.target.querySelector(`[data-question="${invalid.id}"]`);field?.setAttribute('data-missing','true');field?.setAttribute('aria-invalid','true');field?.scrollIntoView({block:'center',behavior:'auto'});event.target.querySelector(`[name="${invalid.id}"]`)?.focus({preventScroll:true});return;}const clean=Object.fromEntries(cfg.questions.map(question=>[question.id,cfg.options.find(option=>String(option.value)===responses[question.id]).value]));const step=s.flow_steps[s.stage];step.responses=clean;step.draft={...clean};step.score=null;step.submitted_at=new Date().toISOString();s.questionnaire_version=STUDY2_SCALES.version;emit('study_questionnaire_submitted',{step:s.stage,source_version:STUDY2_SCALES.version,responses:clean});advanceFlow();});
}
function renderSelfAssessment(){
 const step=s.flow_steps.self_assessment;
 if(!reviewAccess&&s.tests?.phase!=='complete'){app.innerHTML='<section class="card"><h2>自我评估暂时无法加载</h2><p role="alert">独立测试完成状态需要核对，请联系研究者。已有作答会保留。</p></section>';return;}
 if(step.source_version&&step.source_version!==SELF_ESTIMATE_VERSION){app.innerHTML='<section class="card"><h2>自我评估版本需要核对</h2><p role="alert">原有作答会保留，请联系研究者。</p></section>';return;}
 step.placeholder=false;step.source_version=SELF_ESTIMATE_VERSION;step.status='in_progress';step.item_ids=['q1'];step.score=null;step.response_format={type:'single_choice',values:[...SELF_ESTIMATE_OPTIONS]};
 const answer=step.draft?.q1||step.responses?.q1||s.self_estimate||'';
 app.innerHTML=`<section class="card self-assessment"><h2 id="selfEstimateHeading">你觉得自己刚才能答对几道题？</h2><form id="selfEstimateForm" aria-labelledby="selfEstimateHeading" novalidate><fieldset class="self-estimate-options" aria-labelledby="selfEstimateHeading">${SELF_ESTIMATE_OPTIONS.map(value=>`<label><input type="radio" name="q1" value="${value}" ${answer===value?'checked':''} required><span>${value.split('-').join('–')}</span></label>`).join('')}</fieldset><p id="selfEstimateError" class="error" role="alert"></p><div class="buttons"><button type="submit">提交并继续</button><button type="button" class="ghost" data-do="exit">退出流程</button></div></form></section>`;
 document.getElementById('selfEstimateForm').addEventListener('change',e=>{if(e.target.name==='q1'&&SELF_ESTIMATE_OPTIONS.includes(e.target.value)){step.draft={q1:e.target.value};document.getElementById('selfEstimateError').textContent='';persist();}});
 document.getElementById('selfEstimateForm').addEventListener('submit',e=>{e.preventDefault();const value=new FormData(e.target).get('q1');if(!SELF_ESTIMATE_OPTIONS.includes(value)){document.getElementById('selfEstimateError').textContent='请选择后继续。';return;}step.responses={q1:value};step.draft={q1:value};step.submitted_at=new Date().toISOString();s.self_estimate=value;emit('self_assessment_submitted',{source_version:SELF_ESTIMATE_VERSION,response:value});advanceFlow();window.scrollTo({top:0,left:0,behavior:'auto'});});
}
function relevantKey(){return s.difficulty==='basic'?[1,3]:[1,2,3]}
function ruleOptions(){return [{id:'condition',label:'蓝铃叶和珊瑚枝的搭配会改变效果，过量也可能不利。'},{id:'three',label:'蓝铃叶、星冠蕨、珊瑚枝共同决定结果，某些数量组合会产生不同效果。'},{id:'more',label:'五种植物都是越多越好。'},{id:'total',label:'只由五种植物的总份数决定。'},{id:'unknown',label:'我仍不确定。'}]}
function ruleLabel(text){let label=esc(text);for(const food of foods)label=label.split(food.name).join(`<span class="food">${food.icon} ${food.name}</span>`);if(text.startsWith('五种植物')||text.startsWith('只由五种植物'))label='<span aria-hidden="true">'+foods.map(f=>f.icon).join(' ')+'</span> '+label;return label}
function renderTest(){const t=s.tests;const step=t.phase;let form='';if(step==='prediction')form=`<h3>判断4份新食谱</h3><p>每一题都从20只开始。请判断喂完后，小动物是增加、减少还是不变。</p>${testRecipes.map((x,i)=>`<div class="test-row"><label>食谱${i+1}</label>${foodCards(x,false)}<div class="choices">${['增加','减少','不变','不确定'].map(a=>`<label><input type="radio" name="q${i}" value="${a}" required>${a}</label>`).join('')}</div></div>`).join('')}`;
 else if(step==='relevance')form=`<h3>判断哪些植物会影响结果</h3><p>请分别判断；不确定可以如实选择。</p>${foods.map((f,i)=>`<div class="test-row"><label>${f.icon} ${f.name}</label><select name="r${i}" required><option value="">请选择</option><option>有影响</option><option>没有影响</option><option>不确定</option></select></div>`).join('')}`;
 else form=`<h3>选择你认为最符合观察的规律</h3><div class="test-row">${ruleOptions().map(o=>`<label class="rule-option"><input type="radio" name="rule" value="${o.id}" required><span>${ruleLabel(o.label)}</span></label>`).join('')}</div>`;
 app.innerHTML=`<section class="card"><span class="tag">独立测试 · ${step==='prediction'?'1/3 食谱预测':step==='relevance'?'2/3 植物判断':'3/3 规律判断'}</span><h2 style="margin-top:9px">请独立作答</h2><p>AI和投喂记录已收起。每份食谱都显示植物名称、图标和数量，无需记住数字顺序。</p><form id="testForm">${form}<button type="submit">${step==='rule'?'提交全部答案':'提交并继续'}</button></form></section>`;
 document.getElementById('testForm').addEventListener('submit',e=>{e.preventDefault();const a=Object.fromEntries(new FormData(e.target));Object.assign(t.answers,a);emit('test_section_submitted',{phase:step,answers:a});if(step==='prediction')t.phase='relevance';else if(step==='relevance')t.phase='rule';else {t.phase='complete';t.score=scoreTest();emit('independent_test_complete',{score:t.score});advanceFlow();return}persist();render()})}
function scoreTest(){const a=s.tests.answers;const key=testRecipes.map(x=>outcome(x,s.difficulty));const pred=key.map((v,i)=>a['q'+i]===(v>0?'增加':v<0?'减少':'不变'));const relev=foods.map((_,i)=>a['r'+i]===(relevantKey().includes(i)?'有影响':'没有影响'));return {prediction:pred.filter(Boolean).length,relevance:relev.filter(Boolean).length,rule:Number(a.rule===(s.difficulty==='advanced'?'three':'condition')),predictionKey:key}}
function results(){const t=s.tests||{},c=t.score||scoreTest();app.innerHTML=`<section class="card"><span class="section-kicker">流程已走完</span><h2>本次任务已完成</h2><p class="notice">本次流程已结束。${hasCurrentConsent()?'已记录您的知情同意。':'本记录来自知情同意尚未配置的旧版本，不能视为已取得知情同意。'}${s.flow_steps?.self_assessment?.responses?'自我评估已记录。':'本记录未包含自我评估作答。'}各环节完成情况与作答已分别记录。</p><p>完成${s.rounds.length}次投喂，星绒兽最终 <b>${s.pack}只</b>，${s.pack>=TARGET?'达到':'未达到'}55只目标。</p>${STAGES?missionSummary():''}<div class="row"><span class="pill">食谱判断 ${c.prediction}/4</span><span class="pill">植物判断 ${c.relevance}/5</span><span class="pill">规律判断 ${c.rule}/1</span></div><p class="muted">本次参与记录已保留，${PREVIEW?'本次为本机试跑，未上传到研究数据库。':'请确认下方显示数据已保存到云端后关闭页面。'}</p>${isManaging?'<div class="buttons"><button data-do="export">导出本次记录</button></div>':''}${isManaging?`<details><summary>研究者核对：规则与测试答案</summary><p>难度：${s.difficulty}。正确的食谱变化：${c.predictionKey.map(n=>n>0?'增加':n<0?'减少':'不变').join('、')}。</p></details>`:''}</section>`}

function surveyUsage(){
 if(reviewAccess)return {branch:reviewAccess.branch||study.usage(s.rounds)?.branch||'some'};
 return study.usage(s.rounds);
}
function renderConsultation(){
 const step=s.flow_steps.consultation,usage=surveyUsage();
 if(!usage)return locked('投喂记录不完整，请保留此页面并联系研究者。');
 const {branch}=usage,question=study.questions[branch];
 const askStudent=s.release===study.release||s.release==='stage-v4-preview';
 const draft=step.branch===branch&&study.valid(branch,step.draft,true)?step.draft:{choices:[],other:''};
 app.innerHTML='<section class="card"><span class="section-kicker">任务体验</span>'+
 '<form id="consultationForm"><fieldset><legend>'+esc(question.title)+'</legend>'+
 Object.entries(question.options).map(([code,text])=>'<label class="reason"><input type="checkbox" name="reason" value="'+code+'"'+(draft.choices.includes(code)?' checked':'')+'>'+esc(text)+'</label>').join('')+
 '<textarea name="other" rows="2" maxlength="200" aria-label="其他原因（选填）" placeholder="请补充说明（选填）" hidden>'+esc(draft.other)+'</textarea></fieldset>'+
 '<div role="status" id="reasonStatus"></div>'+
 (askStudent?'<fieldset class="student-status"><legend>'+esc(study.student.title)+'</legend>'+
 '<p class="muted" id="studentHint">'+esc(study.student.hint)+'</p><div class="student-options">'+
 Object.entries(study.student.options).map(([code,text])=>'<label><input type="radio" name="student_status" aria-describedby="studentHint" required value="'+code+'"'+(draft.student_status===code?' checked':'')+'>'+esc(text)+'</label>').join('')+
 '</div></fieldset>':'')+
 '<div class="buttons"><button type="submit">提交并完成</button><button type="button" class="ghost" data-do="exit">退出流程</button></div></form></section>';
 const form=document.getElementById('consultationForm'),other=form.elements.namedItem('other'),status=document.getElementById('reasonStatus');
 const boxes=[...form.querySelectorAll('input[name="reason"]')];
 function sync(save){
  const choices=boxes.filter(b=>b.checked).map(b=>b.value);
  for(const b of boxes)b.disabled=!b.checked&&choices.length>=2;
  status.textContent=choices.length===2?'已选两项，取消一项后可以改选。':'';
  other.hidden=!choices.includes('other');
  if(other.hidden)other.value='';
  const answer={choices,other:other.value};
  if(askStudent)answer.student_status=form.elements.namedItem('student_status').value||null;
  if(save&&study.valid(branch,answer,true)){step.draft=answer;persist();}
  return answer;
 }
 sync(false);
 form.addEventListener('change',()=>sync(true));
 other.addEventListener('input',()=>sync(true));
 form.addEventListener('submit',e=>{
  e.preventDefault();
  const answer=sync(false);
  if(!study.valid(branch,answer)){status.textContent='请选择一至两项。';return;}
  if(askStudent&&!study.validStudent(answer.student_status)){form.reportValidity();return;}
  if(s.stage!=='consultation')return;
  step.responses=answer;delete step.draft;step.submitted_at=new Date().toISOString();
  emit('consultation_submitted',{branch,choices:answer.choices});
  advanceFlow();
 });
}
function renderParticipant(){showParticipantSession();if(animalMotion?.status==='running')finishAnimalMotion();clearAnimalRuntime();if(s?.stage!=='feedback')animalMotion=null;if(chatSheet.open&&(!s||s.stage!=='play'||!['delegation','augmentation'].includes(s.mode)))closeChatSheet(false);if(ticker&&s?.stage!=='play'){clearInterval(ticker);ticker=null;}if(!s)return home();if(s.stage==='consent'||consentResumeRequired())return renderConsent();if(['final_recipe_selection','final_recipe_display'].includes(s.stage))return resumeLegacyRecipeStage();if(STUDY2_SCALES.scales[s.stage]||s.stage==='visual_difference')return renderQuestionnaire();if(FLOW_STEPS.some(x=>x.placeholder&&x.id===s.stage))return renderPlaceholder();if(s.stage==='consultation')return renderConsultation();if(s.stage==='self_assessment')return renderSelfAssessment();if(s.stage==='play')return renderPlay();if(s.stage==='feedback')return renderFeedback();if(s.stage==='test')return renderTest();if(s.stage==='done')return results();if(s.stage==='exited')return locked('你已退出本次任务。');home()}
function bRecipeSelection(session=s){const selected=session.recipeSelection?.version==='b-selection-context-v1'&&Array.isArray(session.recipeSelection.selected)&&session.recipeSelection.selected.length===5?session.recipeSelection.selected:null;return selected?{version:'b-selection-context-v1',selected:selected.map((yes,i)=>yes===true&&Number.isInteger(session.draft[i])&&session.draft[i]>=0&&session.draft[i]<=6)}:null;}
function valid(){return s.draft.length===5&&s.draft.every(x=>Number.isInteger(x)&&x>=0&&x<=6)}
async function accessForGame(session){
 if(reviewRequested)await authorizeReview();
 if(gameAccess&&gameAccess.sid===session.id&&gameAccess.mode===session.mode&&gameAccess.expires>Date.now()+10000)return gameAccess.token;
 const r=await fetch(APP_CONFIG.API_BASE+'/game/access',{method:'POST',headers:{'Content-Type':'application/json',apikey:APP_CONFIG.SUPABASE_KEY},body:JSON.stringify({session_id:session.id,mode:session.mode}),signal:AbortSignal.timeout(15000)});
 const body=await r.json();if(!r.ok)throw Error(body.error||'AI连接尚未准备好，请重试。');if(typeof body.token!=='string')throw Error('AI连接未成功，请重试。');
 gameAccess={sid:session.id,mode:session.mode,token:body.token,expires:Date.now()+Math.min(body.expires_in||0,7200)*1000};return body.token;
}
async function sendChat(){
 if(!s||s.stage!=='play'||pending)return;
 const text=(s.chatDraft||'').trim();if(!text){showToast('请先输入想问AI的问题。');return}if(text.length>2000){showToast('每条消息请控制在2000字以内。');return}
 if(s.mode==='delegation'&&!valid()){showToast('每种植物只能填0—6之间的整数。');return}
 const session=s,requestedDraft=[...s.draft],round=s.rounds.length+1,selection=session.mode==='augmentation'?bRecipeSelection(session):null,requestRecipe=session.mode==='augmentation'?session.draft.map(n=>Number.isInteger(n)&&n>=0&&n<=6?n:0):null;session.chatHistory=session.chatHistory||[];
 const turn={id:crypto.randomUUID(),role:'user',content:text,round,...(session.mode==='augmentation'?{recipeSelection:selection,recipeAtQuestion:selection?requestRecipe.map((n,i)=>selection.selected[i]?n:null):null}:STAGES?{recipeAtQuestion:requestedDraft}:{}),status:'pending',at:new Date().toISOString()};session.chatHistory.push(turn);session.chatDraft='';session.chatError='';session.aiAcknowledged=false;session.selfDecideRound=null;session.aiMode='real';pending=true;
 emit('ai_requested',{message_id:turn.id,message:text,recipe:[...session.draft],source:'real'});render();
 try{
  const archive=window.AlienCloud?.turnHeaders&&!reviewRequested?await window.AlienCloud.turnHeaders(session.id):null;
  const token=await accessForGame(session);
  let messages=session.chatHistory.filter(m=>m.status!=='failed').map(m=>({role:m.role,content:m.role==='assistant'?JSON.stringify({text:m.content.slice(0,2100),...(session.mode==='delegation'&&m.recipe?{recipe:m.recipe}:{})}).slice(0,2400):STAGES&&m.id!==turn.id?'[第'+m.round+'轮，提问时暂选 '+(m.recipeAtQuestion||[]).map(v=>v??'未选').join('/')+'] '+m.content:m.content})).slice(-21);
  while(messages.length>1&&messages.reduce((n,m)=>n+m.content.length,0)>13000)messages.shift();
  const r=await fetch(APP_CONFIG.API_BASE+'/game/chat',{method:'POST',headers:{'Content-Type':'application/json',apikey:APP_CONFIG.SUPABASE_KEY,'X-Game-Token':token,...archive},body:JSON.stringify({...(!PREVIEW&&STAGES?{study_release:study.coachRelease}:{}),...(archive?{turn_id:turn.id}:{}),session_id:session.id,mode:session.mode,round,difficulty:session.difficulty,recipe:session.mode==='augmentation'?requestRecipe:requestedDraft,...(session.mode==='augmentation'&&selection?{selection}:{}),history:session.rounds.map(x=>({id:x.id,x:x.x,delta:rowPopulationChange(x)})),messages}),signal:AbortSignal.timeout(55000)});
  const body=await r.json();if(PREVIEW){turn.automaticRetries=body.retry_count||0;turn.coachVersion=body.coach_version||null;}if(!r.ok){if(r.status===401)gameAccess=null;throw Error(body.error||'AI暂时无法回复，请重试。')}
  if((session.mode==='delegation'&&body.recipe!=null&&(!Array.isArray(body.recipe)||body.recipe.length!==5||body.recipe.some(n=>!Number.isInteger(n)||n<0||n>6)))||typeof body.text!=='string'||!body.text.trim()||body.source!=='real')throw Error('AI回复未成功，请重试。');
  if(s!==session)return;if(s.stage!=='play'||s.rounds.length+1!==round){turn.status='failed';emit('real_ai_failed',{message_id:turn.id,error:'页面已离开，回复未展示'});return;}
  turn.status='sent';const reply={id:crypto.randomUUID(),role:'assistant',requestId:turn.id,...(STAGES?{automaticRetries:body.retry_count||0,coachVersion:body.coach_version||null}:{}),policyVersion:body.policy_version||null,content:body.text,...(STAGES&&body.formula_version?{formulaVersion:body.formula_version}:{}),...(STAGES&&body.model_text?{rawModelText:body.model_text,ruleChecked:true}:{}),round,source:'real',status:'sent',at:new Date().toISOString(),model:body.model||null,...(session.mode==='augmentation'&&typeof body.guidance_version==='string'?{guidanceVersion:body.guidance_version,guidanceRuleVersion:body.guidance_rule_version||null}:{}),...(session.mode==='delegation'&&Array.isArray(body.recipe)?{recipe:body.recipe,...(Number.isInteger(body.expected_delta)?{expectedDelta:body.expected_delta,recipeRuleVersion:body.recipe_rule_version,recipeStrategyVersion:body.recipe_strategy_version}:{})}:{})};session.chatHistory.push(reply);
  session.ai={id:reply.id,text:reply.content,recipe:reply.recipe,round,source:'real',model:reply.model,expectedDelta:reply.expectedDelta,recipeRuleVersion:reply.recipeRuleVersion,recipeStrategyVersion:reply.recipeStrategyVersion,guidanceVersion:reply.guidanceVersion,guidanceRuleVersion:reply.guidanceRuleVersion,shownAt:Date.now()};emit('ai_response_shown',{message_id:reply.id,source:'real',text:reply.content,recipe:reply.recipe||null,model:reply.model});
 }catch(error){
  if(s!==session)return;turn.status='failed';session.chatError=error.name==='TimeoutError'?'AI回复超时，请重试上一条消息。':error.message||'AI连接失败，请重试。';emit('real_ai_failed',{message_id:turn.id,error:session.chatError});
 }finally{
  if(s===session){pending=false;persist();render();const log=app.querySelector('.chat-log');if(log&&(!mobileChat()||chatSheet.open)){log.scrollTop=log.scrollHeight;if(mobileChat())chatSheet.logTop=log.scrollTop;}}
 }
}
function feed(){
 if(!s||s.stage!=='play'||pending)return;
 if(!valid()){showToast('每种植物只能填0—6之间的整数');return}
 if(!canFeed()){showToast(optionalAfterMinimum()?feedingHint():'请先与AI对话，并查看确认本轮回复。');return}
 const round=s.rounds.length+1,consulted=hasRoundReply(),requested=(s.chatHistory||[]).some(m=>m.round===round&&m.role==='user')||(s.events||[]).some(e=>e.round===round&&e.type==='ai_requested');
 const x=[...s.draft],d=outcome(x,s.difficulty),before=s.pack;
 const row={id:`R${round}`,x,delta:d,before,after:Math.max(0,before+d),aiSource:consulted?s.ai.source:null,aiText:consulted?s.ai.text:null,aiRecipe:consulted?s.ai.recipe:null,aiGoal:STAGES?phaseLabel(phaseAt(round)):s.goal,roundSeconds:Math.round((Date.now()-s.roundStarted)/1000),aiAcknowledged:consulted&&s.aiAcknowledged,aiExpectedDelta:consulted?(s.ai.expectedDelta??null):null,aiRecipeRuleVersion:consulted?(s.ai.recipeRuleVersion??null):null,aiRecipeStrategyVersion:consulted?(s.ai.recipeStrategyVersion??null):null,adoptedMessageId:s.adoptedMessageId||null,aiConsulted:consulted,aiRequested:requested,aiUseStatus:consulted?'consulted':requested?'requested_without_reply':'not_consulted',selfDecidedWithoutReply:selfDeciding(),aiParticipationPolicy:STAGES?'ab-min3-rounds-v1':s.mode==='augmentation'?'b-min3-rounds-v1':'required-v1',...(s.mode==='augmentation'?{aiGuidanceVersion:consulted?(s.ai.guidanceVersion||null):null,aiGuidanceRuleVersion:consulted?(s.ai.guidanceRuleVersion||null):null}:{}),...(optionalAfterMinimum()?{minimumAIConsultationRounds:MIN_AI_ROUNDS,completedAIConsultationRounds:completedAIConsultationRounds()+(consulted?1:0)}:{})};
 if(STAGES){
  Object.assign(row,roundMetrics(round,row));
  s.mission=missionState([...s.rounds,row],row.after);
  s.mission.repeatedRounds=s.rounds.filter(r=>r.repeatedFrom).length+Number(!!row.repeatedFrom);
  s.mission.phases=s.mission.phases.map(p=>{
   const rows=[...s.rounds,row].slice(p.start-1,p.end);
   return {...p,consulted:rows.some(r=>r.aiConsulted),firstQuestionAt:rows.find(r=>r.firstQuestionAt)?.firstQuestionAt??null};
  });
 }
 s.rounds.push(row);s.pack=Math.max(0,s.pack+d);s.lastDelta=d;s.stage='feedback';prepareAnimalMotion(row);emit('feeding_complete',{row});render();
}
function next(){if(s.rounds.length>=LIMIT){s.tests={phase:'prediction',answers:{},score:null};advanceFlow();emit('assistant_removed_for_test');return}startRound()}
function exit(){if(!s||s.stage==='exited')return;if(!confirm('确定退出当前任务吗？已保存内容会保留；如果是误退出，可以在本页继续原任务。'))return;s.exit_info={from:s.stage,at:new Date().toISOString(),flow_status:s.flow_status};emit('session_exited',{from:s.stage});s.flow_status='exited';if(s.flow_steps?.[s.flow_current]){s.flow_steps[s.flow_current].status='exited';s.flow_steps[s.flow_current].exited_at=new Date().toISOString();}s.stage='exited';persist();render()}
function downloadData(){if(!s)return;emit('data_export');const json=JSON.stringify(s,null,2);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));a.download=`AlienZoo-preview-${s.mode}-${s.id}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
function updateRecipeQuantity(target,{fromWheel=false}={}){
 const match=target.id?.match(/^p([0-4])$/);if(!match||!s)return false;
 const i=Number(match[1]),value=target.value===''?NaN:Number(target.value),validValue=Number.isInteger(value)&&value>=0&&value<=6;
 const wasSelected=s.recipeSelection?.selected?.[i]===true;
 if(Object.is(s.draft[i],value)&&(s.mode!=='augmentation'||wasSelected===validValue)){if(!fromWheel)syncQuantityWheel(i);return true;}
 s.draft[i]=value;
 if(s.mode==='augmentation'){if(!s.recipeSelection)s.recipeSelection={version:'b-selection-context-v1',selected:[false,false,false,false,false]};s.recipeSelection.selected[i]=validValue;}
 emit('recipe_input',{plant:i+1,value});if(!fromWheel)syncQuantityWheel(i);return true;
}
app.addEventListener('input',e=>{if(e.target.id==='chatInput'&&s){s.chatDraft=e.target.value;persist();return}updateRecipeQuantity(e.target)});
app.addEventListener('change',e=>{if(updateRecipeQuantity(e.target))return;const form=e.target.closest('#studyForm');if(form&&s&&form.dataset.stage===s.stage){const cfg=studyConfig(),question=cfg?.questions.find(x=>x.id===e.target.name),option=cfg?.options.find(x=>String(x.value)===e.target.value);if(question&&option){const field=e.target.closest('.study-question');field?.removeAttribute('data-missing');field?.removeAttribute('aria-invalid');const step=s.flow_steps[s.stage];step.draft={...(step.draft||{}),[question.id]:option.value};persist();}return;}if(e.target.id==='aiAck'&&s&&s.stage==='play'){s.aiAcknowledged=e.target.checked;emit('ai_acknowledged',{yes:s.aiAcknowledged,elapsedMs:s.ai?.shownAt?Date.now()-s.ai.shownAt:null});const feed=app.querySelector('[data-do=feed]');if(feed)feed.disabled=!canFeed();}});
app.addEventListener('click',async e=>{const b=e.target.closest('[data-do]');if(!b)return;const action=b.dataset.do;if(action==='save-settings'){settings.difficulty=document.getElementById('setDifficulty').value;settings.aiMode='real';settings.apiBase=document.getElementById('setApiBase').value.trim()||defaults.apiBase;settings.timed=document.getElementById('setTimed').value==='yes';persist();home();showToast('设置已保存');return}
 if(action==='reset'){if(s?.stage==='done')return;if(!confirm('清除当前入口的本机记录并重新开始？'))return;s=null;pending=false;persist();home();return}
 if(action==='start')return start();if(action==='resume')return render();if(!s)return;
 if(action==='recipe-recheck')return render();
 if(action==='flow-next'){if(FLOW_STEPS.some(x=>x.placeholder&&x.id===s.stage))advanceFlow();return}
 if(action==='open-ai-sheet')return openChatSheet();if(action==='close-ai-sheet')return closeChatSheet();
 if(action==='recover-exit')return recoverExit();
 if(action==='self-decide'){
  if(!canChooseSelfDecision()||s.stage!=='play'||pending||hasRoundReply())return;
  s.selfDecideRound=s.rounds.length+1;emit('round_self_decision_selected');
  b.disabled=true;b.textContent='本轮自行决定（已选择）';
  const feed=app.querySelector('[data-do=feed]');if(feed)feed.disabled=!canFeed();
  const hint=document.getElementById('feedingHint');if(hint)hint.textContent=feedingHint();return;
 }
 if(action==='consent-agree')return decideConsent(true);if(action==='consent-decline')return decideConsent(false);
 if(action==='exit')return exit();if(action==='adopt'){const message=(s.chatHistory||[]).find(m=>m.id===b.dataset.messageId);if(s.mode==='delegation'&&message?.recipe&&message.round===s.rounds.length+1){s.draft=[...message.recipe];s.adoptedMessageId=message.id;for(let i=0;i<foods.length;i++){const input=document.getElementById('p'+i);if(input)input.value=String(s.draft[i]);syncQuantityWheel(i);}emit('ai_recipe_adopted',{message_id:message.id,recipe:message.recipe});const status=app.querySelector('.chat-recipe-status');if(status)status.textContent='食谱已填入';}return}
 if(action==='fill-recipe-prompt'){if(s.mode!=='delegation'||s.stage!=='play'||pending)return;s.chatDraft='请给我提供一份成功喂养的食谱。';const input=document.getElementById('chatInput');input.value=s.chatDraft;input.focus({preventScroll:true});input.setSelectionRange(input.value.length,input.value.length);emit('chat_prompt_filled',{prompt:s.chatDraft});return}
 if(action==='retry-chat'){const last=[...(s.chatHistory||[])].reverse().find(m=>m.role==='user'&&m.status==='failed');if(last){s.chatDraft=last.content;return sendChat()}return}
 if(action==='feed')return feed();if(action==='next')return next();if(action==='export')return downloadData()});
app.addEventListener('load',animalImageEvent,true);
app.addEventListener('error',animalImageEvent,true);
if(reviewRequested){reviewLocked('请从登录后的研究者工作台打开审阅。');if(window.parent!==window)window.parent.postMessage({type:'alien-review-ready',nonce:reviewBootNonce},location.origin);}else if(validEntry){render();if(s)window.AlienCloud?.queue(s);}else app.innerHTML='<section class="card"><h2>分组链接无效</h2><p>请使用根链接、?group=A 或 ?group=B。</p></section>';

app.addEventListener('submit',e=>{if(e.target.id!=='chatForm')return;e.preventDefault();sendChat()});
app.addEventListener('keydown',e=>{if(e.target.id==='chatInput'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();sendChat()}});

// Researcher-only navigation reuses every participant renderer. No participant state is read or saved.
function render(){if(reviewRequested&&!reviewAccess)return reviewLocked('研究者审阅需要有效授权。');const result=renderParticipant();setupQuantityWheels();notifyReview();return result;}
function reviewLocked(message){if(!reviewRequested)return;reviewEpoch++;reviewAccess=null;s=null;pending=false;gameAccess=null;clearAnimalRuntime();if(ticker)clearInterval(ticker);if(chatSheet.open)closeChatSheet(false);app.innerHTML='<section class="card"><h2>研究者流程审阅</h2><p role="alert">'+esc(message)+'</p></section>';}
async function authorizeReview(token=reviewAccess?.token){
 if(!reviewRequested||window.parent===window||!token)throw Error('请先在研究者工作台登录。');
 const response=await fetch((APP_CONFIG.ALIEN_DATA_API_BASE||APP_CONFIG.RESEARCH_API_BASE)+'/research/schema',{headers:{apikey:APP_CONFIG.SUPABASE_KEY,Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
 if(!response.ok){reviewLocked('研究者授权失效，请返回工作台重新登录。');window.parent.postMessage({type:'alien-review-denied'},location.origin);throw Error('研究者授权未通过');}
 return token;
}
function notifyReview(){if(!reviewAccess)return;window.parent.postMessage({type:'alien-review-state',stage:s?.stage==='consultation'?'consultation_'+surveyUsage().branch:s?.stage==='test'?'test_'+s.tests.phase:s?.stage||'home',examples:!!reviewAccess.exampleRounds||['feedback','done'].includes(s?.stage)&&!s?.rounds.length},location.origin);}
async function jumpReview(target){
 if(!reviewAccess||pending)throw Error(pending?'请等本条AI回复结束后切换环节。':'审阅尚未授权。');
 const allowed=['home','feedback','consultation_some','consultation_all','done','test_prediction','test_relevance','test_rule',...FLOW_STEPS.map(x=>x.id)];if(!allowed.includes(target))return;
 const active=reviewAccess;await authorizeReview();if(reviewAccess!==active)return;reviewAccess.exampleRounds=null;
 if(chatSheet.open)closeChatSheet(false);
 if(target==='home'){s=null;gameAccess=null;render();return;}
 if(!s)await start();
 reviewAccess.branch=null;
 if(target.startsWith('consultation_')){
  reviewAccess.branch=target.slice('consultation_'.length);
  target='consultation';
  const step=s.flow_steps.consultation;
  if(step.branch!==reviewAccess.branch){delete step.draft;step.responses=null;}
 }
 if(target==='done'){s.tests=s.tests||{phase:'prediction',answers:{},score:null};s.stage='done';s.flow_current='learning_gain';}
 else if(target==='feedback'){s.stage='feedback';s.flow_current='feeding_game';}
 else if(target.startsWith('test_')||target==='independent_test'){s.tests=s.tests||{phase:'prediction',answers:{},score:null};s.tests.phase=target==='independent_test'?'prediction':target.slice(5);s.stage='test';s.flow_current='independent_test';}
 else {enterFlow(target);if(target==='psychological_ownership'&&s.rounds.length!==10)reviewAccess.exampleRounds=Array.from({length:10},(_,i)=>({id:'R'+(i+1),x:[...testRecipes[i%testRecipes.length]]}));}
 render();window.scrollTo({top:0,left:0,behavior:'auto'});
}
window.addEventListener('message',async event=>{
 if(!reviewRequested||window.parent===window||event.source!==window.parent||event.origin!==location.origin)return;
 try{
  if(event.data?.type==='alien-review-token'&&event.data.nonce===reviewBootNonce&&!reviewAccess){
   if(reviewAuthorizationBusy)return;const epoch=reviewEpoch;reviewAuthorizationBusy=authorizeReview(event.data.token);await reviewAuthorizationBusy;if(epoch!==reviewEpoch)return;reviewAccess={token:event.data.token,exampleRounds:null};render();
  }else if(event.data?.type==='alien-review-jump')await jumpReview(event.data.stage);
  else if(event.data?.type==='alien-review-close')reviewLocked('审阅已关闭。');
 }catch(error){if(reviewAccess)showToast(error.message);else reviewLocked(error.message);}finally{reviewAuthorizationBusy=null;}
});
if(reviewRequested)setInterval(()=>{if(reviewAccess)authorizeReview().catch(()=>reviewLocked('授权连接失效，请返回研究者工作台重试。'));},30000);

function quantityWheelMarkup(i,food,value){const current=Number.isInteger(value)&&value>=0&&value<=6?value:0;return `<div class="quantity-wheel-shell"><div class="quantity-wheel" id="qw${i}" role="listbox" tabindex="0" aria-label="${food.name}份数，上下滑动或使用方向键选择" aria-activedescendant="qw${i}-n${current}"><div class="quantity-wheel-spacer" aria-hidden="true"></div>${Array.from({length:7},(_,n)=>`<button class="quantity-wheel-number${current===n?' is-current':''}" type="button" id="qw${i}-n${n}" role="option" tabindex="-1" aria-selected="${current===n}" data-quantity="${n}">${n}</button>`).join('')}<div class="quantity-wheel-spacer" aria-hidden="true"></div></div><span class="quantity-wheel-center" aria-hidden="true"></span></div>`;}
function syncQuantityWheel(i){const wheel=document.getElementById('qw'+i);if(wheel)quantityWheelBindings.get(wheel)?.sync();}
function setupQuantityWheels(){
 for(const wheel of app.querySelectorAll('.quantity-wheel')){
  if(quantityWheelBindings.has(wheel))continue;
  const i=Number(wheel.id.slice(2)),select=document.getElementById('p'+i);if(!select)continue;
  let userScrolling=false,drag=null,suppressClick=false;
  const clamp=n=>Math.max(0,Math.min(6,n));
  const current=()=>Number.isInteger(s?.draft[i])&&s.draft[i]>=0&&s.draft[i]<=6?s.draft[i]:0;
  const paint=n=>{wheel.setAttribute('aria-activedescendant',wheel.id+'-n'+n);for(const button of wheel.querySelectorAll('[data-quantity]')){const selected=Number(button.dataset.quantity)===n;button.classList.toggle('is-current',selected);button.setAttribute('aria-selected',String(selected));}};
  const choose=(n,snap=false)=>{if(!s||s.stage!=='play')return;n=clamp(n);select.value=String(n);updateRecipeQuantity(select,{fromWheel:true});paint(n);if(snap)wheel.scrollTop=n*QUANTITY_WHEEL_ROW;};
  const sync=()=>{const n=current();paint(n);wheel.scrollTop=n*QUANTITY_WHEEL_ROW;};
  quantityWheelBindings.set(wheel,{sync});sync();
  wheel.addEventListener('scroll',()=>{if(userScrolling)choose(Math.round(wheel.scrollTop/QUANTITY_WHEEL_ROW));},{passive:true});
  wheel.addEventListener('touchstart',()=>{userScrolling=true;},{passive:true});
  // A single trackpad flick can produce dozens of events including inertial tails.
  // Accept one step per burst, allowing immediate deliberate direction changes.
  let lastWheelAt=-Infinity,direction=0,travel=0,stepped=false;
  wheel.addEventListener('wheel',event=>{
   if(event.ctrlKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
   event.preventDefault();
   const sign=Math.sign(event.deltaY);
   if(event.timeStamp-lastWheelAt>=130||sign!==direction){
    direction=sign;travel=0;stepped=false;
   }
   lastWheelAt=event.timeStamp;
   if(stepped)return;
   travel+=Math.abs(event.deltaY);
   if(event.deltaMode===0&&travel<12)return;
   stepped=true;
   choose(current()+sign,true);
  },{passive:false});
  wheel.addEventListener('click',event=>{if(suppressClick){suppressClick=false;event.preventDefault();return;}const button=event.target.closest('[data-quantity]');if(button){userScrolling=true;choose(Number(button.dataset.quantity),true);}});
  wheel.addEventListener('keydown',event=>{if(event.ctrlKey||event.metaKey||event.altKey)return;let next=current();if(event.key==='ArrowDown')next++;else if(event.key==='ArrowUp')next--;else if(event.key==='Home')next=0;else if(event.key==='End')next=6;else if(!['Enter',' '].includes(event.key))return;event.preventDefault();userScrolling=true;choose(next,true);});
  wheel.addEventListener('pointerdown',event=>{userScrolling=true;if(event.pointerType!=='mouse')return;drag={y:event.clientY,top:wheel.scrollTop,moved:false,id:event.pointerId};wheel.focus({preventScroll:true});});
  wheel.addEventListener('pointermove',event=>{if(!drag||drag.id!==event.pointerId)return;const distance=drag.y-event.clientY;if(!drag.moved&&Math.abs(distance)>4){drag.moved=true;wheel.setPointerCapture?.(event.pointerId);}wheel.scrollTop=clamp((drag.top+distance)/QUANTITY_WHEEL_ROW)*QUANTITY_WHEEL_ROW;if(drag.moved)choose(Math.round(wheel.scrollTop/QUANTITY_WHEEL_ROW));});
  const finish=event=>{if(!drag||drag.id!==event.pointerId)return;if(drag.moved){suppressClick=true;setTimeout(()=>{suppressClick=false;},0);choose(Math.round(wheel.scrollTop/QUANTITY_WHEEL_ROW),true);}drag=null;};
  wheel.addEventListener('pointerup',finish);wheel.addEventListener('pointercancel',()=>{drag=null;suppressClick=false;});
 }
}
