import {createAlienDataHandler} from '../supabase/functions/alien-data/handler.mjs';
import {STUDY2_SCALES} from '../supabase/functions/_shared/alien-scales.mjs';
import {recipeOutcome} from '../supabase/functions/experiment-api/game-plans.mjs';
export function cloudFixture({random=()=> 'B'}={}){
 const rows=new Map();let authUser={id:'owner',email:'huangrui1008@gmail.com',email_confirmed_at:'2026-12-08'};let member=true;let reads=0;
 const clone=v=>v?structuredClone(v):null;
 const journal=new Map();const store={async append(id,offset,events){const rows=journal.get(id)||[];for(const [i,e]of events.entries())rows[offset+i]??={payload:clone(e)};journal.set(id,rows);},async journal(id){return clone(journal.get(id)||[])},async get(id){return clone(rows.get(id));},async create(row){if(!rows.has(row.pid))rows.set(row.pid,{client_seq:0,record:{},snapshot_hash:'',status:'in_progress',current_step:'consent',created_at:new Date().toISOString(),...clone(row)});return clone(rows.get(row.pid));},async update(row,patch){const prev=rows.get(row.pid);if(prev.client_seq!==row.client_seq)return null;Object.assign(prev,clone(patch));return clone(prev);},async quota(){return true;},async isResearcher(){return member;},async schema(){reads++;return [{table_name:'alien_zoo_sessions'}];},async list(offset,count){reads++;return [...rows.values()].sort((a,b)=>a.pid.localeCompare(b.pid)).slice(offset,offset+count).map(clone);}};
 const handler=createAlienDataHandler({store,random,auth:async token=>token==='owner'?authUser:null,ready:async()=>true,origins:['https://huangrui1008-collab.github.io']});
 const req=(path,body,token='',jwt='')=>handler(new Request('https://test/functions/v1/alien-data'+path,{method:body?'POST':'GET',headers:{Origin:'https://huangrui1008-collab.github.io',...(token?{'X-Participant-Token':token}:{}),...(jwt?{Authorization:'Bearer '+jwt}:{})},...(body?{body:JSON.stringify(body)}:{})}));
 return {handler,req,rows,store,setUser:u=>authUser=u,setMember:b=>member=b,get reads(){return reads;}};
}
export function cloudRecord(id,group='B',done=false){
 const r={id,kind:'alien-zoo',version:'0.6.0',entry_mode:'fixed',flow_version:'alien-zoo-flow-v1',mode:group==='A'?'delegation':'augmentation',difficulty:'advanced',stage:done?'done':'ai_literacy',flow_current:done?'learning_gain':'ai_literacy',rounds:[],pack:20,chatHistory:[],events:[],flow_steps:{consent:{placeholder:true}},consent:{obtained:false}};
 for(const [stage,cfg]of [...Object.entries(STUDY2_SCALES.scales),['visual_difference',STUDY2_SCALES.graphics]])r.flow_steps[stage]={source_version:STUDY2_SCALES.version,responses:done?Object.fromEntries(cfg.questions.map(q=>[q.id,cfg.options[0].value])):null,draft:{}};
 r.flow_steps.feeding_game={};r.flow_steps.independent_test={};r.flow_steps.self_assessment={placeholder:true};
 if(done){for(let i=0;i<10;i++){const x=[0,i%5,3,2,0],delta=recipeOutcome(x);r.rounds.push({id:'R'+(i+1),x,delta,before:r.pack,after:Math.max(0,r.pack+delta)});r.pack=Math.max(0,r.pack+delta);}r.tests={phase:'complete'};}
 return r;
}

