import {installFlightDisplay} from './flight-display.mjs?v=121sf-race-input';
import {COURSES,makeCourse} from './cross-country.mjs?v=121qr';
import {isRaceCommandEvent} from '../assets/imasora-race-controls.mjs?v=121sf-race-input';

// Draw the shaded relief from the same ground heights used by the wheels and wing tips.
function drawMap(canvas,course){
  const {config:c,ground}=course;
  const w=580,h=344,ctx=canvas.getContext('2d');
  canvas.width=w;canvas.height=h;
  const img=ctx.createImageData(w,h);
  const ink=c.palette[0],rgb=[ink>>16,(ink>>8)&255,ink&255];
  const span=c.target+152, ratio=span/w, transverse=2*282/h;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i*ratio-56,z=(j-h/2)*transverse, v=ground(x,z);
    const dx=(ground(x+2,z)-ground(x-2,z))/4,dz=(ground(x,z+2)-ground(x,z-2))/4;
    const light=(.60-.48*dx-.55*dz)/Math.hypot(1,dx,dz);
    const contour=Math.min(1,Math.abs(v/9-Math.round(v/9))*12);
    const lum=.52+.46*light+.20*contour;
    const k=4*(i+w*j);
    for(let n=0;n<3;n++)img.data[k+n]=rgb[n]*lum+Math.min(120,Math.max(-35,v))*.20+12;
    img.data[k+3]=255;
  }
  ctx.putImageData(img,0,0);
  const px=x=>(x+56)/ratio,py=z=>h/2+z/(transverse);
  const goal=course.goal;
  ctx.strokeStyle='#b0ff48';ctx.lineWidth=3;ctx.fillStyle='#6ea83e80';
  ctx.fillRect(px(goal.x0),py(goal.z0),c.length/ratio,c.width/(transverse));
  ctx.strokeRect(px(goal.x0),py(goal.z0),c.length/ratio,c.width/(transverse));
  ctx.fillStyle='#fff7de';ctx.beginPath();ctx.moveTo(px(12)+10,py(0));ctx.lineTo(px(12)-7,py(0)-7);ctx.lineTo(px(12)-4,py(0));ctx.lineTo(px(12)-7,py(0)+7);ctx.closePath();ctx.fill();
}
installFlightDisplay();
const atStand=window.parent!==window&&new URLSearchParams(location.search).get('from')==='mountain-stand';
const send=(type,extra={})=>window.parent.postMessage({type,...extra},location.origin);
const back=document.getElementById('stand-back');
if(atStand){back.hidden=false;back.onclick=()=>send('amane-glide-return');}
const nav=document.querySelector('nav');
for(const [index,[id,c]] of Object.entries(COURSES).entries()){
  const a=document.createElement('a');
  a.href='./field-trials.html?v=121rf&trial=distance&course='+id;
  if(atStand)a.onclick=event=>{event.preventDefault();send('amane-glide-course',{course:id});};
  const distance=Math.round(Math.hypot(c.target-12,c.z));
  a.innerHTML='<canvas aria-hidden="true"></canvas><article><span class="difficulty">'+c.difficulty+'</span><h2>'+c.name+'</h2><p>'+c.description+'</p><footer><span>着陸地の中心まで 約'+distance+' m</span><b><kbd>'+(index+1)+'</kbd> 選ぶ →</b></footer></article>';
  nav.append(a);
  const canvas=a.querySelector('canvas'), image=new Image();
  canvas.width=580;canvas.height=344;
  // Lossless renders from drawMap. Use the same relief if an asset is missing.
  image.src='./course-map-'+id+'.webp';
  image.decode().then(()=>canvas.getContext('2d').drawImage(image,0,0))
    .catch(()=>drawMap(canvas,makeCourse(id)));
}
addEventListener('keydown',event=>{
  if(!isRaceCommandEvent(event)||event.repeat)return;
  if(atStand&&event.code==='KeyC'){event.preventDefault();back.click();return;}
  if(/^[1-3]$/.test(event.key)){event.preventDefault();nav.children[Number(event.key)-1].click();}
});

// A card can be selected while its relief image is still decoding.
if(atStand)send('amane-glide-ready');
