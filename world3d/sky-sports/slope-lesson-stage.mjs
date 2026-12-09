import * as T from '../assets/three.module.min.js';
import {createLessonRider} from './scene.mjs?v=121y0';

export function makeLessonStage(canvas,companionSave){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-10,10,6,-6,.1,100);
  scene.add(new T.HemisphereLight(0xfff9ec,0x99bdd0,2.1));
  const sun=new T.DirectionalLight(0xfff2df,2.35);sun.position.set(6,12,-7);scene.add(sun);
  const rider=createLessonRider(scene,0,companionSave);
  let partner=null;
  const cloud=new T.Group();scene.add(cloud);
  const material=new T.MeshStandardMaterial({color:0xe9f8ff,roughness:1});
  const puff=new T.SphereGeometry(1,28,14);
  const puffs=[[0,-.94,0,7.1,.95,5.4],[-4,-.99,.7,3.9,.83,3.5],[4,-1,-.2,3.7,.89,3.6],[.6,-1.08,-3,4.8,.85,3.1],[-1,-1,3,4.2,.76,2.6]];
  for(const [x,y,z,a,b,c] of puffs){const ball=new T.Mesh(puff,material);ball.position.set(x,y,z);ball.scale.set(a,b,c);cloud.add(ball);}
  const shadows=[];
  const sg=new T.CircleGeometry(1,40);
  function shadow(index,p){
    if(!shadows[index]){
      const shade=new T.Mesh(sg,new T.MeshBasicMaterial({color:0x386678,transparent:true,depthWrite:false}));
      shade.rotation.x=-Math.PI/2;scene.add(shade);shadows[index]=shade;
    }
    const shade=shadows[index];shade.visible=true;shade.position.set(p.x,.027,p.z);shade.scale.set(1.4+.09*p.height,2+.09*p.height,1);shade.material.opacity=.14/(1+p.height*.3);
  }
  let cw=0,ch=0;
  const floor=()=>0;
  return {
    draw(frame,time,reverse,topic){
      const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
      if(width!==cw||height!==ch){renderer.setSize(width,height,false);cw=width;ch=height;}
      const extent=frame.pair?5.8:frame.ground?3.8:4.8;
      const half=Math.max(extent,(frame.pair?8:5.5)*height/width);
      camera.top=half;camera.bottom=-half;camera.left=-half*width/height;camera.right=-camera.left;camera.updateProjectionMatrix();
      const side=topic==='grabLeft'?-1:1;
      camera.position.set(13*side*(reverse?-1:1),8,reverse?11:-11);
      if(frame.pair)camera.position.set(reverse?-5:2,reverse?12:8,18);
      camera.lookAt(0,frame.ground?1.5:2.9,0);
      rider.pose(frame.r,time,floor);shadow(0,frame.r);
      if(frame.pair){partner??=createLessonRider(scene,1,companionSave);partner.pose(frame.mate,time,floor);shadow(1,frame.mate);}
      if(partner)partner.root.visible=frame.pair;
      if(shadows[1])shadows[1].visible=frame.pair;
      renderer.render(scene,camera);
    },
    dispose(){
      const geometries=new Set(),materials=new Set();
      scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)for(const m of [].concat(o.material))materials.add(m);});
      for(const g of geometries)g.dispose();
      for(const m of materials)m.dispose();
      scene.clear();renderer.dispose();renderer.forceContextLoss();
    }
  };
}

