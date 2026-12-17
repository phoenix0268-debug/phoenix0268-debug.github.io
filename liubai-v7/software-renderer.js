import * as THREE from 'three';
// A true per-pixel depth buffer prevents intersecting objects and large floor
// triangles from covering nearer geometry in browsers with WebGL disabled.
export class SoftwareRenderer {
 constructor(){
  this.domElement=document.createElement('canvas');this.ctx=this.domElement.getContext('2d',{alpha:false});
  if(!this.ctx)throw Error('Canvas 2D unavailable');
  this.software=true;this.shadowMap={};this.cache=new WeakMap();this.dirty=true;this.lastKey='';
 }
 setPixelRatio(r){this.pixelRatio=Math.min(r,1)}
 setSize(w,h){this.cssW=w;this.cssH=h;this.allocate(false);}
 allocate(moving){
  const w=this.cssW,h=this.cssH;const scale=Math.min((this.pixelRatio||1)*(moving?.64:1),Math.sqrt((moving?180000:520000)/(w*h)));this.lowQuality=moving;
  this.w=Math.max(1,Math.round(w*scale));this.h=Math.max(1,Math.round(h*scale));this.domElement.width=this.w;this.domElement.height=this.h;
  this.image=this.ctx.createImageData(this.w,this.h);this.pixels=new Uint32Array(this.image.data.buffer);this.depth=new Float32Array(this.w*this.h);this.dirty=true;
 }
 invalidate(){this.dirty=true}
 pack(color){let c=color.clone().convertLinearToSRGB();let f=x=>Math.max(0,Math.min(255,Math.round(x*255)));return (0xff000000|(f(c.b)<<16)|(f(c.g)<<8)|f(c.r))>>>0;}
 getMesh(o){
  let record=this.cache.get(o);if(record)return record;
  const p=o.geometry.attributes.position;if(!p)return null;
  const v=new Float32Array(p.count*3),point=new THREE.Vector3(),normal=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3();
  for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);v[i*3]=point.x;v[i*3+1]=point.y;v[i*3+2]=point.z;}
  const index=o.geometry.index?.array||Uint32Array.from({length:p.count},(_,i)=>i),colors=new Uint32Array(index.length/3),mat=Array.isArray(o.material)?o.material[0]:o.material;
  const light=new THREE.Vector3(-.6,1,-.4).normalize(),light2=new THREE.Vector3(.7,.6,.8).normalize(),base=mat?.color||new THREE.Color(0xc9c9c3);let color=new THREE.Color();
  for(let i=0;i<index.length;i+=3){let k=index[i]*3,l=index[i+1]*3,m=index[i+2]*3;a.fromArray(v,k);b.fromArray(v,l);c.fromArray(v,m);ab.subVectors(b,a);ac.subVectors(c,a);normal.crossVectors(ab,ac).normalize();
   const intensity=.55+.48*Math.max(0,normal.dot(light))+.16*Math.max(0,normal.dot(light2));colors[i/3]=this.pack(color.copy(base).multiplyScalar(intensity));}
  record={vertices:v,index,colors,alpha:mat?.transparent?mat.opacity:1,p:new Float32Array(p.count*6),uv:o.geometry.attributes.uv,texture:mat?.map?.userData?.gray,N:mat?.map?.userData?.N};this.cache.set(o,record);return record;
 }
 triangle(ax,ay,az,bx,by,bz,cx,cy,cz,color,alpha=1,texture=null,N=0,ta=null,tb=null,tc=null){
  const w=this.w,h=this.h,zbuf=this.depth,pixels=this.pixels;
  const minx=Math.max(0,Math.floor(Math.min(ax,bx,cx))),maxx=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx))),miny=Math.max(0,Math.floor(Math.min(ay,by,cy))),maxy=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)));
  if(maxx<minx||maxy<miny)return;
  const e1x=bx-ax,e1y=by-ay,e2x=cx-ax,e2y=cy-ay,det=e1x*e2y-e1y*e2x;
  if(det>=-.015)return;
  const inv=1/det,dudx=e2y*inv,dudy=-e2x*inv,dvdx=-e1y*inv,dvdy=e1x*inv;
  const dzdu=bz-az,dzdv=cz-az,opaque=alpha>=.999;
  const r=color&255,g=(color>>>8)&255,b=(color>>>16)&255,mask=N-1,ortho=texture&&ta[3]===tb[3]&&tb[3]===tc[3],du=texture?tb[4]-ta[4]:0,dv=texture?tc[4]-ta[4]:0,eu=texture?tb[5]-ta[5]:0,ev=texture?tc[5]-ta[5]:0;
  for(let y=miny;y<=maxy;y++){
   let u=((minx+.5-ax)*e2y-(y+.5-ay)*e2x)*inv,v=(e1x*(y+.5-ay)-e1y*(minx+.5-ax))*inv;let idx=y*w+minx;
   for(let x=minx;x<=maxx;x++,idx++,u+=dudx,v+=dvdx){
    if(u<-.0001||v<-.0001||u+v>1.0001)continue;
    let z=az+u*dzdu+v*dzdv;if(z>=zbuf[idx]||z< -1||z>1)continue;
    if(opaque){zbuf[idx]=z;if(texture){let U,V;if(ortho){U=ta[4]+u*du+v*dv;V=ta[5]+u*eu+v*ev;}else{const a=1-u-v,rec=a/ta[3]+u/tb[3]+v/tc[3];U=(a*ta[4]/ta[3]+u*tb[4]/tb[3]+v*tc[4]/tc[3])/rec;V=(a*ta[5]/ta[3]+u*tb[5]/tb[3]+v*tc[5]/tc[3])/rec;}const t=texture[(Math.floor(V*N)&mask)*N+(Math.floor(U*N)&mask)]/255;pixels[idx]=(0xff000000|(Math.round(b*t)<<16)|(Math.round(g*t)<<8)|Math.round(r*t))>>>0;}else pixels[idx]=color;}
    else{let old=pixels[idx],ir=Math.round((old&255)*(1-alpha)+r*alpha),ig=Math.round(((old>>>8)&255)*(1-alpha)+g*alpha),ib=Math.round(((old>>>16)&255)*(1-alpha)+b*alpha);pixels[idx]=(0xff000000|(ib<<16)|(ig<<8)|ir)>>>0;}
   }
  }
 }
 render(scene,camera){
  if(!this.w||!this.h)return;const moving=!!this.moving;if(moving!==this.lowQuality)this.allocate(moving);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  const vp=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),m=vp.elements,key=m.map(n=>n.toFixed(5)).join(',');
  if(!this.dirty&&key===this.lastKey)return;
  const now=performance.now();if(this.lastDraw&&now-this.lastDraw<(moving?24:12))return;this.lastDraw=now;this.dirty=false;this.lastKey=key;
  const w=this.w,h=this.h,hw=w/2,hh=h/2,transparent=[];
  this.pixels.fill(0xffe0e5e9);this.depth.fill(Infinity);
  scene.traverseVisible(o=>{
   if(!o.isMesh||o.name==='software_skip_ground')return;const g=this.getMesh(o);if(!g)return;const {vertices:v,index:p,colors,alpha,p:screen,uv,texture,N}=g;
   // Store homogeneous coordinates, clip against the near plane before perspective division.
   for(let i=0,j=0;i<v.length;i+=3,j+=6){const x=v[i],y=v[i+1],z=v[i+2];screen[j]=m[0]*x+m[4]*y+m[8]*z+m[12];screen[j+1]=m[1]*x+m[5]*y+m[9]*z+m[13];screen[j+2]=m[2]*x+m[6]*y+m[10]*z+m[14];screen[j+3]=m[3]*x+m[7]*y+m[11]*z+m[15];screen[j+4]=uv?uv.getX(i/3):0;screen[j+5]=uv?uv.getY(i/3):0;}
   const project=q=>[hw+hw*q[0]/q[3],hh-hh*q[1]/q[3],q[2]/q[3]];
   const emit=(u,v,t,col)=>{const [ax,ay,az]=project(u),[bx,by,bz]=project(v),[cx,cy,cz]=project(t);
    if(Math.max(ax,bx,cx)<0||Math.min(ax,bx,cx)>w||Math.max(ay,by,cy)<0||Math.min(ay,by,cy)>h)return;
    if(alpha>=.999)this.triangle(ax,ay,az,bx,by,bz,cx,cy,cz,col,1,texture,N,u,v,t);else transparent.push([ax,ay,az,bx,by,bz,cx,cy,cz,col,alpha]);};
   for(let i=0;i<p.length;i+=3){const a=p[i]*6,b=p[i+1]*6,c=p[i+2]*6,poly=[screen.subarray(a,a+6),screen.subarray(b,b+6),screen.subarray(c,c+6)],d=poly.map(q=>q[2]+q[3]);if(d.every(n=>n<0))continue;
    if(d.every(n=>n>=0)){emit(...poly,colors[i/3]);continue;}
    const clipped=[];for(let j=0;j<3;j++){const k=(j+1)%3,u=poly[j],v=poly[k],du=d[j],dv=d[k];if(du>=0)clipped.push(u);if((du>=0)!==(dv>=0)){const t=du/(du-dv);clipped.push(Array.from(u,(n,l)=>n+(v[l]-n)*t));}}
    for(let j=1;j+1<clipped.length;j++)emit(clipped[0],clipped[j],clipped[j+1],colors[i/3]);
   }
  });
  transparent.sort((a,b)=>(b[2]+b[5]+b[8])-(a[2]+a[5]+a[8]));
  for(const f of transparent)this.triangle(...f);this.ctx.putImageData(this.image,0,0);
 }
}
