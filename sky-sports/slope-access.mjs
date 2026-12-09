function localAsset({hostname,protocol}){
  const loopback=['localhost','127.0.0.1','[::1]'].includes(hostname);
  return (loopback && ['http:','https:'].includes(protocol)) ||
    (protocol==='file:' && !hostname) || (protocol==='capacitor:' && hostname==='localhost');
}
export function allowBoard(){
  try {
    if(localAsset(location) && (window===window.top || localAsset(window.top.location)))return true;
  } catch { /* A public cross-origin frame cannot host the development preview. */ }
  const notice=document.createElement('main');
  notice.className='brief';
  const title=document.createElement('h1'), body=document.createElement('p');
  title.textContent='雲のスロープスタイル';
  body.textContent='この競技は、ダウンロードしたイマソラーズウォークのアプリ内で遊べます。';
  notice.append(title,body);
  document.body.replaceChildren(notice);
  return false;
}
