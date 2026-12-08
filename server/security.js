import {createHmac, scryptSync, timingSafeEqual, randomBytes} from 'node:crypto';
import {readJSON, writeJSON, storageReady} from './storage.js';
export const COOKIE = 'rev000_admin';
let passwordMemo, keyMemo;
export function setupIssues() {
  const length = process.env.ADMIN_PASSWORD?.length ?? 0;
  const issues = [];
  if (!length) issues.push('password_missing');
  else if (length < 16 || length > 256) issues.push('password_length');
  if (!storageReady()) issues.push('storage');
  return issues;
}
function key() {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 16 || password.length > 256) throw Object.assign(new Error('Admin setup is incomplete.'), {status:503});
  if (passwordMemo !== password) {keyMemo=scryptSync(password, 'rev000/admin/v1', 32);passwordMemo=password;}
  return keyMemo;
}
const signature = value => createHmac('sha256', key()).update(value).digest('base64url');
export function checkPassword(password) {
  if (typeof password !== 'string' || password.length > 256) return false;
  return timingSafeEqual(scryptSync(password, 'rev000/admin/v1', 32), key());
}
export function sessionToken(now = Date.now()) {
  const data = Buffer.from(JSON.stringify({exp:now+8*60*60*1000, nonce:randomBytes(16).toString('hex')})).toString('base64url');
  return data+'.'+signature(data);
}
export function authenticated(req, now = Date.now()) {
  try {
    const token = (req.headers.cookie ?? '').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
    if (!token || token.length > 1000) return false;
    const [data, sig, extra] = token.split('.');
    if (!data || !sig || extra) return false;
    const expected = Buffer.from(signature(data)), supplied = Buffer.from(sig);
    if (expected.length !== supplied.length || !timingSafeEqual(expected,supplied)) return false;
    const parsed = JSON.parse(Buffer.from(data,'base64url').toString());
    return Number.isFinite(parsed.exp) && parsed.exp > now && parsed.exp <= now+8*60*60*1000;
  } catch {return false;}
}
export function requireAdmin(req) {if (!authenticated(req)) throw Object.assign(new Error('Please sign in again.'),{status:401});}
export function sameOrigin(req) {
  const expected = (process.env.VERCEL ? 'https://' : 'http://') + req.headers.host;
  if (req.headers.origin !== expected || req.headers['x-admin-request'] !== '1' || req.headers['sec-fetch-site'] === 'cross-site') throw Object.assign(new Error('Request not allowed.'),{status:403});
}
export function setSession(res, token = '') {
  res.setHeader('Set-Cookie',`${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${token?28800:0}${process.env.VERCEL?'; Secure':''}`);
}
export async function consumeLoginAttempt(req) {
  // Shared, atomic limits survive serverless cold starts; raw IP addresses are never stored.
  const ip = process.env.VERCEL ? req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || 'unknown' : req.socket?.remoteAddress || 'local';
  const path = 'security/login/'+signature(String(ip).split(',')[0])+'.json';
  for (let i=0;i<3;i++) {
    const {value, revision} = await readJSON(path), now = Date.now();
    const record = value?.until > now ? value : {count:0,until:now+10*60*1000};
    if (record.count >= 8) throw Object.assign(new Error('Too many attempts. Try again in 10 minutes.'),{status:429});
    try {await writeJSON(path,{...record,count:record.count+1},revision,{temporary:true});return;}
    catch(error) {if (error.status!==409) throw error;}
  }
  throw Object.assign(new Error('Please wait before trying again.'),{status:429});
}
