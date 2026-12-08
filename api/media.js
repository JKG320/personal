import {authenticated} from '../server/security.js';
import {readCatalog,readAsset,isLocal,localPath} from '../server/storage.js';
import {assetPaths,MEDIA_PATH} from '../site/assets/content-model.js';
import {json,fail,method} from '../server/http.js';
import {createReadStream,existsSync} from 'node:fs';
import {Readable} from 'node:stream';
export default async function handler(req,res){try{
  method(req,['GET']);const url=new URL(req.url,'http://localhost'),path=url.searchParams.get('path');
  if(!path||!MEDIA_PATH.test(path))return json(res,404,{error:'Not found.'});
  const preview=url.searchParams.get('preview')==='1';
  if(preview&&!authenticated(req))return json(res,401,{error:'Please sign in.'});
  if(!preview){const {catalog}=await readCatalog();if(!Object.values(catalog.projects).some(r=>assetPaths(r.published).includes(path)))return json(res,404,{error:'Not found.'});}
  res.setHeader('Cache-Control',preview?'private, no-store':'public, max-age=60');res.setHeader('X-Content-Type-Options','nosniff');
  if(isLocal()){
    if(!existsSync(localPath(path)))return json(res,404,{error:'Not found.'});
    const ext=path.split('.').pop();res.setHeader('Content-Type',({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',avif:'image/avif',gif:'image/gif',mp4:'video/mp4',webm:'video/webm'})[ext]);return createReadStream(localPath(path)).pipe(res);
  }
  const result=await readAsset(path);if(!result)return json(res,404,{error:'Not found.'});
  res.setHeader('Content-Type',result.blob.contentType||'application/octet-stream');
  return Readable.fromWeb(result.stream).pipe(res);
}catch(error){fail(res,error);}}
