const $=(s)=>document.querySelector(s);const $$=(s)=>document.querySelectorAll(s);
const SIZE=760;
const state={base:null,mask:null,cutout:null,tool:"sample",drawing:false,undo:[],scale:1,brush:28,tolerance:58,threshold:105,peek:false,modelSize:1.5,modelOffsetX:0,modelOffsetY:0,projectSize:1.5,projectOffsetX:0,projectOffsetY:0,projectAction:"energy",projectAuto:true,projectStart:0};
const viewer={renderer:null,scene:null,camera:null,model:null,dragging:false,lastX:0,lastY:0,rotX:-.08,rotY:0,targetRotX:-.08,targetRotY:0,action:"reset",actionStart:0};
const project={renderer:null,scene:null,camera:null,model:null};

function init(){initNav();initInputs();initEditor();initViewer();initHelp();initMusic();animate();if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});}

function initMusic(){
  const btn=$("#musicBtn");
  const audio=$("#bgMusic");
  if(!btn||!audio)return;

  audio.volume=0.45;

  const setPlaying=(playing)=>{
    btn.classList.toggle("playing",playing);
    btn.textContent=playing ? "♪ 播放中" : "♪ 音樂";
  };

  const tryPlay=async()=>{
    try{
      if(audio.paused){
        await audio.play();
        setPlaying(true);
      }
    }catch(e){
      // 瀏覽器禁止真正自動播放時，等待使用者下一次點擊
    }
  };

  // 按鈕：手動播放 / 暫停
  btn.addEventListener("click",async(e)=>{
    e.stopPropagation();
    try{
      if(audio.paused){
        await audio.play();
        setPlaying(true);
      }else{
        audio.pause();
        setPlaying(false);
      }
    }catch(e){
      alert("瀏覽器需要你再點一次音樂按鈕才會播放。");
    }
  });

  // 嘗試自動播放。若被瀏覽器擋下，第一次點擊畫面時會自動開始。
  tryPlay();

  const startOnce=()=>{
    tryPlay();
    window.removeEventListener("pointerdown",startOnce);
    window.removeEventListener("touchstart",startOnce);
    window.removeEventListener("keydown",startOnce);
  };

  window.addEventListener("pointerdown",startOnce,{once:true});
  window.addEventListener("touchstart",startOnce,{once:true});
  window.addEventListener("keydown",startOnce,{once:true});
}

function initNav(){$$(".nav,.go").forEach(btn=>btn.addEventListener("click",()=>showPage(btn.dataset.page)));}
function showPage(page){$$(".page").forEach(p=>p.classList.remove("active"));$("#page-"+page).classList.add("active");$$(".nav").forEach(btn=>btn.classList.toggle("active",btn.dataset.page===page));if(page==="edit")requestAnimationFrame(drawEditor);setTimeout(resizeViewer,60);}
function initInputs(){
  $("#fileInput").addEventListener("change",handleFile);
  bindRange("threshold","thresholdValue",v=>state.threshold=v);
  bindRange("brushSize","brushValue",v=>state.brush=v);
  bindRange("tolerance","toleranceValue",v=>state.tolerance=v);
  bindRange("modelSize","modelSizeValue",v=>state.modelSize=v/100);
  bindRange("modelX","modelXValue",v=>state.modelOffsetX=v/100);
  bindRange("modelY","modelYValue",v=>state.modelOffsetY=v/100);
  bindRange("projectSize","projectSizeValue",v=>state.projectSize=v/100);
  bindRange("projectX","projectXValue",v=>state.projectOffsetX=v/100);
  bindRange("projectY","projectYValue",v=>state.projectOffsetY=v/100);
  $("#autoCutBtn").addEventListener("click",()=>{if(!state.base)return alert("請先上傳照片");autoCut();});
  $("#sampleTool").addEventListener("click",()=>setTool("sample"));
  $("#eraseTool").addEventListener("click",()=>setTool("erase"));
  $("#restoreTool").addEventListener("click",()=>setTool("restore"));
  $("#undoBtn").addEventListener("click",undo);
  $("#generateBtn").addEventListener("click",generateModel);
  $("#peekBtn").addEventListener("pointerdown",()=>{state.peek=true;drawEditor();});
  $("#peekBtn").addEventListener("pointerup",()=>{state.peek=false;drawEditor();});
  $("#peekBtn").addEventListener("pointerleave",()=>{state.peek=false;drawEditor();});
  $$(".action-grid button[data-action]").forEach(btn=>btn.addEventListener("click",()=>playAction(btn.dataset.action)));
  const resetAngleBtn=$("#resetAngleBtn");
  if(resetAngleBtn){
    resetAngleBtn.addEventListener("click",()=>{
      viewer.targetRotX=-.08;
      viewer.targetRotY=0;
      viewer.rotX=-.08;
      viewer.rotY=0;
      if(viewer.model){
        viewer.model.rotation.x=-.08;
        viewer.model.rotation.y=0;
      }
    });
  }
  const autoProjectToggle=$("#autoProjectToggle");
  if(autoProjectToggle){
    autoProjectToggle.addEventListener("click",()=>{
      state.projectAuto=!state.projectAuto;
      autoProjectToggle.textContent=state.projectAuto ? "自動輪播：開" : "自動輪播：關";
      autoProjectToggle.classList.toggle("auto-on",state.projectAuto);
    });
  }
  $("#projectBtn").addEventListener("click",openProject);
  $("#exitProject").addEventListener("click",()=>$("#projectOverlay").classList.remove("active"));
}
function bindRange(id,labelId,cb){const input=$("#"+id),label=$("#"+labelId);if(!input||!label)return;label.textContent=input.value;cb(Number(input.value));input.addEventListener("input",()=>{label.textContent=input.value;cb(Number(input.value));});}
function initHelp(){
  const helpText={
    home:{
      title:"PetMemory 是什麼？",
      body:"PetMemory 可以把一張寵物照片整理成去背立牌，並加入互動效果、背景音樂與投影展示。流程是上傳照片、修整背景、生成寵物立牌，最後切換到互動或投影畫面。"
    },
    upload:{
      title:"上傳照片",
      body:"請選擇一張寵物清楚入鏡的照片。寵物越完整、背景越單純，後續去背和修圖效果會越好。若背景比較複雜，也可以在修圖頁慢慢調整。"
    },
    edit:{
      title:"修整背景",
      body:"這一頁可以修整去背結果。背景殘留較多時，先使用背景取樣清除相近顏色；細節邊緣可用橡皮擦慢慢修。若不小心擦到寵物，可以使用還原筆補回。"
    },
    interact:{
      title:"互動效果",
      body:"完成修圖後，可以將寵物生成為互動立牌。你可以調整大小、左右位置與上下位置，也可以套用心動光波、跳躍、漂浮或休息等展示效果。"
    },
    project:{
      title:"投影展示",
      body:"投影畫面使用黑色背景，讓寵物主體更明顯。建議在較暗的環境中使用，並將螢幕亮度調高，展示效果會比較清楚。"
    }
  };

  $("#helpBtn").addEventListener("click",()=>{
    const active=document.querySelector(".page.active")?.id?.replace("page-","") || "home";
    const info=helpText[active] || helpText.home;
    $("#helpTitle").textContent=info.title;
    $("#helpBody").textContent=info.body;
    $("#helpDialog").showModal();
  });

  $("#closeHelp").addEventListener("click",()=>$("#helpDialog").close());
}
function setTool(tool){state.tool=tool;$("#sampleTool").classList.toggle("active",tool==="sample");$("#eraseTool").classList.toggle("active",tool==="erase");$("#restoreTool").classList.toggle("active",tool==="restore");}
function busy(on,msg="處理中..."){$("#busy").textContent=msg;$("#busy").classList.toggle("active",!!on);}

function resetAll(){state.base=null;state.mask=null;state.cutout=null;state.undo=[];state.drawing=false;state.peek=false;["#originalPreview","#cutoutPreview","#editorCanvas"].forEach(sel=>{const c=$(sel);c.getContext("2d").clearRect(0,0,c.width||1,c.height||1);c.style.display="none";});$("#originalEmpty").style.display="block";$("#cutoutEmpty").style.display="block";$("#editorEmpty").style.display="block";if(viewer.model){viewer.scene.remove(viewer.model);viewer.model=null;}setStatus("目前還沒生成","先上傳照片、修好背景，再生成寵物立牌。");}
async function handleFile(e){const file=e.target.files?.[0];if(!file)return;resetAll();busy(true,"載入照片中...");try{const url=await readFile(file);const img=await loadImage(url);state.base=fitImage(img,SIZE);state.mask=new Uint8Array(SIZE*SIZE).fill(255);drawPreview("#originalPreview",state.base);$("#originalEmpty").style.display="none";await waitFrame();autoCut();showPage("edit");}catch(err){console.error(err);alert("照片讀取失敗，請換一張圖片。");}finally{busy(false);e.target.value="";}}
function readFile(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file);});}
function loadImage(src){return new Promise((res,rej)=>{const img=new Image();img.onload=()=>res(img);img.onerror=rej;img.src=src;});}
function fitImage(img,size){const c=document.createElement("canvas");c.width=size;c.height=size;const ctx=c.getContext("2d",{willReadFrequently:true});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";ctx.clearRect(0,0,size,size);const s=Math.min(size/img.width,size/img.height)*.96;const w=img.width*s,h=img.height*s,x=(size-w)/2,y=(size-h)/2;ctx.drawImage(img,x,y,w,h);return c;}
function drawPreview(sel,src){const c=$(sel);c.width=src.width;c.height=src.height;const ctx=c.getContext("2d");ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(src,0,0);c.style.display="block";}

function autoCut(){if(!state.base||!state.mask)return;busy(true,"自動去背中...");setTimeout(()=>{const data=state.base.getContext("2d",{willReadFrequently:true}).getImageData(0,0,SIZE,SIZE).data;const pal=getBorderPalette(data);const candidate=new Uint8Array(SIZE*SIZE);for(let y=0;y<SIZE;y++){for(let x=0;x<SIZE;x++){const idx=y*SIZE+x,i=idx*4,r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];const hsv=rgbToHsv(r,g,b),brightness=(r+g+b)/3;const near=closestDistance(r,g,b,pal)<state.threshold;const bright=brightness>248&&hsv.s<.28;const green=hsv.h>=78&&hsv.h<=168&&hsv.s>.30&&g>r*1.04&&g>b*1.08;candidate[idx]=(near||bright||green||a<10)?1:0;}}const bg=floodFromEdges(candidate);state.mask.fill(255);for(let i=0;i<bg.length;i++)if(bg[i])state.mask[i]=0;fillSmallHoles(state.mask,7000);removeTinyIslands(state.mask,55);updateCutout();busy(false);},20);}
function updateCutout(){if(!state.base||!state.mask)return;const src=state.base.getContext("2d",{willReadFrequently:true}).getImageData(0,0,SIZE,SIZE);const d=src.data;for(let i=0;i<SIZE*SIZE;i++){const j=i*4;if(state.mask[i]<=0){d[j]=0;d[j+1]=0;d[j+2]=0;d[j+3]=0;}else d[j+3]=Math.min(d[j+3],state.mask[i]);}const temp=document.createElement("canvas");temp.width=SIZE;temp.height=SIZE;temp.getContext("2d").putImageData(src,0,0);state.cutout=normalizeCutout(temp,1000,.90);drawPreview("#cutoutPreview",state.cutout);$("#cutoutEmpty").style.display="none";drawEditor();}
function normalizeCutout(src,outSize=1000,fill=.90){const b=alphaBounds(src);const out=document.createElement("canvas");out.width=outSize;out.height=outSize;const ctx=out.getContext("2d");ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";ctx.clearRect(0,0,outSize,outSize);const scale=Math.min((outSize*fill)/b.w,(outSize*fill)/b.h);const w=b.w*scale,h=b.h*scale,x=(outSize-w)/2,y=(outSize-h)/2;ctx.drawImage(src,b.x,b.y,b.w,b.h,x,y,w,h);return out;}
function alphaBounds(c){const w=c.width,h=c.height,data=c.getContext("2d",{willReadFrequently:true}).getImageData(0,0,w,h).data;let minX=w,minY=h,maxX=0,maxY=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>45){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}if(minX>=maxX)return{x:0,y:0,w,h};const pad=18;minX=Math.max(0,minX-pad);minY=Math.max(0,minY-pad);maxX=Math.min(w,maxX+pad);maxY=Math.min(h,maxY+pad);return{x:minX,y:minY,w:maxX-minX,h:maxY-minY};}

function initEditor(){const c=$("#editorCanvas");c.addEventListener("pointerdown",editorDown);c.addEventListener("pointermove",editorMove);window.addEventListener("pointerup",editorUp);c.addEventListener("pointercancel",editorUp);}
function drawEditor(){const c=$("#editorCanvas");if(!state.base||!state.mask){c.style.display="none";$("#editorEmpty").style.display="block";return;}$("#editorEmpty").style.display="none";c.style.display="block";const parent=c.parentElement,scale=Math.min((parent.clientWidth-18)/SIZE,(parent.clientHeight-18)/SIZE);c.width=Math.round(SIZE*scale);c.height=Math.round(SIZE*scale);state.scale=scale;const ctx=c.getContext("2d");ctx.clearRect(0,0,c.width,c.height);const img=state.peek?state.base:makeMaskedCanvas();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";ctx.drawImage(img,0,0,c.width,c.height);}
function makeMaskedCanvas(){const src=state.base.getContext("2d",{willReadFrequently:true}).getImageData(0,0,SIZE,SIZE),d=src.data;for(let i=0;i<SIZE*SIZE;i++){const j=i*4;if(state.mask[i]<=0){d[j]=0;d[j+1]=0;d[j+2]=0;d[j+3]=0;}else d[j+3]=Math.min(d[j+3],state.mask[i]);}const c=document.createElement("canvas");c.width=SIZE;c.height=SIZE;c.getContext("2d").putImageData(src,0,0);return c;}
function pos(e){const r=$("#editorCanvas").getBoundingClientRect();return{x:Math.round((e.clientX-r.left)/state.scale),y:Math.round((e.clientY-r.top)/state.scale)};}
function pushUndo(){state.undo.push(state.mask.slice());if(state.undo.length>12)state.undo.shift();}
function editorDown(e){if(!state.mask)return;e.preventDefault();pushUndo();if(state.tool==="sample"){removeSampledBackground(e);updateCutout();return;}state.drawing=true;paint(e);drawEditor();}
function editorMove(e){if(!state.drawing)return;e.preventDefault();paint(e);drawEditor();}
function editorUp(){if(!state.drawing)return;state.drawing=false;updateCutout();}
function paint(e){const p=pos(e),r=state.brush,target=state.tool==="erase"?0:255;for(let y=p.y-r;y<=p.y+r;y++){if(y<0||y>=SIZE)continue;for(let x=p.x-r;x<=p.x+r;x++){if(x<0||x>=SIZE)continue;const dist=Math.hypot(x-p.x,y-p.y);if(dist>r)continue;const idx=y*SIZE+x;const str=1-Math.max(0,(dist-r*.65)/(r*.35));if(target===0)state.mask[idx]=Math.min(state.mask[idx],Math.round(255*(1-str)));else state.mask[idx]=Math.max(state.mask[idx],Math.round(255*str));}}}
function removeSampledBackground(e){const p=pos(e),data=state.base.getContext("2d",{willReadFrequently:true}).getImageData(0,0,SIZE,SIZE).data,samples=[],sr=Math.max(3,Math.round(state.brush/3));for(let y=p.y-sr;y<=p.y+sr;y++)for(let x=p.x-sr;x<=p.x+sr;x++){if(x<0||y<0||x>=SIZE||y>=SIZE)continue;const i=(y*SIZE+x)*4;samples.push({r:data[i],g:data[i+1],b:data[i+2]});}const candidate=new Uint8Array(SIZE*SIZE);for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){const idx=y*SIZE+x,i=idx*4;let best=9999;for(const s of samples){const d=colorDistance(data[i],data[i+1],data[i+2],s.r,s.g,s.b);if(d<best)best=d;}if(best<state.tolerance)candidate[idx]=1;}const region=floodFromPoint(candidate,p.x,p.y);for(let i=0;i<region.length;i++)if(region[i])state.mask[i]=0;}
function undo(){if(!state.undo.length){alert("沒有可復原的步驟");return;}state.mask=state.undo.pop();updateCutout();}

function getBorderPalette(data){const arr=[];for(let i=0;i<48;i++){const t=Math.floor(i*(SIZE-1)/47);addColor(arr,data,t,0);addColor(arr,data,t,SIZE-1);addColor(arr,data,0,t);addColor(arr,data,SIZE-1,t);}const pal=[];for(const c of arr){if(!pal.some(p=>colorDistance(c.r,c.g,c.b,p.r,p.g,p.b)<24))pal.push(c);if(pal.length>48)break;}return pal;}
function addColor(arr,data,x,y){const i=(y*SIZE+x)*4;arr.push({r:data[i],g:data[i+1],b:data[i+2]});}
function closestDistance(r,g,b,pal){let best=9999;for(const p of pal){const d=colorDistance(r,g,b,p.r,p.g,p.b);if(d<best)best=d;}return best;}
function colorDistance(r,g,b,r2,g2,b2){return Math.hypot(r-r2,g-g2,b-b2);}
function rgbToHsv(r,g,b){r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;let h=0;if(delta!==0){if(max===r)h=60*(((g-b)/delta)%6);else if(max===g)h=60*((b-r)/delta+2);else h=60*((r-g)/delta+4);}if(h<0)h+=360;return{h,s:max===0?0:delta/max,v:max};}
function floodFromEdges(c){const out=new Uint8Array(SIZE*SIZE),qx=new Int32Array(SIZE*SIZE),qy=new Int32Array(SIZE*SIZE);let head=0,tail=0;function push(x,y){if(x<0||y<0||x>=SIZE||y>=SIZE)return;const i=y*SIZE+x;if(out[i]||!c[i])return;out[i]=1;qx[tail]=x;qy[tail]=y;tail++;}for(let i=0;i<SIZE;i++){push(i,0);push(i,SIZE-1);push(0,i);push(SIZE-1,i);}while(head<tail){const x=qx[head],y=qy[head];head++;push(x+1,y);push(x-1,y);push(x,y+1);push(x,y-1);}return out;}
function floodFromPoint(c,sx,sy){const out=new Uint8Array(SIZE*SIZE),qx=new Int32Array(SIZE*SIZE),qy=new Int32Array(SIZE*SIZE);let head=0,tail=0;function push(x,y){if(x<0||y<0||x>=SIZE||y>=SIZE)return;const i=y*SIZE+x;if(out[i]||!c[i])return;out[i]=1;qx[tail]=x;qy[tail]=y;tail++;}push(sx,sy);while(head<tail){const x=qx[head],y=qy[head];head++;push(x+1,y);push(x-1,y);push(x,y+1);push(x,y-1);}return out;}
function fillSmallHoles(mask,maxHole){const seen=new Uint8Array(SIZE*SIZE),q=new Int32Array(SIZE*SIZE);for(let s=0;s<SIZE*SIZE;s++){if(seen[s]||mask[s])continue;let head=0,tail=0,touch=false,pix=[];seen[s]=1;q[tail++]=s;while(head<tail){const idx=q[head++];pix.push(idx);const x=idx%SIZE,y=Math.floor(idx/SIZE);if(x===0||y===0||x===SIZE-1||y===SIZE-1)touch=true;for(const[ox,oy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+ox,ny=y+oy;if(nx<0||ny<0||nx>=SIZE||ny>=SIZE)continue;const ni=ny*SIZE+nx;if(!seen[ni]&&!mask[ni]){seen[ni]=1;q[tail++]=ni;}}}if(!touch&&pix.length<maxHole)for(const p of pix)mask[p]=255;}}
function removeTinyIslands(mask,minSize){const seen=new Uint8Array(SIZE*SIZE),q=new Int32Array(SIZE*SIZE);for(let s=0;s<SIZE*SIZE;s++){if(seen[s]||!mask[s])continue;let head=0,tail=0,pix=[];seen[s]=1;q[tail++]=s;while(head<tail){const idx=q[head++];pix.push(idx);const x=idx%SIZE,y=Math.floor(idx/SIZE);for(const[ox,oy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+ox,ny=y+oy;if(nx<0||ny<0||nx>=SIZE||ny>=SIZE)continue;const ni=ny*SIZE+nx;if(!seen[ni]&&mask[ni]){seen[ni]=1;q[tail++]=ni;}}}if(pix.length<minSize)for(const p of pix)mask[p]=0;}}

/* 3D */
function makeTexture(canvas){const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;}
function createPetModel(){const group=new THREE.Group();const tex=makeTexture(state.cutout);const glow=[];for(let i=5;i>=1;i--){const mat=new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:.04+i*.012,color:i%2?0x22d3ee:0xfb7185,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false});glow.push(mat);const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2.65,2.65),mat);mesh.position.z=-.08*i/5;mesh.scale.set(1+i*.004,1+i*.004,1);group.add(mesh);}const main=new THREE.Mesh(new THREE.PlaneGeometry(2.65,2.65),new THREE.MeshStandardMaterial({map:tex,transparent:true,side:THREE.DoubleSide,roughness:.35,metalness:.02,emissive:new THREE.Color(0x0a1020),emissiveIntensity:.1}));main.position.z=.014;group.add(main);group.userData.glowMaterials=glow;group.rotation.x=-.08;return group;}
function generateModel(){if(!state.cutout){alert("請先上傳照片並修好背景");return;}setModel(createPetModel());setStatus("寵物立牌已完成","可以使用特效互動或進入橫向投影。");showPage("interact");}
function initViewer(){const el=$("#viewer");viewer.scene=new THREE.Scene();viewer.camera=new THREE.PerspectiveCamera(38,1,.1,100);viewer.camera.position.set(0,0,4.0);viewer.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});viewer.renderer.setPixelRatio(Math.min(devicePixelRatio,2.5));viewer.renderer.outputColorSpace=THREE.SRGBColorSpace;el.appendChild(viewer.renderer.domElement);viewer.scene.add(new THREE.AmbientLight(0xffffff,1.7));const key=new THREE.DirectionalLight(0xffffff,2.9);key.position.set(2,4,5);viewer.scene.add(key);const cyan=new THREE.PointLight(0x22d3ee,1.8,8);cyan.position.set(-2,1.8,3);viewer.scene.add(cyan);el.addEventListener("pointerdown",e=>{viewer.dragging=true;viewer.lastX=e.clientX;viewer.lastY=e.clientY;el.setPointerCapture(e.pointerId);});el.addEventListener("pointermove",e=>{if(!viewer.dragging)return;const dx=e.clientX-viewer.lastX,dy=e.clientY-viewer.lastY;viewer.lastX=e.clientX;viewer.lastY=e.clientY;viewer.targetRotY+=dx*.008;viewer.targetRotX+=dy*.006;viewer.targetRotX=Math.max(-.75,Math.min(.55,viewer.targetRotX));});el.addEventListener("pointerup",e=>{viewer.dragging=false;try{el.releasePointerCapture(e.pointerId)}catch{}});window.addEventListener("resize",resizeViewer);resizeViewer();}
function setModel(m){if(viewer.model)viewer.scene.remove(viewer.model);viewer.model=m;viewer.scene.add(m);viewer.rotX=-.08;viewer.rotY=0;viewer.targetRotX=-.08;viewer.targetRotY=0;viewer.action="reset";}
function resizeViewer(){if(!viewer.renderer)return;const el=$("#viewer"),w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);viewer.camera.aspect=w/h;viewer.camera.updateProjectionMatrix();viewer.renderer.setSize(w,h,false);if(project.renderer){const elp=$("#projectViewer");project.camera.aspect=Math.max(1,elp.clientWidth)/Math.max(1,elp.clientHeight);project.camera.updateProjectionMatrix();project.renderer.setSize(Math.max(1,elp.clientWidth),Math.max(1,elp.clientHeight),false);}}
function playAction(action){if(!viewer.model)return alert("請先生成寵物立牌");viewer.action=action;viewer.actionStart=performance.now();
if(action==="sleep"){
  // V8 休息動作：持續狀態，慢慢傾斜 + 輕微呼吸
  const settle=Math.min(1,sec/1.4);
  model.rotation.z=-0.18*settle;
  model.position.y+=Math.sin(t*.002)*.012;
  const sc=size+Math.sin(t*.0025)*.018;
  model.scale.set(sc,sc,size);
}
if(action==="reset"){viewer.targetRotX=-.08;viewer.targetRotY=0;state.modelOffsetX=0;state.modelOffsetY=0;$("#modelX").value=0;$("#modelY").value=0;$("#modelXValue").textContent="0";$("#modelYValue").textContent="0";}const labels={energy:"心動光波",jump:"跳一下",shake:"左右搖晃",dash:"靠近一下",float:"漂浮",sleep:"休息",reset:"回正站好"};setStatus("目前效果："+labels[action],"效果已套用。");}
function animate(){requestAnimationFrame(animate);const t=performance.now();if(viewer.model){viewer.rotX+=(viewer.targetRotX-viewer.rotX)*.1;viewer.rotY+=(viewer.targetRotY-viewer.rotY)*.1;viewer.model.rotation.x=viewer.rotX;viewer.model.rotation.y=viewer.rotY;viewer.model.rotation.z=0;viewer.model.position.set(state.modelOffsetX,state.modelOffsetY+Math.sin(t*.0018)*.014,0);const s=state.modelSize+Math.sin(t*.0022)*.006;viewer.model.scale.set(s,s,s);applyAction(viewer.model,t,viewer.action,viewer.actionStart,state.modelSize);}viewer.renderer.render(viewer.scene,viewer.camera);renderProject(t);}
function applyAction(model,t,action,start,size){const sec=(t-start)/1000;if(action==="energy"){const k=Math.max(0,1-sec/2.2);const pulse=size+Math.sin(sec*12)*.04*k;model.scale.set(pulse,pulse,size);model.userData.glowMaterials?.forEach((m,i)=>m.opacity=(.06+i*.02)+Math.sin(sec*10)*.04*k);if(sec>2.2&&model===viewer.model)viewer.action="reset";}if(action==="jump"){const k=Math.max(0,1-sec/1.8);model.position.y+=Math.abs(Math.sin(sec*7))*.32*k;if(sec>1.8&&model===viewer.model)viewer.action="reset";}if(action==="shake"){const k=Math.max(0,1-sec/2.3);model.rotation.z=Math.sin(sec*13)*.055*k;model.position.x+=Math.sin(sec*9)*.035*k;if(sec>2.3&&model===viewer.model)viewer.action="reset";}if(action==="dash"){const k=Math.max(0,1-sec/1.6);model.position.z=Math.sin(sec*Math.PI)*.42*k;model.position.x+=Math.sin(sec*10)*.05*k;if(sec>1.6&&model===viewer.model)viewer.action="reset";}if(action==="float"){model.position.y+=Math.sin(t*.003)*.055;model.rotation.z=Math.sin(t*.0022)*.028;}
if(action==="sleep"){
  // V8 休息動作：持續狀態，慢慢傾斜 + 輕微呼吸
  const settle=Math.min(1,sec/1.4);
  model.rotation.z=-0.18*settle;
  model.position.y+=Math.sin(t*.002)*.012;
  const sc=size+Math.sin(t*.0025)*.018;
  model.scale.set(sc,sc,size);
}
if(action==="reset"){model.userData.glowMaterials?.forEach((m,i)=>m.opacity=.04+(i+1)*.012);}}
function setStatus(title,text){$("#statusTitle").textContent=title;$("#statusText").textContent=text;}

/* projection */
function openProject(){if(!state.cutout)return alert("請先生成寵物立牌");state.projectStart=performance.now();$("#projectOverlay").classList.add("active");setupProject();}
function setupProject(){const el=$("#projectViewer");if(!project.renderer){project.scene=new THREE.Scene();project.scene.background=new THREE.Color(0x000000);project.camera=new THREE.PerspectiveCamera(35,1,.1,100);project.camera.position.set(0,0,4.0);project.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});project.renderer.setPixelRatio(Math.min(devicePixelRatio,2.5));project.renderer.outputColorSpace=THREE.SRGBColorSpace;el.appendChild(project.renderer.domElement);project.scene.add(new THREE.AmbientLight(0xffffff,2));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(2,4,5);project.scene.add(light);}if(project.model)project.scene.remove(project.model);project.model=createPetModel();project.scene.add(project.model);resizeViewer();}
function renderProject(t){
  if(!$("#projectOverlay").classList.contains("active")||!project.renderer||!project.model)return;

  project.model.position.set(state.projectOffsetX,state.projectOffsetY+Math.sin(t*.002)*.035,0);
  project.model.rotation.y=Math.sin(t*.0012)*.08;
  project.model.rotation.z=0;
  project.model.scale.set(state.projectSize,state.projectSize,state.projectSize);

  let action=state.projectAction;
  let actionStart=0;

  if(state.projectAuto){
    const actions=["energy","float","jump","shake","dash","sleep"];
    const durations=[3000,3200,2400,2600,2400,3600];
    const total=durations.reduce((a,b)=>a+b,0);
    const elapsed=(t-state.projectStart)%total;
    let acc=0;
    let idx=0;
    for(let i=0;i<actions.length;i++){
      if(elapsed<acc+durations[i]){
        idx=i;
        break;
      }
      acc+=durations[i];
    }
    action=actions[idx];
    actionStart=t-(elapsed-acc);
  }

  applyAction(project.model,t,action,actionStart,state.projectSize);
  project.renderer.render(project.scene,project.camera);
}
function waitFrame(){return new Promise(r=>requestAnimationFrame(r));}
init();
