/* Host RPC regressions with the actual backend and router, a scripted Worker,
 * and virtual time. These models do not execute or certify native card rules. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),names=['src/app/engine-router.js','src/app/universal-backend.js'];
const sources=Object.fromEntries(names.map(name=>[name,fs.readFileSync(path.join(root,name),'utf8')]));
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const sourceHashes=Object.fromEntries(names.map(name=>[name,sha(sources[name])])),testSourceSha256=sha(fs.readFileSync(__filename));
const drain=async()=>{for(let at=0;at<32;at++)await Promise.resolve();};

class Clock{
 constructor(){this.now=0;this.nextId=0;this.timers=new Map();}
 schedule(fn,delay,kind='HOST_TIMEOUT',period=null){const id=++this.nextId;this.timers.set(id,{id,fn,at:this.now+Math.max(0,Number(delay)||0),kind,period});return id;}
 clear(id){this.timers.delete(id);}
 get pendingHostTimers(){return[...this.timers.values()].filter(item=>item.kind.startsWith('HOST_')).length;}
 async advance(ms){
  const target=this.now+ms;
  for(;;){const next=[...this.timers.values()].filter(item=>item.at<=target).sort((a,b)=>a.at-b.at||a.id-b.id)[0];if(!next)break;
   this.now=next.at;if(next.period===null)this.timers.delete(next.id);else next.at+=next.period;
   next.fn();await drain();
  }
  this.now=target;await drain();
 }
}
class Signal{
 constructor(aborted=false){this.aborted=aborted;this.listeners=new Set();}
 addEventListener(type,fn){assert.equal(type,'abort');this.listeners.add(fn);}
 removeEventListener(type,fn){assert.equal(type,'abort');this.listeners.delete(fn);}
 abort(){this.aborted=true;for(const fn of [...this.listeners])fn();}
}
function observe(promise){const state={settled:false,value:null,error:null};promise.then(value=>{state.settled=true;state.value=value;},error=>{state.settled=true;state.error=error;});return state;}

async function environment(){
 const clock=new Clock(),plans=[],workers=[],events=[];
 const nativeBinding={coreHash:'model-core',sdkHash:'model-browser-sdk',cardDataHash:'model-data',scriptsCommit:'model-scripts',scriptsManifestHash:'model-source-index',protocolVersion:'model-protocol'};
 class Worker{
  constructor(url){this.url=url;this.messages=[];this.terminated=false;workers.push(this);}
  deliver(id,kind,result){this.onmessage?.({data:kind==='error'?{id,kind,error:result}:{id,kind,result}});}
  postMessage(message){
   const m=structuredClone(message);this.messages.push(m);
   if(m.kind==='cancel')return;
   if(['init','probe','catalogue'].includes(m.kind)){
    const result=m.kind==='catalogue'?{schema:'ygo-native-catalogue-source/v1',binding:structuredClone(nativeBinding)}:{pass:true};
    Promise.resolve().then(()=>{if(!this.terminated)this.deliver(m.id,'result',result);});return;
   }
   assert(['search','adversarial'].includes(m.kind),'Unexpected modeled native RPC '+m.kind);
   const plan=plans.shift();assert(plan,'A deliberate Worker reply must be declared');
   if(plan.progress)clock.schedule(()=>{if(!this.terminated)this.onmessage?.({data:{id:m.id,kind:'progress',progress:plan.progress.value}});},plan.progress.after,'WORKER_PROGRESS');
   clock.schedule(()=>{if(!this.terminated)this.deliver(m.id,plan.error?'error':'result',plan.error||plan.result||{pass:true,status:'MODELED_WORKER_SEARCH_COMPLETED',lines:[]});},plan.after,'WORKER_RESPONSE');
  }
  terminate(){this.terminated=true;}
 }
 const W={crypto:{subtle:{}},YGO_UNIVERSAL_ASSETS:{binding:nativeBinding,manifest:{},workerSource:'/* scripted host-test Worker */'},
  YGO_CATALOG_MANIFEST:{cardsSha256:'model-catalogue',sourceCommit:'model-source'},YGO_BUILD_MANIFEST:{buildId:'model-build',catalogSha256:'model-base'},
  YGOUIState:{contextVersion:1,getFormatContext:()=>({format:'tcg'})},YGOFormats:{keyOf:value=>value,validateDeck:()=>({constructionValid:true,pending:[]})},
  YGOUpdates:{isPublishing:false},YGOUniversalRulesUpdater:{ready:Promise.resolve(),isPublishing:false},
  dispatchEvent:event=>events.push(event.type)};
 W.YGODataCatalog={ready:Promise.resolve(),manifest:W.YGO_CATALOG_MANIFEST,runtimeNativeBinding:()=>structuredClone(nativeBinding),rawRows:()=>[],baseSnapshot:()=>({}),
  prepareRuntimePublication:async()=>({publication:{fixture:true}}),assertRuntimePublication:token=>assert(token),activateRuntimePublication:()=>{},discardRuntimePublication:()=>{}};
 W.YGONativeCatalogProjection={build:async input=>input};
 const context=vm.createContext({window:W,Worker,WebAssembly:{},DecompressionStream:function(){},Blob,structuredClone,console,
  URL:{createObjectURL:()=> 'blob:host-model',revokeObjectURL:()=>{}},CustomEvent:class{constructor(type){this.type=type;}},
  setTimeout:(fn,ms)=>clock.schedule(fn,ms),clearTimeout:id=>clock.clear(id),
  setInterval:(fn,ms)=>clock.schedule(fn,ms,'HOST_INTERVAL',ms),clearInterval:id=>clock.clear(id)});
 for(const name of names)vm.runInContext(sources[name],context,{filename:name});
 const prepared=await W.YGOUniversalBackend.prepareEmbeddedRules();W.YGOUniversalBackend.activateRules(prepared);
 assert.equal(W.YGOUniversalBackend.catalogueNeedsSynchronization(),false);assert.equal(clock.pendingHostTimers,0);
 const baseSpec={deck:{main:Array.from({length:14},(_,at)=>({id:100+at,qty:at===13?1:3})),extra:[],side:[]},context:{format:'tcg',seed:'host-fixture'}};
 async function start(options,plan,direct={}){
  plans.push(plan);const spec=structuredClone(baseSpec);if(options.adversarial)spec.context.nativeAdversarial=true;
  const promise=Object.keys(direct).length?W.YGOEngineRouter.search({backend:'ocgcore',general:true,spec,options,signal:options.signal,shouldCancel:options.shouldCancel,onProgress:options.onProgress,...direct}):W.YGOUniversalBackend.search(spec,options);
  const state=observe(promise);await drain();
  const worker=workers.at(-1),message=worker.messages.findLast(m=>['search','adversarial'].includes(m.kind));
  return{promise,state,spec,worker,message};
 }
 return{W,clock,workers,events,start};
}

(async()=>{
 const checks=[];async function check(name,work){await work();checks.push({name,pass:true});console.log('PASS '+name);}
 await check('A declared sixty-second normal search can finish after the old host deadline with request options intact',async()=>{
  const h=await environment(),progress=[],limits={maxMs:60000,maxNodes:13},options={limits,goal:'damage',onProgress:p=>progress.push(p)},before=structuredClone(limits);
  const job=await h.start(options,{after:90000,progress:{after:65000,value:{nodes:9}}});assert.equal(job.message.kind,'search');
  assert.deepEqual(job.message.payload.options,{goal:'damage',limits:before});await h.clock.advance(60001);
  assert.equal(job.state.settled,false);assert.equal(job.worker.terminated,false);await h.clock.advance(29999);
  assert.equal(job.state.value.pass,true);assert.equal(job.state.value.status,'MODELED_WORKER_SEARCH_COMPLETED');assert.deepEqual(progress,[{nodes:9}]);
  assert.deepEqual(limits,before);assert.equal(h.clock.pendingHostTimers,0);
 });
 await check('A declared two-minute adversarial search also survives sixty seconds and preserves its analysis mode',async()=>{
  const h=await environment(),job=await h.start({adversarial:true,limits:{maxMs:120000},goal:'resources'},{after:150000});
  assert.equal(job.message.kind,'adversarial');assert.equal(job.message.payload.spec.context.nativeAdversarial,true);
  await h.clock.advance(120001);assert.equal(job.state.settled,false);assert.equal(job.worker.terminated,false);
  await h.clock.advance(29999);assert.equal(job.state.value.pass,true);assert.equal(h.clock.pendingHostTimers,0);
 });
 await check('An exhausted derived deadline disposes the worker and removes its timeout, poll and abort listener',async()=>{
  const h=await environment(),signal=new Signal(),job=await h.start({limits:{maxMs:60000},signal,shouldCancel:()=>false},{after:120001});
  assert.equal(signal.listeners.size,1);await h.clock.advance(119999);assert.equal(job.state.settled,false);
  await h.clock.advance(1);assert.equal(job.state.value.pass,false);assert.equal(job.state.value.status,'NATIVE_WORKER_TIMEOUT');
  assert.equal(job.worker.terminated,true);assert.equal(signal.listeners.size,0);assert.equal(h.clock.pendingHostTimers,0);
  const completed=job.state.value;job.worker.deliver(job.message.id,'result',{pass:true,lines:[]});await drain();assert.equal(job.state.value,completed);
  const next=await h.start({limits:{maxMs:60000}},{after:1});assert.notEqual(next.worker,job.worker);
  await h.clock.advance(1);assert.equal(next.state.value.pass,true);assert.equal(h.clock.pendingHostTimers,0);
 });
 await check('The longest supported budget and larger caller overrides never exceed a three-minute host deadline',async()=>{
  for(const adversarial of [false,true]){
   const h=await environment(),job=await h.start({adversarial,limits:{maxMs:120000},timeoutMs:900000},{after:180001});
   await h.clock.advance(179999);assert.equal(job.state.settled,false);await h.clock.advance(1);
   assert.equal(job.state.value.status,'NATIVE_WORKER_TIMEOUT');assert.equal(job.worker.terminated,true);assert.equal(h.clock.pendingHostTimers,0);
  }
 });
 await check('A legitimate longer timeout from the public options or router request extends the minimum allowance',async()=>{
  for(const direct of [false,true]){
   const h=await environment(),options={limits:{maxMs:60000},...(direct?{}:{timeoutMs:150000})};
   const job=await h.start(options,{after:140000},direct?{timeoutMs:150000}:{});
   await h.clock.advance(120001);assert.equal(job.state.settled,false);await h.clock.advance(19999);assert.equal(job.state.value.pass,true);
  }
 });
 await check('Zero or invalid timeout overrides do not shorten a valid declared exploration budget',async()=>{
  for(const timeoutMs of [0,-1,NaN,Infinity,1.5,'120000',undefined]){
   const h=await environment(),job=await h.start({limits:{maxMs:60000},timeoutMs},{after:60001});
   await h.clock.advance(60001);assert.equal(job.state.value.pass,true,String(timeoutMs));assert.equal(h.clock.pendingHostTimers,0);
  }
 });
 await check('An omitted exploration budget retains the ordinary sixty-second host timeout',async()=>{
  const h=await environment(),job=await h.start({},{after:60001});await h.clock.advance(59999);assert.equal(job.state.settled,false);
  await h.clock.advance(1);assert.equal(job.state.value.status,'NATIVE_WORKER_TIMEOUT');assert.equal(h.clock.pendingHostTimers,0);
 });
 await check('Invalid native limits reach the worker unchanged and retain its rejection instead of becoming defaults',async()=>{
  for(const maxMs of [0,-1,120001,Infinity,1.5,'60000',null]){
   const h=await environment(),limits={maxMs,maxNodes:17},job=await h.start({limits},{after:1,error:{code:'INVALID_SEARCH_LIMIT',message:'maxMs'}});
   assert.deepEqual(job.message.payload.options.limits,limits);await h.clock.advance(1);
   assert.equal(job.state.value.pass,false);assert.equal(job.state.value.status,'INVALID_SEARCH_LIMIT');assert.equal(h.clock.pendingHostTimers,0);
  }
 });
 await check('Abort still reaches the active RPC and a delayed successful worker response cannot publish a cancelled result',async()=>{
  const h=await environment(),signal=new Signal(),job=await h.start({limits:{maxMs:60000},signal},{after:90000});
  await h.clock.advance(1000);signal.abort();assert(job.worker.messages.some(m=>m.id===job.message.id&&m.kind==='cancel'));
  await h.clock.advance(89000);assert.equal(job.state.value.pass,false);assert.equal(job.state.value.status,'CANCELLED');
  assert.equal(signal.listeners.size,0);assert.equal(h.clock.pendingHostTimers,0);assert.equal(job.state.value.lines.length,0);
 });
 await check('Cancellation polling is preserved and stops after the delayed RPC completes',async()=>{
  const h=await environment();let cancel=false;const job=await h.start({limits:{maxMs:60000},shouldCancel:()=>cancel},{after:90000});
  await h.clock.advance(100);cancel=true;await h.clock.advance(50);assert(job.worker.messages.some(m=>m.id===job.message.id&&m.kind==='cancel'));
  await h.clock.advance(89850);assert.equal(job.state.value.status,'CANCELLED');assert.equal(h.clock.pendingHostTimers,0);
  const count=job.worker.messages.length;await h.clock.advance(1000);assert.equal(job.worker.messages.length,count);
 });
 await check('A context binding change during a long RPC still rejects its late success',async()=>{
  const h=await environment(),job=await h.start({limits:{maxMs:60000}},{after:90000});await h.clock.advance(65000);
  h.W.YGOUIState.contextVersion++;await h.clock.advance(25000);assert.equal(job.state.value.pass,false);
  assert.equal(job.state.value.status,'ENGINE_CONTEXT_CHANGED');assert.equal(job.state.value.lines.length,0);assert.equal(h.clock.pendingHostTimers,0);
 });
 for(const name of names)assert.equal(sha(fs.readFileSync(path.join(root,name))),sourceHashes[name]);assert.equal(sha(fs.readFileSync(__filename)),testSourceSha256);
 console.log(JSON.stringify({schema:'ygo-native-backend-rpc-deadline-models/v1',pass:true,checks,sourceHashes,testSourceSha256,
  realBackendExecuted:true,realRouterExecuted:true,workerResponsesModeled:true,virtualTime:true,nativeRulesTested:false,packagedBuildTested:false,
  nativeSuiteCountIncreased:false,universalCertified:false}));
})().catch(error=>{console.error(error);process.exitCode=1;});
