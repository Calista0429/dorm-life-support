import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'design-data.json'),'utf8'));
const out=path.join(root,'cloud-import');fs.mkdirSync(out,{recursive:true});
const all=[];function visit(n){all.push(n);for(const c of n.children||[])visit(c)}data.screens.forEach(visit);
const fonts=[...new Map(all.filter(n=>n.type==='text').map(n=>[`${n.size}-${n.weight}-${n.lineHeight}`,{size:n.size,weight:n.weight,lineHeight:n.lineHeight}])).entries()];
const colors=[...new Set(all.flatMap(n=>[n.fill,n.stroke,n.color]).filter(Boolean))];
const common=`const page=await figma.getNodeByIdAsync('0:1');if(page?.type!=='PAGE')throw new Error('Target page missing');await figma.setCurrentPageAsync(page);
const fontFor=w=>({family:'Noto Sans SC',style:w>=600?'Bold':w>=500?'Medium':'Regular'});
for(const weight of [400,500,600])await figma.loadFontAsync(fontFor(weight));
const rgb=h=>({r:parseInt(h.slice(1,3),16)/255,g:parseInt(h.slice(3,5),16)/255,b:parseInt(h.slice(5,7),16)/255});
const paint=h=>[{type:'SOLID',color:rgb(h)}];`;
const helperDir='/Users/huangbaoxi/.codex/plugins/cache/openai-curated-remote/figma/26.0.0/skills/figma-generate-library/scripts';
const helpers=['createVariableCollection.js','createSemanticTokens.js'].map(f=>fs.readFileSync(path.join(helperDir,f),'utf8')).join('\n');
const foundation=common+helpers+`
if(page.children.length)throw new Error('Import expects inspected empty page');
page.name='同舍 · 宿舍生活支持系统';
const primitive=await createVariableCollection('同舍 · 基础色',['Value']);
const semantic=await createVariableCollection('同舍 · 语义与布局',['Light']);
const base=await createSemanticTokens(primitive.collection,primitive.modeIds,${JSON.stringify(colors.map(h=>({name:'palette/'+h.slice(1),type:'COLOR',values:{Value:h},scopes:[],codeSyntax:{WEB:'var(--palette-'+h.slice(1).toLowerCase()+')'}})))});
const colorVariables={},variableIds=Object.values(base.variables).map(v=>v.id);
for(const [name,hex]of Object.entries(${JSON.stringify(data.tokens)})){
 const p=base.variables['palette/'+hex.slice(1)];if(!p)throw new Error('Missing primitive');
 const v=figma.variables.createVariable('color/'+name,semantic.collection,'COLOR');v.setValueForMode(semantic.modeIds.Light,{type:'VARIABLE_ALIAS',id:p.id});v.scopes=['FRAME_FILL','SHAPE_FILL','TEXT_FILL','STROKE_COLOR'];v.setVariableCodeSyntax('WEB','var(--color-'+name+')');colorVariables[hex]=v.id;variableIds.push(v.id);
}
for(const [name,v]of Object.entries(base.variables)){const h='#'+name.split('/')[1];if(!colorVariables[h])colorVariables[h]=v.id;}
const radiusVariables={},spacingVariables={};
for(const val of [4,8,12,16,20,24,32,40,48]){const v=figma.variables.createVariable('spacing/'+val,semantic.collection,'FLOAT');v.setValueForMode(semantic.modeIds.Light,val);v.scopes=['GAP'];v.setVariableCodeSyntax('WEB','var(--space-'+val+')');spacingVariables[val]=v.id;variableIds.push(v.id);}
for(const val of [6,8,14]){const v=figma.variables.createVariable('radius/'+val,semantic.collection,'FLOAT');v.setValueForMode(semantic.modeIds.Light,val);v.scopes=['CORNER_RADIUS'];v.setVariableCodeSyntax('WEB','var(--radius-'+val+')');radiusVariables[val]=v.id;variableIds.push(v.id);}
const textStyles={};for(const [key,spec]of ${JSON.stringify(fonts)}){const s=figma.createTextStyle();s.name='同舍/字体/'+key;s.fontName=fontFor(spec.weight);s.fontSize=spec.size;s.lineHeight={unit:'PIXELS',value:spec.lineHeight};textStyles[key]=s.id;}
const groups={},createdNodeIds=[page.id];let y=80;
for(const [index,group]of ['设计规范','桌面端','手机端'].entries()){
 const count=${JSON.stringify(Object.fromEntries(['设计规范','桌面端','手机端'].map(g=>[g,data.screens.filter(s=>s.group===g).length])))}[group];const cols=group==='手机端'?6:3,cw=group==='手机端'?470:1520,ch=group==='手机端'?964:1120,rows=Math.ceil(count/cols);
 const n=figma.createSection();page.appendChild(n);n.name=String(index+1).padStart(2,'0')+' · '+group;n.x=80;n.y=y;n.resizeWithoutConstraints(cols*cw+80,rows*ch+100);n.fills=paint('#E7ECE6');groups[group]={id:n.id,cols,cw,ch};createdNodeIds.push(n.id);y+=rows*ch+260;
}
const library=figma.createSection();page.appendChild(library);library.name='04 · 可复用组件';library.x=80;library.y=y;library.resizeWithoutConstraints(6400,2400);library.fills=paint('#F5F7F4');createdNodeIds.push(library.id);
return {createdNodeIds,groups,libraryId:library.id,colorVariables,radiusVariables,spacingVariables,textStyles,variableIds,collectionIds:[primitive.collection.id,semantic.collection.id],components:{},screens:{},links:[],sourceCount:43};`;
fs.writeFileSync(path.join(out,'00-foundation.js'),foundation);
let chunks=[],batch=[];for(const screen of data.screens){if(Buffer.byteLength(JSON.stringify([...batch,screen]))>60000){chunks.push(batch);batch=[];}batch.push(screen)}if(batch.length)chunks.push(batch);
chunks.forEach((screens,i)=>fs.writeFileSync(path.join(out,`batch-${String(i+1).padStart(2,'0')}.json`),JSON.stringify(screens)));
fs.writeFileSync(path.join(out,'common.js'),common);
fs.writeFileSync(path.join(out,'inventory.json'),JSON.stringify({batches:chunks.map((b,i)=>({file:`batch-${String(i+1).padStart(2,'0')}.json`,ids:b.map(s=>s.id)})),sourceScreenIds:data.screens.map(s=>s.id)},null,2));
console.log(JSON.stringify({batches:chunks.length,colors:colors.length,textStyles:fonts.length,foundationBytes:Buffer.byteLength(foundation)}));
