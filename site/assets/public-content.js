let projects = {};
const listeners = new Set();
export const getPublishedProjects = () => projects;
export const subscribePublishedProjects = fn => {listeners.add(fn);return()=>listeners.delete(fn);};
export async function loadPublishedProjects(){
  try{
    const response=await fetch('/api/projects',{credentials:'same-origin'});
    if(!response.ok)return;
    const data=await response.json();
    if(!data.projects||typeof data.projects!=='object'||Array.isArray(data.projects))return;
    projects=data.projects;for(const fn of listeners)fn();
  }catch{/* Keep the current portfolio available if the content service is unavailable. */}
}
loadPublishedProjects();
