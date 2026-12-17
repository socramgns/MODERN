/* One detached asset preview; no install call and a store that rejects writes. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {webcrypto,createHash}=require('node:crypto');
const base=__dirname,root=path.resolve(base,'../../../..'),sha=b=>createHash('sha256').update(b).digest('hex');
const modulePath='src/app/format-dossiers.js',moduleBytes=fs.readFileSync(path.join(root,modulePath));
const assetPath='proposed/sbtk-five-candidates.dossier.json',raw=fs.readFileSync(path.join(base,assetPath),'utf8');
let writes=0;
const store={ready:Promise.resolve(),status:()=>({available:true}),load:async()=>({revision:0,issues:[]}),commit:async()=>{writes++;throw Error('WRITE_NOT_ALLOWED');},rollback:async()=>{writes++;throw Error('WRITE_NOT_ALLOWED');}};
const W={crypto:webcrypto,YGOUpdateStore:store,YGOFormats:{ready:Promise.resolve(),keyOf:v=>v==='speedDuel'?'speedDuel':null,policies:{speedDuel:{}}}};
const context=vm.createContext({window:W,structuredClone,TextEncoder,Uint8Array,URL,Date,Promise});
(async()=>{
 vm.runInContext(moduleBytes.toString('utf8'),context,{filename:modulePath});await W.YGOFormatDossiers.ready;
 const result=await W.YGOFormatDossiers.preview(raw,{format:'speedDuel'});
 assert.equal(result.pass,true,result.error);assert.equal(result.summary.sourceCount,6);assert.equal(result.summary.witnessCount,7);assert.equal(result.summary.entryCount,5);assert.equal(result.summary.selectedPasscodeCount,0);assert.equal(result.summary.retainedTextSourcesVerified,6);
 assert.equal(W.YGOFormatDossiers.get('speedDuel'),null);assert.equal(writes,0);
 assert.equal(result.snapshot.entries.every(x=>x.reviewState==='CANDIDATE_ONLY'&&x.selectedPasscode===null&&x.region===null&&x.platform===null),true);
 assert.equal(result.snapshot.witnesses.some(x=>x.kind==='CID_PASSCODE'),false);
 const out={schema:'ygo-r37-detached-dossier-validation/v1',validatedAt:new Date().toISOString(),status:'PREVIEW_VALIDO_SIN_INSTALAR',module:{path:modulePath,sha256:sha(moduleBytes)},asset:{path:assetPath,bytes:Buffer.byteLength(raw),sha256:sha(raw)},scope:'Real dossier module preview with read-only in-memory store and fixed Speed format stub; does not test browser persistence or prove identity/source/current legality.',summary:result.summary,storageWrites:writes,installedDossier:W.YGOFormatDossiers.get('speedDuel'),runtimePoolInstalled:false,criteriaClosed:[]};
 fs.writeFileSync(path.join(base,'dossier-validation.json'),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
