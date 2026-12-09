export const GAME_PHOTO_ERROR='画像を保存できませんでした。もう一度お試しください。';

export function createGamePhotoOutput({canvas,getScene,onChange}){
 let pending=null;

 function finish(request,text){
  if(pending!==request)return;
  clearTimeout(request.timer);
  pending=null;
  onChange(text);
 }

 function request(){
  const scene=getScene();
  if(!scene||pending)return false;
  const job={scene,encoding:false,timer:0};
  job.timer=setTimeout(()=>finish(job,GAME_PHOTO_ERROR),5000);
  pending=job;
  onChange('画像を準備しています。');
  return true;
 }

 function captureFrame(){
  const job=pending;
  if(!job||job.encoding)return;
  if(job.scene!==getScene()){finish(job,GAME_PHOTO_ERROR);return;}
  // Read the WebGL backbuffer immediately after a successful draw.
  job.encoding=true;
  try{
   canvas.toBlob(blob=>{
    if(pending!==job)return;
    if(!blob||job.scene!==getScene()){finish(job,GAME_PHOTO_ERROR);return;}
    let fileUrl,download;
    try{
     fileUrl=URL.createObjectURL(blob);
     download=document.createElement('a');
     const time=new Date().toISOString().slice(0,19).replaceAll(':','-');
     download.href=fileUrl;
     download.download=`イマソラーズウォーク-${job.scene}-${time}Z.png`;
     document.body.append(download);
     download.click();
     finish(job,'画像のダウンロードを開始しました。');
    }catch{finish(job,GAME_PHOTO_ERROR);}
    finally{download?.remove();if(fileUrl)setTimeout(()=>URL.revokeObjectURL(fileUrl),1000);}
   },'image/png');
  }catch{finish(job,GAME_PHOTO_ERROR);}
 }

 return{request,captureFrame,get pending(){return pending!==null;},cancel(text=''){if(pending)finish(pending,text);}};
}
