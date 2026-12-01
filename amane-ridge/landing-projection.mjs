import * as T from '../assets/three.module.min.js';

// On the terrain mesh, height is linear between crossings of x, z and x+z grid lines.
export function terrainInSight(from,to,course){
  const dx=to.x-from.x, dy=to.y-from.y, dz=to.z-from.z;
  const {x0,z0,step}=course.area;
  function clearsCrossings(start,delta,origin){
    if(Math.abs(delta)<1e-8)return true;
    const index=(start-origin)/step;
    const next=delta>0?Math.floor(index)+1:Math.ceil(index)-1;
    const increment=step/Math.abs(delta);
    for(let t=(origin+next*step-start)/delta;t<1;t+=increment){
      if(from.y+t*dy<=course.ground(from.x+t*dx,from.z+t*dz))return false;
    }
    return true;
  }
  return clearsCrossings(from.x,dx,x0)&&clearsCrossings(from.z,dz,z0)&&
    clearsCrossings(from.x+from.z,dx+dz,x0+z0);
}

const DURATION=4;
export function landingProjection(scene,course,label,glider){
  const {goal,config}=course;
  const width=goal.x1-goal.x0,depth=goal.z1-goal.z0;
  const geometry=new T.PlaneGeometry(width,depth);
  geometry.rotateX(-Math.PI/2);
  const paint=new T.Mesh(geometry,new T.MeshBasicMaterial({
    color:0x489a36,transparent:true,opacity:.43,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }));
  paint.position.set(config.target,config.floor+.025,config.z);
  paint.renderOrder=1;
  scene.add(paint);
  const light=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{elapsed:{value:0},aspect:{value:width/depth}},transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-3,
    vertexShader:`varying vec2 locationUV;
      void main(){locationUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 locationUV;
      uniform float elapsed,aspect;
      void main(){
        vec2 p=locationUV*2.-1.;
        float radius=length(p*vec2(aspect,1.));
        float wave=fract(elapsed*.60);
        float ring=1.-smoothstep(.035,.09,abs(radius-(1.-wave)*1.65));
        float scan=1.-smoothstep(.01,.11,abs(locationUV.x-fract(elapsed*.36)));
        float rim=smoothstep(.91,.96,max(abs(p.x),abs(p.y)));
        float fade=smoothstep(0.,.22,elapsed)*(1.-smoothstep(3.45,4.,elapsed));
        float lit=max(rim,max(ring,scan*.8));
        gl_FragColor=vec4(mix(vec3(.24,.90,.04),vec3(.84,1.,.53),lit),fade*(.24+.73*lit));
        #include <colorspace_fragment>
      }`
  }));
  light.position.copy(paint.position);light.position.y+=.045;
  light.renderOrder=3;light.visible=false;scene.add(light);
  const probes=[];
  for(const u of [.5,.03,.97])for(const v of [.5,.03,.97]){
    probes.push(new T.Vector3(goal.x0+u*width,config.floor+.09,goal.z0+v*depth));
  }
  const clip=new T.Vector3(),first=new T.Vector2();
  const ray=new T.Raycaster(),nearPilot=new T.Sphere(new T.Vector3(),3.5),hits=[];
  const panels=Array.from(label.ownerDocument.querySelectorAll('header .heading,.top-actions,#flight,#route,#status,.tools,.keyboard-legend,.pad-area'));
  let hud=[],layoutTime=-Infinity;
  let lastFlight=null,start=-Infinity,lastSeen=-Infinity,armed=true;
  function sighting(s,camera,viewport){
    if(lastFlight!==s){
      lastFlight=s;start=-Infinity;lastSeen=-Infinity;layoutTime=-Infinity;armed=true;
    }
    if(s.phase!=='flying')return false;
    const now=s.time;
    if(now-lastSeen>=2)armed=true;
    if(!armed&&now-start>=DURATION&&now-lastSeen<.16)return false;
    if(T.MathUtils.smoothstep(camera.position.distanceTo(paint.position),scene.fog.near,scene.fog.far)>.93)return false;
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(now-layoutTime>.25){
      hud=panels.map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height);
      layoutTime=now;
    }
    if(glider){glider.updateMatrixWorld();nearPilot.center.copy(glider.position);}
    let count=0,legible=false;
    for(const probe of probes){
      clip.copy(probe).project(camera);
      if(clip.z< -1||clip.z>1||Math.abs(clip.x)>.98||Math.abs(clip.y)>.97)continue;
      const x=(clip.x+1)*w*.5,y=(1-clip.y)*h*.5;
      if(hud.some(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom))continue;
      if(!terrainInSight(camera.position,probe,course))continue;
      if(glider){
        ray.ray.origin.copy(camera.position);
        ray.ray.direction.subVectors(probe,camera.position).normalize();
        if(ray.ray.intersectsSphere(nearPilot)){
          hits.length=0;ray.far=camera.position.distanceTo(probe);
          if(ray.intersectObject(glider,true,hits).length)continue;
        }
      }
      if(count===0)first.set(x,y);
      else if(Math.hypot(first.x-x,first.y-y)>=8){legible=true;break;}
      ++count;
    }
    if(!legible)return false;
    lastSeen=now;
    if(armed){start=now;armed=false;}
    const age=now-start;
    if(age>=DURATION)return false;
    light.material.uniforms.elapsed.value=age;
    label.style.left=Math.max(48,Math.min(w-48,first.x))+'px';
    label.style.top=Math.max(38,first.y-3)+'px';
    return true;
  }
  return (s,camera,viewport)=>{
    light.visible=sighting(s,camera,viewport);
    if(label.hidden===light.visible)label.hidden=!light.visible;
  };
}
