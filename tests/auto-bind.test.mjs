
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
const operation=await readFile(new URL('../operation.js',import.meta.url),'utf8');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const boot=new AsyncFunction('chrome','document','Option','setInterval','crypto',
 app.replace('import {operate} from "./operation.js";','const operate=()=>{};')+
 '\nreturn { checkBindings, bound:()=>bound, busy:v=>{busy=v} };');
const muse='https://muse.ai/conversation/saved',dot='https://chatgpt.com/dots/example-room';
async function setup({embed=false,configured=true}={}){
 const store=configured?{agentDotUrl:dot,rememberedMuse:{id:20,url:muse,title:'Muse Saved'},embeddedPanels:embed}:{embeddedPanels:embed};
 let tabs=[{id:20,url:muse,title:'Muse Saved'},{id:30,url:dot,title:'Exrem'}];
 let frames=[{parentFrameId:0,documentId:'m1',url:muse},{parentFrameId:0,documentId:'d1',url:dot}];
 const calls=[],nodes={};
 const el=id=>nodes[id]??=( {value:'',textContent:'',children:[],disabled:false,
  add(x){this.children.push(x)},replaceChildren(...x){this.children=x;this.value=''},
  removeAttribute(){delete this.src},getAttribute(){return this.src??null;}});
 let timer, healthy=true;
 const doc={activeElement:null,getElementById:el,querySelectorAll:()=>[]};
 const api={runtime:{id:'test'},storage:{local:{get:async()=>({...store}),set:async p=>Object.assign(store,p)}},
 tabs:{query:async({url})=>tabs.filter(t=>t.url.startsWith(new URL(url).origin)),get:async id=>tabs.find(t=>t.id===id),getCurrent:async()=>({id:9}),create:async opts=>calls.push(['create',opts])},
 declarativeNetRequest:{updateSessionRules:async()=>{}},webNavigation:{getAllFrames:async()=>frames},
 scripting:{executeScript:async({target,args})=>{calls.push(['script',args[2],args[1],target]);return [{documentId:target.documentIds?.[0]??'tab-'+target.tabId,result:args[2]==='health'?{healthy}:args[2]==='snapshot'?{text:'fixture'}:'Bound'}];}}};
 const a=await boot(api,doc,function O() {},(f,ms)=>{assert.equal(ms,30000);timer=f},globalThis.crypto);
 return {a,timer,calls,el,doc,fail:()=>healthy=false,frames:x=>frames=x,tabs:x=>tabs=x};
}
const count=(x,phase)=>x.calls.filter(c=>c[0]==='script'&&c[1]===phase).length;
const tab=await setup(); assert.equal(tab.a.bound().length,2); assert.equal(count(tab,'bind'),2);
await tab.timer(); assert.equal(count(tab,'bind'),2);
tab.fail(); await tab.timer(); assert.equal(count(tab,'bind'),4);
tab.a.busy(true); await tab.timer(); assert.equal(count(tab,'bind'),4);tab.a.busy(false);
tab.el('dot').value='https://chatgpt.com/dots/unapproved';tab.el('dot').oninput();await tab.timer();assert.equal(count(tab,'bind'),4);
const duplicate=await setup(); duplicate.fail();
duplicate.tabs([{id:20,url:muse,title:'Muse Saved'},{id:30,url:dot,title:'Dot'},{id:31,url:dot,title:'Dot'}]);
await duplicate.timer();assert.equal(duplicate.a.bound().length,0);assert.equal(count(duplicate,'bind'),2);
const embed=await setup({embed:true}); await embed.timer();assert.equal(count(embed,'bind'),2);
embed.fail();embed.frames([{parentFrameId:0,documentId:'m2',url:muse},{parentFrameId:0,documentId:'d2',url:dot}]);
await embed.timer();assert.equal(count(embed,'bind'),4);assert.deepEqual(embed.a.bound().map(r=>r.documentId),['m2','d2']);
const fresh=await setup({configured:false});await fresh.timer();assert.equal(count(fresh,'bind'),0);
for (const x of [tab,duplicate,embed,fresh]) assert(!x.calls.some(c=>c[0]==='script'&&['prepare','verify','send'].includes(c[1])));
const operate=new Function(operation.replace('export function operate','function operate')+'\nreturn operate')();
globalThis.location={href:dot};
const fixture={checkVisibility:()=>true,getBoundingClientRect:()=>({width:50})};
globalThis.document={title:'Dot',querySelectorAll:()=>[fixture]};
globalThis.window={addEventListener(){}};
assert.equal(operate('Exrem',dot,'bind','token',''),'Bound');
assert.equal(operate('Exrem',dot,'health','token','').healthy,true);
document.querySelectorAll=()=>[{...fixture}];
assert.equal(operate('Exrem',dot,'health','token','').healthy,false);
location.href='https://chatgpt.com/dots/other';
assert.equal(operate('Exrem',dot,'health','token','').error,'Destination changed');
console.log('Passed: cadence, healthy no-op, tab/frame recovery, busy and unsaved guards, ambiguity, new profile, no sends, replaced editor, wrong route.');
