import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const moduleUrl=async(path,replacements={})=>{let source=await readFile(new URL(path,import.meta.url),'utf8');for(const [from,to]of Object.entries(replacements))source=source.replaceAll(from,to);return 'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');};
test('actual admin auth handler preserves rejection, login, refresh, remember-me and logout after dependency cleanup',async()=>{
 const sessions=new Map();let failInsert=false;
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),table=url.pathname.split('/').at(-1);let raw='';for await(const c of req)raw+=c;const body=raw?JSON.parse(raw):null;
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'}).end(data===null?undefined:JSON.stringify(data));};
  if(table==='users'){if(req.method==='PATCH')return reply(204,null);return reply(200,{id:'test-user',email:'test@example.invalid',name:'테스트회원',password_hash:createHash('sha256').update('test-password-only').digest('hex')});}
  if(table==='admins'){
   if(req.method==='PATCH')return reply(204,null);
   return reply(200,{id:'test-admin',username:'testadmin',name:'테스트',role:'super_admin',password_hash:createHash('sha256').update('test-password-only').digest('hex')});
  }
  if(table==='admin_sessions'){
   if(req.method==='POST'){if(failInsert)return reply(500,{code:'TEST_STORAGE',message:'test storage unavailable'});for(const s of body)sessions.set(s.token,s);return reply(201,null);}
   const token=url.searchParams.get('token')?.slice(3);
   if(req.method==='DELETE'){if(token)sessions.delete(token);return reply(204,null);}
   const session=sessions.get(token);
   if(req.method==='PATCH'){if(session)Object.assign(session,body);return reply(204,null);}
   if(session&&new Date(session.expires_at)>new Date())return reply(200,session);
   return reply(406,{code:'PGRST116',message:'No matching session'});
  }
  reply(404,{message:'Unexpected test query'});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const before={url:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY};
 process.env.NEXT_PUBLIC_SUPABASE_URL='http://127.0.0.1:'+server.address().port;process.env.SUPABASE_SERVICE_ROLE_KEY='test-server-key';
 try{
  const serverUrl=await moduleUrl('../src/lib/supabase/server.ts',{'@supabase/supabase-js':pathToFileURL(require.resolve('@supabase/supabase-js')).href});
  const route=await import(await moduleUrl('../src/app/api/admin/auth/route.ts',{'@/lib/supabase/server':serverUrl,'next/server':pathToFileURL(require.resolve('next/server')).href}));
  const memberRoute=await import(await moduleUrl('../src/app/api/auth/route.ts',{'@/lib/supabase/server':serverUrl,'next/server':pathToFileURL(require.resolve('next/server')).href}));
  const memberLogin=password=>memberRoute.POST(new Request('http://localhost/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'login',email:'test@example.invalid',password})}));
  assert.equal((await memberLogin('incorrect')).status,401);const memberResponse=await memberLogin('test-password-only');assert.equal(memberResponse.status,200);assert.equal((await memberResponse.json()).user.email,'test@example.invalid');
  const login=async(password,rememberMe=false)=>route.POST(new Request('http://localhost/api/admin/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'testadmin',password,rememberMe})}));
  assert.equal((await login('incorrect')).status,401);assert.equal(sessions.size,0);
  const start=Date.now(),response=await login('test-password-only');assert.equal(response.status,200);const result=await response.json();assert.ok(result.ok);assert.equal(result.token.length,64);assert.ok(Date.parse(result.expiresAt)-start>=29*60000&&Date.parse(result.expiresAt)-start<=31*60000);assert.equal(sessions.get(result.token).admin_id,'test-admin');
  const request=token=>new Request('http://localhost/api/admin/auth',{headers:{Authorization:'Bearer '+token}});
  assert.equal((await route.GET(new Request('http://localhost/api/admin/auth'))).status,401);
  assert.equal((await route.GET(request('unknown'))).status,401);
  sessions.get(result.token).expires_at=new Date(Date.now()+60000).toISOString();assert.equal((await route.GET(request(result.token))).status,200);assert.ok(Date.parse(sessions.get(result.token).expires_at)>Date.now()+29*60000);
  sessions.get(result.token).expires_at=new Date(Date.now()-60000).toISOString();assert.equal((await route.GET(request(result.token))).status,401);
  const remembered=await(await login('test-password-only',true)).json();const rememberedExpiry=sessions.get(remembered.token).expires_at;assert.ok(Date.parse(rememberedExpiry)>Date.now()+6*86400000);assert.equal((await route.GET(request(remembered.token))).status,200);assert.equal(sessions.get(remembered.token).expires_at,rememberedExpiry);
  assert.equal((await route.DELETE(request(remembered.token))).status,200);assert.equal((await route.GET(request(remembered.token))).status,401);
  failInsert=true;assert.equal((await login('test-password-only')).status,503);
 }finally{if(before.url===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=before.url;if(before.key===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=before.key;await new Promise(resolve=>server.close(resolve));}
});
