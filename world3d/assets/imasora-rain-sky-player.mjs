// Chapter 4 uses real-time Three.js shots. The world owns progression and
// equipment, the embedded movie only draws and plays its approved dialogue.
const parts=Object.freeze({
  baseline:'空駅の風見と雲',
  baltia:'バルティアとの出会い',
  departure:'両親への伝言',
});

function captureWind(canvas){
  if(!canvas?.width||!canvas.height)return null;
  const frame=document.createElement('canvas');
  frame.width=450;frame.height=253;
  const g=frame.getContext('2d');
  // The source is always the 16:9 movie canvas, not the portrait viewport.
  g.drawImage(canvas,0,0,frame.width,frame.height);
  return g.getImageData(225,100,1,1).data[3]?frame.toDataURL('image/jpeg',.79):null;
}

export function playRainSkyPart(kind,{audio,output,replay=false}={}){
  if(!Object.hasOwn(parts,kind))throw Error('空駅の再生区間が見つかりません。');
  const dialog=document.createElement('dialog');
  dialog.dataset.rainSkyPart=kind;
  dialog.dataset.phase='loading';
  dialog.setAttribute('aria-label',parts[kind]);
  dialog.style.cssText='position:fixed;inset:0;max-width:none;max-height:none;width:100%;height:100%;background:#080e1b;overflow:hidden;border:0;margin:0;padding:0;outline:0;color-scheme:dark';
  dialog.addEventListener('cancel',event=>event.preventDefault());
  const frame=document.createElement('iframe');
  frame.title=parts[kind];
  frame.allow='autoplay';
  frame.style.cssText='width:100%;height:100%;display:block;border:0;background:#080e1b;color-scheme:dark';
  return new Promise((resolve,reject)=>{
    let stop,deadline,photo=null,done=false;
    function finish(error){
      if(done)return;
      done=true;
      clearTimeout(deadline);
      window.removeEventListener('pagehide',abandon);
      try{stop?.()}catch{}
      frame.remove();
      dialog.close();dialog.remove();
      if(error)reject(error);
      else resolve(photo);
    }
    const abandon=()=>finish(new DOMException('上映を中断しました。','AbortError'));
    try{
      frame.onload=()=>{
        if(done)return;
        try{
          clearTimeout(deadline);
          const player=frame.contentWindow;
          if(kind==='baseline'&&!replay){
            player.onRainBaselineFrame=canvas=>{
              if(!photo&&!done)try{photo=captureWind(canvas)}catch{}
            };
          }
          stop=player.startRainPart(null,audio,()=>finish(),error=>finish(error||Error('映像を再生できません。')),output);
          dialog.dataset.phase='playing';
        }catch(error){finish(error)}
      };
      frame.onerror=()=>finish(Error('空駅の映像を読み込めません。'));
      window.addEventListener('pagehide',abandon);
      deadline=setTimeout(frame.onerror,20000);
      frame.src=new URL('./imasora-rain-sky-'+kind+'.html?v=121zk-sky-story',import.meta.url).href;
      dialog.append(frame);document.body.append(dialog);dialog.showModal();
    }catch(error){finish(error)}
  });
}
