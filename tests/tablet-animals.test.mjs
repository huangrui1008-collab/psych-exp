import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {browser,enterGame} from './helpers.mjs';
test('A/B keep both coat colors and the full count on phone/tablet/desktop; image failure has a visible fallback and one retry',()=>{
 for(const group of ['A','B'])for(const device of [{width:390,hover:'none',pointer:'coarse'},{width:1280,hover:'none',pointer:'coarse'},{width:1280,hover:'hover',pointer:'fine'}]){
  const b=browser('index',async()=>{throw Error('No AI required')},{url:'https://huangrui1008-collab.github.io/psych-exp/?group='+group,mediaMatch:device});
  try{enterGame(b);const animals=b.document.querySelectorAll('.animal-card .critter');assert.equal(animals.length,20);assert.equal(b.document.querySelectorAll('.animal-card [data-coat="green"]').length,10);assert.equal(b.document.querySelectorAll('.animal-card [data-coat="yellow"]').length,10);
   const img=b.document.querySelector('.animal-card [data-coat="yellow"] img'),skin=img.parentElement;assert.match(img.getAttribute('src'),/sub-yellow-icon\.png$/);assert.ok(skin.querySelector('.animal-fallback'));
   const timers=[],original=b.w.setTimeout.bind(b.w);b.w.setTimeout=(fn,ms,...args)=>ms===1000?(timers.push(fn),10001):original(fn,ms,...args);
   img.dispatchEvent(new b.w.Event('error'));assert.equal(img.hidden,true);assert.equal(skin.dataset.ready,'false');assert.equal(timers.length,1);timers[0]();assert.match(img.src,/sub-yellow-icon\.png\?retry=1$/);img.dispatchEvent(new b.w.Event('error'));assert.equal(timers.length,1);img.dispatchEvent(new b.w.Event('load'));assert.equal(img.hidden,false);assert.equal(skin.dataset.ready,'true');assert.equal(animals.length,20);assert.deepEqual(b.errors,[]);
  }finally{b.close();}
 }
});
test('both runtime images are small standard PNGs, and both are preloaded without replacing the original high-resolution files',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 for(const coat of ['green','yellow']){const name='assets/sub/sub-'+coat+'-icon.png',image=fs.readFileSync(new URL('../'+name,import.meta.url));assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(image.readUInt32BE(16),96);assert.ok(image.length<15000);assert.ok(fs.statSync(new URL('../assets/sub/sub-'+coat+'.png',import.meta.url)).size>800000);assert.ok(html.includes('rel="preload" as="image" href="'+name+'"'));}
});
