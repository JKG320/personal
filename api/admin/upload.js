import {handleUpload} from '@vercel/blob/client';
import {requireAdmin,sameOrigin} from '../../server/security.js';
import {isLocal,localPath} from '../../server/storage.js';
import {body,json,fail,method} from '../../server/http.js';
import {MEDIA_PATH} from '../../site/assets/content-model.js';
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
export default async function handler(req,res){try{
  method(req,['POST']);
  if(isLocal()&&req.headers['content-type']?.startsWith('image/')){
    requireAdmin(req);sameOrigin(req);
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','image/gif':'gif'}[req.headers['content-type']];
    if(!ext)throw Object.assign(new Error('Unsupported image.'),{status:400});
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>20*1024*1024)throw Object.assign(new Error('Image is too large.'),{status:413});chunks.push(chunk);}
    const pathname='assets/'+randomUUID()+'.'+ext,file=localPath(pathname);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,Buffer.concat(chunks));return json(res,200,{pathname});
  }
  const input=await body(req,20000);
  if(input.type==='blob.generate-client-token'){sameOrigin(req);requireAdmin(req);}
  else if(input.type!=='blob.upload-completed')throw Object.assign(new Error('Invalid upload.'),{status:400});
  const result=await handleUpload({body:input,request:req,onBeforeGenerateToken:async pathname=>{
    requireAdmin(req);
    if(!MEDIA_PATH.test(pathname))throw new Error('Invalid upload path.');
    return {allowedContentTypes:['image/jpeg','image/png','image/webp','image/avif','image/gif','video/mp4','video/webm'],maximumSizeInBytes:100*1024*1024,validUntil:Date.now()+10*60*1000,addRandomSuffix:false,allowOverwrite:false};
  },onUploadCompleted:async()=>{}});
  return json(res,200,result);
}catch(error){fail(res,error);}}
