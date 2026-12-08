// Activate only after the original Supabase project's data function and access controls are live.
import fs from 'node:fs/promises';
const configPath=new URL('../config.js',import.meta.url);
const text=await fs.readFile(configPath,'utf8');const config=JSON.parse(text.match(/Object\.freeze\(([\s\S]+)\);/)[1]);
const endpoint=config.SUPABASE_URL+'/functions/v1/alien-data';
const headers={apikey:config.SUPABASE_KEY,Origin:'https://huangrui1008-collab.github.io'};
const health=await fetch(endpoint+'/health',{headers,signal:AbortSignal.timeout(20000)});const result=await health.json();
if(!health.ok||result.ready!==true||result.version!=='alien-zoo-cloud-v1')throw Error('Cloud data backend is not ready; frontend configuration was not changed.');
for(const path of ['/research/records','/research/schema']){const r=await fetch(endpoint+path,{headers,signal:AbortSignal.timeout(20000)});if(r.status!==401)throw Error('Anonymous research access did not fail closed; frontend configuration was not changed.');}
const table=await fetch(config.SUPABASE_URL+'/rest/v1/alien_zoo_sessions?select=pid&limit=1',{headers,signal:AbortSignal.timeout(20000)});
if(![401,403].includes(table.status))throw Error('Anonymous direct table access did not fail closed; frontend configuration was not changed.');
config.ALIEN_DATA_API_BASE=endpoint;
await fs.writeFile(configPath,'// Public project settings only. Never place an AI key or service-role key here.\nconst APP_CONFIG = Object.freeze('+JSON.stringify(config,null,2)+');\n');
console.log('Backend ready; anonymous research/table reads rejected; cloud configuration enabled locally. Publish the reviewed frontend to activate it on the website.');
