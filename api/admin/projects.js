import {requireAdmin,sameOrigin} from '../../server/security.js';
import {readCatalog,writeJSON} from '../../server/storage.js';
import {body,json,fail,method} from '../../server/http.js';
import {validateProject,MAX_PROJECTS} from '../../site/assets/content-model.js';
export default async function handler(req,res){try{
  method(req,['GET','PUT']);requireAdmin(req);
  const {catalog,revision}=await readCatalog();
  if(req.method==='GET')return json(res,200,{...catalog,revision});
  sameOrigin(req);const input=await body(req);
  if(!Number.isInteger(input.slot)||input.slot<0||input.slot>=MAX_PROJECTS)throw Object.assign(new Error('Invalid project.'),{status:400});
  if(!['draft','publish','unpublish'].includes(input.action))throw Object.assign(new Error('Invalid action.'),{status:400});
  if(input.revision!==revision)throw Object.assign(new Error('This collection changed in another tab. Reload before saving.'),{status:409});
  let draft;try{draft=validateProject(input.project);}catch(error){throw Object.assign(error,{status:400});}
  const existing=catalog.projects[input.slot];
  catalog.projects[input.slot]={draft,published:input.action==='publish'?structuredClone(draft):input.action==='unpublish'?null:existing?.published??null,updatedAt:new Date().toISOString()};
  const nextRevision=await writeJSON('cms/catalog.json',catalog,revision);
  return json(res,200,{...catalog,revision:nextRevision});
}catch(error){fail(res,error);}}
