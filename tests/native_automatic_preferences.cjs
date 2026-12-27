'use strict';
/* Preference and publication protocol models. No core or network is executed. */
const assert=require('node:assert/strict'),F=require('../src/app/universal-rules-updater.js');
function env(){
 const calls={transport:0,prepare:0,writes:0,discard:0};
 const record={revision:0,current:null,previous:null,meta:{automatic:true,highWaterSequence:0}};
 const binding={coreHash:'model-only'},packet={schema:'ygo-native-rules-stored/v1',release:{sequence:1,binding}};
 let active={sequence:0,binding},allowed=true,duringPreparation=null,permission=null;
 const store={ready:Promise.resolve(),load:async()=>structuredClone(record),async commit(channel,payload,meta,options){assert.equal(options.expectedRevision,record.revision);calls.writes++;record.previous=record.current||options.initialPrevious;record.current=structuredClone(payload);record.meta=structuredClone(meta);record.revision++;return structuredClone(record);}};
 const backend={activeRules:()=>structuredClone(active),async prepareRules(){calls.prepare++;await duringPreparation?.();return{payload:structuredClone(packet),probe:{modelOnly:true}};},activateRules(candidate){active={sequence:candidate.payload.release.sequence,binding};},discardRules(){calls.discard++;},activateEmbedded(){active={sequence:0,binding};}};
 const transport={async check(){calls.transport++;return{pass:true,status:'MODEL_UPDATE_AVAILABLE',available:true,candidate:{modelOnly:true}};},async download(){return structuredClone(packet);}};
 const updater=F.create({store,backend,transport,automaticAllowed:async()=>permission?permission():allowed});
 return{updater,calls,record,active:()=>active,setAllowed:value=>{allowed=value;},setPreparation:callback=>{duringPreparation=callback;},setPermission:callback=>{permission=callback;}};
}
const checks=[];async function check(name,work){await work();checks.push(name);console.log('PASS '+name);}
(async()=>{
 await check('A disabled general preference blocks an automatic check before provider access',async()=>{const e=env();await e.updater.ready;e.setAllowed(false);const before=structuredClone(e.record),r=await e.updater.check({install:true,automaticRun:true});assert.equal(r.status,'RULES_AUTOMATIC_DISABLED');assert.equal(e.calls.transport,0);assert.equal(e.calls.prepare,0);assert.deepEqual(e.record,before);e.updater.close();});
 await check('An explicit manual check still installs when automatic checking is disabled',async()=>{const e=env();await e.updater.ready;e.setAllowed(false);const r=await e.updater.check({install:true});assert(r.pass);assert.equal(r.status,'RULES_INSTALLED');assert.equal(e.active().sequence,1);assert.equal(e.calls.writes,1);e.updater.close();});
 await check('Disabling the general preference during preparation discards the candidate before any write',async()=>{const e=env();await e.updater.ready;e.setPreparation(()=>e.setAllowed(false));const before=structuredClone(e.record),r=await e.updater.check({install:true,automaticRun:true});assert.equal(r.status,'RULES_AUTOMATIC_DISABLED');assert.equal(e.calls.prepare,1);assert.equal(e.calls.discard,1);assert.equal(e.calls.writes,0);assert.deepEqual(e.record,before);assert.equal(e.active().sequence,0);e.updater.close();});
 await check('Cancellation while reading the general preference wins over a later disabled result',async()=>{const e=env();await e.updater.ready;let release,entered;const started=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>release=resolve);e.setPermission(async()=>{entered();await gate;return false;});const pending=e.updater.check({install:true,automaticRun:true});await started;e.updater.cancel();release();const r=await pending;assert.equal(r.status,'CANCELLED');assert.equal(e.calls.transport,0);assert.equal(e.calls.writes,0);e.updater.close();});
 await check('Unreadable preference state cannot authorize an automatic provider request',async()=>{const e=env();await e.updater.ready;e.setPermission(async()=>{throw Object.assign(new Error('Preference unavailable'),{code:'SETTINGS_UNAVAILABLE'});});const r=await e.updater.check({install:true,automaticRun:true});assert.equal(r.pass,false);assert.equal(e.calls.transport,0);assert.equal(e.calls.writes,0);e.updater.close();});
 console.log(JSON.stringify({schema:'ygo-native-automatic-preference-tests/v1',pass:true,checks,fixture:'Explicit updater/backend/storage models only; no native or provider responses'}));
})().catch(e=>{console.error(e);process.exitCode=1;});
