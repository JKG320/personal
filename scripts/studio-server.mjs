import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const routes={
  '/api/ask-site':'api/ask-site.js',
  '/api/admin/session':'api/admin/session.js','/api/admin/projects':'api/admin/projects.js',
  '/api/admin/upload':'api/admin/upload.js','/api/projects':'api/projects.js','/api/media':'api/media.js',
};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json'};
export function createStudioServer(){
  if(process.env.VERCEL)throw new Error('This development server must never run on Vercel.');
  return http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost');
      if(routes[url.pathname]){const {default:handler}=await import(pathToFileURL(resolve(root,routes[url.pathname])).href);await handler(req,res);return;}
      let path=decodeURIComponent(url.pathname);if(path==='/')path='/index.html';if(path==='/admin'||path==='/admin/')path='/admin.html';
      const file=resolve(root,'dist','.'+path),dist=resolve(root,'dist');
      if(!file.startsWith(dist+sep))throw new Error('Not found');
      if(!(await stat(file)).isFile())throw new Error('Not found');
      res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');
      res.end(await readFile(file));
    }catch(error){if(!res.headersSent){res.statusCode=404;res.end('Not found');}else res.end();}
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.env.CMS_LOCAL_STORE='1';
  if(process.argv.includes('--preview')&&!process.env.ADMIN_PASSWORD)process.env.ADMIN_PASSWORD='local-studio-preview-only';
  if(!process.env.ADMIN_PASSWORD){console.error('Set ADMIN_PASSWORD or use --preview for a disposable local studio.');process.exit(1);}
  const port=Number(process.env.PORT||5207);
  createStudioServer().listen(port,'127.0.0.1',()=>{console.log(`Studio preview: http://127.0.0.1:${port}/admin`);if(process.argv.includes('--preview'))console.log('Local preview sign-in: local-studio-preview-only (never used in production).');});
}
