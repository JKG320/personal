import {readCatalog,storageReady} from '../server/storage.js';
import {json,fail,method} from '../server/http.js';
export default async function handler(req,res){try{
  method(req,['GET']);
  if(!storageReady())return json(res,200,{projects:{}});
  const {catalog}=await readCatalog();
  return json(res,200,{projects:Object.fromEntries(Object.entries(catalog.projects).filter(([,r])=>r.published).map(([slot,r])=>[slot,r.published]))});
}catch(error){fail(res,error);}}
