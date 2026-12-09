import{huntDiveContactPose}from'./imasora-sliding-tag-hunt-body-touch.mjs';
import{Vector3,Quaternion}from'./three.module.min.js';
// Attachments live under the scene and must be placed while all actors' final
// gait/jump matrices are applied, before those temporary poses are restored.
export function renderHuntActorPoses({actors,models,match,dt,groundAt,isIce,paused,human,onStep,replayTime},draw){
 function renderNext(index){
  if(index===models.length)return draw();
  const actor=actors[index],model=models[index],next=()=>renderNext(index+1);
  if(actor.dive){
   const root=model.root;
   const position=root.position.clone(),rotation=root.rotation.clone();
   const pose=huntDiveContactPose(actor,match);
   root.position.fromArray(pose.position);
   root.rotation.set(pose.pitch,pose.yaw,pose.roll,'YXZ');
   root.updateMatrixWorld(true);
   try{return next();}
   finally{
    root.position.copy(position);
    root.rotation.copy(rotation);
    root.updateMatrixWorld(true);
   }
  }
  return model.gait.render({owner:actor,grounded:actor.grounded,x:actor.x,z:actor.z,
   speed:Math.hypot(actor.vx,actor.vz),ice:actor.slippery||isIce(actor),groundAt,
   frozen:paused,onStep:actor===human?onStep:null},dt,()=>model.action.render({
    owner:actor,airborne:!actor.grounded,stage:actor.jumps,velocity:actor.vy,height:actor.y,
    elapsed:Number.isFinite(actor.jumpAt)?replayTime-actor.jumpAt:undefined,
    handsFree:!(actor.item||actor.pendingItem||actor.flight||actor.hook)
   },dt,next));
 }
 return renderNext(0);
}
export function createHuntHandAttachments(){const handPosition=new Vector3(),offset=new Vector3(),rotation=new Quaternion();return{
 held(root,a,hand,pending){if(hand){hand.getWorldPosition(handPosition);hand.getWorldQuaternion(rotation);root.position.copy(handPosition).add(offset.set(0,.25,0).applyQuaternion(rotation));root.quaternion.copy(rotation);}else{root.position.set(a.x+.6,a.y+3.25,a.z);root.rotation.set(0,a.yaw,0);}root.scale.setScalar(pending?.55:.34);},
 balloon(b,a,hand,time){const f=a.flight;b.root.visible=b.rope.visible=!!f;if(!f)return;const size=f.stage==='prepare'?Math.min(1,(time-f.since)/.8):1;b.root.scale.setScalar(Math.max(.01,size));if(hand)hand.getWorldPosition(handPosition);else handPosition.set(a.x-.6,a.y+3,a.z);b.root.position.set(handPosition.x+(handPosition.x-a.x)*.6,a.y+10.5+Math.sin(time*2)*.25,handPosition.z+(handPosition.z-a.z)*.6);b.ends.set([handPosition.x,handPosition.y,handPosition.z,b.root.position.x,b.root.position.y-2.3*size,b.root.position.z]);b.rope.geometry.attributes.position.needsUpdate=true;}
};}
