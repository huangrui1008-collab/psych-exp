import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
// URLSession follows the Mac's network configuration. Only the two game routes
// are supported by the helper. Request data travels on stdin, never in arguments.
export function macFetch(url,{body,headers,signal}){
 return new Promise((resolve,reject)=>{
  const proc=spawn('/usr/bin/swift',[fileURLToPath(new URL('preview-network.swift',import.meta.url))],{signal,stdio:['pipe','pipe','ignore']});
  const chunks=[];
  proc.on('error',reject);
  proc.stdin.on('error',reject);
  proc.stdout.on('data',chunk=>chunks.push(chunk));
  proc.once('close',code=>{
   if(code!==0)return reject(Error('连接失败'));
   const buf=Buffer.concat(chunks),split=buf.indexOf(10);
   try{resolve(new Response(buf.subarray(split+1),{status:Number(buf.subarray(0,split).toString())}));}catch(e){reject(e);}
  });
  proc.stdin.end(JSON.stringify({url,body,headers}));
 });
}
