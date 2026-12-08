export const json = (res,status,value) => {res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(value));};
export async function body(req, limit = 800000) {
  if (req.body !== undefined) {
    const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body);
    if(Buffer.byteLength(raw)>limit)throw Object.assign(new Error('Request too large.'),{status:413});
    try{return JSON.parse(raw);}catch{throw Object.assign(new Error('Invalid JSON.'),{status:400});}
  }
  let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>limit)throw Object.assign(new Error('Request too large.'),{status:413});}
  try{return JSON.parse(raw);}catch{throw Object.assign(new Error('Invalid JSON.'),{status:400});}
}
export const fail = (res,error) => json(res,error.status||500,{error:error.status?error.message:'Something could not be saved. Please try again.'});
export const method = (req,allowed) => {if(!allowed.includes(req.method))throw Object.assign(new Error('Method not allowed.'),{status:405});};
