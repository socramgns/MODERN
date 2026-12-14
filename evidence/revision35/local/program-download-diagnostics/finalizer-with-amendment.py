"""Finalize R35 only after fresh, immutable source and HTML acceptance gates.

Prepared outside the repository. This program is deliberately one-shot; never run
it during preparation or before finish-accepted.py has verified the same gates.
"""
from pathlib import Path
import csv
import datetime
import hashlib
import io
import json
import shutil
import subprocess

ROOT = Path('/workspace/MODERN-r35')
BASE = Path('/workspace/r35-validation')
BASELINE_SOURCE = 'dff8b25252b15af4f9ef18aa83c700e856353e88'
BASELINE_DOCS = '6765c3411d0fad240c35b65083a07e95ea99de5f'
BASELINE_BUILD = 'ee9bba8b4fed1bf0eb788f2250d0683b7be018645a1ffba8e33922e32704a1b5'
BASELINE_SHA = 'e6424e57c80d5bbc707ccfd73d44ad444017b88451a39f4ea42a41bbbf52f553'


def read(path):
    return json.loads(Path(path).read_text())


def write(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def checks_pass(report, expected):
    assert report['pass'] is True and len(report['checks']) == expected
    assert all(row['pass'] is True for row in report['checks'])


def relative(value):
    path = Path(value)
    assert not path.is_absolute() and '..' not in path.parts
    return path


cfg = read(BASE / 'source.json')
assert cfg['revision'] == '2026.12-stable.35'
assert cfg['sourceBranch'] == 'entrega/analizador-yugioh-estable35'
assert cfg['bindingState'] == 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN'
assert cfg['expectedGroups'] == cfg['requiredGroups'] == 136
assert cfg['exampleCount'] == 35 and cfg['registryIdentityCount'] == 57
for key in ['cardActionAssociations', 'priorityAdapterCount']:
    assert type(cfg[key]) is int and cfg[key] > 0, key
assert set(cfg['focusedSuites']) == {'blackout', 'dossiers'}
assert not (BASE / 'documentation-finalized.json').exists(), 'Do not finalize twice'
assert git('branch', '--show-current').decode().strip() == cfg['sourceBranch']
assert git('rev-parse', 'HEAD').decode().strip() == cfg['sourceCommit']
assert not git('status', '--porcelain')

ci = read(BASE / 'ci/acceptance.json')
feed = read(BASE / 'release/published-feed/receipt.json')
download = read(BASE / 'release/live-program-download/receipt.json')
frozen = read(BASE / 'frozen-source-review.json')
repro = read(BASE / 'reproducible-build.json')
live = read(BASE / 'live-technical-data.json')
diag = read(BASE / 'diagnostic/acceptance.json')
for report in [ci, feed, download, frozen, repro, live, diag]:
    assert report['pass'] is True and report['sourceCommit'] == cfg['sourceCommit']
    assert report['buildId'] == cfg['buildId'] and report['htmlSha256'] == cfg['htmlSha256']
assert str(ci['run']) == str(cfg['runId'])
assert ci['compactCiResult']['groups'] == ci['compactCiResult']['expectedGroups'] == 136
assert all(ci['checks'].values()) and all(frozen['checks'].values())
assert feed['bytes'] == cfg['bytes'] and feed['exactCommittedBytes'] is True
checks_pass(download, 8)
fixture = download['restrictionPersistenceFixture']
assert fixture['workingStateUnchangedByPreparation'] is True
assert fixture['officiallyCertified'] is False
assert all(row['pass'] is True and row['durable'] is True and row['sameIdentity'] is True for row in fixture['results'])
assert len(fixture['channels']) == 3 and all(row['exactCurrentIdentity'] is True and not row['issues'] for row in fixture['channels'])
download_amendment = read(BASE / 'release/program-download-helper-amendment-review.json')
assert download_amendment['pass'] is True
assert download_amendment['amendedHelper']['sha256'] == sha(BASE / 'release/verify-live-program-download.py')
finalizer_amendment = read(BASE / 'release/finalizer-amendment-review.json')
assert finalizer_amendment['pass'] is True
assert finalizer_amendment['amendedFinalizer']['sha256'] == sha(Path(__file__))
for amended_review in [download_amendment, finalizer_amendment]:
    assert all(amended_review[key] == cfg[key] for key in ['sourceCommit', 'buildId', 'htmlSha256'])
reload_control = read(BASE / 'release/legacy-r33-reload-control/receipt.json')
assert reload_control['pass'] is True and reload_control['reproductionConfirmed'] is True
assert reload_control['programCheckExecuted'] is False and reload_control['programDownloadExecuted'] is False
assert reload_control['baselineHtmlSha256'] == BASELINE_SHA and reload_control['baselineBuildId'] == BASELINE_BUILD
assert download['sourceApplicationRevision'] == '2026.12-stable.33'
assert download['sourceApplicationBuildId'] == BASELINE_BUILD
assert download['sourceApplicationHtmlSha256'] == BASELINE_SHA
assert live['liveCheckSucceeded'] is True and live['liveDataAndDeckRecoverAfterReload'] is True
assert live['allRequestedDataProvidersPassed'] is True
assert all(diag['checks'].values()) and diag['checks']['all_three_native_file_boots'] is True

focused = {}
required_runtime = {
    'blackout': ['src/app/combo-engine.js', 'src/app/swordsoul-blackout.js', 'src/data/cards.json'],
    'dossiers': ['src/app/update-store.js', 'src/app/formats.js', 'src/app/format-dossiers.js'],
}
required_tests = {'blackout': 'tests/blackout_normal_r34.cjs', 'dossiers': 'tests/format_dossiers_r34.cjs'}
for name, spec in cfg['focusedSuites'].items():
    for key in ['nodeCases', 'browserChecks']:
        assert type(spec[key]) is int and spec[key] > 0, (name, key)
    assert type(spec['replayWitnesses']) is int and spec['replayWitnesses'] >= 0
    paths = {key: relative(spec[key]) for key in ['nodeReportPath', 'nodeBindingPath', 'browserReportPath']}
    assert all(str(path).startswith('local/') for path in paths.values())
    node = read(BASE / paths['nodeReportPath'])
    binding = read(BASE / paths['nodeBindingPath'])
    browser = read(BASE / paths['browserReportPath'])
    assert isinstance(spec['nodeSchema'], str) and spec['nodeSchema']
    assert isinstance(spec['browserSchema'], str) and spec['browserSchema']
    assert node['schema'] == spec['nodeSchema'] and browser['schema'] == spec['browserSchema']
    assert node['pass'] is True and node['total'] == len(node['tests']) == spec['nodeCases']
    assert all(row['pass'] is True for row in node['tests'])
    assert len(node['witnesses']) == spec['replayWitnesses']
    assert all(row['replayPass'] is True for row in node['witnesses'])
    assert node['scope']['officialRulesCertified'] is False
    assert node['scope']['competitiveCertified'] is False
    if name == 'blackout':
        assert node['scope']['effectId'] == 'ACTIVATE_SWORDSOUL_BLACKOUT'
        assert node['scope']['qaProbesExcludedFromWitnesses'] is True
        assert spec['replayWitnesses'] > 0
    else:
        assert spec['replayWitnesses'] == 0, 'Dossier tests are not causal engine replays'
    assert binding['pass'] is True and binding['reportSha256'] == sha(BASE / paths['nodeReportPath'])
    assert binding['cases'] == spec['nodeCases'] and binding['freshReplayWitnesses'] == spec['replayWitnesses']
    assert binding['htmlBuildBinding'] is None and binding['runtimeHashesUnchangedAtRunBoundaries'] is True
    assert binding['runtimeFiles'] and binding['testSources']
    assert all(path in binding['runtimeFiles'] for path in required_runtime[name])
    assert required_tests[name] in binding['testSources']
    for table in ['runtimeFiles', 'testSources']:
        for value, digest in binding[table].items():
            path = relative(value)
            assert sha(ROOT / path) == digest, value
            assert hashlib.sha256(git('show', cfg['sourceCommit'] + ':' + str(path))).hexdigest() == digest, value
    checks_pass(browser, spec['browserChecks'])
    assert browser['buildId'] == cfg['buildId'] and browser['htmlSha256'] == cfg['htmlSha256']
    for key in ['sourceInjection', 'applicationApisReplaced', 'physicalDevicesTested', 'assistiveTechnologyTested', 'competitiveCertified']:
        assert browser[key] is False, (name, key)
    assert browser['pageErrors'] == []
    focused[name] = {key: spec[key] for key in ['nodeCases', 'replayWitnesses', 'browserChecks']}

runner = read(BASE / 'runner-preservation.json')
assert runner['pass'] is True and runner['priorCommands'] == 130 and runner['totalCommands'] == 134
assert runner['expectedGroups'] == 136 and runner['allPriorArgumentsAndOrderPreserved'] is True
assert runner['perTestBudgetsUnchanged'] is True and runner['priorAssertionsPreserved'] is True
assert runner['expectedExampleListExtended'] == {'previous': 34, 'current': 35, 'allPriorIdsRetained': True}
assert runner['priorFullStepBudgetMinutes'] == runner['newFullStepBudgetMinutes'] == 85
html = ROOT / 'Analizador_YuGiOh.html'
assert html.stat().st_size == cfg['bytes'] and sha(html) == cfg['htmlSha256']

archive = read(ROOT / 'evidence/history/revision33-accepted/archive-manifest.json')
assert archive['revision'] == '2026.12-stable.33' and len(archive['files']) == 7
assert archive['sourceDocumentationCommit'] == BASELINE_DOCS and archive['acceptedSourceCommit'] == BASELINE_SOURCE
assert {row['sourcePath'] for row in archive['files']} == {
    'README.md', 'docs/DESARROLLO.md', 'docs/ESTADO_PROYECTO.md', 'evidence/README.md',
    'evidence/project-criteria.json', 'evidence/release-acceptance.json', 'evidence/remote-acceptance.json'}
for row in archive['files']:
    saved = ROOT / relative(row['archivePath'])
    assert saved.stat().st_size == row['bytes'] and sha(saved) == row['sha256']
    assert saved.read_bytes() == git('show', BASELINE_DOCS + ':' + row['sourcePath'])

research = None
if cfg.get('researchVerificationPath'):
    path = relative(cfg['researchVerificationPath'])
    assert str(path).startswith('evidence/revision35/research/')
    research = read(ROOT / path)
    assert research['pass'] is True
    assert cfg.get('researchVerificationSha256') and sha(ROOT / path) == cfg['researchVerificationSha256']

# All immutable guards above precede any repository/global-analysis mutation.
evidence = ROOT / 'evidence/revision35'
copies = [('ci/acceptance.json', 'remote-ci/acceptance.json'),
          ('frozen-source-review.json', 'local/frozen-source-review.json'),
          ('reproducible-build.json', 'local/reproducible-build.json'),
          ('release/published-feed/receipt.json', 'published-feed/receipt.json'),
          ('release/published-feed/app-version.json', 'published-feed/app-version.json'),
          ('release/live-program-download/receipt.json', 'local/live-program-download.json'),
          ('live-technical-data.json', 'local/live-technical-data.json'),
          ('diagnostic/acceptance.json', 'remote-ci/compatibility-diagnostic.json'),
          ('runner-preservation.json', 'local/runner-preservation.json')]
for spec in cfg['focusedSuites'].values():
    for key in ['nodeReportPath', 'nodeBindingPath', 'browserReportPath']:
        source = spec[key]
        copies.append((source, 'local/' + Path(source).name))
assert len({target for _, target in copies}) == len(copies), 'Evidence names must be unique'
for source, target in copies:
    destination = evidence / target
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(BASE / source, destination)

# Preserve the failed gates and causal control; a later passing fixture must
# never erase the observed unmanaged-startup limitation or rewrite its history.
diagnostics = evidence / 'local/program-download-diagnostics'
diagnostics.mkdir(exist_ok=False)
for attempt in ['attempt1-failed', 'attempt2-failed']:
    shutil.copytree(BASE / 'release/live-program-download' / attempt, diagnostics / attempt)
shutil.copytree(BASE / 'release/legacy-r33-reload-control', diagnostics / 'legacy-r33-reload-control',
                ignore=shutil.ignore_patterns('__pycache__'))
for source, name in [
    ('release/verify-live-program-download.py', 'verify-live-program-download.py'),
    ('release/program-download-helper-amendment-review.json', 'helper-amendment-review.json'),
    ('release/live-program-download/attempt3-persisted-fixture.log', 'attempt3-persisted-fixture.log'),
    ('release-helpers-readonly-review.json', 'original-helpers-review.json'),
    ('finalize-docs-before-download-amendment.py', 'finalizer-before-amendment.py'),
    ('finalize-docs.py', 'finalizer-with-amendment.py'),
    ('release/finalizer-amendment-review.json', 'finalizer-amendment-review.json'),
]:
    shutil.copyfile(BASE / source, diagnostics / name)

manual = BASE / 'manual'
assert not manual.exists(), 'Do not regenerate a partially completed manual package'
manual.mkdir()
previous_manual = ROOT / 'evidence/revision33/manual'
template = read(previous_manual / 'C30-C31-NOT_RUN.json')
assert template['performedByReporter'] is False and template['testedAt'] is None
assert template['environment']['physicalDeviceConfirmed'] is False
assert template['environment']['assistiveTechnology']['actualUse'] is False
assert len(template['flows']) == 3 and all(flow['result'] == 'NOT_RUN' and not flow['observed'] for flow in template['flows'])
assert sum(len(flow['tasks']) for flow in template['flows']) == 14
play = next(flow for flow in template['flows'] if flow['id'] == 'play-save-resume')
opening = next(flow for flow in template['flows'] if flow['id'] == 'open-import')
play['tasks'].append('Cargar Blackout normal, seleccionar el Wyrm propio y dos cartas rivales, leer la descripción completa de la acción seleccionada antes de ejecutar y comprobar sus cambios; pasar prioridad y resolver, protección, deshacer, exportar y reanudar la traza.')
opening['tasks'].append('Importar, previsualizar, guardar, exportar y recuperar un dossier de fuentes por formato; conservar candidatos inciertos y baraja/pool/contexto sin certificar disponibilidad oficial.')
template.update(buildId=cfg['buildId'], htmlSha256=cfg['htmlSha256'], overviewTaskCount=16,
                taskRegister='registro-anuncios-NOT_RUN.csv', registeredTaskCount=27)
assert sum(len(flow['tasks']) for flow in template['flows']) == 16
write(manual / 'C30-C31-NOT_RUN.json', template)
with (previous_manual / 'registro-anuncios-NOT_RUN.csv').open() as handle:
    reader = csv.DictReader(handle)
    headers, rows = reader.fieldnames, list(reader)
assert len(rows) == 25 and all(row['resultado'] == 'NOT_RUN' for row in rows)
new_rows = [
    ['play-save-resume', 'blackout_normal_objetivos_destruccion',
     'Activar Blackout colocado en un turno anterior, elegir tres objetivos legales y leer la descripción completa de la selección antes de ejecutar; resolver, deshacer y reanudar.',
     'Se anuncian los tres objetivos, protección y destrucción observada; se conservan identidades y replay.'],
    ['open-import', 'dossier_fuentes_importar_exportar_recuperar',
     'Importar un dossier, revisar candidatos e incertidumbre, guardar, exportar, recargar y recuperar o revertir.',
     'Se anuncia que es evidencia declarada; integridad no autentica la fuente ni modifica el pool legal ni la baraja.'],
]
for values in new_rows:
    rows.append(dict(zip(headers, values + ['NOT_RUN', '', 'NOT_RUN', '', '', ''])))
assert len(rows) == 27 and all(row['resultado'] == 'NOT_RUN' for row in rows)
buffer = io.StringIO()
writer = csv.DictWriter(buffer, fieldnames=headers, lineterminator='\n')
writer.writeheader(); writer.writerows(rows)
(manual / 'registro-anuncios-NOT_RUN.csv').write_text(buffer.getvalue())
(manual / 'C30-C31-protocolo-operador.md').write_text(f'''# C30 y C31: plantilla R35 sin ejecutar

Los tres flujos y las 27 tareas CSV siguen NOT_RUN. El JSON las resume en 16 indicaciones. Esta plantilla no acredita uso real de lector ni equipos físicos.

HTML `{cfg['revision']}`: build `{cfg['buildId']}`, SHA-256 `{cfg['htmlSha256']}`, {cfg['bytes']:,} bytes. Antes de operar, recalcular identidad y registrar equipo, sistema, navegador, versiones, lector, fecha y acciones reales.

Las tareas nuevas operan Blackout normal con sus tres objetivos, la descripción completa de la acción seleccionada y la resolución, protección, deshacer y replay; e importan, previsualizan, guardan, exportan y recuperan un dossier sin convertir su contenido en pool legal ni certificado oficial. Registrar los anuncios literales y el foco, conservar candidatos ambiguos y comprobar mensajes de rechazo sin reemplazar el estado válido.

Mantener NOT_RUN en todo lo no ejecutado. Los navegadores virtuales no sustituyen equipos físicos ni anuncios reales de tecnología de asistencia. No eludir políticas administrativas de apertura local.
''')
shutil.copytree(manual, evidence / 'manual')

criteria = read(ROOT / 'evidence/project-criteria.json')
assert criteria['verifiedCriteria'] == 29 and criteria['totalCriteria'] == 32
assert [row['id'] for row in criteria['criteria'] if row['status'] == 'PENDIENTE'] == ['C29', 'C30', 'C31']
criteria.update(revision=cfg['revision'], buildId=cfg['buildId'], htmlSha256=cfg['htmlSha256'], acceptedCandidateCommit=cfg['sourceCommit'])
criteria['globalEngineeringEstimate'].update(unchangedHistoricalEstimateFromRevision='2026.12-stable.29', remeasuredInRevision35=False)
criteria['reviewedR35Scope'] = {
    'newlyClosedCriteria': [], 'normalBlackoutTrapDestructionImplemented': True,
    'blackoutCardId': 14821890, 'blackoutEffectId': 'ACTIVATE_SWORDSOUL_BLACKOUT',
    'blackoutActivationScope': 'REGISTERED_EXPLICIT_PRIORITY',
    'selectedActionDescriptionImplemented': True,
    'selectedActionDescriptionUsesTextContent': True,
    'withdrawnRevision34WasAccepted': False,
    'blackoutTargets': 'ONE_CONTROLLED_WYRM_AND_TWO_OPPONENT_CARDS',
    'blackoutTokenEffectBudgetSeparate': True, 'sourceDossiersImplemented': True,
    'dossierAuthority': 'USER_DECLARED_EVIDENCE_DOSSIER',
    'dossierAutomaticallyInstallsLegalPool': False, 'hashProvesSourceAuthenticity': False,
    'registeredIds': cfg['registryIdentityCount'], 'cardActionAssociations': cfg['cardActionAssociations'],
    'priorityAdapters': cfg['priorityAdapterCount'], 'includedExamples': cfg['exampleCount'],
    'catalogueExpanded': False, 'researchClosesC29': False, 'actualAssistiveOrPhysicalEvidenceAdded': False,
}
write(ROOT / 'evidence/project-criteria.json', criteria)
write(ROOT / 'evidence/remote-acceptance.json', ci)
acceptance = {
    'schema': 'ygo-release-acceptance/v1', 'pass': True, 'revision': cfg['revision'],
    'candidateCommit': cfg['sourceCommit'], 'sourceBranch': cfg['sourceBranch'],
    'buildId': cfg['buildId'], 'htmlSha256': cfg['htmlSha256'], 'bytes': cfg['bytes'],
    'acceptedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'acceptanceMode': 'BOUND_REMOTE_CI_NATIVE_THREE_ENGINE_FILE_DIAGNOSTIC_EXACT_FEED_AND_LIVE_DOWNLOAD',
    'validatedRemoteGroups': 136, 'runnerCommandGroups': 134, 'retainedR33CommandGroups': 130,
    'newCommandGroups': 4, 'remoteRunUrl': cfg['runUrl'],
    'fullRawRemoteReportDownloaded': False, 'upstreamRawReportHashRecomputed': False,
    'remoteRawReportSha256Announced': ci['compactCiResult']['rawReportSha256'],
    'nativeThreeEngineStartupsVerified': True, 'strictTraditionalUiAllThreeEnginesRetained': True,
    'separateR35CompatibilityDiagnosticRun': diag['runId'], 'directFileAllThreeVerifiedInThisRevision': True,
    'fileOriginCoverage': 'R35_NATIVE_FILE_BOOT_IN_THREE_ENGINES; NOT_PHYSICAL_DEVICES_OR_FILE_ORIGIN_LIVE_UPDATE_CORS',
    'feedPublicationVerified': True, 'feedBytesVerifiedSeparately': True, 'feedCommit': feed['feedCommit'],
    'liveProgramDownloadRequiredAndVerified': True, 'liveProgramDownloadChecks': 8,
    'programDownloadReloadScope': 'EXISTING_COMPLETE_DECLARED_SNAPSHOTS_PERSISTED_BEFORE_CAPTURE',
    'unmanagedR33SnapshotSeedingRaceObserved': True, 'unmanagedSnapshotSeedingRaceFixed': False,
    'failedProgramDownloadAttemptsRetained': 2, 'noDownloadLegacyReloadControlIncluded': True,
    'focusedSuites': focused, 'localNodeHtmlBound': False, 'localNodeSourceBindingPreserved': True,
    'registeredIds': cfg['registryIdentityCount'], 'cardActionAssociations': cfg['cardActionAssociations'],
    'priorityAdapters': cfg['priorityAdapterCount'], 'includedExamples': cfg['exampleCount'],
    'normalBlackoutTrapDestructionImplemented': True, 'blackoutActivationScope': 'REGISTERED_EXPLICIT_PRIORITY',
    'selectedActionDescriptionImplemented': True,
    'selectedActionDescriptionUsesTextContent': True,
    'withdrawnRevision34WasAccepted': False,
    'sourceDossiersImplemented': True, 'dossierAutomaticallyInstallsLegalPool': False,
    'researchVerificationIncluded': research is not None, 'researchClosesC29': False,
    'liveTechnicalDataProvidersChecked': True, 'liveTechnicalDataAndDeckReloadVerified': True,
    'liveObservedCatalogueCardCount': live['statusAfter']['catalogue']['cardCount'],
    'provisionalCompetitiveScore': True, 'newlyClosedCriteria': [], 'pendingCriteria': ['C29', 'C30', 'C31'],
    'verifiedCriteria': 29, 'totalCriteria': 32, 'unweightedClosedRatio': 0.90625,
    'wholeGameCoveragePercent': None, 'remainingEffortPercent': None,
    'previousAcceptedRelease': 'history/revision33-accepted/evidence/release-acceptance.json',
    'manualActualUsePerformed': False, 'physicalDevicesTested': False, 'assistiveTechnologyTested': False,
    'manualCsvTasks': 27, 'manualOverviewTasks': 16,
    'fullTestStepBudgetMinutes': 85, 'previousFullTestStepBudgetMinutes': 85,
    'perTestBudgetsAssertionsAndNativeGatesRetained': True, 'priorAssertionsPreserved': True,
    'allPriorExampleIdsRetained': True, 'expectedExampleListExtended': {'previous': 34, 'current': 35},
}
write(ROOT / 'evidence/release-acceptance.json', acceptance)
write(evidence / 'release-status.json', acceptance)

html_url = 'https://github.com/socramgns/MODERN/raw/' + cfg['sourceCommit'] + '/Analizador_YuGiOh.html?download=1'
blackout, dossiers = focused['blackout'], focused['dossiers']
research_note = ('Se vuelven a comprobar sin red los documentos y el ledger de cinco CIDs de Speed capturados anteriormente; se conserva su fecha original. Los códigos SBTK-ENSP1…5 no resuelven por sí solos passcodes ni región y no se instala un pool oficial. ' if research else '')
body = f'''Entrega **{cfg['revision']}**: [HTML único]({html_url}). Fuente `{cfg['sourceCommit']}`; build `{cfg['buildId']}`; SHA-256 `{cfg['htmlSha256']}`; {cfg['bytes']:,} bytes.

La acción seleccionada muestra su descripción completa en un bloque multilínea antes de ejecutar. Al cambiar de opción, filtrar, deshacer o importar se actualiza esa vista, conservando los objetivos y el contenido como texto. Esto permite distinguir las combinaciones de Blackout incluso cuando el selector nativo recorta sus etiquetas en una pantalla estrecha.

La revisión R34, fuente `94e339c506aef57dcd348642f6b9c22b43b42779`, superó [136 grupos de CI](https://github.com/socramgns/MODERN/actions/runs/49174211639), pero se retiró de la entrega por el defecto visual R34-VISUAL-01. Ese resultado sigue siendo evidencia histórica de sus propios bytes, sin convertirla en versión aceptada. R35 conserva R33 como última base aceptada y usa una revisión posterior porque R34 ya se publicó en el feed y sus bytes de versión no se sustituyen.

Blackout incorpora su activación normal con los modos de prioridad explícita y orden de disparos activados: se eligen un monstruo Wyrm propio boca arriba y dos cartas rivales. Al resolver se conserva la relación con cada permanencia física, sin exigir otra vez la raza o el controlador originales. Las elecciones de reemplazo de Chengying y Balelynx se pagan durante la misma resolución, sin abrir respuestas entre ellas; la destrucción restante ocurre en un único evento simultáneo. No tiene coste impreso añadido. El uso por nombre, jugador y turno se conserva por separado del efecto de Ficha al desterrarlo. Esta composición admite la declinación explícita del disparo de salida de Mirrorjade cuando corresponde; su activación posterior todavía no está implementada. Los perfiles y composiciones no revisados siguen excluidos. El ejemplo nuevo se añade a los 34 anteriores.

El mismo HTML permite importar, previsualizar, guardar, exportar y recuperar dossiers estructurados de fuentes por formato. Conservan CIDs, candidatos de passcode, impresión, fechas, región/plataforma e incertidumbre. Su autoridad sigue siendo declaración del usuario: verificar el hash comprueba integridad, sin autenticar la procedencia ni convertir el dossier en pool legal. La baraja y el contexto activo no se cambian al gestionar esas fuentes.

El [CI del commit exacto]({cfg['runUrl']}) supera **136/136 grupos**, conservando los 130 comandos R33 y añadiendo cuatro con los presupuestos individuales y el paso de 85 minutos. El [diagnóstico R35]({diag['runUrl']}) supera 14 controles por motor y abre el archivo local en Chromium, Firefox y WebKit. Blackout tiene {blackout['nodeCases']} casos Node, {blackout['replayWitnesses']} trazas reproducidas y {blackout['browserChecks']} controles del HTML; los dossiers tienen {dossiers['nodeCases']} casos Node y {dossiers['browserChecks']} controles del HTML. Las pruebas de datos de dossiers no se cuentan como replay causal. Node se vincula a fuentes realmente cargadas y no acredita el HTML; las comprobaciones de navegador usan sus bytes exactos. Se verifican compilación aislada, publicación y descarga real R33→R35 con ocho controles. El informe remoto completo no se descargó.

La conservación tras descargar y recargar se verifica con las listas completas TCG, Traditional y OCG existentes guardadas mediante la API pública antes de capturar el estado; se comparan las diez identidades sin eliminar IDs. Dos intentos anteriores detectaron en R33 una carrera al sembrar listas embebidas sin guardar: algunos IDs cambian aunque nombres, límites y baraja permanezcan iguales. Un control sin comprobar ni descargar el programa reproduce el problema. Los intentos fallidos y el control se conservan en `evidence/revision35/local/program-download-diagnostics`. Esta limitación heredada de arranque sigue pendiente; R35 no atribuye su corrección a la descarga.

Siguen verificados **29/32 criterios (90,625% sin ponderar)**. C29 requiere inventarios, fuentes y reglas por formato; C30, tecnología de asistencia real; C31, equipos físicos. Este cociente no mide esfuerzo, tiempo ni cobertura universal. El 85% histórico no se ha recalculado en R35. La puntuación competitiva permanece **provisional**, con importador de resultados reales preparado. {research_note}

La comprobación con proveedores reales observó {live['statusAfter']['catalogue']['cardCount']:,} registros técnicos y refrescó TCG, OCG y GOAT; catálogo y baraja se recuperaron tras recargar. Traditional se deriva de TCG. El HTML incorpora 21.986 registros técnicos, seis familias TCG parciales, {cfg['registryIdentityCount']} IDs explícitos, {cfg['cardActionAssociations']} asociaciones carta/acción, {cfg['priorityAdapterCount']} adaptadores de prioridad y {cfg['exampleCount']} ejemplos. Actualizar textos no implementa efectos. Las actualizaciones requieren HTML abierto, red y almacenamiento; una actualización del programa descarga otro HTML verificado que el usuario guarda y abre.
'''
for name, title in [('README.md', 'Analizador de barajas Yu-Gi-Oh'),
                    ('docs/ESTADO_PROYECTO.md', 'Estado del proyecto'),
                    ('docs/DESARROLLO.md', 'Desarrollo y validación'),
                    ('evidence/README.md', 'Evidencia de la entrega')]:
    if name == 'README.md':
        extra = '\n[Estado](docs/ESTADO_PROYECTO.md) · [Cambios R35](docs/CAMBIOS_REVISION35.md) · [Desarrollo](docs/DESARROLLO.md) · [Evidencia](evidence/README.md)\n'
    elif name == 'docs/DESARROLLO.md':
        extra = '\nCompilar: `python3 tools/build.py`. Verificar: `python3 tests/run_all.py --no-build`. Son 134 comandos más sintaxis e integridad. El HTML entregado no necesita módulos auxiliares.\n'
    elif name == 'evidence/README.md':
        extra = '\n[Índice R35](revision35/index.json) · [Aceptación](release-acceptance.json) · [Criterios](project-criteria.json). Los siete documentos R33 se conservan byte por byte en `history/revision33-accepted`. La plantilla manual contiene tres flujos, 27 tareas CSV y 16 indicaciones JSON, todas NOT_RUN. Las fuentes históricas conservan su fecha y ámbito.\n'
    else:
        extra = '\n[Índice R35](../evidence/revision35/index.json) · [Cambios](CAMBIOS_REVISION35.md). R33 se conserva como historial aceptado.\n'
    (ROOT / name).write_text('# ' + title + '\n\n' + body + extra)
changelog = ROOT / 'CAMBIOS.md'
prior_changelog = changelog.read_text()
assert not prior_changelog.startswith('# Cambios · revisión 35')
changelog.write_text('# Cambios · revisión 35\n\n' + body + '\n[Detalle de cambios](docs/CAMBIOS_REVISION35.md).\n\n---\n\n## Historial conservado\n\n' + prior_changelog)
(ROOT / 'docs/CAMBIOS_REVISION35.md').write_text('''# Descripción de acciones, Blackout normal y dossiers de fuentes · R35

- Se muestra la descripción completa de la acción seleccionada en un bloque multilínea actualizado al cambiar, filtrar, deshacer o importar. Los objetivos de Blackout se pueden distinguir antes de ejecutar en pantallas estrechas.
- R34 superó su CI, pero fue retirada de la entrega por R34-VISUAL-01. Se conservan su evidencia y sus bytes históricos; R35 es una revisión nueva y R33 sigue siendo la base aceptada anterior.
- Blackout normal activa desde una carta colocada legalmente en un turno anterior, con prioridad explícita y orden de disparos. Selecciona un monstruo Wyrm propio boca arriba y dos cartas rivales, sin inventar coste impreso. Su uso por nombre/jugador/turno se separa del efecto de Ficha al destierro. Los reemplazos revisados de ambos jugadores se eligen dentro de la resolución antes del único evento de destrucción simultánea.
- El disparo de salida de Mirrorjade sólo admite la declinación explícita cuando corresponde; su activación posterior sigue pendiente y no se atribuye una continuación completa.
- Los objetivos conservan UID y permanencia; protección, destrucción y negación se resuelven dentro de los perfiles revisados. No se infiere la implementación de todas las cartas ni composiciones de Damage Step.
- Los dossiers conservan evidencia estructurada y dudas de identidad/impresión/fechas/región/plataforma. Importar y comprobar integridad no autentica al publicador ni promueve datos a disponibilidad oficial o pool legal.
- Se conservan Spark, Spirit, Droll, Mo Ye, costes, límites, búsqueda acotada, deshacer y replay. El ejemplo nuevo se añade a los 34 existentes.
- Cuatro grupos nuevos se añaden a los 130 comandos R33: 134 comandos más sintaxis e integridad completan 136 grupos; presupuestos y controles anteriores se conservan.
- La descarga real conserva las listas completas persistidas mediante la API pública y las diez identidades exactas. Se archivan dos intentos fallidos y un control sin descarga que reproduce la carrera heredada al sembrar listas embebidas sin guardar. Esa carrera sigue pendiente; el ajuste de la fixture no constituye una corrección del programa.
- C29/C30/C31 continúan abiertos. No se calcula un porcentaje universal ni se atribuyen pruebas de lector o equipos reales a la automatización. La puntuación competitiva sigue provisional.
''')

assessment = BASE / 'assessment'
assessment.mkdir(exist_ok=True)
prior_analysis = Path('/workspace/Analisis_profundo_YuGiOh_actual.md').read_bytes()
(assessment / 'Analisis_R33_conservado.md').write_bytes(prior_analysis)
current_analysis = '# Estado actual del analizador · R35\n\n' + body + '''
## Pendientes y alcance

C29 requiere fuentes fechadas, mapas de identidad por impresión y región/plataforma, Skills, desbloqueos, Legend y contextos históricos para las diez políticas anunciadas. El importador de dossiers conserva esa evidencia, sin suplir los datos ni la autenticación pendientes.

C30 requiere operación real con lector y registro de 27 tareas; C31 requiere equipos físicos identificados. Las 16 indicaciones y tres flujos preparados siguen NOT_RUN. C32 permanece satisfecho por la decisión del usuario de puntuación provisional e importador de resultados reales.

Persisten 98 identidades heredadas inciertas y tres registros de estadísticas desconocidas, con posible solapamiento. La búsqueda acotada no demuestra enumeración u optimalidad global. Los perfiles registrados no equivalen al catálogo completo; otras cartas, efectos, procedimientos y formatos aún requieren implementación y pruebas.

## Informe anterior conservado

El texto siguiente conserva la fecha y alcance R33 y anteriores. Sus estimaciones históricas no son una medición actual.

''' + prior_analysis.decode()
Path('/workspace/Analisis_profundo_YuGiOh_actual.md').write_text(current_analysis)
Path('/workspace/Analisis_profundo_YuGiOh_actual.md').chmod(0o644)
(assessment / 'Analisis_profundo_YuGiOh_actual.md').write_text(current_analysis)

entries = []
for file in sorted(evidence.rglob('*')):
    if file.is_file() and file.name != 'index.json':
        entries.append({'path': str(file.relative_to(ROOT)), 'bytes': file.stat().st_size, 'sha256': sha(file)})
write(evidence / 'index.json', {'schema': 'ygo-release-evidence-index/v1', 'revision': cfg['revision'],
    'sourceCommit': cfg['sourceCommit'], 'buildId': cfg['buildId'], 'htmlSha256': cfg['htmlSha256'],
    'files': entries, 'manualActualUsePerformed': False, 'criteriaClosed': []})
write(BASE / 'documentation-finalized.json', {'pass': True, 'sourceCommit': cfg['sourceCommit'],
    'buildId': cfg['buildId'], 'htmlSha256': cfg['htmlSha256'], 'indexFiles': len(entries),
    'verifiedCriteria': 29, 'totalCriteria': 32, 'pendingCriteria': ['C29', 'C30', 'C31'],
    'focusedSuites': focused, 'manualCsvTasks': 27, 'manualOverviewTasks': 16})
print(json.dumps({'pass': True, 'sourceCommit': cfg['sourceCommit'], 'indexFiles': len(entries)}))
