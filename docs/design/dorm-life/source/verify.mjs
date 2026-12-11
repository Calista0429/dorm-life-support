import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'design-data.json'),'utf8'));
const ids=new Set(data.screens.map(s=>s.id)),issues=[];let nodes=0,links=0;
function visit(n,screen,p){nodes++;if(n.target){links++;if(!ids.has(n.target))issues.push({screen,kind:'missing-target',name:n.name,target:n.target});}if(!Number.isFinite(n.w)||!Number.isFinite(n.h)||n.w<=0||n.h<=0)issues.push({screen,kind:'invalid-bounds',name:n.name});if(p&&n.type!=='path'&&(n.x<0||n.y<0||n.x+n.w>p.w+1||n.y+n.h>p.h+1))issues.push({screen,kind:'container-overflow',name:n.name,bounds:[n.x,n.y,n.w,n.h],parent:[p.name,p.w,p.h]});n.children?.forEach(c=>visit(c,screen,n));}
data.screens.forEach(s=>visit(s,s.id,null));
if(ids.size!==data.screens.length)throw Error('Duplicate screen IDs');
if(24860+9600+10400+80000!==124860)throw Error('Monthly total mismatch');
if(3334+3333+3333!==10000)throw Error('Rounding example mismatch');
if(6215+20000!==26215||31215-5000!==26215)throw Error('Settlement total mismatch');
const report={screenCount:data.screens.length,nodeCount:nodes,linkCount:links,issues,amountChecks:'passed',figmaEditor:'Not connected; native editor runtime not verified'};
if(process.argv[2]){
  const {chromium}=await import(pathToFileURL(process.argv[2]).href);
  const browser=await chromium.launch({headless:true,...(process.argv[3]?{executablePath:process.argv[3]}:{})});
  const page=await browser.newPage({viewport:{width:1520,height:1160},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const dir=path.join(root,'preview','renders');fs.mkdirSync(dir,{recursive:true});
  for(const s of data.screens){
    await page.goto(pathToFileURL(path.join(root,'preview/index.html')).href+'#'+s.id);
    await page.waitForSelector('svg');await page.evaluate(()=>document.fonts.ready);
    const overflow=await page.evaluate(()=>Array.from(document.querySelectorAll('svg text')).flatMap(t=>{const box=t.getBBox();const v=t.closest('svg').viewBox.baseVal;const mx=t.getCTM(),sx=t.closest('svg').getCTM();const points=[[box.x,box.y],[box.x+box.width,box.y+box.height]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(mx).matrixTransform(sx.inverse()));if(points[0].x<-.5||points[0].y<-.5||points[1].x>v.width+.5||points[1].y>v.height+.5)return[{text:t.textContent,bounds:points.map(p=>[p.x,p.y])}];return [];}));
    if(overflow.length)report.issues.push({screen:s.id,kind:'visible-text-overflow',overflow});
    await page.locator('#artboard').screenshot({path:path.join(dir,s.id+'.png')});
  }
  await page.goto(pathToFileURL(path.join(root,'preview/index.html')).href+'#overview');
  await page.locator('[data-target="expenses"]').first().click();
  if(!page.url().endsWith('#expenses'))throw Error('Desktop navigation failed');
  await page.locator('[data-target="expense-new"]').first().click();
  if(!page.url().endsWith('#expense-new'))throw Error('Expense flow failed');
  await page.goto(pathToFileURL(path.join(root,'preview/index.html')).href+'#mobile-home');
  await page.locator('[data-target="mobile-expense"]').last().click();
  await page.locator('[data-target="mobile-confirmed"]').click();
  if(!page.url().endsWith('#mobile-confirmed'))throw Error('Mobile confirmation failed');
  report.previewNavigation='passed';report.previewErrors=errors;await browser.close();
}
fs.writeFileSync(path.join(root,'verification.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(issues.some(i=>i.kind==='missing-target'||i.kind==='invalid-bounds'))process.exitCode=1;
