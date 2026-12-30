  // Positions are local to the viewport, never to the zoomable circuit.
  function setupAssistantPet(){
    const pet=assistantToggle, panel=assistantPanel;
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    const compact=matchMedia("(max-width: 750px)");
    const header=find(".studio-header");
    const clamp=(v,min,max)=>Math.min(Math.max(min,max),Math.max(min,v));
    const storageKey=()=>"chip.studio.pet.v1."+(compact.matches?"narrow":"wide");
    const readPosition=()=>{
      try{
        const xy=JSON.parse(localStorage.getItem(storageKey()));
        if(Array.isArray(xy)&&xy.length===2&&xy.every(n=>Number.isFinite(n)&&n>=0&&n<=1))return xy;
      }catch{}
      return null;
    };
    let preferred=readPosition(),x=0,y=0,frame=0,drag=null,skipClick=false,lookTimer,relaxTimer;
    const bounds=()=>{
      const size=pet.offsetWidth, w=hosted?document.documentElement.clientWidth:root.clientWidth;
      const h=hosted?window.innerHeight:root.clientHeight;
      const top=Math.min(header.offsetHeight+6,Math.max(8,h-size-20));
      const inset=hosted?root.getBoundingClientRect().left:0;
      return {size,w,h,inset,left:inset+8,top,right:Math.max(inset+8,w-size-8),bottom:Math.max(top,h-size-12)};
    };
    function positionPanel(){
      if(!hosted||panel.hidden||drag?.moving)return;
      const {w,h,size,inset}=bounds(),margin=w<=650?8:16;
      const rightSpace=w-margin-x-size-14,leftSpace=x-inset-margin-14;
      // Prefer the editor side when the default pet is beside the circuit.
      const useRight=rightSpace>=leftSpace||rightSpace>=433||(!preferred&&rightSpace>=344);
      const room=useRight?rightSpace:leftSpace;
      const beside=room>=344;
      panel.style.maxWidth=beside?room+"px":"";
      const pw=panel.offsetWidth,ph=panel.offsetHeight;
      const minY=h<=470?6:header.offsetHeight+4;
      const maxY=h-ph-(h<=470?6:10);
      let left=useRight?x+size+14:x-pw-14;
      let top=clamp(y+size/2-ph+32,minY,maxY);
      if(!beside){
        left=(w+inset-pw)/2;
        top=y+size+14<=maxY?y+size+14:minY;
      }
      panel.style.left=Math.round(clamp(left,inset+margin,w-pw-margin))+"px";
      panel.style.top=Math.round(top)+"px";
      // The portrait chat already has an animated avatar. Avoid a second,
      // partially obscured copy peeking out from behind its edge.
      pet.toggleAttribute("data-tucked",!beside&&top<y+size+8&&top+ph>y-8);
    }
    function put(left,top,b=bounds()){
      x=Math.round(clamp(left,b.left,b.right));
      y=Math.round(clamp(top,b.top,b.bottom));
      pet.style.left=x+"px";pet.style.top=y+"px";
      pet.toggleAttribute("data-edge-top",y<48);
      pet.toggleAttribute("data-edge-left",x<25);
      pet.toggleAttribute("data-edge-right",x>b.right-25);
    }
    function layout(){
      if(drag)return;
      const b=bounds();
      if(preferred){
        put(b.left+preferred[0]*(b.right-b.left),b.top+preferred[1]*(b.bottom-b.top),b);
      }else{
        const r=scene.getBoundingClientRect();
        const base=hosted?{left:0,top:0}:root.getBoundingClientRect();
        const canvas=r.width>0&&r.height>0;
        const right=canvas?r.right-base.left:b.w;
        const bottom=canvas?r.bottom-base.top:b.h-(compact.matches?62:6);
        put(right-b.size-(compact.matches?13:24),bottom-b.size-(compact.matches?16:24),b);
      }
      positionPanel();
    }
    function remember(){
      const b=bounds();
      preferred=[(x-b.left)/Math.max(1,b.right-b.left),(y-b.top)/Math.max(1,b.bottom-b.top)];
      try{localStorage.setItem(storageKey(),JSON.stringify(preferred));}catch{}
    }
    function gaze(dx,dy){
      // Transform distances are in the logo's original SVG units.
      pet.style.setProperty("--look-x",dx+"px");
      pet.style.setProperty("--look-y",dy+"px");
    }
    function look(event){
      if(reduce.matches||drag||event.pointerType==="touch"||frame)return;
      const {clientX,clientY}=event;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if(drag)return;
        const r=pet.getBoundingClientRect();
        const dx=clientX-r.x-r.width*.48,dy=clientY-r.y-r.height*.46;
        const length=Math.max(60,Math.hypot(dx,dy));
        gaze((dx/length*37).toFixed(1),(dy/length*28).toFixed(1));
        pet.style.setProperty("--tilt",(dx/length*4).toFixed(1)+"deg");
        clearTimeout(lookTimer);
        lookTimer=setTimeout(rest,2300);
      });
    }
    function rest(){
      if(drag)return;
      pet.style.removeProperty("--tilt");gaze(0,0);
    }
    function release(event){
      if(!drag||event.pointerId!==drag.id)return;
      const ended=drag;drag=null;
      pet.removeAttribute("data-dragging");
      if(pet.hasPointerCapture(ended.id))pet.releasePointerCapture(ended.id);
      if(ended.moving){
        skipClick=true;
        if(event.type==="pointerup")remember();
        layout();
        if(!reduce.matches)pet.querySelector(".pet-lift").animate([
          {transform:"translateY(-5px) rotate("+ended.lean+"deg) scale(1.05)"},
          {transform:"translateY(3px) rotate("+(-ended.lean*.4)+"deg) scale(.97)",offset:.45},
          {transform:"translateY(-1px) rotate(2deg)",offset:.75},
          {transform:"none"}],{duration:420,easing:"ease-out"});
      }
      clearTimeout(relaxTimer);rest();
    }
    pet.addEventListener("pointerdown",event=>{
      if(!event.isPrimary||event.button!==0||drag)return;
      skipClick=false;
      drag={id:event.pointerId,startX:event.clientX,startY:event.clientY,x,y,last:event.clientX,lean:0,moving:false,b:bounds()};
      pet.setPointerCapture(event.pointerId);
      clearTimeout(lookTimer);
    });
    pet.addEventListener("pointermove",event=>{
      if(!drag||event.pointerId!==drag.id)return;
      const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
      if(!drag.moving&&Math.hypot(dx,dy)<(event.pointerType==="touch"?8:5))return;
      drag.moving=true;pet.dataset.dragging="";
      put(drag.x+dx,drag.y+dy,drag.b);
      drag.lean=clamp((event.clientX-drag.last)*.85,-17,17);
      pet.style.setProperty("--tilt",drag.lean+"deg");drag.last=event.clientX;
      gaze(clamp(dx,-36,36),clamp(dy,-24,24));
      clearTimeout(relaxTimer);relaxTimer=setTimeout(()=>pet.style.setProperty("--tilt","0deg"),120);
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])pet.addEventListener(type,release);
    pet.addEventListener("click",event=>{
      event.stopPropagation();
      if(skipClick&&event.detail!==0){skipClick=false;return;}
      pet.removeAttribute("data-new-reply");
      toggleAssistant(panel.hidden);
      positionPanel();
    });
    pet.addEventListener("keydown",event=>{
      const step=event.shiftKey?40:12;
      const move={ArrowUp:[0,-step],ArrowDown:[0,step],ArrowLeft:[-step,0],ArrowRight:[step,0]}[event.key];
      if(move){
        event.preventDefault();put(x+move[0],y+move[1]);remember();positionPanel();
      }else if(event.key==="Home"){
        event.preventDefault();preferred=null;
        try{localStorage.removeItem(storageKey());}catch{}
        layout();
      }else if(event.key==="Escape"&&!panel.hidden){event.stopPropagation();toggleAssistant(false);}
    });
    window.addEventListener("pointermove",look,{passive:true});
    window.addEventListener("blur",()=>{
      if(drag)release({pointerId:drag.id,type:"cancel"});
      rest();
    });
    window.addEventListener("resize",layout);
    compact.addEventListener("change",()=>{preferred=readPosition();layout();});
    const sizes=new ResizeObserver(layout);
    for(const el of [scene,root,pet,header,panel])sizes.observe(el);
    layout();
  }

