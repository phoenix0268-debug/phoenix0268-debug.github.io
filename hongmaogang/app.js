const $=id=>document.getElementById(id),c=$('c'),music=$('music'),mobile=matchMedia('(pointer:coarse)').matches||innerWidth<800
let audioOn=true,active=false,automatic=false,elapsed=0,keys={},joy=[0,0],hintTimer
const url='https://phoenix0268-debug.github.io/hongmaogang/'
function hint(s){$('hint').textContent=s;clearTimeout(hintTimer);hintTimer=setTimeout(()=>$('hint').textContent='',5600)}
function audio(){
 $('mute').textContent=audioOn?'配樂開啟':'配樂關閉'
 $('sound').textContent=audioOn?'關閉配樂':'開啟配樂'
 if(!audioOn||!active||document.hidden)music.pause()
 else music.play().catch(e=>{if(e.name!='AbortError'){audioOn=false;audio();hint('請點「開啟配樂」重試')}})
}
music.volume=.67
$('sound').onclick=$('mute').onclick=()=>{audioOn=!audioOn;audio()}
$('share').onclick=$('qrOpen').onclick=()=>{
 $('title').textContent='分享紅毛港 1980'
 $('detail').innerHTML='<img src="qr.png" alt="紅毛港網站 QR Code"><a href="qr.png" download="Hongmaogang-QR.png">下載 QR Code</a><p style="overflow-wrap:anywhere;user-select:text">'+url+'</p><button id="copy">複製網址</button><p id="copied" role="status"></p>'
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('copied').textContent='已複製網址'}catch{$('copied').textContent='請長按上方網址複製'}}
 $('info').showModal()
}
$('close').onclick=()=>$('info').close()
$('help').onclick=()=>{
 $('title').textContent='漫遊指南'
 $('detail').innerHTML='<p>手機用左側搖桿移動，在畫面上拖曳轉向。電腦按 WASD 移動，拖曳轉頭，Q、E 升降。按 1–7 或選擇下方地點跳轉。</p><p>本作將不同街段濃縮為一段動線。建物外觀與距離含推估，鏡頭可穿越牆面，迷路時請點選「街屋」。</p><p>配樂《歷史建築的回聲》<br><a href="notes.pdf" target="_blank" rel="noopener">考證筆記與五輪修改紀錄（PDF）</a></p><button id="home">返回封面</button> '
 $('home').onclick=()=>{active=false;automatic=false;audio();$('hud').hidden=true;$('intro').hidden=false;$('info').close()}
 $('info').showModal()
}
function fail(e){console.error(e);$('intro').hidden=false;$('hud').hidden=true;active=false;audio();$('status').innerHTML='無法載入 3D 場景，請使用新版 Chrome、Safari 或 Edge，並開啟硬體加速。<br><button onclick="location.reload()">重新載入</button> <a href="notes.pdf">閱讀圖文版</a>'}
c.addEventListener('webglcontextlost',fail)


async function start(){
let gl=c.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true}),g=gl
if(!g)throw Error('請開啟 WebGL 2 硬體加速')
const result=await fetch('scene.bin')
if(!result.ok)throw Error('scene')
const arr=await new Response(result.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
let buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,arr,g.STATIC_DRAW)
for(let i=0;i<2;i++){g.enableVertexAttribArray(i);g.vertexAttribPointer(i,i?2:3,g.FLOAT,false,20,i*12)}
function prog(v,f){
 let p=g.createProgram()
 for(let [t,s] of [[35633,v],[35632,f]]){
 let q=g.createShader(t);g.shaderSource(q,'#version 300 es\nprecision highp float;precision highp int;\n'+s);g.compileShader(q);if(!g.getShaderParameter(q,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(q));g.attachShader(p,q)}
 g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));return p}
const sun=`const vec3 S=normalize(vec3(-.76,-.64,.74)),U=normalize(cross(S,vec3(0,0,1))),V=cross(U,S);
vec3 light(vec3 x){return vec3(dot(x,U)/78.,dot(x,V)/64.,-dot(x,S)/145.);}`
let shadow=prog(sun+`layout(location=0)in vec3 a;void main(){gl_Position=vec4(light(a),1.);}`,`void main(){}`)
let view=`uniform vec3 eye,F,R,B;uniform float time;uniform sampler2D noiseTex,atlas,dep,col,mirrorTex;uniform highp sampler2DShadow sh;
float N(vec2 p){return texture(noiseTex,p/256.).r;}
float fb(vec2 p){return .52*N(p)+.28*N(p*3.19)+.14*N(p*8.1)+.06*N(p*22.);}
vec3 fog=vec3(.89,.878,.80);
vec3 sky(vec3 dir){
float h=abs(dir.z);float l=max(0.,dot(S,dir));vec2 v=dir.xy/(h+.06);
float cloud=smoothstep(.46,.74,fb(v*3.+fb(v*11.)*1.4));
return mix(fog,mix(vec3(.32,.57,.768),vec3(.99,.966,.91),cloud*.84),smoothstep(.0,.78,pow(h,.69)))+vec3(1,.78,.55)*(.23*pow(l,7.)+1.8*pow(l,640.));}
float shade(vec3 p){
vec3 v=light(p)*.5+.5;if(any(greaterThan(abs(v.xy-.5),vec2(.498))))return 1.;
float k=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)k+=texture(sh,v+vec3(float(i)/3450.,float(j)/3450.,-.00006));return k/9.;}
`
let model=prog(`layout(location=0)in vec3 a;layout(location=1)in vec2 k;uniform vec3 eye,F,R,B;out vec3 w;flat out int m;out vec3 rgb;out vec2 uv;
void main(){w=a;m=int(k.y);int j=int(k.x);rgb=vec3(j>>16,(j>>8)&255,j&255)/255.;uv=(vec2((m-20)%4,(m-20)/4)+.005+.99*vec2(j%2,j/2))/vec2(4,16);
vec3 v=a-eye;float d=dot(v,F);gl_Position=vec4(dot(v,R),dot(v,B),1.0002*d-.16,d);}`,sun+view+`
in vec3 w,rgb;in vec2 uv;flat in int m;out vec4 o;uniform int refl;
void main(){
if(refl==1&&w.z< -1.34)discard;
vec3 norm=cross(dFdx(w),dFdy(w));vec3 n=normalize(norm+vec3(1e-18));vec3 d=normalize(w-eye);
float dist=length(w-eye);
vec2 p=abs(n.z)>.67?w.xy:vec2(abs(n.x)>.68?w.y:w.x,w.z);
float f=fb(p*1.5),h=N(p*107.),fine=fb(p*18.);
vec3 a=rgb;
float amp=.66;float gloss=0.;
if(m>=20){a=texture(atlas,uv).rgb;amp=.32;}
if(m==1){
vec2 q=p*vec2(4.2,12.);q.x+=.5*mod(floor(q.y),2.);
float u=N(floor(q)*3.14);vec2 e=abs(fract(q)-.5);
a=mix(a*(.78+.4*u),vec3(.68,.62,.53),.73*smoothstep(.425,.485,max(e.x,e.y*.995)));}
if(m==2){a*=.75+.48*fb(vec2(p.x*75.,p.y*3.+p.x));}
if(m==3){vec2 q=p*vec2(6.,3.6);a*=.76+.15*cos(q.x*6.283)+.31*N(floor(q))+.12*fract(q.y);gloss=.05;}
if(m==4)gloss=.47;
if(m==7&&N(w.xy*19.+w.z*9.)<.32)discard;
if(m==7){amp=.95;a*=.8+.4*f;}
float water=0.;
if(m==5){
float v=fb(w.xy*.62+f*.68);
a*=.86+.23*f+.08*(h-.5);
float joint=min(abs(fract(w.x/4.6)-.5),abs(fract(w.y/3.7)-.5));
a*=.72+.28*smoothstep(.0,.004,joint);
water=smoothstep(.636,.658,v+.055*fine)*smoothstep(.05,.9,-w.y);
a*=1.-.38*smoothstep(.58,.69,v);
amp=.67;a*=1.-.18*smoothstep(22.,30.,-w.y);
}
a*=1.+.67*amp*((f-.5)*.61+(fine-.5)*.54+(h-.5)*.28);
if(m!=5&&m<20)a*=.72+.28*smoothstep(-.06,.65,w.z+.25*(fine-.5));
float sunlit=shade(w+n*.028);float lam=max(0.,dot(n,S));if(m==7)lam=.68*abs(dot(n,S))+.25;
vec3 amb=mix(vec3(.29,.23,.17),vec3(.41,.49,.61),n.z*.5+.5);
vec3 l=a*sqrt(amb+sunlit*lam*vec3(1.24,1.07,.82));
l+=gloss*pow(max(dot(reflect(d,n),S),0.),32.)*sunlit;
l*=.64+.36*smoothstep(-1.35,-1.14,w.z);if(m==8)water=.88;if(m==9)l+=vec3(.15,.19,.215)*(.18+f*.81);if(water>.0)l=mix(l,sky(reflect(d,n)),water*(.16+.49*pow(1.-abs(d.z),4.)));
o=vec4(mix(l,fog,1.-exp(-dist*.0039)),1.);
}`)
let full=`out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}`
let post=prog(full,sun+view+`
in vec2 uv;out vec4 o;uniform vec2 res;
float depth(vec2 t){return .08/(1.0001-texture(dep,t).r);}
void main(){
vec2 v=uv*2.-1.;vec3 ray=F+R*v.x/dot(R,R)+B*v.y/dot(B,B);vec3 d=normalize(ray);
float z=depth(uv);vec3 a=texture(col,uv).rgb;
vec2 px=.64/res;
vec3 around=.25*(texture(col,uv+px).rgb+texture(col,uv-px).rgb+texture(col,uv+vec2(px.x,-px.y)).rgb+texture(col,uv+vec2(-px.x,px.y)).rgb);
a=mix(a,around,.46);
float t=(-1.35-eye.z)/ray.z;
if(t>0.&&t<z){
vec3 w=eye+ray*t;vec2 p=w.xy*vec2(1.5,5.);
float f=fb(p+time*.46);float h=fb(p*2.8-vec2(time*.5,time*.97));
vec3 n=normalize(vec3((f-.5)*.29,(h-.5)*.54,1.));
vec3 r=reflect(d,n);vec2 q=uv+n.xy*.18;
vec4 b=texture(mirrorTex,q);
vec3 ref=mix(sky(r),b.rgb,b.a);
float fr=.16+.77*pow(1.-abs(dot(n,d)),3.);
a=mix(vec3(.15,.31,.31)*(.73+.42*f)*(.43+.57*shade(w)),ref,fr)+vec3(1.,.83,.65)*pow(max(dot(r,S),0.),270.)*2.;
a=mix(a,fog,1.-exp(-t*.004));
}else if(z>745.)a=sky(d);
else{
float occ=0.;float ang=6.28*N(gl_FragCoord.xy);
vec2 b=vec2(cos(ang),sin(ang));float radius=min(.13,.31/z);
for(int i=1;i<=14;i++){b=mat2(-.737,.676,-.676,-.737)*b;vec2 offset=radius*float(i)/14.*b*vec2(.5625,1.);
float dz=z-depth(uv+offset);
occ+=smoothstep(.006,.046,dz)*(1.-smoothstep(.09,.63,dz));}
a*=1.-.48*occ/14.;}
a=mix(vec3(dot(a,vec3(.23,.67,.1))),a,.93);a=(a-.42)*1.08+.425;
a*=1.-.07*dot(v,v);a+=.009*(N(gl_FragCoord.xy)-.5);o=vec4(a,1.);}
`)
function tex(i,depth,w,h,data=null){
 g.activeTexture(g.TEXTURE0+i);let t=g.createTexture();g.bindTexture(3553,t)
 g.texImage2D(3553,0,depth?33190:32856,w,h,0,depth?6402:6408,depth?5125:5121,data)
 for(let j of [10241,10240])g.texParameteri(3553,j,depth&&i!=0?9728:9729)
 for(let j of [10242,10243])g.texParameteri(3553,j,i==1?10497:33071)
 if(i==0)g.texParameteri(3553,34892,34894);return t}
function fb(d,a){
 let f=g.createFramebuffer();g.bindFramebuffer(36160,f)
 g.framebufferTexture2D(36160,36096,3553,d,0)
 if(a)g.framebufferTexture2D(36160,36064,3553,a,0);else{g.drawBuffers([0]);g.readBuffer(0)}
 if(g.checkFramebufferStatus(36160)!=36053)throw Error('buffer')
 return f}
let sd=mobile?2048:4096;let sf=fb(tex(0,true,sd,sd));g.viewport(0,0,sd,sd);g.useProgram(shadow);g.enable(g.DEPTH_TEST);g.clear(256);g.drawArrays(4,0,arr.byteLength/20)
let ns=new Uint8Array(256*256*4);for(let i=0,j=73;i<ns.length;i++){j=(1664525*j+1013904223)>>>0;ns[i]=j>>>24}
tex(1,false,256,256,ns);g.generateMipmap(3553);g.texParameteri(3553,10241,9987);let img=new Image();img.src='atlas.png';await img.decode();tex(2,false,2048,2048);g.texImage2D(3553,0,6408,6408,5121,img);g.generateMipmap(3553);g.texParameteri(3553,10241,9987)
let mf=fb(tex(6,true,960,540),tex(5,false,960,540))
let scene,W,H
let depthT,colorT
function resize(w,h){if(scene){g.deleteFramebuffer(scene);g.deleteTexture(depthT);g.deleteTexture(colorT)}W=c.width=w;H=c.height=h;scene=fb(depthT=tex(3,true,W,H),colorT=tex(4,false,W,H))}
function norm(a,s=1){return a.map(x=>x*s/Math.hypot(...a))}
function render(eye,aim,time,fov=63){
 let F=norm(aim.map((x,i)=>x-eye[i])),k=Math.min(1,Math.max(.72,W/H*1.25))/Math.tan(fov*Math.PI/360),R=norm([F[1],-F[0],0],k),B=norm([-F[0]*F[2],-F[1]*F[2],1-F[2]*F[2]],k*W/H)
 function use(p,r){
 g.useProgram(p);let u=n=>g.getUniformLocation(p,n)
 for(let [j,t] of ['sh','noiseTex','atlas','dep','col','mirrorTex'].entries())g.uniform1i(u(t),j)
 for(let [n,v] of Object.entries({eye,F,R,B}))g.uniform3fv(u(n),r?[v[0],v[1],-v[2]-(n=='eye'?2.7:0)]:v)
 g.uniform1f(u('time'),time);g.uniform2f(u('res'),W,H);g.uniform1i(u('refl'),+r)}
 g.enable(g.DEPTH_TEST)
 for(let r of [true,false]){
 if(r&&eye[1]>-17&&F[1]>-.1)continue
 use(model,r);g.bindFramebuffer(36160,r?mf:scene);g.viewport(0,0,r?960:W,r?540:H);g.clearColor(.89,.878,.8,0);g.clear(16640);g.drawArrays(4,0,arr.byteLength/20)}
 g.bindFramebuffer(36160,null);use(post,false);g.disable(g.DEPTH_TEST);g.drawArrays(4,0,3)}


let shots=[
[8,[-29,-68,32],[-10,-55,25],[1,-12,1],[6,-11,2],59],
[9,[-45,-5.6,1.65],[-32.5,-5.7,1.65],[-38,0,2.46],[-25.5,0,2.72],72],
[7,[9,-5,1.54],[16,-5.7,1.58],[13,-1,1.25],[20,0,2.15],70],
[7,[22.6,-4.65,1.58],[27.4,-4.15,1.56],[25.3,-1.9,1.09],[29.1,-1.35,1.38],63],
[10,[-4,-17,2.5],[2,-11,1.8],[0,3,5.3],[0,3,4.85],79],
[9,[-4,-23,1.75],[1,-27,1.55],[4,-33,1.1],[6,-34,.7],72],
[10,[15,-47,.48],[3,-52,2.45],[0,-32,1.4],[-14,-37,1.45],68]]
function shot(t){for(let [len,a,b,x,y,f] of shots){if(t<len){let u=t/len;u=.65*u+.35*u*u*(3-2*u);let mix=(p,q)=>p.map((v,i)=>v+u*(q[i]-v));return [mix(a,b),mix(x,y),t,f]}t-=len}}
let pos,yaw,pitch,last=0,prev=-1,look=null,stickID=null,seen=-1
const stops=[4,9,21,26,35,45,54],names=['空拍','街屋','海汕國小','早市','齊天宮','碼頭','內港'],nav=$('spots')
function mark(i){if(seen===i)return;seen=i;[...nav.children].forEach((b,j)=>b.classList.toggle('chosen',j===i));if(nav.scrollWidth>nav.clientWidth)nav.children[i].scrollIntoView({block:'nearest',inline:'center'})}
function stop(){automatic=false;$('tour').textContent='自動漫遊';$('line').style.width='0'}
function orient(p,t){pos=p.slice();let [x,y,z]=t.map((v,i)=>v-p[i]);yaw=Math.atan2(y,x);pitch=Math.atan2(z,Math.hypot(x,y))}
function jump(i){stop();orient(...shot(stops[i]));mark(i)}
names.forEach((name,i)=>{let b=document.createElement('button');b.textContent=name;b.onclick=()=>jump(i);nav.append(b)})
function begin(auto){
 active=true;$('intro').hidden=true;$('hud').hidden=false
 jump(1)
 if(auto){elapsed=0;automatic=true;$('tour').textContent='自由走動';music.currentTime=0;orient(...shot(0));hint('拖曳畫面可切換為自由走動')}
 else hint(mobile?'左側移動 · 拖曳轉向':'WASD 移動　拖曳轉向　Q / E 升降')
 audio()
}
$('film').onclick=()=>begin(true);$('walk').onclick=()=>begin(false);$('tour').onclick=()=>automatic?stop():begin(true)
onkeydown=e=>{if(!active||$('info').open)return;let k=e.key.toLowerCase();keys[k]=1;if('wasdqe'.includes(k))stop();if(+k>0&&+k<8)jump(+k-1)}
onkeyup=e=>keys[e.key.toLowerCase()]=0
function reset(){keys={};look=null;stickID=null;joy=[0,0];$('knob').style.transform='none'}
onblur=reset;document.onvisibilitychange=()=>{reset();audio();last=0}
c.onpointerdown=e=>{if(!active||look)return;stop();look=[e.pointerId,e.clientX,e.clientY];c.setPointerCapture(e.pointerId)}
c.onlostpointercapture=e=>{if(look&&look[0]===e.pointerId)look=null}
c.onpointermove=e=>{if(look&&look[0]===e.pointerId){yaw-=(e.clientX-look[1])*.0045;pitch=Math.max(-1.44,Math.min(1.44,pitch+(e.clientY-look[2])*.0045));look=[e.pointerId,e.clientX,e.clientY]}}
const stick=$('stick')
stick.onpointerdown=e=>{stop();stickID=e.pointerId;stick.setPointerCapture(stickID);stick.onpointermove(e)}
stick.onpointermove=e=>{if(stickID!==e.pointerId)return;let b=stick.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2,s=Math.max(35,Math.hypot(x,y));joy=[x/s,y/s];$('knob').style.transform='translate('+joy[0]*35+'px,'+joy[1]*35+'px)'}
stick.onlostpointercapture=()=>{stickID=null;joy=[0,0];$('knob').style.transform='none'}
function move(a,b,h){pos[0]=Math.min(65,Math.max(-66,pos[0]+a*Math.cos(yaw)+b*Math.sin(yaw)));pos[1]=Math.min(38,Math.max(-90,pos[1]+a*Math.sin(yaw)-b*Math.cos(yaw)));pos[2]=Math.min(50,Math.max(pos[1]<-30?-.6:1.1,pos[2]+h))}
c.onwheel=e=>{if(active){stop();move(-Math.sign(e.deltaY)*.6,0,0)}}
let sized=0
function fit(){let s=Math.min(devicePixelRatio||1,(mobile?1080:1920)/Math.max(innerWidth,innerHeight));resize(Math.max(1,Math.round(innerWidth*s)),Math.max(1,Math.round(innerHeight*s)))}
onresize=()=>{clearTimeout(sized);sized=setTimeout(fit,180)}
fit();jump(1);render(...shot(9))
function frame(t){
 requestAnimationFrame(frame)
 if(!active||document.hidden||$('info').open){last=0;return}
 if(mobile&&last&&t-last<31)return
 let dt=last?Math.min(.15,(t-last)/1000):0;last=t
 if(automatic){elapsed=(elapsed+dt)%60;let a=shot(elapsed);orient(...a);render(...a);mark([8,17,24,31,41,50,60].findIndex(n=>elapsed<n));$('line').style.width=(elapsed/60*100)+'%'}
 else{let v=dt*(keys.shift?5:2.2);move(((keys.w||0)-(keys.s||0)-joy[1])*v,((keys.d||0)-(keys.a||0)+joy[0])*v,((keys.e||0)-(keys.q||0))*v)
 render(pos,[pos[0]+Math.cos(yaw),pos[1]+Math.sin(yaw),pos[2]+Math.tan(pitch)],t/1000,73)}
}
$('walk').disabled=$('film').disabled=false;$('status').textContent='配樂《歷史建築的回聲》　·　建築與街區含推估復原'
requestAnimationFrame(frame)
}
start().catch(fail)

