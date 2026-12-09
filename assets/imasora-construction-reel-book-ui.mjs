import{bookEntries,connectedReelRooms,bookDimensions,BOOK_LIMIT,encodeReelWord,readReelWord,sameReelDesign}from'./imasora-construction-reel-book.mjs?v=121to-reel-share';
import{reelParts,reelRoomProblem}from'./imasora-construction-reel.mjs?v=121to-reel-share';
import{reelTimber,reelTilesUsed,reelDecoration}from'./imasora-construction-reel-world.mjs?v=121to-reel-share';
import{rebarUsed}from'./imasora-construction-girder-shape.mjs?v=120pl';
import{FIELD}from'./imasora-construction-shared-field.mjs?v=120ey';

function curveThumbnail(design,svg){
 const {x0,x1,z0,z1}=bookDimensions(design);
 svg.setAttribute('viewBox',[x0-4,z0-4,x1-x0+8,z1-z0+8].join(' '));
 svg.setAttribute('aria-hidden','true');
 function draw(tag,attrs){const node=document.createElementNS(svg.namespaceURI,tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);svg.append(node);}
 for(const room of design.rooms)draw('rect',{x:room.x0,y:room.z0,width:room.x1-room.x0,height:room.z1-room.z0,fill:'#e5d8b7',stroke:'#6c9e92'});
 for(const c of design.curves)draw('polyline',{points:c.points.map(p=>p.x+','+p.z).join(' '),fill:'none',stroke:c.kind==='path'?'#c79256':'#6c4f38','stroke-width':c.kind==='path'?24:8,'stroke-linecap':'round','stroke-linejoin':'round'});
}
function buildingThumbnail(d,svg){const ns=svg.namespaceURI,points=[],project=(x,y,z)=>[x-z,(x+z)*.32-y*.72],poly=(corners,fill)=>{const p=document.createElementNS(ns,'polygon'),a=corners.map(([x,y,z])=>project(x,y,z));points.push(...a);p.setAttribute('points',a.map(a=>a.join(',')).join(' '));p.setAttribute('fill',fill);p.setAttribute('stroke','#477d86');p.setAttribute('stroke-width','2');svg.append(p);};for(const r of [...d.rooms].sort((a,b)=>a.y-b.y||a.z0-b.z0)){poly([[r.x0,r.y,r.z0],[r.x1,r.y,r.z0],[r.x1,r.y,r.z1],[r.x0,r.y,r.z1]],r.floorMaterial==='steel'?'#a4c8d1':'#f1d9a4');for(const side of['north','east','south','west'])if(r.walls[side]){const h=r.walls[side],a=side==='east'?r.x1:r.x0,b=side==='south'?r.z1:r.z0,end=side==='north'||side==='south'?[r.x1,b]:[a,r.z1];poly([[a,r.y,b],[end[0],r.y,end[1]],[end[0],r.y+h,end[1]],[a,r.y+h,b]],'#efd9bb');}for(const i of r.structure?.items??[]){if(i.kind==='column'){const a=project(i.x,r.y,i.z),b=project(i.x,r.y+i.height,i.z),line=document.createElementNS(ns,'line');line.setAttribute('x1',a[0]);line.setAttribute('y1',a[1]);line.setAttribute('x2',b[0]);line.setAttribute('y2',b[1]);line.setAttribute('stroke',i.material==='steel'?'#548e9c':'#bb925f');line.setAttribute('stroke-width','4');svg.append(line);}else if(i.kind==='stair'){const p=document.createElementNS(ns,'polyline'),a=[];for(let n=0;n<=12;n++){const t=n/12;a.push(project(i.x+(i.axis==='x'?i.direction*i.run*t:0),r.y-i.rise+i.rise*t,i.z+(i.axis==='z'?i.direction*i.run*t:0)));}p.setAttribute('points',a.map(p=>p.join(',')).join(' '));p.setAttribute('fill','none');p.setAttribute('stroke','#e6a649');p.setAttribute('stroke-width','8');svg.append(p);}}}const x=Math.min(...points.map(p=>p[0])),y=Math.min(...points.map(p=>p[1])),w=Math.max(...points.map(p=>p[0]))-x,h=Math.max(...points.map(p=>p[1]))-y;svg.setAttribute('viewBox',[x-12,y-12,w+24,h+24].join(' '));}
function transferThumbnail(design, svg) {
 const project=(x,y,z)=>[x-z,(x+z)*.4-y];
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 const layer=(tag, points, colors)=>{
  const element=document.createElementNS(svg.namespaceURI,tag);
  const coordinates=points.map(point=>project(...point));
  for(const [x,y] of coordinates){
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);
   minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  element.setAttribute('points',coordinates.map(point=>point.join(',')).join(' '));
  for(const [key,value] of Object.entries(colors))element.setAttribute(key,value);
  svg.append(element);
 };
 svg.replaceChildren();
 svg.setAttribute('aria-hidden','true');
 for(const curve of design.curves??[]){
  layer('polyline',curve.points.map(p=>[p.x,curve.baseY,p.z]),{
   fill:'none',stroke:curve.kind==='path'?'#bf8b56':'#806448',
   'stroke-width':curve.kind==='path'?14:5,'stroke-linecap':'round','stroke-linejoin':'round'
  });
 }
 const parts=reelParts(design.rooms).sort((a,b)=>a.x+a.z+a.y-(b.x+b.z+b.y));
 for(const p of parts){
  const left=p.x-p.w/2,right=p.x+p.w/2,near=p.z-p.d/2,far=p.z+p.d/2;
  const bottom=p.y-p.h/2,top=p.y+p.h/2;
  const metal=p.structuralMaterial==='steel';
  const shades=metal?['#b3d2dc','#668e9d','#779daa']:p.kind==='glass'?['#cdecef','#92bfc5','#a4ccd2']
   :p.kind==='stair-tread'?['#e6bc7c','#a7764a','#ba8a55']:['#f3d7a6','#b88b61','#d2a980'];
  const faces=[
   [[left,top,near],[right,top,near],[right,top,far],[left,top,far]],
   [[right,bottom,near],[right,top,near],[right,top,far],[right,bottom,far]],
   [[left,bottom,far],[right,bottom,far],[right,top,far],[left,top,far]]
  ];
  faces.forEach((face,index)=>layer('polygon',face,{fill:shades[index],stroke:metal?'#466d7c':'#936d52','stroke-width':.8}));
 }
 svg.setAttribute('viewBox',[minX-10,minY-10,maxX-minX+20,maxY-minY+20].join(' '));
}

function describeDesign(d, pictorial=false){
 const cost=rooms=>rooms.reduce((count,r)=>count+(r.structure?.items??[]).filter(i=>i.kind==='door'||i.kind==='window').length,0);
 const title=document.createElement('strong'),size=document.createElement('small'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),dim=d.curves?bookDimensions(d):null,W=dim?dim.x1-dim.x0:Math.max(...d.rooms.map(r=>r.x1)),D=dim?dim.z1-dim.z0:Math.max(...d.rooms.map(r=>r.z1));
 if(pictorial)transferThumbnail(d,svg);else if(d.curves)curveThumbnail(d,svg);else if(d.version===2)buildingThumbnail(d,svg);else{svg.setAttribute('viewBox',[-4,-4,W+8,D+8].join(' '));svg.setAttribute('aria-hidden','true');for(const r of d.rooms){const tile=document.createElementNS(svg.namespaceURI,'rect');for(const[k,v]of Object.entries({x:r.x0,y:r.z0,width:r.x1-r.x0,height:r.z1-r.z0,rx:2,fill:r.floorMaterial==='steel'?'#a4c8d1':'#e5d8b7',stroke:'#6c9e92','stroke-width':2}))tile.setAttribute(k,String(v));svg.append(tile);for(const side of['north','east','south','west'])if(r.walls[side]){const line=document.createElementNS(svg.namespaceURI,'line'),across=side==='north'||side==='south',x=side==='east'?r.x1:r.x0,z=side==='south'?r.z1:r.z0;for(const[k,v]of Object.entries({x1:x,y1:z,x2:across?r.x1:x,y2:across?z:r.z1,stroke:'#b78d53','stroke-width':4}))line.setAttribute(k,String(v));svg.append(line);}}for(const r of d.rooms)for(const i of r.structure?.items??[])if(i.kind==='rail'){const line=document.createElementNS(svg.namespaceURI,'line'),along=i.side==='north'||i.side==='south',x=i.side==='east'?r.x1:r.x0,z=i.side==='south'?r.z1:r.z0;for(const[k,v]of Object.entries({x1:along?r.x0+i.start:x,y1:along?z:r.z0+i.start,x2:along?r.x0+i.end:x,y2:along?z:r.z0+i.end,stroke:'#659b8e','stroke-width':3,'stroke-dasharray':'4 2'}))line.setAttribute(k,String(v));svg.append(line);}for(const r of d.rooms)for(const i of r.structure?.items??[])if(i.kind==='furniture'){const rect=document.createElementNS(svg.namespaceURI,'rect'),w=i.turn%2?i.depth:i.width,h=i.turn%2?i.width:i.depth;for(const[k,v]of Object.entries({x:i.x-w/2,y:i.z-h/2,width:w,height:h,rx:2,fill:'#f6dbb5',stroke:'#ab8358','stroke-width':2}))rect.setAttribute(k,String(v));svg.append(rect);}}title.textContent=d.name;size.textContent=W/8+'×'+D/8+(d.rooms.length?' · '+new Set(d.rooms.map(r=>r.y)).size+'階 · 床'+d.rooms.length+'枚':'')+(d.curves?' · 曲線'+d.curves.length+'本':'')+(cost(d.rooms)?' · 扉・窓'+cost(d.rooms):'')+((d.rooms.flatMap(r=>r.structure?.items??[]).filter(i=>i.kind==='furniture').length)?' · 家具'+d.rooms.flatMap(r=>r.structure?.items??[]).filter(i=>i.kind==='furniture').length:'');
 return {title,size,svg};
}

export function createReelBookBar({panel,save,remove,use,cancel,rotate,saveWord}) {
 const shelf=document.createElement('section');
 shelf.className='reel-book';
 shelf.hidden=true;
 shelf.setAttribute('aria-label','リールの設計帳');
 shelf.innerHTML='<div class="reel-book-heading"><strong>📒 設計帳</strong><button type="button" data-book-receive>図面を受け取る</button><button type="button" data-book-close>道具にもどる</button></div><div class="reel-book-save"><input aria-label="図面の名前" maxlength="96" placeholder="図面の名前（24文字まで）"><button type="button" data-book-save>建物ごと残す</button></div><div data-book-cards></div><p data-book-empty>床か曲線を選んで図面に残そう。床を選ぶと、つながった階・階段・曲線も一緒。大型梁・外の坂・外部配管は別に施工。</p>';
 panel.append(shelf);
 const strip=document.createElement('div');
 strip.className='reel-book-place';
 strip.hidden=true;
 strip.innerHTML='<strong data-book-selected></strong><button type="button" data-book-turn>↻ 回す</button><button type="button" data-book-stop>やめる</button>';
 panel.append(strip);
 const q=selector=>shelf.querySelector(selector);
 const cards=q('[data-book-cards]');
 const receive=q('[data-book-receive]');
 const name=q('input');
 const exchange=document.createElement('section');
 exchange.className='reel-book-exchange';
 exchange.hidden=true;
 exchange.setAttribute('aria-label','図面のあいことば');
 exchange.innerHTML='<div class="reel-book-exchange-head"><strong data-exchange-title></strong><button type="button" data-exchange-back>設計帳へ</button></div><p data-exchange-help></p><textarea rows="3" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="建築リールのあいことば"></textarea><div class="reel-book-exchange-buttons"><button type="button" data-exchange-read>見本を確認</button><button type="button" data-exchange-copy>あいことばをコピー</button></div><div class="reel-book-received" data-exchange-preview hidden></div><button type="button" data-exchange-save hidden>この図面を設計帳に残す</button><p data-exchange-status role="status"></p>';
 shelf.append(exchange);
 const get=selector=>exchange.querySelector(selector);
 const field=get('textarea'),status=get('[data-exchange-status]'),preview=get('[data-exchange-preview]');
 const read=get('[data-exchange-read]'),copy=get('[data-exchange-copy]'),accept=get('[data-exchange-save]');
 let key='',entryRef=null,pending=null,state=null,ready=false,mode=null,previewed=null,returnTo=null;

 function available() {
  field.disabled=!ready;
  read.disabled=!ready||(!previewed&&!field.value.trim());
  copy.disabled=!ready;
  const existing=previewed&&bookEntries(state).find(entry=>sameReelDesign(entry,previewed.design));
  const full=bookEntries(state).length>=BOOK_LIMIT;
  accept.disabled=!ready||!previewed||!!existing||full;
  accept.textContent=existing?'同じ図面を持っているよ':full?'設計帳がいっぱい':'この図面を設計帳に残す';
 }

 function showDesign(design) {
  const view=describeDesign(design,true);
  const caption=document.createElement('div');
  caption.append(view.title,view.size);
  const cost=document.createElement('p');
  const build={version:6,reel:design};
  const wood=reelTimber(build),steel=rebarUsed(build),tiles=reelTilesUsed(design.rooms),decor=reelDecoration(build);
  const used=[wood?'木材 '+Math.max(.01,wood/26880).toFixed(2)+'枚分':'',steel?'鉄筋材 '+steel:'',tiles?'タイル '+tiles+'枚':'',decor?'かざり '+decor+'個':''].filter(Boolean);
  cost.textContent='現場に置くときの材料　'+(used.length?used.join(' ／ '):'なし');
  caption.append(cost);
  preview.replaceChildren(view.svg,caption);
  preview.hidden=false;
 }

 function showExchange(kind, design=null, from=receive) {
  if(!ready)return;
  let word='',warning='';
  try{if(design)word=encodeReelWord(design);}
  catch(error){warning=error.message;}
  mode=kind;previewed=null;returnTo=from;
  shelf.dataset.exchange=kind;
  exchange.hidden=false;
  get('[data-exchange-title]').textContent=kind==='share'?'図面を渡す':'図面を受け取る';
  get('[data-exchange-help]').textContent=kind==='share'?'あいことばで建物の形と名前を渡せるよ。':'あいことばを貼り付けて、見本と必要な材料を確認しよう。';
  field.value=word;field.hidden=!!warning;field.readOnly=kind==='share';
  read.hidden=kind==='share';read.textContent='見本を確認';
  copy.hidden=kind!=='share'||!!warning;accept.hidden=true;
  status.textContent=warning;preview.hidden=true;
  if(design)showDesign(design);
  available();
  (warning?get('[data-exchange-back]'):kind==='share'?copy:field).focus();
 }

 function closeExchange(focus=false) {
  if(!mode)return;
  const button=returnTo;
  mode=null;previewed=null;returnTo=null;
  delete shelf.dataset.exchange;
  exchange.hidden=true;
  field.value='';
  preview.replaceChildren();
  if(focus)(button?.isConnected?button:receive).focus();
 }

 receive.onclick=()=>showExchange('receive');
 get('[data-exchange-back]').onclick=()=>closeExchange(true);
 field.oninput=()=>{
  previewed=null;preview.hidden=true;accept.hidden=true;status.textContent='';available();
 };
 read.onclick=()=>{
  if(!ready)return;
  if(previewed){
   previewed=null;preview.hidden=true;accept.hidden=true;status.textContent='';
   field.hidden=false;read.textContent='見本を確認';available();field.focus();
   return;
  }
  status.textContent='';
  try{
   previewed=readReelWord(field.value,reelRoomProblem,FIELD);
   field.value=previewed.code;
   showDesign(previewed.design);
   field.hidden=true;read.textContent='あいことばを入れ直す';accept.hidden=false;
  }catch(error){status.textContent=error.message;}
  available();
  if(!accept.hidden&&!accept.disabled)accept.focus();
 };
 copy.onclick=async()=>{
  if(!ready)return;
  const word=field.value;
  let copied=false;
  try{
   if(globalThis.isSecureContext&&navigator.clipboard?.writeText){
    await navigator.clipboard.writeText(word);
    copied=true;
   }
  }catch{}
  if(mode!=='share'||field.value!==word)return;
  if(!copied){field.focus();field.select();try{copied=document.execCommand('copy');}catch{}}
  status.textContent=copied?'コピーしたよ。渡したい人にあいことばを送ってね。':'あいことばを選んだよ。コピーして渡してね。';
 };
 accept.onclick=async()=>{
  if(!ready||accept.disabled||!previewed)return;
  const {code}=previewed;
  if(await saveWord(code))closeExchange(true);
  else if(mode==='receive'&&previewed?.code===code)status.textContent='図面を保存できなかったよ。画面の案内を確認してね。';
 };
 q('[data-book-close]').onclick=cancel;
 strip.querySelector('[data-book-stop]').onclick=cancel;
 strip.querySelector('[data-book-turn]').onclick=rotate;
 q('[data-book-save]').onclick=()=>save(name.value.trim()||'図面 '+((state?.book?.nextId)??1));

 function refresh(current,selected,can,displayMode,designId,turn) {
  state=current;ready=can;
  shelf.hidden=displayMode!=='book';
  strip.hidden=displayMode!=='book-place';
  panel.dataset.book=String(!shelf.hidden||!strip.hidden);
  panel.dataset.placing=String(!strip.hidden);
  if(shelf.hidden){
   closeExchange();
   if(strip.hidden)return;
  }
  const entries=bookEntries(current);
  const design=entries.find(entry=>entry.id===designId);
  if(!strip.hidden){
   for(const button of strip.querySelectorAll('button'))button.disabled=!ready;
   strip.querySelector('[data-book-selected]').textContent=design?design.name+' · '+turn*90+'°':'';
   return;
  }
  q('[data-book-save]').disabled=!ready||(!connectedReelRooms(current.rooms,selected).length&&!current.curves?.some(c=>c.id===selected));
  name.disabled=receive.disabled=!ready;
  q('[data-book-empty]').hidden=entries.length>0;
  const next=entries===entryRef?key:JSON.stringify(entries);
  entryRef=entries;
  if(next!==key){
   key=next;pending=null;cards.replaceChildren();
   for(const design of entries){
    const card=document.createElement('div'),useButton=document.createElement('button'),actions=document.createElement('div');
    useButton.type='button';
    const view=describeDesign(design);
    useButton.append(view.svg,view.title,view.size);
    useButton.dataset.bookUse=String(design.id);
    useButton.setAttribute('aria-label',design.name+'を現場に置く');
    useButton.onclick=()=>{if(ready)use(design.id);};
    actions.className='reel-book-card-actions';
    const share=document.createElement('button'),forget=document.createElement('button');
    share.type=forget.type='button';
    share.dataset.bookShare=String(design.id);
    share.textContent='図面を渡す';
    share.setAttribute('aria-label',design.name+'の図面を渡す');
    share.onclick=()=>showExchange('share',design,share);
    forget.className='reel-book-forget';
    forget.textContent='図面をはずす';
    forget.onclick=()=>{
     if(!ready)return;
     if(pending===design.id){pending=null;remove(design.id);}
     else{
      pending=design.id;
      for(const other of cards.querySelectorAll('.reel-book-forget'))other.textContent='図面をはずす';
      forget.textContent='はずす？ もう一度';
     }
    };
    actions.append(share,forget);
    card.append(useButton,actions);
    cards.append(card);
   }
  }
  for(const button of cards.querySelectorAll('button'))button.disabled=!ready;
  if(mode)available();
 }
 return {refresh};
}
