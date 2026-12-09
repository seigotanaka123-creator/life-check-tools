const WIDTH=1200,HEIGHT=675,INK='#eef9ff',MUTED='#a8c0d2',GOLD='#ffdb80';

function playerColor(participant){
 const color=participant?.color;
 return typeof color==='string'&&CSS.supports('color',color)?color:INK;
}

export function drawTriLinkResultImage(record,arenaAngles){
 const canvas=document.createElement('canvas');
 canvas.width=WIDTH;canvas.height=HEIGHT;
 const ctx=canvas.getContext('2d');
 const sky=ctx.createLinearGradient(0,0,WIDTH,HEIGHT);
 sky.addColorStop(0,'#152d46');sky.addColorStop(1,'#07131f');
 ctx.fillStyle=sky;ctx.fillRect(0,0,WIDTH,HEIGHT);

 const box=(x,y,w,h,fill,stroke)=>{
  ctx.beginPath();ctx.roundRect(x,y,w,h,18);
  ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}
 };
 const label=(value,x,y,size,color=INK,weight=700,maxWidth)=>{
  ctx.fillStyle=color;
  ctx.font=`${weight} ${size}px "Yu Gothic", "Hiragino Sans", system-ui, sans-serif`;
  if(maxWidth)ctx.fillText(value,x,y,maxWidth);else ctx.fillText(value,x,y);
 };
 box(41,41,1118,593,'#0b1725','#2d5971');
 label('イマソラ・トライリンク',78,115,39);
 label('対戦結果',78,157,25,MUTED);
 label('勝者',78,243,24,GOLD);
 label(record.winnerName,76,318,64,INK,800,720);

 const participants=record.participants.slice(0,3);
 const total=Number(record.territoryTotal)||12;
 const slots=record.territories;
 const hasBoard=Array.isArray(slots)&&slots.length===total&&
  new Set(slots.map(slot=>slot?.index)).size===total&&
  slots.every(slot=>Number.isInteger(slot?.index)&&slot.index>=0&&slot.index<total&&
    arenaAngles[slot.homeIndex]!==undefined&&participants[slot.ownerIndex]);
 if(hasBoard){
  const x=987,y=219,outer=124,inner=70,step=Math.PI*2/total;
  for(const slot of slots){
   const withinTeam=slot.index%(total/arenaAngles.length);
   const start=arenaAngles[slot.homeIndex]-Math.PI/arenaAngles.length+step*withinTeam+.018;
   const end=start+step-.036;
   ctx.beginPath();
   ctx.arc(x,y,outer,start,end);
   ctx.arc(x,y,inner,end,start,true);
   ctx.closePath();
   ctx.fillStyle=playerColor(participants[slot.ownerIndex]);
   ctx.fill();
  }
  ctx.textAlign='center';
  label('最終盤面',x,y+8,22,MUTED);
  ctx.textAlign='start';
 }
 participants.forEach((participant,index)=>{
  const x=78+index*353,y=386,width=338;
  const winner=participant.id===record.winnerId;
  const territory=Number(participant.territory)||0;
  box(x,y,width,198,winner?'#29251c':'#101f32',winner?GOLD:'#345268');
  box(x+16,y+18,6,48,playerColor(participant));
  label(participant.name,x+33,y+56,34,INK,750,width-52);
  label('獲得エリア',x+22,y+112,22,MUTED);
  label(`${territory} / ${total}`,x+22,y+164,38,winner?GOLD:INK);
 });
 return canvas;
}
