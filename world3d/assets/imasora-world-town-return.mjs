import {createMaterialSourceClient,materialSourceUrl} from './imasora-construction-material-source.mjs?v=121nc-town-arrival';

export function townReturnUrl(pageUrl, moduleUrl=import.meta.url, arrival='construction-return') {
 const page=new URL(pageUrl);
 const source=materialSourceUrl(moduleUrl,page.searchParams.get('materialHome'));
 const town=new URL('./life-quest-walk.html',source);
 town.searchParams.set('arrival',arrival);
 return town.href;
}

export async function readWorldTownProfile(readProgress) {
 const page=new URL(location.href), local=localStorage.getItem('lifeQuestWalkV1');
 const separateHome=['127.0.0.1','localhost'].includes(page.hostname) && page.port==='8877'
  && (page.searchParams.has('materialHome') || local===null)
  && new URL(townReturnUrl(page.href)).origin!==page.origin;
 if(!separateHome)return {town:JSON.parse(local),progress:readProgress?.()};
 const source=createMaterialSourceClient();
 try{return await source.readTownTravel();}
 finally{source.dispose();}
}

export function slopeFromCloud(pageUrl=location.href){
 const page=new URL(pageUrl);
 const url=new URL('./sky-sports/index.html?game=surf&layout=slopestyle-ridges&pair=1&from=cloud-map&v=121y9',page);
 const home=page.searchParams.get('materialHome');
 if(home)url.searchParams.set('materialHome',home);
 return url;
}

export async function saveThenReturnToTown({save,navigate,url}) {
 if(await save()===false)return false;
 navigate(url);
 return true;
}
