// Lightweight orthographic inspection of the original CAD tessellations.
// Packed triangles use 3 signed little-endian hundredths of a mm, RGB and part group.
(() => {
  const models = {
    R01: ["R01 · Frame envelope", "28 Nov", "The opaque viewfinder sits in a slotted cradle. Rotate to see how much of the right rim it occupies.", "assets/engineering/R01.webp", "r01-r02-draft-cad.zip", 15],
    R01a: ["R01a · Mount revision", "28 Nov", "Compare the eyepiece mount with the first frame. The pupil reference points are hidden in both previews.", "assets/engineering/R01a.webp", "r01-r02-draft-cad.zip", 15],
    R02: ["R02 · Folded optics", "28 Nov", "The curved frame accepts a separate optical cartridge. Remove its cover to inspect the folded optical path.", "assets/fdp/r02-frame.webp", "r01-r02-draft-cad.zip", 15],
    R03: ["R03 · Waveguide frame", "29 Nov", "The display moves to a see-through optic. Turn the frame around and remove the inner covers to inspect the boards and flex cables.", "assets/fdp/r03-frame.webp", "r03-design-package.zip", 16],
    case: ["Portable enclosure", "30 Nov", "Remove the lid to inspect the battery bay, cable entry and mounting bosses. The STEP study excludes the battery and converter.", "assets/engineering/D-08.webp", "portable-case-study.step", 18]
  };
  const box = document.querySelector('#models'), get = id => box.querySelector('#'+id);
  const canvas = get('cad'), photo = get('cad-photo'), status = get('cad-status');
  let gl, program, buffer, count, key, yaw, pitch, zoom, open, serial=0, center, radius, half, drag;
  const buttons = [...box.querySelectorAll('[data-revision]')];
  const vs = `#version 300 es
    layout(location=0) in vec3 xyz;
    layout(location=1) in vec3 rgb;
    layout(location=2) in float group;
    uniform mat3 rotate;
    uniform vec3 center,scale;
    uniform bool opened, glass;
    out vec3 point, color;
    void main(){
      point=rotate*(xyz*0.01-center);
      color=rgb;
      gl_Position=vec4(point*scale,1.);
      if((opened && group==2.) || (glass != (group==1.))) gl_Position=vec4(3.,3.,3.,1.);
    }`;
  const fs = `#version 300 es
    precision highp float;
    in vec3 point,color;
    uniform bool glass;
    out vec4 frag;
    void main(){
      vec3 n=normalize(cross(dFdx(point),dFdy(point)));
      float d=max(0.,dot(n,normalize(vec3(-.4,.8,.6))));
      float gloss=pow(max(0.,dot(n,normalize(vec3(-.2,.43,.9)))),28.);
      frag=vec4(color*(.69+.62*d)+vec3(.045+.12*gloss),glass?.24:1.);
    }`;
  function init(){
    gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
    if(!gl) throw Error('WebGL2');
    program=gl.createProgram();
    for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.vertexAttribPointer(0,3,gl.SHORT,false,10,0);
    gl.vertexAttribPointer(1,3,gl.UNSIGNED_BYTE,true,10,6);
    gl.vertexAttribPointer(2,1,gl.UNSIGNED_BYTE,false,10,9);
    for(let i=0;i<3;i++)gl.enableVertexAttribArray(i);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  }
  function draw(){
    if(!count || canvas.hidden)return;
    const dpr=Math.min(devicePixelRatio,2);
    const w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
    if(!w||!h)return;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const u=n=>gl.getUniformLocation(program,n);
    const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);
    gl.uniformMatrix3fv(u('rotate'),false,[-c,-s*b,s*a,s,-c*b,c*a,0,a,b]);
    // Fit the rotated bounding box, allowing room for the instruction along the lower edge.
    const width=Math.abs(c)*half[0]+Math.abs(s)*half[1];
    const height=Math.abs(s*b)*half[0]+Math.abs(c*b)*half[1]+Math.abs(a)*half[2];
    const scale=Math.min(w/width,(h-46*dpr)/height,h*1.84/radius)*zoom;
    gl.uniform3fv(u('center'),center);
    gl.uniform3f(u('scale'),scale/w,scale/h,-.6/radius);
    gl.uniform1i(u('opened'),open);
    for(const glass of [false,true]){
      gl.uniform1i(u('glass'),glass);gl.depthMask(!glass);
      gl.drawArrays(gl.TRIANGLES,0,count);
    }
    gl.depthMask(true);
  }
  function reset(){
    yaw=key==='case'?-.48:.54; pitch=key==='case'?.62:.36;
    zoom=key==='case'?.95:.92;open=false;
    const btn=get('cad-open');
    btn.textContent=key==='case'?'Remove lid':key==='R03'?'Remove covers':key==='R02'?'Remove cover':'Hide cradle';
    btn.setAttribute('aria-pressed','false');draw();
  }
  async function select(next){
    const token=++serial;key=next;
    const [title,date,desc,src,file,id]=models[key];
    get('cad-title').textContent=title;get('cad-date').textContent=date+' 2026';
    get('cad-desc').textContent=desc;
    get('cad-file').href='assets/fdp/'+file;
    get('cad-file').textContent=key==='case'?'Download STEP ↓':key==='R03'?'Download R03 package ↓':'Download R01–R02 STEP files ↓';
    get('cad-log').dataset.logLink=id;get('cad-log').href='#log-'+id;get('cad-log').textContent='Read log #'+id+' ↗';
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.revision===key)));
    count=0;canvas.hidden=true;photo.src=src;photo.alt=title;photo.hidden=false;
    status.textContent='Loading 3D model…';get('cad-tools').disabled=true;
    try {
      if(!gl)init();
      const response=await fetch('assets/engineering/'+key+'.mesh');
      if(!response.ok) throw Error(response.status);
      const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      if(token!==serial)return;
      if(!bytes.byteLength||bytes.byteLength%30)throw Error('Invalid geometry');
      const pos=new Int16Array(bytes);
      const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
      for(let i=0;i<pos.length;i+=5)for(let j=0;j<3;j++){
        lo[j]=Math.min(lo[j],pos[i+j]);hi[j]=Math.max(hi[j],pos[i+j]);
      }
      center=lo.map((v,j)=>(hi[j]+v)/200);
      half=lo.map((v,j)=>(hi[j]-v)/200);
      radius=Math.hypot(...half);
      gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
      count=bytes.byteLength/10;
      canvas.hidden=false;canvas.setAttribute('aria-label',title+'. Drag or use arrow keys to rotate.');
      photo.hidden=true;get('cad-tools').disabled=false;
      status.textContent='Drag or use arrow keys to rotate';reset();
    }catch(err){
      if(token!==serial)return;
      count=0;photo.hidden=false;canvas.hidden=true;
      status.textContent='Static CAD view · 3D unavailable in this browser';
    }
  }
  buttons.forEach(b=>b.addEventListener('click',()=>select(b.dataset.revision)));
  document.addEventListener('click',e=>{
    const a=e.target.closest('[data-model-link]');if(a)select(a.dataset.modelLink);
  });
  get('cad-reset').onclick=reset;
  get('cad-open').onclick=e=>{
    open=!open;e.currentTarget.setAttribute('aria-pressed',String(open));
    e.currentTarget.textContent=open?'Restore parts':key==='case'?'Remove lid':key==='R03'?'Remove covers':key==='R02'?'Remove cover':'Hide cradle';
    if(open && key==='R03'){yaw=2.68;pitch=.38}
    if(open && key==='case')pitch=.95;
    draw();
  };
  function adjust(x,y,k=1){yaw+=x;pitch=Math.max(-1.56,Math.min(1.56,pitch+y));zoom=Math.min(3,Math.max(.5,zoom*k));draw()}
  get('cad-in').onclick=()=>adjust(0,0,1.18);get('cad-out').onclick=()=>adjust(0,0,1/1.18);
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onpointermove=e=>{if(!drag)return;adjust((e.clientX-drag[0])*.01,(e.clientY-drag[1])*.01);drag=[e.clientX,e.clientY]};
  canvas.onkeydown=e=>{
    const d={ArrowRight:[.15,0],ArrowLeft:[-.15,0],ArrowDown:[0,.15],ArrowUp:[0,-.15],'+':[0,0,1.18],'-':[0,0,.85]}[e.key];
    if(d){e.preventDefault();adjust(...d)}
  };
  new ResizeObserver(draw).observe(canvas);
  select('R03');
})();
