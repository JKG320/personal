import {configured,authenticated,checkPassword,sessionToken,setSession,sameOrigin,consumeLoginAttempt} from '../../server/security.js';
import {body,json,fail,method} from '../../server/http.js';
import {isLocal} from '../../server/storage.js';
export default async function handler(req,res){try{
  method(req,['GET','POST','DELETE']);
  if(req.method==='GET')return json(res,200,{configured:configured(),authenticated:authenticated(req),local:isLocal()});
  sameOrigin(req);
  if(req.method==='DELETE'){setSession(res);return json(res,200,{authenticated:false});}
  if(!configured())return json(res,503,{error:'Admin setup is incomplete. Connect private storage and set ADMIN_PASSWORD in Vercel.'});
  const input=await body(req,2000);await consumeLoginAttempt(req);
  if(!checkPassword(input.password))return json(res,401,{error:'That password is not correct.'});
  setSession(res,sessionToken());return json(res,200,{authenticated:true});
}catch(error){fail(res,error);}}
