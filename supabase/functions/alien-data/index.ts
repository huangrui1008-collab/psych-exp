import {createClient} from 'npm:@supabase/supabase-js@2.110.0';
import {createAlienDataHandler} from './handler.mjs';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const checked=(r:any)=>{if(r.error)throw r.error;return r.data;};
const safeColumns='pid,group_name,entry_mode,record_origin,status,current_step,client_seq,record,created_at,updated_at,finished_at';
const store={
 async get(pid:string){return checked(await db.from('alien_zoo_sessions').select('*').eq('pid',pid).maybeSingle());},
 async create(row:any){const r=await db.from('alien_zoo_sessions').insert(row).select('*').single();if(r.error?.code==='23505')return store.get(row.pid);return checked(r);},
 async update(row:any,patch:any){return checked(await db.from('alien_zoo_sessions').update(patch).eq('pid',row.pid).eq('client_seq',row.client_seq).select(safeColumns).maybeSingle());},
 async quota(key:string,limit:number){return checked(await db.rpc('study2_reserve_quota',{p_key:key+':'+new Date().toISOString().slice(0,10),p_limit:limit}));},
 async isResearcher(id:string){return !!checked(await db.from('study2_researchers').select('user_id').eq('user_id',id).maybeSingle());},
 async schema(){return checked(await db.rpc('alien_zoo_field_schema'));},
 async list(offset:number,count:number,before:string){return checked(await db.from('alien_zoo_sessions').select(safeColumns).lte('created_at',before).order('created_at').order('pid').range(offset,offset+count-1)).map((r:any)=>({...r,source:'alien'}));}
};
Deno.serve(createAlienDataHandler({store,origins:['https://huangrui1008-collab.github.io'],async ready(){return checked(await db.rpc('alien_zoo_backend_ready'))===true;},async auth(jwt:string){const {data,error}=await db.auth.getUser(jwt);return error?null:data.user;}}));
