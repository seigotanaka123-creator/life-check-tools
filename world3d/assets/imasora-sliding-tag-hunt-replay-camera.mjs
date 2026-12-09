import{createHuntSmoothCamera,easeHuntCamera}from'./imasora-sliding-tag-hunt-smooth-camera.mjs';
import{worldCameraPose,worldHeight,worldSight}from'./imasora-sliding-tag-hunt-world.mjs';

const DEG=Math.PI/180;

// Replays own their camera history, so returning to the game retains its angle.
export function createHuntReplayCamera({plan=worldCameraPose,clear}={}){
 const camera=createHuntSmoothCamera({plan,...(clear?{clear}:{})});
 let first=true,cuts=0,elevated=false,lastElevatedPose=null;

 function widePose(target,options,pose){
  elevated=pose.distance<options.minDistance+(elevated?5:0);
  const seesSubjects=position=>!options.subjects||options.subjects.every(subject=>worldSight(subject,position));
  const seesTarget=position=>position.y>worldHeight(position.x,position.z)+.2&&worldSight(target,position,.8);
  const poseAt=(pitch,distance)=>{
   const reach=distance*Math.cos(pitch);
   const position={x:target.x+Math.sin(pose.yaw)*reach,y:target.y+Math.sin(pitch)*distance,z:target.z+Math.cos(pose.yaw)*reach};
   return{...pose,position,pitch,distance,adjusted:true};
  };
  function chooseView(){
   if(!elevated&&seesSubjects(pose.position))return pose;
   let anchorView=null;
   for(const pitch of [1.08,1.22,1.36,1.48]){
    if(pitch<pose.pitch)continue;
    if(!elevated&&pitch-pose.pitch>.27)break;
    const candidate=poseAt(pitch,options.distance);
    if(!seesTarget(candidate.position))continue;
    if(seesSubjects(candidate.position))return candidate;
    anchorView??=candidate;
   }
   if(!elevated)return pose;
   const overhead=poseAt(Math.PI/2-.015,options.distance);
   const overheadClear=seesTarget(overhead.position);
   if(overheadClear&&seesSubjects(overhead.position))return overhead;
   if(anchorView)return anchorView;
   // When a roof blocks the overhead view, clip it away for this shot.
   return{...overhead,near:overheadClear ? .15 : options.distance-8};
  }
  const view=chooseView();
  if(lastElevatedPose&&!view.near&&lastElevatedPose.pitch>=view.pitch){
   const old=lastElevatedPose;
   const pitch=Math.max(view.pitch,old.pitch-DEG,easeHuntCamera(old.pitch,view.pitch,options.dt,{rate:45*DEG}));
   const distance=Math.max(view.distance,easeHuntCamera(old.distance,view.distance,options.dt,{rate:18,response:7}));
   if(pitch-view.pitch>.01*DEG||Math.abs(distance-view.distance)>.01){
    const next=poseAt(pitch,distance);
    // Keep an elevated shot while the base camera catches up. If its path
    // crosses a wall, use the clear shot rather than sliding through a wall.
    if(seesTarget(next.position)&&seesSubjects(next.position)){
     lastElevatedPose=next;
     return next;
    }
   }
  }
  lastElevatedPose=view===pose?null:view;
  return view;
 }
 return{
  reset(){camera.reset();first=true;cuts=0;elevated=false;lastElevatedPose=null;},
  update(target,options){
   if(first){
    const shot=options.keepAngle?options:plan(target,{...options,previousYaw:options.yaw,maxTurn:Infinity});
    camera.reset({yaw:shot.yaw,pitch:shot.pitch});
    first=false;cuts++;
   }
   const pose=camera.update(target,options);
   return options.wide?widePose(target,options,pose):pose;
  },
  stats:()=>({...camera.stats(),cuts}),
 };
}
