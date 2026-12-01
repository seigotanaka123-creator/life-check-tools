import { AIR, BEDROCK, RIDGE_BODY, SOIL, STEP, blocked, cellId, createRidge, solid, tickRidge } from './ridge-terrain-3d.mjs?v=121pw';
import { CUT_SECONDS, strataDrillContact } from './strata-puzzle.mjs?v=121qe';

export const SHAFT_FIELD={width:20,depth:16,height:18};
export const SHAFT_MOUNT={x:6.69,y:11,z:6.73};
export const SHAFT_ANCHOR={x:7.18,y:13.18,z:7.43};
export const SHAFT_ROPE=6;
export const SHAFT_BELT=-.05;
export const SHAFT_SHELF={x0:7,x1:12,z0:8.84,z1:13,y0:6.71,y1:8.58,levelAt:11.27};
const ledge={x0:7,x1:9,y0:10,y1:11,z0:7,z1:9};
const lip={x0:8,x1:9,y0:11,y1:12,z0:7,z1:9};
const sideWall={x0:7,x1:12,y0:7,y1:10,z0:11,z1:12};
const {radius,halfHeight}=RIDGE_BODY;
const contains=(r,x,y,z)=>x>=r.x0&&x<r.x1&&y>=r.y0&&y<r.y1&&z>=r.z0&&z<r.z1;

export function shaftShelfHeight(z){
  const {z0,y0,y1,levelAt}=SHAFT_SHELF;
  return y0+(y1-y0)*Math.max(0,Math.min(1,(z-z0)/(levelAt-z0)));
}

function shelfSupport(x,z,r=0){
  const shelf=SHAFT_SHELF;
  if(x+r<=shelf.x0||x-r>=shelf.x1||z+r<=shelf.z0||z-r>=shelf.z1)return -Infinity;
  return shaftShelfHeight(z+r);
}

function paint(s,{x0,x1,y0,y1,z0,z1},material){
  for(let y=y0;y<y1;y++)for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++)s.grid[cellId(x,y,z,s.field)]=material;
}

export function makeRopeShaft(){
  const field=SHAFT_FIELD,s=createRidge(new Uint8Array(field.width*field.height*field.depth),field);
  paint(s,{x0:0,x1:20,y0:0,y1:4,z0:0,z1:16},BEDROCK);
  paint(s,{x0:0,x1:7,y0:4,y1:11,z0:3,z1:13},BEDROCK);
  paint(s,{x0:0,x1:20,y0:4,y1:13,z0:0,z1:4},BEDROCK);
  paint(s,{x0:12,x1:20,y0:4,y1:14,z0:4,z1:16},BEDROCK);
  paint(s,{x0:7,x1:12,y0:4,y1:12,z0:13,z1:16},BEDROCK);
  paint(s,{x0:7,x1:12,y0:4,y1:6,z0:9,z1:13},BEDROCK);
  paint(s,{x0:10,x1:12,y0:4,y1:11,z0:4,z1:9},BEDROCK);
  paint(s,ledge,SOIL);
  paint(s,lip,SOIL);
  paint(s,sideWall,SOIL);
  Object.assign(s.player,{x:4.86,y:11.6001,z:7.68,grounded:true,jumpCount:0,jumpHeld:false,nextJumpAt:0,jumpRestRelease:false});
  s.mine={water:new Map(),recoil:null};
  s.excavationDrill={aim:null,cut:null,progress:0,pose:null,drillDrawback:0};
  s.terrainChanges=[];
  s.shaft={broken:false,taut:false,held:false,landed:false,landTime:0,finished:false,fragments:[]};
  s.extraCollision=(x,y,z,r,h)=>{
    const mount=SHAFT_MOUNT;
    const post=Math.abs(x-mount.x)<r+.155&&Math.abs(z-mount.z)<r+.155&&y+h>11&&y-h<13.21;
    return post||y+h>4&&y-h<shelfSupport(x,z,r)-.00002;
  };
  s.workGeometryAt=(x,y,z)=>s.extraCollision(x,y,z,0,0);
  return s;
}

function tensionMove(s,input,dt){
  const p=s.player,state=s.shaft;
  s.time+=dt;
  const x=input.x??0,z=input.z??0,n=Math.max(1,Math.hypot(x,z));
  let {vx,vy,vz}=p;
  if(p.grounded){
    vx+=((x/n)*4.6-vx)*Math.min(1,15*dt);
    vz+=((z/n)*4.6-vz)*Math.min(1,15*dt);
  }else{
    const damp=1-.43*dt;
    vx=vx*damp+x/n*9.3*dt;
    vz=vz*damp+z/n*9.3*dt;
  }
  vy-=20*dt;
  if(Math.hypot(x,z)>.06)p.yaw=Math.atan2(z,x);
  const next={x:p.x+vx*dt,y:p.y+vy*dt,z:p.z+vz*dt};
  const stepY=shelfSupport(next.x,next.z,radius)+halfHeight+.0001;
  if(p.grounded&&stepY>p.y&&stepY-p.y<.09)next.y=Math.max(next.y,stepY);
  const a=SHAFT_ANCHOR,dx=next.x-a.x,dy=next.y+SHAFT_BELT-a.y,dz=next.z-a.z;
  const dist=Math.hypot(dx,dy,dz);
  state.taut=dist>=SHAFT_ROPE-.023;
  if(dist>SHAFT_ROPE){
    const k=SHAFT_ROPE/dist;
    next.x=a.x+dx*k;next.y=a.y+dy*k-SHAFT_BELT;next.z=a.z+dz*k;
    const radial=(vx*dx+vy*dy+vz*dz)/(dist*dist);
    if(radial>0){vx-=dx*radial;vy-=dy*radial;vz-=dz*radial;}
  }
  const axes=next.y>p.y?['y','x','z']:['x','z','y'];
  for(const axis of axes){
    const start=p[axis],amount=next[axis]-start;
    p[axis]=next[axis];
    if(blocked(s,p.x,p.y,p.z)){
      let clear=0,solid=1;
      for(let i=0;i<7;i++){
        const mid=(clear+solid)*.5;
        p[axis]=start+amount*mid;
        if(blocked(s,p.x,p.y,p.z))solid=mid;
        else clear=mid;
      }
      p[axis]=start+amount*clear;
      if(axis==='x')vx=0;
      if(axis==='y')vy=0;
      if(axis==='z')vz=0;
    }
  }
  const aX=p.x-a.x,aY=p.y+SHAFT_BELT-a.y,aZ=p.z-a.z;
  const length=Math.hypot(aX,aY,aZ);
  if(length>SHAFT_ROPE+.00002){
    // A wall can interrupt one axis of the constrained sweep.
    const k=SHAFT_ROPE/length,safe={x:a.x+aX*k,y:a.y+aY*k-SHAFT_BELT,z:a.z+aZ*k};
    if(!blocked(s,safe.x,safe.y,safe.z))Object.assign(p,safe);
  }
  p.grounded=vy<=0&&blocked(s,p.x,p.y-.039,p.z);
  if(p.grounded)vy=0;
  state.held||=state.taut&&!p.grounded;
  const onShelf=state.held&&p.z>=9.12&&p.grounded&&Math.abs(p.y-halfHeight-shelfSupport(p.x,p.z,radius))<.042;
  state.landTime=onShelf?state.landTime+dt:0;
  state.landed||=state.landTime>=.083;
  Object.assign(p,{vx,vy,vz});
}

function collapseLedge(s){
  const state=s.shaft;
  state.broken=true;
  for(const patch of [ledge,lip]){
    paint(s,patch,AIR);
    s.terrainChanges.push(patch);
    for(let y=patch.y0;y<patch.y1;y+=.5)for(let z=patch.z0;z<patch.z1;z+=.5)for(let x=patch.x0;x<patch.x1;x+=.5){
      state.fragments.push({x:x+.25,y:y+.25,z:z+.25,start:y+.25,r:.235,
        delay:((Math.round(x*11+y*7+z*9))%11)*.007,turn:Math.sin(x*6+z*4)*1.2});
    }
  }
  state.brokenAt=s.time;
}

function updateDrill(s,input,dt){
  const tool=s.excavationDrill,state=s.shaft;
  const target=state.broken?sideWall:lip;
  tool.aim=tool.pose=null;
  tool.drillDrawback=0;
  if(!state.finished&&(!state.broken||state.landed)){
    for(const pose of [{},{inset:.28}]){
      const result=strataDrillContact(s,pose);
      const hit=result.aim;
      if(!hit||!contains(target,hit.x,hit.y,hit.z)||solid(s,hit.x,hit.y,hit.z)!==SOIL)continue;
      tool.aim=hit;
      tool.pose=pose;
      tool.drillDrawback=result.drawback;
      break;
    }
  }
  tool.cut=input.dig?tool.aim:null;
  if(!tool.cut){tool.progress=0;return;}
  tool.progress+=dt;
  if(tool.progress<CUT_SECONDS)return;
  s.lastCut={...tool.cut,material:SOIL,at:s.time};
  tool.progress=0;
  s.cutSerial++;
  s.revision++;
  if(!state.broken)collapseLedge(s);
  else{
    paint(s,sideWall,AIR);
    s.terrainChanges.push(sideWall);
    state.finished=true;
  }
  tool.aim=tool.cut=null;
}

export function tickRopeShaft(s,input={},dt=STEP){
  if(s.shaft.finished)return;
  if(s.shaft.broken)tensionMove(s,input,dt);
  else tickRidge(s,{...input,dig:false},dt);
  updateDrill(s,input,dt);
}
