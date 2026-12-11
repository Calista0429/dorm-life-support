const page=await figma.getNodeByIdAsync(PAGE_ID);if(page?.type!=='PAGE')throw new Error('English page missing');await figma.setCurrentPageAsync(page);
for(const style of ['Regular','Medium','Bold'])await figma.loadFontAsync({family:'Noto Sans SC',style});
const changed=new Set(),overflow=[],adjusted=[],evidence=[];
const translate=s=>Object.prototype.hasOwnProperty.call(DICT,s)?DICT[s]:s;
function remainingWidth(n){const p=n.parent;if(!p||!('width'in p)||!('children'in p))return n.width;let end=p.width-8;for(const s of p.children){if(s.id===n.id||s.visible===false)continue;if(s.x>n.x+1&&s.y<n.y+n.height-1&&s.y+s.height>n.y+1)end=Math.min(end,s.x-8);}return Math.max(n.width,end-n.x);}
function fit(n,frameKey){const w=n.width,h=n.height,x=n.x,y=n.y,initial=n.fontSize;if(typeof initial!=='number')throw new Error('Mixed font size');const originalLine=n.lineHeight;if(originalLine===figma.mixed)throw new Error('Mixed line height');
 n.textAutoResize='WIDTH_AND_HEIGHT';const intrinsic=n.width;
 n.textAutoResize='NONE';n.resize(w,h);if(n.parent?.type!=='INSTANCE'){n.x=x;n.y=y;}
 let width=w;const p=n.parent;
 if(intrinsic>w+0.5&&p?.type==='INSTANCE'&&p.children.length===1){const padLeft=p.paddingLeft||8,padRight=p.paddingRight||8,need=intrinsic+padLeft+padRight,available=remainingWidth(p);if(need<=available){p.resize(Math.ceil(need),p.height);width=Math.ceil(intrinsic);n.resize(width,h);changed.add(p.id);}}
 else if(intrinsic>w+0.5&&n.textAlignHorizontal==='LEFT'&&p&&'layoutMode'in p&&p.layoutMode==='NONE'){width=Math.min(Math.ceil(intrinsic),remainingWidth(n));n.resize(width,h);}
 n.textAutoResize='HEIGHT';n.resize(width,h);
 const minSize=Math.min(initial,11);let size=initial;
 while(n.height>h+0.75&&size>minSize){size=Math.max(minSize,size-0.5);n.fontSize=size;n.lineHeight={unit:'PIXELS',value:Math.max(size+2,Math.round(size*1.5))};n.resize(width,h);}
 const actualHeight=n.height;
 if(actualHeight>h+0.75)overflow.push({id:n.id,screen:frameKey,text:n.characters,width,availableHeight:h,requiredHeight:actualHeight,size});
 if(width!==w||size!==initial)adjusted.push({id:n.id,fromWidth:w,width,fromSize:initial,size});
 n.textAutoResize='NONE';n.resize(width,h);if(p?.type!=='INSTANCE'){n.x=x;n.y=y;}changed.add(n.id);
}
for(const target of TARGETS){
 const root=await figma.getNodeByIdAsync(target.id);if(!root||!['FRAME','SECTION'].includes(root.type)||root.parent?.id!==page.id&&root.parent?.parent?.id!==page.id)throw new Error('Invalid target '+target.key);
 root.name=target.name;changed.add(root.id);
 const instances=root.findAllWithCriteria({types:['INSTANCE']});
 for(const instance of instances){const props={};for(const[k,v]of Object.entries(instance.componentProperties)){if(v.type==='TEXT'&&typeof v.value==='string'&&translate(v.value)!==v.value)props[k]=translate(v.value);}if(Object.keys(props).length){instance.setProperties(props);changed.add(instance.id);for(const [k,value]of Object.entries(props))if(instance.componentProperties[k]?.value!==value)throw new Error('Text override failed');}}
 const texts=root.findAllWithCriteria({types:['TEXT']});
 for(const n of texts){const value=translate(n.characters);if(value!==n.characters){n.characters=value;}fit(n,target.key);n.name=n.characters.replace(/\n/g,' ').slice(0,90)||'Text';}
 for(const n of root.findAllWithCriteria({types:['FRAME','INSTANCE']})){const newName=translate(n.name);if(newName!==n.name){n.name=newName;changed.add(n.id);}else if(n.type==='INSTANCE'){const t=n.findAllWithCriteria({types:['TEXT']});if(t.length===1){n.name=(n.name.startsWith('Badge/')?'Badge/':'Button/')+t[0].characters;changed.add(n.id);}}}
 evidence.push({screen:target.key,id:root.id,textCount:texts.length,remainingChinese:texts.filter(n=>/[\u3400-\u9fff]/.test(n.characters)).length});
}
return{mutatedNodeIds:[...changed],evidence,adjustedCount:adjusted.length,overflow,smallText:adjusted.filter(a=>a.size<12).length};
