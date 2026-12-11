/* Native Figma importer. DATA is embedded by package.mjs. No network or backend calls. */
(async function main() {
  const marker='tongshe-design-v1';
  const existing=figma.root.children.find(p=>p.getPluginData(marker)==='complete');
  if(existing){await figma.setCurrentPageAsync(existing);figma.closePlugin('同舍设计已存在，已打开已有设计页。');return;}
  const loading=figma.notify('正在生成同舍设计稿，请稍候…',{timeout:Infinity});
  const fonts=await figma.listAvailableFontsAsync();
  const families=['PingFang SC','Noto Sans SC','Noto Sans CJK SC','Microsoft YaHei','Source Han Sans SC','Inter'];
  let selected=null;
  for(const family of families){if(fonts.some(f=>f.fontName.family===family)){selected=family;break;}}
  if(!selected)throw new Error('请先启用 PingFang SC 或 Noto Sans SC 字体。');
  const styles=fonts.filter(f=>f.fontName.family===selected).map(f=>f.fontName);
  function fontFor(weight){const wishes=weight>=600?['Semibold','SemiBold','DemiBold','Bold','Medium','Regular']:weight>=500?['Medium','Regular']:['Regular','Normal','Light'];for(const style of wishes){const f=styles.find(f=>f.style===style);if(f)return f;}return styles[0];}
  const loaded=new Set();for(const w of [400,500,600]){const f=fontFor(w),key=JSON.stringify(f);if(!loaded.has(key)){await figma.loadFontAsync(f);loaded.add(key);}}
  const page=figma.createPage();page.name='同舍 · 宿舍生活支持系统';await figma.setCurrentPageAsync(page);
  page.setPluginData('source','dorm-life-support / design-data.json');
  const color=h=>({r:parseInt(h.slice(1,3),16)/255,g:parseInt(h.slice(3,5),16)/255,b:parseInt(h.slice(5,7),16)/255});
  const paint=h=>[{type:'SOLID',color:color(h)}];
  const colorStyles={};
  for(const [name,value]of Object.entries(DATA.tokens)){const s=figma.createPaintStyle();s.name='同舍/颜色/'+name;s.paints=paint(value);colorStyles[value]=s.id;}
  const textStyles={};
  async function fill(node,hex){node.fills=hex?paint(hex):[];if(hex&&colorStyles[hex]&&node.setFillStyleIdAsync)await node.setFillStyleIdAsync(colorStyles[hex]);}
  async function textStyle(spec){const k=spec.size+'-'+spec.weight;if(textStyles[k])return textStyles[k];const st=figma.createTextStyle();st.name='同舍/字体/'+spec.size+'/'+spec.weight;st.fontName=fontFor(spec.weight);st.fontSize=spec.size;st.lineHeight={unit:'PIXELS',value:spec.lineHeight};textStyles[k]=st.id;return st.id;}
  const masters=new Map(),links=[],frames=new Map();
  const library=figma.createSection();library.name='04 · 可复用组件';page.appendChild(library);library.x=0;library.y=0;library.resizeWithoutConstraints(6400,2200);library.fills=paint('#F5F7F4');
  async function decorate(node,spec){node.name=spec.name||spec.title;node.x=spec.x||0;node.y=spec.y||0;if(spec.fill!==undefined)await fill(node,spec.fill);if(spec.stroke&&'strokes'in node){node.strokes=paint(spec.stroke);node.strokeWeight=1;node.strokeAlign='INSIDE';}if('cornerRadius'in node)node.cornerRadius=spec.r||0;}
  async function native(spec,parent,useMaster=true){
    if(useMaster&&spec.kind){
      const key=JSON.stringify([spec.kind,spec.variant,spec.w,spec.h,spec.children.map(c=>c.text)]);
      let master=masters.get(key);
      if(!master){
        master=figma.createComponent();master.name=spec.name;library.appendChild(master);master.resize(spec.w,spec.h);await decorate(master,{...spec,x:0,y:0});
        for(const child of spec.children)await native(child,master,false);
        if(spec.auto){master.layoutMode='HORIZONTAL';master.primaryAxisSizingMode='FIXED';master.counterAxisSizingMode='FIXED';master.primaryAxisAlignItems='CENTER';master.counterAxisAlignItems='CENTER';master.paddingLeft=spec.kind==='button'?12:8;master.paddingRight=master.paddingLeft;master.itemSpacing=0;master.resize(spec.w,spec.h);}
        master.description='同舍设计组件 / 文本可覆盖；布局与语义颜色可复用。';
        const labelNode=master.children.find(c=>c.type==='TEXT');
        if(labelNode){const prop=master.addComponentProperty('标签','TEXT',labelNode.characters);labelNode.componentPropertyReferences={characters:prop};}
        const idx=masters.size;master.x=40+(idx%8)*780;master.y=52+Math.floor(idx/8)*100;masters.set(key,master);
      }
      const instance=master.createInstance();parent.appendChild(instance);instance.x=spec.x;instance.y=spec.y;instance.name=spec.name;if(spec.target)links.push([instance,spec.target]);return instance;
    }
    let n;
    if(spec.type==='text'){
      n=figma.createText();parent.appendChild(n);n.fontName=fontFor(spec.weight);n.fontSize=spec.size;n.lineHeight={unit:'PIXELS',value:spec.lineHeight};n.characters=spec.text;n.textAlignHorizontal=spec.align==='center'?'CENTER':spec.align==='right'?'RIGHT':'LEFT';n.textAutoResize='NONE';n.resize(spec.w,spec.h);await n.setTextStyleIdAsync(await textStyle(spec));await fill(n,spec.color);
    }else if(spec.type==='icon'){
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="'+spec.path+'" fill="none" stroke="'+spec.color+'" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      n=figma.createNodeFromSvg(svg);parent.appendChild(n);n.resize(spec.w,spec.h);
    }else if(spec.type==='path'){
      n=figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="'+spec.w+'" height="'+spec.h+'"><path d="'+spec.path+'" fill="none" stroke="'+spec.color+'" stroke-width="'+(spec.strokeWidth||2)+'" stroke-linejoin="round"/></svg>');parent.appendChild(n);n.resize(spec.w,spec.h);
    }else if(spec.type==='rect'){
      n=figma.createRectangle();parent.appendChild(n);n.resize(spec.w,spec.h);
    }else{
      n=figma.createFrame();parent.appendChild(n);n.resize(spec.w,spec.h);n.clipsContent=false;
    }
    await decorate(n,spec);
    if(spec.children)for(const child of spec.children)await native(child,n);
    if(spec.target)links.push([n,spec.target]);
    return n;
  }
  let sectionY=0;
  for(const [index,group]of ['设计规范','桌面端','手机端'].entries()){
    const list=DATA.screens.filter(s=>s.group===group);const columns=group==='手机端'?6:3;const cellWidth=group==='手机端'?470:1520;const cellHeight=group==='手机端'?964:1120;const rows=Math.ceil(list.length/columns);
    const section=figma.createSection();section.name=String(index+1).padStart(2,'0')+' · '+group;page.appendChild(section);section.x=0;section.y=sectionY;section.resizeWithoutConstraints(columns*cellWidth+80,rows*cellHeight+100);section.fills=paint('#E7ECE6');
    for(let i=0;i<list.length;i++){
      const s=list[i];const f=await native({...s,type:'frame',name:s.title,x:40+(i%columns)*cellWidth,y:60+Math.floor(i/columns)*cellHeight},section);
      f.clipsContent=true;f.setPluginData('screenId',s.id);f.exportSettings=[{format:'PNG',constraint:{type:'SCALE',value:1}}];frames.set(s.id,f);
    }
    sectionY+=rows*cellHeight+260;
  }
  library.y=sectionY;library.resizeWithoutConstraints(6400,Math.ceil(masters.size/8)*100+100);
  let connected=0;for(const [node,target]of links){const dest=frames.get(target);if(dest){await node.setReactionsAsync([{trigger:{type:'ON_CLICK'},actions:[{type:'NODE',destinationId:dest.id,navigation:'NAVIGATE',transition:null,preserveScrollPosition:false}]}]);connected++;}}
  page.flowStartingPoints=[{nodeId:frames.get('overview').id,name:'桌面 · 宿舍概览'},{nodeId:frames.get('mobile-home').id,name:'手机 · 关键流程'}];
  page.setPluginData(marker,'complete');page.selection=[frames.get('overview')];figma.viewport.scrollAndZoomIntoView([frames.get('overview')]);
  loading.cancel();figma.closePlugin('已生成 '+DATA.screens.length+' 张画板、'+masters.size+' 个组件、'+connected+' 条原型连线。'+(selected==='Inter'?'请替换为中文字体以确保中文字形完整。':''));
})().catch(err=>{console.error(err);figma.closePlugin('导入未完成：'+err.message+'。已生成部分保留在新页面，可删除该页后重试。');});
