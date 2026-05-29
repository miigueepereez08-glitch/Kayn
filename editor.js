

window.kaynThreeLoadChecked=true;

const GRID=.5;
let PX=72;
let currentTool='modulo';
let accessoryTool=null;
let modules=[];
let selected=null;
let dirty=false;
let panX=120, panY=120, scale=1;
let viewMode='2d', rotX=-0.55, rotY=0.72;
let hitCache3D=[], drag3DMode=null, drag3DStart={x:0,y:0}, drag3DOrigin={x:0,y:0};
let dragging=false, panning=false, dragOff={x:0,y:0}, lastPointer={x:0,y:0};
const canvas=document.getElementById('canvas2d');
const ctx=canvas.getContext('2d');
const canvas3d=document.getElementById('canvas3d');
const ctx3d=null; // v18.1: canvas reservado para WebGL real con Three.js
const stage=document.getElementById('stage');

function toast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('show'),2200)}
function setDirty(v=true){dirty=v;const b=document.getElementById('syncBadge');b.className='pill '+(dirty?'':'ok');b.textContent=dirty?'● Cambios pendientes':'● Sincronizado'}
function resizeCanvas(){const r=stage.getBoundingClientRect();const w=Math.max(900,Math.floor(r.width*devicePixelRatio)),h=Math.max(520,Math.floor(r.height*devicePixelRatio));canvas.width=w;canvas.height=h;canvas3d.width=w;canvas3d.height=h;ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);resizeThree();drawAll()}
window.addEventListener('resize',resizeCanvas);
function snap(v){return Math.round(v/GRID)*GRID}
function formatMeters(v){const n=Number(v)||0;return n.toFixed((n%1)?2:0)}
function keepModulesInsideMarcoPaso(){
  const pasos=modules.filter(m=>(m.tipo||'modulo')==='paso'&&m.estado!=='Oculto');
  if(!pasos.length)return;
  modules.forEach(m=>{
    if((m.tipo||'modulo')==='paso'||m.estado==='Oculto')return;
    const overlap=(a1,a2,b1,b2)=>Math.max(a1,b1)<Math.min(a2,b2);
    pasos.forEach(mp=>{
      const nearY=Math.abs((m.y+m.ancho)-mp.y)<GRID/2||Math.abs(m.y-(mp.y+mp.ancho))<GRID/2||overlap(m.y,m.y+m.ancho,mp.y,mp.y+mp.ancho);
      const nearX=overlap(m.x,m.x+m.largo,mp.x,mp.x+mp.largo);
      if(nearY&&nearX&&m.largo<=mp.largo){
        const minX=mp.x, maxX=mp.x+mp.largo-m.largo;
        if(m.x<minX)m.x=minX;
        if(m.x>maxX)m.x=maxX;
      }
    });
  });
}
function worldToScreen(x,y){return {x:x*PX*scale+panX,y:y*PX*scale+panY}}
function screenToWorld(x,y){return {x:(x-panX)/(PX*scale),y:(y-panY)/(PX*scale)}}
function normalizeModule(m){
  const tipo=m.tipo||'modulo';
  const isPaso=tipo==='paso'||tipo==='paso_diagonal'||!!m.paso;
  return {
    id:m.id||Date.now()+Math.random(),
    tipo,
    x:Number(m.x)||0,
    y:Number(m.y)||0,
    largo:Number(m.largo)||3,
    // Marco de paso DORPA siempre ancho 1,50: en 2D ocupa 4 cuadrados reales.
    ancho:isPaso?1.5:(Number(m.ancho)||.73),
    // Marco de paso DORPA siempre 1 nivel.
    niveles:isPaso?1:(Number(m.niveles)||3),
    paso:isPaso,
    barrasInteriores:!!m.barrasInteriores,
    piesBarandilla:!!m.piesBarandilla,
    mensulas:{top:!!m.mensulas?.top,bottom:!!m.mensulas?.bottom,left:!!m.mensulas?.left,right:!!m.mensulas?.right},
    amplias:{top:!!m.amplias?.top,bottom:!!m.amplias?.bottom,left:!!m.amplias?.left,right:!!m.amplias?.right},
    cierres:{left:!!m.cierres?.left,right:!!m.cierres?.right},
    mensulaNiveles:m.mensulaNiveles||{},
    ampliaNiveles:m.ampliaNiveles||{},
    sistema:(m.sistema==='Europeo'?'DORPA':m.sistema==='Multidireccional'?'BRIO':(m.sistema||'DORPA')),
    estado:m.estado||'Activo',
    nota:m.nota||''
  }
}
function currentSystem(){return document.getElementById('system3d')?.value||'DORPA'}
function applySystemToAll(){modules=modules.map(m=>({...m,sistema:currentSystem()}));sync();toast('Sistema 3D: '+currentSystem())}
function createLine({startX=0,startY=0,largo=12,ancho=.73,alto=6,mod=3}){const n=Math.max(1,Math.round(alto/2));const c=Math.max(1,Math.ceil(largo/mod));const arr=[];for(let i=0;i<c;i++){const rest=largo-i*mod;arr.push(normalizeModule({tipo:'modulo',sistema:currentSystem(),x:startX+i*mod,y:startY,largo:Math.min(mod,Math.max(.5,rest)),ancho,niveles:n}))}return arr}
function generateByMeasures(){const largo=parseFloat(genLargo.value||12), ancho=parseFloat(genAncho.value||.73), alto=parseFloat(genAlto.value||6), mod=parseFloat(genModulo.value||3);modules=createLine({largo,ancho,alto,mod});selected=modules[0]?.id||null;resetView(false);sync();toast('Andamio generado por medidas')}
function appendByMeasures(){const x=modules.length?Math.max(...modules.map(m=>m.x+m.largo)):0;const largo=parseFloat(genLargo.value||12), ancho=parseFloat(genAncho.value||.73), alto=parseFloat(genAlto.value||6), mod=parseFloat(genModulo.value||3);const arr=createLine({startX:snap(x),largo,ancho,alto,mod});modules.push(...arr);selected=arr[0]?.id||selected;sync();toast('Andamio añadido al plano')}
function generateByModules(){const cols=Math.max(1,parseInt(modCols.value||4)), levels=Math.max(1,parseInt(modLevels.value||3)), depth=Math.max(1,parseInt(modDepth.value||1)), size=parseFloat(modSize.value||3);modules=[];for(let d=0;d<depth;d++){for(let i=0;i<cols;i++){modules.push(normalizeModule({tipo:'modulo',sistema:currentSystem(),x:i*size,y:d*.85,largo:size,ancho:.73,niveles:levels}))}}selected=modules[0]?.id||null;resetView(false);sync();toast('Andamio generado por módulos')}
function appendByModules(){const x=modules.length?Math.max(...modules.map(m=>m.x+m.largo)):0;const cols=Math.max(1,parseInt(modCols.value||4)), levels=Math.max(1,parseInt(modLevels.value||3)), depth=Math.max(1,parseInt(modDepth.value||1)), size=parseFloat(modSize.value||3);const arr=[];for(let d=0;d<depth;d++){for(let i=0;i<cols;i++){arr.push(normalizeModule({tipo:'modulo',sistema:currentSystem(),x:snap(x+i*size),y:d*.85,largo:size,ancho:.73,niveles:levels}))}}modules.push(...arr);selected=arr[0]?.id||selected;sync();toast('Bloque de módulos añadido')}
function addModule(){const x=modules.length?Math.max(...modules.map(m=>m.x+m.largo)):0;const m=normalizeModule({tipo:'modulo',sistema:currentSystem(),x:snap(x),y:0,largo:parseFloat(modSize.value||3),ancho:.73,niveles:parseInt(modLevels.value||3)});modules.push(m);selected=m.id;sync()}
function duplicateSelected(){const m=modules.find(a=>a.id===selected);if(!m){toast('Selecciona un módulo primero');return}const c=normalizeModule({...m,id:Date.now()+Math.random(),x:snap(m.x+m.largo)});modules.push(c);selected=c.id;sync();toast('Módulo duplicado')}
function deleteSelected(){if(!selected)return;modules=modules.filter(m=>m.id!==selected);selected=modules[0]?.id||null;sync();toast('Módulo eliminado')}
function togglePaso(){const m=modules.find(a=>a.id===selected);if(m){m.paso=!m.paso;m.tipo=m.paso?'paso':'modulo';sync()}}
function setAccessoryTool(tool){
  if(!selected){toast('Selecciona un módulo primero');return}
  accessoryTool=accessoryTool===tool?null:tool;
  document.getElementById('btnMensula')?.classList.toggle('activeTool',accessoryTool==='mensula');
  document.getElementById('btnAmplia')?.classList.toggle('activeTool',accessoryTool==='amplia');
  document.getElementById('btnCierre')?.classList.toggle('activeTool',accessoryTool==='cierre');
  toast(accessoryTool==='mensula'?'Ménsula activa: clica el lado del módulo':accessoryTool==='amplia'?'Amplia activa: clica el lado del módulo':accessoryTool==='cierre'?'Cierre lateral activo: clica izquierda o derecha':'Accesorio cancelado');
}
function clearAccessoryTool(){accessoryTool=null;document.getElementById('btnMensula')?.classList.remove('activeTool');document.getElementById('btnAmplia')?.classList.remove('activeTool');document.getElementById('btnCierre')?.classList.remove('activeTool')}
function clearSelectedAccessories(){const m=modules.find(a=>a.id===selected);if(!m)return;m.mensulas={top:false,bottom:false,left:false,right:false};m.amplias={top:false,bottom:false,left:false,right:false};m.cierres={left:false,right:false};m.mensulaNiveles={};m.ampliaNiveles={};clearAccessoryTool();sync();toast('Accesorios limpiados')}
function toggleInteriorBars(){const m=modules.find(a=>a.id===selected);if(!m){toast('Selecciona un módulo');return}if((m.tipo||'modulo')==='paso'||(m.tipo||'modulo')==='paso_diagonal'){toast('El marco de paso mantiene sus barras propias');return}m.barrasInteriores=!m.barrasInteriores;sync();toast(m.barrasInteriores?'2 barras interiores activadas':'2 barras interiores quitadas')}
function toggleLastLevelGuardrailFeet(){const m=modules.find(a=>a.id===selected);if(!m){toast('Selecciona un módulo');return}m.piesBarandilla=!m.piesBarandilla;sync();toast(m.piesBarandilla?'Pie de barandilla activado en último nivel':'Pie de barandilla quitado')}
function moduleSideFromPoint(m,wx,wy){
  const dl=Math.abs(wx-m.x), dr=Math.abs(wx-(m.x+m.largo)), dt=Math.abs(wy-m.y), db=Math.abs(wy-(m.y+m.ancho));
  const min=Math.min(dl,dr,dt,db);
  if(min===dl)return 'left'; if(min===dr)return 'right'; if(min===dt)return 'top'; return 'bottom';
}
function askMensulaLevel(m,side){
  // Mini configuración rápida: todos los niveles o nivel concreto, sin llenar el inspector.
  const max=Math.max(1,Number(m.niveles)||1);
  const txt=prompt('Ménsula en '+side+'\nEscribe 0 para TODOS los niveles o un número de nivel (1-'+max+'):', '0');
  if(txt===null)return null;
  const val=Math.max(0,Math.min(max,parseInt(txt||'0')));
  m.mensulaNiveles=m.mensulaNiveles||{};
  m.mensulaNiveles[side]=val;
  return val;
}

function askAmpliaLevel(m,side){
  // Misma mini configuración que la ménsula: todos los niveles o nivel concreto.
  const max=Math.max(1,Number(m.niveles)||1);
  const txt=prompt('Amplia en '+side+'\nEscribe 0 para TODOS los niveles o un número de nivel (1-'+max+'):', '0');
  if(txt===null)return null;
  const val=Math.max(0,Math.min(max,parseInt(txt||'0')));
  m.ampliaNiveles=m.ampliaNiveles||{};
  m.ampliaNiveles[side]=val;
  return val;
}

function accessoryLevelList(m,store,side){
  const max=Math.max(1,Number(m.niveles)||1);
  const v=store?.[side];
  if(v===0)return Array.from({length:max},(_,i)=>i+1);
  if(v>0)return [Math.min(max,v)];
  return [Math.max(1,Math.min(max-1,1))];
}
function applyAccessoryAt(m,wx,wy){
  const side=moduleSideFromPoint(m,wx,wy);
  if(accessoryTool==='mensula'){
    m.mensulas=m.mensulas||{top:false,bottom:false,left:false,right:false};
    const adding=!m.mensulas[side];
    m.mensulas[side]=adding;
    if(adding){
      const level=askMensulaLevel(m,side);
      if(level===null){m.mensulas[side]=false;clearAccessoryTool();sync();return}
      toast(level===0?'Ménsula en todos los niveles':'Ménsula en nivel '+level);
    }else{
      if(m.mensulaNiveles)delete m.mensulaNiveles[side];
      toast('Ménsula quitada en '+side);
    }
  }else if(accessoryTool==='amplia'){
    m.amplias=m.amplias||{top:false,bottom:false,left:false,right:false};
    const adding=!m.amplias[side];
    m.amplias[side]=adding;
    if(adding){
      const level=askAmpliaLevel(m,side);
      if(level===null){m.amplias[side]=false;clearAccessoryTool();sync();return}
      toast(level===0?'Amplia en todos los niveles':'Amplia en nivel '+level);
    }else{
      if(m.ampliaNiveles)delete m.ampliaNiveles[side];
      toast('Amplia quitada en '+side);
    }
  }else if(accessoryTool==='cierre'){
    if(side!=='left'&&side!=='right'){toast('El cierre lateral solo va en izquierda o derecha');return}
    m.cierres=m.cierres||{left:false,right:false};
    m.cierres[side]=!m.cierres[side];
    toast('Cierre lateral '+(m.cierres[side]?'añadido':'quitado')+' en '+side);
  }
  clearAccessoryTool();sync();
}
function resetView(redraw=true){panX=90;panY=140;scale=1;if(viewMode==='3d')reset3DCamera();if(redraw)drawAll()}
function hit(wx,wy){for(let i=modules.length-1;i>=0;i--){const m=modules[i];if(m.estado==='Oculto')continue;if(wx>=m.x&&wx<=m.x+m.largo&&wy>=m.y&&wy<=m.y+m.ancho)return m}return null}
function drawGrid(w,h){ctx.clearRect(0,0,w,h);ctx.fillStyle='#070a0d';ctx.fillRect(0,0,w,h);const step=Math.max(10,PX*scale*GRID);ctx.strokeStyle='rgba(255,255,255,.055)';ctx.lineWidth=1;for(let x=panX%step;x<w;x+=step){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}for(let y=panY%step;y<h;y+=step){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}ctx.strokeStyle='rgba(255,122,0,.45)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,panY);ctx.lineTo(w,panY);ctx.stroke();ctx.beginPath();ctx.moveTo(panX,0);ctx.lineTo(panX,h);ctx.stroke()}
function drawModule(m){
  if(m.estado==='Oculto')return;
  const p=worldToScreen(m.x,m.y), w=m.largo*PX*scale, h=m.ancho*PX*scale, sel=m.id===selected;
  const sys=m.sistema||currentSystem();
  const tipo=m.tipo||'modulo';
  ctx.save();
  ctx.fillStyle=sel?'rgba(255,122,0,.26)':((tipo==='paso'||tipo==='paso_diagonal')?'rgba(255,155,34,.15)':(sys==='DORPA'?'rgba(245,180,0,.09)':'rgba(66,165,255,.13)'));
  ctx.strokeStyle=sel?'#ff8a12':((tipo==='paso'||tipo==='paso_diagonal')?'#ff9b22':(sys==='DORPA'?'#f5b400':'#42a5ff'));
  ctx.lineWidth=sel?4:2;
  roundRect(ctx,p.x,p.y,w,h,10,true,true);

  // Marco / división técnica ligera según la cuadrícula del plano.
  const squares=(tipo==='paso'||tipo==='paso_diagonal')?4:2;
  ctx.strokeStyle='rgba(255,255,255,.20)';ctx.lineWidth=1;
  for(let i=1;i<squares;i++){const xx=p.x+w*i/squares;ctx.beginPath();ctx.moveTo(xx,p.y+5);ctx.lineTo(xx,p.y+h-5);ctx.stroke()}

  // Tipo: marco de paso.
  if(tipo==='paso'||tipo==='paso_diagonal'){
    ctx.fillStyle='#e02a22';
    ctx.font='900 '+Math.max(16,Math.min(30,h*.45))+'px Arial';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('MP',p.x+w/2,p.y+h/2);
    ctx.textAlign='start';ctx.textBaseline='alphabetic';
  }

  // Diagonal DORPA 2D: una sola diagonal, sin X.
  if(tipo==='diagonal'||tipo==='diagonal_escalera'||tipo==='paso_diagonal'){
    ctx.strokeStyle='#e02a22';ctx.lineWidth=Math.max(3,3*scale);ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(p.x+10,p.y+h-10);ctx.lineTo(p.x+w-10,p.y+10);ctx.stroke();ctx.lineCap='butt';
  }

  // Plataforma de escalera en 2D: plataforma normal con trampilla pequeña + símbolo de escalera.
  if(tipo==='escalera'||tipo==='diagonal_escalera'){
    const bx=p.x+w*.58, by=p.y+h*.25, bw=Math.min(w*.18,34), bh=Math.min(h*.50,30);
    ctx.fillStyle='rgba(235,241,248,.92)';
    ctx.strokeStyle='#111820';ctx.lineWidth=2;
    roundRect(ctx,bx,by,bw,bh,4,true,true);
    ctx.strokeStyle='#ff7a00';ctx.lineWidth=2;
    for(let i=1;i<4;i++){const yy=by+bh*i/4;ctx.beginPath();ctx.moveTo(bx+4,yy);ctx.lineTo(bx+bw-4,yy);ctx.stroke()}
  }

  // Accesorios: ménsulas como rayas rojas pequeñas en el lado elegido.
  const men=m.mensulas||{};
  ctx.strokeStyle='#e02a22';ctx.lineWidth=4;ctx.lineCap='round';
  function labelMensula(x,y){
    ctx.save();
    ctx.fillStyle='#28d861';
    ctx.font='900 11px Arial';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText('M',x,y);
    ctx.restore();
  }
  const mLenX=Math.min(28,w*.18), mLenY=Math.min(22,h*.45);
  if(men.left){ctx.beginPath();ctx.moveTo(p.x,p.y+h/2);ctx.lineTo(p.x-mLenX,p.y+h/2);ctx.stroke();labelMensula(p.x-mLenX-9,p.y+h/2)}
  if(men.right){ctx.beginPath();ctx.moveTo(p.x+w,p.y+h/2);ctx.lineTo(p.x+w+mLenX,p.y+h/2);ctx.stroke();labelMensula(p.x+w+mLenX+9,p.y+h/2)}
  if(men.top){ctx.beginPath();ctx.moveTo(p.x+w/2,p.y);ctx.lineTo(p.x+w/2,p.y-mLenY);ctx.stroke();labelMensula(p.x+w/2,p.y-mLenY-9)}
  if(men.bottom){ctx.beginPath();ctx.moveTo(p.x+w/2,p.y+h);ctx.lineTo(p.x+w/2,p.y+h+mLenY);ctx.stroke();labelMensula(p.x+w/2,p.y+h+mLenY+9)}

  // Accesorios: amplias como rayas rojas un poco más largas que la ménsula + A verde.
  const amp=m.amplias||{};
  function labelAmplia(x,y){
    ctx.save();
    ctx.fillStyle='#28d861';
    ctx.font='900 11px Arial';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText('A',x,y);
    ctx.restore();
  }
  const aLenX=Math.min(42,w*.26), aLenY=Math.min(32,h*.60);
  if(amp.left){ctx.beginPath();ctx.moveTo(p.x,p.y+h/2);ctx.lineTo(p.x-aLenX,p.y+h/2);ctx.stroke();labelAmplia(p.x-aLenX-9,p.y+h/2)}
  if(amp.right){ctx.beginPath();ctx.moveTo(p.x+w,p.y+h/2);ctx.lineTo(p.x+w+aLenX,p.y+h/2);ctx.stroke();labelAmplia(p.x+w+aLenX+9,p.y+h/2)}
  if(amp.top){ctx.beginPath();ctx.moveTo(p.x+w/2,p.y);ctx.lineTo(p.x+w/2,p.y-aLenY);ctx.stroke();labelAmplia(p.x+w/2,p.y-aLenY-9)}
  if(amp.bottom){ctx.beginPath();ctx.moveTo(p.x+w/2,p.y+h);ctx.lineTo(p.x+w/2,p.y+h+aLenY);ctx.stroke();labelAmplia(p.x+w/2,p.y+h+aLenY+9)}
  ctx.lineCap='butt';

  // Cierre lateral DORPA: pieza tubular pequeña centrada, no reja y no barras laterales.
  const cier=m.cierres||{};
  ctx.strokeStyle='#f5b400';ctx.lineWidth=3;
  function drawCierre(side){
    const x=side==='left'?p.x:p.x+w;
    const dir=side==='left'?-1:1;
    const cw=Math.min(20,w*.12), ch=Math.min(h*.55,36);
    const cy=p.y+h/2, y1=cy-ch/2, y2=cy+ch/2;
    ctx.beginPath();
    ctx.moveTo(x,y1);ctx.lineTo(x+dir*cw,y1);ctx.lineTo(x+dir*cw,y2);ctx.lineTo(x,y2);ctx.stroke();
  }
  if(cier.left)drawCierre('left');
  if(cier.right)drawCierre('right');

  if(sel){drawHandles(p.x,p.y,w,h)}

  // Etiquetas 2D:
  // - Módulos normales: etiqueta blanca arriba como antes.
  // - Marco de paso: etiqueta compacta arriba, fuera del módulo, centrada y más pequeña.
  ctx.save();
  ctx.fillStyle='#f8fbff';
  ctx.font='700 12px Arial';
  ctx.textAlign='left';
  ctx.textBaseline='alphabetic';
  if(tipo==='paso'||tipo==='paso_diagonal'){
    ctx.font='800 9px Arial';
    ctx.textAlign='center';
    ctx.textBaseline='bottom';
    const cx=p.x+w/2;
    const y0=p.y-6;
    ctx.fillText('MP',cx,y0-22);
    ctx.fillText(formatMeters(m.largo)+' L',cx,y0-11);
    ctx.fillText(formatMeters(m.ancho)+' AN',cx,y0);
  }else{
    const labelMap={modulo:'Módulo',diagonal:'Diagonal',escalera:'Escalera',diagonal_escalera:'Diagonal + escalera',paso_diagonal:'Marco paso + diagonal'};
    ctx.fillText((labelMap[tipo]||'Módulo')+' · '+Number(m.largo||0).toFixed(2)+'m · '+m.niveles+' niv.',p.x+10,p.y+21);
  }
  ctx.restore();
  ctx.restore();
}
function drawHandles(x,y,w,h){ctx.fillStyle='#ff8a12';ctx.strokeStyle='#111';ctx.lineWidth=2;[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].forEach(([a,b])=>{ctx.beginPath();ctx.arc(a,b,5,0,Math.PI*2);ctx.fill();ctx.stroke()})}
function roundRect(c,x,y,w,h,r,fill,stroke){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();if(fill)c.fill();if(stroke)c.stroke()}

function drawAll(){const w=stage.clientWidth,h=stage.clientHeight;if(viewMode==='3d')draw3D(w,h);else{drawGrid(w,h);modules.forEach(drawModule)}}
function setViewMode(mode){viewMode=mode;stage.classList.toggle('view3d',mode==='3d');document.getElementById('btn2d').classList.toggle('active',mode==='2d');document.getElementById('btn3d').classList.toggle('active',mode==='3d');document.getElementById('viewLabel').textContent=mode==='3d'?'Vista 3D PRO · DORPA / BRIO':'Plano 2D';drawAll();toast(mode==='3d'?'3D dentro del editor: selecciona y arrastra módulos':'Vista 2D')}
function project3D(x,y,z,cx,cy,zoom){const X=x*Math.cos(rotY)-y*Math.sin(rotY);const Y=x*Math.sin(rotY)+y*Math.cos(rotY);const yy=Y*Math.cos(rotX)-z*Math.sin(rotX);return{x:cx+X*zoom,y:cy+yy*zoom,depth:Y+z*.08}}
function line3D(a,b,color='rgba(235,241,248,.85)',lw=2){ctx3d.strokeStyle=color;ctx3d.lineWidth=lw;ctx3d.lineCap='round';ctx3d.beginPath();ctx3d.moveTo(a.x,a.y);ctx3d.lineTo(b.x,b.y);ctx3d.stroke()}
function tube3D(a,b,color,lw=4,glow=2){ctx3d.save();ctx3d.shadowColor=color;ctx3d.shadowBlur=glow;line3D(a,b,color,lw);ctx3d.restore()}
function dot3D(p,r,color){ctx3d.save();ctx3d.fillStyle=color;ctx3d.shadowColor=color;ctx3d.shadowBlur=4;ctx3d.beginPath();ctx3d.arc(p.x,p.y,r,0,Math.PI*2);ctx3d.fill();ctx3d.restore()}
function rosette3D(p,r,color){ctx3d.save();ctx3d.translate(p.x,p.y);ctx3d.fillStyle=color;ctx3d.strokeStyle='rgba(25,28,32,.8)';ctx3d.lineWidth=1;ctx3d.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4;const rr=i%2?r*.72:r;ctx3d.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}ctx3d.closePath();ctx3d.fill();ctx3d.stroke();ctx3d.restore()}
function poly3D(points,fill,stroke='rgba(255,255,255,.25)'){ctx3d.beginPath();points.forEach((p,i)=>i?ctx3d.lineTo(p.x,p.y):ctx3d.moveTo(p.x,p.y));ctx3d.closePath();ctx3d.fillStyle=fill;ctx3d.fill();ctx3d.strokeStyle=stroke;ctx3d.lineWidth=1;ctx3d.stroke()}
function drawGround3D(minX,maxX,minY,maxY,cx,cy,zoom){for(let i=Math.floor(minX)-2;i<=Math.ceil(maxX)+2;i++){line3D(project3D(i,minY-2,0,cx,cy,zoom),project3D(i,maxY+2,0,cx,cy,zoom),'rgba(255,255,255,.045)',1)}for(let j=Math.floor(minY)-2;j<=Math.ceil(maxY)+2;j++){line3D(project3D(minX-2,j,0,cx,cy,zoom),project3D(maxX+2,j,0,cx,cy,zoom),'rgba(255,255,255,.045)',1)}line3D(project3D(minX-1,0,0,cx,cy,zoom),project3D(maxX+1,0,0,cx,cy,zoom),'rgba(255,122,0,.24)',2)}
function drawPlatform(m,z,cx,cy,zoom,sel){const a=project3D(m.x,m.y,z,cx,cy,zoom),b=project3D(m.x+m.largo,m.y,z,cx,cy,zoom),c=project3D(m.x+m.largo,m.y+m.ancho,z,cx,cy,zoom),d=project3D(m.x,m.y+m.ancho,z,cx,cy,zoom);poly3D([a,b,c,d],sel?'rgba(255,122,0,.24)':'rgba(123,145,164,.26)',sel?'rgba(255,138,18,.88)':'rgba(200,210,220,.42)');const boards=Math.max(2,Math.round(m.ancho/.28));for(let i=1;i<boards;i++){const y=m.y+(m.ancho*i/boards);line3D(project3D(m.x,y,z+.015,cx,cy,zoom),project3D(m.x+m.largo,y,z+.015,cx,cy,zoom),'rgba(255,255,255,.13)',1)}const ribs=Math.max(2,Math.round(m.largo/.5));for(let i=1;i<ribs;i++){const x=m.x+(m.largo*i/ribs);line3D(project3D(x,m.y,z+.018,cx,cy,zoom),project3D(x,m.y+m.ancho,z+.018,cx,cy,zoom),'rgba(20,24,28,.22)',1)}}
function drawToeBoard(m,z,cx,cy,zoom,sel){const color=sel?'rgba(255,122,0,.95)':'rgba(196,124,45,.86)';for(const y of [m.y,m.y+m.ancho]){tube3D(project3D(m.x,y,z+.12,cx,cy,zoom),project3D(m.x+m.largo,y,z+.12,cx,cy,zoom),color,4,1)}}
function drawBaseJack(x,y,cx,cy,zoom,sel){const c=sel?'#ff8a12':'#c5ccd3';tube3D(project3D(x,y,-.22,cx,cy,zoom),project3D(x,y,.20,cx,cy,zoom),c,3,1);poly3D([project3D(x-.20,y-.13,-.22,cx,cy,zoom),project3D(x+.20,y-.13,-.22,cx,cy,zoom),project3D(x+.20,y+.13,-.22,cx,cy,zoom),project3D(x-.20,y+.13,-.22,cx,cy,zoom)],'rgba(196,203,210,.38)','rgba(255,255,255,.25)')}
function registerHit3D(m,cx,cy,zoom){const zTop=(m.niveles||1)*2;const pts=[project3D(m.x,m.y,0,cx,cy,zoom),project3D(m.x+m.largo,m.y,0,cx,cy,zoom),project3D(m.x+m.largo,m.y+m.ancho,0,cx,cy,zoom),project3D(m.x,m.y+m.ancho,0,cx,cy,zoom),project3D(m.x,m.y,zTop,cx,cy,zoom),project3D(m.x+m.largo,m.y,zTop,cx,cy,zoom),project3D(m.x+m.largo,m.y+m.ancho,zTop,cx,cy,zoom),project3D(m.x,m.y+m.ancho,zTop,cx,cy,zoom)];hitCache3D.push({id:m.id,minX:Math.min(...pts.map(p=>p.x))-14,maxX:Math.max(...pts.map(p=>p.x))+14,minY:Math.min(...pts.map(p=>p.y))-14,maxY:Math.max(...pts.map(p=>p.y))+14,depth:Math.max(...pts.map(p=>p.depth))})}
function hit3D(x,y){for(const h of [...hitCache3D].sort((a,b)=>b.depth-a.depth)){if(x>=h.minX&&x<=h.maxX&&y>=h.minY&&y<=h.maxY)return modules.find(m=>m.id===h.id)}return null}
function drawFrameSystem(m,cx,cy,zoom){const sel=m.id===selected, main=sel?'#ff8a12':'#edf2f5',rail=sel?'rgba(255,155,34,.96)':'rgba(222,231,238,.78)',diag=sel?'rgba(255,122,0,.96)':'rgba(126,165,205,.82)',toe=sel?'rgba(255,122,0,.95)':'rgba(189,118,45,.86)',zTop=(m.niveles||1)*2;const xs=[m.x,m.x+m.largo],ys=[m.y,m.y+m.ancho];registerHit3D(m,cx,cy,zoom);for(const x of xs){for(const y of ys){drawBaseJack(x,y,cx,cy,zoom,sel);tube3D(project3D(x,y,0,cx,cy,zoom),project3D(x,y,zTop+.24,cx,cy,zoom),main,5,sel?7:2)}}for(let lvl=0;lvl<=m.niveles;lvl++){const z=lvl*2;for(const y of ys){tube3D(project3D(m.x,y,z,cx,cy,zoom),project3D(m.x+m.largo,y,z,cx,cy,zoom),rail,4,2);if(lvl<m.niveles){tube3D(project3D(m.x,y,z+1,cx,cy,zoom),project3D(m.x+m.largo,y,z+1,cx,cy,zoom),'rgba(210,220,230,.52)',2,1)}}for(const x of xs){tube3D(project3D(x,m.y,z,cx,cy,zoom),project3D(x,m.y+m.ancho,z,cx,cy,zoom),rail,3,1)}if(lvl>0){drawPlatform(m,z-.06,cx,cy,zoom,sel);drawToeBoard(m,z,cx,cy,zoom,sel)}}for(let lvl=0;lvl<m.niveles;lvl++){const z=lvl*2,z2=(lvl+1)*2;for(const y of ys){tube3D(project3D(m.x,y,z,cx,cy,zoom),project3D(m.x+m.largo,y,z2,cx,cy,zoom),diag,2.5,1);tube3D(project3D(m.x+m.largo,y,z,cx,cy,zoom),project3D(m.x,y,z2,cx,cy,zoom),diag,2.5,1)}}for(let lvl=0;lvl<m.niveles;lvl++){const z=lvl*2;for(const x of xs){for(let r=.45;r<1.85;r+=.45){tube3D(project3D(x,m.y,z+r,cx,cy,zoom),project3D(x,m.y+m.ancho,z+r,cx,cy,zoom),'rgba(238,244,248,.55)',1.4,0)}}}if(m.paso){const z=2;tube3D(project3D(m.x+.22,m.y,z,cx,cy,zoom),project3D(m.x+m.largo-.22,m.y,z,cx,cy,zoom),'#ff9b22',6,5);tube3D(project3D(m.x+.22,m.y+m.ancho,z,cx,cy,zoom),project3D(m.x+m.largo-.22,m.y+m.ancho,z,cx,cy,zoom),'#ff9b22',6,5)}}
function drawRinglockSystem(m,cx,cy,zoom){const sel=m.id===selected, main=sel?'#ff8a12':'#e5edf3',rail=sel?'rgba(255,155,34,.96)':'rgba(218,228,236,.80)',diag=sel?'rgba(255,122,0,.96)':'rgba(155,190,220,.82)',node=sel?'#ffb04a':'#9fb0bf',zTop=(m.niveles||1)*2;const xs=[m.x,m.x+m.largo],ys=[m.y,m.y+m.ancho];registerHit3D(m,cx,cy,zoom);for(const x of xs){for(const y of ys){drawBaseJack(x,y,cx,cy,zoom,sel);tube3D(project3D(x,y,0,cx,cy,zoom),project3D(x,y,zTop+.25,cx,cy,zoom),main,4.5,sel?7:2);for(let z=0;z<=zTop+.01;z+=.5){rosette3D(project3D(x,y,z,cx,cy,zoom),3.5,node)}}}for(let lvl=0;lvl<=m.niveles;lvl++){const z=lvl*2;for(const y of ys){tube3D(project3D(m.x,y,z,cx,cy,zoom),project3D(m.x+m.largo,y,z,cx,cy,zoom),rail,3.5,2)}for(const x of xs){tube3D(project3D(x,m.y,z,cx,cy,zoom),project3D(x,m.y+m.ancho,z,cx,cy,zoom),rail,3.5,2)}if(lvl>0){drawPlatform(m,z-.06,cx,cy,zoom,sel);drawToeBoard(m,z,cx,cy,zoom,sel)}if(lvl<m.niveles){const zMid=z+1;for(const y of ys){tube3D(project3D(m.x,y,zMid,cx,cy,zoom),project3D(m.x+m.largo,y,zMid,cx,cy,zoom),'rgba(210,220,230,.46)',2,1)}}}for(let lvl=0;lvl<m.niveles;lvl++){const z=lvl*2,z2=(lvl+1)*2;tube3D(project3D(m.x,m.y,z,cx,cy,zoom),project3D(m.x+m.largo,m.y+m.ancho,z2,cx,cy,zoom),diag,2.4,1);tube3D(project3D(m.x+m.largo,m.y,z,cx,cy,zoom),project3D(m.x,m.y+m.ancho,z2,cx,cy,zoom),diag,2.4,1);tube3D(project3D(m.x,m.y+m.ancho,z,cx,cy,zoom),project3D(m.x+m.largo,m.y,z2,cx,cy,zoom),'rgba(140,170,202,.58)',1.8,0)}}
let threeReady=false, threeScene=null, threeCamera=null, threeRenderer=null, threeControls=null, threeRoot=null, threeRaycaster=null, threeMouse=null, threeDrag=null, threePlane=null, threeNeedsBuild=true;
const THREE_MATERIALS={};
function ensureThree(){
  if(threeReady || !window.THREE || !THREE.OrbitControls) return threeReady;
  threeScene=new THREE.Scene();
  threeScene.background=new THREE.Color(0x06080b);
  threeCamera=new THREE.PerspectiveCamera(45,1,.1,1000);
  threeCamera.up.set(0,0,1);threeCamera.position.set(7,-9,6.2);
  threeRenderer=new THREE.WebGLRenderer({canvas:canvas3d,antialias:true,alpha:false,powerPreference:'high-performance'});
  threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  threeRenderer.shadowMap.enabled=true;
  threeRenderer.shadowMap.type=THREE.PCFSoftShadowMap;
  threeControls=new THREE.OrbitControls(threeCamera,canvas3d);
  threeControls.enableDamping=true;
  threeControls.dampingFactor=.08;
  threeControls.screenSpacePanning=true;
  threeControls.minDistance=3;
  threeControls.maxDistance=70;
  threeControls.maxPolarAngle=Math.PI*.49;threeControls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN};
  threeRaycaster=new THREE.Raycaster();
  threeMouse=new THREE.Vector2();
  threePlane=new THREE.Plane(new THREE.Vector3(0,0,1),0);
  THREE_MATERIALS.galv=new THREE.MeshStandardMaterial({color:0xd7dde2,metalness:.82,roughness:.22});
  THREE_MATERIALS.darkGalv=new THREE.MeshStandardMaterial({color:0x8f9aa3,metalness:.82,roughness:.28});
  THREE_MATERIALS.orange=new THREE.MeshStandardMaterial({color:0xff7a00,metalness:.45,roughness:.20,emissive:0x2f1200});
  THREE_MATERIALS.platform=new THREE.MeshStandardMaterial({color:0x8b959d,metalness:.78,roughness:.28});
  THREE_MATERIALS.platformDark=new THREE.MeshStandardMaterial({color:0x2b3136,metalness:.70,roughness:.36});
  THREE_MATERIALS.hatchWood=new THREE.MeshStandardMaterial({color:0x8a6a3c,metalness:.10,roughness:.55});
  THREE_MATERIALS.wood=new THREE.MeshStandardMaterial({color:0x8a6038,metalness:.05,roughness:.62});
  THREE_MATERIALS.node=new THREE.MeshStandardMaterial({color:0x303941,metalness:.86,roughness:.22});
  THREE_MATERIALS.black=new THREE.MeshStandardMaterial({color:0x15191d,metalness:.75,roughness:.30});
  THREE_MATERIALS.toe=new THREE.MeshStandardMaterial({color:0xbb6a20,metalness:.2,roughness:.48});
  THREE_MATERIALS.dorpaYellow=new THREE.MeshStandardMaterial({color:0xf5b400,metalness:.32,roughness:.26,emissive:0x1a0d00});
  THREE_MATERIALS.dorpaBlack=new THREE.MeshStandardMaterial({color:0x101214,metalness:.55,roughness:.38});
  THREE_MATERIALS.brioBlue=new THREE.MeshStandardMaterial({color:0x2f526d,metalness:.72,roughness:.24});
  THREE_MATERIALS.brioNode=new THREE.MeshStandardMaterial({color:0x202a32,metalness:.90,roughness:.20});
  THREE_MATERIALS.floor=new THREE.MeshStandardMaterial({color:0x101418,metalness:.15,roughness:.7});
  THREE_MATERIALS.rubber=new THREE.MeshStandardMaterial({color:0x070809,metalness:.25,roughness:.65});
  THREE_MATERIALS.safetyRed=new THREE.MeshStandardMaterial({color:0xb3261e,metalness:.28,roughness:.36});
  THREE_MATERIALS.brioWedge=new THREE.MeshStandardMaterial({color:0x5b6b78,metalness:.86,roughness:.22});
  THREE_MATERIALS.selection=new THREE.MeshBasicMaterial({color:0xff8a12,transparent:true,opacity:.11,depthWrite:false});
  const hemi=new THREE.HemisphereLight(0xffffff,0x17191d,1.25);threeScene.add(hemi);
  const key=new THREE.DirectionalLight(0xffffff,1.75);key.position.set(5,-7,10);key.castShadow=true;key.shadow.mapSize.set(1024,1024);threeScene.add(key);
  const rim=new THREE.DirectionalLight(0xff7a00,.45);rim.position.set(-6,5,4);threeScene.add(rim);
  threeRoot=new THREE.Group();threeScene.add(threeRoot);
  const grid=new THREE.GridHelper(80,80,0xff7a00,0x26313a);grid.rotation.x=Math.PI/2;grid.material.opacity=.22;grid.material.transparent=true;threeScene.add(grid);
  animateThree();threeReady=true;resizeThree();return true;
}
function resizeThree(){if(!threeRenderer||!threeCamera)return;const r=stage.getBoundingClientRect();const w=Math.max(1,r.width),h=Math.max(1,r.height);threeRenderer.setSize(w,h,false);threeCamera.aspect=w/h;threeCamera.updateProjectionMatrix();}
function animateThree(){requestAnimationFrame(animateThree);if(!threeReady)return;if(threeControls)threeControls.update();if(threeRenderer)threeRenderer.render(threeScene,threeCamera)}
function clearThreeRoot(){if(!threeRoot)return;while(threeRoot.children.length){const o=threeRoot.children.pop();o.traverse?.(c=>{if(c.geometry)c.geometry.dispose?.()});}}
function tagModuleMeshes(group,id){group.traverse(o=>{o.userData=o.userData||{};o.userData.moduleId=id;});return group}
function safeThreeError(msg){const c=canvas3d.getContext('2d');const w=stage.clientWidth,h=stage.clientHeight;c.clearRect(0,0,w,h);c.fillStyle='#06080b';c.fillRect(0,0,w,h);c.fillStyle='#ff9b22';c.font='900 18px Arial';c.fillText('3D no iniciado',30,48);c.fillStyle='#d8dee5';c.font='700 13px Arial';c.fillText(msg||'Revisa consola o conexión a Three.js.',30,76);}
function matFor(m,base){return m.id===selected?THREE_MATERIALS.orange:base}
function tubeBetween(a,b,r,mat,segments=12){const va=new THREE.Vector3(a[0],a[1],a[2]),vb=new THREE.Vector3(b[0],b[1],b[2]);const mid=va.clone().add(vb).multiplyScalar(.5);const len=va.distanceTo(vb);const geo=new THREE.CylinderGeometry(r,r,len,segments);const mesh=new THREE.Mesh(geo,mat);mesh.position.copy(mid);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vb.clone().sub(va).normalize());mesh.castShadow=true;mesh.receiveShadow=true;return mesh}
function boxPart(x,y,z,w,d,h,mat){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,d,h),mat);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;return mesh}

let KAYN_LOGO_MAT=null;
function getKaynLogoMaterial(){
  if(KAYN_LOGO_MAT)return KAYN_LOGO_MAT;
  const c=document.createElement('canvas');c.width=256;c.height=96;const g=c.getContext('2d');
  g.clearRect(0,0,c.width,c.height);g.fillStyle='#ffffff';g.font='900 44px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('KAYN',128,48);
  const tex=new THREE.CanvasTexture(c);tex.needsUpdate=true;
  KAYN_LOGO_MAT=new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide});return KAYN_LOGO_MAT;
}
function addToeBoardFront(group,m,z,sel){
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.dorpaYellow;
  const y=m.y;
  group.add(boxPart(m.x+m.largo/2,y,z+.16,m.largo-.10,.055,.22,mat));
  const logo=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(1.05,m.largo*.38),.28),getKaynLogoMaterial());
  logo.position.set(m.x+m.largo/2,y-.032,z+.165);logo.rotation.x=Math.PI/2;logo.userData.ignorePick=true;group.add(logo);
}

function addToeBoardAtY(group,m,y,z,sel){
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.dorpaYellow;
  group.add(boxPart(m.x+m.largo/2,y,z+.16,m.largo-.10,.055,.22,mat));
  const logo=new THREE.Mesh(new THREE.PlaneGeometry(Math.min(1.05,m.largo*.38),.28),getKaynLogoMaterial());
  logo.position.set(m.x+m.largo/2,y+(y<m.y?-0.032:0.032),z+.165);logo.rotation.x=Math.PI/2;logo.userData.ignorePick=true;group.add(logo);
}
function addGuardrailFeetAndRails(group,x1,x2,y,z,sel){
  // Pie de barandilla DORPA: 1 m real, siempre con 2 barandillas.
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.galv;
  const rail=sel?THREE_MATERIALS.orange:THREE_MATERIALS.darkGalv;
  for(const x of [x1,x2]){
    group.add(tubeBetween([x,y,z],[x,y,z+1.0],.032,mat,12));
    group.add(tubeBetween([x,y-.045,z+.62],[x,y+.045,z+.62],.012,rail,8));
    group.add(tubeBetween([x,y-.045,z+.96],[x,y+.045,z+.96],.012,rail,8));
  }
  group.add(tubeBetween([x1,y,z+.62],[x2,y,z+.62],.024,rail,10));
  group.add(tubeBetween([x1,y,z+.96],[x2,y,z+.96],.024,rail,10));
}
function accessoryActiveOnLevel(m,level){
  const men=m.mensulas||{}, amp=m.amplias||{};
  const menLv=m.mensulaNiveles||{}, ampLv=m.ampliaNiveles||{};
  for(const side of ['left','right','top','bottom']){
    if(men[side]&&accessoryLevelList(m,menLv,side).includes(level))return true;
    if(amp[side]&&accessoryLevelList(m,ampLv,side).includes(level))return true;
  }
  return false;
}
function addPlatform(group,m,z,mat){const parts=Math.max(2,Math.round(m.ancho/.32));for(let i=0;i<parts;i++){const y=m.y+(i+.5)*m.ancho/parts;group.add(boxPart(m.x+m.largo/2,y,z,m.largo-.08,m.ancho/parts-.035,.08,mat));}for(let x=m.x+.35;x<m.x+m.largo;x+=.55){group.add(boxPart(x,m.y+m.ancho/2,z+.055,.035,m.ancho,.045,THREE_MATERIALS.darkGalv));}}
function addDorpaPlatform(group,x1,x2,y1,y2,z,sel){
  // Plataforma DORPA/ULMA realista: fina, metálica y perforada. Sin aspecto LEGO.
  const L=(x2-x1), W=(y2-y1), mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.platform;
  group.add(boxPart((x1+x2)/2,(y1+y2)/2,z+.035,L-.10,W-.06,.045,mat));
  // canto lateral muy fino galvanizado
  group.add(boxPart((x1+x2)/2,y1+.025,z+.07,L-.12,.035,.055,THREE_MATERIALS.darkGalv));
  group.add(boxPart((x1+x2)/2,y2-.025,z+.07,L-.12,.035,.055,THREE_MATERIALS.darkGalv));
  group.add(boxPart(x1+.035,(y1+y2)/2,z+.07,.035,W-.08,.055,THREE_MATERIALS.darkGalv));
  group.add(boxPart(x2-.035,(y1+y2)/2,z+.07,.035,W-.08,.055,THREE_MATERIALS.darkGalv));
  // nervios longitudinales sutiles
  for(let y=y1+.16;y<y2-.08;y+=.16){group.add(boxPart((x1+x2)/2,y,z+.085,L-.18,.012,.018,THREE_MATERIALS.platformDark));}
  for(let x=x1+.42;x<x2-.25;x+=.42){group.add(boxPart(x,(y1+y2)/2,z+.088,.016,W-.14,.018,THREE_MATERIALS.platformDark));}
  // perforaciones visuales pequeñas: discos oscuros muy bajos sobre la chapa
  for(let x=x1+.35;x<x2-.35;x+=.38){
    for(let y=y1+.14;y<y2-.12;y+=.13){
      const hole=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.004,8),THREE_MATERIALS.rubber);
      hole.rotation.x=Math.PI/2; hole.position.set(x,y,z+.112); hole.userData.ignorePick=true; group.add(hole);
    }
  }
}

function addBrioPlatform(group,x1,x2,y1,y2,z,sel){
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.brioBlue;
  group.add(boxPart((x1+x2)/2,(y1+y2)/2,z+.015,(x2-x1)-.10,(y2-y1)-.08,.085,mat));
  for(let y=y1+.18;y<y2-.05;y+=.24) group.add(tubeBetween([x1+.08,y,z+.085],[x2-.08,y,z+.085],.012,THREE_MATERIALS.galv,8));
}
function addCoupler(group,x,y,z,sel){
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.darkGalv;
  group.add(boxPart(x,y,z,.13,.08,.09,mat));
}
function addBaseJack(group,x,y,sel){const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.galv;group.add(tubeBetween([x,y,-.34],[x,y,.24],.035,mat));group.add(boxPart(x,y,-.36,.42,.28,.035,mat));group.add(boxPart(x,y,-.04,.18,.18,.055,sel?THREE_MATERIALS.orange:THREE_MATERIALS.darkGalv));group.add(tubeBetween([x-.11,y,-.18],[x+.11,y,-.18],.009,THREE_MATERIALS.darkGalv,8));}
function addRosette(group,x,y,z,mat){const g=new THREE.Group();const ring=new THREE.Mesh(new THREE.CylinderGeometry(.145,.145,.025,24),mat);ring.rotation.x=Math.PI/2;g.add(ring);for(let i=0;i<8;i++){const a=i*Math.PI/4;const plate=boxPart(Math.cos(a)*.11,Math.sin(a)*.11,0,.13,.026,.018,mat);plate.rotation.z=a;g.add(plate)}g.position.set(x,y,z);group.add(g)}

function addDorpaDeckDetails(group,x1,x2,y1,y2,z,sel){
  // Nervios y perforaciones visuales ligeras: dan aspecto de plataforma real sin cargar demasiado.
  const ribMat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.dorpaYellow;
  const dark=THREE_MATERIALS.rubber;
  for(let x=x1+.35;x<x2-.25;x+=.42){
    group.add(boxPart(x,(y1+y2)/2,z+.142,.028,(y2-y1)-.16,.022,ribMat));
  }
  for(let x=x1+.55;x<x2-.35;x+=.55){
    for(let y=y1+.18;y<y2-.15;y+=.18){
      const hole=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.008,10),dark);
      hole.rotation.x=Math.PI/2; hole.position.set(x,y,z+.162); hole.receiveShadow=true; group.add(hole);
    }
  }
}
function addDorpaFramePins(group,x,y,z,sel){
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.darkGalv;
  group.add(tubeBetween([x-.09,y,z],[x+.09,y,z],.012,mat,8));
  group.add(tubeBetween([x,y-.09,z],[x,y+.09,z],.012,mat,8));
}
function addClampAt(group,x,y,z,sel){
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.darkGalv;
  const c=boxPart(x,y,z,.12,.045,.07,mat); c.rotation.z=.35; group.add(c);
}
function addBrioWedgeHead(group,x,y,z,angle,sel){
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.brioWedge;
  const a=boxPart(x,y,z,.18,.055,.08,mat);a.rotation.z=angle;group.add(a);
  const b=boxPart(x,y,z-.035,.075,.035,.13,mat);b.rotation.z=angle;group.add(b);
}
function addModuleAxisShadow(group,m){
  const shadow=new THREE.Mesh(new THREE.BoxGeometry(m.largo+.2,m.ancho+.2,.012),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.20,depthWrite:false}));
  shadow.position.set(m.x+m.largo/2,m.y+m.ancho/2,-.325); shadow.userData.ignorePick=true; group.add(shadow);
}

function addGuardRails(group,m,z,mat){
  const ys=[m.y,m.y+m.ancho];
  for(const y of ys){
    group.add(tubeBetween([m.x,y,z+.95],[m.x+m.largo,y,z+.95],.026,mat,10));
    group.add(tubeBetween([m.x,y,z+1.45],[m.x+m.largo,y,z+1.45],.026,mat,10));
  }
}
function addToeBoards(group,m,z,mat){
  const ys=[m.y,m.y+m.ancho];
  for(const y of ys) group.add(boxPart(m.x+m.largo/2,y,z+.16,m.largo-.08,.055,.22,mat));
}
function addFrameSide(group,x,m,z,mat){
  // Marco DORPA limpio: solo postes y travesaños principales.
  // Sin diagonales laterales ni barras laterales falsas.
  group.add(tubeBetween([x,m.y,z],[x,m.y+m.ancho,z],.04,mat,12));
  group.add(tubeBetween([x,m.y,z+2],[x,m.y+m.ancho,z+2],.04,mat,12));
  group.add(tubeBetween([x,m.y,z],[x,m.y,z+2.05],.052,mat,14));
  group.add(tubeBetween([x,m.y+m.ancho,z],[x,m.y+m.ancho,z+2.05],.052,mat,14));
  addDorpaFramePins(group,x,m.y,z+2.02,mat===THREE_MATERIALS.orange);
  addDorpaFramePins(group,x,m.y+m.ancho,z+2.02,mat===THREE_MATERIALS.orange);
}

function addDorpaLadderPlatform(group,m,z,sel,lvl=1){
  // Plataforma escalera real: plataforma normal + trampilla pequeña lateral + escalera inclinada dentro del módulo.
  // Cada nivel alterna el sentido como las diagonales.
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.galv;
  const hatchW=Math.min(.62,m.largo*.22), hatchD=Math.min(.38,m.ancho*.58);
  const flip=(lvl%2===0);
  const hx=m.x+m.largo*(flip?.38:.62), hy=m.y+m.ancho*.52;
  group.add(boxPart(hx,hy,z+.125,hatchW,hatchD,.018,THREE_MATERIALS.rubber));
  const hatch=boxPart(hx+(flip?hatchW*.10:-hatchW*.10),hy-hatchD*.52,z+.52,hatchW*.78,.032,.62,THREE_MATERIALS.hatchWood);
  hatch.rotation.y=(flip?-1:1)*Math.PI*.10; group.add(hatch);
  group.add(boxPart(hx-hatchW*.28,hy-hatchD*.32,z+.22,.08,.035,.035,THREE_MATERIALS.darkGalv));
  group.add(boxPart(hx+hatchW*.28,hy-hatchD*.32,z+.22,.08,.035,.035,THREE_MATERIALS.darkGalv));
  const topX=hx, topY=hy, topZ=z+.05;
  const botX=flip?Math.min(m.x+m.largo-.45,hx+m.largo*.28):Math.max(m.x+.45,hx-m.largo*.28);
  const botY=hy, botZ=Math.max(.12,z-1.55);
  const off=.13;
  group.add(tubeBetween([botX,botY-off,botZ],[topX,topY-off,topZ],.018,mat,8));
  group.add(tubeBetween([botX,botY+off,botZ],[topX,topY+off,topZ],.018,mat,8));
  for(let k=0;k<5;k++){
    const t=(k+1)/6;
    const x=botX+(topX-botX)*t, zz=botZ+(topZ-botZ)*t;
    group.add(tubeBetween([x,botY-off,zz],[x,botY+off,zz],.013,mat,8));
  }
}
function addDorpaPassFrame(group,m,sel){
  // Marco de paso DORPA: ancho 1,50 visual, hueco inferior libre y travesaño robusto arriba.
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.galv;
  const y1=m.y, y2=m.y+m.ancho, z=0;
  for(const x of [m.x,m.x+m.largo]){
    group.add(tubeBetween([x,y1,z],[x,y1,z+2.35],.065,mat,16));
    group.add(tubeBetween([x,y2,z],[x,y2,z+2.35],.065,mat,16));
    group.add(tubeBetween([x,y1,z+2.25],[x,y2,z+2.25],.055,mat,14));
  }
  for(const y of [y1,y2]){
    group.add(tubeBetween([m.x,y,2.25],[m.x+m.largo,y,2.25],.060,mat,16));
    group.add(tubeBetween([m.x,y,2.00],[m.x+m.largo,y,2.00],.040,mat,12));
  }
  // pequeñas cartelas superiores para que se lea como marco de paso, sin meter diagonal si no se ha elegido.
  group.add(tubeBetween([m.x+.10,y1,2.0],[m.x+.65,y1,2.35],.026,mat,10));
  group.add(tubeBetween([m.x+m.largo-.10,y1,2.0],[m.x+m.largo-.65,y1,2.35],.026,mat,10));
}
function addDorpaSideClosure(group,m,side,z,sel){
  // Cierre lateral real: pequeño, centrado, tubular; no reja.
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.galv;
  const x=side==='left'?m.x:m.x+m.largo;
  const yOuter=m.y+m.ancho/2;
  const yIn1=yOuter-.22, yIn2=yOuter+.22;
  const zc=z+1.05, h=.46;
  group.add(tubeBetween([x,yIn1,zc-h/2],[x,yIn2,zc-h/2],.026,mat,10));
  group.add(tubeBetween([x,yIn1,zc+h/2],[x,yIn2,zc+h/2],.026,mat,10));
  group.add(tubeBetween([x,yIn1,zc-h/2],[x,yIn1,zc+h/2],.026,mat,10));
  group.add(tubeBetween([x,yIn2,zc-h/2],[x,yIn2,zc+h/2],.026,mat,10));
  // Sin barra central flotante: el cierre queda limpio como pieza tubular real.
}
function addDorpaBracket(group,m,side,z,sel,isWide=false){
  // Ménsula / amplia DORPA: suplemento por FUERA del marco, a ras de plataforma superior.
  // Amplia = misma forma que ménsula, más larga y con 2 plataformas.
  const mat=sel?THREE_MATERIALS.orange:THREE_MATERIALS.galv;
  const out=isWide?1.05:.42;
  const yBase=side==='left'?m.y:m.y+m.ancho;
  const dir=side==='left'?-1:1;
  const yOut=yBase+dir*out;
  const zTop=z+.02;
  group.add(tubeBetween([m.x+.10,yBase,zTop],[m.x+.10,yOut,zTop],.030,mat,10));
  group.add(tubeBetween([m.x+m.largo-.10,yBase,zTop],[m.x+m.largo-.10,yOut,zTop],.030,mat,10));
  group.add(tubeBetween([m.x+.15,yOut,zTop],[m.x+.15,yBase,zTop-.52],.025,mat,10));
  group.add(tubeBetween([m.x+m.largo-.15,yOut,zTop],[m.x+m.largo-.15,yBase,zTop-.52],.025,mat,10));
  const low=Math.min(yBase,yOut)+.04, high=Math.max(yBase,yOut)-.04;
  if(isWide){
    const mid=(low+high)/2;
    addDorpaPlatform(group,m.x+.10,m.x+m.largo-.10,low,mid-.025,zTop-.02,sel);
    addDorpaPlatform(group,m.x+.10,m.x+m.largo-.10,mid+.025,high,zTop-.02,sel);
  }else{
    addDorpaPlatform(group,m.x+.10,m.x+m.largo-.10,low,high,zTop-.02,sel);
  }
  // Al poner ménsula o amplia, el rodapié frontal pasa al exterior del suplemento.
  addToeBoardAtY(group,m,yOut,zTop,sel);
  // Automático: pie de barandilla de 1 m + 2 barandillas en ménsulas y amplias.
  addGuardrailFeetAndRails(group,m.x+.12,m.x+m.largo-.12,yOut,zTop+.18,sel);
}

function addSelectionBox(group,m){
  if(m.id!==selected)return;
  const top=(m.niveles||1)*2;
  const box=new THREE.Mesh(new THREE.BoxGeometry(m.largo+.16,m.ancho+.16,top+.32),THREE_MATERIALS.selection);
  box.position.set(m.x+m.largo/2,m.y+m.ancho/2,top/2);
  box.userData.ignorePick=true;
  group.add(box);
  const edges=new THREE.EdgesGeometry(box.geometry);
  const line=new THREE.LineSegments(edges,new THREE.LineBasicMaterial({color:0xff8a12,transparent:true,opacity:.9}));
  line.position.copy(box.position);
  line.userData.ignorePick=true;
  group.add(line);
}

function makeModuleGroup(m){
  const g=new THREE.Group();
  g.userData.moduleId=m.id;
  const sel=m.id===selected;
  const top=(m.niveles||1)*2;
  const xs=[m.x,m.x+m.largo], ys=[m.y,m.y+m.ancho];
  const main=matFor(m,THREE_MATERIALS.galv), rail=matFor(m,THREE_MATERIALS.darkGalv), diag=matFor(m,THREE_MATERIALS.darkGalv);
  addModuleAxisShadow(g,m);

  if((m.sistema||currentSystem())==='BRIO'){
    // MULTIDIRECCIONAL BRIO: montantes independientes, rosetas cada 0,50 m, largueros, diagonales y plataformas industriales.
    const brioMain=matFor(m,THREE_MATERIALS.galv), brioRail=matFor(m,THREE_MATERIALS.brioBlue), brioDiag=matFor(m,THREE_MATERIALS.darkGalv);
    for(const x of xs)for(const y of ys){
      addBaseJack(g,x,y,sel);
      g.add(tubeBetween([x,y,0],[x,y,top+.32],.046,brioMain,18));
      for(let z=0;z<=top+.01;z+=.5) addRosette(g,x,y,z,sel?THREE_MATERIALS.orange:THREE_MATERIALS.brioNode);
    }
    for(let lvl=0;lvl<=m.niveles;lvl++){
      const z=lvl*2;
      for(const y of ys){
        g.add(tubeBetween([m.x,y,z],[m.x+m.largo,y,z],.038,brioRail,14));
        addCoupler(g,m.x,y,z,sel);addCoupler(g,m.x+m.largo,y,z,sel);addBrioWedgeHead(g,m.x+.11,y,z,0,sel);addBrioWedgeHead(g,m.x+m.largo-.11,y,z,0,sel);
      }
      for(const x of xs){
        g.add(tubeBetween([x,m.y,z],[x,m.y+m.ancho,z],.038,brioRail,14));
        addCoupler(g,x,m.y,z,sel);addCoupler(g,x,m.y+m.ancho,z,sel);addBrioWedgeHead(g,x,m.y+.09,z,Math.PI/2,sel);addBrioWedgeHead(g,x,m.y+m.ancho-.09,z,Math.PI/2,sel);
      }
      if(lvl>0){
        addBrioPlatform(g,m.x,m.x+m.largo,m.y,m.y+m.ancho,z-.08,sel);
        addToeBoards(g,m,z,sel?THREE_MATERIALS.orange:THREE_MATERIALS.toe);
        addGuardRails(g,m,z,brioRail);
      }
      if(lvl<m.niveles){
        const mid=z+1;
        for(const y of ys) g.add(tubeBetween([m.x,y,mid],[m.x+m.largo,y,mid],.023,brioRail,10));
      }
    }
    for(let lvl=0;lvl<m.niveles;lvl++){
      const z=lvl*2,z2=(lvl+1)*2;
      // BRIO sí puede triangular en volumen porque el sistema sale de rosetas.
      g.add(tubeBetween([m.x,m.y,z+.05],[m.x+m.largo,m.y,z2-.05],.025,brioDiag,10));
      g.add(tubeBetween([m.x+m.largo,m.y+m.ancho,z+.05],[m.x,m.y+m.ancho,z2-.05],.025,brioDiag,10));
      g.add(tubeBetween([m.x,m.y+m.ancho,z+.05],[m.x+m.largo,m.y,z2-.05],.020,THREE_MATERIALS.darkGalv,10));
    }
  }else{
    // TUBULAR DORPA: el 3D lee exactamente el plano 2D.
    const isPaso=(m.tipo==='paso'||m.tipo==='paso_diagonal'||m.paso);
    const isDiagonal=(m.tipo==='diagonal'||m.tipo==='diagonal_escalera'||m.tipo==='paso_diagonal');
    const isStair=(m.tipo==='escalera'||m.tipo==='diagonal_escalera');
    const bay=Math.max(1.5,Math.min(3,parseFloat(genModulo?.value||3)));
    let frameXs=[];
    if(isPaso){
      frameXs=[m.x,m.x+m.largo];
    }else{
      for(let x=m.x;x<m.x+m.largo-.01;x+=bay) frameXs.push(x);
      if(frameXs[frameXs.length-1]!==m.x+m.largo) frameXs.push(m.x+m.largo);
    }
    frameXs=[...new Set(frameXs.map(v=>Number(v.toFixed(3))))];

    if(isPaso){
      addDorpaPassFrame(g,m,sel);
      for(const x of frameXs) for(const y of ys) addBaseJack(g,x,y,sel);
    }else{
      // Marcos DORPA transversales: postes + travesaños principales, sin barras laterales falsas.
      for(const x of frameXs){
        for(let lvl=0;lvl<m.niveles;lvl++) addFrameSide(g,x,m,lvl*2,main);
        for(const y of ys) addBaseJack(g,x,y,sel);
      }
    }

    // Barandillas DORPA: por defecto solo 2 barras exteriores por nivel.
    // El marco de paso mantiene sus barras propias; y opcionalmente se pueden activar 2 barras interiores.
    for(let lvl=0;lvl<m.niveles;lvl++){
      const z=lvl*2;
      const railYs=(isPaso||m.barrasInteriores)?ys:[m.y];
      for(const y of railYs){
        g.add(tubeBetween([m.x,y,z+.82],[m.x+m.largo,y,z+.82],.023,rail,10));
        g.add(tubeBetween([m.x,y,z+1.22],[m.x+m.largo,y,z+1.22],.023,rail,10));
      }
    }
    // Plataformas: normales en niveles útiles; escalera en todos los niveles del módulo de escalera.
    for(let lvl=1;lvl<=m.niveles;lvl++){
      const z=lvl*2;
      const drawThisLevel=isStair ? true : (lvl<m.niveles);
      if(drawThisLevel){
        addDorpaPlatform(g,m.x,m.x+m.largo,m.y,m.y+m.ancho,z-.08,sel);
        if(isStair) addDorpaLadderPlatform(g,m,z-.08,sel,lvl);
        // Rodapié DORPA: solo frontal, salvo si ese nivel tiene ménsula/amplia; entonces pasa al exterior del suplemento.
        if(!accessoryActiveOnLevel(m,lvl)) addToeBoardFront(g,m,z,sel);
      }
    }


    if(m.piesBarandilla){
      const zGuard=Math.max(2,m.niveles*2)+.18;
      addGuardrailFeetAndRails(g,m.x+.10,m.x+m.largo-.10,m.y,zGuard,sel);
    }

    // Si el módulo tiene ménsulas/amplias, las plataformas del módulo principal se mantienen visibles.
    if(Object.values(m.mensulas||{}).some(Boolean)||Object.values(m.amplias||{}).some(Boolean)){
      for(let lvl=1;lvl<=Math.max(1,m.niveles);lvl++){
        const z=lvl*2-.08;
        addDorpaPlatform(g,m.x,m.x+m.largo,m.y,m.y+m.ancho,z,sel);
      }
    }

    // Marco de paso: siempre 4 plataformas normales arriba, nunca escalera.
    if(isPaso){
      const z=2-.08;
      const mid=(m.y+m.y+m.ancho)/2;
      addDorpaPlatform(g,m.x,m.x+m.largo,m.y,mid,z,sel);
      addDorpaPlatform(g,m.x,m.x+m.largo,mid,m.y+m.ancho,z,sel);
    }

    // Diagonales DORPA: solo si el 2D tiene diagonal. Una cara, sin laterales, sin X.
    if(isDiagonal){
      const exteriorY=m.y;
      const dorpaDiag=sel?THREE_MATERIALS.orange:THREE_MATERIALS.safetyRed;
      for(let lvl=0;lvl<m.niveles;lvl++){
        const z=lvl*2,z2=(lvl+1)*2;
        const down=(lvl%2===0);
        for(let i=0;i<frameXs.length-1;i++){
          const x1=frameXs[i], x2=frameXs[i+1];
          if(down){
            g.add(tubeBetween([x1,exteriorY,z2-.10],[x2,exteriorY,z+.10],.028,dorpaDiag,12));
            addClampAt(g,x1,exteriorY,z2-.10,sel); addClampAt(g,x2,exteriorY,z+.10,sel);
          }else{
            g.add(tubeBetween([x1,exteriorY,z+.10],[x2,exteriorY,z2-.10],.028,dorpaDiag,12));
            addClampAt(g,x1,exteriorY,z+.10,sel); addClampAt(g,x2,exteriorY,z2-.10,sel);
          }
        }
      }
    }

    // Accesorios del 2D replicados en 3D.
    const men=m.mensulas||{}, amp=m.amplias||{}, cier=m.cierres||{};
    const menLevels=m.mensulaNiveles||{}, ampLevels=m.ampliaNiveles||{};
    const addSupplementsForSide=(store,levels,side,realSide,isWide)=>{
      if(!store[side])return;
      accessoryLevelList(m,levels,side).forEach(level=>{
        const z=Math.max(2,level*2); // parte alta del marco, a ras de plataforma del nivel elegido
        addDorpaBracket(g,m,realSide,z,sel,isWide);
      });
    };
    addSupplementsForSide(men,menLevels,'left','left',false);
    addSupplementsForSide(men,menLevels,'right','right',false);
    addSupplementsForSide(men,menLevels,'top','left',false);
    addSupplementsForSide(men,menLevels,'bottom','right',false);
    // Amplia: misma lógica que ménsula, pero más larga y con 2 plataformas.
    addSupplementsForSide(amp,ampLevels,'left','left',true);
    addSupplementsForSide(amp,ampLevels,'right','right',true);
    addSupplementsForSide(amp,ampLevels,'top','left',true);
    addSupplementsForSide(amp,ampLevels,'bottom','right',true);
    for(let lvl=0;lvl<m.niveles;lvl++){
      const z=lvl*2;
      if(cier.left) addDorpaSideClosure(g,m,'left',z,sel);
      if(cier.right) addDorpaSideClosure(g,m,'right',z,sel);
    }
  }
  addSelectionBox(g,m);
  const box=new THREE.Box3().setFromObject(g);g.userData.box=box;return tagModuleMeshes(g,m.id);
}
function rebuildThree(){if(!ensureThree())return;clearThreeRoot();const floor=boxPart(0,0,-.34,80,80,.02,THREE_MATERIALS.floor);floor.receiveShadow=true;floor.userData.ignorePick=true;threeRoot.add(floor);modules.filter(m=>m.estado!=='Oculto').forEach(m=>threeRoot.add(makeModuleGroup(m)));fitCameraToScaffold();threeNeedsBuild=false;}
function fitCameraToScaffold(){const active=modules.filter(m=>m.estado!=='Oculto');if(!active.length||!threeControls||!threeCamera)return;const minX=Math.min(...active.map(m=>m.x)),maxX=Math.max(...active.map(m=>m.x+m.largo)),minY=Math.min(...active.map(m=>m.y)),maxY=Math.max(...active.map(m=>m.y+m.ancho)),maxZ=Math.max(...active.map(m=>(m.niveles||1)*2));const cx=(minX+maxX)/2,cy=(minY+maxY)/2,cz=maxZ/2;if(!threeCamera.userData.fitted){threeControls.target.set(cx,cy,cz);threeCamera.position.set(cx+Math.max(6,(maxX-minX)*.75),cy-Math.max(8,(maxX-minX)*.85),Math.max(5,cz+5));threeCamera.userData.fitted=true}}
function reset3DCamera(){if(!ensureThree()){toast('3D cargando');return}threeCamera.userData.fitted=false;fitCameraToScaffold();threeControls.update();toast('Cámara 3D centrada')}
function draw3D(w,h){try{if(!window.THREE || !THREE.OrbitControls){safeThreeError('Cargando Three.js desde CDN... Si tarda, revisa conexión.');setTimeout(()=>{if(viewMode==='3d')drawAll()},800);return}ensureThree();rebuildThree();}catch(err){console.error('[KAYN 3D]',err);safeThreeError(err.message||'Error interno del motor 3D');}}
function setMouse3D(e){const r=canvas3d.getBoundingClientRect();threeMouse.x=((e.clientX-r.left)/r.width)*2-1;threeMouse.y=-((e.clientY-r.top)/r.height)*2+1;}
function pickModule3D(e){if(!ensureThree())return null;setMouse3D(e);threeRaycaster.setFromCamera(threeMouse,threeCamera);const hits=threeRaycaster.intersectObjects(threeRoot.children,true);for(const h of hits){let o=h.object;if(o.userData?.ignorePick)continue;while(o&&o!==threeRoot){if(o.userData?.moduleId)return modules.find(m=>m.id===o.userData.moduleId);o=o.parent}}return null}
function intersectGround3D(e){setMouse3D(e);threeRaycaster.setFromCamera(threeMouse,threeCamera);const p=new THREE.Vector3();threeRaycaster.ray.intersectPlane(threePlane,p);return p}


function calcBreakdown(){
  const bd={};
  const add=(k,q,w=0)=>{if(!bd[k])bd[k]={qty:0,weight:0};bd[k].qty+=Math.round(q);bd[k].weight+=Math.round(q*w*10)/10};
  modules.forEach(m=>{
    if(m.estado==='Oculto')return;
    const len=m.largo.toFixed(2)+' m', n=Number(m.niveles)||1, sys=m.sistema||currentSystem();
    if(sys==='BRIO'){
      add('BRIO montantes con roseta',4*(n+1),7.5);
      add('BRIO largueros '+len,2*(n+1),5.5);
      add('BRIO plataformas industriales '+len,n,23);
      if(m.tipo==='diagonal'||m.tipo==='diagonal_escalera')add('BRIO diagonales '+len,n*2,6.8);
      add('BRIO bases regulables',4,4.5);
      return;
    }

    // DORPA: lógica de despiece del plano 2D.
    if(m.tipo==='paso'||m.tipo==='paso_diagonal'){
      add('DORPA marcos de paso '+len,1,18);
      add('DORPA plataformas normales marco de paso '+len,4,22); // Marco de paso DORPA = ancho 1,50 = 4 plataformas normales.
    }else{
      add('DORPA marcos 2.00 m',2*n,16);
      add('DORPA plataformas amarillo/negro '+len,Math.max(0,n-1),22);
      if(m.tipo==='escalera'||m.tipo==='diagonal_escalera')add('DORPA plataforma escalera '+len,n,28);
    }

    if(m.tipo==='diagonal'||m.tipo==='diagonal_escalera'||m.tipo==='paso_diagonal')add('DORPA diagonal una cara '+len,1,6);
    add('DORPA barandillas exteriores '+len,Math.max(0,n*2),5);if(m.barrasInteriores)add('DORPA barandillas interiores '+len,Math.max(0,n*2),5);
    add('DORPA husillos / bases',2,4.5);

    const men=m.mensulas||{}, menLv=m.mensulaNiveles||{};
    const menQty=['left','right','top','bottom'].reduce((a,side)=>a+(men[side]?accessoryLevelList(m,menLv,side).length:0),0);
    add('DORPA ménsulas',menQty,3.5);
    add('DORPA plataformas para ménsula',menQty,8);

    const amp=m.amplias||{}, ampLv=m.ampliaNiveles||{};
    const ampQty=['left','right','top','bottom'].reduce((a,side)=>a+(amp[side]?accessoryLevelList(m,ampLv,side).length:0),0);
    add('DORPA amplias 0.73',ampQty,6.5);
    add('DORPA chapas para amplia 0.73',ampQty*2,9); // Amplia 0,73 = 2 chapas.
    add('DORPA pies de barandilla accesorios 1m',(menQty+ampQty)*2,2.4);
    add('DORPA barandillas accesorios', (menQty+ampQty)*2,5);

    if(m.piesBarandilla){add('DORPA pies de barandilla último nivel 1m',2,2.4);add('DORPA barandillas último nivel',2,5)}

    const cier=m.cierres||{};
    add('DORPA cierres laterales',Object.values(cier).filter(Boolean).length,4.2);
  });
  return bd;
}
function renderBreakdown(){const bd=calcBreakdown(),rows=Object.entries(bd).sort((a,b)=>a[0].localeCompare(b[0]));const totalQty=rows.reduce((a,r)=>a+r[1].qty,0),totalWeight=rows.reduce((a,r)=>a+r[1].weight,0);breakdown.innerHTML='<table class="miniTable"><tr><th>Pieza</th><th>Cantidad</th><th>Peso aprox.</th></tr>'+rows.map(r=>'<tr><td>'+r[0]+'</td><td>'+r[1].qty+'</td><td>'+r[1].weight.toFixed(1)+' kg</td></tr>').join('')+'</table><p style="color:#9da8b4;font-weight:800">Total: '+totalQty+' piezas · '+totalWeight.toFixed(1)+' kg</p>';mPieces.textContent=totalQty}
function toggleBreakdown(){breakdownDrawer.classList.toggle('active')}
function updateStats(){const area=modules.reduce((a,m)=>a+m.largo*m.ancho*(m.niveles||1),0);const maxN=modules.reduce((a,m)=>Math.max(a,m.niveles||1),0);mMods.textContent=modules.length;mArea.textContent=area.toFixed(2)+' m²';mLevels.textContent=maxN;mSel.textContent=selected?'Seleccionado':'Ninguno'}
function renderProps(){const m=modules.find(a=>a.id===selected);inspector.classList.toggle('active',!!m);if(!m)return;propTipo.value=m.tipo||'modulo';propLargo.value=m.largo;propAncho.value=m.ancho;propNiveles.value=m.niveles;propX.value=m.x;propY.value=m.y;propNota.value=m.nota||''}
function updateSelectedFromProps(){const m=modules.find(a=>a.id===selected);if(!m)return;m.tipo=propTipo.value;m.largo=parseFloat(propLargo.value||m.largo);m.ancho=parseFloat(propAncho.value||m.ancho);m.niveles=parseInt(propNiveles.value||m.niveles);m.x=snap(parseFloat(propX.value||m.x));m.y=snap(parseFloat(propY.value||m.y));m.nota=propNota.value||'';m.paso=(m.tipo==='paso'||m.tipo==='paso_diagonal');if(m.paso){m.ancho=1.5;m.niveles=1}sync()}
function sync(){modules=modules.map(normalizeModule);keepModulesInsideMarcoPaso();localStorage.kaynEditorModulos=JSON.stringify({modules});coreSync();drawAll();renderProps();renderBreakdown();updateStats();setDirty(true)}
function saveProject(){localStorage.kaynEditorModulos=JSON.stringify({modules});coreSync();setDirty(false);toast('Proyecto guardado')}
function coreSync(){window.coreEngine=window.coreEngine||{version:'18.4',project:{id:'kayn-'+Date.now(),name:'Proyecto KAYN',updatedAt:new Date().toISOString()},modules:[],selection:[],breakdown:{},settings:{system:currentSystem()},history:[]};window.coreEngine.version='18.4';window.coreEngine.modules=modules;window.coreEngine.selection=selected?[selected]:[];window.coreEngine.settings={...(window.coreEngine.settings||{}),system:currentSystem()};window.coreEngine.project.updatedAt=new Date().toISOString();localStorage.kaynCoreEngine=JSON.stringify(window.coreEngine)}
function coreLoad(){try{const saved=JSON.parse(localStorage.kaynCoreEngine||'null');if(saved&&Array.isArray(saved.modules)&&saved.modules.length){window.coreEngine=saved;modules=saved.modules.map(normalizeModule);selected=saved.selection?.[0]||modules[0]?.id||null;return true}}catch(e){}try{const p=JSON.parse(localStorage.kaynEditorModulos||'{}');if(Array.isArray(p.modules)&&p.modules.length){modules=p.modules.map(normalizeModule);selected=modules[0]?.id||null;return true}}catch(e){}return false}
function pos(e){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
canvas.addEventListener('pointerdown',e=>{const p=pos(e),w=screenToWorld(p.x,p.y),m=hit(w.x,w.y);lastPointer=p;if(m&&accessoryTool){selected=m.id;applyAccessoryAt(m,w.x,w.y);canvas.setPointerCapture(e.pointerId);return}if(m){selected=m.id;dragging=true;dragOff.x=w.x-m.x;dragOff.y=w.y-m.y;stage.classList.add('dragging');sync()}else{selected=null;clearAccessoryTool();panning=true;renderProps();drawAll();updateStats()}canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{const p=pos(e);if(dragging){const w=screenToWorld(p.x,p.y),m=modules.find(a=>a.id===selected);if(m){m.x=snap(w.x-dragOff.x);m.y=snap(w.y-dragOff.y);keepModulesInsideMarcoPaso();sync()}}else if(panning){panX+=p.x-lastPointer.x;panY+=p.y-lastPointer.y;drawAll()}lastPointer=p});
canvas.addEventListener('pointerup',e=>{dragging=false;panning=false;stage.classList.remove('dragging');try{canvas.releasePointerCapture(e.pointerId)}catch(_){}});
canvas.addEventListener('wheel',e=>{e.preventDefault();const p=pos(e),before=screenToWorld(p.x,p.y);scale=Math.max(.35,Math.min(3.2,scale*(e.deltaY<0?1.08:.92)));const after=screenToWorld(p.x,p.y);panX+=(after.x-before.x)*PX*scale;panY+=(after.y-before.y)*PX*scale;drawAll()},{passive:false});
window.addEventListener('keydown',e=>{if(e.key==='Delete')deleteSelected();if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'){e.preventDefault();duplicateSelected()}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveProject()}});

canvas3d.addEventListener('pointerdown',e=>{e.preventDefault();if(!ensureThree())return;const m=pickModule3D(e);lastPointer=pos3d(e);if(m){selected=m.id;const p=intersectGround3D(e);drag3DMode='move';drag3DStart=p;drag3DOrigin={x:m.x,y:m.y};threeControls.enabled=false;stage.classList.add('dragging');renderProps();updateStats();rebuildThree();toast('Módulo seleccionado en 3D')}else{drag3DMode='orbit';threeControls.enabled=true}canvas3d.setPointerCapture(e.pointerId)});
canvas3d.addEventListener('pointermove',e=>{if(drag3DMode==='move'){e.preventDefault();const m=modules.find(a=>a.id===selected);const p=intersectGround3D(e);if(m&&p&&drag3DStart){m.x=snap(drag3DOrigin.x+(p.x-drag3DStart.x));m.y=snap(drag3DOrigin.y+(p.y-drag3DStart.y));modules=modules.map(normalizeModule);keepModulesInsideMarcoPaso();localStorage.kaynEditorModulos=JSON.stringify({modules});coreSync();renderProps();renderBreakdown();updateStats();setDirty(true);rebuildThree();}}});
canvas3d.addEventListener('pointerup',e=>{drag3DMode=null;threeControls&&(threeControls.enabled=true);stage.classList.remove('dragging');try{canvas3d.releasePointerCapture(e.pointerId)}catch(_){};drawAll();});
canvas3d.addEventListener('wheel',e=>{}, {passive:true});
function pos3d(e){const r=canvas3d.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
if(location.hash==='#3d'){setTimeout(()=>setViewMode('3d'),350)}
window.addEventListener('load',()=>{resizeCanvas();if(viewMode==='3d')drawAll();});

window.addEventListener('beforeunload',coreSync);
coreLoad();try{const saved=JSON.parse(localStorage.kaynCoreEngine||'null');if(saved?.settings?.system&&document.getElementById('system3d'))document.getElementById('system3d').value=saved.settings.system}catch(e){}if(!modules.length)generateByMeasures();resizeCanvas();sync();setDirty(false);
