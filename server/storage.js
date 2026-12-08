import {get, put} from '@vercel/blob';
import {createHash, randomUUID} from 'node:crypto';
import {existsSync, readFileSync, mkdirSync, writeFileSync, renameSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
const local = () => !process.env.VERCEL && process.env.CMS_LOCAL_STORE === '1';
export const storageReady = () => local() || Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export const isLocal = local;
export const localPath = path => resolve(process.env.CMS_LOCAL_DIR || '.cms-local', path);
export async function readJSON(path) {
  if (local()) {
    const file = localPath(path);
    if (!existsSync(file)) return {value:null, revision:null};
    const body = readFileSync(file, 'utf8');
    return {value:JSON.parse(body), revision:createHash('sha256').update(body).digest('hex')};
  }
  const result = await get(path, {access:'private', useCache:false});
  if (!result) return {value:null, revision:null};
  return {value:await new Response(result.stream).json(), revision:result.blob.etag};
}
export async function writeJSON(path, value, revision, {temporary = false} = {}) {
  const body = JSON.stringify(value);
  if (local()) {
    const file = localPath(path), existing = existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : null;
    if (existing !== revision) throw Object.assign(new Error('Conflict'), {status:409});
    mkdirSync(dirname(file), {recursive:true});
    const temporaryFile = file + '.' + randomUUID(); writeFileSync(temporaryFile, body); renameSync(temporaryFile, file);
    return createHash('sha256').update(body).digest('hex');
  }
  try {
    const result = await put(path, body, {access:'private', contentType:'application/json', addRandomSuffix:false, allowOverwrite:Boolean(revision), ...(revision ? {ifMatch:revision} : {}), ...(temporary ? {ttlDays:1} : {})});
    return result.etag;
  } catch (error) {
    if (/Precondition|AlreadyExists|already exists/i.test(error.name + ' ' + error.message)) throw Object.assign(new Error('Conflict'), {status:409});
    throw error;
  }
}
export const readCatalog = async () => {const result = await readJSON('cms/catalog.json'); return {catalog:result.value ?? {projects:{}}, revision:result.revision};};
export const readAsset = async path => get(path, {access:'private'});
