#!/usr/bin/env python3
"""Prepare a complete same-core rules feed locally; never publish it."""
from pathlib import Path
import argparse
import base64
import gzip
import hashlib
import json

ROOT=Path(__file__).resolve().parents[1]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def build(packs,output,sequence):
    if isinstance(sequence,bool) or not isinstance(sequence,int) or not 1<=sequence<=9007199254740991:
        raise ValueError('Invalid positive release sequence')
    manifest=json.loads((packs/'manifest.json').read_bytes())
    for name,row in manifest['files'].items():
        if Path(name).name!=name:
            raise ValueError('Unsafe input path')
        data=(packs/name).read_bytes()
        if len(data)!=row['bytes'] or sha(data)!=row['sha256']:
            raise ValueError('Unverified input: '+name)
    vendor=ROOT/'src/vendor/ocgcore'
    receipt=json.loads((vendor/'source-receipt.json').read_bytes())
    if sha((vendor/'core.sync.wasm').read_bytes())!=receipt['wasmSha256']:
        raise ValueError('Unreviewed native core')
    sdk=receipt['sdkArtifacts']['sdk.browser.js']
    if sha((vendor/'sdk.browser.js').read_bytes())!=sdk['sha256']:
        raise ValueError('Unreviewed SDK')
    binding={'coreHash':receipt['wasmSha256'],'sdkHash':sdk['sha256'],
             'scriptsCommit':manifest['scriptsCommit'],'scriptsManifestHash':manifest['scriptsManifestHash'],
             'cardDataHash':manifest['cardDataHash'],'protocolVersion':'ocgcore-wasm/0.1.7-api11.0-local-patched'}
    output.mkdir(parents=True,exist_ok=True)
    files={}
    for name in ['card-data.json','scripts.json','script-sources.json']:
        raw=(packs/name).read_bytes()
        packed=(packs/(name+'.gz')).read_bytes() if (packs/(name+'.gz')).exists() else gzip.compress(raw,compresslevel=9,mtime=0)
        if gzip.decompress(packed)!=raw:
            raise ValueError('Gzip contents differ: '+name)
        (output/(name+'.gz')).write_bytes(packed)
        files[name+'.gz']={'bytes':len(packed),'sha256':sha(packed),'rawBytes':len(raw),'rawSha256':sha(raw)}
    release={'schema':'ygo-native-rules-release/v1','sequence':sequence,'nativeApi':[11,0],
             'binding':binding,'cardDataCommit':manifest['cardDataCommit'],'files':files,'assets':manifest,
             'notices':{'COPYING':(packs/'COPYING.scripts.AGPL-3.0').read_text(),'README':(packs/'README.CardScripts.md').read_text()},
             'scope':{'officialPoolVerified':False,'competitiveProvisional':True},
             'coreUpdatesRequireNewHTML':True}
    raw=(json.dumps(release,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n').encode()
    (output/'manifest.json').write_bytes(raw)
    packet={'schema':'ygo-native-rules-stored/v1','release':release,
            'source':{'kind':'EXPLICIT_LOCAL_IMPORT','cardDataCommit':manifest['cardDataCommit'],'scriptsCommit':manifest['scriptsCommit']},
            'files':{name:base64.b64encode((output/name).read_bytes()).decode() for name in files}}
    (output/'paquete-reglas.json').write_text(json.dumps(packet,ensure_ascii=False,separators=(',',':'))+'\n')
    print(json.dumps({'pass':True,'sequence':sequence,'manifestSha256':sha(raw),'output':str(output),'published':False}))
    return release


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--packs',type=Path,default=ROOT/'.cache/universal')
    parser.add_argument('--output',type=Path,default=ROOT/'.cache/universal/feed/native-rules')
    parser.add_argument('--sequence',type=int,required=True)
    args=parser.parse_args();build(args.packs,args.output,args.sequence)
