import {readWorldTownProfile, townReturnUrl} from '../assets/imasora-world-town-return.mjs?v=121y9';
export {readWorldTownProfile};

function destination(relative) {
  const url = new URL(relative, import.meta.url);
  const home = new URL(location.href).searchParams.get('materialHome');
  if (home) url.searchParams.set('materialHome', home);
  return url.href;
}

export function sharingRulesUrl(){
  const home=new URL(townReturnUrl(location.href));
  home.search='?from=sharing-guidelines';
  home.hash='sharing-guidelines';
  return home.href;
}

export function backToCloud(){
  const here=new URL(location.href);
  if(['127.0.0.1','localhost'].includes(here.hostname)&&here.port==='8877'&&here.searchParams.get('returnWorld')==='8765'){
    return 'http://'+here.hostname+':8765/world3d/imasora-world-3d-dev.html?race-return=sky&v=121z1';
  }
  return destination('../imasora-world-3d-dev.html?race-return=sky&v=121z1');
}
