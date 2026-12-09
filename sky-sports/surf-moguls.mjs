import { openWaveHeight } from './surf-waves.mjs?v=121va';

export const MOGULS_START = 66;
const firstRow = 45;
const rowSpacing = 24;
const rowCount = 9;

function smoothstep(low,high,value) {
  const t=Math.max(0,Math.min(1,(value-low)/(high-low)));
  return t*t*(3-2*t);
}

function mound(x,offset,width,length,height) {
  const u=Math.max(0,1-(x/width)**2-(offset/length)**2);
  return height*u*u*u;
}

function mogulRow(x,s,row) {
  if (row<0 || row>=rowCount) return 0;
  const offset=s-firstRow-row*rowSpacing;
  const stagger=row%2===0 ? -1 : 1;
  return mound(x+16-stagger*1.15,offset,9.7,14.5,2.75+.24*stagger)
    + mound(x-2.2+stagger*2.6,offset+1.9,8.4,14,2.3)
    + mound(x-18-stagger*5.6,offset,9.3,14.1,2.5-.24*stagger)
    + mound(x-37+stagger*1.2,offset-1.5,8.6,13.5,2.35);
}

export function mogulsHeight(x,z,time,seed) {
  const s=MOGULS_START-z;
  const row=Math.floor((s-firstRow)/rowSpacing);
  const bumps=mogulRow(x,s,row)+mogulRow(x,s,row+1);
  const ocean=openWaveHeight(x,z,time,seed);
  const edge=(1-smoothstep(47,78,Math.abs(x)))*smoothstep(-45,-14,s)*(1-smoothstep(262,352,s));
  const hill=4.9+25*(1-smoothstep(-8,280,s))-.005*s+.14*(ocean-4.9);
  return ocean+(hill+bumps-ocean)*edge;
}

export const MOGULS_GLSL=`
  float mogulMound(float x,float offset,float width,float span,float height){
    vec2 d=vec2(x/width,offset/span);
    float u=max(0.,1.-dot(d,d));
    return height*u*u*u;
  }
  float mogulRow(float x,float s,float row){
    if(row<0. || row>=${rowCount.toFixed(1)})return 0.;
    float offset=s-${firstRow.toFixed(1)}-row*${rowSpacing.toFixed(1)};
    float stagger=mod(row,2.)*2.-1.;
    return mogulMound(x+16.-stagger*1.15,offset,9.7,14.5,2.75+.24*stagger)
      + mogulMound(x-2.2+stagger*2.6,offset+1.9,8.4,14.,2.3)
      + mogulMound(x-18.-stagger*5.6,offset,9.3,14.1,2.5-.24*stagger)
      + mogulMound(x-37.+stagger*1.2,offset-1.5,8.6,13.5,2.35);
  }
  float mogulProgress(vec2 p){
    return ${MOGULS_START.toFixed(1)}-p.y;
  }
  float mogulBumps(float x,float s){
    float row=floor((s-${firstRow.toFixed(1)})/${rowSpacing.toFixed(1)});
    return mogulRow(x,s,row)+mogulRow(x,s,row+1.);
  }
  float mogulsHeight(vec2 p,float time,float seed){
    float s=mogulProgress(p), ocean=openHeight(p,time,seed);
    float edge=(1.-smoothstep(47.,78.,abs(p.x)))*smoothstep(-45.,-14.,s)*(1.-smoothstep(262.,352.,s));
    float hill=4.9+25.*(1.-smoothstep(-8.,280.,s))-.005*s+.14*(ocean-4.9);
    return mix(ocean,hill+mogulBumps(p.x,s),edge);
  }
`;
