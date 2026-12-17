// Coordinates in metres. Navigation is intentionally conservative: a 44 cm body
// diameter and axis-aligned collision bounds from reconstructed geometry.
export class WalkNav {
 constructor(boxes,{radius=.22,step=.15}={}){this.boxes=boxes;this.radius=radius;this.step=step;this.nx=Math.floor(12/step)+1;this.nz=Math.floor(9/step)+1;this.grid=new Uint8Array(this.nx*this.nz);for(let j=0;j<this.nz;j++)for(let i=0;i<this.nx;i++)this.grid[j*this.nx+i]=this.free(i*step,-j*step)?1:0;}
 free(x,z){const r=this.radius;if(x<r||x>12-r||z>-r||z< -9+r)return false;return !this.boxes.some(b=>{const dx=Math.max(b.minX-x,0,x-b.maxX),dz=Math.max(b.minZ-z,0,z-b.maxZ);return dx*dx+dz*dz<r*r;});}
 move(p,dx,dz){let x=p.x,z=p.z;const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.055));for(let i=0;i<n;i++){if(this.free(x+dx/n,z))x+=dx/n;if(this.free(x,z+dz/n))z+=dz/n;}return {x,z};}
 nearest(x,z){let best=-1,dist=Infinity;for(let i=0;i<this.grid.length;i++){if(!this.grid[i])continue;const p=this.point(i),d=(p.x-x)**2+(p.z-z)**2;if(d<dist){dist=d;best=i;}}return best;}
 point(i){return {x:(i%this.nx)*this.step,z:-Math.floor(i/this.nx)*this.step};}
 segment(a,b){const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.035);for(let i=0;i<=n;i++){const t=n?i/n:0;if(!this.free(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t))return false;}return true;}
 path(start,end){const s=this.nearest(start.x,start.z),e=this.nearest(end.x,end.z);if(s<0||e<0)return null;const prev=new Int32Array(this.grid.length).fill(-1),queue=[s];prev[s]=s;
 for(let head=0;head<queue.length&&prev[e]===-1;head++){const k=queue[head],x=k%this.nx,z=Math.floor(k/this.nx);for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const nx=x+dx,nz=z+dz;if(nx<0||nx>=this.nx||nz<0||nz>=this.nz)continue;const l=nz*this.nx+nx;if(!this.grid[l]||prev[l]!==-1)continue;if(!this.segment(this.point(k),this.point(l)))continue;prev[l]=k;queue.push(l);}}
 if(prev[e]===-1)return null;let raw=[];for(let p=e;;p=prev[p]){raw.push(this.point(p));if(p===s)break;}raw.reverse();if(this.segment(start,raw[0]))raw.unshift(start);
 const out=[raw[0]];for(let i=0;i<raw.length-1;){let j=raw.length-1;while(j>i+1&&!this.segment(raw[i],raw[j]))j--;out.push(raw[j]);i=j;}return out.slice(1);}
}
export const stops=[
 {id:'A02',name:'接待交流區',x:1.6,z:-1.05,lookX:3,lookZ:-6.9},
 {id:'A06',name:'主要通道',x:5.9,z:-3.5,lookX:6,lookZ:-7},
 {id:'A01',name:'設計工作區',x:5.3,z:-6.6,lookX:8,lookZ:-6.9},
 {id:'A05',name:'收納區',x:11.05,z:-3.7,lookX:11.8,lookZ:-3.2},
 {id:'A04',name:'茶水區',x:9.6,z:-1.7,lookX:9.55,lookZ:-.3},
 {id:'A03',name:'會議室',x:4.15,z:-1.5,lookX:6,lookZ:-1.3}
];
