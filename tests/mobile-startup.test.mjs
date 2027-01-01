import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,ResourceLoader,VirtualConsole} from 'jsdom';
import {settle} from './helpers.mjs';

const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('index.html',root),'utf8');
// Exercise the actual startup script and local assets. No request goes to production.
function open(mode){
  const files=[],calls=[];
  class Assets extends ResourceLoader{
    fetch(url){
      const path=new URL(url).pathname.slice(1);
      files.push(path);
      if(path==='alien-cloud.js' && (mode==='offline'||(mode==='retry'&&!url.includes('retry='))))return Promise.reject(Error('offline'));
      return Promise.resolve(readFileSync(new URL(path,root)));
    }
  }
  const dom=new JSDOM(html,{url:'https://test.invalid/',runScripts:'dangerously',
    virtualConsole:new VirtualConsole(),resources:new Assets(),beforeParse(w){
      w.fetch=async url=>{calls.push(url);throw Error('unexpected network request')};
      if(mode==='blocked')Object.defineProperty(w,'localStorage',{get(){throw Error('denied')}});
      if(mode==='older'){
        Object.defineProperty(w.crypto,'randomUUID',{value:undefined,writable:true});
        w.AbortSignal.timeout=undefined;
        w.Object.hasOwn=undefined;
      }
    }});
  return {w:dom.window,doc:dom.window.document,files,calls};
}

for(const mode of ['older','retry','offline','blocked'])test('mobile page bootstrap: '+mode,async()=>{
  const {w,doc,files,calls}=open(mode);
  try{
    if(mode==='blocked'||mode==='offline'){
      await settle(()=>!doc.querySelector('#retryLoad')?.hidden);
      assert.match(doc.getElementById('loadingTitle').textContent,mode==='blocked'?/保存进度/:/加载未完成/);
      assert.equal(doc.querySelector('[data-do=start]'),null);
    }else{
      await settle(()=>doc.querySelector('[data-do=start]'));
      assert.equal(doc.querySelector('#loadingCard'),null);
      assert.ok(w.AlienCloud);
      assert.match(w.crypto.randomUUID(),/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      assert.equal(typeof w.AbortSignal.timeout,'function');
      assert.equal(files.filter(path=>path==='alien-zoo.js').length,1);
    }
    if(['retry','offline'].includes(mode))assert.equal(files.filter(path=>path==='alien-cloud.js').length,2);
    assert.deepEqual(calls,[]);
    assert.doesNotMatch(html,/sub-(green|yellow)\.png/);
  }finally{w.close()}
});
