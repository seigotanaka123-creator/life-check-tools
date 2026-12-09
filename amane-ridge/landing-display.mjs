const arrows=['↑','↗','→','↘','↓','↙','←','↖'];
export function bearing(angle){
  return arrows[(Math.round(angle/(Math.PI/4))%8+8)%8];
}

function offsetToGoal(goal,x,z){
  const dx=Math.min(goal.x1,Math.max(goal.x0,x))-x;
  const dz=Math.min(goal.z1,Math.max(goal.z0,z))-z;
  return {dx,dz,distance:Math.hypot(dx,dz)};
}
function meters(distance){
  return distance<1?'1 m未満':Math.round(distance)+' m';
}
export function landingReadout(goal,s){
  if(s.phase==='outside')return '飛行範囲外';
  if(s.goalContact)return '到達';
  const point=s.touchdown??s;
  const {dx,dz,distance}=offsetToGoal(goal,point.x,point.z);
  if(s.touchdown){
    const verb=s.touchdown.fault==='strike'?'接触':'接地';
    return (distance?'枠外に':'枠内に')+verb;
  }
  if(!distance)return '枠内の上空';
  return bearing(Math.atan2(dz,dx)-s.heading)+' '+meters(distance);
}
function locationText(goal,point){
  const {dx,dz,distance}=offsetToGoal(goal,point.x,point.z);
  if(!distance)return '黄緑の枠内';
  const along=dx>0?'手前':dx<0?'奥':'';
  const across=dz>0?'左':dz<0?'右':'';
  return '枠の'+along+across+'（枠まで'+meters(distance)+'）';
}

const symbols={
  wheel:{text:'● 車輪の接地',color:'#f5f5ea'},
  entry:{text:'◇ 枠に入った位置',color:'#b0ff48'},
  strike:{text:'× 機体の接触',color:'#ffab91'},
  outside:{text:'△ 範囲を出た位置',color:'#ffe094'},
};
export function landingResult(goal,s){
  const first=s.touchdown;
  const marks=[];
  if(first)marks.push({point:first,kind:first.fault==='strike'?'strike':'wheel'});
  let detail;
  if(s.goalContact){
    const rolled=first.x!==s.goalContact.x||first.z!==s.goalContact.z;
    if(rolled)marks.push({point:s.goalContact,kind:'entry'});
    detail=rolled?'安全に接地し、車輪が黄緑の枠に入りました。':'黄緑の枠内に車輪から接地しました。';
    if(s.strike){
      marks.push({point:s.strike,kind:'strike'});
      detail+='その後の滑走で機体が地形に接触しました。';
    }
  }else if(s.phase==='outside'){
    marks.push({point:s,kind:'outside'});
    detail='谷の飛行範囲を越えました。出た位置は'+locationText(goal,s)+'です。';
  }else if(s.strike){
    marks.push({point:s.strike,kind:'strike'});
    detail='車輪で接地したあと、滑走中に機体が地形に接触しました。';
  }else if(first?.fault==='strike')detail='車輪より先に機体が地形に接触しました。';
  else if(first?.fault==='slope')detail='急な斜面に接地し、機体が滑りました。';
  else if(first?.fault==='bank')detail='翼が約'+Math.round(Math.abs(first.bank)*180/Math.PI)+'°傾いたまま接地しました。';
  else if(first?.fault==='impact')detail='降下が速く、車輪が地面に強く当たりました。';
  else if(first)detail=locationText(goal,first)+'に接地しました。';
  else detail='機体が停止しました。';
  if(first?.fault&&!s.goalContact&&!offsetToGoal(goal,first.x,first.z).distance){
    detail='黄緑の枠内での接触です。'+detail;
  }
  return {marks,detail};
}

function plotContact(canvas,goal,marks){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const xs=marks.map(m=>m.point.x),zs=marks.map(m=>m.point.z);
  const left=Math.min(goal.x0,...xs),right=Math.max(goal.x1,...xs);
  const top=Math.min(goal.z0,...zs),bottom=Math.max(goal.z1,...zs);
  const scale=Math.min((w-32)/(right-left),(h-28)/(bottom-top));
  const px=x=>w/2+(x-(left+right)/2)*scale,py=z=>h/2+(z-(top+bottom)/2)*scale;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle='#345132';ctx.strokeStyle='#b0ff48';ctx.lineWidth=3;
  ctx.fillRect(px(goal.x0),py(goal.z0),(goal.x1-goal.x0)*scale,(goal.z1-goal.z0)*scale);
  ctx.strokeRect(px(goal.x0),py(goal.z0),(goal.x1-goal.x0)*scale,(goal.z1-goal.z0)*scale);
  for(const {kind,point} of marks){
    const x=px(point.x),y=py(point.z);
    ctx.beginPath();
    if(kind==='wheel')ctx.arc(x,y,5,0,2*Math.PI);
    else if(kind==='strike'){
      ctx.moveTo(x-7,y-7);ctx.lineTo(x+7,y+7);
      ctx.moveTo(x+7,y-7);ctx.lineTo(x-7,y+7);
    }else if(kind==='entry'){
      ctx.moveTo(x,y-9);ctx.lineTo(x+9,y);ctx.lineTo(x,y+9);ctx.lineTo(x-9,y);ctx.closePath();
    }else{
      ctx.moveTo(x,y-8);ctx.lineTo(x+8,y+6);ctx.lineTo(x-8,y+6);ctx.closePath();
    }
    ctx.strokeStyle='#17232a';ctx.lineWidth=5;ctx.stroke();
    if(kind==='wheel'){ctx.fillStyle=symbols[kind].color;ctx.fill();}
    else{ctx.strokeStyle=symbols[kind].color;ctx.lineWidth=2.5;ctx.stroke();}
  }
}

export function landingDisplay(goal){
  const get=id=>document.getElementById(id);
  const card=get('landing-card'),title=get('landing-title'),detail=get('landing-detail');
  const plot=get('landing-plot'),canvas=get('landing-map'),legend=get('landing-legend');
  let last=null;
  return s=>{
    const success=s.phase==='arrived',outside=s.phase==='outside';
    if(!success&&!outside&&s.phase!=='stopped'){
      if(!card.hidden)card.hidden=true;
      last=null;return false;
    }
    const key=s.strike??s.goalContact??s.touchdown??s;
    if(last===key)return true;
    last=key;
    const result=landingResult(goal,s);
    card.dataset.result=success?'success':'failure';
    title.textContent=success?'✓ 着陸成功':outside?'× 飛行範囲外':'× 着陸失敗';
    detail.textContent=result.detail;
    plot.hidden=!result.marks.length;
    if(result.marks.length){
      plotContact(canvas,goal,result.marks);
      const labels=['黄緑の枠＝着陸地',...result.marks.map(m=>symbols[m.kind].text)];
      legend.replaceChildren(...labels.map(text=>{
        const label=document.createElement('span');
        label.textContent=text;
        return label;
      }));
    }
    card.hidden=false;
    return true;
  };
}
