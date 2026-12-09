export function bindArcadeGraphics({renderer,stage,onSuspend=()=>{},onResume=()=>{}}) {
  const gl=renderer.getContext();
  const canvas=renderer.domElement;
  const notice=stage.ownerDocument.createElement("output");
  notice.setAttribute("role","status");
  notice.textContent="3D画面を復旧中…";
  notice.style.cssText="position:absolute;z-index:8;top:22%;left:50%;transform:translateX(-50%);padding:.6rem 1rem;border:2px solid #9bd8ff;border-radius:.75rem;background:#162843;color:#f3fbff;font-weight:700;white-space:nowrap;pointer-events:none";
  notice.hidden=true;
  stage.append(notice);
  let interrupted=false;

  function suspend() {
    if(interrupted)return;
    interrupted=true;
    notice.hidden=false;
    onSuspend();
  }
  function draw(render) {
    try { render(); } catch(error) { if(!gl.isContextLost())throw error; }
    if(!gl.isContextLost())return true;
    suspend();
    return false;
  }
  function onLost(event) {
    event.preventDefault();
    suspend();
  }
  canvas.addEventListener("webglcontextlost",onLost);
  return {
    get blocked(){return interrupted||gl.isContextLost();},
    canAdvance(render) {
      if(gl.isContextLost()){suspend();return false;}
      if(!interrupted)return true;
      // Restore the frozen image before allowing a new simulation step.
      if(draw(render)){
        interrupted=false;
        notice.hidden=true;
        onResume();
      }
      return false;
    },
    draw,
    dispose(){
      canvas.removeEventListener("webglcontextlost",onLost);
      notice.remove();
    }
  };
}
