// Explicit deployment checks create three labelled QA records, never overwrite participant data and never call AI.
import fs from 'node:fs/promises';import crypto from 'node:crypto';
const config=JSON.parse((await fs.readFile(new URL('../config.js',import.meta.url),'utf8')).match(/Object\.freeze\(([\s\S]+)\);/)[1]);
const endpoint=config.SUPABASE_URL+'/functions/v1/alien-data',origin='https://huangrui1008-collab.github.io';
const headers={apikey:config.SUPABASE_KEY,Origin:origin};
async function request(path,body,token='',extra={}){const r=await fetch(endpoint+path,{method:body?'POST':'GET',headers:{...headers,...(body?{'Content-Type':'application/json'}:{}),...(token?{'X-Participant-Token':token}:{}),...extra},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)});return {status:r.status,data:await r.json()};}
const health=await request('/health');if(health.status!==200||health.data.ready!==true)throw Error('Backend not ready; no QA records created.');
const result={verified_at:new Date().toISOString(),project:'moryybvgocdtevhmaqyd',records:[],checks:[]};
for(const path of ['/research/records','/research/schema']){const r=await request(path);if(r.status!==401)throw Error('Anonymous read was not rejected');result.checks.push({path,anonymous_status:r.status});}
const invalid=await request('/research/records',null,'',{Authorization:'Bearer not-a-valid-user-jwt'});if(invalid.status!==401)throw Error('Invalid JWT accepted');result.checks.push({invalid_jwt_status:invalid.status});
const table=await fetch(config.SUPABASE_URL+'/rest/v1/alien_zoo_sessions?select=pid&limit=1',{headers,signal:AbortSignal.timeout(25000)});if(![401,403].includes(table.status))throw Error('Anonymous direct table access was not denied');result.checks.push({anonymous_table_status:table.status});
let otherToken;
for(const group of ['A','B','random']){
 const pid=crypto.randomUUID(),token=crypto.randomBytes(32).toString('hex'),entry=group==='random'?'random':'fixed';
 const started=await request('/start',{pid,entry_mode:entry,...(entry==='fixed'?{group}:{})},token);if(started.status!==200||!['A','B'].includes(started.data.group)||entry==='fixed'&&started.data.group!==group)throw Error('Start/assignment verification failed');
 const record={id:pid,version:'0.6.0',kind:'alien-zoo',flow_version:'alien-zoo-flow-v1',entry_mode:entry,mode:started.data.group==='A'?'delegation':'augmentation',stage:'ai_literacy',flow_current:'ai_literacy',difficulty:'advanced',rounds:[],pack:20,chatHistory:[],events:[{type:'cloud_deployment_verification',time:new Date().toISOString()}],is_test:true,test_label:'cloud-deployment-verification-20261208',createdAt:new Date().toISOString(),consent:{obtained:false},flow_steps:{consent:{placeholder:true,status:'placeholder_passed'},ai_literacy:{source_version:'study2-scales-20261208-v1',draft:{q1:7},responses:null}}};
 const saved=await request('/save',{pid,seq:1,record},token);if(saved.status!==200||saved.data.saved!==true)throw Error('Cloud save failed: '+JSON.stringify(saved.data));
 const again=await request('/save',{pid,seq:1,record},token);if(again.status!==200||again.data.saved!==true)throw Error('Save retry was not idempotent');
 const ownerOnly=await request('/research/records',null,token);if(ownerOnly.status!==401)throw Error('A participant can read research records');
 const foreign=await request('/save',{pid,seq:2,record},otherToken||crypto.randomBytes(32).toString('hex'));if(foreign.status!==403)throw Error('Cross-participant write not rejected');
 const denied=await request('/save',{pid,seq:2,record},token,{Origin:'https://untrusted.example'});if(denied.status!==403)throw Error('Unapproved web origin not rejected');
 result.records.push({pid,entry_mode:entry,group:started.data.group,saved_seq:saved.data.client_seq,test_label:record.test_label});otherToken=token;
}
const output=new URL('../../../outputs/alien-cloud-live-20261208.json',import.meta.url);
await fs.writeFile(output,JSON.stringify(result,null,2));
const ids=result.records.map(r=>"'"+r.pid+"'::uuid").join(',');
const sql=`select pid,group_name,entry_mode,record_origin,status,current_step,client_seq,record->>'test_label' as test_label,record#>>'{flow_steps,ai_literacy,draft,q1}' as saved_draft_q1 from public.alien_zoo_sessions where pid in (${ids}) order by group_name,pid;\n`;
await fs.writeFile(new URL('../../../outputs/alien-cloud-live-audit-20261208.sql',import.meta.url),sql);
console.log(JSON.stringify(result,null,2));
