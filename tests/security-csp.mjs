import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
let count=0;
async function inspect(dir) {
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory()){await inspect(file);continue;}
  if(!entry.name.endsWith('.html'))continue;
  const html=await readFile(file,'utf8');
  const m=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i);
  assert.ok(m,file+' has no CSP');
  assert.ok(m.index < html.search(/<script\b|<link\b/i),file+' CSP is late');
  const directives=Object.fromEntries(m[1].split('; ').map(d=>{const [k,...v]=d.split(' ');return [k,v]}));
  assert.deepEqual(directives['object-src'],["'none'"]);
  assert.deepEqual(directives['script-src-attr'],["'none'"]);
  assert.ok(!directives['script-src'].includes("'unsafe-inline'"));
  for(const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
   if(/\bsrc\s*=/i.test(script[1]))continue;
   const hash="'sha256-"+createHash('sha256').update(script[2].replace(/\r\n?/g,'\n')).digest('base64')+"'";
   assert.ok(directives['script-src'].includes(hash),file+' missing inline hash');
  }
  assert.ok(html.includes('<meta name="referrer" content="strict-origin-when-cross-origin">'));
  count++;
 }
}
await inspect('dist');
assert.ok(count>=55);
console.log('Verified CSP and inline-script hashes on '+count+' built pages');
