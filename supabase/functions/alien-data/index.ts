import {createClient} from 'npm:@supabase/supabase-js@2.110.0';
import {createAlienDataHandler} from './handler.mjs';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const checked=(r:any)=>{if(r.error)throw r.error;return r.data;};
const safeColumns='pid,group_name,entry_mode,record_origin,status,current_step,client_seq,record,created_at,updated_at,finished_at';
async function evidence(ids:string[],kind?:string){
 const rows:any[]=[];
 for(let offset=0;;offset+=250){
   let q=db.from('alien_zoo_evidence').select('pid,kind,key,payload,received_at').in('pid',ids);
   if(kind)q=q.eq('kind',kind);
   const part=checked(await q.order('pid').order('kind').order('key').range(offset,offset+249));
   rows.push(...part);
   if(part.length<250)return rows;
 }
}
const store={
 async append(pid:string,offset:number,events:any[]){
  const batch=events.map((payload,i)=>({pid,kind:'event',key:String(offset+i).padStart(9,'0'),payload}));
  checked(await db.from('alien_zoo_evidence').upsert(batch,{ignoreDuplicates:true,onConflict:'pid,kind,key'}));
 },
 async journal(pid:string){return evidence([pid],'event')},
 async turns(pid:string){return (await evidence([pid])).filter(v=>v.kind==='request'||v.kind==='reply')},
 async decorate(rows:any[]){
  if(!rows.length)return;
  const ids=rows.map(row=>row.pid);
  const [log,counts]=await Promise.all([evidence(ids),db.from('alien_zoo_request_counts').select('session_id,requests').in('session_id',ids).then(checked)]);
  for(const row of rows){
   row.request_count=Number(counts.find((v:any)=>v.session_id===row.pid)?.requests??0);
   row.evidence=log.filter(e=>e.pid===row.pid);
  }
 },
 async balance(){
   const key=Deno.env.get('DEEPSEEK_API_KEY')?.trim();
   if(!key)throw Error('unavailable');
   const res=await fetch('https://api.deepseek.com/user/balance',{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!res.ok)throw Error('unavailable');
   const info=await res.json();
   return {available:info.is_available===true,model:Deno.env.get('DEEPSEEK_MODEL')||'deepseek-flash',balances:info.balance_infos.map((x:any)=>({currency:x.currency,total:x.total_balance}))};
 },
 async get(pid:string){return checked(await db.from('alien_zoo_sessions').select('*').eq('pid',pid).maybeSingle());},
 async create(row:any){const r=await db.from('alien_zoo_sessions').insert(row).select('*').single();if(r.error?.code==='23505')return store.get(row.pid);return checked(r);},
 async update(row:any,patch:any){return checked(await db.from('alien_zoo_sessions').update(patch).eq('pid',row.pid).eq('client_seq',row.client_seq).select(safeColumns).maybeSingle());},
 async quota(key:string,limit:number){return checked(await db.rpc('study2_reserve_quota',{p_key:key+':'+new Date().toISOString().slice(0,10),p_limit:limit}));},
 async isResearcher(id:string){return !!checked(await db.from('study2_researchers').select('user_id').eq('user_id',id).maybeSingle());},
 async schema(){return checked(await db.rpc('alien_zoo_field_schema'));},
 async list(offset:number,count:number,before:string){return checked(await db.from('alien_zoo_sessions').select(safeColumns).lte('created_at',before).order('created_at').order('pid').range(offset,offset+count-1)).map((r:any)=>({...r,source:'alien'}));}
};
Deno.serve(createAlienDataHandler({store,origins:['https://huangrui1008-collab.github.io'],async ready(){return checked(await db.rpc('alien_zoo_backend_ready'))===true;},async auth(jwt:string){const {data,error}=await db.auth.getUser(jwt);return error?null:data.user;}}));
