#!/usr/bin/env python3
"""Prepare R27 acceptance documents only after independent delivery gates pass.

No network, build, Git mutation or source edit is performed. The default mode
validates inputs and prints a write plan. --apply writes only docs and evidence.
All input, archive, source, transport and plan checks precede every repo write.
"""
from __future__ import annotations

import argparse
import copy
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import tempfile

ROOT = Path('/workspace/MODERN')
OUT = Path('/workspace/r27-validation')
RELEASE = OUT / 'release'
SOURCE = 'd85d235fd2dd1aa40ba7eb80607492d32311efeb'
BRANCH = 'entrega/analizador-yugioh-estable27'
REVISION = '2026.12-stable.27'
BUILD = '32bf641f5ecfc91f1fcbec6d1be6e31f1cf849f6bc2c90f1978d3d6acafd4c12'
HTML_SHA = '5824aebacec17c8f4cc3fa3d64cf165d5f37564af3435e83047227a5cb0893e5'
HTML_BYTES = 9311159
RUN_ID = '47178813318'
RUN_URL = f'https://github.com/socramgns/MODERN/actions/runs/{RUN_ID}'
DOWNLOAD = f'https://github.com/socramgns/MODERN/raw/{SOURCE}/Analizador_YuGiOh.html?download=1'
OLD_HEAD = 'b06c6ba6bc8545795f51cf81d7bbdea077a4a754'
OLD_SOURCE = 'd61648bb184eb0b58fa79c14252ff7c4a052fb61'
OLD_BUILD = '900b61991aa2ba6985a8f3aad571313f218ec4645f693b0e40f0c5784789873d'
OLD_HTML = '883f835fe40c4ff6b5b3181aedf8447b8bf2580ae5f652e1e227d712554f89c2'
DIST_REL = 'dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html'
CRITICAL = ['manifest.json', 'requirements-dev.txt', 'Analizador_YuGiOh.html',
            'updates/app-version.json', 'src', 'tools', 'tests', '.github']
PINS = {
    'runnerSha256': '13344ba7badd09c675890b14b06f51b7830ec970aa0e3342da59cb91f79e256e',
    'workflowSha256': 'f732df960cde2e73ad3d8b945e68a69f0b249a812052dcde70b83a983d7d1dad',
    'publisherSha256': 'adfc950c24e5ac33f8a1c93d4b246f92ac898ffbd7b3502aee474abc881020b8',
    'publisherTestsSha256': '8a167ee3bcf8ef2670f4a8de2eece4525f0feff903dcfd033ad730730446fc54',
}
SHA = re.compile(r'[a-f0-9]{64}\Z')
COMMIT = re.compile(r'[a-f0-9]{40}\Z')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def file_bytes(path):
    path = Path(path)
    require(path.is_file() and not path.is_symlink(), f'INPUT_MISSING_OR_SYMLINK: {path}')
    return path.read_bytes()


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, 'DUPLICATE_JSON_KEY')
        result[key] = value
    return result


def decode(raw):
    return json.loads(raw.decode('utf-8'), object_pairs_hook=unique_object,
                      parse_constant=lambda value: (_ for _ in ()).throw(ValueError('NONFINITE_JSON')))


def read(path):
    return decode(file_bytes(path))


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n').encode('utf-8')


def git(*args):
    return subprocess.check_output(['git', '--no-optional-locks', *args], cwd=ROOT,
                                   env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'})


def check_identity(value, prefix):
    require(value.get('revision') == REVISION and value.get('buildId') == BUILD
            and value.get('htmlSha256') == HTML_SHA and value.get('bytes') == HTML_BYTES,
            prefix + '_BUILD_BINDING_INVALID')


def source_fingerprint():
    result = hashlib.sha256()
    for path in [ROOT / 'manifest.json'] + sorted((ROOT / 'tools').rglob('*')) + sorted((ROOT / 'src').rglob('*')):
        if path.is_file() and '__pycache__' not in path.parts:
            require(not path.is_symlink(), 'BUILD_SOURCE_SYMLINK')
            result.update(str(path.relative_to(ROOT)).encode() + b'\0' + path.read_bytes() + b'\0')
    return result.hexdigest()


def validate_archive():
    base = ROOT / 'evidence/history/revision26-accepted'
    archive = read(base / 'archive-manifest.json')
    require(archive.get('sourceCommit') == OLD_HEAD and archive.get('revision') == '2026.11-stable.26',
            'R26_ARCHIVE_BINDING_INVALID')
    rows = archive.get('files', [])
    require(len(rows) == 41 and len({row['path'] for row in rows}) == 41, 'R26_ARCHIVE_INVENTORY_INVALID')
    for row in rows:
        path = PurePosixPath(row['path'])
        require(not path.is_absolute() and '..' not in path.parts and str(path) == row['path'],
                'R26_ARCHIVE_PATH_INVALID')
        raw = file_bytes(base / row['path'])
        require(len(raw) == row['bytes'] and sha(raw) == row['sha256']
                and raw == git('show', OLD_HEAD + ':' + row['path']), 'R26_ARCHIVE_BYTES_CHANGED')
    acceptance = read(base / 'evidence/release-acceptance.json')
    require(acceptance.get('pass') is True and acceptance.get('candidateCommit') == OLD_SOURCE
            and acceptance.get('buildId') == OLD_BUILD and acceptance.get('htmlSha256') == OLD_HTML
            and acceptance.get('validatedRemoteGroups') == 108, 'R26_ACCEPTANCE_ARCHIVE_INVALID')
    return read(base / 'evidence/project-criteria.json')


def validate_ci(ci, reviewed):
    require(ci.get('pass') is True and ci.get('conclusion') == 'success', 'CI_NOT_ACCEPTED')
    require(ci.get('candidateCommit') == SOURCE and ci.get('runUrl') == RUN_URL, 'CI_SOURCE_OR_RUN_INVALID')
    for key in ['verifyJobSucceeded', 'publishJobSucceeded', 'compactCiResultVerified',
                'sourceRunnerGroupCountVerified', 'officialImageSmokeVerifiedInCi',
                'nativeOfflinePreflightVerifiedInCi', 'workspaceGitRuntimeVerifiedInCi']:
        require(ci.get(key) is True, 'CI_REQUIRED_GATE_NOT_VERIFIED: ' + key)
    proof = ci['sourceProof']
    check_identity(proof, 'CI_SOURCE')
    require(proof.get('candidateCommit') == SOURCE and proof.get('sourceMode') == 'COMMITTED_BYTES'
            and proof.get('acceptanceEligible') is True, 'CI_SOURCE_PROOF_NOT_ELIGIBLE')
    require(proof.get('commandGroups') == 113 and proof.get('totalGroups') == 115
            and proof.get('sourceJavaScriptFiles') == 145
            and proof.get('applicationJavaScriptFiles') == 144, 'CI_SOURCE_INVENTORY_INVALID')
    for key in ['runnerExactReviewedSourceVerified', 'previousCommandsPreserved',
                'previousCommandArgvAndOrderPreserved', 'allGroupsMustPassForRunnerExitZero',
                'workflowByteExactExpectedTemplate', 'mandatoryGateCommandsUnchanged',
                'verifyReadOnly', 'publishWriteOnlyInSeparateJob',
                'publisherFixedFeedNormalNonForcePushReviewedSourceVerified',
                'nativeOfflineHelperExactSourceVerified', 'binaryVendorIncludedInFingerprint',
                'currentCodeTestsWorkflowUnchanged']:
        require(proof.get(key) is True, 'CI_SOURCE_GUARD_MISSING: ' + key)
    require(proof.get('currentCriticalDifferences') == [] and proof.get('currentUntrackedCriticalFiles') == [],
            'CI_CRITICAL_WORKING_TREE_CHANGED')
    require(all(proof.get(key) == pin for key, pin in PINS.items()), 'CI_REVIEWED_TOOL_PIN_INVALID')
    require(reviewed.get('runnerSha256') == PINS['runnerSha256']
            and reviewed.get('workflowSha256') == PINS['workflowSha256'], 'REVIEWED_SOURCE_PIN_INVALID')
    require(sha(file_bytes(RELEASE / 'observe-ci.py')) == reviewed.get('observerSha256'),
            'OBSERVER_SOURCE_PIN_INVALID')
    compact = ci['compactCiResult']
    require(compact.get('pass') is True and compact.get('observed') is True
            and compact.get('bindingVerified') is True and compact.get('issues') == [],
            'CI_COMPACT_RESULT_NOT_VERIFIED')
    payload = compact['payload']
    require(payload.get('pass') is True and type(payload.get('groups')) is int
            and payload['groups'] == 115 and type(payload.get('expectedGroups')) is int
            and payload['expectedGroups'] == 115 and payload.get('failed') == []
            and payload.get('buildBindingMatches') is True and payload.get('sourceCommit') == SOURCE
            and str(payload.get('sourceRun')) == RUN_ID and payload.get('buildId') == BUILD
            and payload.get('htmlSha256') == HTML_SHA and SHA.fullmatch(payload.get('rawReportSha256', '')),
            'CI_COMPACT_PAYLOAD_INVALID')
    require(ci.get('fullRawReportDownloaded') is False and ci.get('individualRemoteReportsDownloaded') is False,
            'REMOTE_REPORT_SCOPE_CHANGED_REVIEW_REQUIRED')
    require(compact.get('fullRawReportDownloaded') is False
            and compact.get('upstreamRawReportHashRecomputed') is False,
            'REMOTE_REPORT_HASH_SCOPE_CHANGED_REVIEW_REQUIRED')
    jobs = {job['name']: job for job in ci.get('jobs', [])}
    require(set(jobs) == {'verify', 'publish'}
            and all(job.get('requiredStepsVerified') is True for job in jobs.values()),
            'CI_JOBS_NOT_VERIFIED')
    return payload


def validate_gui(gui):
    require(gui.get('schema') == 'ygo-release27-browser/v1' and gui.get('pass') is True,
            'DELIVERY_GUI_NOT_PASSED')
    require(gui.get('buildId') == BUILD and gui.get('htmlSha256') == HTML_SHA
            and gui.get('servedBytesSha256') == HTML_SHA and gui.get('artifactMode') == 'DELIVERED_BYTES'
            and gui.get('sourceInjection') is False, 'DELIVERY_GUI_BYTE_BINDING_INVALID')
    checks = gui.get('checks', [])
    require(len(checks) == 36 and all(check.get('pass') is True for check in checks)
            and len({check['name'] for check in checks}) == 36, 'DELIVERY_GUI_CHECKS_INVALID')
    require(gui.get('browser', {}).get('engine') == 'chromium'
            and isinstance(gui['browser'].get('engineVersion'), str), 'DELIVERY_GUI_ENGINE_INVALID')
    exports = [Path(path) for path in gui.get('exports', [])]
    require(len(exports) == 2, 'DELIVERY_GUI_EXPORT_INVENTORY_INVALID')
    for path in exports:
        require(path.resolve().is_relative_to((OUT / 'browser-delivery-final').resolve()),
                'DELIVERY_GUI_EXPORT_PATH_INVALID')
        decode(file_bytes(path))
    return exports


def validate_feed(receipt, source_manifest_raw, artifact):
    require(receipt.get('schema') == 'ygo-application-feed-verification/v1'
            and receipt.get('pass') is True and receipt.get('exactCommittedBytes') is True
            and receipt.get('tlsValidationDisabled') is False, 'PUBLISHED_FEED_NOT_VERIFIED')
    check_identity(receipt, 'PUBLISHED_FEED')
    require(receipt.get('repository') == 'socramgns/MODERN'
            and receipt.get('feedBranch') == 'actualizaciones/analizador-yugioh'
            and receipt.get('sourceCommit') == SOURCE and receipt.get('sourceBranch') == BRANCH
            and COMMIT.fullmatch(receipt.get('feedCommit', '')), 'PUBLISHED_FEED_SOURCE_INVALID')
    downloaded = {}
    for key, name in [('manifest', 'app-version.json'), ('html', 'Analizador_YuGiOh.html')]:
        part = receipt[key]
        expected_url = f"https://raw.githubusercontent.com/socramgns/MODERN/{receipt['feedCommit']}/{name}"
        require(part.get('url') == expected_url and part.get('resolvedUrl') == expected_url
                and part.get('httpStatus') == 200, 'PUBLISHED_FEED_IMMUTABLE_TRANSPORT_INVALID')
        require(Path(part['path']).resolve().is_relative_to((RELEASE / 'published-feed').resolve()),
                'PUBLISHED_FEED_LOCAL_PATH_INVALID')
        raw = file_bytes(part['path'])
        require(len(raw) == part.get('bytes') and sha(raw) == part.get('sha256'),
                'PUBLISHED_FEED_DOWNLOADED_BYTES_CHANGED')
        downloaded[key] = raw
    source_manifest = decode(source_manifest_raw)
    expected_manifest = {**source_manifest, 'sourceCommit': SOURCE, 'sourceBranch': BRANCH}
    require(downloaded['manifest'] == encoded(expected_manifest)
            and decode(downloaded['manifest']) == expected_manifest, 'PUBLISHED_MANIFEST_BYTES_INVALID')
    require(downloaded['html'] == artifact and sha(downloaded['html']) == HTML_SHA
            and len(downloaded['html']) == HTML_BYTES, 'PUBLISHED_HTML_BYTES_INVALID')
    committed = receipt['committedSource']
    require(committed.get('manifestSha256') == sha(source_manifest_raw)
            and committed.get('manifestBytes') == len(source_manifest_raw)
            and committed.get('manifestPath') == 'updates/app-version.json'
            and committed.get('htmlPath') == 'Analizador_YuGiOh.html'
            and committed.get('localDistPath') == str(ROOT / DIST_REL), 'PUBLISHED_SOURCE_RECEIPT_INVALID')
    return receipt['feedCommit']


def load_inputs():
    require(git('rev-parse', '--show-toplevel').decode().strip() == str(ROOT), 'WRONG_REPOSITORY')
    require(git('branch', '--show-current').decode().strip() == BRANCH, 'WRONG_BRANCH')
    require(subprocess.run(['git', '--no-optional-locks', 'merge-base', '--is-ancestor', SOURCE, 'HEAD'],
                           cwd=ROOT, capture_output=True).returncode == 0, 'ACCEPTED_SOURCE_NOT_IN_HEAD')
    require(subprocess.run(['git', '--no-optional-locks', 'diff', '--quiet', SOURCE, '--', *CRITICAL],
                           cwd=ROOT, capture_output=True).returncode == 0, 'CRITICAL_WORKING_TREE_CHANGED')
    require(git('ls-files', '--others', '--exclude-standard', '--', *CRITICAL) == b'',
            'UNTRACKED_CRITICAL_SOURCE_EXISTS')
    build = read(ROOT / 'dist/build-manifest.json')
    check_identity(build, 'LOCAL_BUILD')
    require(build.get('scope', {}).get('ranking') == 'STRUCTURAL_PROVISIONAL'
            and build['scope'].get('universalCertified') is False, 'PROVISIONAL_BUILD_SCOPE_CHANGED')
    require(build.get('output') == DIST_REL and source_fingerprint() == BUILD, 'LOCAL_BUILD_FINGERPRINT_INVALID')
    artifact = file_bytes(ROOT / 'Analizador_YuGiOh.html')
    require(artifact == file_bytes(ROOT / DIST_REL) == git('show', SOURCE + ':Analizador_YuGiOh.html')
            and sha(artifact) == HTML_SHA and len(artifact) == HTML_BYTES, 'LOCAL_HTML_BYTES_INVALID')
    source_manifest = file_bytes(ROOT / 'updates/app-version.json')
    require(source_manifest == git('show', SOURCE + ':updates/app-version.json'), 'SOURCE_MANIFEST_CHANGED')
    check_identity(decode(source_manifest), 'APPLICATION_MANIFEST')
    criteria = validate_archive()
    require(len(criteria['criteria']) == 32 and criteria.get('verifiedCriteria') == 27,
            'ORIGINAL_CHECKLIST_INVALID')
    reviewed = read(RELEASE / 'reviewed-source.json')
    for path, key in [('tests/run_all.py', 'runnerSha256'),
                      ('.github/workflows/verify-html.yml', 'workflowSha256'),
                      ('tools/publish_update_feed.py', 'publisherSha256'),
                      ('tests/publish_update_feed.py', 'publisherTestsSha256')]:
        require(sha(file_bytes(ROOT / path)) == PINS[key], 'REVIEWED_REPO_TOOL_CHANGED: ' + path)
    ci = read(RELEASE / 'remote-ci/remote-acceptance-observation.json')
    compact = validate_ci(ci, reviewed)
    gui = read(OUT / 'release27-browser-delivery-final.json')
    exports = validate_gui(gui)
    context = read(OUT / 'ci-fixes/context/offline-results.json')
    require(context.get('pass') is True and context.get('buildId') == BUILD
            and context.get('htmlSha256') == HTML_SHA and len(context.get('checks', [])) == 20
            and all(row.get('pass') is True for row in context['checks']), 'FINAL_CONTEXT_GUI_NOT_VERIFIED')
    e2e = read(OUT / 'ci-fixes/e2e/offline-results.json')
    require(e2e.get('pass') is True and e2e.get('buildId') == BUILD
            and e2e.get('htmlSha256') == HTML_SHA and e2e.get('servedBytesSha256') == HTML_SHA
            and e2e.get('artifactMode') == 'DELIVERED_BYTES' and e2e.get('sourceInjection') is False
            and len(e2e.get('tests', [])) == 18
            and all(row.get('pass') is True for row in e2e['tests']), 'FINAL_E2E_NOT_VERIFIED')
    feed = read(RELEASE / 'published-feed/receipt.json')
    feed_commit = validate_feed(feed, source_manifest, artifact)
    catalog = read(ROOT / 'src/data/catalog-manifest.json')
    require(catalog['cardCount'] == 21986 and catalog['matchedSourceCount'] == 21888
            and catalog['unknownSourceCount'] == 98 and catalog['unknownMonsterCount'] == 3
            and set(catalog['unknownMonsterIds']) == {100000620, 101111010, 101111011}, 'CATALOGUE_SCOPE_CHANGED')
    history = catalog['historicalStatistics']
    require(history['recordCount'] == 48 and history['patchedFieldCount'] == 144
            and len(history['sources']) == 7
            and all(history.get(key) is False for key in ['officialIdentityCertified', 'officialAvailabilityVerified',
                                                          'sourceMatchingPromoted', 'automaticRuleImplementation']),
            'HISTORICAL_STATISTICS_SCOPE_CHANGED')
    for rel in ['final-audit/data-audit.json', 'final-audit/scope-audit.json',
                'final-audit/backup-guard-independent.json', 'final-audit/base-marker-independent.json',
                'final-audit/backup-guard-final-unit.json', 'identity-review/independent/audit.json',
                'runtime-compat/runtime-historical-final-results.json',
                'integration/historical-statistics-dual-encoding-proof.json',
                'ci-fixes/audit-catalogue/fix-summary.json', 'ci-fixes/context/preserved-checks-review.json']:
        require(read(OUT / rel).get('pass') is True, 'FOCAL_EVIDENCE_NOT_PASSED: ' + rel)
    return {'build': build, 'ci': ci, 'compact': compact, 'gui': gui, 'exports': exports,
            'feed': feed, 'feedCommit': feed_commit, 'criteria': criteria, 'history': history}


def identity_line():
    return f'Build `{BUILD}`; SHA-256 `{HTML_SHA}`; **9.311.159 bytes**, **145 archivos JavaScript** y **32 ejemplos**.'


def validation_paragraph():
    return (f'El commit aceptado de R27 es `{SOURCE}`. [CI remoto]({RUN_URL}): **115/115 grupos** '
            '(113 comandos, más sintaxis y conservación del HTML). Se conservaron los 106 comandos de R26, '
            'sus argumentos y orden, y se añadieron siete. El resumen compacto observado vincula commit, '
            'ejecución, build y SHA-256. Las puertas de arranque de Chromium, Firefox y WebKit, compatibilidad '
            'estricta y publicación terminaron correctamente. No se descargó el informe remoto completo ni '
            'se recomputó su hash anunciado. Los bytes del feed se verificaron mediante una descarga HTTPS separada.')


def data_paragraph():
    return ('El catálogo conserva **21.986 registros**, con 21.888 cotejados con las fuentes técnicas fijadas y '
            '**98 identidades heredadas sin confirmar**: 37 no oficiales, 40 passcodes de prerelease obsoletos y '
            '21 Tokens o registros ajenos a la construcción ordinaria. R27 documenta las 98 identidades y '
            '32 propuestas sin migraciones, selecciones automáticas ni decisiones humanas. Las **48 cartas '
            'con 144 campos completados** usan evidencia histórica secundaria por ID y tipo completos; '
            '**tres registros conservan estadísticas desconocidas**. La disponibilidad y la identidad oficial '
            'no se certifican ni se promueven por disponer de esos valores.')


def progress_paragraph():
    return ('La revisión documentada satisface C27 y C28 en su alcance operativo: **29 de 32 criterios '
            '(90,625 %)**, con **C29, C30 y C31 pendientes**. Ese cociente cuenta criterios y no mide esfuerzo, '
            'tiempo restante ni cobertura de todo el juego. La estimación global de ingeniería permanece '
            'en **aproximadamente 85 %**, con intervalo orientativo **80–90 %**. Es un juicio de madurez del '
            'analizador de alcance declarado y no se recalcula a partir del número de pruebas aprobadas.')


def update_contract():
    return ('La base funciona sin conexión. La comprobación automática necesita el HTML abierto, la opción '
            'activada y acceso permitido a red y almacenamiento. El TTL es de 24 horas para catálogo y seis '
            'horas para listas y versión del HTML; los datos se conservan en IndexedDB con validación, '
            'transacciones, control de revisiones y reversión. Se consultan cinco CDB y los nuevos IDs se añaden '
            'automáticamente sólo desde `cards.cdb`; nuevas identidades Rush, Skills y no oficiales no se '
            'importan solas. Descargar datos no implementa efectos nuevos. La descarga del programa ofrece un '
            'HTML comprobado para guardar y abrir; no sobrescribe ni ejecuta automáticamente el archivo nuevo. '
            'Las condiciones de persistencia, CORS y acceso de red dependen del navegador y del origen, incluido `file://`.')


def build_documents(inputs):
    ci, gui, feed = inputs['ci'], inputs['gui'], inputs['feed']
    created = datetime.now(timezone.utc).isoformat()
    plan = {}

    def put(rel, value):
        path = ROOT / rel
        require(rel.startswith(('docs/', 'evidence/')) or rel == 'README.md', 'OUTPUT_OUTSIDE_DOCS_AND_EVIDENCE')
        require('..' not in PurePosixPath(rel).parts and not path.is_symlink()
                and path.resolve().is_relative_to(ROOT.resolve()), 'OUTPUT_PATH_INVALID')
        plan[path] = encoded(value) if not isinstance(value, (str, bytes)) else value.encode() if isinstance(value, str) else value

    criteria = copy.deepcopy(inputs['criteria'])
    for row in criteria['criteria']:
        if row['id'] in {'C27', 'C28'}:
            row['status'] = 'VERIFICADO_REVISION_DOCUMENTADA_R27'
    require(sum(row['status'].startswith('VERIFICADO_') for row in criteria['criteria']) == 29,
            'NEW_CHECKLIST_COUNT_INVALID')
    require([row['id'] for row in criteria['criteria'] if row['status'] == 'PENDIENTE'] == ['C29', 'C30', 'C31'],
            'NEW_CHECKLIST_PENDING_INVALID')
    criteria.update(revision=REVISION, buildId=BUILD, htmlSha256=HTML_SHA, acceptedCandidateCommit=SOURCE,
                    verifiedCriteria=29, totalCriteria=32, pendingCriteria=3, unweightedClosedRatio=29 / 32,
                    newlyVerifiedCriteria=['C27', 'C28'], wholeGameCoveragePercent=None, remainingEffortPercent=None)
    criteria['reviewedR27Scope'] = {
        'documentaryCriteriaClosed': ['C27', 'C28'], 'externalCriteriaClosed': [],
        'scope': 'DOCUMENTED_TECHNICAL_IDENTITY_AND_EXACT_ID_TYPE_HISTORICAL_STATISTICS_REVIEW',
        'identityDecisionsRecorded': 98, 'proposalDecisionsRecorded': 32, 'candidateOccurrencesPreserved': 33,
        'sourceIdentitiesResolved': 0, 'humanDecisionsRecorded': 0, 'migrationSelections': 0,
        'originalUnknownMonsterStats': 51, 'historicallyReviewedStatistics': 48, 'patchedStatisticalFields': 144,
        'currentUnknownMonsterStats': 3, 'excludedIds': [100000620, 101111010, 101111011],
        'officialIdentityCertified': False, 'officialAvailabilityVerified': False,
        'rushLegendTechnicalRecords': 43, 'rushTechnicalRowsReviewed': 1200,
        'legendEffectiveDateVerified': False, 'remainingPendingCriteria': ['C29', 'C30', 'C31'],
    }
    criteria['globalEngineeringEstimate'] = {
        'estimatePercent': 85, 'indicativeRangePercent': [80, 90], 'exactMeasurement': False,
        'measuredEffortOrTime': False, 'universalGameCoveragePercent': None,
        'independentOfAcceptanceCriterionRatio': True,
    }
    acceptance = {
        'schema': 'ygo-release-acceptance/v1', 'pass': True, 'revision': REVISION,
        'candidateCommit': SOURCE, 'sourceBranch': BRANCH, 'buildId': BUILD, 'htmlSha256': HTML_SHA,
        'bytes': HTML_BYTES, 'acceptedAt': created,
        'acceptanceMode': 'OBSERVED_BOUND_REMOTE_CI_AND_PUBLISHED_FEED_WITH_LOCAL_WITNESSES',
        'validatedRemoteGroups': 115, 'runnerCommandGroups': 113, 'retainedR26CommandGroups': 106,
        'newCommandGroups': 7, 'sourceJavaScriptFiles': 145, 'includedExampleCount': 32,
        'remoteRunUrl': RUN_URL, 'remoteCompactValidationSummaryObserved': True,
        'fullRawRemoteReportDownloaded': False, 'upstreamRawReportHashRecomputed': False,
        'remoteRawReportSha256Announced': inputs['compact']['rawReportSha256'],
        'verifyJobSucceeded': True, 'publishJobSucceeded': True, 'feedPublicationVerified': True,
        'feedBytesVerifiedSeparately': True, 'feedCommit': inputs['feedCommit'],
        'finalLocalGuiChecks': len(gui['checks']), 'finalLocalContextChecks': 20,
        'provisionalCompetitiveScore': True, 'documentaryCriteriaClosed': ['C27', 'C28'],
        'externalCriteriaClosed': [], 'pendingCriteria': ['C29', 'C30', 'C31'],
        'verifiedCriteria': 29, 'totalCriteria': 32, 'unweightedClosedRatio': 29 / 32,
        'globalEngineeringEstimatePercent': 85, 'globalEngineeringIndicativeRangePercent': [80, 90],
        'wholeGameCoveragePercent': None, 'remainingEffortPercent': None,
        'previousAcceptedRelease': 'history/revision26-accepted/evidence/release-acceptance.json',
        'evidenceIndex': 'revision27/index.json', 'downloadUrl': DOWNLOAD,
        'preGuardBroadLocalAttemptIsHistoricalNotFinalHtmlAcceptance': True,
    }
    put('evidence/project-criteria.json', criteria)
    put('evidence/release-acceptance.json', acceptance)
    put('evidence/remote-acceptance.json', ci)

    put('README.md', f'''# Analizador Yu-Gi-Oh · revisión 27

La aplicación se entrega en **un único HTML sin comprimir**: catálogo, editor, importación y exportación, análisis estructural, probabilidades y laboratorio de jugadas. El usuario final sólo necesita abrir el archivo en un navegador.

**R27 verificada:** [descargar Analizador_YuGiOh.html]({DOWNLOAD}) · [CI completo]({RUN_URL}), **115/115 grupos**. La descarga del feed se contrastó por separado con los bytes aceptados. {identity_line()}

R27 documenta las 98 identidades heredadas y 32 propuestas sin sustituir passcodes; completa 144 campos estadísticos de 48 cartas con fuentes históricas revisadas y mantiene tres registros desconocidos por conflicto de evidencia. Añade evidencia técnica para 43 cartas Rush Legend y protege la recuperación de copias cuando otra pestaña cambia el catálogo. [Revisión y límites R27](docs/REVISION_DATOS_R27.md).

Se conservan los pools declarados, la búsqueda y reproducción de rutas, las seis familias registradas y 32 ejemplos. Los 21.986 registros técnicos no equivalen a efectos implementados para todas las cartas. La puntuación competitiva permanece **estructural y provisional por decisión del usuario** y el importador de resultados reales sigue disponible.

La actualización de catálogo y listas TCG/OCG/GOAT funciona con el HTML abierto, la opción activada y acceso permitido a red y almacenamiento. El nuevo programa se descarga como HTML verificado para guardar y abrir. [Actualización y recuperación](docs/ACTUALIZACIONES_REVISION25.md) · [Uso de pools](docs/USO_POOLS_REVISION26.md).

Se han cerrado **29/32 criterios operativos (90,625 %)**. La estimación global es **aproximadamente 85 % (80–90 %)**; son medidas distintas. Siguen pendientes las fuentes y reglas completas por formato, la evaluación con tecnologías de asistencia y las pruebas físicas. [Estado del proyecto](docs/ESTADO_PROYECTO.md) · [Pendientes R27](docs/ANALISIS_PENDIENTES_REVISION27.md) · [Evidencia](evidence/README.md).

R26 conserva [su documentación y aceptación originales](evidence/history/revision26-accepted/archive-manifest.json). Sus 108 grupos y resultados pertenecen a su propio HTML.
''')

    put('docs/ESTADO_PROYECTO.md', f'''# Estado del proyecto · revisión 27

**R27 aceptada en su alcance operativo.** [Descargar el HTML sin comprimir]({DOWNLOAD}) · [CI remoto]({RUN_URL}). {identity_line()}

{data_paragraph()}

La evidencia Rush comprueba 1.200 registros conservados, incluidos 43 Legend, frente a una referencia técnica de 137 IDs. No autentica una fecha efectiva, disponibilidad oficial, Skills o el formato digital Rush de Duel Links. [Revisión de datos R27](REVISION_DATOS_R27.md).

Se mantiene el motor de seis familias registradas, 56 cartas con 123 asociaciones de acciones específicas, perfiles genéricos de Normales y 32 ejemplos. Los costes, límites, prioridad, historial y reproducción conservan el alcance documentado. La puntuación continúa estructural y provisional y el importador de resultados reales satisface C32 por acuerdo del usuario.

## Validación y entrega

{validation_paragraph()}

La GUI local pasó **36/36 comprobaciones** sobre estos bytes, con IndexedDB nativo, descargas y dos pestañas. Se verificó que una pestaña desactualizada no borra identidades añadidas por otra. La prueba de contexto pasó **20/20**, manteniendo las 18 comprobaciones anteriores y añadiendo dos controles de desconexión nativa. Los resultados focales de fuente y los del CI tienen ámbitos independientes y no se suman como una única batería.

El [índice de evidencia](../evidence/revision27/index.json) conserva la ejecución CI anterior fallida y las correcciones sin reinterpretarlas como éxitos. El intento local amplio previo al guard tuvo 63/64 grupos; la aserción restante de un fixture de otro contexto VM se corrigió y pasó 28/28 aisladamente. Ese intento corresponde a un build anterior y no acepta este HTML. Las puertas del CI final son las que aceptan los 115 grupos de la entrega.

## Avance y pendientes

{progress_paragraph()}

C27 cierra una revisión técnica documentada de identidades y propuestas, con cero identidades oficiales resueltas, cero migraciones y cero decisiones humanas. C28 cierra el contraste documentado de los 51 casos originales: 48 con valores históricos aplicables y tres exclusiones que permanecen desconocidas. Ningún cierre documental convierte esas incertidumbres en certificaciones oficiales.

Faltan fuentes completas y fechadas de disponibilidad y reglas por formato (C29), evaluación real con tecnologías de asistencia (C30) y evidencia de dispositivos físicos (C31). Hay diez políticas de construcción y tres proveedores automáticos de listas revisados; no se declara soporte de fuentes equivalente para todos los formatos. [Pendientes y pasos concretos](ANALISIS_PENDIENTES_REVISION27.md).

## Actualización

{update_contract()}

La apertura local verificada en CI y las comprobaciones mediante HTTP no acreditan actualización remota desde cualquier origen de archivo, tecnología de asistencia ni equipo físico. R26 conserva [sus documentos y evidencias originales](../evidence/history/revision26-accepted/archive-manifest.json).
''')

    development = file_bytes(ROOT / 'evidence/history/revision26-accepted/docs/DESARROLLO.md').decode('utf-8')
    contracts = development.split('## Contratos del motor conservados\n', 1)[1].split('## Reproducción y comprobaciones\n', 1)[0].strip()
    put('docs/DESARROLLO.md', f'''# Desarrollo y entrega · revisión 27

El HTML único se genera desde `src`, `manifest.json` y `tools/build.py`. El usuario final no necesita herramientas de desarrollo. {identity_line()}

{validation_paragraph()}

## Datos y módulos R27

{data_paragraph()}

`legacy-identity-decisions.js` documenta las decisiones técnicas sin aplicar correspondencias. `rush-legend-evidence.js` valida la evidencia técnica conservada antes de utilizarla en la construcción Rush. La revisión de estadísticas revalida siete CDB históricas por commit, SHA-256, objeto Git e integridad SQLite antes de compilar. No se ejecutan scripts remotos como reglas.

Las huellas del JSON original y de `JSON.stringify` se declaran y comprueban por separado. El catálogo conserva el valor exacto de un entero grande en la columna `race`, aunque Python y JavaScript escriban su decimal de forma diferente. Las codificaciones se etiquetan `PYTHON_JSON_COMPACT/UTF-8` y `JSON.stringify/UTF-8`; no se modifican cartas ni se equiparan silenciosamente los hashes para satisfacer una comprobación.

## Módulos y contratos de actualización

`YGOUpdateStore` guarda copias actuales y anteriores con hashes en transacciones de IndexedDB. La instalación publica el estado después de guardar. El coordinador comprueba la coincidencia entre el catálogo activo y el durable antes de importar una copia; rechaza una pestaña previamente obsoleta o un cambio durante la validación. El control de revisiones protege las escrituras posteriores a esa lectura. La recuperación conserva los datos actuales de la otra pestaña y no revierte su escritura.

`YGODataCatalog` separa el build del programa, los datos activos y la evidencia histórica. Una copia R26 con estadísticas desconocidas puede restaurarse conservando sus valores; la actualización sólo aplica el overlay revisado cuando coinciden la identidad completa y los valores desconocidos o exactamente aprobados. Los conflictos no se reparan silenciosamente y la compatibilidad no permite eliminar identidades añadidas.

`YGOCatalogUpdater` valida cinco fuentes técnicas BabelCDB mediante el SQLite/SQL.js y WASM incorporados. `YGOBanlistUpdater` admite TCG, OCG y GOAT de LFLists. Los transportes fijan un commit cuando se dispone de él; el transporte raw comprueba por doble lectura la versión por contenido sin inventar un commit. Cambios de texto técnico dejan pendiente la revisión de perfiles afectados. Fecha de consulta, fecha efectiva, precisión mensual, caché y errores permanecen diferenciados.

{update_contract()}

## Contratos del motor conservados

{contracts}

El registro conserva seis familias, 56 cartas con 123 asociaciones de acciones específicas y los perfiles genéricos admitidos. El catálogo contiene 21.986 registros; descargar nuevos datos no añade automáticamente procedimientos o efectos al motor.

## Reproducción y comprobaciones

```sh
python3 tools/build.py
cmp Analizador_YuGiOh.html dist/Calculadora_de_Barajas_YuGiOh_Alpha_1263_Corregida.html
python3 tests/historical_stats.py
node tests/runtime_historical_stats.cjs
node tests/identity_decisions.cjs
node tests/rush_legend.cjs
node tests/historical_updater.cjs
node tests/backup_stale_tabs.cjs
python3 tests/catalog_probe.py
python3 tools/audit_unresolved_sources.py --output dist/unresolved-source-audit.json
python3 tests/release27_browser.py
python3 tests/context_browser.py
python3 tests/run_all.py --no-build
python3 tests/compatibility_browser.py --require-cross-browser
```

El runner conserva los 106 comandos de R26 y añade siete: **113 comandos**, más `source_syntax` y `artifact_unchanged_during_tests`, para **115 grupos obligatorios**. Comprueba 144 archivos de aplicación, módulos y scripts y un JavaScript de proveedor: **145 archivos JavaScript**. El fingerprint también incluye los bytes binarios del WASM y las fuentes históricas guardadas.

El workflow y publicador conservan sus bytes revisados. La verificación tiene permiso de lectura; sólo el trabajo separado de publicación recibe escritura y depende de la verificación satisfactoria. Se mantienen los presupuestos, el helper nativo de desconexión y su control HTTP, la imagen oficial de Playwright fijada, los arranques reales de Chromium/Firefox/WebKit y la puerta de compatibilidad estricta. Las pruebas de contexto mantienen fijo el snapshot incorporado; las actualizaciones tienen sus suites de transporte y coordinación.

## Evidencia y pendientes

La GUI final **36/36** y el contexto **20/20** están vinculados al HTML de esta entrega. Los registros de unidades, auditorías y los intentos anteriores se conservan con su propio ámbito; no se atribuyen al build final las 64 suites locales de un build previo ni los 108 grupos aceptados de R26. [Índice y límites de evidencia](../evidence/README.md).

{progress_paragraph()}

La puntuación estructural provisional y el importador satisfacen C32 por elección del usuario. Las fuentes completas por formato, tecnologías de asistencia y dispositivos físicos siguen pendientes. [Protocolo manual](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md) · [Pendientes R27](ANALISIS_PENDIENTES_REVISION27.md) · [Actualización y recuperación](ACTUALIZACIONES_REVISION25.md).

R26 conserva [su documentación original](../evidence/history/revision26-accepted/archive-manifest.json), aceptación de 108 grupos y limitaciones de sus propios bytes.
''')

    scope = file_bytes(ROOT / 'evidence/history/revision26-accepted/docs/ALCANCE_COMBOS.md').decode('utf-8')
    profiles = scope.split('## Perfiles conservados de R24\n', 1)[1].split('## Versiones de datos y reglas\n', 1)[0].strip()
    limits = scope.split('## Límites abiertos\n', 1)[1].split('La puntuación permanece', 1)[0].strip()
    put('docs/ALCANCE_COMBOS.md', f'''# Alcance del motor de combos y los datos · revisión 27

El motor trabaja con copias físicas, zonas, propietario/controlador, costes, restricciones e historial. Los recorridos admitidos pueden buscarse y reproducirse desde su origen. El texto de una carta y sus metadatos no se ejecutan como reglas ni acreditan por sí solos todos sus efectos.

R27 amplía la evidencia de datos y la recuperación, conservando las seis familias registradas, **56 cartas con 123 asociaciones de acciones específicas**, los perfiles genéricos admitidos y **32 ejemplos**. No añade un procedimiento Extra universal ni efectos para todo el catálogo. Cargar un ejemplo prepara un estado inicial. [Guía de los perfiles conservados](USO_REGLAS_REVISION24.md).

## Perfiles conservados de R24

{profiles}

## Versiones de datos y reglas

{data_paragraph()}

Los 43 Legend de 1.200 registros Rush se contrastan con fuentes técnicas fijadas y una lista de referencia de 137 IDs. El límite técnico considera un monstruo entre Main y Extra, una Mágica y una Trampa en Main. No se inventa una fecha efectiva ni se acredita la disponibilidad oficial, los desbloqueos o las reglas digitales de Duel Links Rush.

Los proveedores automáticos de listas revisados son TCG, OCG y GOAT, frente a diez políticas de construcción. Los pools declarados pueden importarse y comprobarse; su integridad no los convierte en inventarios oficiales. GOAT conserva la semántica de lista blanca. Fecha de consulta, fecha efectiva y precisión mensual permanecen separadas, y una fuente inaccesible o inaplicable conserva la última copia válida y un estado pendiente.

{update_contract()}

## Límites abiertos

{limits}

La puntuación permanece estructural y provisional por decisión del usuario. El importador de resultados reales satisface C32 sin exigir calibración competitiva externa. C27 y C28 satisfacen las revisiones documentadas de 98 identidades, 32 propuestas y 51 casos estadísticos originales; quedan 98 identidades sin confirmar y tres estadísticas desconocidas. No se certifica el origen oficial ni la identidad de esas cartas.

{progress_paragraph()}

## Validación y documentos

{validation_paragraph()}

La GUI final pasó **36/36** y el contexto **20/20** sobre estos bytes. Las comprobaciones de dos pestañas usan IndexedDB nativo. Las verificaciones HTTP automatizadas y la apertura local de CI no acreditan actualización desde cualquier origen `file://`, tecnologías de asistencia ni equipos físicos.

{identity_line()}

[Estado R27](ESTADO_PROYECTO.md) · [Pendientes R27](ANALISIS_PENDIENTES_REVISION27.md) · [Revisión de datos](REVISION_DATOS_R27.md) · [Evidencia](../evidence/README.md) · [R26 archivada](../evidence/history/revision26-accepted/archive-manifest.json).
''')

    put('docs/ANALISIS_PENDIENTES_REVISION27.md', f'''# Pendientes del analizador · revisión 27

{progress_paragraph()}

La entrega aceptada corresponde a `{SOURCE}`, build `{BUILD}` y HTML SHA-256 `{HTML_SHA}`. [Descargar HTML sin comprimir]({DOWNLOAD}) · [CI de 115 grupos]({RUN_URL}). No es necesario instalar CLI o backend para utilizar el analizador.

## C29 · Fuentes, disponibilidad y reglas por formato

Hay diez políticas de construcción y proveedores automáticos revisados de restricciones para TCG, OCG y GOAT. Faltan fuentes completas y fechadas aplicables a los demás ámbitos anunciados y evidencia suficiente de pools, Skills, desbloqueos, eventos y reglas particulares. La marca Legend técnica de R27 no autentica disponibilidad ni fecha efectiva, y no se traslada automáticamente a Duel Links Rush.

El siguiente cierre requiere una matriz de formatos con fuente, jurisdicción, fecha y versión; verificar sus bytes y límites; incorporar los datos mediante los contratos de revisión existentes; y probar casos admitidos, rechazados y pendientes, además de recuperación sin conexión. Las fuentes comunitarias, un hash válido o una fecha de consulta reciente no acreditan por sí solos vigencia oficial.

## C30 · Evaluación completa con tecnologías de asistencia

Las pruebas automatizadas revisan teclado, foco, contraste, etiquetas y geometría dentro de su dominio. Falta operar el flujo completo con una tecnología de asistencia real, registrar versiones, tareas y resultados, corregir los problemas encontrados y revisar la evidencia. La lectura de un árbol ARIA o la emulación de pantalla no sustituye ese uso.

## C31 · Dispositivos físicos

Falta registrar uso real en equipos físicos, incluyendo apertura del HTML, editor, importación/exportación, cálculo, laboratorio, actualización y recuperación. Deben quedar identificados dispositivo, sistema, navegador, archivo y hash utilizados y fallos abiertos. Las pruebas en tres motores y dos pestañas automatizadas no sustituyen esa evidencia.

El [protocolo y plantilla manuales](PRUEBAS_MANUALES_ACCESIBILIDAD_DISPOSITIVOS_R23.md) ya están preparados. Importar una declaración válida no certifica automáticamente accesibilidad o dispositivo físico; requiere revisión de procedencia y alcance.

## Incertidumbres de datos conservadas

Las 98 identidades heredadas siguen sin confirmación de fuente actual y no se migran por coincidencia de nombre. Se documentaron 98 decisiones técnicas y 32 propuestas, conservando 33 candidatos. C27 cierra esa revisión documental y no convierte las decisiones automatizadas en decisiones humanas ni identidades oficiales resueltas.

C28 contrasta los 51 casos estadísticos originales con siete CDB históricas: 48 registros admiten 144 campos exactos por ID y tipo; 100000620 conserva valores desconocidos por conflicto histórico, y 101111010/101111011 por discrepancia del tipo completo. Ninguno se rellena por semejanza con otra carta. El catálogo mantiene 21.986 registros; la evidencia técnica no certifica todos sus efectos ni su disponibilidad.

## Alcance del 100 % operativo

Cerrar C29–C31 permitiría completar el listado operativo de 32 criterios después de revisar sus evidencias y regresiones. La madurez global se estima aparte: el 90,625 % de criterios no equivale al porcentaje de esfuerzo ni a cobertura universal del juego. Ampliar el motor desde seis familias registradas a los efectos de cualquier baraja constituye un alcance mucho mayor que las rutas y 32 ejemplos actuales.

La puntuación competitiva permanece provisional y el importador está disponible por acuerdo del usuario; la calibración con resultados reales no es un bloqueo añadido a C32. La entrega continúa siendo un HTML único y la actualización requiere el archivo abierto, acceso permitido a red/almacenamiento y guardar/abrir el nuevo HTML cuando se descarga una versión del programa.

## Validación de esta revisión

{validation_paragraph()}

La GUI final **36/36** y el contexto **20/20** aportan evidencia local del HTML exacto. El primer CI de R27 tuvo 112/115 y se conserva como fallo: dos comprobaciones esperaban el inventario anterior o carecían de WebCrypto en su fixture; la prueba de contexto iniciaba una consulta automática externa y ahora mantiene fijo el snapshot incorporado sin retirar sus 18 aserciones. Esa dependencia se observó, aunque el fallo concreto de contexto de aquel CI no se reprodujo localmente. La aceptación actual usa la ejecución final vinculada, sin borrar el resultado anterior.

[Estado](ESTADO_PROYECTO.md) · [Revisión de datos](REVISION_DATOS_R27.md) · [Índice de evidencia](../evidence/revision27/index.json).
''')

    put('evidence/README.md', f'''# Evidencia de la entrega R27

[Recibo de aceptación](release-acceptance.json) · [Índice R27](revision27/index.json) · [Criterios originales y estado actual](project-criteria.json).

La aceptación corresponde a `{SOURCE}`, build `{BUILD}` y HTML SHA-256 `{HTML_SHA}`. [CI remoto]({RUN_URL}): **115/115 grupos** observados en el resumen compacto vinculado al commit y ejecución. Verificación, arranque de los tres motores, compatibilidad estricta y publicación terminaron correctamente. El informe remoto completo y sus filas individuales no se descargaron; su SHA-256 anunciado no se presenta como recomputado.

El [recibo del feed](revision27/published-feed/receipt.json) verifica por separado manifiesto, commit de fuente, build, tamaño y bytes descargados por HTTPS con TLS habilitado. La [GUI final](revision27/local/delivery-gui.json) pasó **36/36** y el [contexto](revision27/local/context-offline-gui.json) **20/20** sobre el HTML exacto. Dos pestañas con IndexedDB nativo comprobaron que una importación obsoleta no elimina identidades añadidas por otra. Los transportes controlados no acreditan fuentes oficiales, tecnologías de asistencia ni dispositivos físicos.

Las auditorías de datos, alcance y recuperación verifican fuentes históricas y contratos concretos. Las unidades y los informes de fuente conservan su propio ámbito y hashes; no sustituyen el CI completo. La revisión documental cierra C27 y C28: 98 identidades y 32 propuestas revisadas sin migraciones, y 51 casos estadísticos contrastados con 48 registros/144 campos aplicados y tres exclusiones. Se conservan cero identidades oficiales resueltas, cero decisiones humanas y tres estadísticas desconocidas. **C29–C31 siguen pendientes** y la puntuación es provisional por elección del usuario.

El [primer CI R27 fallido](revision27/history/failed-ci-47018775955.json) conserva 112/115 y los tres grupos fallidos. Sus [correcciones focales](revision27/local/ci-audit-catalogue-fix.json) y la [conservación de las aserciones de contexto](revision27/local/context-checks-preserved.json) no reescriben ese resultado. El [intento local previo al guard](revision27/history/pre-guard-focused-source.json) conserva 63/64 sobre un build anterior; no se presenta como 64/64 de la entrega actual.

El [segundo CI fallido](revision27/history/failed-ci-47054595411.json) conserva 114/115 y el fallo de la prueba integral. La [prueba integral corregida](revision27/local/e2e-offline.json) pasó 18/18 sobre el HTML final, incluidas las descargas YDK, JSON, PNG y PDF. Conserva las 14 comprobaciones originales y sus presupuestos; añade estado offline nativo e invariancia del HTML. El diagnóstico anterior reprodujo un timeout al descargar el PNG durante consultas externas, sin demostrar la causa exacta del fallo remoto. Los registros fallidos se conservan; el producto mantiene la actualización automática.

R26 conserva [sus documentos originales](history/revision26-accepted/archive-manifest.json), [su aceptación](history/revision26-accepted/evidence/release-acceptance.json) y [sus informes](revision26/). Sus 108 grupos pertenecen a sus propios bytes. R25.2 y revisiones anteriores mantienen sus archivos históricos.
''')

    evidence_files = [
        ('remote-ci/observation.json', RELEASE / 'remote-ci/remote-acceptance-observation.json', 'BOUND_COMPACT_CI_NOT_RAW_REPORT'),
        ('published-feed/receipt.json', RELEASE / 'published-feed/receipt.json', 'IMMUTABLE_HTTPS_FEED_BYTES'),
        ('local/build-manifest.json', ROOT / 'dist/build-manifest.json', 'FINAL_LOCAL_BUILD'),
        ('local/delivery-gui.json', OUT / 'release27-browser-delivery-final.json', 'FINAL_HTML_36_CHECKS_NATIVE_INDEXEDDB'),
        ('local/context-offline-gui.json', OUT / 'ci-fixes/context/offline-results.json', 'FINAL_HTML_20_CHECKS_NATIVE_OFFLINE'),
        ('local/context-checks-preserved.json', OUT / 'ci-fixes/context/preserved-checks-review.json', 'SOURCE_ASSERTIONS_AND_BUDGETS_REVIEW'),
        ('local/e2e-offline.json', OUT / 'ci-fixes/e2e/offline-results.json', 'FINAL_HTML_18_CHECKS_NATIVE_OFFLINE_WITH_ALL_EXPORTS'),
        ('local/e2e-fix-summary.json', OUT / 'ci-fixes/e2e/fix-summary.json', 'FOCAL_TEST_ISOLATION_NOT_REMOTE_ACCEPTANCE'),
        ('local/e2e-checks-preserved.json', OUT / 'ci-fixes/e2e/independent-ast-review.json', 'FOURTEEN_ORIGINAL_CHECKS_AND_BUDGETS_PRESERVED'),
        ('local/ci-audit-catalogue-fix.json', OUT / 'ci-fixes/audit-catalogue/fix-summary.json', 'FOCAL_SOURCE_FIX_NOT_REMOTE_ACCEPTANCE'),
        ('local/unresolved-source-audit.json', OUT / 'ci-fixes/audit-catalogue/audit-revised-result.json', 'FIVE_CURRENT_AND_SEVEN_HISTORICAL_SOURCES'),
        ('local/audit-catalogue-adversaries.json', OUT / 'ci-fixes/audit-catalogue/adversarial-results.json', 'TEMPORARY_FIXTURE_REJECTION_PROBES'),
        ('local/data-independent.json', OUT / 'final-audit/data-audit.json', 'READ_ONLY_SOURCE_DATA_REVIEW'),
        ('local/scope-independent.json', OUT / 'final-audit/scope-audit.json', 'READ_ONLY_SOURCE_SCOPE_REVIEW'),
        ('local/backup-guard-independent.json', OUT / 'final-audit/backup-guard-independent.json', 'REAL_MODULES_WITH_DECLARED_INDEXEDDB_DOUBLE'),
        ('local/base-marker-independent.json', OUT / 'final-audit/base-marker-independent.json', 'REAL_REFERENCE_MARKER_CONTRACTS'),
        ('local/backup-guard-unit.json', OUT / 'final-audit/backup-guard-final-unit.json', 'REAL_MODULES_DECLARED_DOUBLES_9_GROUPS'),
        ('local/identity-independent.json', OUT / 'identity-review/independent/audit.json', 'AUTOMATED_TECHNICAL_NOT_OFFICIAL_IDENTITY_REVIEW'),
        ('local/runtime-historical-unit.json', OUT / 'runtime-compat/runtime-historical-final-results.json', 'REAL_REVIEW_DATA_CRYPTO_DECLARED_INDEXEDDB_DOUBLE'),
        ('local/historical-encoding-proof.json', OUT / 'integration/historical-statistics-dual-encoding-proof.json', 'INDEPENDENT_PYTHON_NODE_VALUE_AND_HASH_PROOF'),
        ('local/legend-review.json', OUT / 'legend-review/review.json', 'TECHNICAL_LEGEND_UNIT_AND_SOURCE_SCOPE'),
        ('local/legend-source-adversaries.json', OUT / 'legend-independent/raw-tampering-results.json', 'RAW_SOURCE_REJECTION_PROBES'),
        ('verification-source/observe-ci.py', RELEASE / 'observe-ci.py', 'REVIEWED_READ_ONLY_CI_OBSERVER'),
        ('verification-source/reviewed-source.json', RELEASE / 'reviewed-source.json', 'TOOL_PINS_NOT_REMOTE_ACCEPTANCE'),
        ('verification-source/observer-review.json', RELEASE / 'observer-review.json', 'SYNTHETIC_CONTRACT_REJECTION_PROBES'),
        ('verification-source/expected-verify-html.yml', RELEASE / 'expected-verify-html.yml', 'FROZEN_WORKFLOW_GATES'),
        ('verification-source/finalize-r27-docs.py', Path(__file__), 'OFFLINE_ACCEPTANCE_DOCUMENT_FINALIZER'),
        ('verification-source/finalizer-contract-review.json', RELEASE / 'finalizer-contract-review.json', 'READ_ONLY_INPUT_CONTRACT_REVIEW'),
        ('history/failed-ci-47018775955.json', RELEASE / 'history/failed-ci-47018775955/observation.json', 'PREVIOUS_FAILED_RUN_NOT_CURRENT_ACCEPTANCE'),
        ('history/failed-ci-47054595411.json', RELEASE / 'history/failed-ci-47054595411/observation.json', 'SECOND_FAILED_RUN_NOT_CURRENT_ACCEPTANCE'),
        ('history/pre-guard-focused-source.json', RELEASE / 'history/pre-backup-guard/focused-source-results.json', 'OLDER_BUILD_63_OF_64_NOT_CURRENT_ACCEPTANCE'),
    ]
    roles = {}
    put('evidence/revision27/.gitattributes', '*.json text eol=lf\n*.md text eol=lf\n*.py text eol=lf\n*.yml text eol=lf\n')
    roles['evidence/revision27/.gitattributes'] = 'EVIDENCE_LINE_ENDINGS'
    for relative, path, role in evidence_files:
        rel = 'evidence/revision27/' + relative
        put(rel, file_bytes(path))
        roles[rel] = role
    for path in inputs['exports']:
        rel = 'evidence/revision27/gui-exports/' + path.name
        put(rel, file_bytes(path))
        roles[rel] = 'FINAL_GUI_DOWNLOADED_JSON_NOT_OFFICIAL_CERTIFICATION'
    records = [{'path': str(path.relative_to(ROOT)), 'bytes': len(raw), 'sha256': sha(raw),
                'scope': roles[str(path.relative_to(ROOT))]}
               for path, raw in sorted(plan.items()) if path.is_relative_to(ROOT / 'evidence/revision27')]
    put('evidence/revision27/index.json', {
        'schema': 'ygo-r27-evidence-index/v1', 'revision': REVISION, 'candidateCommit': SOURCE,
        'buildId': BUILD, 'htmlSha256': HTML_SHA, 'records': records,
        'documentaryCriteriaClosed': ['C27', 'C28'], 'externalCriteriaClosed': [],
        'remoteGroups': 115, 'finalGuiChecks': 36, 'finalContextChecks': 20,
        'fullRawRemoteReportDownloaded': False, 'upstreamRawReportHashRecomputed': False,
        'remoteRawReportSha256Announced': inputs['compact']['rawReportSha256'],
        'olderAttemptsRetainOriginalResultsAndBindings': True,
    })
    require(all(not path.is_relative_to(ROOT / critical) for path in plan for critical in ['src', 'tools', 'tests', '.github', 'dist', 'updates']),
            'PLAN_TOUCHES_BUILD_OR_CODE')
    for path, raw in plan.items():
        if path.suffix == '.json':
            decode(raw)
        if path.suffix == '.md' and path.parent in {ROOT, ROOT / 'docs'}:
            require('29' in raw.decode() and '85' in raw.decode(), 'DOC_MISSING_PROGRESS_SCOPE: ' + str(path))
    return plan, acceptance


def apply_plan(plan):
    # Only reached after every input and every proposed output was validated.
    for path, raw in plan.items():
        require(path.resolve().is_relative_to(ROOT.resolve()) and not path.is_symlink(), 'OUTPUT_CHANGED_TO_SYMLINK')
        path.parent.mkdir(parents=True, exist_ok=True)
        require(path.parent.resolve().is_relative_to(ROOT.resolve()), 'OUTPUT_DIRECTORY_ESCAPES_REPOSITORY')
        with tempfile.NamedTemporaryFile(prefix='.r27-docs-', dir=path.parent, delete=False) as handle:
            temporary = Path(handle.name)
            handle.write(raw)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
        require(file_bytes(path) == raw, 'DOCUMENT_WRITE_READBACK_FAILED')
    require(source_fingerprint() == BUILD, 'DOCUMENT_FINALIZATION_CHANGED_BUILD_INPUTS')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', help='Write the validated documentation/evidence plan; default is read-only validation.')
    args = parser.parse_args()
    try:
        inputs = load_inputs()
        plan, acceptance = build_documents(inputs)
        if args.apply:
            apply_plan(plan)
        print(json.dumps({'pass': True, 'mode': 'APPLIED' if args.apply else 'VALIDATED_DRY_RUN',
                          'candidateCommit': SOURCE, 'buildId': BUILD, 'htmlSha256': HTML_SHA,
                          'remoteGroups': 115, 'finalGuiChecks': 36, 'criteria': '29/32',
                          'globalEstimatePercent': 85, 'files': len(plan),
                          'written': args.apply, 'networkRequests': 0,
                          'evidenceRecords': len(decode(plan[ROOT / 'evidence/revision27/index.json'])['records']),
                          'paths': [str(path.relative_to(ROOT)) for path in plan]}, ensure_ascii=False))
        return 0
    except Exception as error:
        print(json.dumps({'pass': False, 'mode': 'APPLY_REQUESTED' if args.apply else 'VALIDATED_DRY_RUN',
                          'errorType': type(error).__name__, 'error': str(error), 'networkRequests': 0}, ensure_ascii=False))
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
