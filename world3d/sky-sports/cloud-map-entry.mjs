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

export const backToCloud = () => destination('../imasora-world-3d-dev.html?race-return=sky&v=121xs');
