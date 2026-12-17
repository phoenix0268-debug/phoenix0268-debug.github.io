import * as THREE from 'three';
import {textureKind,materialTexture,addUV} from './material-textures.js';
const palettes={
 original:{name:'原始設計',samples:['#e5e1d1','#9c9b94','#c6a17a','#62696a'],colors:{}},
 light:{name:'米白 × 淺橡木',samples:['#f0eee6','#dfdcd3','#d9bd92','#b5afa3'],colors:{'Ivory wall edge':'#f5f1e8','Warm white paint':'#f2efe8','Soft warm gray plaster':'#e5e0d7','F01 warm gray microcement':'#d4d0c6','F02 taupe carpet':'#bcb4a3','F03 muted sage anti-slip resin':'#9eafa2','Light natural oak':'#d8ba8d','Oak cabinetry':'#caaa7c','Charcoal textile':'#c6c1b5','Sand meeting chair':'#dbd2bf','Linen sand upholstery':'#e9ddc6','Graphite metal':'#5c5b55'}},
 dark:{name:'胡桃木 × 炭灰',samples:['#d0cbc1','#686965','#714c37','#303337'],colors:{'Ivory wall edge':'#e6e1d9','Warm white paint':'#d0cbc1','Soft warm gray plaster':'#b4afa5','F01 warm gray microcement':'#777872','F02 taupe carpet':'#524a44','F03 muted sage anti-slip resin':'#5c756d','Light natural oak':'#80593e','Oak cabinetry':'#70513c','Charcoal textile':'#45474b','Sand meeting chair':'#565a58','Linen sand upholstery':'#77756c','Graphite metal':'#343437'}}
};
const surfaces=[['自然橡木','#c9a779'],['深胡桃色','#795139'],['暖白色','#eee9dc'],['炭灰色','#454747'],['鼠尾草綠','#84958a'],['沙岩色','#bb9e7f']];
const finishes={matte:.90,satin:.48,gloss:.18};
const primary=/^(Light natural oak|Oak cabinetry|Charcoal textile|Sand meeting chair|Linen sand upholstery)$/;
const key='kh-design-liubai-step06-v1', initial=()=>({scheme:'original',edits:{}}),copy=o=>JSON.parse(JSON.stringify(o));
export function collisionAllowed(before,after,obstacles){
 const excess=b=>Math.max(0,-b.min.x)+Math.max(0,b.max.x-12)+Math.max(0,b.max.z)+Math.max(0,-9-b.min.z);
 if(excess(after)>excess(before)+.00001)return false;
 const overlap=(a,b)=>Math.max(0,Math.min(a.max.x,b.max.x)-Math.max(a.min.x,b.min.x))*Math.max(0,Math.min(a.max.z,b.max.z)-Math.max(a.min.z,b.min.z))*Math.max(0,Math.min(a.max.y,b.max.y)-Math.max(a.min.y,b.min.y));
 return !obstacles.some(b=>overlap(after,b)>overlap(before,b)+.00001);
}
export class DesignEditor{
 constructor({model,furniture,renderer,stage,restore,choose,refresh,staticBoxes,getView,activateView}){
  Object.assign(this,{model,furniture,renderer,stage,restore,choose,refresh,staticBoxes,getView,activateView});
  this.$=id=>document.getElementById(id);this.active=false;this.comparing=false;this.selected=null;this.history=[];this.redo=[];this.state=initial();this.base=new Map();this.materials=[];this.meshOwner=new Map();
  for(const o of furniture){this.base.set(o.name,{position:o.position.clone(),quaternion:o.quaternion.clone(),object:o});o.traverse(m=>{if(m.isMesh)this.meshOwner.set(m,o.name);});}
  model.traverse(m=>{if(!m.isMesh)return;const source=Array.isArray(m.material)?m.material:[m.material];if(!source.some(mat=>Object.values(palettes).some(p=>p.colors[mat.name])||primary.test(mat.name)))return;const cloned=source.map(mat=>mat.clone());const kind=textureKind(source[0].name);if(kind)addUV(m.geometry,kind);m.material=Array.isArray(m.material)?cloned:cloned[0];this.materials.push({mesh:m,materials:cloned,defaults:source.map(mat=>mat.color.clone()),roughness:source.map(mat=>mat.roughness),names:source.map(mat=>mat.name),owner:this.meshOwner.get(m)});});
  try{const s=JSON.parse(localStorage.getItem(key)||'null');if(s&&palettes[s.scheme]&&s.edits&&typeof s.edits==='object'){this.state.scheme=s.scheme;for(const [name,e] of Object.entries(s.edits)){if(this.base.has(name)&&Number.isFinite(e.x)&&Number.isFinite(e.z)&&Number.isFinite(e.angle)&&Math.abs(e.x)<=12&&Math.abs(e.z)<=9&&(!e.color||/^#[0-9a-f]{6}$/i.test(e.color)))this.state.edits[name]={x:e.x,z:e.z,angle:e.angle,color:e.color||null,finish:Object.hasOwn(finishes,e.finish)?e.finish:null,texture:['wood','stone','fabric','plain'].includes(e.texture)?e.texture:null};}}}catch{}
  if(renderer.software){this.$('surfaceFinish').closest('label')?.remove();this.$('surfaceFinish').hidden=true;document.querySelector('label[for=surfaceFinish]').hidden=true;}this.install();this.apply();this.update();this.setActive(false);
 }
 edit(name=this.selected?.name){return this.state.edits[name]||{x:0,z:0,angle:0,color:null,finish:null,texture:null};}
 transform(o,e){const b=this.base.get(o.name);o.position.copy(b.position).add(new THREE.Vector3(e.x,0,e.z));o.quaternion.copy(b.quaternion).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),e.angle*Math.PI/180));o.updateMatrixWorld(true);}
 apply(){this.restore();const visible=this.comparing?initial():this.state;for(const {object:o} of this.base.values())this.transform(o,visible.edits[o.name]||{x:0,z:0,angle:0});
  for(const r of this.materials)r.materials.forEach((m,i)=>{const e=r.owner?visible.edits[r.owner]:null,hex=primary.test(r.names[i])&&e?.color?e.color:palettes[visible.scheme].colors[r.names[i]];const kind=primary.test(r.names[i])&&e?.texture?e.texture:textureKind(r.names[i]);const map=kind&&kind!=='plain'?materialTexture(kind):null;if(m.map!==map){m.map=map;m.needsUpdate=true;}m.color.copy(r.defaults[i]);if(hex)m.color.set(hex);if(m.roughness!==undefined)m.roughness=primary.test(r.names[i])&&e?.finish?finishes[e.finish]:r.roughness[i];});
  this.model.traverse(m=>{if(m.isMesh)this.renderer.cache?.delete(m);});this.renderer.invalidate?.();
  this.stage.dataset.comparing=String(this.comparing);this.stage.dataset.scheme=visible.scheme;this.stage.dataset.edits=String(Object.keys(this.state.edits).length);
 }
 setActive(on){if(!on&&this.comparing)this.compare(false);if(on&&this.getView()==='walk')this.activateView('iso');this.active=on;this.restore();this.$('designPanel').hidden=!on;this.$('spaceOverview').hidden=false;this.$('browseMode').setAttribute('aria-pressed',String(!on&&this.getView()!=='walk'));
  this.$('designToggle').setAttribute('aria-pressed',String(on));this.$('designToggle').textContent='設計編輯';this.stage.dataset.design=String(on);if(on)this.message('選取家具後編輯屬性，或使用移動工具。');this.refresh();this.update();}
 select(o){this.selected=this.furniture.includes(o)?o:null;this.update();}
 message(t){this.$('designFeedback').textContent=t;}
 persist(){try{localStorage.setItem(key,JSON.stringify(this.state));this.$('designSaved').textContent='已儲存於此瀏覽器；不會覆蓋原始 GLB。';}catch{this.$('designSaved').textContent='瀏覽器無法儲存，可匯出方案資料。';}}
 commit(next,msg){if(this.comparing)this.compare(false);if(JSON.stringify(next)===JSON.stringify(this.state))return;this.redo=[];this.history.push(copy(this.state));if(this.history.length>80)this.history.shift();this.state=next;this.apply();this.persist();this.update();this.refresh();this.message(msg);}
 mutate(fn,msg){const next=copy(this.state);fn(next);this.commit(next,msg);}
 move(dx,dz,da){if(!this.selected)return;const e=this.edit();this.setTransform(e.x+dx,e.z+dz,e.angle+da);}
 setTransform(x,z,angle){if(!this.selected||!this.active||this.comparing||![x,z,angle].every(Number.isFinite))return;const o=this.selected,old=this.edit(),next={...old,x:Math.round(x*100)/100,z:Math.round(z*100)/100,angle:((Math.round(angle)%360)+360)%360};
 const before=new THREE.Box3().setFromObject(o);this.transform(o,next);const after=new THREE.Box3().setFromObject(o);this.transform(o,old);
 if(!collisionAllowed(before,after,[])){this.update();this.message('已到達空間邊界，請輸入其他位置。');return;}
 const overlaps=!collisionAllowed(before,after,[...this.staticBoxes(),...this.furniture.filter(f=>f!==o).map(f=>new THREE.Box3().setFromObject(f))]);
 this.mutate(s=>s.edits[o.name]=next,overlaps?'已修改位置；注意與其他構件重疊。':'已更新位置與旋轉。');}
 compare(on){this.comparing=on;this.apply();this.$('compareToggle').setAttribute('aria-pressed',String(on));this.$('compareToggle').textContent=on?'返回目前方案':'查看原始';this.$('compareLabel').textContent=on?'原始方案（唯讀）':'目前方案';this.$('designPanel').querySelectorAll('button,select,input').forEach(el=>{if(on){el.dataset.wasDisabled=String(el.disabled);el.disabled=true;}else if('wasDisabled' in el.dataset){el.disabled=el.dataset.wasDisabled==='true';delete el.dataset.wasDisabled;}});this.$('pin').hidden=on;this.refresh();this.update();}
 dragStart(o){if(!this.active||this.comparing)return false;this.choose(o);this.dragging={o,start:{...this.edit(o.name)},last:{...this.edit(o.name)},before:copy(this.state),bounds:new THREE.Box3().setFromObject(o)};return true;}
 dragMove(dx,dz){const d=this.dragging;if(!d)return;const o=d.o,old=d.last,target={...d.start,x:Math.round((d.start.x+dx)*20)/20,z:Math.round((d.start.z+dz)*20)/20};if(target.x===old.x&&target.z===old.z)return;
 this.transform(o,target);if(!collisionAllowed(d.bounds,new THREE.Box3().setFromObject(o),[])){this.transform(o,old);this.message('已到達空間邊界');return;}
 d.last=target;this.state.edits[o.name]={...target};o.traverse(m=>{if(m.isMesh)this.renderer.cache?.delete(m);});this.renderer.invalidate?.();this.update();}
 dragEnd(cancel=false){const d=this.dragging;if(!d)return;this.dragging=null;if(cancel){this.state=d.before;this.apply();this.update();this.refresh();return;}if(Math.hypot(d.start.x-d.last.x,d.start.z-d.last.z)>.00001){this.redo=[];this.history.push(d.before);this.persist();this.stage.dataset.edits=String(Object.keys(this.state.edits).length);this.update();this.refresh();this.message('家具已移動，可復原。');}}
 undo(){if(!this.history.length||this.comparing)return;this.redo.push(copy(this.state));this.state=this.history.pop();this.apply();this.persist();this.update();this.refresh();this.message('已復原上一個變更');}
 redoLast(){if(!this.redo.length||this.comparing)return;this.history.push(copy(this.state));this.state=this.redo.pop();this.apply();this.persist();this.update();this.refresh();this.message('已重做上一個變更');}
 setFinish(value){if(!this.selected||!this.active)return;const name=this.selected.name;this.mutate(s=>{s.edits[name]={...this.edit(name),finish:Object.hasOwn(finishes,value)?value:null};},'已更新表面光澤'+(this.renderer.software?'（相容模式僅呈現色彩）':''));}
 setSurface(color){if(!this.selected||!this.active)return;const name=this.selected.name;this.mutate(s=>{s.edits[name]={...this.edit(name),color};},color?'已更新家具主要表面色彩':'已恢復方案配色');}
 update(){if(!this.$('schemeList'))return;document.querySelectorAll('[data-scheme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scheme===this.state.scheme)));this.$('designUndo').disabled=!this.active||this.comparing||!this.history.length;this.$('designRedo').disabled=!this.active||this.comparing||!this.redo.length;
  const o=this.selected;this.$('designObject').value=o?.name||'';this.$('designProps').hidden=!o;this.$('editEmpty').hidden=!!o;if(!o)return;
  const e=this.edit();this.$('posX').value=Math.round(e.x*100);this.$('posZ').value=Math.round(e.z*100);this.$('posAngle').value=e.angle;this.$('designName').textContent=o.userData.category+' '+o.name.split('_')[0];this.$('surfaceFinish').value=e.finish||'original';this.$('materialType').value=e.texture||'original';this.$('designCoords').textContent='X '+(e.x*100).toFixed(0)+' cm · Z '+(e.z*100).toFixed(0)+' cm · '+e.angle+'°';
  const mat=this.materials.find(r=>r.owner===o.name&&r.names.some(n=>primary.test(n)));const index=mat?.names.findIndex(n=>primary.test(n));if(mat&&index>=0)this.$('surfaceColor').value='#'+mat.materials[index].color.getHexString();for(const id of ['materialType','surfaceColor','surfaceFinish','resetSurface'])this.$(id).disabled=this.comparing||!mat;document.querySelectorAll('[data-surface]').forEach(b=>b.disabled=this.comparing||!mat);
  document.querySelectorAll('[data-surface]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.surface===e.color)));
 }
 install(){const $=this.$;
  $('designToggle').disabled=false;$('compareToggle').disabled=false;$('compareToggle').addEventListener('click',()=>this.compare(!this.comparing));
  $('schemeList').innerHTML=Object.entries(palettes).map(([id,p])=>'<button class="scheme-option" data-scheme="'+id+'" aria-pressed="false">'+p.name+'<div class="scheme-samples" aria-hidden="true">'+p.samples.map(c=>'<span style="background:'+c+'"></span>').join('')+'</div></button>').join('');
  document.querySelectorAll('[data-scheme]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.scheme!==this.state.scheme)this.mutate(s=>s.scheme=b.dataset.scheme,'已切換 '+palettes[b.dataset.scheme].name);}));
  const select=$('designObject');for(const o of this.furniture){const opt=document.createElement('option');opt.value=o.name;opt.textContent=o.userData.category+' · '+o.name.split('_')[0];select.appendChild(opt);}
  select.addEventListener('change',()=>this.choose(this.furniture.find(o=>o.name===select.value)||null));
  const actions={north:[0,-.1,0],south:[0,.1,0],west:[-.1,0,0],east:[.1,0,0],ccw:[0,0,15],cw:[0,0,-15]};
  document.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>this.move(...actions[b.dataset.edit])));
  $('surfaceList').innerHTML=surfaces.map(([label,c])=>'<button class="surface-option" data-surface="'+c+'" aria-pressed="false"><span style="background:'+c+'"></span>'+label+'</button>').join('');
  document.querySelectorAll('[data-surface]').forEach(b=>b.addEventListener('click',()=>this.setSurface(b.dataset.surface)));$('surfaceColor').addEventListener('change',()=>this.setSurface($('surfaceColor').value));$('materialType').addEventListener('change',()=>{if(!this.selected)return;const name=this.selected.name,value=$('materialType').value;this.mutate(s=>{s.edits[name]={...this.edit(name),texture:value==='original'?null:value};},'已替換主要表面貼圖');});$('surfaceFinish').addEventListener('change',()=>this.setFinish($('surfaceFinish').value));$('resetSurface').addEventListener('click',()=>{if(!this.selected)return;const name=this.selected.name;this.mutate(s=>{s.edits[name]={...this.edit(name),color:null,finish:null,texture:null};},'已恢復方案材質');});
  $('designResetObject').addEventListener('click',()=>{if(this.selected){const o=this.selected,name=o.name,old=this.edit();const before=new THREE.Box3().setFromObject(o);this.transform(o,{x:0,z:0,angle:0});const after=new THREE.Box3().setFromObject(o);this.transform(o,old);const neighbors=this.furniture.filter(f=>f!==o).map(f=>new THREE.Box3().setFromObject(f));if(!collisionAllowed(before,after,[])){this.message('原位置已有其他家具；可先移開家具，或還原整體原始設計。');return;}this.mutate(s=>delete s.edits[name],'已恢復此件原始位置及方案配色');}});
  $('resetDesign').addEventListener('click',()=>this.commit(initial(),'已恢復原始設計，可復原此次操作。'));
  $('designUndo').addEventListener('click',()=>this.undo());$('designRedo').addEventListener('click',()=>this.redoLast());
  for(const id of ['posX','posZ','posAngle'])$(id).addEventListener('change',()=>{if(['posX','posZ','posAngle'].some(k=>$(k).value==='')){this.update();return;}this.setTransform(Number($('posX').value)/100,Number($('posZ').value)/100,Number($('posAngle').value));});
  $('exportDesign').addEventListener('click',()=>{const data={project:'留白之間',source:'W5 GLB reconstruction',unit:'m',scheme:this.state.scheme,schemeName:palettes[this.state.scheme].name,edits:this.state.edits};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='留白之間_設計方案.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);this.message('已匯出方案資料（不含 GLB 模型）。');});
 }
}
