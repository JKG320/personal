import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStudioServer} from '../scripts/studio-server.mjs';
import {sessionToken,authenticated} from '../server/security.js';
import {createProject,validateProject} from '../site/assets/content-model.js';
let server,origin,cookie,dir;
before(async()=>{
  dir=await mkdtemp(join(tmpdir(),'rev000-admin-test-'));process.env.CMS_LOCAL_STORE='1';process.env.CMS_LOCAL_DIR=dir;process.env.ADMIN_PASSWORD='disposable-integration-test-password';
  server=createStudioServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
});
after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});});
async function request(path,{auth=true,method='GET',data,headers={}}={}){
  const response=await fetch(origin+path,{method,headers:{...(auth&&cookie?{Cookie:cookie}:{}),...(method!=='GET'?{Origin:origin,'X-Admin-Request':'1','Content-Type':'application/json'}:{}),...headers},...(data!==undefined?{body:JSON.stringify(data)}:{})});
  return {status:response.status,data:await response.json(),headers:response.headers};
}
test('admin APIs fail closed without a session and login rejects cross-origin requests',async()=>{
  assert.equal((await request('/api/admin/projects',{auth:false})).status,401);
  assert.equal((await request('/api/admin/session',{method:'POST',data:{password:process.env.ADMIN_PASSWORD},headers:{Origin:'https://attacker.example'}})).status,403);
  assert.equal((await request('/api/admin/session',{method:'POST',data:{password:'wrong'}})).status,401);
  const login=await request('/api/admin/session',{method:'POST',data:{password:process.env.ADMIN_PASSWORD}});
  assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
  assert.match(login.headers.get('set-cookie'),/HttpOnly/);assert.match(login.headers.get('set-cookie'),/SameSite=Strict/);
  assert.equal((await request('/api/admin/session')).data.authenticated,true);
});
test('draft content and uploads stay private; publish exposes only the saved published version',async()=>{
  const path='assets/12345678-1234-1234-1234-123456789012.png';await mkdir(join(dir,'assets'));await writeFile(join(dir,path),Buffer.from([137,80,78,71]));
  let project={...createProject(0),title:'Integration project',blocks:[{id:'image-1',type:'image',images:[{path,alt:'An accessible image'}]}]};
  let result=await request('/api/admin/projects',{method:'PUT',data:{slot:0,project,revision:null,action:'draft'}});assert.equal(result.status,200);
  assert.deepEqual((await request('/api/projects',{auth:false})).data.projects,{});
  assert.equal((await request('/api/media?path='+path,{auth:false})).status,404);
  assert.equal((await request('/api/media?path='+path+'&preview=1',{auth:false})).status,401);
  const asset=await fetch(origin+'/api/media?path='+path+'&preview=1',{headers:{Cookie:cookie}});assert.equal(asset.status,200);assert.equal(asset.headers.get('content-type'),'image/png');
  result=await request('/api/admin/projects',{method:'PUT',data:{slot:0,project,revision:result.data.revision,action:'publish'}});assert.equal(result.status,200);
  assert.equal((await request('/api/projects',{auth:false})).data.projects[0].title,'Integration project');
  assert.equal((await fetch(origin+'/api/media?path='+path)).status,200);
  project={...project,title:'A private new title'};
  result=await request('/api/admin/projects',{method:'PUT',data:{slot:0,project,revision:result.data.revision,action:'draft'}});
  assert.equal((await request('/api/projects',{auth:false})).data.projects[0].title,'Integration project');
  result=await request('/api/admin/projects',{method:'PUT',data:{slot:0,project,revision:result.data.revision,action:'unpublish'}});
  assert.equal(result.data.projects[0].draft.title,'A private new title');assert.deepEqual((await request('/api/projects',{auth:false})).data.projects,{});
  assert.equal((await request('/api/media?path='+path,{auth:false})).status,404);
});
test('stale saves and concurrent edits cannot overwrite newer content',async()=>{
  const initial=await request('/api/admin/projects'),project=createProject(1);
  const payload={slot:1,project,revision:initial.data.revision,action:'draft'};
  const results=await Promise.all([request('/api/admin/projects',{method:'PUT',data:payload}),request('/api/admin/projects',{method:'PUT',data:payload})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
});
test('schemas reject script links, path traversal, duplicated IDs and invalid uploads',async()=>{
  const project=createProject(2);
  assert.throws(()=>validateProject({...project,blocks:[{id:'a',type:'link',url:'javascript:alert(1)'}]}));
  assert.throws(()=>validateProject({...project,blocks:[{id:'a',type:'image',images:[{path:'../cms/catalog.json'}]}]}));
  assert.throws(()=>validateProject({...project,blocks:[{id:'a',type:'text'},{id:'a',type:'text'}]}));
  assert.equal((await request('/api/admin/upload',{auth:false,method:'POST',data:{type:'blob.generate-client-token',payload:{pathname:'assets/anything.png'}}})).status,401);
  assert.equal((await request('/api/media?path=../cms/catalog.json',{auth:false})).status,404);
});
test('sessions reject tampering, expiry and password rotation; password attempts are limited across requests',async()=>{
  const token=sessionToken(),req={headers:{cookie:'rev000_admin='+token}};assert.equal(authenticated(req),true);
  assert.equal(authenticated({headers:{cookie:'rev000_admin='+token+'tampered'}}),false);
  assert.equal(authenticated(req,Date.now()+9*60*60*1000),false);
  const password=process.env.ADMIN_PASSWORD;process.env.ADMIN_PASSWORD='a-different-test-password';assert.equal(authenticated(req),false);process.env.ADMIN_PASSWORD=password;
  let result;for(let i=0;i<10;i++)result=await request('/api/admin/session',{auth:false,method:'POST',data:{password:'wrong'}});
  assert.equal(result.status,429);
});
