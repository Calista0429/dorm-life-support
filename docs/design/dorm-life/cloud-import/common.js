const page=await figma.getNodeByIdAsync('0:1');if(page?.type!=='PAGE')throw new Error('Target page missing');await figma.setCurrentPageAsync(page);
const fontFor=w=>({family:'Noto Sans SC',style:w>=600?'Bold':w>=500?'Medium':'Regular'});
for(const weight of [400,500,600])await figma.loadFontAsync(fontFor(weight));
const rgb=h=>({r:parseInt(h.slice(1,3),16)/255,g:parseInt(h.slice(3,5),16)/255,b:parseInt(h.slice(5,7),16)/255});
const paint=h=>[{type:'SOLID',color:rgb(h)}];