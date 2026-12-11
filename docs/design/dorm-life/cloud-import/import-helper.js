const changed=new Set([page.id]),newComponents={},newScreens={},links=[],evidence=[];
const vars={};for(const id of [...new Set([...Object.values(STATE.colorVariables),...Object.values(STATE.radiusVariables),...Object.values(STATE.spacingVariables)])]){const v=await figma.variables.getVariableByIdAsync(id);if(!v)throw new Error('Missing token '+id);vars[id]=v;}
const library=await figma.getNodeByIdAsync(STATE.libraryId);if(library?.type!=='SECTION')throw new Error('Missing component section');
const parents={};for(const [name,g]of Object.entries(STATE.groups)){const n=await figma.getNodeByIdAsync(g.id);if(n?.type!=='SECTION')throw new Error('Missing screen section');parents[name]=n;}
function track(n){changed.add(n.id);if('children'in n)for(const c of n.children)track(c);}
function applyFill(n,hex,property='fills'){if(!hex){n[property]=[];return;}let p=paint(hex)[0];const vid=STATE.colorVariables[hex];if(vid)p=figma.variables.setBoundVariableForPaint(p,'color',vars[vid]);n[property]=[p];}
function decorate(n,spec){n.name=spec.name||spec.title||spec.type;n.x=spec.x||0;n.y=spec.y||0;if(spec.fill!==undefined)applyFill(n,spec.fill);if(spec.stroke&&'strokes'in n){applyFill(n,spec.stroke,'strokes');n.strokeWeight=1;n.strokeAlign='INSIDE';}if('cornerRadius'in n){n.cornerRadius=spec.r||0;const vid=STATE.radiusVariables[spec.r];if(vid)n.setBoundVariable('cornerRadius',vars[vid]);}}
function componentKey(s){const t=s.children.find(c=>c.type==='text');return JSON.stringify([s.kind,s.variant,s.w,s.h,s.fill,s.stroke,s.r,t?.size,t?.weight,t?.color]);}
async function make(spec,parent,screenId,useMaster=true){
 if(useMaster&&spec.kind){
  const key=componentKey(spec);let record=newComponents[key]||STATE.components[key],master;
  if(record){master=await figma.getNodeByIdAsync(record.id);if(master?.type!=='COMPONENT'||master.parent?.id!==library.id)throw new Error('Component missing');}
  else{
   master=figma.createComponent();library.appendChild(master);master.resize(spec.w,spec.h);decorate(master,{...spec,x:0,y:0});master.name='同舍/'+spec.kind+'/'+spec.variant+'/'+spec.w+'×'+spec.h;
   for(const child of spec.children)await make(child,master,screenId,false);
   master.layoutMode='HORIZONTAL';master.primaryAxisSizingMode='FIXED';master.counterAxisSizingMode='FIXED';master.primaryAxisAlignItems='CENTER';master.counterAxisAlignItems='CENTER';master.paddingLeft=spec.kind==='button'?12:8;master.paddingRight=master.paddingLeft;master.itemSpacing=0;master.resize(spec.w,spec.h);
   const pad=STATE.spacingVariables[master.paddingLeft];if(pad){master.setBoundVariable('paddingLeft',vars[pad]);master.setBoundVariable('paddingRight',vars[pad]);}
   master.description='同舍 · '+(spec.kind==='button'?'操作按钮':'语义状态标签')+'。通过标签属性覆盖文字；颜色与圆角绑定设计变量。';
   const label=master.children.find(n=>n.type==='TEXT');if(!label)throw new Error('Component label missing');
   const property=master.addComponentProperty('标签','TEXT',label.characters);label.componentPropertyReferences={characters:property};
   const idx=Object.keys(STATE.components).length+Object.keys(newComponents).length;master.x=40+(idx%8)*780;master.y=60+Math.floor(idx/8)*100;
   record={id:master.id,property};newComponents[key]=record;track(master);changed.add(library.id);
  }
  const instance=master.createInstance();parent.appendChild(instance);instance.x=spec.x;instance.y=spec.y;instance.name=spec.name;
  const labelSpec=spec.children.find(n=>n.type==='text');if(!labelSpec)throw new Error('Missing instance label');instance.setProperties({[record.property]:labelSpec.text});
  if(instance.componentProperties[record.property]?.value!==labelSpec.text)throw new Error('Label override failed');
  track(instance);changed.add(parent.id);if(spec.target)links.push({sourceId:instance.id,sourceScreen:screenId,target:spec.target});return instance;
 }
 let n;
 if(spec.type==='text'){
  n=figma.createText();parent.appendChild(n);n.fontName=fontFor(spec.weight);n.fontSize=spec.size;n.lineHeight={unit:'PIXELS',value:spec.lineHeight};n.characters=spec.text;n.textAlignHorizontal=spec.align==='center'?'CENTER':spec.align==='right'?'RIGHT':'LEFT';n.textAutoResize='NONE';n.resize(spec.w,spec.h);
  const style=STATE.textStyles[`${spec.size}-${spec.weight}-${spec.lineHeight}`];if(!style)throw new Error('Text style missing');await n.setTextStyleIdAsync(style);applyFill(n,spec.color);
 }else if(spec.type==='icon'){
  n=figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="'+spec.path+'" fill="none" stroke="'+spec.color+'" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>');parent.appendChild(n);n.resize(spec.w,spec.h);
 }else if(spec.type==='path'){
  n=figma.createNodeFromSvg('<svg xmlns="http://www.w3.org/2000/svg" width="'+spec.w+'" height="'+spec.h+'"><path d="'+spec.path+'" fill="none" stroke="'+spec.color+'" stroke-width="'+(spec.strokeWidth||2)+'" stroke-linejoin="round"/></svg>');parent.appendChild(n);n.resize(spec.w,spec.h);
 }else if(spec.type==='rect'){n=figma.createRectangle();parent.appendChild(n);n.resize(spec.w,spec.h);}
 else{n=spec.auto?figma.createAutoLayout('HORIZONTAL'):figma.createFrame();parent.appendChild(n);n.resize(spec.w,spec.h);n.clipsContent=false;}
 decorate(n,spec);if(spec.children)for(const c of spec.children)await make(c,n,screenId);track(n);changed.add(parent.id);if(spec.target)links.push({sourceId:n.id,sourceScreen:screenId,target:spec.target});return n;
}
for(const screen of BATCH){
 if(STATE.screens[screen.id]){const n=await figma.getNodeByIdAsync(STATE.screens[screen.id]);if(n?.type!=='FRAME')throw new Error('Previously imported screen missing');continue;}
 const g=STATE.groups[screen.group],index=INVENTORY[screen.group].indexOf(screen.id);if(!g||index<0)throw new Error('Invalid screen inventory');
 const n=await make({...screen,type:'frame',name:screen.id+' · '+screen.title,x:40+(index%g.cols)*g.cw,y:60+Math.floor(index/g.cols)*g.ch},parents[screen.group],screen.id);n.clipsContent=true;n.exportSettings=[{format:'PNG',constraint:{type:'SCALE',value:1}}];newScreens[screen.id]=n.id;
 evidence.push({screen:screen.id,id:n.id,width:n.width,height:n.height,textNodes:n.findAllWithCriteria({types:['TEXT']}).length,instances:n.findAllWithCriteria({types:['INSTANCE']}).length});
}
return {createdOrMutatedNodeIds:[...changed],newComponents,newScreens,links,evidence};
