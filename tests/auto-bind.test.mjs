
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
const operation=await readFile(new URL('../operation.js',import.meta.url),'utf8');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const boot=new AsyncFunction('chrome','document','Option','setInterval','setTimeout','crypto',
 app.replace('import {operate} from "./operation.js";','const operate=()=>{};')+
 '\nreturn { checkBindings, bound:()=>bound, busy:v=>{busy=v} };');
const muse='https://muse.ai/conversation/saved',dot='https://chatgpt.com/dots/example-room',gpt='https://chatgpt.com/c/abc-123';
async function setup({configured=true,museTabTitle='Muse Saved',savedTitle='Muse Saved',framesOpt=null,gptChat=false,p4=false,p4home=false}={}){
 const store=configured?{agentDotUrl:dot,rememberedMuse:{id:20,url:muse,...(savedTitle?{title:savedTitle}:{})},...(gptChat?{rememberedChatgpt:{id:40,url:gpt,title:'ChatGPT Saved'}}:{}),...(p4?{panel4Visible:true,panel4Provider:'chatgpt',rememberedChatgpt2:{url:'https://chatgpt.com/c/def-456'}}:{}),...(p4home?{panel4Visible:true,panel4Provider:'chatgpt'}:{})}:{};
 let tabs=[{id:20,url:muse,title:museTabTitle},{id:30,url:dot,title:'Exrem'}];
 if(gptChat) tabs.push({id:40,url:gpt,title:'ChatGPT Saved'});
 let frames=framesOpt??[{parentFrameId:0,documentId:'m1',url:muse},{parentFrameId:0,documentId:'d1',url:dot},{parentFrameId:0,documentId:'g0',url:'https://chatgpt.com/'},...(gptChat?[{parentFrameId:0,documentId:'g1',url:gpt}]:[]),...(p4?[{parentFrameId:0,documentId:'g2',url:'https://chatgpt.com/c/def-456'}]:[])];
 const calls=[],nodes={},startup=[];
 const el=id=>nodes[id]??=( {value:'',textContent:'',children:[],disabled:false,
  add(x){this.children.push(x)},replaceChildren(...x){this.children=x;this.value=''},
  addEventListener(){},
  setAttribute(k,v){this[k]=v},removeAttribute(){delete this.src},getAttribute(k){return k==='src'?(this.src??null):(this[k]??null);}});
 let timer, healthy=true;
 const removedIds=new Set(['muse','chatgpt','panel4','embedded','dry']);
 const doc={activeElement:null,getElementById:id=>removedIds.has(id)?null:el(id),querySelectorAll:()=>[]};
 const api={runtime:{id:'test'},storage:{local:{get:async()=>({...store}),set:async p=>Object.assign(store,p)}},
 tabs:{query:async({url})=>tabs.filter(t=>t.url.startsWith(new URL(url).origin)),get:async id=>tabs.find(t=>t.id===id),getCurrent:async()=>({id:9}),create:async opts=>calls.push(['create',opts])},
 declarativeNetRequest:{updateSessionRules:async()=>{}},webNavigation:{getAllFrames:async()=>frames},
 scripting:{executeScript:async({target,args})=>{calls.push(['script',args[2],args[1],target,args[6]??null]);return [{documentId:target.documentIds?.[0]??'tab-'+target.tabId,result:args[2]==='health'?{healthy}:args[2]==='snapshot'?{text:'fixture'}:'Bound'}];}}};
 const a=await boot(api,doc,function O() {},(f,ms)=>{assert.equal(ms,30000);timer=f},(f,ms)=>{assert.ok(ms===500||ms===3000);startup.push(f)},globalThis.crypto);
 return {a,timer,calls,el,doc,startup,pump:async()=>{assert(startup.length);startup.shift()();await new Promise(setImmediate);},fail:()=>healthy=false,frames:x=>frames=x,tabs:x=>tabs=x};
}
const count=(x,phase)=>x.calls.filter(c=>c[0]==='script'&&c[1]===phase).length;
// Live panels are the only mode since 1.24.0: the old tab-mode
// scenarios went away with the Live panels checkbox.
const embed=await setup(); assert.equal(count(embed,'bind'),0);
await embed.pump(); assert.equal(count(embed,'bind'),3); assert.equal(embed.startup.length,0);
embed.fail();embed.frames([{parentFrameId:0,documentId:'m2',url:muse},{parentFrameId:0,documentId:'d2',url:dot}]);
await embed.timer();assert.equal(count(embed,'bind'),5);assert.deepEqual(embed.a.bound().map(r=>r.documentId),['m2','d2']);
const duplicate=await setup();await duplicate.pump();assert.equal(count(duplicate,'bind'),3);
duplicate.fail();
duplicate.frames([{parentFrameId:0,documentId:'m1',url:muse},{parentFrameId:0,documentId:'d1',url:dot},{parentFrameId:0,documentId:'d2',url:dot}]);
await duplicate.timer();assert.equal(duplicate.a.bound().length,1);assert.equal(duplicate.a.bound()[0].name,'Muse');assert.equal(count(duplicate,'bind'),4);
const stale=await setup();
stale.el('dot').value='https://chatgpt.com/dots/unsaved'; stale.el('dot').oninput();
await stale.pump(); assert.equal(count(stale,'bind'),0); assert.equal(stale.startup.length,0);
const fresh=await setup({configured:false});await fresh.timer();assert.equal(count(fresh,'bind'),3);assert.equal(fresh.a.bound().length,3);assert.ok(fresh.a.bound().some(r=>r.name==='Exrem'&&r.url===dot));assert.equal(fresh.el('dot').value,dot);
const placeholder=await setup({savedTitle:'Muse'});await placeholder.pump();assert.equal(count(placeholder,'bind'),3);
assert.equal(placeholder.calls.find(c=>c[0]==='script'&&c[1]==='bind'&&c[2]===muse)[4],null);
const slow=await setup({framesOpt:[]});for(let i=0;i<45;i++)await slow.pump();assert.equal(count(slow,'bind'),0);
slow.frames([{parentFrameId:0,documentId:'m1',url:muse},{parentFrameId:0,documentId:'d1',url:dot}]);await slow.pump();assert.equal(count(slow,'bind'),2);assert.equal(slow.a.bound().length,2);
// A Muse panel binds to the chat it actually shows (1.34.0): the
// saved address is a thread the frame no longer displays, and the
// frame sits on another thread. Strict matching waited forever.
const moved=await setup({framesOpt:[{parentFrameId:0,documentId:'m9',url:'https://muse.ai/thread/live-1'},{parentFrameId:0,documentId:'d1',url:dot},{parentFrameId:0,documentId:'g0',url:'https://chatgpt.com/'}]});
await moved.pump();
assert.ok(moved.a.bound().some(r=>r.name==='Muse'&&r.url==='https://muse.ai/thread/live-1'));
const embedGpt=await setup({gptChat:true});await embedGpt.pump();assert.equal(count(embedGpt,'bind'),3);assert.equal(embedGpt.a.bound().length,3);
const embedP4=await setup({p4:true});await embedP4.pump();assert.equal(embedP4.a.bound().length,4);assert.ok(embedP4.a.bound().some(r=>r.name==='Panel4'&&r.url==='https://chatgpt.com/c/def-456'));
const embedP4Home=await setup({p4home:true,framesOpt:[{parentFrameId:0,documentId:'m1',url:muse},{parentFrameId:0,documentId:'d1',url:dot},{parentFrameId:0,documentId:'g0',url:'https://chatgpt.com/'},{parentFrameId:0,documentId:'g0b',url:'https://chatgpt.com/'}]});await embedP4Home.pump();assert.equal(embedP4Home.a.bound().length,4);assert.equal(new Set(embedP4Home.a.bound().filter(r=>r.name==='ChatGPT'||r.name==='Panel4').map(r=>r.documentId)).size,2);
const embedGptLate=await setup({gptChat:true,framesOpt:[{parentFrameId:0,documentId:'m1',url:muse},{parentFrameId:0,documentId:'d1',url:dot}]});
await embedGptLate.pump();assert.equal(count(embedGptLate,'bind'),2);assert.equal(embedGptLate.a.bound().length,2);
embedGptLate.frames([{parentFrameId:0,documentId:'m1',url:muse},{parentFrameId:0,documentId:'d1',url:dot},{parentFrameId:0,documentId:'g1',url:gpt}]);
await embedGptLate.timer();assert.equal(count(embedGptLate,'bind'),3);assert.equal(embedGptLate.a.bound().length,3);
for (const x of [embed,duplicate,stale,fresh,placeholder,slow,embedGpt,embedGptLate,embedP4,embedP4Home]) assert(!x.calls.some(c=>c[0]==='script'&&['prepare','verify','send'].includes(c[1])));
const operate=new Function(operation.replace('export function operate','function operate')+'\nreturn operate')();
// Title drift must never rot a binding (1.32.0): Muse titles carry a
// shifting unread count, and ChatGPT retitles chats. Identity is the
// URL, the token and the bound editor alone.
{
  const ed = {value:'', innerText:'', checkVisibility:()=>true, getBoundingClientRect:()=>({width:50}), disabled:false, readOnly:false, focus(){}};
  globalThis.window = {addEventListener(){}};
  globalThis.location = {href:muse};
  globalThis.document = {title:'(2) Chat - Riel', querySelectorAll:()=>[ed]};
  assert.equal(operate('Muse',muse,'bind','mtok',''),'Bound');
  globalThis.document.title = '(7) Chat - Riel';
  assert.equal(operate('Muse',muse,'health','mtok','').healthy,true);
  assert.equal(operate('Muse',muse,'inspect','mtok','hello'),'Ready');
  globalThis.location = {href:gpt};
  globalThis.document = {title:'First title', querySelectorAll:()=>[ed]};
  assert.equal(operate('ChatGPT',gpt,'bind','gtok2',''),'Bound');
  globalThis.document.title = 'Retitled by the model';
  assert.equal(operate('ChatGPT',gpt,'health','gtok2','').healthy,true);
  assert.equal(operate('ChatGPT',gpt,'inspect','gtok2','hello'),'Ready');
}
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
globalThis.location={href:gpt};
globalThis.document={title:'My Saved Chat',querySelectorAll:()=>[fixture]};
assert.equal(operate('ChatGPT',gpt,'bind','gtoken',''),'Bound');
assert.equal(operate('ChatGPT',gpt,'health','gtoken','').healthy,true);
globalThis.location={href:dot};
assert.equal(operate('ChatGPT',dot,'health','gtoken','').error,'ChatGPT identity changed');
globalThis.location={href:'https://chatgpt.com/'};
assert.equal(operate('ChatGPT','https://chatgpt.com/','bind','htoken',''),'Bound');
assert.equal(operate('ChatGPT','https://chatgpt.com/','health','htoken','').healthy,true);
const anchor=(href,text)=>({getAttribute:()=>href,innerText:text});
globalThis.location={href:muse};
globalThis.document={title:'List Page',querySelectorAll:(sel)=>sel.includes('/conversation/')?[anchor('/conversation/aaa','Side Chat One'),anchor('https://muse.ai/conversation/aaa','Side Chat One'),anchor('/conversation/bbb','  Second   Chat '),anchor('/conversation/ccc','')]:[fixture]};
assert.equal(operate('Muse',muse,'bind','ltoken',''),'Bound');
assert.deepEqual(operate('Muse',muse,'list','ltoken','').chats,[{url:'https://muse.ai/conversation/aaa',title:'Side Chat One'},{url:'https://muse.ai/conversation/bbb',title:'Second Chat'}]);
const thread='https://muse.ai/thread/abc-123';
globalThis.location={href:thread};
globalThis.document={title:'Chat \u2014 Riel',body:{innerText:'Organize Upwork work here\nNov 23'},querySelectorAll:(sel)=>sel.includes('/conversation/')?[]:[fixture]};
assert.equal(operate('Muse',thread,'bind','ttoken',''),'Bound');
const listed=operate('Muse',thread,'list','ttoken','');
assert.deepEqual(listed.current,{url:thread,title:'Organize Upwork work here'});
assert.deepEqual(listed.chats,[]);
globalThis.location={href:gpt};
globalThis.document={title:'Saved Chat Title',querySelectorAll:(sel)=>sel.includes('/c/')?[anchor('/c/abc-123','Saved Chat Title'),anchor('/c/def-456','  Sidebar   Chat ')]:[fixture]};
assert.equal(operate('ChatGPT',gpt,'bind','gtoken2',''),'Bound');
const gptList=operate('ChatGPT',gpt,'list','gtoken2','');
assert.deepEqual(gptList.chats,[{url:'https://chatgpt.com/c/abc-123',title:'Saved Chat Title'},{url:'https://chatgpt.com/c/def-456',title:'Sidebar Chat'}]);
assert.deepEqual(gptList.current,{url:gpt,title:'Saved Chat Title'});
globalThis.__musedotGptRecent={at:Date.now(),items:[{url:'https://chatgpt.com/c/recent-1',title:'Recent One'},{url:'https://chatgpt.com/c/abc-123',title:'Dup'}]};
const gptRecent=operate('ChatGPT',gpt,'list','gtoken2','');
assert.deepEqual(gptRecent.chats,[{url:'https://chatgpt.com/c/abc-123',title:'Saved Chat Title'},{url:'https://chatgpt.com/c/def-456',title:'Sidebar Chat'},{url:'https://chatgpt.com/c/recent-1',title:'Recent One'}]);
delete globalThis.__musedotGptRecent;
globalThis.__musedotDbChats={at:Date.now(),items:[{url:'https://muse.ai/thread/db-1',title:'DB Side Chat'},{url:'https://muse.ai/conversation/aaa',title:'Dup'}]};
globalThis.location={href:muse};
globalThis.document={title:'List Page',querySelectorAll:(sel)=>sel.includes('/conversation/')?[anchor('/conversation/aaa','Side Chat One')]:[fixture]};
assert.equal(operate('Muse',muse,'bind','ltoken',''),'Bound');
const withDb=operate('Muse',muse,'list','ltoken','');
assert.deepEqual(withDb.chats,[{url:'https://muse.ai/conversation/aaa',title:'Side Chat One'},{url:'https://muse.ai/thread/db-1',title:'DB Side Chat'}]);
delete globalThis.__musedotDbChats;
console.log('Passed: launch-time frames, persisted and unsaved settings, cadence, healthy no-op, frame recovery, busy and unsaved guards, duplicate frame ambiguity, new profile, no sends, replaced editor, wrong route, placeholder frame title, slow frames past the fast startup window, ChatGPT frame bind, ChatGPT late frame join, ChatGPT identity, ChatGPT home auto-bind, Muse conversation list for the dropdown, Muse current thread detection, fourth panel ChatGPT bind, twin home frames bind, Muse side-chat cache merge, ChatGPT conversation list, ChatGPT recent chats merge, Muse panel follows the chat it shows.');
