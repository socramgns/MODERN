from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,subprocess,tempfile,shutil,os,argparse
ROOT=Path('/workspace/MODERN');DEST=Path('/workspace/yugioh-respaldos/estable26');SOURCE='d61648bb184eb0b58fa79c14252ff7c4a052fb61'
def git(*args,cwd=ROOT):return subprocess.check_output(['git',*args],cwd=cwd)
def sha(p):
 h=hashlib.sha256()
 with Path(p).open('rb') as f:
  for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
 return h.hexdigest()
def verify(dest):
 m=json.loads((dest/'backup-manifest.json').read_text());assert m['sourceCommit']==SOURCE
 paths=[row['path'] for row in m['files']]
 assert all(isinstance(path,str) and path and not Path(path).is_absolute() and '..' not in Path(path).parts and str(Path(path))==path for path in paths),'Invalid backup manifest path'
 assert len(paths)==len(set(paths)),'Duplicate backup manifest path'
 for row in m['files']:
  p=dest/row['path'];assert p.resolve().is_relative_to(dest.resolve()),'Backup path escapes destination'
  assert p.is_file() and not p.is_symlink() and p.stat().st_size==row['bytes'] and sha(p)==row['sha256'],str(p)
 with tempfile.TemporaryDirectory(prefix='ygo-r26-recovery-',dir='/tmp') as t:
  bare=Path(t)/'recovered.git';subprocess.run(['git','init','--bare',str(bare)],check=True,capture_output=True)
  subprocess.run(['git','--git-dir',str(bare),'fetch',str(dest/'project-history.bundle'),'HEAD:refs/heads/recovered'],check=True,capture_output=True)
  got=subprocess.check_output(['git','--git-dir',str(bare),'rev-parse','refs/heads/recovered'],text=True).strip();assert got==m['head']
  subprocess.run(['git','--git-dir',str(bare),'fsck','--full'],check=True,capture_output=True)
  subprocess.run(['git','--git-dir',str(bare),'merge-base','--is-ancestor',SOURCE,m['head']],check=True,capture_output=True)
  tracked=set(subprocess.check_output(['git','--git-dir',str(bare),'ls-tree','-r','--name-only','-z',m['head']]).decode().split('\0'))-{''}
  declared={path[8:] for path in paths if path.startswith('project/')}
  assert declared==tracked,'Backup project file set differs from recovered Git tree'
  for row in m['files']:
   if row['path'].startswith('project/'):
    rel=row['path'][8:];data=subprocess.check_output(['git','--git-dir',str(bare),'show',m['head']+':'+rel]);assert hashlib.sha256(data).hexdigest()==row['sha256']
 return {'pass':True,'head':m['head'],'sourceCommit':SOURCE,'filesVerified':len(m['files']),'manifestSha256':sha(dest/'backup-manifest.json'),'bundleRecoveryVerified':True,'scope':m['scope']}
parser=argparse.ArgumentParser();parser.add_argument('--create',action='store_true');parser.add_argument('--verify-only',action='store_true');a=parser.parse_args()
if a.verify_only:print(json.dumps(verify(DEST)));raise SystemExit(0)
assert a.create,'Use --create or --verify-only';assert not DEST.exists();assert not git('status','--porcelain').strip(),'Commit the reviewed documentation first'
accept=json.loads((ROOT/'evidence/release-acceptance.json').read_text());assert accept['pass'] and accept['candidateCommit']==SOURCE and accept['revision']=='2026.11-stable.26'
head=git('rev-parse','HEAD').decode().strip();subprocess.run(['git','merge-base','--is-ancestor',SOURCE,head],cwd=ROOT,check=True)
staging=DEST.with_name(DEST.name+'.staging');assert not staging.exists();staging.mkdir(parents=True)
tracked=git('ls-files','-z').decode().split('\0');tracked=[x for x in tracked if x]
for rel in tracked:
 src=ROOT/rel;assert src.is_file() and not src.is_symlink();dst=staging/'project'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst);assert dst.read_bytes()==git('show',head+':'+rel)
shutil.copyfile(ROOT/'Analizador_YuGiOh.html',staging/'Analizador_YuGiOh.html')
# These are support records, including failed attempts; no result is inferred.
for rel in ['release','formats','identity-display','accessibility','pools-ui','pools-review','draw-regression']:
 src=Path('/workspace/r26-validation')/rel
 if src.is_dir():shutil.copytree(src,staging/'validation'/rel,ignore=shutil.ignore_patterns('__pycache__'))
subprocess.run(['git','bundle','create',str(staging/'project-history.bundle'),'HEAD'],cwd=ROOT,check=True,capture_output=True)
files=[]
for p in sorted(staging.rglob('*')):
 if p.is_file():files.append({'path':str(p.relative_to(staging)),'bytes':p.stat().st_size,'sha256':sha(p)})
m={'schema':'ygo-r26-project-recovery-backup/v1','createdAt':datetime.now(timezone.utc).isoformat(),'head':head,'sourceCommit':SOURCE,'revision':'2026.11-stable.26','htmlSha256':accept['htmlSha256'],'scope':'ALL_TRACKED_PROJECT_FILES_COMPLETE_HEAD_GIT_HISTORY_AND_R26_VALIDATION_RECORDS_EXCLUDES_UNTRACKED_CACHES_RUNTIME_CREDENTIALS_AND_R27_RESEARCH','files':files}
(staging/'backup-manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n');v=verify(staging);assert not DEST.exists();staging.rename(DEST);v.update(destination=str(DEST));DEST.parent.joinpath('estable26-receipt.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))
