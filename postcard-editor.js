import {escapeHTML as esc} from './bilingual.js';

const WIDTH=1600,HEIGHT=1000,MAX_LAYERS=20;
const fonts={song:'GardenSong, SimSun, serif',sans:'Arial, Microsoft YaHei, sans-serif',latin:'Georgia, Times New Roman, serif'};
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const uid=()=>`layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
const copy=design=>({...design,layers:design.layers.map(layer=>({...layer}))});

export function createPostcardDesign(theme,side){
  const front=side==='front';
  return {paper:'#e6e7e0',originalPaper:true,showArt:true,layers:[
    {id:uid(),type:'text',name:'主文字 / Main text',text:front?theme.lines.join('\n'):'把这一眼，寄给远方。',x:front?160:100,y:front?392:369,width:front?420:650,fontSize:front?43:31,lineHeight:front?72/43:1.55,font:'song',color:front?'#293029':'#434d3b',align:'left',rotation:0,opacity:1},
    {id:uid(),type:'text',name:'英文文字 / English text',text:front?theme.english.join('\n'):'Send this moment somewhere far away.',x:front?160:100,y:front?587:427,width:front?440:650,fontSize:front?33:23,lineHeight:front?46/33:1.55,font:'latin',color:front?'#293029':'#434d3b',align:'left',rotation:0,opacity:1}
  ]};
}

// Use the same line wrapping and geometry in the editor and both exported formats.
function linesFor(layer){
  const limit=Math.max(1,layer.width/layer.fontSize),result=[];
  for(const paragraph of layer.text.replace(/\r\n?/g,'\n').split('\n')){
    let line='',length=0;
    for(const character of Array.from(paragraph)){
      const advance=/[\u0000-\u00ff]/.test(character)?(/[ilI.,' :;!|]/.test(character)?.3:/[MW@%]/.test(character)?.9:.58):1;
      if(line&&length+advance>limit){result.push(line);line='';length=0;}
      line+=character;length+=advance;
    }
    result.push(line);
  }
  return result;
}

function bounds(layer){
  return {width:layer.width,height:layer.type==='text'?Math.max(layer.fontSize*1.25,(linesFor(layer).length-1)*layer.fontSize*layer.lineHeight+layer.fontSize*1.25):layer.height};
}

function transform(layer){
  const b=bounds(layer);
  return `translate(${layer.x} ${layer.y}) rotate(${layer.rotation} ${b.width/2} ${b.height/2})`;
}

export function renderPostcardLayers(design,interactive=false){
  return design.layers.map(layer=>{
    const b=bounds(layer);
    let content='';
    if(layer.type==='text'){
      const anchor=layer.align==='center'?'middle':layer.align==='right'?'end':'start',x=layer.align==='center'?b.width/2:layer.align==='right'?b.width:0;
      content=`<text xml:space="preserve" fill="${esc(layer.color)}" font-size="${layer.fontSize}" text-anchor="${anchor}" style="font-family:${fonts[layer.font]||fonts.song}">${linesFor(layer).map((line,index)=>`<tspan x="${x}" y="${layer.fontSize+index*layer.fontSize*layer.lineHeight}">${esc(line)}</tspan>`).join('')}</text>`;
    }else{
      const scale=(layer.fit==='contain'?Math.min:Math.max)(b.width/layer.naturalWidth,b.height/layer.naturalHeight)*layer.zoom;
      const imageWidth=layer.naturalWidth*scale,imageHeight=layer.naturalHeight*scale;
      const x=(b.width-imageWidth)*layer.focalX/100,y=(b.height-imageHeight)*layer.focalY/100;
      const shape=layer.shape==='circle'?`<ellipse cx="${b.width/2}" cy="${b.height/2}" rx="${b.width/2}" ry="${b.height/2}"/>`:`<rect width="${b.width}" height="${b.height}" rx="${layer.shape==='rounded'?Math.min(b.width,b.height)*.08:0}"/>`;
      content=`<defs><clipPath id="clip-${layer.id}">${shape}</clipPath></defs><g clip-path="url(#clip-${layer.id})"><image href="${esc(layer.src)}" x="${x}" y="${y}" width="${imageWidth}" height="${imageHeight}" preserveAspectRatio="none"/></g>`;
    }
    const hit=interactive?`<rect width="${b.width}" height="${b.height}" fill="transparent" pointer-events="all"/>`:'';
    return `<g ${interactive?`data-layer="${layer.id}" role="button" tabindex="0" aria-label="${esc(layer.name)}"`:''} transform="${transform(layer)}" opacity="${layer.opacity}">${content}${hit}</g>`;
  }).join('');
}

async function prepareImage(file){
  if(!file.type.startsWith('image/')||file.type==='image/svg+xml')throw Error('请选择 JPG、PNG、WebP 等位图图片。 / Please choose a raster image.');
  if(file.size>12*1024*1024)throw Error('单张图片请小于 12 MB。 / Please use an image under 12 MB.');
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=url;await image.decode();
    if(!image.naturalWidth||!image.naturalHeight)throw Error('Invalid dimensions');
    const scale=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return {src:canvas.toDataURL(file.type==='image/jpeg'?'image/jpeg':'image/png',.92),naturalWidth:canvas.width,naturalHeight:canvas.height};
  }catch(error){if(error.message.includes(' / '))throw error;throw Error('这张图片暂无法读取，请换成 JPG、PNG 或 WebP。 / This image could not be read.');}
  finally{URL.revokeObjectURL(url);}
}

export function mountPostcardEditor({themes,getContext,getDesign,setContext,renderSVG,onClose,save}){
  const dialog=document.createElement('dialog');dialog.className='postcard-editor';dialog.setAttribute('aria-labelledby','pc-title');dialog.setAttribute('aria-describedby','pc-description');
  dialog.innerHTML=`
    <header class="pc-header"><div><p class="pc-kicker">窗中有园 / POSTCARD STUDIO</p><h2 id="pc-title">把你的故事，放进窗里。<small lang="en">Make a postcard of your own.</small></h2></div><button type="button" data-action="close" class="pc-close" aria-label="关闭设计面板 / Close editor">×</button></header>
    <div class="pc-toolbar">
      <label class="pc-scene-label">画面 <small>Scene</small><select id="pc-theme" aria-label="选择明信片画面 / Choose a scene">${Object.entries(themes).map(([key,theme])=>`<option value="${key}">${esc(theme.zh)} / ${esc(theme.en)}</option>`).join('')}</select></label>
      <div class="pc-face" role="group" aria-label="编辑正反面 / Edit a side"><button type="button" data-side="front">正面 <small>Front</small></button><button type="button" data-side="back">背面 <small>Back</small></button></div>
      <div class="pc-add-actions"><button type="button" data-action="text">＋ 文字 <small>Text</small></button><button type="button" data-action="import-text">导入文字 <small>Import .txt</small></button><button type="button" data-action="image">＋ 图片 <small>Photo</small></button><button type="button" data-action="portrait">＋ 我的肖像 <small>Portrait</small></button></div>
      <input id="pc-image-file" type="file" accept="image/*" hidden><input id="pc-text-file" type="file" accept=".txt,text/plain" hidden>
    </div>
    <div class="pc-workspace">
      <section class="pc-canvas-panel" aria-label="明信片设计画布 / Design canvas"><div class="pc-canvas-heading"><span id="pc-scene-name"></span><span>1600 × 1000</span></div><div class="pc-paper"><svg id="pc-canvas" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" tabindex="0" role="group" aria-label="选择文字或图片后拖动排版；也可在右侧输入位置 / Select and drag a layer, or use the position fields"><image id="pc-base" width="1600" height="1000"/><g id="pc-layers"></g><g id="pc-selection" pointer-events="none"></g></svg><p id="pc-loading" class="pc-loading" role="status">正在准备画面 / Preparing the scene…</p></div><p id="pc-description" class="pc-canvas-help">点选文字或图片，拖动摆放；在编辑栏调整细节。<br><span lang="en">Select and drag. Fine-tune in the editing panel.</span></p><p class="pc-local-note">素材仅在本机处理。关闭设计面板后保留本次编辑，刷新或关闭网页前请保存图片。<span lang="en">Files stay on this device. Save your image before refreshing or leaving the page.</span></p></section>
      <aside class="pc-properties" aria-label="编辑与排版 / Editing and layout">
        <section class="pc-property-section"><h3>纸面 <small>Paper</small></h3><div class="pc-paper-options"><label>纸色 <small>Colour</small><input id="pc-paper-color" type="color" value="#e6e7e0"></label><label class="pc-art-toggle"><input id="pc-show-art" type="checkbox" checked>保留园景 <small>Garden artwork</small></label></div></section>
        <section class="pc-property-section"><h3>画面元素 <small>Layers</small><span id="pc-layer-count"></span></h3><div id="pc-layer-list" class="pc-layer-list"></div></section>
        <section class="pc-property-section pc-selected-section"><h3>编辑所选 <small>Edit selection</small></h3><div id="pc-fields"></div></section>
      </aside>
    </div>
    <footer class="pc-footer"><div class="pc-history"><button type="button" data-action="undo" aria-label="撤销 / Undo">↶ <small>撤销 / Undo</small></button><button type="button" data-action="redo" aria-label="重做 / Redo">↷ <small>重做 / Redo</small></button><button type="button" data-action="reset">重置本面 <small>Reset side</small></button></div><p id="pc-status" role="status" aria-live="polite"></p><div class="pc-save-actions"><button type="button" data-action="svg">保存 SVG</button><button type="button" data-action="png">保存图片 <small>PNG</small></button><button type="button" data-action="close" class="primary">完成 <small>Done</small></button></div></footer>`;
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector),canvas=$('#pc-canvas'),layerGroup=$('#pc-layers'),selection=$('#pc-selection'),base=$('#pc-base');
  const histories=new Map();
  let selected=null,drag=null,editingControl=null,baseURL='',baseRevision=0,loading=false,working=false,exporting=false,uploadKind='image',previousOverflow='';
  const history=()=>{const key=getContext().key;if(!histories.has(key))histories.set(key,{undo:[],redo:[]});return histories.get(key);};
  const currentLayer=()=>getDesign().layers.find(layer=>layer.id===selected);
  const announce=message=>{$('#pc-status').textContent=message;};

  function syncButtons(){
    $('[data-action="undo"]').disabled=!history().undo.length||working;
    $('[data-action="redo"]').disabled=!history().redo.length||working;
    dialog.querySelectorAll('[data-action="png"],[data-action="svg"]').forEach(button=>button.disabled=loading||working||exporting);
    dialog.querySelectorAll('[data-action="image"],[data-action="portrait"],[data-action="import-text"],[data-action="text"],[data-action="reset"]').forEach(button=>button.disabled=working);
    $('#pc-theme').disabled=working;
    dialog.querySelectorAll('[data-side]').forEach(button=>button.disabled=working);
  }

  function remember(){
    const state=history();state.undo.push(copy(getDesign()));if(state.undo.length>20)state.undo.shift();state.redo=[];editingControl=null;syncButtons();
  }

  function paintSelection(){
    const layer=currentLayer();
    if(!layer){selection.innerHTML='';return;}
    const b=bounds(layer);
    selection.innerHTML=`<g transform="${transform(layer)}"><rect x="-5" y="-5" width="${b.width+10}" height="${b.height+10}" rx="3" fill="none" stroke="#af593e" stroke-width="1.5" vector-effect="non-scaling-stroke"/>${[[0,0],[b.width,0],[0,b.height],[b.width,b.height]].map(([x,y])=>`<rect x="${x-5}" y="${y-5}" width="10" height="10" fill="#f8f7ef" stroke="#af593e" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join('')}</g>`;
  }

  function paintLayers(){layerGroup.innerHTML=renderPostcardLayers(getDesign(),true);paintSelection();}

  function paintList(){
    const layers=getDesign().layers;
    $('#pc-layer-count').textContent=`${layers.length} / ${MAX_LAYERS}`;
    $('#pc-layer-list').innerHTML=layers.length?layers.slice().reverse().map(layer=>`<button type="button" class="pc-layer-button" data-select="${layer.id}" aria-pressed="${layer.id===selected}"><span class="pc-layer-symbol" aria-hidden="true">${layer.type==='text'?'T':layer.portrait?'◯':'▧'}</span><span>${esc(layer.type==='text'?(layer.text.split('\n')[0]||'空白文字 / Empty text'):layer.name)}</span></button>`).join(''):'<p class="pc-empty">添加文字、图片或肖像，开始设计。<small>Add text, a photo or a portrait.</small></p>';
  }

  const field=(label,en,control)=>`<label class="pc-field">${label}<small>${en}</small>${control}</label>`;
  const number=(prop,value,min,max,step=1)=>`<input type="number" data-prop="${prop}" value="${value}" min="${min}" max="${max}" step="${step}">`;
  const option=(value,label,selectedValue)=>`<option value="${value}"${value===selectedValue?' selected':''}>${label}</option>`;

  function paintFields(){
    const layer=currentLayer();
    if(!layer){$('#pc-fields').innerHTML='<p class="pc-empty">从画布或元素列表中选择一项。<small>Select an item on the canvas or in the list.</small></p>';return;}
    let html='';
    if(layer.type==='text'){
      html+=field('写下你的话','Your words',`<textarea data-prop="text" maxlength="1000" rows="4">${esc(layer.text)}</textarea>`);
      html+=field('字体','Typeface',`<select data-prop="font">${option('song','宋体 / Serif',layer.font)}${option('sans','黑体 / Sans serif',layer.font)}${option('latin','西文衬线 / Latin serif',layer.font)}</select>`);
      html+=`<div class="pc-field-grid">${field('字号','Size',number('fontSize',layer.fontSize,12,120))}${field('文字颜色','Text colour',`<input type="color" data-prop="color" value="${layer.color}">`)}</div>`;
      html+=field('对齐','Alignment',`<select data-prop="align">${option('left','左对齐 / Left',layer.align)}${option('center','居中 / Centre',layer.align)}${option('right','右对齐 / Right',layer.align)}</select>`);
    }else{
      html+=`<p class="pc-file-name">${esc(layer.name)}</p><button type="button" class="pc-replace" data-action="replace">替换${layer.portrait?'肖像':'图片'} <small>Replace image</small></button>`;
      html+=field('轮廓','Shape',`<select data-prop="shape">${option('rect','方形 / Rectangle',layer.shape)}${option('rounded','圆角 / Rounded',layer.shape)}${option('circle','圆形 / Circle',layer.shape)}</select>`);
      html+=field('图片填充','Image fit',`<select data-prop="fit">${option('cover','铺满裁切 / Fill',layer.fit)}${option('contain','完整显示 / Fit',layer.fit)}</select>`);
      html+=field('裁切缩放','Crop zoom',`<input type="range" data-prop="zoom" min="1" max="3" step="0.05" value="${layer.zoom}">`);
      html+=field('左右取景','Crop left / right',`<input type="range" data-prop="focalX" min="0" max="100" value="${layer.focalX}">`);
      html+=field('上下取景','Crop up / down',`<input type="range" data-prop="focalY" min="0" max="100" value="${layer.focalY}">`);
    }
    html+=`<div class="pc-field-grid">${field('横向位置','X position',number('x',Math.round(layer.x),0,1590))}${field('纵向位置','Y position',number('y',Math.round(layer.y),0,990))}${field('宽度','Width',number('width',Math.round(layer.width),40,1500))}${layer.type==='image'?field('高度','Height',number('height',Math.round(layer.height),40,900)):field('行距','Line spacing',number('lineHeight',Number(layer.lineHeight.toFixed(2)),1,2.5,.05))}${field('旋转角度','Rotation',number('rotation',layer.rotation,-180,180))}${field('不透明度','Opacity',`<input type="range" data-prop="opacity" min="0.1" max="1" step="0.05" value="${layer.opacity}">`)}</div>`;
    html+='<div class="pc-layer-actions"><button type="button" data-action="backward">下移一层 <small>Send backward</small></button><button type="button" data-action="forward">上移一层 <small>Bring forward</small></button><button type="button" data-action="delete" class="pc-delete">删除元素 <small>Delete</small></button></div>';
    $('#pc-fields').innerHTML=html;
  }

  function paint(){paintLayers();paintList();paintFields();syncButtons();}

  async function paintBase(){
    const revision=++baseRevision,context=getContext(),design=copy(getDesign());loading=true;
    base.removeAttribute('href');$('#pc-loading').hidden=false;$('#pc-loading').textContent='正在准备画面 / Preparing the scene…';syncButtons();
    let next='';
    try{
      const source=await renderSVG(context.theme,context.side,{...design,layers:[]});
      if(revision!==baseRevision)return;
      next=URL.createObjectURL(new Blob([source],{type:'image/svg+xml;charset=utf-8'}));
      const image=new Image();image.src=next;await image.decode();
      if(revision!==baseRevision){URL.revokeObjectURL(next);return;}
      if(baseURL)URL.revokeObjectURL(baseURL);baseURL=next;base.setAttribute('href',baseURL);$('#pc-loading').hidden=true;
    }catch{
      if(next)URL.revokeObjectURL(next);
      if(revision===baseRevision){$('#pc-loading').textContent='园景暂未载入，请点击重试 / Click to retry the scene';announce('园景暂未载入，点画布中的提示重试。 / Click the scene message to retry.');}
    }finally{if(revision===baseRevision){loading=false;syncButtons();}}
  }

  function syncContext(){
    const context=getContext(),design=getDesign();
    $('#pc-theme').value=context.theme;$('#pc-scene-name').textContent=`${themes[context.theme].zh} / ${themes[context.theme].en} · ${context.side==='front'?'正面 / Front':'背面 / Back'}`;
    dialog.querySelectorAll('[data-side]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.side===context.side)));
    $('#pc-paper-color').value=design.paper;$('#pc-show-art').checked=design.showArt;$('#pc-show-art').closest('label').hidden=context.side==='back';
    selected=design.layers[0]?.id||null;editingControl=null;paint();paintBase();
  }

  function choose(id){selected=id;editingControl=null;paintList();paintFields();paintSelection();}

  function addLayer(layer){
    if(getDesign().layers.length>=MAX_LAYERS){announce('每面最多 20 个元素，请先删除一项。 / Each side supports up to 20 layers.');return false;}
    remember();getDesign().layers.push(layer);selected=layer.id;paint();announce('已加入，可拖动摆放。 / Added. Drag it into place.');return true;
  }

  function textLayer(value='在这里，写下你的故事。'){
    const offset=(getDesign().layers.length%5)*28;
    return {id:uid(),type:'text',name:'我的文字 / My text',text:value,x:240+offset,y:240+offset,width:600,fontSize:40,lineHeight:1.55,font:'song',color:'#293029',align:'left',rotation:0,opacity:1};
  }

  function undo(redo=false){
    const state=history(),from=redo?state.redo:state.undo,to=redo?state.undo:state.redo;if(!from.length)return;
    to.push(copy(getDesign()));Object.assign(getDesign(),copy(from.pop()));selected=getDesign().layers.find(layer=>layer.id===selected)?.id||getDesign().layers[0]?.id||null;editingControl=null;
    $('#pc-paper-color').value=getDesign().paper;$('#pc-show-art').checked=getDesign().showArt;paint();paintBase();announce(redo?'已重做 / Redone':'已撤销 / Undone');
  }

  function moveLayer(direction){
    const layers=getDesign().layers,index=layers.findIndex(layer=>layer.id===selected),next=index+direction;if(index<0||next<0||next>=layers.length)return;
    remember();[layers[index],layers[next]]=[layers[next],layers[index]];paint();
  }

  function removeLayer(){
    if(!currentLayer())return;remember();getDesign().layers=getDesign().layers.filter(layer=>layer.id!==selected);selected=getDesign().layers.at(-1)?.id||null;paint();announce('元素已删除，可撤销。 / Layer deleted. Undo is available.');
  }

  async function exportCard(extension){
    if(loading||working||exporting)return;
    const context={...getContext()},design=copy(getDesign());exporting=true;syncButtons();announce('正在准备保存 / Preparing your postcard…');let url='';
    try{
      const svg=await renderSVG(context.theme,context.side,design),card={...context,svg};
      if(extension==='svg')save(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),'svg',card);
      else{
        url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));const image=new Image();image.src=url;await image.decode();
        const output=document.createElement('canvas');output.width=WIDTH;output.height=HEIGHT;output.getContext('2d').drawImage(image,0,0);
        const blob=await new Promise(resolve=>output.toBlob(resolve,'image/png'));if(!blob)throw Error('Image unavailable');save(blob,'png',card);
      }
      announce(`已开始保存${context.side==='front'?'正面':'背面'} / Download started (${context.side}).`);
    }catch{announce('暂无法保存，请重试或选择 SVG。 / Please retry or save as SVG.');}
    finally{if(url)URL.revokeObjectURL(url);exporting=false;syncButtons();}
  }

  dialog.addEventListener('click',event=>{
    const layerButton=event.target.closest('[data-select]');if(layerButton){choose(layerButton.dataset.select);return;}
    const sideButton=event.target.closest('[data-side]');if(sideButton&&!working){setContext(getContext().theme,sideButton.dataset.side);syncContext();announce('正反面分别保留设计 / Each side keeps its own design.');return;}
    const action=event.target.closest('[data-action]')?.dataset.action;if(!action)return;
    switch(action){
      case 'close':dialog.close();break;
      case 'text':if(addLayer(textLayer()))$('#pc-fields textarea')?.focus();break;
      case 'import-text':$('#pc-text-file').click();break;
      case 'image':case 'portrait':uploadKind=action;$('#pc-image-file').click();break;
      case 'replace':if(currentLayer()?.type==='image'){uploadKind='replace';$('#pc-image-file').click();}break;
      case 'undo':undo();break;
      case 'redo':undo(true);break;
      case 'delete':removeLayer();break;
      case 'forward':moveLayer(1);break;
      case 'backward':moveLayer(-1);break;
      case 'reset':remember();Object.assign(getDesign(),createPostcardDesign(themes[getContext().theme],getContext().side));syncContext();announce('已恢复本面原始构图，可撤销。 / This side was reset. Undo is available.');break;
      case 'png':exportCard('png');break;
      case 'svg':exportCard('svg');break;
    }
  });

  $('#pc-theme').addEventListener('change',()=>{setContext($('#pc-theme').value,getContext().side);syncContext();announce('四种画面分别保留本次设计 / Each scene keeps its own design.');});
  $('#pc-loading').addEventListener('click',()=>{if(!loading)paintBase();});
  $('#pc-paper-color').addEventListener('input',()=>{if(editingControl!==$('#pc-paper-color')){remember();editingControl=$('#pc-paper-color');}getDesign().paper=$('#pc-paper-color').value;getDesign().originalPaper=false;paintBase();});
  $('#pc-paper-color').addEventListener('change',()=>{editingControl=null;});
  $('#pc-show-art').addEventListener('change',()=>{remember();getDesign().showArt=$('#pc-show-art').checked;paintBase();});

  $('#pc-fields').addEventListener('input',event=>{
    const input=event.target,prop=input.dataset.prop,layer=currentLayer();if(!prop||!layer)return;
    const numeric=['x','y','width','height','fontSize','rotation','opacity','zoom','focalX','focalY','lineHeight'].includes(prop);
    let value=numeric?Number(input.value):input.value;
    if(numeric){if(input.value===''||!Number.isFinite(value))return;value=clamp(value,Number(input.min),Number(input.max));}
    if(layer[prop]===value)return;
    if(editingControl!==input){remember();editingControl=input;}
    layer[prop]=value;
    if(layer.type==='image'&&layer.shape==='circle'&&(prop==='width'||prop==='height'||prop==='shape')){
      const size=Math.min(900,prop==='height'?layer.height:layer.width);layer.width=layer.height=size;
      ['width','height'].forEach(key=>{const field=$(`[data-prop="${key}"]`);if(field&&field!==input)field.value=size;});
    }
    const b=bounds(layer);layer.x=clamp(layer.x,0,Math.max(0,WIDTH-b.width));layer.y=clamp(layer.y,0,Math.max(0,HEIGHT-b.height));
    ['x','y'].forEach(key=>{const field=$(`[data-prop="${key}"]`);if(field&&field!==input)field.value=Math.round(layer[key]);});
    paintLayers();if(prop==='text')paintList();
  });
  $('#pc-fields').addEventListener('focusout',()=>{editingControl=null;});

  $('#pc-text-file').addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    if(file.size>64*1024){announce('请导入小于 64 KB 的纯文字文件。 / Please use a plain text file under 64 KB.');return;}
    working=true;syncButtons();
    try{
      const value=(await file.text()).replace(/^\uFEFF/,'').trim();
      if(!value){announce('文件中没有文字 / This file is empty.');return;}
      const layer=textLayer(value.slice(0,1000));layer.name=file.name;
      if(addLayer(layer)){if(value.length>1000)announce('已导入前 1000 字，可继续编辑。 / The first 1,000 characters were imported.');$('#pc-fields textarea')?.focus();}
    }catch{announce('文字文件暂无法读取，请使用 UTF-8 的 .txt 文件。 / Please use a UTF-8 .txt file.');}
    finally{working=false;syncButtons();}
  });

  $('#pc-image-file').addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    const kind=uploadKind,target=currentLayer(),design=getDesign();
    if(kind!=='replace'&&design.layers.length>=MAX_LAYERS){announce('每面最多 20 个元素，请先删除一项。 / Each side supports up to 20 layers.');return;}
    working=true;syncButtons();announce('正在本机处理图片 / Preparing your image on this device…');
    try{
      const image=await prepareImage(file);
      if(kind==='replace'&&target?.type==='image'&&design.layers.includes(target)){remember();Object.assign(target,image,{name:file.name});paint();announce('图片已替换 / Image replaced.');}
      else{
        const portrait=kind==='portrait',width=portrait?340:560,height=portrait?340:clamp(Math.round(560*image.naturalHeight/image.naturalWidth),160,650);
        addLayer({id:uid(),type:'image',name:file.name,portrait,...image,x:portrait?1040:760,y:portrait?330:280,width,height,shape:portrait?'circle':'rounded',fit:'cover',zoom:1,focalX:50,focalY:50,rotation:0,opacity:1});
      }
    }catch(error){announce(error.message||'图片暂无法读取 / This image could not be read.');}
    finally{working=false;syncButtons();}
  });

  function point(event){const matrix=canvas.getScreenCTM();return matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()):new DOMPoint(0,0);}
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    const group=event.target.closest('[data-layer]');if(!group){choose(null);return;}
    event.preventDefault();choose(group.dataset.layer);canvas.focus({preventScroll:true});
    const layer=currentLayer();if(!layer)return;drag={id:layer.id,point:point(event),x:layer.x,y:layer.y,remembered:false};canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if(!drag)return;const layer=getDesign().layers.find(item=>item.id===drag.id);if(!layer)return;
    const next=point(event),dx=next.x-drag.point.x,dy=next.y-drag.point.y;
    if(!drag.remembered&&Math.abs(dx)+Math.abs(dy)<3)return;
    if(!drag.remembered){remember();drag.remembered=true;}
    const b=bounds(layer);layer.x=Math.round(clamp(drag.x+dx,0,Math.max(0,WIDTH-b.width)));layer.y=Math.round(clamp(drag.y+dy,0,Math.max(0,HEIGHT-b.height)));paintLayers();
  });
  function endDrag(){if(drag){drag=null;paintFields();}}
  canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);canvas.addEventListener('lostpointercapture',endDrag);
  canvas.addEventListener('focusin',event=>{const group=event.target.closest('[data-layer]');if(group)choose(group.dataset.layer);});
  canvas.addEventListener('keydown',event=>{
    const group=event.target.closest('[data-layer]');
    if((event.key==='Enter'||event.key===' ')&&group){event.preventDefault();choose(group.dataset.layer);$('#pc-fields textarea, #pc-fields input, #pc-fields select')?.focus();return;}
    if(!currentLayer())return;
    if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();removeLayer();canvas.focus();return;}
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];if(!delta)return;
    event.preventDefault();remember();const layer=currentLayer(),b=bounds(layer),step=event.shiftKey?10:1;
    layer.x=clamp(layer.x+delta[0]*step,0,Math.max(0,WIDTH-b.width));layer.y=clamp(layer.y+delta[1]*step,0,Math.max(0,HEIGHT-b.height));paintLayers();paintFields();canvas.focus();
  });
  dialog.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(event.target.matches('input,textarea,select'))return;
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();undo(event.shiftKey);}
  });
  dialog.addEventListener('close',()=>{document.body.style.overflow=previousOverflow;onClose();});
  return {open(){if(dialog.open)return;previousOverflow=document.body.style.overflow;dialog.showModal();document.body.style.overflow='hidden';syncContext();announce('正反面均可自行设计 / Design either side of your postcard.');}};
}
