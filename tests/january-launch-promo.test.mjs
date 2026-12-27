import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const script=html.match(/<script id="dr-january-promo-script">([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
function harness(iso) {
 let now=Date.parse(iso);const banner={hidden:true};const callbacks={};let timer=null;
 vm.runInNewContext(script,{Date:{UTC:Date.UTC,now:()=>now},document:{getElementById:id=>id==='dr-january-promo'?banner:null,hidden:false,addEventListener:(k,f)=>{callbacks[k]=f}},window:{addEventListener:(k,f)=>{callbacks[k]=f}},setTimeout:(f,ms)=>{timer={f,ms};return 1;},clearTimeout:()=>{timer=null;}});
 return {banner,setDate(iso){now=Date.parse(iso)},wake(){callbacks.pageshow()},timer(){return timer}};
}
test('January offer is hidden until launch and after January, shown during eligible period',()=>{
 for(const [iso,hidden] of [['2026-12-31T23:59:59.999Z',true],['2027-01-01T00:00:00Z',false],['2027-01-31T23:59:59.999Z',false],['2027-02-01T00:00:00Z',true]]) assert.equal(harness(iso).banner.hidden,hidden,iso);
});
test('rechecks at launch and expiry when a tab is restored',()=>{
 const a=harness('2026-12-31T23:59:59Z');assert.equal(a.timer().ms,1000);a.setDate('2027-01-01T00:00:00Z');a.wake();assert.equal(a.banner.hidden,false);a.setDate('2027-02-01T00:00:00Z');a.wake();assert.equal(a.banner.hidden,true);
});
test('terms explicitly exclude add-ons and standard rate applies at renewal',()=>{
 assert.match(html,/id="dr-january-promo"[^>]*hidden/);
 assert.match(html,/Annual Full Workspace plans only/);
 assert.match(html,/First 35 eligible businesses\. Excludes add-ons\. Ends 31 January 2027 or when all 35 discounts are redeemed/);
 assert.match(html,/Standard renewal price applies/);
 assert.match(html,/class="dr-january-cta" href="\/pricing\//);
});
