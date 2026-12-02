(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('canvas'), ctx = canvas.getContext('2d'), wrap = $('canvasWrap');
  const colors = {ap:'#238c6a', camera:'#d58642', switch:'#577ea6', cabinet:'#606c75', core:'#5363a1', aggregation:'#51888c', poe:'#9a6d9a', pc:'#48729b', server:'#576b51', nvr:'#a06a48', cable:'#bd8051', fiber:'#b24878'};
  const names = {ap:'AP', camera:'摄像头', switch:'交换机', cabinet:'机柜', core:'核心交换机', aggregation:'汇聚交换机', poe:'PoE 供电交换机', pc:'PC 电脑', server:'服务器', nvr:'NVR 录像机', cable:'网线', fiber:'光纤'};
  const symbols = {ap:'W', camera:'C', switch:'S', cabinet:'R', core:'C', aggregation:'A', poe:'P', pc:'P', server:'S', nvr:'N'};
  const deviceTypes = ['ap','camera','switch','cabinet','core','aggregation','poe','pc','server','nvr'];
  let project = {version:1, name:'未命名项目', image:null, scale:null, devices:[], cables:[]};
  let image = new Image(), tool = 'select', selection = null, view = {x:0,y:0,zoom:1}, points = [], pointer = null, dragging = null, space = false, saveTimer;
  const uid = () => Math.random().toString(36).slice(2,10);
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const byId = id => project.devices.find(d => d.id === id);
  const lineType = c => c.medium === 'fiber' ? 'fiber' : 'cable';
  const lineVisible = c => $(lineType(c) === 'fiber' ? 'showFibers' : 'showCables').checked;
  const cablePoints = c => [byId(c.from), ...c.points, byId(c.to)].filter(Boolean);
  const cableLength = c => project.scale ? cablePoints(c).slice(1).reduce((s,p,i) => s + distance(cablePoints(c)[i],p) / project.scale,0) + (+c.vertical || 0) + (+c.reserve || 0) : null;
  const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function save() {
    $('saveStatus').textContent = '正在保存…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem('survey-project-v1',JSON.stringify(project)); $('saveStatus').textContent = '已保存在本机'; }
      catch { $('saveStatus').textContent = '本机空间不足，请导出项目'; }
    },250);
    refresh();
  }
  function fit() {
    if (!project.image || !image.complete || !image.naturalWidth) return;
    view.zoom = Math.min((wrap.clientWidth-80)/image.width,(wrap.clientHeight-80)/image.height,1.5);
    view.x=(wrap.clientWidth-image.width*view.zoom)/2; view.y=(wrap.clientHeight-image.height*view.zoom)/2; draw();
  }
  function resize() { const dpr=window.devicePixelRatio||1; canvas.width=wrap.clientWidth*dpr; canvas.height=wrap.clientHeight*dpr; ctx.setTransform(dpr,0,0,dpr,0,0); draw(); }
  function screen(p) { return {x:view.x+p.x*view.zoom,y:view.y+p.y*view.zoom}; }
  function world(e) { const r=canvas.getBoundingClientRect(); return {x:(e.clientX-r.left-view.x)/view.zoom,y:(e.clientY-r.top-view.y)/view.zoom}; }
  function inImage(p) { return p.x>=0&&p.y>=0&&p.x<=image.width&&p.y<=image.height; }
  function drawOverlays(ctx, zoom, editing = false) {
    if ($('showCoverage').checked && project.scale) for (const d of project.devices) {
      if (!['ap','camera'].includes(d.type)) continue;
      ctx.beginPath(); ctx.moveTo(d.x,d.y);
      if(d.type==='ap') { ctx.arc(d.x,d.y,d.radius*project.scale,0,Math.PI*2); }
      else { let a=d.direction*Math.PI/180, half=d.angle*Math.PI/360; ctx.arc(d.x,d.y,d.radius*project.scale,a-half,a+half); ctx.closePath(); }
      ctx.fillStyle=d.type==='ap'?'#31a97a2b':'#e99a4838'; ctx.fill(); ctx.strokeStyle=d.type==='ap'?'#2c9a7170':'#d689497a'; ctx.lineWidth=1.5/zoom; ctx.stroke();
    }
    for(const c of project.cables) {
      if (!lineVisible(c)) continue;
      const pts=cablePoints(c); if(pts.length<2) continue;
      ctx.beginPath(); pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)); ctx.strokeStyle=colors[lineType(c)]; ctx.lineWidth=(editing&&selection?.id===c.id?3:2)/zoom; ctx.setLineDash(lineType(c)==='fiber'?[]:[6/zoom,4/zoom]); ctx.stroke(); ctx.setLineDash([]);
    }
    if(editing&&points.length) { ctx.beginPath(); [...points,...(pointer?[pointer]:[])].forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)); ctx.strokeStyle=colors[tool]||'#1b755d';ctx.lineWidth=2/zoom;ctx.setLineDash(tool==='fiber'?[]:[5/zoom,4/zoom]);ctx.stroke();ctx.setLineDash([]); }
    for(const d of project.devices) {
      const r=10/zoom; ctx.beginPath();ctx.arc(d.x,d.y,r+2/zoom,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.beginPath();ctx.arc(d.x,d.y,r,0,Math.PI*2);ctx.fillStyle=colors[d.type];ctx.fill();
      if(editing&&selection?.id===d.id){ctx.strokeStyle='#173f32';ctx.lineWidth=2/zoom;ctx.stroke();}
      ctx.fillStyle='#fff';ctx.font=`bold ${11/zoom}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(symbols[d.type]||'?',d.x,d.y);
      if($('showLabels').checked){ctx.font=`600 ${11/zoom}px sans-serif`;ctx.textAlign='left';ctx.fillStyle='#263a31';ctx.fillText(d.name,d.x+14/zoom,d.y);}
    }
  }
  function draw() {
    const w=wrap.clientWidth,h=wrap.clientHeight; ctx.clearRect(0,0,w,h);
    $('empty').style.display=project.image?'none':'block'; $('zoomLabel').textContent=Math.round(view.zoom*100)+'%';
    if (!project.image || !image.complete || !image.naturalWidth) return;
    ctx.save(); ctx.translate(view.x,view.y); ctx.scale(view.zoom,view.zoom);
    ctx.shadowColor='#263d3020'; ctx.shadowBlur=12/view.zoom; ctx.drawImage(image,0,0); ctx.shadowBlur=0;
    drawOverlays(ctx, view.zoom, true);
    ctx.restore();
  }
  function setTool(t) { tool=t;points=[];pointer=null;document.querySelectorAll('.tool').forEach(x=>x.classList.toggle('active',x.dataset.tool===t)); hint();draw(); }
  function hint() {
    const messages={select:'点击选择设备，拖动可调整位置',calibrate:'依次点击图纸上已知距离的两个点',measure:'依次点击两个点，测量实际距离',cable:points.length?'点击添加拐点，点击另一设备完成连线 · Esc 取消':'点击设备作为线路起点'};
    messages.fiber=points.length?'点击添加拐点，点击另一设备完成光纤连线 · Esc 取消':'点击设备作为光纤起点';
    for (const type of deviceTypes) messages[type]=`点击图纸放置${names[type]}`;
    $('hint').textContent=messages[tool];
  }
  function selected() { return selection?.type==='cable'?project.cables.find(c=>c.id===selection.id):project.devices.find(d=>d.id===selection?.id); }
  function refresh() {
    $('projectName').value=project.name;
    for(const t of ['ap','camera','cabinet']) $(t+'Count').textContent=project.devices.filter(d=>d.type===t).length;
    $('switchCount').textContent=project.devices.filter(d=>['switch','core','aggregation','poe'].includes(d.type)).length;
    $('scaleStatus').textContent=project.scale?`已标定 · ${project.scale.toFixed(2)} 像素 / 米`:'尚未标定比例';
    for (const [type, id] of [['cable','totalLength'],['fiber','fiberLength']]) {
      const total=project.cables.filter(c=>lineType(c)===type).reduce((s,c)=>s+(cableLength(c)||0),0);
      $(id).innerHTML=project.scale?`${total.toFixed(1)} <small>m</small>`:'— <small>m</small>';
    }
    const all=[...project.devices,...project.cables]; $('itemCount').textContent=all.length+' 项';
    $('itemList').innerHTML=all.length?all.map(o=>`<div class="item ${selection?.id===o.id?'selected':''}" data-id="${o.id}" data-type="${o.type||'cable'}"><i class="dot" style="background:${colors[o.type||lineType(o)]}"></i><span>${escape(o.name)}</span><span>${o.type?names[o.type]:names[lineType(o)]+' · '+(cableLength(o)?.toFixed(1)??'—')+' m'}</span></div>`).join(''):'<p class="list-empty">添加设备后将在这里显示</p>';
    const o=selected(); $('selectionType').textContent=o?names[o.type||lineType(o)]:'未选择';
    if(!o) $('properties').innerHTML='<div class="nothing"><span>⌖</span><p>选择图纸上的设备或线路<br>查看并编辑属性</p></div>';
    else {
      const field=(key,label,value,opts='')=>`<div class="field"><label>${label}</label><input data-field="${key}" value="${escape(value)}" ${opts}></div>`;
      let html=field('name','名称',o.name,'maxlength="40"');
      if(o.type==='ap') html+=field('radius','估算覆盖半径（米）',o.radius,'type="number" min="0.1" step="0.1"');
      if(o.type==='camera') html+=`<div class="field-row">${field('radius','可视距离（米）',o.radius,'type="number" min="0.1" step="0.1"')}${field('angle','水平视角（°）',o.angle,'type="number" min="1" max="360"')}</div>`+field('direction','朝向（°，向右为 0）',o.direction,'type="number" step="1"');
      if(!o.type) html+=`<div class="field"><label>连接</label><span>${escape(byId(o.from)?.name)} → ${escape(byId(o.to)?.name)}</span></div><div class="field-row">${field('vertical','垂直长度（米）',o.vertical,'type="number" min="0" step="0.1"')}${field('reserve','预留长度（米）',o.reserve,'type="number" min="0" step="0.1"')}</div><div class="field"><label>线路总长度</label><strong>${cableLength(o)?.toFixed(1)??'请先标定'} ${project.scale?'米':''}</strong></div>`;
      $('properties').innerHTML=html+'<button class="button delete" id="deleteItem">删除</button>';
    }
    draw();
  }
  function numericDialog(title,description,label,initial) {
    return new Promise(resolve=>{const dialog=$('valueDialog');$('dialogTitle').textContent=title;$('dialogDescription').textContent=description;$('dialogLabel').textContent=label;$('dialogInput').value=initial;dialog.returnValue='';dialog.showModal();dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'?Number($('dialogInput').value):null),{once:true});});
  }
  function hitDevice(p) { return [...project.devices].reverse().find(d=>distance(d,p)<16/view.zoom); }
  function hitCable(p) { return [...project.cables].reverse().find(c=>{if(!lineVisible(c))return false;const pts=cablePoints(c);return pts.slice(1).some((b,i)=>{let a=pts[i], dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return distance(p,{x:a.x+t*dx,y:a.y+t*dy})<8/view.zoom;});}); }
  canvas.addEventListener('pointerdown',async e=>{
    if(!project.image) return;
    const p=world(e); canvas.setPointerCapture(e.pointerId);
    if(space||e.button===1){dragging={kind:'pan',x:e.clientX,y:e.clientY,vx:view.x,vy:view.y};return;}
    if(e.button!==0||!inImage(p)) return;
    if(tool==='select'){const d=hitDevice(p),c=!d?hitCable(p):null;selection=d?{id:d.id,type:d.type}:c?{id:c.id,type:'cable'}:null;if(d)dragging={kind:'device',id:d.id,dx:d.x-p.x,dy:d.y-p.y};refresh();return;}
    if(deviceTypes.includes(tool)){
      const n=project.devices.filter(d=>d.type===tool).length+1, d={id:uid(),type:tool,name:`${names[tool]} ${String(n).padStart(2,'0')}`,x:p.x,y:p.y,radius:tool==='ap'?12:15,angle:90,direction:0};
      project.devices.push(d);selection={id:d.id,type:d.type};save();return;
    }
    if(tool==='calibrate'||tool==='measure'){
      points.push(p); draw();
      if(points.length===2){const pixels=distance(points[0],points[1]);if(pixels<1){points=[];draw();return;}if(tool==='calibrate'){const meters=await numericDialog('标定图纸比例','请输入刚才两点之间的实际距离。','实际距离（米）',10);if(meters>0){project.scale=pixels/meters;save();}}else if(project.scale) alert(`测量距离：${(pixels/project.scale).toFixed(2)} 米`);else alert('请先使用比例标定工具设置图纸比例。');points=[];draw();}return;
    }
    if(tool==='cable'||tool==='fiber'){
      const d=hitDevice(p);
      if(!points.length){if(!d){ $('hint').textContent='请先点击设备作为起点';return;}points=[{x:d.x,y:d.y,id:d.id}];}
      else if(d && d.id!==points[0].id){const start=points[0], from=byId(start.id);if(from){const n=project.cables.filter(c=>lineType(c)===tool).length+1;const c={id:uid(),medium:tool,name:`${names[tool]} ${String(n).padStart(2,'0')}`,from:from.id,to:d.id,points:points.slice(1),vertical:0,reserve:0};project.cables.push(c);selection={id:c.id,type:'cable'};save();}points=[];}
      else if(d){$('hint').textContent='请选择另一台设备作为终点';return;}
      else points.push(p);
      hint();draw();
    }
  });
  canvas.addEventListener('pointermove',e=>{const p=world(e);$('cursorStatus').textContent=`坐标 ${Math.round(p.x)}, ${Math.round(p.y)}`;if(dragging?.kind==='pan'){view.x=dragging.vx+e.clientX-dragging.x;view.y=dragging.vy+e.clientY-dragging.y;draw();}else if(dragging?.kind==='device'){const d=byId(dragging.id);if(d){d.x=Math.max(0,Math.min(image.width,p.x+dragging.dx));d.y=Math.max(0,Math.min(image.height,p.y+dragging.dy));draw();}}else if(points.length){pointer=p;draw();}});
  canvas.addEventListener('pointerup',()=>{if(dragging?.kind==='device')save();dragging=null;});
  function zoomAt(f,x,y){const z=Math.max(.05,Math.min(5,view.zoom*f));view.x=x-(x-view.x)*z/view.zoom;view.y=y-(y-view.y)*z/view.zoom;view.zoom=z;draw();}
  canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();zoomAt(e.deltaY<0?1.12:1/1.12,e.clientX-r.left,e.clientY-r.top);},{passive:false});
  document.addEventListener('keydown',e=>{if(e.target.matches('input,textarea'))return;if(e.code==='Space'){space=true;e.preventDefault();}if(e.key==='Escape'){points=[];pointer=null;hint();draw();}});
  document.addEventListener('keyup',e=>{if(e.code==='Space')space=false;});
  $('tools').addEventListener('click',e=>{const b=e.target.closest('[data-tool]');if(b)setTool(b.dataset.tool);});
  $('itemList').addEventListener('click',e=>{const item=e.target.closest('[data-id]');if(item){selection={id:item.dataset.id,type:item.dataset.type};setTool('select');refresh();}});
  $('properties').addEventListener('change',e=>{const o=selected(),key=e.target.dataset.field;if(!o||!key)return;let v=e.target.value;if(key!=='name'){v=Number(v);if(!Number.isFinite(v))return;v=key==='angle'?Math.max(1,Math.min(360,v)):key==='direction'?v:Math.max(key==='radius'?.1:0,v);}o[key]=v;save();});
  $('properties').addEventListener('click',e=>{if(e.target.id!=='deleteItem')return;const o=selected();if(!o)return;if(o.type){project.devices=project.devices.filter(d=>d.id!==o.id);project.cables=project.cables.filter(c=>c.from!==o.id&&c.to!==o.id);}else project.cables=project.cables.filter(c=>c.id!==o.id);selection=null;save();});
  $('projectName').addEventListener('change',e=>{project.name=e.target.value.trim()||'未命名项目';save();});
  for(const id of ['showCoverage','showCables','showFibers','showLabels']) $(id).addEventListener('change',draw);
  $('fitButton').onclick=fit; $('zoomIn').onclick=()=>zoomAt(1.2,wrap.clientWidth/2,wrap.clientHeight/2);$('zoomOut').onclick=()=>zoomAt(1/1.2,wrap.clientWidth/2,wrap.clientHeight/2);
  $('uploadButton').onclick=$('emptyUpload').onclick=()=>$('imageInput').click();$('importProject').onclick=()=>$('projectInput').click();
  function readFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});}
  async function pdfImage(file) {
    if(!window.pdfjsLib) await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=resolve;s.onerror=reject;document.head.appendChild(s);});
    pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
    let page=1;if(pdf.numPages>1){page=await numericDialog('选择 PDF 页面',`此文件共有 ${pdf.numPages} 页。`,'页码',1);if(page===null)return null;if(!Number.isInteger(page)||page<1||page>pdf.numPages)throw new Error('页码无效');}
    const pg=await pdf.getPage(page), viewport=pg.getViewport({scale:1.5}), c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height;await pg.render({canvasContext:c.getContext('2d'),viewport}).promise;return c.toDataURL('image/png');
  }
  function loadImage(data,resetView=true){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{image=img;project.image=data;if(resetView)fit();refresh();resolve();};img.onerror=()=>reject(new Error('图纸无法加载'));img.src=data;});}
  $('imageInput').addEventListener('change',async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{const data=file.type==='application/pdf'?await pdfImage(file):await readFile(file);if(!data)return;if(project.image&&(project.devices.length||project.cables.length)&&!confirm('更换图纸将清除当前点位、线路和比例。是否继续？'))return;await loadImage(data);project.scale=null;project.devices=[];project.cables=[];selection=null;setTool('select');save();}catch(err){alert('图纸导入失败：'+err.message+'。PDF 导入需要网络连接。');}});
  $('exportProject').onclick=()=>{const blob=new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(project.name||'勘点项目')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $('projectInput').addEventListener('change',async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{const p=JSON.parse(await file.text());if(p.version!==1||!Array.isArray(p.devices)||!Array.isArray(p.cables))throw new Error('项目文件格式无效');if(!confirm('导入项目将替换当前项目，是否继续？'))return;if(p.image){const old=project;try{await loadImage(p.image);}catch(err){project=old;throw err;}}project=p;selection=null;setTool('select');if(p.image)fit();save();}catch(err){alert('导入失败：'+err.message);}});
  function preparePrint() {
    if (!project.image || !image.complete || !image.naturalWidth) return false;
    const output = $('printCanvas');
    const factor = Math.min(1, 4096 / Math.max(image.width, image.height));
    output.width = Math.max(1, Math.round(image.width * factor));
    output.height = Math.max(1, Math.round(image.height * factor));
    const pc = output.getContext('2d');
    pc.scale(output.width / image.width, output.height / image.height);
    pc.drawImage(image, 0, 0);
    const markerSize = Math.max(image.width, image.height) / 100;
    drawOverlays(pc, 10 / markerSize);
    const landscape = image.width > image.height;
    $('printPageStyle').textContent = `@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; } @media print { .print-canvas { max-width: ${landscape ? 277 : 190}mm; max-height: ${landscape ? 190 : 277}mm; } }`;
    return true;
  }
  $('print').onclick=()=>{
    if (!preparePrint()) { alert('请先上传图纸。'); return; }
    window.print();
  };
  window.addEventListener('beforeprint', preparePrint);
  window.addEventListener('resize',resize);
  try{const stored=localStorage.getItem('survey-project-v1');if(stored){const p=JSON.parse(stored);if(p.version===1&&Array.isArray(p.devices)&&Array.isArray(p.cables)){project=p;if(p.image)loadImage(p.image).catch(()=>{$('saveStatus').textContent='图纸加载失败';});}}}catch{$('saveStatus').textContent='本机项目读取失败';}
  resize();refresh();
})();
