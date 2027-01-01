import vm from 'node:vm';
import fs from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
import {createHandler} from '../supabase/functions/experiment-api/handler.mjs';
export const materials=JSON.parse(fs.readFileSync(new URL('../supabase/functions/_shared/materials.json',import.meta.url)));
export function memoryStore(){
  const sessions=new Map();const quotas=new Map();
  return {sessions,quotas,
    async get(id){return structuredClone(sessions.get(id)||null);},
    async create(r){if(!sessions.has(r.pid))sessions.set(r.pid,{status:'in_progress',revision:0,record:{},ai_requests:0,created_at:new Date().toISOString(),updated_at:new Date().toISOString(),...structuredClone(r)});return this.get(r.pid);},
    async update(row,patch){const s=sessions.get(row.pid);if(s.revision!==row.revision)return null;Object.assign(s,structuredClone(patch),{revision:s.revision+1});return this.get(row.pid);},
    async quota(k,limit){const n=quotas.get(k)||0;if(n>=limit)return false;quotas.set(k,n+1);return true;},
    async isResearcher(id){return id==='researcher';},async schema(){return [{table_name:'study2_sessions',column_name:'record',data_type:'jsonb'}];},
    async list(source,offset,count){return source==='current'?[...sessions.values()].slice(offset,offset+count).map(({token_hash,...r})=>({...r,source,record:{...r.record,chatHistory:r.chat_history}})):[];}
  };
}
export function fixture(options={}) {
  const store=memoryStore();
  const handler=createHandler({store,materials,selfTestOnly:false,origins:['https://huangrui1008-collab.github.io'],auth:async token=>token==='good'?{id:'researcher',email:'huangrui1008@gmail.com',email_confirmed_at:'2026-11-06T00:00:00Z'}:token==='ordinary'?{id:'ordinary',email:'ordinary@example.test',email_confirmed_at:'2026-11-06T00:00:00Z'}:null,ai:async()=> '现有提示词生成的测试回复',ready:async()=>true,...options});
  const request=(path,body,token='',extras={})=>handler(new Request('https://backend.test/functions/v1/experiment-api'+path,{method:body?'POST':'GET',headers:{Origin:'https://huangrui1008-collab.github.io',...(token?{'X-Session-Token':token}:{}),...extras},...(body?{body:JSON.stringify(body)}:{})}));
  return {store,handler,request};
}
export function fullRecord(){
  const r={essay:'报'.repeat(400),self_estimate:'9-10题',offline_test_score:-999};
  for (const [key,cfg] of [['snail_responses','SNAIL_CFG'],['hou_responses','HOU_CFG'],['soa_responses','SOA_CFG'],['po_responses','PO_CFG'],['cap_responses','CAP_CFG']])r[key]=Object.fromEntries(materials[cfg].questions.map(q=>[q.id,4]));
  r.filler_responses=Object.fromEntries(materials.FILLER_QUESTIONS.map(q=>[q.id,'相同']));
  r.offline_test_responses=Object.fromEntries(materials.OFFLINE_TEST_QUESTIONS.map(q=>[q.id,q.correct]));
  return r;
}
export const tick=()=>new Promise(resolve=>setTimeout(resolve,15));
export async function settle(predicate){for(let i=0;i<80;i++){if(predicate())return;await tick();}throw new Error('Timed out waiting for expected UI state');}
export function browser(name,fetcher,{url='https://huangrui1008-collab.github.io/psych-exp/',session={},local={},mediaMatch=null,cloud=false,newRelease=false,parentWindow=null}={}) {
  const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const html=fs.readFileSync(new URL('../'+name+'.html',import.meta.url),'utf8').replace(/<script data-startup>[\s\S]*?<\/script>/g,'').replace(/<script[^>]+src=[^>]+><\/script>/g,'');
  const dom=new JSDOM(html,{url,runScripts:'dangerously',virtualConsole:vc});const w=dom.window;
  if(parentWindow)Object.defineProperty(w,'parent',{value:parentWindow});
  w.fetch=fetcher;w.AbortSignal=AbortSignal;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  if(typeof mediaMatch==='boolean'){const media=new w.EventTarget();media.matches=mediaMatch;media.media='(max-width: 720px) and (hover: none) and (pointer: coarse)';w.matchMedia=query=>query==null||query===media.media?media:{matches:false};}
  if(mediaMatch&&typeof mediaMatch==='object'){
    const cache=new Map();w.matchMedia=query=>{if(cache.has(query))return cache.get(query);const media=new w.EventTarget();const text=String(query),maxWidth=text.match(/max-width:\s*(\d+)px/);media.media=text;media.matches=!text.includes('prefers-reduced-motion')&&(!maxWidth||mediaMatch.width<=Number(maxWidth[1]))&&(!text.includes('(hover: none)')||mediaMatch.hover==='none')&&(!text.includes('(pointer: coarse)')||mediaMatch.pointer==='coarse');cache.set(query,media);return media;};
  }
  for(const [k,v]of Object.entries(session))w.sessionStorage.setItem(k,v);
  for(const [k,v]of Object.entries(local))w.localStorage.setItem(k,v);
  const captures=[];w.URL.createObjectURL=b=>{captures.push(b);return 'blob:test';};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
  for(const file of [...(newRelease?['supabase/functions/alien-data/consultation.js']:[]),...(name==='index'?['config.js','consent-material.js',...(cloud?['alien-cloud.js']:[]),'study2-scales.js','ownership-view.js','alien-zoo.js']:['config.js','study2-scales.js','materials.js','researcher.js'])]){const script=w.document.createElement('script');script.textContent=fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');if(file==='config.js'){script.textContent=script.textContent.replace(/\"ALIEN_DATA_API_BASE\":\s*\"[^\"]+\",?/,'');if(cloud)script.textContent=script.textContent.replace('Object.freeze({','Object.freeze({\"ALIEN_DATA_API_BASE\":\"https://backend.test/functions/v1/alien-data\",');}w.document.body.appendChild(script);}
  w.confirm=()=>true;
  if(name==='researcher'){const script=w.document.createElement('script');script.textContent=fs.readFileSync(new URL('../alien-researcher.js',import.meta.url),'utf8');w.document.body.appendChild(script);}
  return {dom,w,document:w.document,errors,captures,close:()=>w.close()};
}
export function fetchHandler(handler){return (url,init={})=>handler(new Request(url,{...init,headers:{Origin:'https://huangrui1008-collab.github.io',...init.headers}}));}

export function fillStudyForm(b){const form=b.document.getElementById('studyForm');if(!form)throw Error('Expected study questionnaire');for(const name of new Set([...form.querySelectorAll('input[type=radio]')].map(input=>input.name))){const input=form.querySelector('input[name="'+name+'"]');input.checked=true;input.dispatchEvent(new b.w.Event('change',{bubbles:true}));}form.dispatchEvent(new b.w.Event('submit',{bubbles:true,cancelable:true}));}
export function enterGame(b){b.document.querySelector('[data-do=start]').click();b.document.querySelector('[data-do=consent-agree]').click();fillStudyForm(b);}

export function acceptedConsent(){const text=fs.readFileSync(new URL('../consent-material.js',import.meta.url),'utf8');const cfg=JSON.parse(vm.runInNewContext(text+';JSON.stringify(STUDY2_CONSENT)'));return {obtained:true,status:'agreed',decision:'agreed',material_version:cfg.version,text_sha256:cfg.text_sha256,source_pdf_sha256:cfg.source_pdf_sha256,viewed_at:'2026-12-08T00:00:00.000Z',accepted_at:'2026-12-08T00:01:00.000Z',after_legacy_activity:false};}
