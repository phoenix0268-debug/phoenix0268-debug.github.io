import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DesignEditor} from './design-editor.js';
import {WalkNav,stops} from './walk-core.mjs';
import {SoftwareRenderer} from './software-renderer.js';

const $=id=>document.getElementById(id), viewport=$('viewport'), stage=$('stage');
let cameraTransition=null;let editor=null,tool='select',selectionBounds=null,lastSelectionProjection='',motionUntil=0;
let renderer, scene, model, camera, controls, currentView='iso', modeReady=false, cutMeshes=[], lights=[], furniture=[];
let center=new THREE.Vector3(6,0.7,-4.5), size=new THREE.Vector3(12.4,3.044,9.4);
let frame=17.9, w=1,h=1, rotation=false, lastSize='';
const views={iso:{offset:[-14,15,18],ortho:true},top:{offset:[0,30,0.001],ortho:true},persp:{offset:[-13,9,17],ortho:false}};
const canvasButtons=[...document.querySelectorAll('.toolbar button,.view-buttons button')];
function disableControls(isDisabled){canvasButtons.forEach(el=>el.disabled=isDisabled);$('walkToggle').disabled=isDisabled;['cutaway','lights','furniture'].forEach(id=>$(id).disabled=isDisabled);}
disableControls(true);
function failure(message){modeReady=false;$('loadTitle').textContent='無法開啟即時 3D';$('loadText').textContent=message+'。已保留模型預覽圖。';$('progress').style.width='0';$('status').textContent='靜態預覽';$('loading').hidden=false;disableControls(true);if(renderer){renderer.domElement.style.display='none';$('fallback').style.display='block';}}
function fitFrame(){
 let aspect=w/h;
 // Fit the longest plan diagonal within available width/height on portrait and landscape.
 let base=currentView==='top'?14.4:16.1;
 frame=aspect<1?base/aspect:base;
}
function resize(){
 let newW=viewport.clientWidth,newH=viewport.clientHeight;
 if(!newW||!newH)return;w=newW;h=newH;
 const tag=w+'x'+h;if(tag===lastSize)return;lastSize=tag;
 if(!renderer)return;renderer.setSize(w,h,false);fitFrame();
 if(camera){
  if(camera.isOrthographicCamera){camera.left=-frame*w/h/2;camera.right=frame*w/h/2;camera.top=frame/2;camera.bottom=-frame/2;}
  else camera.aspect=w/h;
  camera.updateProjectionMatrix();
 }
}
function setView(view,reset=true){
 if(view==='walk'){cameraTransition=null;enterWalk();return;}const from=currentView!=='walk'&&camera?.isOrthographicCamera?camera.clone():null;const oldView=currentView;if(currentView==='walk')leaveWalk();if(!views[view])return; if(controls)controls.dispose();currentView=view;fitFrame();
 if(views[view].ortho){camera=new THREE.OrthographicCamera(-frame*w/h/2,frame*w/h/2,frame/2,-frame/2,.05,160);}
 else {camera=new THREE.PerspectiveCamera(43,w/h,.05,160);}
 let offset=new THREE.Vector3(...views[view].offset);
 if(view==='persp' && w/h<1)offset.multiplyScalar(1/(w/h));
 camera.position.copy(center).add(offset);
 camera.up.set(0,1,0);
 if(view==='top')camera.up.set(0,0,-1);
 camera.lookAt(center);camera.updateProjectionMatrix();
 controls=new OrbitControls(camera,renderer.domElement);controls.target.copy(center);
 controls.enableDamping=true;controls.dampingFactor=.065;controls.autoRotate=rotation;controls.autoRotateSpeed=.6;
 controls.minDistance=3;controls.maxDistance=90;controls.minZoom=.45;controls.maxZoom=3.5;
 controls.maxPolarAngle=Math.PI/2-.02;controls.zoomSpeed=.85;controls.rotateSpeed=.7;controls.screenSpacePanning=true;
 if(view==='top')controls.enableRotate=false;
 controls.update();controls.saveState();cameraTransition=null;if(from&&camera.isOrthographicCamera&&oldView!==view){const to=camera.clone();camera.position.copy(from.position);camera.quaternion.copy(from.quaternion);camera.zoom=from.zoom;camera.updateProjectionMatrix();cameraTransition={from,to,start:performance.now(),duration:260};motionUntil=performance.now()+300;}
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view));
 $('hint').textContent=view==='top'?'拖曳平移 · 點選構件 · 滾輪縮放':'拖曳旋轉 · 點選構件 · 滾輪縮放';
 if(view==='top'){controls.mouseButtons.LEFT=THREE.MOUSE.PAN;controls.touches.ONE=THREE.TOUCH.PAN;}controls.addEventListener('change',()=>{motionUntil=performance.now()+160;});syncTool();
 stage.dataset.view=view;syncTool();
}
function applyVisibility(){const cut=currentView==='walk'?false:$('cutaway').checked;cutMeshes.forEach(o=>o.visible=!cut);lights.forEach(o=>o.visible=$('lights').checked);furniture.forEach(o=>o.visible=$('furniture').checked);stage.dataset.cutaway=String(cut);if(selectedObject&&!visibleTree(selectedObject))clearSelection();renderer?.invalidate?.();}
function zoom(factor){finishTransition();if(!camera||!modeReady||currentView==='walk')return;if(camera.isOrthographicCamera){camera.zoom=THREE.MathUtils.clamp(camera.zoom*factor,.45,3.5);camera.updateProjectionMatrix();}else{let d=camera.position.clone().sub(controls.target);const len=THREE.MathUtils.clamp(d.length()/factor,3,90);camera.position.copy(controls.target).add(d.setLength(len));}controls.update();}
async function start(){
 try{
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch(e){console.warn('Using Canvas 2D software renderer');renderer=new SoftwareRenderer();}renderer.setPixelRatio(renderer.software ? .76 : Math.min(window.devicePixelRatio||1,1.7));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-label','留白之間即時 3D 模型');renderer.domElement.id='modelCanvas';viewport.appendChild(renderer.domElement);renderer.domElement.style.display='none';renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();failure('瀏覽器的 3D 繪圖資源已失效，請重新整理');});
  scene=new THREE.Scene();scene.background=new THREE.Color('#e9e5df');scene.add(new THREE.HemisphereLight(0xf5fbff,0x78736a,1.65));
  const key=new THREE.DirectionalLight(0xfff4de,2.8);key.position.set(-5,17,-13);key.target.position.set(6,0,-4.5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=-12;key.shadow.camera.right=12;key.shadow.camera.top=12;key.shadow.camera.bottom=-12;key.shadow.camera.near=.5;key.shadow.camera.far=50;key.shadow.bias=-.00035;key.shadow.normalBias=.022;scene.add(key,key.target);
  const fill=new THREE.DirectionalLight(0xe4efff,.95);fill.position.set(15,8,14);scene.add(fill);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0xe9e5df,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.206;ground.receiveShadow=true;ground.name='software_skip_ground';scene.add(ground);
  resize();setView('iso');
  // Keep the original object grouping and metadata from the verified exported GLB.
  const gltf=await new GLTFLoader().loadAsync('./assets/studio.glb',e=>{if(e.total)$('progress').style.width=Math.min(97,e.loaded/e.total*100)+'%';});
  model=gltf.scene;scene.add(model);
  const furnitureCats=new Set(['工作桌','工作椅','會議桌','會議椅','資料櫃','樣品櫃','茶水櫃','沙發']);
  let meshCount=0;
  model.traverse(o=>{
    const cat=o.userData.category;
    if(cat==='linear_light'||cat==='downlight')lights.push(o);
    if(furnitureCats.has(cat))furniture.push(o);
    if(o.userData.preview_cutaway)cutMeshes.push(o);
    if(furnitureCats.has(cat)||['door','window','linear_light','downlight'].includes(cat))objects.push(o);
    if(o.isMesh){meshCount++;o.castShadow=true;o.receiveShadow=true;
      const mats=Array.isArray(o.material)?o.material:[o.material];
      mats.forEach((m,i)=>{if(m&&(m.transmission>0||m.name.includes('Window pale blue'))){const glass=new THREE.MeshStandardMaterial({color:0xa4c6c9,transparent:true,opacity:.32,roughness:.21,metalness:.05,depthWrite:false,side:THREE.DoubleSide});if(Array.isArray(o.material))o.material[i]=glass;else o.material=glass;o.castShadow=false;}});
    }
  });
  const bounds=new THREE.Box3().setFromObject(model);center=bounds.getCenter(new THREE.Vector3());center.y=.6;size=bounds.getSize(new THREE.Vector3());
  applyVisibility();setView('iso');modeReady=true;prepareWalk();initObjects();editor=new DesignEditor({model,furniture,renderer,stage,restore,choose:o=>o?selectObject(o,true):clearSelection(),refresh:()=>{if(selectedObject&&!editor?.comparing){selectionBounds=new THREE.Box3().setFromObject(selectedObject);selectObject(selectedObject);}syncTool();},staticBoxes:()=>nav.boxes.filter(b=>!furniture.some(o=>o.name===b.name)).map(b=>new THREE.Box3(new THREE.Vector3(b.minX,0,b.minZ),new THREE.Vector3(b.maxX,2.84,b.maxZ))),getView:()=>currentView,activateView:setView});disableControls(false);$('browseMode').disabled=false;for(const id of ['selectTool','panTool'])$(id).disabled=false;syncTool();
  $('progress').style.width='100%';$('loading').hidden=true;$('fallback').style.display='none';renderer.domElement.style.display='block';installPicking();$('status').textContent=renderer.software?'即時 3D · 相容模式':'即時 3D 模型';stage.dataset.renderer=renderer.software?'canvas':'webgl';stage.classList.add('ready');stage.dataset.ready='true';stage.dataset.meshes=String(meshCount);stage.dataset.furniture=String(furniture.length);
  requestAnimationFrame(animate);
 }catch(err){console.error(err);failure('模型或 3D 繪圖引擎載入失敗');}
}
// W5 schedule values are source records, not recalculated from reconstructed geometry.
const rooms=[
 {id:'A01',name:'設計工作區',area:56.88,point:[5.3,.16,-6.9],desc:'雙島式共享工作區，供設計製圖、協作與日常工作。',facts:[['固定工作席','10 席']]},
 {id:'A02',name:'接待交流區',area:9.45,point:[1.6,.16,-1.4],desc:'作為訪客接待與非正式交流使用。',facts:[['主要家具','接待沙發']]},
 {id:'A03',name:'會議室',area:12.74,point:[6.15,.16,-1.3],desc:'團隊討論、簡報及設計提案。',facts:[['原圖說尺寸','4.90 × 2.60 m'],['會議席','6 席']]},
 {id:'A04',name:'茶水區',area:5.13,point:[9.5,.16,-1.3],desc:'提供簡易茶水與休息支援。',facts:[['主要家具','茶水櫃']]},
 {id:'A05',name:'收納區',area:4.50,point:[11.1,.16,-3.0],desc:'集中管理材料樣品與辦公資料。',facts:[]},
 {id:'A06',name:'主要通道',area:15.75,point:[6,.16,-3.5],desc:'連接各分區的主要行走動線。',facts:[['圖說通道淨寬','1.50 m']]}
];
const objects=[],originalMaterials=new Map();
let selectedObject=null,selectedRoom=null,pinPoint=null;
const categories={door:'門',window:'窗',linear_light:'線型燈',downlight:'崁燈'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rows=items=>items.length?'<dl class="detail-dl">'+items.map(([a,b])=>'<div><dt>'+esc(a)+'</dt><dd>'+esc(b)+'</dd></div>').join('')+'</dl>':'';
const label=o=>categories[o.userData.category]||o.userData.category;
const objectCode=o=>o.name.startsWith('W0')?o.name:o.name.split('_')[0];
function initRoomList(){
 $('roomList').innerHTML=rooms.map(r=>'<button class="room" data-room="'+r.id+'" aria-pressed="false"><span class="room-name">'+r.name+'</span><span class="room-id">'+r.id+'</span><span class="area">'+r.area.toFixed(2)+' m²</span></button>').join('');
 document.querySelectorAll('[data-room]').forEach(btn=>btn.addEventListener('click',()=>selectRoom(rooms.find(r=>r.id===btn.dataset.room))));
 $('clearSelection').addEventListener('click',clearSelection);$('clearDetail').addEventListener('click',clearSelection);
}
function initObjects(){
 const select=$('objectSelect'), sorted=objects.slice().sort((a,b)=>label(a).localeCompare(label(b),'zh-Hant')||a.name.localeCompare(b.name,undefined,{numeric:true}));
 const types=[...new Set(sorted.map(label))];
 for(const cat of types){const group=document.createElement('optgroup');group.label=cat;
 for(const o of sorted.filter(v=>label(v)===cat)){const opt=document.createElement('option');opt.value=o.uuid;opt.textContent=cat+' · '+objectCode(o);group.appendChild(opt);}select.appendChild(group);}
 $('objectTree').innerHTML=types.map(cat=>'<details><summary>'+esc(cat)+' ('+sorted.filter(o=>label(o)===cat).length+')</summary>'+sorted.filter(o=>label(o)===cat).map(o=>'<button data-object="'+o.uuid+'" aria-pressed="false">'+esc(cat)+' '+esc(objectCode(o))+'</button>').join('')+'</details>').join('');
 document.querySelectorAll('[data-object]').forEach(b=>b.addEventListener('click',()=>selectObject(objects.find(o=>o.uuid===b.dataset.object),true)));
 select.disabled=false;select.addEventListener('change',()=>{const o=objects.find(v=>v.uuid===select.value);if(o)selectObject(o,true);else clearSelection();});
}
function visibleTree(o){for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;}
function restore(){for(const [m,mat] of originalMaterials){const altered=Array.isArray(m.material)?m.material:[m.material];altered.forEach(v=>v.dispose());m.material=mat;renderer?.cache?.delete(m);}originalMaterials.clear();renderer?.invalidate?.();}
function setPin(point,text){pinPoint=point;$('pin').querySelector('b').textContent=text;updatePin();}
function updatePin(){const pin=$('pin');if(!pinPoint||!camera||!modeReady||currentView==='walk'||editor?.comparing){pin.hidden=true;return;}const p=pinPoint.clone().project(camera);if(p.z < -1||p.z>1||Math.abs(p.x)>.94||Math.abs(p.y)>.90){pin.hidden=true;return;}pin.hidden=false;pin.style.left=((p.x+1)*w/2)+'px';pin.style.top=((1-p.y)*h/2)+'px';}
function syncRoom(){document.querySelectorAll('[data-room]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.room===selectedRoom?.id)));stage.dataset.selection=selectedObject?selectedObject.name:selectedRoom?.id||'overview';document.querySelectorAll('[data-object]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.object===selectedObject?.uuid)));}
function clearSelection(){
 restore();selectedRoom=null;selectedObject=null;pinPoint=null;selectionBounds=null;$('selectionBox').hidden=true;$('pin').hidden=true;$('objectSelect').value='';syncRoom();editor?.select(null);
 $('detail').innerHTML='<p class="detail-code">空間總覽</p><h3 class="detail-title">雙島協作工作室</h3><div class="detail-metric">104.45 <small>m² 參考淨面積</small></div>'+rows([['設計工作席','10 席'],['會議席','6 席'],['空間分區','6 區']])+'<p class="detail-copy">點選左側分區查看位置與面積，或點選模型中的家具、門窗及燈具查看構件資訊。</p>';
}
function selectRoom(r){
 if(editor?.comparing)return;if(currentView==='walk'&&!tourUpdating){const i=stops.findIndex(v=>v.id===r.id);if(i>=0)routeTo(i,false);return;}
 restore();selectedObject=null;selectionBounds=null;$('selectionBox').hidden=true;selectedRoom=r;$('objectSelect').value='';syncRoom();editor?.select(null);
 $('detail').innerHTML='<p class="detail-code">'+r.id+' · W5 圖說</p><h3 class="detail-title">'+r.name+'</h3><div class="detail-metric">'+r.area.toFixed(2)+' <small>m² 參考淨面積</small></div><p class="detail-copy">'+r.desc+'</p>'+rows(r.facts)+'<p class="detail-copy">定位點為示意，並非精確房間邊界。</p>';
 setPin(new THREE.Vector3(...r.point),r.name);
}
function selectObject(o,fromList=false){
 if(!modeReady||editor?.comparing)return;
 if(currentView==='walk')return;if(fromList&&!visibleTree(o)){
  if(furniture.includes(o))$('furniture').checked=true;
  else if(lights.includes(o))$('lights').checked=true;
  else $('cutaway').checked=false;applyVisibility();
 }
 restore();selectedRoom=null;selectedObject=o;$('objectSelect').value=o.uuid;syncRoom();
 selectionBounds=new THREE.Box3().setFromObject(o);renderer.invalidate?.();
 const dim=o.userData.design_dimensions_mm;
 const facts=[['模型編號',objectCode(o)],['分類',label(o)],['設計尺寸',dim?dim.join(' × ')+' mm':'未附尺寸']];
 $('detail').innerHTML='<p class="detail-code">模型構件</p><h3 class="detail-title">'+esc(label(o))+' '+esc(objectCode(o))+'</h3>'+rows(facts)+'<p class="detail-copy">資料來自 W5 圖說重建模型的構件屬性，非 Revit 即時 BIM 屬性。</p>';
 const box=new THREE.Box3().setFromObject(o),p=box.getCenter(new THREE.Vector3());p.y=box.max.y+.1;setPin(p,label(o)+' '+objectCode(o));editor?.select(o);
}
function syncTool(){
 if(!controls||currentView==='walk')return;
 if((!editor?.active||editor.comparing)&&tool==='move')tool='select';
 for(const [id,t] of [['selectTool','select'],['moveTool','move'],['panTool','pan']])$(id).setAttribute('aria-pressed',String(tool===t));
 $('moveTool').disabled=!editor?.active||editor.comparing;
 controls.mouseButtons.LEFT=(tool==='pan'||currentView==='top')?THREE.MOUSE.PAN:THREE.MOUSE.ROTATE;controls.touches.ONE=(tool==='pan'||currentView==='top')?THREE.TOUCH.PAN:THREE.TOUCH.ROTATE;stage.dataset.tool=tool;
 $('hint').textContent=tool==='move'?'拖曳家具移動 · 空白拖曳視角 · Esc 取消':tool==='pan'||currentView==='top'?'拖曳平移 · 滾輪／雙指縮放':'點選構件 · 拖曳旋轉 · 右鍵平移 · 滾輪縮放';
}
function chooseTool(t){if(!modeReady||currentView==='walk'||(t==='move'&&(!editor?.active||editor.comparing)))return;tool=t;syncTool();}
for(const [id,t] of [['selectTool','select'],['moveTool','move'],['panTool','pan']])$(id).addEventListener('click',()=>chooseTool(t));
function changeMode(edit){if(!modeReady)return;if(currentView==='walk')setView(priorView);editor.setActive(edit);document.querySelector('.panel').scrollTop=0;tool='select';syncTool();$('browseMode').setAttribute('aria-pressed',String(!edit));$('walkToggle').setAttribute('aria-pressed','false');}
$('browseMode').addEventListener('click',()=>changeMode(false));$('designToggle').addEventListener('click',()=>changeMode(true));
function drawSelection(){const box=$('selectionBox');if(!selectedObject||currentView==='walk'||editor?.comparing||!visibleTree(selectedObject)){box.hidden=true;return;}
 const b=editor?.dragging?new THREE.Box3().setFromObject(selectedObject):selectionBounds;if(!b){box.hidden=true;return;}if(editor?.dragging){pinPoint=b.getCenter(new THREE.Vector3());pinPoint.y=b.max.y+.1;}const pts=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z])pts.push(new THREE.Vector3(x,y,z).project(camera));
 if(pts.some(p=>p.z>1||p.z< -1)){box.hidden=true;return;}const x1=Math.min(...pts.map(p=>p.x)),x2=Math.max(...pts.map(p=>p.x)),y1=Math.min(...pts.map(p=>p.y)),y2=Math.max(...pts.map(p=>p.y));if(x2< -1||x1>1||y2< -1||y1>1){box.hidden=true;return;}box.hidden=false;box.style.left=(x1+1)*w/2+'px';box.style.top=(1-y2)*h/2+'px';box.style.width=(x2-x1)*w/2+'px';box.style.height=(y2-y1)*h/2+'px';
}
function finishTransition(){if(!cameraTransition)return;const {to}=cameraTransition;camera.position.copy(to.position);camera.quaternion.copy(to.quaternion);camera.zoom=to.zoom;camera.updateProjectionMatrix();cameraTransition=null;controls?.update();}
function installPicking(){
 const canvas=renderer.domElement,ray=new THREE.Raycaster();canvas.addEventListener('pointerdown',finishTransition,true);canvas.addEventListener('wheel',finishTransition,true);let down=null,multiple=false,drag=null;
 const rayAt=e=>{const rect=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);return ray;};
 const floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);
 canvas.addEventListener('pointerdown',e=>{
 if(tool!=='move'||!editor?.active||editor.comparing||currentView==='walk'||e.button!==0||!e.isPrimary)return;
 const hits=rayAt(e).intersectObject(model,true).filter(v=>visibleTree(v.object));let node=hits[0]?.object;
 while(node&&node!==model&&!furniture.includes(node))node=node.parent;
 if(!furniture.includes(node))return;const p=ray.ray.intersectPlane(floor,new THREE.Vector3());if(!p||!editor.dragStart(node))return;
 drag={id:e.pointerId,point:p,x:e.clientX,y:e.clientY};controls.enabled=false;canvas.setPointerCapture(e.pointerId);e.stopImmediatePropagation();e.preventDefault();},true);
 canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const p=rayAt(e).ray.intersectPlane(floor,new THREE.Vector3());if(p&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4){motionUntil=performance.now()+160;editor.dragMove(p.x-drag.point.x,p.z-drag.point.z);}e.stopImmediatePropagation();e.preventDefault();},true);
 const endDrag=e=>{if(!drag||drag.id!==e.pointerId)return;editor.dragEnd(e.type==='pointercancel');drag=null;if(controls)controls.enabled=true;e.stopImmediatePropagation();};
 for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,endDrag,true);
 canvas.addEventListener('pointerdown',e=>{if(down){multiple=true;return;}if(e.button===0){down=[e.clientX,e.clientY,e.pointerId];multiple=false;}});
 canvas.addEventListener('pointercancel',()=>{down=null;multiple=false;});
 canvas.addEventListener('pointerup',e=>{
  if(!down||e.pointerId!==down[2])return;const d=down;down=null;if(tool==='pan'||multiple||Math.hypot(e.clientX-d[0],e.clientY-d[1])>7||!modeReady||currentView==='walk')return;
  const rect=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);
  const hits=ray.intersectObject(model,true).filter(v=>visibleTree(v.object));
  if(!hits.length){clearSelection();return;}
  let node=hits[0].object;
  while(node&&node!==model){if(objects.includes(node)){selectObject(node);return;}node=node.parent;}
  clearSelection();
 });
}
let nav,ceiling,walkDoorMeshes=[],walkPos={x:1.6,z:-1.05},yaw=0,pitch=-.045,walkLast=0,priorView='iso',priorVisibility={},walkKeys=new Set(),route=[],tourActive=false,tourIndex=0,tourWait=0,routeIndex=-1,tourUpdating=false,lookDrag=null,walkMoved=false,blocked=false;
const WALK_HEIGHT=1.60,walkButton=$('walkToggle');
function buildNavigation(){
 model.updateMatrixWorld(true);const boxes=[];walkDoorMeshes=[];
 const add=o=>{const b=new THREE.Box3().setFromObject(o);if(!b.isEmpty()&&b.max.y>.12&&b.min.y<1.80)boxes.push({minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z,name:o.name});};
 furniture.forEach(add);model.traverse(o=>{if(!o.isMesh)return;
 if(/(?:wall|meeting_(?:north|west|east)|column|shaft_(?:north|west))/i.test(o.name))add(o);
 if(/D0[12].*(?:leaf|handle)/i.test(o.name))walkDoorMeshes.push(o);
 if(/D0[12].*jamb/i.test(o.name))add(o);
 if(/W02.*(?:glass|pane)/i.test(o.name))add(o);
 });
 nav=new WalkNav(boxes);stage.dataset.collisionBoxes=String(boxes.length);
}
function prepareWalk(){buildNavigation();
 ceiling=new THREE.Mesh(new THREE.PlaneGeometry(12,9),new THREE.MeshStandardMaterial({color:0xe9e8e3,roughness:.9,side:THREE.DoubleSide}));ceiling.name='walk_ceiling';ceiling.rotation.x=Math.PI/2;ceiling.position.set(6,2.843,-4.5);ceiling.visible=false;ceiling.receiveShadow=true;scene.add(ceiling);
 $('tourStops').innerHTML=stops.map((r,i)=>'<button data-stop="'+i+'" aria-pressed="false">'+r.name+'</button>').join('');
 document.querySelectorAll('[data-stop]').forEach(b=>b.addEventListener('click',()=>routeTo(Number(b.dataset.stop),false)));
}
function updateWalkCamera(){camera.position.set(walkPos.x,WALK_HEIGHT,walkPos.z);camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0);camera.updateMatrixWorld(true);}
function markStop(i){document.querySelectorAll('[data-stop]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.stop)===i)));if(i>=0){tourUpdating=true;selectRoom(rooms.find(r=>r.id===stops[i].id));tourUpdating=false;pinPoint=null;$('pin').hidden=true;}}
function faceStop(r){yaw=Math.atan2(walkPos.x-r.lookX,walkPos.z-r.lookZ);pitch=-.045;updateWalkCamera();}
function resetWalk(){cancelTour();const p=nav.point(nav.nearest(stops[0].x,stops[0].z));walkPos=p;faceStop(stops[0]);markStop(0);$('walkMessage').textContent='自由漫遊';}
function enterWalk(){
 finishTransition();if(!modeReady||!nav||currentView==='walk')return;
 if(editor?.active)editor.setActive(false);if(editor?.comparing)editor.compare(false);buildNavigation();
 priorView=currentView;priorVisibility={cutaway:$('cutaway').checked,lights:$('lights').checked,furniture:$('furniture').checked};
 controls?.dispose();controls=null;currentView='walk';rotation=false;$('rotate').setAttribute('aria-pressed','false');clearSelection();
 camera=new THREE.PerspectiveCamera(68,w/h,.045,100);
 for(const id of ['cutaway','lights','furniture']){$(id).checked=id!=='cutaway';$(id).disabled=true;}
 applyVisibility();walkDoorMeshes.forEach(o=>o.visible=false);ceiling.visible=true;if(renderer.software){renderer.setPixelRatio(.72);renderer.setSize(w,h);}renderer.invalidate?.();
 $('browseMode').setAttribute('aria-pressed','false');$('designToggle').setAttribute('aria-pressed','false');$('objectSelect').disabled=true;document.querySelectorAll('[data-object]').forEach(b=>b.disabled=true);walkButton.textContent='室內漫遊';walkButton.setAttribute('aria-pressed','true');$('walkHud').hidden=false;$('walkGuide').hidden=false;
 stage.dataset.view='walk';document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view==='walk')));
 $('hint').textContent='拖曳轉頭 · WASD 移動 · 方向鍵轉向／前後 · 亦可使用畫面按鈕';
 resetWalk();walkLast=0;viewport.focus({preventScroll:true});stage.scrollIntoView({block:'nearest',behavior:'smooth'});
}
function leaveWalk(){cancelTour();walkKeys.clear();lookDrag=null;
 currentView=priorView;for(const id of ['cutaway','lights','furniture']){$(id).checked=priorVisibility[id];$(id).disabled=false;}
 walkDoorMeshes.forEach(o=>o.visible=true);ceiling.visible=false;if(renderer.software){renderer.setPixelRatio(.76);renderer.setSize(w,h);}applyVisibility();
 $('browseMode').setAttribute('aria-pressed','true');$('objectSelect').disabled=false;document.querySelectorAll('[data-object]').forEach(b=>b.disabled=false);walkButton.textContent='室內漫遊';walkButton.setAttribute('aria-pressed','false');$('walkHud').hidden=true;$('walkGuide').hidden=true;clearSelection();renderer.invalidate?.();
}
function cancelTour(){route=[];tourActive=false;routeIndex=-1;tourWait=0;$('tourToggle').setAttribute('aria-pressed','false');$('tourToggle').textContent='自動導覽';}
function routeTo(i,automatic){if(currentView!=='walk')return;const r=stops[i],path=nav.path(walkPos,r);if(!path){cancelTour();$('walkMessage').textContent='此處暫無可行走導覽路徑';return;}
 if(!automatic)cancelTour();routeIndex=i;route=path;tourWait=0;markStop(i);$('walkMessage').textContent='前往 '+r.name;if(!route.length)arrive();}
function arrive(){const i=routeIndex;if(i<0)return;faceStop(stops[i]);$('walkMessage').textContent='已抵達 '+stops[i].name;routeIndex=-1;if(tourActive)tourWait=2.4;}
function startTour(){if(tourActive||routeIndex>=0){cancelTour();$('walkMessage').textContent='自由漫遊';return;}tourActive=true;tourIndex=0;$('tourToggle').setAttribute('aria-pressed','true');$('tourToggle').textContent='停止導覽';routeTo(0,true);}
function manual(){if(tourActive||routeIndex>=0){cancelTour();$('walkMessage').textContent='自由漫遊';}}
function currentZone(){const {x,z}=walkPos;if(z>-2.6&&x>3.6&&x<8.5)return '會議室';if(z>-2.7&&x>=8.6&&x<10.55)return '茶水區';if(z>-2.7&&x<3.5)return '接待交流區';if(x>10.55&&z>-4.5)return '收納區';if(z<-4.9)return '設計工作區';return '主要通道';}
function drawMap(){const c=$('miniMap'),ctx=c.getContext('2d');ctx.fillStyle='#f7f6f2';ctx.fillRect(0,0,180,135);ctx.fillStyle='#c3bfb6';for(const b of nav.boxes)ctx.fillRect(b.minX*15,(9+b.minZ)*15,(b.maxX-b.minX)*15,(b.maxZ-b.minZ)*15);ctx.strokeStyle='#4f4a42';ctx.strokeRect(.5,.5,179,134);
 if(route.length){ctx.strokeStyle='#886139';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(walkPos.x*15,(9+walkPos.z)*15);for(const p of route)ctx.lineTo(p.x*15,(9+p.z)*15);ctx.stroke();}
 ctx.fillStyle='#9b602c';ctx.beginPath();ctx.arc(walkPos.x*15,(9+walkPos.z)*15,4,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#9b602c';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(walkPos.x*15,(9+walkPos.z)*15);ctx.lineTo((walkPos.x-Math.sin(yaw)*.8)*15,(9+walkPos.z-Math.cos(yaw)*.8)*15);ctx.stroke();}
function walkTick(now){const dt=walkLast?Math.min(.15,(now-walkLast)/1000):0;walkLast=now;
 let f=Number(walkKeys.has('forward'))-Number(walkKeys.has('back')),side=Number(walkKeys.has('right'))-Number(walkKeys.has('left')),turn=Number(walkKeys.has('turnLeft'))-Number(walkKeys.has('turnRight'));
 if(f||side||turn){manual();yaw+=turn*dt*1.65;const len=Math.max(1,Math.hypot(f,side)),v=1.45*dt/len,dx=(-Math.sin(yaw)*f+Math.cos(yaw)*side)*v,dz=(-Math.cos(yaw)*f-Math.sin(yaw)*side)*v;const prev=walkPos;walkPos=nav.move(walkPos,dx,dz);blocked=Math.hypot(dx,dz)>.005&&Math.hypot(walkPos.x-prev.x,walkPos.z-prev.z)<Math.hypot(dx,dz)*.35;$('walkMessage').textContent=blocked?'前方有障礙物':'自由漫遊';}
 else if(route.length){const p=route[0],dx=p.x-walkPos.x,dz=p.z-walkPos.z,d=Math.hypot(dx,dz);if(d<.025){walkPos=p;route.shift();if(!route.length)arrive();}else{const targetYaw=Math.atan2(-dx,-dz),diff=Math.atan2(Math.sin(targetYaw-yaw),Math.cos(targetYaw-yaw));yaw+=Math.max(-dt*2.5,Math.min(dt*2.5,diff));const q=Math.min(d,1.15*dt);if(Math.abs(diff)<.55){const target={x:walkPos.x+dx/d*q,z:walkPos.z+dz/d*q};if(nav.segment(walkPos,target))walkPos=target;else{cancelTour();$('walkMessage').textContent='路徑受阻，已暫停';}}pitch=-.045;}}
 else if(tourActive&&tourWait>0){tourWait-=dt;if(tourWait<=0){tourIndex++;if(tourIndex>=stops.length){cancelTour();$('walkMessage').textContent='六區導覽完成';}else routeTo(tourIndex,true);}}
 updateWalkCamera();$('walkLocation').textContent=currentZone();stage.dataset.walkPosition=walkPos.x.toFixed(3)+','+walkPos.z.toFixed(3);stage.dataset.walkTour=String(tourActive);drawMap();}
const keymap={w:'forward',s:'back',a:'left',d:'right',arrowup:'forward',arrowdown:'back',arrowleft:'turnLeft',arrowright:'turnRight'};
window.addEventListener('keydown',e=>{if(currentView!=='walk'||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;const k=keymap[e.key.toLowerCase()];if(k){e.preventDefault();walkKeys.add(k);}if(e.key==='Escape'){setView(priorView);}});
window.addEventListener('keyup',e=>{const k=keymap[e.key.toLowerCase()];if(k)walkKeys.delete(k);});window.addEventListener('blur',()=>walkKeys.clear());
document.querySelectorAll('[data-walk]').forEach(b=>{const k=b.dataset.walk;b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);walkKeys.add(k);b.classList.add('active');});for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,()=>{walkKeys.delete(k);b.classList.remove('active');});b.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();walkKeys.add(k);}});b.addEventListener('keyup',()=>walkKeys.delete(k));});
viewport.addEventListener('pointerdown',e=>{if(currentView!=='walk'||e.button!==0)return;lookDrag={id:e.pointerId,x:e.clientX,y:e.clientY};viewport.setPointerCapture(e.pointerId);});
viewport.addEventListener('pointermove',e=>{if(currentView!=='walk'||!lookDrag||lookDrag.id!==e.pointerId)return;const dx=e.clientX-lookDrag.x,dy=e.clientY-lookDrag.y;if(dx||dy){manual();yaw-=dx*.005;pitch=Math.max(-1.05,Math.min(1.05,pitch-dy*.005));lookDrag.x=e.clientX;lookDrag.y=e.clientY;}});
for(const type of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(type,()=>lookDrag=null);
walkButton.addEventListener('click',()=>{if(currentView!=='walk')enterWalk();});$('tourToggle').addEventListener('click',startTour);$('walkReset').addEventListener('click',resetWalk);
let lastRenderKey='';function animate(now){if(!modeReady)return;requestAnimationFrame(animate);if(currentView==='walk'){walkTick(now);$('orientation').querySelector('.needle').style.transform='rotate('+(yaw*180/Math.PI)+'deg)';}else{if(cameraTransition){const {from,to,start,duration}=cameraTransition,t=Math.min(1,(now-start)/duration),ease=t*t*(3-2*t);camera.position.lerpVectors(from.position,to.position,ease);camera.quaternion.slerpQuaternions(from.quaternion,to.quaternion,ease);camera.zoom=THREE.MathUtils.lerp(from.zoom,to.zoom,ease);camera.updateProjectionMatrix();if(t>=1)finishTransition();}else controls.update();camera.updateMatrixWorld(true);const p=controls.target.clone().project(camera),n=controls.target.clone().add(new THREE.Vector3(0,0,-1)).project(camera);$('orientation').querySelector('.needle').style.transform='rotate('+(Math.atan2((n.x-p.x)*w,(n.y-p.y)*h)*180/Math.PI)+'deg)';}updatePin();drawSelection();renderer.moving=currentView==='walk'&&(walkKeys.size>0||route.length>0||lookDrag)||performance.now()<motionUntil;renderer.render(scene,camera);}
document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>{if(!modeReady)return;rotation=false;$('rotate').setAttribute('aria-pressed','false');if(btn.dataset.view!==currentView)setView(btn.dataset.view);}));
$('zoomIn').addEventListener('click',()=>zoom(1.2));$('zoomOut').addEventListener('click',()=>zoom(1/1.2));$('reset').addEventListener('click',()=>{rotation=false;$('rotate').setAttribute('aria-pressed','false');setView(currentView);});
$('rotate').addEventListener('click',()=>{if(!modeReady||currentView==='walk'||!controls)return;if(currentView==='top')setView('iso');rotation=!rotation;controls.autoRotate=rotation;$('rotate').setAttribute('aria-pressed',rotation);});
['cutaway','lights','furniture'].forEach(id=>$(id).addEventListener('change',applyVisibility));
const full=$('full');full.addEventListener('click',async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();}else if(document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();}else{document.body.classList.toggle('expanded');}}catch{document.body.classList.toggle('expanded');}});
$('exitFull').addEventListener('click',()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});document.body.classList.remove('expanded');});
document.addEventListener('fullscreenchange',()=>{full.setAttribute('aria-pressed',!!document.fullscreenElement);resize();});
viewport.addEventListener('keydown',e=>{if(!modeReady||currentView==='walk')return;if(e.key==='Escape'){clearSelection();chooseTool('select');e.preventDefault();return;}if(e.key==='+'||e.key==='='){zoom(1.2);e.preventDefault();}if(e.key==='-'){zoom(1/1.2);e.preventDefault();}if(e.key==='0'){setView(currentView);e.preventDefault();}});
window.addEventListener('keydown',e=>{if(!modeReady||!editor?.active||editor.comparing||['INPUT','SELECT','TEXTAREA','BUTTON'].includes(e.target.tagName))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?editor.redoLast():editor.undo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();editor.redoLast();}else if(e.key==='Escape'){clearSelection();chooseTool('select');}else if(tool==='move'&&editor.selected&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const d={ArrowUp:[0,-.1,0],ArrowDown:[0,.1,0],ArrowLeft:[-.1,0,0],ArrowRight:[.1,0,0]};editor.move(...d[e.key]);}});
new ResizeObserver(resize).observe(viewport);initRoomList();clearSelection();start();
