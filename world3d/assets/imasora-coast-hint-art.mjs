import {CAVE_TOP,CAVE_STONES} from './imasora-coast-tide-cave.mjs?v=121rg';
// 地図の印や進行フラグとは独立した、浜に残る砂絵と、古い本の挿絵。
import * as T from './three.module.min.js';
import {coastMainlandHeight as height} from './imasora-coast-layout.mjs?v=121rg';

function painted(width,height,draw){
 if(typeof document==='undefined')return null;
 const page=document.createElement('canvas');
 page.width=width;page.height=height;
 draw(page.getContext('2d'));
 const image=new T.CanvasTexture(page);
 image.colorSpace=T.SRGBColorSpace;image.anisotropy=4;return image;
}
export function drawBeach(parent,x,z){
 const picture=painted(840,480,c=>{
  c.lineJoin=c.lineCap='round';
  function rut(d,size=11){
   const path=new Path2D(d);
   for(const [offset,color,n] of [[4,'#fff2bfab',size+3],[0,'#8d5835d0',size],[-2,'#664536c7',size*.52]]){
    c.save();c.translate(0,offset);c.lineWidth=n;c.strokeStyle=color;c.stroke(path);c.restore();
   }
  }
  // A child's view looking out to sea. No labels, positions or unlocked pins.
  rut('M42 379 Q139 304 227 343 Q343 395 422 374 Q637 315 780 392');
  rut('M83 404 L81 358 M65 359 L122 313 L177 356 L158 356 L158 401 M108 401 L107 376 L130 376 L131 402',8);
  rut('M273 358 L285 267 L255 259 L267 239 L369 250 L368 274 L326 272 L315 363',9);
  rut('M461 180 Q531 104 560 122 Q602 56 632 99 L674 158 Q609 182 461 180 Z',12);
  for(const [x,y]of [[150,163],[355,84],[548,269],[731,245],[697,39],[406,207]]){
   c.save();c.translate(x,y);rut('M-33 0 Q-20 19 0 0 Q16 16 34 -3',7);c.restore();
  }
 });
 const geo=new T.PlaneGeometry(63,36,16,10);
 geo.rotateX(-Math.PI/2);geo.rotateY(Math.PI);
 const p=geo.attributes.position;
 for(let i=0;i<p.count;i++)p.setY(i,height(x+p.getX(i),z+p.getZ(i))+.19);
 const paint=new T.MeshBasicMaterial({transparent:true,map:picture,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,opacity:picture?1:0});
 const sketch=new T.Mesh(geo,paint);
 sketch.position.set(x,0,z);sketch.name='砂に描いた浜と島';parent.add(sketch);
 return sketch;
}
export function paintTale(kind){
 return painted(640,480,c=>{
  const open=kind==='coast',inside=kind==='crossing',ride=kind==='step';
  const paper='#fff1bf',night='#122b48',mint='#9de7cf',amber='#ffcf6e';
  function fill(d,k,w=0){
   const p=new Path2D(d);
   if(w){c.lineWidth=w;c.strokeStyle=k;c.stroke(p)}else{c.fillStyle=k;c.fill(p)}
  }
  function oval(x,y,a,b,k,w=0){
   c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);
   if(w){c.strokeStyle=k;c.lineWidth=w;c.stroke()}else{c.fillStyle=k;c.fill()}
  }
  function grad(y,a,b){
   const g=c.createLinearGradient(0,y,0,456);g.addColorStop(0,a);g.addColorStop(1,b);return g;
  }
  function sparkle(x,y,r){
   c.save();c.translate(x,y);c.scale(r,r);
   fill('M0 -1 Q.12 -.14 .83 0 Q.12 .1 0 1 Q-.12 .1 -.83 0 Q-.12 -.14 0 -1',paper);
   c.restore();
  }
  function stone(x,y,w,weight=0){
   c.save();c.translate(x,y);c.scale(w/48,w/48);
   oval(0,2,33,13,'#0b4c62');oval(0,1,33,12,mint,1.4);
   c.translate(0,-7+weight*4);
   const shape='M'+CAVE_TOP.map(([a,b])=>[a,b*.32].join(' ')).join('L')+'Z';
   c.save();c.translate(0,7-weight*4);fill(shape,'#70828a');c.restore();
   fill('M-24 -1 L-24 5 -16 10 16 10 24 5 24 -1Z','#7d9297');
   fill(shape,'#536b78');fill(shape,weight?'#ffd26b':'#9bded7',2.5);
   fill('M-13 1L-8 -2 2 1 8 -1', '#758d98',1.1);
   if(weight)fill('M-39 4Q-32 8 -23 8 M13 9 Q32 10 40 3 M-30 2L-36 -2 M28 2L32 -3',paper,2);
   c.restore();
  }
  function crystals(x,y,sz){
   c.save();c.translate(x,y);c.scale(sz,sz);
   for(const [a,b,h,t,k] of [[-65,0,80,-.4,mint],[3,-5,138,-.05,'#86f2e1'],[68,5,95,.3,amber],[-21,12,67,.2,amber],[32,17,48,.4,mint]]){
    c.save();c.translate(a,b);c.rotate(t);
    fill('M-22 0 L-18 -'+(h*.6)+' 0 -'+h+' 21 -'+(h*.63)+' 22 0Z',k);
    fill('M0 0V-'+h+' L21 -'+(h*.63)+' 22 0Z','#19496267');c.restore();
   }
   sparkle(24,-135,18);sparkle(-77,-102,15);c.restore();
  }
  c.fillStyle=paper;c.fillRect(0,0,640,480);c.save();
  c.beginPath();c.roundRect(23,24,594,432,32);c.clip();c.lineJoin=c.lineCap='round';
  c.fillStyle=open?grad(0,'#f98861',paper):grad(0,night,'#399b96');c.fillRect(0,0,640,480);
  if(open){
   oval(145,118,57,57,'#fff7bc');
   fill('M-14 193 Q66 148 166 186 L236 197Z M365 103 Q489 52 660 112Z','#fff0c3');
   fill('M-20 348L70 219 167 188 291 96 360 78 461 169 524 177 670 352V481H0Z','#7a7180');
   fill('M0 337L70 219 166 187 290 96 360 78 228 233 107 308Z','#dea276');
   fill('M-4 480L0 359 168 273 430 273 680 366 680 480Z','#ffc77d');
   fill('M130 323L165 236 198 181 432 184 496 237 509 330 423 348 388 262 254 261 219 343Z','#475d70');
   fill('M165 236L194 188 408 166 472 191 437 238Z','#9aa4a6');
   fill('M215 337L240 245 404 244 430 340Z',night);
   fill('M275 341L298 286 357 286 382 341Z','#398f98');
   fill('M-9 410 Q90 360 252 402T650 390V490H0Z','#248a96');
   fill('M-9 410 Q90 360 252 402T650 390',paper,10);
   for(let n=0;n<4;n++)oval(278+10*n,383-15*n,7,4,'#b47555');
  }else{
   fill('M0 0H640V196L528 167 477 96 175 96 97 176 0 191Z','#0c2039');
   fill('M0 0L144 0 215 93 155 266 70 456H0ZM640 0H508L445 78 503 288 599 470H640Z','#334560');
   fill('M25 235L86 122 150 150 94 326Z M561 276L503 141 604 207Z','#537283');
   fill('M0 472L235 148 399 148 640 451V493H0Z',grad(150,'#2fa6aa','#115478'));
   for(let n=0;n<18;n++){
    const x=61+(n*117)%507,y=224+(n*53)%242;
    fill('M'+x+' '+y+'l33 -2','#80dece',3);
   }
   if(inside){
    crystals(320,139,.35);
    CAVE_STONES.slice().reverse().forEach((stoneData,i)=>{
     const u=i/(CAVE_STONES.length-1);
     const dx=stoneData.x-CAVE_STONES[0].x;
     stone(320-dx*(1.4+1.9*u),172+160*u+88*u*u,60+88*u);
    });
   }else if(ride){
    stone(193,217,100);stone(418,165,73);stone(310,349,282,1);
    for(const x of [274,349])oval(x,320,32,18,'#874525');
    oval(315,230,96,99,'#ffe18a');oval(322,238,92,94,'#f79442');
    for(const x of [222,406])oval(x,264,25,26,'#276842');
    for(const x of [280,350]){oval(x,239,10,13,'#18243a');oval(x-1,234,2.5,3,paper)}
    fill('M299 261Q315 277 333 261','#3c2c35',5);
    fill('M160 318Q144 304 147 291 M466 317L487 297',paper,9);
   }else{
    fill('M0 261L136 160 499 160 640 261V350L0 344Z','#727571');
    fill('M0 261L136 160 499 160 640 261Z','#e0b780');
    crystals(324,235,1.28);stone(319,404,149);
    for(let n=0;n<3;n++)fill('M'+(268+16*n)+' '+(360+n*16)+'l'+(125-28*n)+' -2',n%2?mint:amber,6);
    for(const x of [109,177,469,526])sparkle(x,100+x%64,14);
   }
  }
  c.restore();c.strokeStyle='#925737';c.lineWidth=6;c.strokeRect(14,14,612,452);
 });
}
