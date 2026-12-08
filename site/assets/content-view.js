import {safeLink} from './content-model.js';
const el = (tag, className, text) => {const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;};
export const mediaURL = (path, preview = false) => '/api/media?path='+encodeURIComponent(path)+(preview?'&preview=1':'');
function figure(image,preview){
  const figure=el('figure','content-figure');
  const video=/\.(mp4|webm)$/.test(image.path), media=el(video?'video':'img');
  media.src=mediaURL(image.path,preview);
  if(video){media.controls=true;media.preload='metadata';}else{media.alt=image.alt;media.loading='lazy';media.decoding='async';if(image.width&&image.height){media.width=image.width;media.height=image.height;}}
  media.style.objectFit=image.fit||'cover';figure.append(media);
  if(image.caption)figure.append(el('figcaption','',image.caption));
  return figure;
}
function videoEmbed(value){
  try{
    const url=new URL(safeLink(value,true));
    if(url.hostname.includes('vimeo.com')){const id=url.pathname.split('/').filter(Boolean).pop();if(/^\d+$/.test(id))return 'https://player.vimeo.com/video/'+id;}
    else{const id=url.hostname==='youtu.be'?url.pathname.slice(1):url.searchParams.get('v')||url.pathname.split('/').pop();if(/^[\w-]{11}$/.test(id))return 'https://www.youtube-nocookie.com/embed/'+id;}
  }catch{}
  return '';
}
export function renderBlocks(container, blocks, {preview=false, placeholders=false}={}){
  const previous=new Map(Array.from(container.children).map(node=>[node.dataset.blockId,node]));
  const fragment=document.createDocumentFragment();
  for(const block of blocks){
    const signature=JSON.stringify([block,preview,placeholders]), cached=previous.get(block.id);
    if(cached?.contentSignature===signature){fragment.append(cached);continue;}
    const section=el('section','content-block content-'+block.type+' align-'+block.align);
    section.dataset.blockId=block.id;section.contentSignature=signature;
    if(block.type==='spacer'){section.classList.add('space-'+block.spacing);fragment.append(section);continue;}
    if(block.type==='heading')section.append(el('h3','',block.text|| (placeholders?'Section heading':'')));
    else if(block.type==='quote'){section.append(el('blockquote','',block.text||(placeholders?'A thought worth pausing for.':'')));if(block.caption)section.append(el('p','quote-credit',block.caption));}
    else if(block.type==='link'){
      if(block.text)section.append(el('p','',block.text));
      if(block.url){try{const a=el('a','content-link',(block.heading||'Explore the project')+' ↗');a.href=safeLink(block.url);a.target='_blank';a.rel='noopener noreferrer';section.append(a);}catch{}}
    }else if(block.type==='video'){
      const src=videoEmbed(block.url);
      if(src){const frame=el('iframe','content-video');frame.src=src;frame.title=block.heading||'Project video';frame.loading='lazy';frame.allow='fullscreen; picture-in-picture';frame.referrerPolicy='strict-origin-when-cross-origin';section.append(frame);}
      else if(placeholders)section.append(el('div','content-empty','Add a YouTube or Vimeo link'));
    }else{
      if(block.heading)section.append(el('h3','',block.heading));
      if(['image','pair','gallery','split'].includes(block.type)){
        const grid=el('div','content-media');
        block.images.forEach(image=>grid.append(figure(image,preview)));
        if(!block.images.length&&placeholders)grid.append(el('div','content-empty','Your image here'));
        section.append(grid);
      }
      if(block.text)section.append(el('div','content-copy',block.text));
      else if(block.type==='text'&&placeholders)section.append(el('div','content-copy content-muted','Write a little about this project…'));
    }
    if(block.caption&&block.type!=='quote')section.append(el('p','content-caption',block.caption));
    fragment.append(section);
  }
  container.replaceChildren(fragment);
}
