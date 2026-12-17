import * as THREE from 'three';
// Procedurally authored, repeatable material samples. Neutral grayscale albedo
// multiplies the selected color; the source GLB has no UV coordinates.
const N=128, cache={};
function hash(x,y){let n=Math.imul(x+719,374761393)+Math.imul(y+371,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function sm(x){return x*x*(3-2*x);}
function noise(u,v,nx,ny){let x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y),a=sm(x-i),b=sm(y-j);const h=(x,y)=>hash((x%nx+nx)%nx,(y%ny+ny)%ny);return (h(i,j)*(1-a)+h(i+1,j)*a)*(1-b)+(h(i,j+1)*(1-a)+h(i+1,j+1)*a)*b;}
export function textureKind(name){if(/oak/i.test(name))return 'wood';if(/textile|chair|upholstery|carpet/i.test(name))return 'fabric';if(/microcement|plaster|resin/i.test(name))return 'stone';return null;}
export function materialTexture(kind){
 if(cache[kind])return cache[kind];const rgba=new Uint8Array(N*N*4),gray=new Uint8Array(N*N);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let u=x/N,v=y/N,t=0;
 if(kind==='wood'){const warp=.035*Math.sin(v*Math.PI*2)+.023*noise(u,v,3,2);const g=Math.sin((u+warp)*Math.PI*2*19+noise(u,v,9,3)*2.8);t=.83+.11*g+.09*noise(u,v,34,3)-.10*Math.pow(Math.max(0,g),12);}
 if(kind==='stone'){t=.82+.13*noise(u,v,4,4)+.08*noise(u,v,18,18)+.05*hash(x,y);}
 if(kind==='fabric'){const weave=.055*Math.sin(u*Math.PI*2*32)+.055*Math.sin(v*Math.PI*2*32);t=.85+weave+.09*hash(x,y);}
 const k=Math.min(255,Math.max(110,Math.round(t*255)));const i=y*N+x;gray[i]=k;rgba.set([k,k,k,255],i*4);}
 const tex=new THREE.DataTexture(rgba,N,N,THREE.RGBAFormat);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.colorSpace=THREE.SRGBColorSpace;tex.needsUpdate=true;tex.userData.gray=gray;tex.userData.N=N;cache[kind]=tex;return tex;
}
export function addUV(geometry,kind){
 if(geometry.attributes.uv)return;const p=geometry.attributes.position,n=geometry.attributes.normal,uv=new Float32Array(p.count*2),scale=kind==='wood'?1.7:kind==='fabric'?7:1.45;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.abs(n?.getX(i)||0),b=Math.abs(n?.getY(i)||0),c=Math.abs(n?.getZ(i)||0);let u,v;
 if(b>=a&&b>=c){u=x;v=z;}else if(a>=c){u=z;v=y;}else{u=x;v=y;}uv[i*2]=u*scale;uv[i*2+1]=v*scale;}
 geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
}
