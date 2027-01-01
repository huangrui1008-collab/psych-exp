'use strict';
(()=>{
 if(new URLSearchParams(location.search).get('review')==='1'||!APP_CONFIG.ALIEN_DATA_API_BASE)return;
 const endpoint=APP_CONFIG.ALIEN_DATA_API_BASE,states=new Map();let active=null;
 const credentialKey=id=>'az-cloud-v1-credential-'+id,pendingKey=id=>'az-cloud-v1-pending-'+id;
 const status=(id,text,error=false)=>{if(active!==id)return;const el=document.getElementById('cloudSaveStatus');if(el){el.textContent=text;el.dataset.error=String(error);}};
 function state(id){if(states.has(id))return states.get(id);let saved;try{saved=JSON.parse(localStorage.getItem(credentialKey(id))||'null');}catch{}
  if(!saved){saved={token:Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''),seq:0,registered:false,finished:false};localStorage.setItem(credentialKey(id),JSON.stringify(saved));}
  const st={id,credential:saved,busy:false,timer:null,retry:1000,pending:null};try{st.pending=JSON.parse(localStorage.getItem(pendingKey(id))||'null');}catch{}states.set(id,st);return st;
 }
 function persist(st){localStorage.setItem(credentialKey(st.id),JSON.stringify(st.credential));}
 async function request(st,path,body){const r=await fetch(endpoint+path,{method:'POST',headers:{'Content-Type':'application/json',apikey:APP_CONFIG.SUPABASE_KEY,'X-Participant-Token':st.credential.token},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});let value;try{value=await r.json();}catch{throw Error('数据服务未返回有效响应');}if(!r.ok){const e=Error(value.error||'保存暂未成功');e.status=r.status;throw e;}return value;}
 async function register(st,entryMode,group,existing){const data=await request(st,'/start',{pid:st.id,entry_mode:entryMode,group,existing});st.credential.registered=true;st.credential.seq=Math.max(st.credential.seq,data.client_seq||0);st.credential.group=data.group;st.credential.entryMode=data.entry_mode;persist(st);return data;}
 async function begin(id,entryMode,group){active=id;const st=state(id);status(id,'正在连接数据保存服务…');try{return await register(st,entryMode,group,false);}catch(e){status(id,'尚未开始：'+e.message+'。请重试。',true);throw e;}}
 async function turnHeaders(id){
  const st=state(id);
  if(!st.credential.consentSaved){
   if(st.busy)await st.running;
   if(!st.credential.consentSaved)await flush(st);
   if(!st.credential.consentSaved)throw Error('请等待云端确认参与信息后重试。');
  }
  return {'X-Participant-Token':st.credential.token};
 }
 async function archive(st,sent){
  const events=sent.record.events,c=st.credential;
  if(!c.consentSaved||!sent.record.release)return sent;
  let pos=c.through||0;
  while(pos<events.length){
   let batch=events.slice(pos,pos+80);
   while(batch.length>1&&JSON.stringify(batch).length>180000)batch=batch.slice(0,Math.ceil(batch.length/2));
   const ack=await request(st,'/journal',{pid:st.id,offset:pos,events:batch});
   if(ack.through!==pos+batch.length)throw Error('操作记录未同步');
   pos=c.through=ack.through;persist(st);
  }
  if(JSON.stringify(sent).length<400000)return sent;
  const canonical=JSON.stringify(events,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical));
  return {...sent,compact:events.length,eventHash:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join(''),record:{...sent.record,events:null}};
 }
 function queue(record){if(!record||record.kind!=='alien-zoo'||record.flow_version!=='alien-zoo-flow-v1')return;active=record.id;const st=state(record.id);if(st.credential.finished){status(record.id,'本次数据已保存到云端。');return;}if(record.stage==='done'&&st.pending?.record?.stage==='done'){status(st.id,'正在自动保存…');clearTimeout(st.timer);st.timer=setTimeout(()=>flush(st),100);return;}
  try{const seq=++st.credential.seq;st.pending={pid:record.id,seq,record:JSON.parse(JSON.stringify({...record,chatDraft:''}))};persist(st);localStorage.setItem(pendingKey(st.id),JSON.stringify(st.pending));status(st.id,'正在自动保存…');clearTimeout(st.timer);if(st.since==null)st.since=Date.now();st.timer=setTimeout(()=>flush(st),record.stage==='done'||record.consent?.obtained&&!st.credential.consentSaved?0:Math.min(300,Math.max(0,1500-(Date.now()-st.since))));}catch{if(st.pending)setTimeout(()=>flush(st),0);status(st.id,'本机存储空间不足，请保持页面打开并联系研究者。',true);}
 }
 function flush(st){if(st.busy)return st.running;if(!st.pending)return;st.running=save(st);return st.running;}
 async function save(st){st.busy=true;st.since=null;let failed=false;
  try{
   if(!st.credential.registered){const r=st.pending.record;await register(st,r.entry_mode,r.mode==='delegation'?'A':'B',true);st.pending.seq=++st.credential.seq;persist(st);localStorage.setItem(pendingKey(st.id),JSON.stringify(st.pending));}
   const sent=st.pending;let body=sent,backupError;
   try{body=await archive(st,sent);}catch(error){backupError=error;}
   if(backupError&&sent.record.stage==='done')throw backupError;
   const data=await request(st,'/save',body);
   if(data.saved!==true||data.client_seq<sent.seq)throw Error('云端尚未确认本次保存');
   if(sent.record.consent?.obtained)st.credential.consentSaved=true;
   if(backupError){st.credential.lastSavedSeq=sent.seq;throw backupError;}
   if(st.pending?.seq===sent.seq){st.pending=null;localStorage.removeItem(pendingKey(st.id));}
   st.credential.finished=['finished_with_placeholders','completed'].includes(data.status);if(st.credential.finished){st.pending=null;localStorage.removeItem(pendingKey(st.id));}st.credential.lastSavedSeq=sent.seq;st.credential.lastSavedAt=data.updated_at||new Date().toISOString();persist(st);st.retry=1000;
   status(st.id,st.pending?'正在自动保存…':st.credential.finished?'本次数据已保存到云端。':'已自动保存到云端。');
  }catch(e){failed=true;status(st.id,'最新进度尚未保存：'+e.message+'。'+(st.credential.lastSavedSeq?'此前已确认保存的内容仍保留。':'')+'本机备份已保留，'+([400,403].includes(e.status)?'请联系研究者核对；':'联网后会重试；')+'请暂勿清除浏览器数据。',true);clearTimeout(st.timer);if(e.status!==403&&e.status!==400){st.timer=setTimeout(()=>flush(st),st.retry);st.retry=Math.min(st.retry*2,30000);}}
  finally{st.busy=false;if(!failed&&st.pending){clearTimeout(st.timer);st.timer=setTimeout(()=>flush(st),100);}}
 }
 window.AlienCloud={begin,queue,turnHeaders,retry(){for(const st of states.values())flush(st);}};
 window.addEventListener('online',()=>window.AlienCloud.retry());
 document.addEventListener('visibilitychange',()=>{window.AlienCloud.retry();});
 window.addEventListener('pagehide',()=>{for(const st of states.values()){if(!st.credential.registered||!st.pending)continue;let path='/save',body=JSON.stringify(st.pending);
 if(st.credential.consentSaved&&st.pending.record.release){
  const offset=st.credential.through||0,events=st.pending.record.events.slice(offset,offset+80);
  if(events.length){path='/journal';body=JSON.stringify({pid:st.id,offset,events});}
 }
 if(new TextEncoder().encode(body).length<60000)fetch(endpoint+path,{method:'POST',headers:{'Content-Type':'application/json',apikey:APP_CONFIG.SUPABASE_KEY,'X-Participant-Token':st.credential.token},body,keepalive:true}).catch(()=>{});}});
})();
