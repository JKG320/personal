import {put} from '@vercel/blob/client';
import {createProject,createBlock,starterBlocks,TEMPLATES,validateProject,MAX_PROJECTS} from '../site/assets/content-model.js';
import {renderBlocks,mediaURL} from '../site/assets/content-view.js';

const root=document.querySelector('#admin-root');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const code=slot=>'A'+String(slot+1).padStart(3,'0');
const labels={text:'Text',heading:'Heading',image:'Full-width image',pair:'Image pair',gallery:'Gallery',split:'Image + text',quote:'Quote',video:'Video embed',link:'Link',spacer:'Space'};
let records={},revision=null,slot=0,project=createProject(0),dirty=false,busy=false,local=false,previewMode=false,pointerDrag=null,conflict=false,previewFrame=0;
const drafts=new Map();
async function api(path,options={}){
  const response=await fetch(path,{credentials:'same-origin',...options,headers:{'X-Admin-Request':'1',...(options.body&&typeof options.body==='string'?{'Content-Type':'application/json'}:{}),...options.headers}});
  const data = await response.json().catch(() => null);
  if(!response.ok || !data){const error=new Error(data?.error||'Could not complete this request.');error.status=response.status;throw error;}
  return data;
}
function toast(message,bad=false){
  document.querySelector('.message')?.remove();
  const box=document.createElement('div');box.className='message'+(bad?' bad':'');box.setAttribute('role',bad?'alert':'status');box.textContent=message;document.body.append(box);setTimeout(()=>box.remove(),6000);
}
function login(configured=true,error='',issues=[]){
  const setupMessages = {
    password_missing: 'The deployment is missing ADMIN_PASSWORD. Add it in the Production environment, then redeploy.',
    password_length: 'Set ADMIN_PASSWORD to a unique password of 16–256 characters in the Production environment, then redeploy.',
    storage: 'Connect the private Vercel Blob store to Production with a read-write token, then redeploy.',
  };
  const setupMessage = issues.map(issue => setupMessages[issue]).filter(Boolean).join(' ') || 'The studio setup is incomplete.';
  root.innerHTML=`
    <main class="login-shell">
      <section class="login-card">
        <header class="login-heading">
          <div class="eyebrow">Studio</div>
          <h1 class="brand login-brand"><strong>REV</strong> <span>000</span><img src="/favicon.svg" alt=""></h1>
        </header>
        ${configured ? `<form id="login-form">
          <label>Password<input type="password" name="password" autocomplete="current-password" required autofocus minlength="16" maxlength="256"></label>
          <p class="error" role="alert">${esc(error)}</p>
          <button class="primary" type="submit">Open studio →</button>
        </form>` : `<p>${esc(setupMessage)}</p>`}
        <footer><a href="/">Back to public view</a></footer>
      </section>
    </main>`;
  document.querySelector('#login-form')?.addEventListener('submit',async event=>{
    event.preventDefault();const button=event.currentTarget.querySelector('button'),password=event.currentTarget.elements.password.value;button.disabled=true;button.textContent='Signing in…';
    try{await api('/api/admin/session',{method:'POST',body:JSON.stringify({password})});await load();}
    catch(error){login(true,error.message);}
  });
}
async function boot(){
  try{const session=await api('/api/admin/session');local=session.local;if(session.authenticated)await load();else login(session.configured,'',session.setupIssues);}
  catch{root.innerHTML='<main class="login-shell"><section class="login-card"><h1>Studio is unavailable.</h1><p>Check your connection, then reload this page.</p><a href="/admin">Try again</a></section></main>';}
}
async function load(){const data=await api('/api/admin/projects');records=data.projects;revision=data.revision;conflict=false;selectProject(slot);}
function selectProject(next){
  if(dirty)drafts.set(slot,structuredClone(project));
  slot=next;project=structuredClone(drafts.get(slot)||records[slot]?.draft||createProject(slot));dirty=drafts.has(slot);render();
}
function field(label,name,value,{area=false,placeholder=''}={}){
  return `<label>${esc(label)}${area?`<textarea data-project-field="${name}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`:`<input data-project-field="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}">`}</label>`;
}
function blockField(block,label,name,{area=false,placeholder=''}={}){
  return `<label>${esc(label)}${area?`<textarea data-block-field="${name}" data-id="${block.id}" placeholder="${esc(placeholder)}">${esc(block[name])}</textarea>`:`<input data-block-field="${name}" data-id="${block.id}" value="${esc(block[name])}" placeholder="${esc(placeholder)}">`}</label>`;
}
function blockEditor(block,index){
  let body='';
  if(['text','heading','quote'].includes(block.type))body+=blockField(block,block.type==='quote'?'Quote':block.type==='heading'?'Heading':'Text','text',{area:block.type!=='heading',placeholder:block.type==='text'?'Tell the story in your own words…':''});
  if(['image','pair','gallery','split'].includes(block.type)){
    const max=block.type==='pair'?2:['image','split'].includes(block.type)?1:12;
    body+=block.images.map((image,imageIndex)=>`<div class="image-tools">${/\.(mp4|webm)$/.test(image.path)?`<video src="${esc(mediaURL(image.path,true))}" muted></video>`:`<img src="${esc(mediaURL(image.path,true))}" alt="">`}<div><input aria-label="Image description" data-image-field="alt" data-id="${block.id}" data-image="${imageIndex}" value="${esc(image.alt)}" placeholder="Describe this image for accessibility"><input class="image-caption" aria-label="Image caption" data-image-field="caption" data-id="${block.id}" data-image="${imageIndex}" value="${esc(image.caption)}" placeholder="Optional caption"><button class="quiet danger" data-action="remove-image" data-id="${block.id}" data-image="${imageIndex}">Remove</button></div></div>`).join('');
    if(block.images.length<max)body+=`<label class="dropzone" data-upload="${block.id}"><span role="status">Drop ${block.type==='pair'?'two images':'photos or a video'} here, or click to upload</span><small>JPEG, PNG, WebP, AVIF, GIF · MP4, WebM · up to 100 MB</small><input type="file" data-file="${block.id}" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm" ${max>1?'multiple':''}></label>`;
    if(block.type==='split')body+=blockField(block,'Text beside the image','text',{area:true})+`<label>Image placement<select data-block-field="align" data-id="${block.id}"><option value="left" ${block.align==='left'?'selected':''}>Image on the left</option><option value="right" ${block.align==='right'?'selected':''}>Image on the right</option></select></label>`;
    body+=blockField(block,'Section caption','caption');
  }
  if(block.type==='quote')body+=blockField(block,'Credit / attribution','caption');
  if(block.type==='video')body+=blockField(block,'YouTube or Vimeo URL','url',{placeholder:'https://…'})+blockField(block,'Video title','heading');
  if(block.type==='link')body+=blockField(block,'Link label','heading',{placeholder:'Visit the project'})+blockField(block,'Website URL','url',{placeholder:'https://…'})+blockField(block,'Context','text',{area:true});
  if(block.type==='spacer')body+=`<label>Space<select data-block-field="spacing" data-id="${block.id}">${['small','medium','large'].map(s=>`<option ${block.spacing===s?'selected':''}>${s}</option>`).join('')}</select></label>`;
  return `<section class="edit-block" data-block-id="${block.id}"><div class="block-bar"><button class="drag-handle" draggable="true" data-drag="${block.id}" aria-label="Drag ${esc(labels[block.type])} section">⠿</button><span class="block-label">${index+1}. ${labels[block.type]}</span><div class="block-actions"><button data-action="up" data-id="${block.id}" aria-label="Move section up" ${index===0?'disabled':''}>↑</button><button data-action="down" data-id="${block.id}" aria-label="Move section down" ${index===project.blocks.length-1?'disabled':''}>↓</button><button data-action="duplicate" data-id="${block.id}" aria-label="Duplicate section">⧉</button><button data-action="remove" class="danger" data-id="${block.id}" aria-label="Remove section">×</button></div></div>${body}</section>`;
}
function render(){
  const total=Math.min(MAX_PROJECTS,Math.max(15,...Object.keys(records).map(s=>Number(s)+1),slot+1));
  root.innerHTML=`<header class="topbar"><a class="brand" href="/" target="_blank" rel="noopener">REV <span>000</span><img src="/favicon.svg" alt=""></a><span class="eyebrow">Content studio</span><div class="toolbar"><span class="save-status ${dirty?'unsaved':''}">${dirty?'Unsaved changes':records[slot]?'Saved':'New draft'}</span><button data-action="preview">${previewMode?'Back to editor':'Preview'}</button><button data-action="save" ${busy?'disabled':''}>Save draft</button><button class="primary" data-action="publish" ${busy?'disabled':''}>Publish ↗</button><button class="quiet logout" data-action="logout">Sign out</button></div></header><main class="studio ${previewMode?'show-preview':''}"><aside class="sidebar"><div class="sidebar-head"><span class="eyebrow">My collection</span><button data-action="new" aria-label="Add a project">+</button></div><nav class="project-list" aria-label="Projects">${Array.from({length:total},(_,i)=>{const p=drafts.get(i)||records[i]?.draft||createProject(i);return `<button class="project-item ${i===slot?'active':''}" data-select="${i}"><span class="code">${code(i)}</span><span><strong>${esc(p.title)}</strong><small>${records[i]?.published?'● Published':records[i]?'Draft':'Not edited'}</small></span></button>`;}).join('')}</nav></aside><section class="editor">${conflict?'<div class="conflict">Another tab saved changes. Your work is still here. <button data-action="reload">Reload saved collection</button></div>':''}<div class="editor-heading"><div><div class="eyebrow">${code(slot)} / Project</div><h1>Shape the story.</h1></div><span class="badge">${records[slot]?.published?'Published + editable draft':'Draft'}</span></div><div class="fields">${field('Project title','title',project.title)}${field('Short description on the card landing','description',project.description,{area:true,placeholder:'A few sentences to introduce the project.'})}<div class="field-row">${field('Discipline','discipline',project.discipline)}${field('Year','year',project.year)}</div><label>Starting template<select data-project-field="template">${Object.entries(TEMPLATES).map(([id,t])=>`<option value="${id}" ${project.template===id?'selected':''}>${t.name}</option>`).join('')}</select></label><p class="template-note">${TEMPLATES[project.template].description} Switching templates keeps your existing sections.</p></div><div class="divider"></div><div class="section-header"><h2>Content sections</h2><small>Drag ⠿ to rearrange</small></div><div class="block-list">${project.blocks.length?project.blocks.map(blockEditor).join(''):'<div class="empty-editor">A blank page for your next idea.<br>Choose a section below, or <button class="quiet" data-action="starter">add template sections →</button></div>'}</div><div class="add-section"><span>Add a section</span><div class="add-options">${Object.entries(labels).map(([type,label])=>`<button data-add="${type}">+ ${label}</button>`).join('')}</div></div>${records[slot]?.published?'<p class="publish-info">Saving a draft keeps the current website as it is. Publish when you are ready.</p><button class="quiet danger" data-action="unpublish">Unpublish this project’s content</button>':''}</section><aside class="preview-panel"><div class="preview-head"><span class="eyebrow">Live preview</span><span>Draft · visible only to you</span></div><article class="preview-screen"><div class="eyebrow">${code(slot)} / Field notes</div><h2 id="preview-title"></h2><p class="preview-description"></p><div class="content-blocks"></div></article></aside></main>`;
  updatePreview();bind();
}
function updatePreview(){
  const title=document.querySelector('#preview-title');if(!title)return;
  title.textContent=project.title;document.querySelector('.preview-description').textContent=project.description;
  renderBlocks(document.querySelector('.content-blocks'),project.blocks,{preview:true,placeholders:true});
}
function changed(){
  dirty=true;drafts.set(slot,structuredClone(project));
  const status=document.querySelector('.save-status');if(status){status.textContent='Unsaved changes';status.classList.add('unsaved');}
  clearTimeout(previewFrame);previewFrame=setTimeout(updatePreview,180);
}
function block(id){return project.blocks.find(b=>b.id===id);}
function mutate(fn){fn();changed();render();}
async function save(action){
  if(busy)return;
  try{validateProject(project);}catch(error){toast(error.message,true);return;}
  busy=true;render();
  try{
    const data=await api('/api/admin/projects',{method:'PUT',body:JSON.stringify({slot,project,revision,action})});
    records=data.projects;revision=data.revision;drafts.delete(slot);dirty=false;conflict=false;toast(action==='publish'?'Published. Your website is updated.':action==='unpublish'?'Unpublished. Your draft is safe.':'Draft saved.');
  }catch(error){if(error.status===401){toast('Your session expired. Sign in again; your draft is kept in this tab.',true);login(true);return;}if(error.status===409)conflict=true;toast(error.message,true);}
  finally{busy=false;if(document.querySelector('.studio'))render();}
}
async function prepareMedia(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return {file};
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const {width, height} = bitmap;
    const scale = Math.min(1, 2400 / Math.max(width, height));
    if (scale === 1 && file.size <= 1_000_000) return {file, width, height};
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const compressed = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.88));
    if (compressed && compressed.type === 'image/webp' && (scale < 1 || compressed.size < file.size)) {
      return {file: compressed, width: canvas.width, height: canvas.height};
    }
    return {file, width, height};
  } catch {
    return {file};
  } finally {
    bitmap?.close();
  }
}

const mediaExtensions = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif',
  'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm',
};

async function uploadMedia(file, status) {
  const controller = new AbortController();
  let idleTimer;
  let lastLoaded = 0;
  function resetTimeout() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => controller.abort(), 45_000);
  }

  resetTimeout();
  try {
    status('Connecting to storage…');
    if (local) {
      return await api('/api/admin/upload', {
        method: 'POST', headers: {'Content-Type': file.type}, body: file, signal: controller.signal,
      });
    }
    const pathname = 'assets/' + crypto.randomUUID() + '.' + mediaExtensions[file.type];
    const multipart = file.size > 5 * 1024 * 1024;
    const {clientToken} = await api('/api/admin/upload', {
      method: 'POST', signal: controller.signal,
      body: JSON.stringify({type: 'blob.generate-client-token', payload: {pathname, multipart}}),
    });
    resetTimeout();
    status('Uploading…');
    return await put(pathname, file, {
      access: 'private', token: clientToken, contentType: file.type, multipart,
      abortSignal: controller.signal,
      onUploadProgress({loaded, percentage}) {
        if (loaded > lastLoaded) {
          lastLoaded = loaded;
          resetTimeout();
        }
        status(percentage >= 100 ? 'Finishing upload…' : 'Uploading ' + Math.round(percentage) + '%');
      },
    });
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The upload stalled. Please try again.');
    throw error;
  } finally {
    clearTimeout(idleTimer);
  }
}

async function uploadFiles(id, files) {
  const target = block(id);
  if (busy || !target || !files.length) return;
  busy = true;
  render();
  const max = target.type === 'pair' ? 2 : ['image', 'split'].includes(target.type) ? 1 : 12;
  const errors = [];
  let count = 0;
  try {
    for (const original of files) {
      if (target.images.length >= max) {
        errors.push('This section is full. Add another section for more images.');
        break;
      }
      if (!mediaExtensions[original.type] || original.size > 100 * 1024 * 1024) {
        errors.push('Choose a supported image or video under 100 MB.');
        continue;
      }
      const status = message => {
        const label = root.querySelector(`[data-upload="${id}"] span`);
        if (label) label.textContent = `${message} ${original.name}`;
      };
      try {
        status('Preparing…');
        const {file, width, height} = await prepareMedia(original);
        const {pathname} = await uploadMedia(file, status);
        target.images.push({path: pathname, alt: '', caption: '', fit: 'cover', width, height});
        changed();
        count++;
      } catch (error) {
        errors.push(original.name + ': ' + (error.message || 'Upload failed. Please try again.'));
      }
    }
  } finally {
    busy = false;
    render();
  }
  if (errors.length) {
    const message = document.createElement('p');
    message.className = 'error';
    message.setAttribute('role', 'alert');
    message.textContent = errors.join(' ');
    root.querySelector(`.edit-block[data-block-id="${id}"]`)?.append(message);
  } else if (count) {
    toast(`${count} upload${count === 1 ? '' : 's'} added. Save your draft to keep the layout.`);
  }
}
function bind(){
  root.oninput=event=>{
    const el=event.target;
    if(el.dataset.projectField){project[el.dataset.projectField]=el.value;changed();if(el.dataset.projectField==='template'){render();}}
    if(el.dataset.blockField){block(el.dataset.id)[el.dataset.blockField]=el.value;changed();}
    if(el.dataset.imageField){block(el.dataset.id).images[Number(el.dataset.image)][el.dataset.imageField]=el.value;changed();}
  };
  root.onchange=event=>{if(event.target.dataset.file)uploadFiles(event.target.dataset.file,Array.from(event.target.files));};
  root.onclick=async event=>{
    if(busy)return;
    const el=event.target.closest('button');if(!el)return;
    if(el.dataset.select!==undefined){selectProject(Number(el.dataset.select));return;}
    if(el.dataset.add){mutate(()=>project.blocks.push(createBlock(el.dataset.add)));return;}
    const action=el.dataset.action,id=el.dataset.id,index=project.blocks.findIndex(b=>b.id===id);
    if(['save','publish','unpublish'].includes(action)){await save(action==='save'?'draft':action);return;}
    if(action==='preview'){previewMode=!previewMode;render();return;}
    if(action==='new'){
      const used=new Set([...Object.keys(records).map(Number),...drafts.keys()]);const next=Array.from({length:MAX_PROJECTS},(_,i)=>i).find(i=>!used.has(i));
      if(next===undefined){toast('Your collection supports up to 30 projects.',true);return;}drafts.set(next,{...createProject(next),title:'Untitled project',description:''});selectProject(next);return;
    }
    if(action==='starter'){mutate(()=>project.blocks.push(...starterBlocks(project.template)));return;}
    if(action==='logout'){if(dirty&&!confirm('This tab has unsaved changes. Sign out anyway?'))return;await api('/api/admin/session',{method:'DELETE'});drafts.clear();dirty=false;login();return;}
    if(action==='reload'){await load();return;}
    if(action==='up'&&index>0)mutate(()=>{[project.blocks[index-1],project.blocks[index]]=[project.blocks[index],project.blocks[index-1]];});
    if(action==='down'&&index<project.blocks.length-1)mutate(()=>{[project.blocks[index+1],project.blocks[index]]=[project.blocks[index],project.blocks[index+1]];});
    if(action==='duplicate')mutate(()=>project.blocks.splice(index+1,0,{...structuredClone(project.blocks[index]),id:crypto.randomUUID()}));
    if(action==='remove')mutate(()=>project.blocks.splice(index,1));
    if(action==='remove-image')mutate(()=>block(id).images.splice(Number(el.dataset.image),1));
  };
  root.onpointerdown=event=>{
    const handle=event.target.closest('[data-drag]');if(!handle||busy||event.button!==0)return;
    event.preventDefault();handle.setPointerCapture(event.pointerId);
    pointerDrag={id:handle.dataset.drag,pointerId:event.pointerId,handle,x:event.clientX,y:event.clientY,moved:false};
  };
  root.onpointermove=event=>{
    if(!pointerDrag||pointerDrag.pointerId!==event.pointerId)return;
    if(Math.hypot(event.clientX-pointerDrag.x,event.clientY-pointerDrag.y)<6&&!pointerDrag.moved)return;
    pointerDrag.moved=true;
    root.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over'));
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-block-id]');
    if(target&&target.dataset.blockId!==pointerDrag.id){
      pointerDrag.target=target.dataset.blockId;pointerDrag.after=event.clientY>target.getBoundingClientRect().top+target.offsetHeight/2;target.classList.add('drag-over');
    }else pointerDrag.target=null;
    if(event.clientY<95)window.scrollBy(0,-14);else if(event.clientY>innerHeight-70)window.scrollBy(0,14);
  };
  root.onpointerup=event=>{
    if(!pointerDrag||pointerDrag.pointerId!==event.pointerId)return;
    const drag=pointerDrag;pointerDrag=null;drag.handle.releasePointerCapture(event.pointerId);
    root.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over'));
    if(drag.moved&&drag.target)mutate(()=>{const from=project.blocks.findIndex(b=>b.id===drag.id);if(from<0)return;const [moving]=project.blocks.splice(from,1),to=project.blocks.findIndex(b=>b.id===drag.target);project.blocks.splice(to+(drag.after?1:0),0,moving);});
  };
  root.onpointercancel=()=>{pointerDrag=null;root.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over'));};
  root.ondragstart=event=>{if(event.target.closest('[data-drag]'))event.preventDefault();};
  root.ondragover=event=>{const zone=event.target.closest('[data-upload]');if(zone&&event.dataTransfer.types.includes('Files')){event.preventDefault();zone.classList.add('drag-over');}};
  root.ondragleave=event=>event.target.closest('.drag-over')?.classList.remove('drag-over');
  root.ondragend=()=>root.querySelectorAll('.drag-over').forEach(el=>el.classList.remove('drag-over'));
  root.ondrop=event=>{
    if(busy){event.preventDefault();return;}
    const zone=event.target.closest('[data-upload]');
    if(zone&&event.dataTransfer.files.length){event.preventDefault();zone.classList.remove('drag-over');uploadFiles(zone.dataset.upload,Array.from(event.dataTransfer.files));return;}
  };
}
window.addEventListener('beforeunload',event=>{if(dirty||drafts.size){event.preventDefault();event.returnValue='';}});
boot();
