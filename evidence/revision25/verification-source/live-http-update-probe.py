#!/usr/bin/env python3
"""Real R25.2 updates from exact delivered bytes on a private local HTTP origin.

The private server delivers only exact reviewed HTML bytes. External responses
are never mocked; application code, TLS trust and file policy are never changed. --help/import do not launch a browser or use
the network. A completed probe may honestly report failed external sources.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
from urllib.parse import unquote, urlsplit

ROOT = Path('/workspace/MODERN')
EXPECTED_REVISION = '2026.11-stable.25.2'
SOURCE_BRANCH = 'entrega/analizador-yugioh-estable25'
COMMIT = re.compile(r'[a-f0-9]{40}\Z')
SHA256 = re.compile(r'[a-f0-9]{64}\Z')
MAX_BODY = 64 * 1024 * 1024
MAX_CAPTURE = 192 * 1024 * 1024
API_URLS = {
    'https://api.github.com/repos/ProjectIgnis/BabelCDB/commits/master': 'catalogue',
    'https://api.github.com/repos/ProjectIgnis/LFLists/commits/master': 'formats',
    'https://api.github.com/repos/socramgns/MODERN/git/ref/heads/actualizaciones/analizador-yugioh': 'application',
}
RAW_SOURCES = [
    (re.compile(r'https://raw\.githubusercontent\.com/ProjectIgnis/BabelCDB/(?:[a-f0-9]{40}|master)/(?:cards|cards-rush|cards-skills|cards-unofficial|cards-skills-unofficial)\.cdb\Z'), 'catalogue'),
    (re.compile(r'https://raw\.githubusercontent\.com/ProjectIgnis/LFLists/(?:[a-f0-9]{40}|master)/(?:0TCG|OCG|GOAT)\.lflist\.conf\Z'), 'formats'),
    (re.compile(r'https://raw\.githubusercontent\.com/socramgns/MODERN/(?:[a-f0-9]{40}|actualizaciones/analizador-yugioh)/(?:app-version\.json|Analizador_YuGiOh\.html)\Z'), 'application'),
]
OPTIONAL_MAP = 'https://raw.githubusercontent.com/ProjectIgnis/CardScripts/master/archetype_setcode_constants.lua'
HEADERS = ['content-type', 'content-length', 'content-encoding', 'access-control-allow-origin',
           'access-control-expose-headers', 'etag', 'last-modified', 'date', 'cache-control', 'x-github-request-id']


class ProbeError(ValueError):
    pass


def require(condition, code):
    if not condition:
        raise ProbeError(code)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def safe_message(value):
    text = str(value)
    text = re.sub(r'(https?://)[^/\s@]+@', r'\1[redacted]@', text)
    return text[:1600]


def component(url):
    if url in API_URLS:
        return API_URLS[url]
    for expression, name in RAW_SOURCES:
        if expression.fullmatch(url):
            return name
    if url == OPTIONAL_MAP:
        return 'optional_archetype_map'
    if re.fullmatch(r'https://db\.ygoprodeck\.com/api/v7/cardinfo\.php\?id=[1-9]\d*', url):
        return 'optional_card_metadata'
    return None


def proxy_configuration():
    """Honor existing proxy/bypass settings without printing any values or secrets."""
    for key in ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy']:
        raw = os.environ.get(key)
        if not raw:
            continue
        parsed = urlsplit(raw if '://' in raw else 'http://' + raw)
        require(parsed.scheme in {'http', 'https', 'socks5'} and parsed.hostname and not parsed.query
                and not parsed.fragment and parsed.path in {'', '/'}, 'UNSUPPORTED_ENVIRONMENT_PROXY')
        host = '[' + parsed.hostname + ']' if ':' in parsed.hostname else parsed.hostname
        server = parsed.scheme + '://' + host + (':' + str(parsed.port) if parsed.port else '')
        configuration = {'server': server}
        if parsed.username:
            configuration['username'] = unquote(parsed.username)
        if parsed.password:
            configuration['password'] = unquote(parsed.password)
        bypass = os.environ.get('NO_PROXY') or os.environ.get('no_proxy')
        if bypass:
            configuration['bypass'] = bypass
        return configuration, {'configured': True, 'environmentKey': key, 'credentialsPresent': bool(parsed.username or parsed.password),
                               'bypassPresent': bool(bypass), 'valuesRedacted': True}
    return None, {'configured': False, 'valuesRedacted': True}


def reviewed_artifact(commit):
    """Bind the current reviewed build metadata, source commit and physical file."""
    require(COMMIT.fullmatch(commit or ''), 'INVALID_SOURCE_COMMIT')
    metadata_path = ROOT / 'dist/build-manifest.json'
    require(metadata_path.is_file() and metadata_path.stat().st_size <= 1024 * 1024, 'MISSING_BUILD_METADATA')
    metadata = json.loads(metadata_path.read_text())
    require(metadata.get('revision') == EXPECTED_REVISION, 'PATCH252_BUILD_REQUIRED')
    require(all(isinstance(metadata.get(key), str) and SHA256.fullmatch(metadata[key])
                for key in ['buildId', 'htmlSha256']), 'INVALID_BUILD_DIGEST')
    require(type(metadata.get('bytes')) is int and 0 < metadata['bytes'] <= MAX_BODY, 'INVALID_BUILD_SIZE')
    output = metadata.get('output')
    require(isinstance(output, str) and output.startswith('dist/') and '..' not in Path(output).parts,
            'INVALID_DIST_PATH')
    dist_path = (ROOT / output).resolve()
    require(dist_path.is_relative_to(ROOT.resolve()) and dist_path.is_file(), 'INVALID_DIST_PATH')
    environment = dict(os.environ)
    for key in ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES']:
        environment.pop(key, None)
    environment.update(GIT_OPTIONAL_LOCKS='0', GIT_TERMINAL_PROMPT='0', GIT_NO_REPLACE_OBJECTS='1')
    def blob(path, maximum):
        try:
            result = subprocess.run(['git', '--no-replace-objects', '-C', str(ROOT), 'show', '--no-ext-diff', '--no-textconv',
                                     commit + ':' + path], env=environment, stdout=subprocess.PIPE,
                                    stderr=subprocess.PIPE, timeout=15)
        except (OSError, subprocess.TimeoutExpired) as error:
            raise ProbeError('COMMITTED_ARTIFACT_READ_FAILED') from error
        require(result.returncode == 0 and len(result.stdout) <= maximum, 'COMMITTED_ARTIFACT_READ_FAILED')
        return result.stdout

    source_manifest_raw = blob('updates/app-version.json', 16384)
    source_manifest = json.loads(source_manifest_raw)
    require(source_manifest.get('schema') == 'ygo-application-release/v1'
            and source_manifest.get('htmlPath') == 'Analizador_YuGiOh.html'
            and all(source_manifest.get(key) == metadata[key] for key in ['revision', 'buildId', 'htmlSha256', 'bytes']),
            'COMMITTED_MANIFEST_BUILD_BINDING_MISMATCH')
    if 'sourceCommit' in source_manifest or 'sourceBranch' in source_manifest:
        require(source_manifest.get('sourceCommit') == commit and source_manifest.get('sourceBranch') == SOURCE_BRANCH,
                'COMMITTED_MANIFEST_SOURCE_BINDING_MISMATCH')
    committed = blob('Analizador_YuGiOh.html', MAX_BODY)
    artifact = ROOT / 'Analizador_YuGiOh.html'
    require(artifact.is_file() and not artifact.is_symlink() and artifact.stat().st_size == metadata['bytes']
            and dist_path.stat().st_size == metadata['bytes'], 'LOCAL_ARTIFACT_SIZE_MISMATCH')
    raw = artifact.read_bytes()
    require(raw == committed == dist_path.read_bytes() and sha(raw) == metadata['htmlSha256'],
            'COMMITTED_HTML_BYTES_MISMATCH')
    return {**{key: metadata[key] for key in ['revision', 'buildId', 'htmlSha256', 'bytes']},
            'artifact': {'path': str(artifact), 'sourceCommitExactBytes': True,
                         'sourceManifestBindingsMatch': True, 'sourceManifestSha256': sha(source_manifest_raw),
                         'buildMetadataPath': str(metadata_path), 'distPath': str(dist_path)}}


def state(page, timeout):
    return page.evaluate('''async timeout=>{let timer;try{return await Promise.race([(async()=>{
      const ids=YGODataCatalog.rawRows().map(row=>row[0]);
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(ids)));
      const catalog=YGODataCatalog.status();
      return{url:location.href,protocol:location.protocol,origin:location.origin,secureContext:isSecureContext,
        online:navigator.onLine,testMode:window.YGO_UPDATE_TEST_MODE===true,
        build:{buildId:YGO_BUILD_MANIFEST.buildId,revision:YGO_BUILD_MANIFEST.revision},
        updates:YGOUpdates.status(),catalogue:catalog,
        sources:structuredClone(YGO_CATALOG_MANIFEST.sources||[]),
        addedPrimaryCards:structuredClone((YGO_CATALOG_MANIFEST.addedPrimarySourceMatches||[]).slice(0,100)),
        catalogueIds:{count:ids.length,sha256:[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')},
        _ids:ids,formats:Object.fromEntries(['tcg','ocg','goat'].map(key=>[key,YGOFormats.getSnapshot(key)])),
        deck:Object.fromEntries(['main','extra','side','skills'].map(zone=>[zone,(window.deckState?.[zone]||[]).map(c=>({id:c.id,qty:c.qty??1,name:c.name}))])),
        visible:{catalogue:document.getElementById('ygoUpdatesCatalogue')?.textContent,
          formats:document.getElementById('ygoUpdatesFormats')?.textContent,
          application:document.getElementById('ygoUpdatesApplication')?.textContent,
          status:document.getElementById('ygoUpdatesStatus')?.textContent}};
    })(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('STATE_READ_TIMEOUT')),timeout)})]);}
      finally{clearTimeout(timer)}}''', timeout)


def native_storage(page, timeout):
    return page.evaluate('''async timeout=>{let timer,activeDB,activeTransaction,timedOut=false;
      try{return await Promise.race([(async()=>{
      const status=YGOUpdateStore.status();
      if(!status.durable)return{available:false,status};
      const databases=await indexedDB.databases();
      if(!databases.some(db=>db.name===status.database))return{available:false,status,reason:'DATABASE_NOT_FOUND'};
      const rows=await new Promise((resolve,reject)=>{const request=indexedDB.open(status.database);
        request.onupgradeneeded=()=>{request.transaction.abort();reject(Error('UNEXPECTED_DATABASE_UPGRADE'))};
        request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result;activeDB=db;
          if(timedOut){db.close();return}const transaction=db.transaction('channels','readonly');activeTransaction=transaction;
          const read=transaction.objectStore('channels').getAll();let records;
          read.onsuccess=()=>{records=read.result};transaction.oncomplete=()=>{db.close();resolve(records)};
          transaction.onerror=()=>{db.close();reject(transaction.error)}}});
      rows.sort((a,b)=>a.channel.localeCompare(b.channel));
      const sha=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))]
        .map(x=>x.toString(16).padStart(2,'0')).join('');
      const slot=async envelope=>envelope?{sha256:envelope.sha256,observedSha256:await sha(envelope.payload),
        valid:envelope.sha256===await sha(envelope.payload)}:null;
      const channels=[];for(const row of rows)channels.push({channel:row.channel,revision:row.revision,
        current:await slot(row.current),previous:await slot(row.previous),metadata:row.meta});
      return{available:true,status,allRecordsSha256:await sha(rows),channels};
    })(),new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;reject(Error('NATIVE_STORAGE_READ_TIMEOUT'))},timeout)})]);}
      finally{clearTimeout(timer);try{activeTransaction?.abort()}catch(_){}try{activeDB?.close()}catch(_){}}}''', timeout)


def run(source_commit, output, timeout=180):
    started = time.monotonic()
    deadline = started + timeout
    receipt = {'schema': 'ygo-live-http-update-probe/v1', 'pass': False, 'probeCompleted': False,
               'checkedAt': datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z'),
               'sourceCommit': source_commit, 'sourceBranch': SOURCE_BRANCH, 'revision': EXPECTED_REVISION,
               'buildId': None, 'htmlSha256': None, 'bytes': None, 'artifactMode': 'DELIVERED_BYTES_LOCAL_HTTP', 'nativeFileNavigationVerified': False, 'sourceOriginScope': 'HTTP_LOCAL_LOOPBACK_ONLY',
               'networkMode': 'REAL_FIXED_TECHNICAL_SOURCES', 'sourceInjection': False,
               'responseMocking': False, 'tlsValidationDisabled': False, 'officiallyCertified': False,
               'phases': {}, 'network': [], 'console': [], 'pageErrors': [], 'limitations': [
                   'A real network HTTP 200 does not establish browser CORS acceptance; production updater results are recorded separately.',
                   'Playwright response bodies are decoded bytes; compressed Content-Length is retained separately.',
                   'An unchanged version proves a live check, not a new catalogue installation.',
                   'This HTTP loopback probe does not establish file:// navigation; the prior file attempt was administratively blocked and was not retried.',
                   'Technical catalogue and list updates do not certify official identity, legality, effects, or competitive scores.']}
    phase = 'BOOTSTRAP'
    records = {}
    captured = 0
    artifact = ROOT / 'Analizador_YuGiOh.html'
    target_url = None
    server = server_thread = None
    local_requests = []
    before = after = reloaded = None
    storage_before = storage_after = storage_reloaded = None
    expected = None

    def remaining(reserve=0, maximum=30000):
        milliseconds = int((deadline - time.monotonic() - reserve) * 1000)
        require(milliseconds > 0, 'PROBE_DEADLINE')
        return min(maximum, milliseconds)

    def note(message):
        print('LIVE_HTTP_PROBE ' + message, flush=True)

    try:
        require(150 <= timeout <= 180, 'INVALID_PROBE_TIMEOUT')
        expected = reviewed_artifact(source_commit)
        receipt.update(expected)
        raw = artifact.read_bytes()
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path != '/Analizador_YuGiOh.html':
                    self.send_error(404)
                    return
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(raw)))
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                self.wfile.write(raw)
                local_requests.append({'path': self.path, 'status': 200, 'bytes': len(raw), 'sha256': sha(raw)})
            def log_message(self, *_arguments):
                pass
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        server.daemon_threads = True
        require(server.server_port > 1023, 'NONRESERVED_HTTP_PORT_REQUIRED')
        source_origin = 'http://127.0.0.1:' + str(server.server_port)
        target_url = source_origin + '/Analizador_YuGiOh.html'
        receipt['sourceOrigin'] = source_origin
        receipt['artifact']['servedUrl'] = target_url
        receipt['priorFileAttempt'] = {'path': '/workspace/r25-validation/patch252/live-file-probe/results.json',
            'outcome': 'ERR_BLOCKED_BY_ADMINISTRATOR', 'notRetried': True, 'policyChanged': False}
        server_thread = threading.Thread(target=server.serve_forever, kwargs={'poll_interval': 0.2}, daemon=True)
        server_thread.start()
        proxy, receipt['proxy'] = proxy_configuration()
        if proxy is not None:
            proxy['bypass'] = ','.join(filter(None, [proxy.get('bypass'), '127.0.0.1:' + str(server.server_port)]))
            receipt['proxy']['privateLoopbackOriginBypass'] = True
        from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout

        output.parent.mkdir(parents=True, exist_ok=True)
        body_directory = Path(tempfile.mkdtemp(prefix='live-http-network-', dir=output.parent))

        with sync_playwright() as runtime:
            executable = os.environ.get('YGO_CHROMIUM') or shutil.which('chromium') or shutil.which('google-chrome')
            browser = runtime.chromium.launch(executable_path=executable, headless=True, args=['--no-sandbox'],
                                              proxy=proxy, timeout=remaining(maximum=30000))
            receipt['browser'] = {'engine': 'chromium', 'version': browser.version}
            context = browser.new_context(viewport={'width': 1440, 'height': 1000}, ignore_https_errors=False)
            context.set_default_timeout(10000)
            page = None

            def on_request(request):
                if urlsplit(request.url).scheme not in {'http', 'https'}:
                    return
                record = {'index': len(receipt['network']) + 1, 'phase': phase, 'url': request.url,
                          'method': request.method, 'resourceType': request.resource_type,
                          'component': 'local_artifact' if request.url == target_url else component(request.url), 'requestOrigin': request.headers.get('origin')}
                records[id(request)] = record
                receipt['network'].append(record)

            def on_response(response):
                record = records.get(id(response.request))
                if record is not None:
                    headers = response.headers
                    record.update(httpStatus=response.status, resolvedUrl=response.url,
                                  headers={key: headers.get(key) for key in HEADERS})

            def on_finished(request):
                nonlocal captured
                record = records.get(id(request))
                if record is None or record.get('component') is None:
                    return
                if time.monotonic() >= deadline - 25:
                    record['bodyCapture'] = 'SKIPPED_TO_PRESERVE_RELOAD_BUDGET'
                    return
                try:
                    response = request.response()
                    raw_body = response.body()
                    require(len(raw_body) <= MAX_BODY and captured + len(raw_body) <= MAX_CAPTURE, 'RECEIPT_CAPTURE_SIZE_LIMIT')
                    captured += len(raw_body)
                    filename = str(record['index']).zfill(3) + '-' + request.url.rsplit('/', 1)[-1].replace('?', '_')
                    body_path = body_directory / filename
                    body_path.write_bytes(raw_body)
                    record.update(decodedBytes=len(raw_body), decodedSha256=sha(raw_body), bodyPath=str(body_path),
                                  bodyCapture='COMPLETE_DECODED_RESPONSE', browserNetworkSizes=request.sizes())
                except Exception as error:
                    record['bodyCapture'] = 'UNAVAILABLE'
                    record['bodyCaptureError'] = safe_message(error)

            def on_failed(request):
                record = records.get(id(request))
                if record is not None:
                    record['requestFailure'] = safe_message(request.failure)

            def route_request(route):
                request = route.request
                if request.resource_type == 'image':
                    record = records.get(id(request))
                    if record is not None:
                        record['blockedByProbe'] = 'OPTIONAL_ARTWORK'
                    route.abort()
                else:
                    route.continue_()

            def attach(new_page):
                new_page.on('pageerror', lambda error: receipt['pageErrors'].append({'phase': phase, 'message': safe_message(error)}))
                new_page.on('console', lambda message: receipt['console'].append({'phase': phase, 'type': message.type,
                    'text': safe_message(message.text)}) if message.type in {'error', 'warning'} else None)

            def boot(new_page, reserve):
                response = new_page.goto(target_url, wait_until='domcontentloaded', timeout=remaining(reserve, 30000))
                require(response is not None and response.status == 200 and sha(response.body()) == expected['htmlSha256'],
                        'LOCAL_HTTP_DELIVERED_BYTES_MISMATCH')
                new_page.locator('#ygoUpdatesAutomatic').wait_for(state='visible', timeout=remaining(reserve, 35000))
                new_page.locator('#ygoUpdatesAutomatic').uncheck(timeout=remaining(reserve, 10000))
                new_page.wait_for_function('()=>window.YGOUpdates?.status().ready&&YGOUpdates.status().automatic===false',
                                          timeout=remaining(reserve, 10000))

            context.on('request', on_request)
            context.on('response', on_response)
            context.on('requestfinished', on_finished)
            context.on('requestfailed', on_failed)
            context.route('https://images.ygoprodeck.com/**', route_request)
            try:
                note('opening exact reviewed root HTML through private local HTTP')
                page = context.new_page()
                attach(page)
                boot(page, 100)
                before = state(page, remaining(80, 10000))
                storage_before = native_storage(page, remaining(75, 8000))
                remaining(70)
                require(before['url'] == target_url and before['protocol'] == 'http:' and before['origin'] == source_origin
                        and before['build']['buildId'] == expected['buildId'] and before['build']['revision'] == expected['revision']
                        and not before['testMode'], 'LOCAL_HTTP_BOOT_BINDING_FAILED')
                receipt['phases']['boot'] = {'pass': True, 'automaticDisabledThroughUI': True,
                    'startupSourceRequests': sum(row['component'] in {'catalogue', 'formats', 'application'} for row in receipt['network'])}
                require(not before['updates']['busy'], 'STARTUP_CHECK_ALREADY_RUNNING')
                phase = 'MANUAL_CHECK'
                note('clicking Buscar y aplicar datos; actual HTTPS sources are not mocked')
                page.locator('#ygoUpdatesCheck').click(timeout=remaining(40, 10000))
                canceled = False
                while True:
                    try:
                        page.wait_for_function('()=>!YGOUpdates.isBusy&&!YGOUpdates.isPublishing', timeout=remaining(40, 5000))
                        break
                    except PlaywrightTimeout:
                        note('source check still running; elapsed=' + str(round(time.monotonic() - started, 1)) + 's')
                    except ProbeError:
                        canceled = True
                        if page.locator('#ygoUpdatesCancel').is_enabled():
                            page.locator('#ygoUpdatesCancel').click(timeout=remaining(30, 3000))
                        break
                if canceled:
                    note('overall budget reserved for reload; requesting cancellation through UI')
                    try:
                        page.wait_for_function('()=>!YGOUpdates.isBusy&&!YGOUpdates.isPublishing', timeout=remaining(28, 5000))
                    except PlaywrightTimeout:
                        pass
                after = state(page, remaining(28, 10000))
                storage_after = native_storage(page, remaining(22, 8000))
                remaining(20)
                receipt['phases']['manualCheck'] = {'completed': not after['updates']['busy'],
                    'canceledByProbe': canceled, 'productionResult': after['updates']['last']}
                phase = 'RELOAD'
                note('reopening the same local HTTP URL in a new Page within the same native-storage context')
                page.close()
                page = context.new_page()
                attach(page)
                boot(page, 3)
                reloaded = state(page, remaining(0, 8000))
                storage_reloaded = native_storage(page, remaining(0, 8000))
                remaining()
                receipt['phases']['reload'] = {'completed': True, 'sameFreshContextReused': True,
                    'sameHttpUrl': reloaded['url'] == target_url,
                    'catalogueHashRetained': reloaded['catalogue']['cardsSha256'] == after['catalogue']['cardsSha256'],
                    'nativeStorageBytesRetained': storage_after.get('allRecordsSha256') == storage_reloaded.get('allRecordsSha256')
                        if storage_after.get('available') and storage_reloaded.get('available') else False,
                    'deckIdentitiesRetained': reloaded['deck'] == after['deck']}
                receipt['probeCompleted'] = True
            finally:
                context.close()
                browser.close()
    except Exception as error:
        receipt['error'] = {'code': str(error) if isinstance(error, ProbeError) else type(error).__name__,
                            'message': safe_message(error), 'phase': phase}

    finally:
        if server is not None:
            try:
                if server_thread is not None and server_thread.is_alive():
                    server.shutdown()
                server.server_close()
                if server_thread is not None:
                    server_thread.join(timeout=2)
                receipt['localHttpServer'] = {'requests': local_requests, 'stopped': not bool(server_thread and server_thread.is_alive())}
            except Exception as error:
                receipt['error'] = {'code': 'LOCAL_HTTP_SERVER_CLEANUP_FAILED', 'message': safe_message(error)}

    try:
        if before is not None:
            receipt['before'] = before
            receipt['storageBefore'] = storage_before
        if after is not None:
            receipt['after'] = after
            receipt['storageAfter'] = storage_after
            last_result = after['updates'].get('last') or {}
            receipt['liveCheckSucceeded'] = last_result.get('pass') is True
            receipt['liveCatalogueApplied'] = after['catalogue']['cardsSha256'] != before['catalogue']['cardsSha256']
            receipt['allOriginalPasscodesRetained'] = set(before['_ids']).issubset(after['_ids'])
            failures = {}
            results = last_result.get('results') or []
            channels_before = {row['channel']: row.get('current') for row in (storage_before or {}).get('channels', [])}
            channels_after = {row['channel']: row.get('current') for row in (storage_after or {}).get('channels', [])}
            for result in results:
                rows = result.get('results', []) if result.get('component') == 'formats' else [result]
                for row in rows:
                    if row.get('pass') is False:
                        channel = 'formats:' + row['format'] if row.get('format') else result['component']
                        failures[channel] = {'currentPayloadRetained': channels_before.get(channel) == channels_after.get(channel),
                                             'productionResult': row}
            receipt['failedChannelPreservation'] = failures
        if reloaded is not None:
            receipt['reloaded'] = reloaded
            receipt['storageReloaded'] = storage_reloaded
            application = after['updates'].get('application') or {}
            published = application.get('manifest') or {}
            receipt['publishedApplicationBinding'] = {'productionCheckPassed': application.get('pass') is True,
                'revisionMatchesRoot': published.get('revision') == after['build']['revision'],
                'buildMatchesRoot': published.get('buildId') == expected['buildId'],
                'htmlDigestMatchesRoot': published.get('htmlSha256') == expected['htmlSha256'],
                'htmlSizeMatchesRoot': published.get('bytes') == expected['bytes'],
                'sourceCommitMatches': published.get('sourceCommit') == source_commit,
                'sourceBranchMatches': published.get('sourceBranch') == SOURCE_BRANCH}
        receipt['artifactUnchanged'] = bool(expected and artifact.is_file() and artifact.stat().st_size == expected['bytes']
                                           and sha(artifact.read_bytes()) == expected['htmlSha256'])
        receipt['unexpectedExternalRequests'] = sorted({row['url'] for row in receipt['network']
              if row.get('component') is None and row['resourceType'] != 'image'})
        receipt['pass'] = bool(not receipt.get('error') and receipt['probeCompleted'] and receipt.get('liveCheckSucceeded') and receipt.get('allOriginalPasscodesRetained')
            and receipt['phases'].get('manualCheck', {}).get('completed')
            and not receipt['phases'].get('manualCheck', {}).get('canceledByProbe')
            and all(receipt['phases']['reload'][key] for key in ['sameHttpUrl', 'catalogueHashRetained', 'nativeStorageBytesRetained', 'deckIdentitiesRetained'])
            and all(receipt.get('publishedApplicationBinding', {}).values()) and receipt['artifactUnchanged'] and not receipt['pageErrors'])
    except Exception as error:
        receipt['pass'] = False
        receipt['finalizationError'] = {'type': type(error).__name__, 'message': safe_message(error)}
    finally:
        receipt['elapsedSeconds'] = round(time.monotonic() - started, 2)
        for saved_state in [before, after, reloaded]:
            if saved_state is not None:
                saved_state.pop('_ids', None)
        try:
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
        except OSError as error:
            receipt['pass'] = False
            receipt['receiptWriteError'] = {'type': type(error).__name__, 'message': safe_message(error)}
    note('finished pass=' + str(receipt['pass']) + ' probeCompleted=' + str(receipt['probeCompleted'])
         + ' elapsed=' + str(receipt['elapsedSeconds']) + 's') if 'note' in locals() else None
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('--source-commit', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--timeout', type=int, default=180, help='Overall workflow budget, 150–180 seconds (default: 180).')
    args = parser.parse_args()
    result = run(args.source_commit, args.output, args.timeout)
    print(json.dumps({key: result.get(key) for key in ['schema', 'pass', 'probeCompleted', 'liveCheckSucceeded', 'liveCatalogueApplied', 'elapsedSeconds', 'error']}, separators=(',', ':')))
    return 0 if result['pass'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
