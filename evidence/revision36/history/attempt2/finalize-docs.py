"""Prepare accepted R36 documentation only after exact immutable gates pass.

This one-shot writer is kept outside the repository. Importing this module does
not execute it. All configuration, gate and preservation checks precede writes.
It does not mutate application sources, HTML, Git state, global HTML or backups.
"""
from pathlib import Path
import csv
import datetime
import hashlib
import io
import json
import os
import re
import subprocess

ROOT = Path('/workspace/MODERN-r36')
BASE = Path('/workspace/r36-final-validation')
HISTORY = Path('/workspace/r36-validation')
FIXES = Path('/workspace/r36-fix-validation')
PREVIOUS_DOCS = '6422a94d89cdd7d6f16b46368779e699fefe0686'
FAILED_SOURCE = 'f6c2c3b57a10399915cd59fda11e665c8edf1423'
FAILED_RUN = '49635216018'
BUILD = 'b7dfeefeb9ed12310d7a4ad7bcce8e1bb39ce408ef2b67dee0daad78cf8ba233'
HTML_SHA = '23d7d497140e311a6fb121a78a871732429a75283d553220b70e6856c122fb51'
REFERENCE_SHA = 'aa53a50c382c8fbdebc5645160b819c1470a89c52fa249fa234b8c198c95be16'
POLICY_KEYS = {'tcg', 'tcgTraditional', 'ocg', 'master', 'duelLinksSpeed',
               'duelLinksRush', 'rush', 'speedDuel', 'goat', 'timeWizard'}
REQUIRED_BASELINE_LISTS = {'tcg', 'tcgTraditional', 'ocg'}
GATES = ('ci/acceptance.json', 'diagnostic/acceptance.json', 'live-technical-data.json',
         'frozen-source-review.json', 'reproducible-build.json',
         'release/published-feed/receipt.json', 'release/live-program-download/receipt.json')
CURRENT_DOCS = {'README.md', 'docs/ESTADO_PROYECTO.md', 'docs/DESARROLLO.md',
                'evidence/README.md', 'evidence/project-criteria.json',
                'evidence/release-acceptance.json', 'evidence/remote-acceptance.json'}
ALLOWED_DOCS = CURRENT_DOCS | {'CAMBIOS.md', 'docs/CAMBIOS_REVISION36.md'}
SKIP_DIRS = {'reproducible-source', '__pycache__', '.git', '.cache', 'cache',
             'caches', 'node_modules', '.npm', 'browser-profile', 'user-data-dir'}
EXTENSIONS = {'.json', '.log', '.py', '.png', '.txt', '.md', '.csv'}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def plain(path):
    path = Path(path)
    require(path.is_file() and not path.is_symlink(), 'Expected regular file: ' + str(path))
    return path.read_bytes()


def read(path):
    return json.loads(plain(path))


def jb(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode()


def git(*args):
    return subprocess.check_output(['git', '-c', 'core.fsmonitor=false',
                                   '-c', 'core.hooksPath=/dev/null', *args], cwd=ROOT)


def rel(name):
    value = Path(name)
    require(name and not value.is_absolute() and '..' not in value.parts, 'Unsafe relative path')
    return value


def names():
    return [os.fsdecode(p) for p in git('ls-files', '-z').split(b'\0') if p]


def fingerprint(path):
    if path.is_symlink():
        return sha(os.fsencode(os.readlink(path)))
    return sha(plain(path))


def tree_files(directory):
    result = []
    for path in sorted(directory.rglob('*')):
        relative = path.relative_to(directory)
        if any(part in SKIP_DIRS for part in relative.parts):
            continue
        require(not path.is_symlink(), 'Validation symlink refused: ' + str(path))
        if path.is_file() and path.suffix.lower() in EXTENSIONS:
            result.append((path, relative))
    return result


def all_checks(report, expected=None):
    rows = report.get('checks', [])
    require(report.get('pass') is True and (expected is None or len(rows) == expected),
            'Required report/count did not pass')
    require(rows and all(row.get('pass') is True for row in rows), 'Required report has failed checks')


def main():
    cfg_raw = plain(BASE / 'source.json')
    cfg = json.loads(cfg_raw)
    require(cfg.get('revision') == '2026.12-stable.36'
            and cfg.get('sourceBranch') == 'entrega/analizador-yugioh-estable36', 'Wrong R36 identity')
    require(re.fullmatch('[a-f0-9]{40}', str(cfg.get('sourceCommit', ''))) is not None
            and cfg['sourceCommit'] != FAILED_SOURCE, 'New immutable source commit required')
    require(str(cfg.get('runId', '')).isdigit() and str(cfg['runId']) != FAILED_RUN, 'Fresh CI run required')
    require(cfg.get('bindingState') == 'BOUND_IMMUTABLE_CANDIDATE_AND_MAIN_RUN', 'Source binding pending')
    require(cfg.get('buildId') == BUILD and cfg.get('htmlSha256') == HTML_SHA
            and cfg.get('bytes') == 9474064, 'Frozen HTML identity differs')
    require(cfg.get('requiredGroups') == cfg.get('expectedGroups') == 138, '138 groups required')
    require(git('rev-parse', 'HEAD').decode().strip() == cfg['sourceCommit'], 'Source HEAD differs')
    require(git('branch', '--show-current').decode().strip() == cfg['sourceBranch'], 'Wrong source branch')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Source must be clean')
    require(not os.path.lexists(BASE / 'documentation-finalized.json'), 'Do not finalize twice')
    require(not os.path.lexists(ROOT / 'docs/CAMBIOS_REVISION36.md'), 'R36 docs already exist')
    require(not os.path.lexists(ROOT / 'evidence/revision36/index.json'), 'R36 index already exists')

    reports, gate_hashes = {}, {}
    for name in GATES:
        raw = plain(BASE / name)
        report = json.loads(raw)
        require(report.get('pass') is True, 'Rejected gate: ' + name)
        for key in ('sourceCommit', 'buildId', 'htmlSha256'):
            require(report.get(key) == cfg[key], 'Unbound gate: ' + name + ':' + key)
        reports[name], gate_hashes[name] = report, sha(raw)
    ci, diag, live, frozen, repro, feed, download = [reports[name] for name in GATES]
    compact = ci.get('compactCiResult', {})
    require(str(ci.get('run')) == str(cfg['runId']) and all(ci.get('checks', {}).values()), 'Wrong main CI')
    require(compact.get('pass') is True and compact.get('groups') == compact.get('expectedGroups') == 138
            and compact.get('failed') == [] and compact.get('buildBindingMatches') is True,
            'CI groups incomplete')
    for key in ('sourceCommit', 'buildId', 'htmlSha256'):
        require(compact.get(key) == cfg[key], 'Unbound compact CI')
    require(str(compact.get('sourceRun')) == str(cfg['runId']), 'Wrong compact run')
    require(all(ci['checks'].get(key) is True for key in
                ('three_real_browser_startups', 'seven_native_offline_controls', 'native_git_control')),
            'Native CI controls missing')
    diagnostic_cfg = read(BASE / 'diagnostic-source.json')
    require(str(diag.get('runId')) == str(diagnostic_cfg.get('runId'))
            and diagnostic_cfg.get('sourceCommit') == cfg['sourceCommit'], 'Diagnostic source/run mismatch')
    require(all(diag.get('checks', {}).values()) and diag.get('checks', {}).get('all_three_native_file_boots') is True,
            'Three native file boots required')
    browser_rows = diag.get('diagnostic', {}).get('browsers', [])
    require(sorted(row.get('engine') for row in browser_rows) == ['chromium', 'firefox', 'webkit']
            and all(row.get('pass') is True and row.get('tests') == row.get('passedTests') == 14
                    and row.get('fileNavigation', {}).get('verified') is True for row in browser_rows),
            '14 controls in all three engines required')
    require(all(live.get(key) is True for key in ('liveCheckSucceeded', 'liveDataAndDeckRecoverAfterReload',
                                               'allRequestedDataProvidersPassed')), 'Live data/reload failed')
    require(live.get('pageErrors') == [] and live.get('tlsValidationDisabled') is False
            and live.get('applicationApisReplaced') is False, 'Live validation scope differs')
    require(feed.get('bytes') == cfg['bytes'] and feed.get('exactCommittedBytes') is True, 'Published bytes differ')
    all_checks(download, 8)
    require(download.get('sourceApplicationRevision') == '2026.12-stable.35'
            and download.get('sourceApplicationHtmlSha256') == '284dbe376e6997a5bd780b73af5e08775a19db78b0ad626bd6586c4852d1ab5b'
            and download.get('download', {}).get('openedOrExecuted') is False, 'Wrong download baseline/scope')
    persistence = download.get('restrictionPersistenceFixture', {})
    require(persistence.get('workingStateUnchangedByPreparation') is True
            and persistence.get('officiallyCertified') is False, 'Baseline fixture scope differs')
    baseline = download.get('reloadComparison', {}).get('before', {})
    identities = baseline.get('snapshots', {})
    # A policy can intentionally lack a list. Preserve that absence rather than
    # inventing snapshots or dropping null entries from the equality comparison.
    require(isinstance(identities, dict) and set(identities) == POLICY_KEYS
            and all(isinstance(identities[key], str) and identities[key]
                    for key in REQUIRED_BASELINE_LISTS)
            and all(value is None or isinstance(value, str) and bool(value)
                    for value in identities.values())
            and download.get('reloadComparison', {}).get('sameBaselineState') is True
            and download.get('reloadComparison', {}).get('after') == baseline,
            'All ten policy states, including absent lists, must be preserved')
    require(frozen.get('checks') and all(frozen['checks'].values()), 'Frozen review incomplete')
    require(repro.get('checks') and all(repro['checks'].values()), 'Isolated build incomplete')

    visual = read(BASE / 'reference-view.json')
    all_checks(visual)
    require(len(visual['checks']) >= 59 and visual.get('buildId') == BUILD
            and visual.get('htmlSha256') == HTML_SHA and visual.get('referenceSha256') == REFERENCE_SHA
            and visual.get('pageErrors') == [], 'Current exact-HTML visual proof required')
    model = read(BASE / 'embedded-snapshot.log')
    require(model.get('pass') is True and len(model.get('tests', [])) == 9
            and all(row.get('pass') is True for row in model['tests']), 'Nine seed models required')
    old_ci = read(HISTORY / 'ci/acceptance.json')
    require(old_ci.get('pass') is False and old_ci.get('sourceCommit') == FAILED_SOURCE
            and str(old_ci.get('run')) == FAILED_RUN
            and len(old_ci.get('compactCiResult', {}).get('failed', [])) == 6,
            'Original failed CI receipt must remain truthful')
    archive = read(ROOT / 'evidence/history/revision35-accepted/archive-manifest.json')
    require(archive.get('sourceDocumentationCommit') == PREVIOUS_DOCS and len(archive.get('files', [])) == 7,
            'Seven accepted R35 documents required')
    for row in archive['files']:
        data = plain(ROOT / rel(row['archivePath']))
        require(sha(data) == row['sha256'] and len(data) == row['bytes']
                and data == git('show', PREVIOUS_DOCS + ':' + row['sourcePath']), 'R35 archive differs')
    criteria = read(ROOT / 'evidence/project-criteria.json')
    require(criteria.get('verifiedCriteria') == 29 and criteria.get('totalCriteria') == 32
            and [row['id'] for row in criteria['criteria'] if row['status'] == 'PENDIENTE']
            == ['C29', 'C30', 'C31'], 'Project criteria scope changed')
    html = plain(ROOT / 'Analizador_YuGiOh.html')
    require(len(html) == cfg['bytes'] and sha(html) == HTML_SHA
            and html == git('show', cfg['sourceCommit'] + ':Analizador_YuGiOh.html'), 'Source HTML differs')
    proof_path = ROOT / 'evidence/revision36/verification-source/candidate-source-proof.json'
    proof_raw = plain(proof_path)
    proof = json.loads(proof_raw)
    require(proof.get('htmlSha256') == HTML_SHA and proof.get('buildId') == BUILD, 'Source proof differs')
    for row in proof['files']:
        require(sha(plain(ROOT / rel(row['path']))) == row['sha256'], 'Source proof file differs')
    tracked = names()
    protected = {name: fingerprint(ROOT / name) for name in tracked
                 if name not in ALLOWED_DOCS and not name.startswith('evidence/revision36/')}

    # Compose every planned output in memory and reject collisions before writes.
    outputs = {}
    def plan(name, data):
        name = str(rel(name))
        require(name not in outputs, 'Duplicate output: ' + name)
        target = ROOT / name
        require(not target.is_symlink(), 'Documentation symlink refused: ' + name)
        for parent in target.parents:
            if parent == ROOT:
                break
            require(not parent.is_symlink(), 'Documentation parent symlink refused')
            require(not parent.exists() or parent.is_dir(), 'Documentation parent is not a directory')
        if name not in ALLOWED_DOCS:
            require(name.startswith('evidence/revision36/'), 'Unexpected documentation target')
            require(not os.path.lexists(ROOT / name), 'Refusing evidence overwrite: ' + name)
        outputs[name] = data
    for directory, destination in ((HISTORY, 'history/attempt1'), (FIXES, 'local/workflow-fixes'),
                                   (BASE, 'local/final-validation')):
        require(directory.is_dir(), 'Missing validation directory')
        for source, relative in tree_files(directory):
            plan('evidence/revision36/' + destination + '/' + str(relative), plain(source))
    aliases = {'ci/acceptance.json':'remote-ci/acceptance.json',
               'diagnostic/acceptance.json':'remote-ci/compatibility-diagnostic.json',
               'live-technical-data.json':'local/live-technical-data.json',
               'frozen-source-review.json':'local/frozen-source-review.json',
               'reproducible-build.json':'local/reproducible-build.json',
               'release/published-feed/receipt.json':'published-feed/receipt.json',
               'release/published-feed/app-version.json':'published-feed/app-version.json',
               'release/live-program-download/receipt.json':'local/live-program-download.json',
               'reference-view.json':'visual-review/reference-view.json',
               'embedded-snapshot.log':'local/embedded-snapshot.log'}
    for source, destination in aliases.items():
        plan('evidence/revision36/' + destination, plain(BASE / source))
    previous_manual = ROOT / 'evidence/revision35/manual'
    manual = read(previous_manual / 'C30-C31-NOT_RUN.json')
    require(manual.get('performedByReporter') is False and manual.get('testedAt') is None
            and len(manual.get('flows', [])) == 3, 'Manual template is no longer unexecuted')
    require(manual['environment']['physicalDeviceConfirmed'] is False
            and manual['environment']['assistiveTechnology']['actualUse'] is False
            and all(flow['result'] == 'NOT_RUN' and not flow['observed'] for flow in manual['flows'])
            and sum(len(flow['tasks']) for flow in manual['flows']) == 16, 'Manual claims real use')
    for flow in manual['flows']:
        flow['tasks'][0] = 'Abrir las herramientas con ⚙ cuando el control esté en las opciones de análisis. ' + flow['tasks'][0]
    manual.update(buildId=BUILD, htmlSha256=HTML_SHA, overviewTaskCount=16, registeredTaskCount=27)
    plan('evidence/revision36/manual/C30-C31-NOT_RUN.json', jb(manual))
    reader = csv.DictReader(io.StringIO(plain(previous_manual / 'registro-anuncios-NOT_RUN.csv').decode()))
    headers, rows = reader.fieldnames, list(reader)
    require(len(rows) == 27 and all(row['resultado'] == 'NOT_RUN'
            and row['anuncio_real_lector'] == 'NOT_RUN' and not row['resultado_observado'] for row in rows),
            'Manual CSV no longer unexecuted')
    for row in rows:
        row['accion_exacta'] = 'Si el control está en herramientas, abrir primero ⚙. ' + row['accion_exacta']
    buffer = io.StringIO(); writer = csv.DictWriter(buffer, fieldnames=headers, lineterminator='\n')
    writer.writeheader(); writer.writerows(rows)
    plan('evidence/revision36/manual/registro-anuncios-NOT_RUN.csv', buffer.getvalue().encode())
    plan('evidence/revision36/manual/C30-C31-protocolo-operador.md', (
        '# C30 y C31 · plantilla R36 sin ejecutar\n\nTres flujos, 27 tareas CSV y 16 indicaciones JSON siguen NOT_RUN. '
        'Abrir ⚙ para acceder a las herramientas adicionales; Escape vuelve al punto anterior. '
        'Registrar foco y anuncios reales, importación, jugada, costes, guardado y recuperación. '
        'El video sólo debe representar una línea verificada y debe borrarse al cambiar el escenario. '
        'Conservar la disposición original Alpha1285: la automatización no certifica su comodidad en un equipo físico. '
        'Identificar equipo, sistema, navegador y lector, fecha, hash del HTML y evidencia. '
        'No sustituir NOT_RUN sin una ejecución real; los navegadores virtuales no acreditan C30 ni C31.\n'
    ).encode())

    criteria.update(revision=cfg['revision'], buildId=BUILD, htmlSha256=HTML_SHA,
                    acceptedCandidateCommit=cfg['sourceCommit'])
    criteria['globalEngineeringEstimate']['remeasuredInRevision36'] = False
    criteria['reviewedR36Scope'] = {
        'newlyClosedCriteria': [], 'referenceLayoutRestored':'Alpha1285',
        'toolsAvailableOnDemand':True, 'verifiedPhysicalReplaysOnly':True,
        'embeddedRestrictionIdentitySeedingFixed':True,
        'restoredVisualChecks':len(visual['checks']), 'embeddedSeedModelChecks':9,
        'catalogueAndEffectRegistryExpanded':False, 'mirrorjadeDepartureActivationImplemented':False,
        'actualAssistiveOrPhysicalEvidenceAdded':False, 'researchClosesC29':False}
    plan('evidence/project-criteria.json', jb(criteria))
    plan('evidence/remote-acceptance.json', plain(BASE / 'ci/acceptance.json'))
    acceptance = {
        'schema':'ygo-release-acceptance/v1', 'pass':True, 'revision':cfg['revision'],
        'candidateCommit':cfg['sourceCommit'], 'sourceBranch':cfg['sourceBranch'],
        'buildId':BUILD, 'htmlSha256':HTML_SHA, 'bytes':cfg['bytes'],
        'acceptedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'validatedRemoteGroups':138, 'runnerCommandGroups':136, 'retainedR35CommandGroups':134,
        'newCommandGroups':2, 'remoteRunUrl':cfg['runUrl'],
        'fullRawRemoteReportDownloaded':False, 'upstreamRawReportHashRecomputed':False,
        'remoteRawReportSha256Announced':compact['rawReportSha256'],
        'nativeThreeEngineStartupsVerified':True, 'directFileAllThreeVerifiedInThisRevision':True,
        'compatibilityDiagnosticRun':diag['runId'], 'feedPublicationVerified':True,
        'feedCommit':feed['feedCommit'], 'liveProgramDownloadRequiredAndVerified':True,
        'liveProgramDownloadChecks':8, 'programDownloadBaselineRevision':'2026.12-stable.35',
        'programDownloadReloadScope':'THREE_EXISTING_LISTS_PERSISTED_ALL_TEN_POLICY_STATES_COMPARED_INCLUDING_ABSENT_LISTS',
        'programDownloadPolicyStatesCompared':10,
        'requiredBaselineRestrictionLists':sorted(REQUIRED_BASELINE_LISTS),
        'absentBaselineRestrictionListsPreserved':True,
        'targetDownloadedButNotExecutedInBaseline':True, 'targetColdReloadVerifiedSeparately':True,
        'embeddedRestrictionIdentitySeedingFixed':True, 'visualReference':'Alpha1285',
        'visualReferenceSha256':REFERENCE_SHA, 'visualChecks':len(visual['checks']), 'embeddedSeedModelChecks':9,
        'toolsAvailableOnDemand':True, 'verifiedPhysicalReplaysOnly':True,
        'failedInitialR36CiPreserved':True, 'failedInitialR36CiRun':FAILED_RUN,
        'failedInitialR36CiSource':FAILED_SOURCE, 'failedInitialR36CiGroups':old_ci['compactCiResult']['failed'],
        'liveTechnicalDataProvidersChecked':True, 'liveTechnicalDataAndDeckReloadVerified':True,
        'liveObservedCatalogueCardCount':live['statusAfter']['catalogue']['cardCount'],
        'registeredIds':57, 'cardActionAssociations':126, 'priorityAdapters':53, 'includedExamples':35,
        'provisionalCompetitiveScore':True, 'verifiedCriteria':29, 'totalCriteria':32,
        'pendingCriteria':['C29','C30','C31'], 'newlyClosedCriteria':[], 'unweightedClosedRatio':0.90625,
        'wholeGameCoveragePercent':None, 'remainingEffortPercent':None,
        'manualActualUsePerformed':False, 'physicalDevicesTested':False, 'assistiveTechnologyTested':False,
        'manualCsvTasks':27, 'manualOverviewTasks':16, 'mirrorjadeDepartureActivationImplemented':False,
        'fullTestStepBudgetMinutes':85, 'perTestBudgetsAssertionsAndNativeGatesRetained':True,
        'previousAcceptedRelease':'history/revision35-accepted/evidence/release-acceptance.json'}
    plan('evidence/release-acceptance.json', jb(acceptance))
    plan('evidence/revision36/release-status.json', jb(acceptance))
    html_url = 'https://github.com/socramgns/MODERN/raw/' + cfg['sourceCommit'] + '/Analizador_YuGiOh.html?download=1'
    body = f'''Entrega **{cfg['revision']}**: [HTML único sin comprimir]({html_url}). Fuente `{cfg['sourceCommit']}`; build `{BUILD}`; SHA-256 `{HTML_SHA}`; {cfg['bytes']:,} bytes.

La distribución visual vuelve a la referencia Alpha1285: se conservan sus posiciones y nueve botones principales de formato. Las herramientas añadidas y TCG Traditional se abren desde ⚙; Escape cierra las opciones y devuelve el foco y la posición. La escala T0–T3.5 mantiene una indicación visible de puntuación provisional. Las pruebas conservan también las limitaciones de la disposición original en pantallas estrechas.

Las reproducciones muestran sólo jugadas actuales verificadas por el motor, con pasos, pausa, campos finales, cartas físicas, Campo y zonas Extra. Los costes y la traza completa siguen disponibles. Cambiar mano, objetivo, política, semilla, muestra, formato o contexto elimina los videos anteriores. Las listas embebidas TCG/Traditional/OCG se siembran desde el catálogo inmutable al terminar el arranque; sus identidades no dependen del orden de hidratación de la interfaz. Las listas declaradas y guardadas conservan sus IDs.

El [CI del commit exacto]({cfg['runUrl']}) supera **138/138 grupos**: conserva los 134 comandos de R35, añade dos y mantiene sintaxis e integridad y los presupuestos anteriores. El [diagnóstico]({diag['runUrl']}) supera 14 controles en cada uno de Chromium, Firefox y WebKit, incluida la apertura del HTML local. La restauración visual y las interacciones tienen {len(visual['checks'])} comprobaciones del HTML y la siembra tiene nueve casos de modelo. Se verifican una compilación aislada, los bytes publicados y la descarga real R35→R36 con ocho controles. El informe remoto completo no se descargó.

La primera CI R36, fuente `{FAILED_SOURCE}` y ejecución `{FAILED_RUN}`, falló en seis grupos y se conserva como evidencia fallida. Cuatro fallos se reprodujeron por selección de paneles anidados o herramientas cerradas; el flujo de archivo local también necesitaba abrir las opciones. La comparación visual usa ahora el original en el mismo navegador y viewport, conservando la tolerancia de un píxel. El fallo visual remoto inicial no tuvo diagnóstico específico: no se atribuye una causa de fuentes demostrada. Las comprobaciones anteriores y sus reintentos mantienen sus identidades originales.

La descarga se comprueba desde el HTML R35 con sus listas existentes TCG, Traditional y OCG guardadas por su API pública: se conserva el estado de las diez políticas, incluidas las listas ausentes, además de la baraja y el catálogo tras descargar y recargar. La comparación mantiene los valores nulos sin filtrarlos ni fabricar listas. El R36 descargado se guarda y comprueba, sin ejecutarse dentro del R35. El arranque R36 sin listas preinstaladas y su recarga se prueban por separado. El defecto histórico de R33/R35 y sus intentos fallidos no se borran ni se atribuyen retroactivamente a esta corrección.

Siguen verificados **29 de 32 criterios** de un alcance registrado. Este cociente no mide porcentaje global, tiempo, esfuerzo ni cobertura de todas las cartas. C29 requiere inventarios oficiales fechados, mapas CID/passcode/impresión y región/plataforma, Skills, desbloqueos, Legend y contextos históricos. C30 necesita uso real de tecnología de asistencia y C31 equipos físicos identificados; sus tres flujos, 27 tareas CSV y 16 indicaciones siguen NOT_RUN. La puntuación competitiva sigue **provisional**, según la decisión del usuario, con importador de resultados reales preparado.

El HTML incorpora 21.986 registros técnicos; la comprobación con proveedores reales observó {live['statusAfter']['catalogue']['cardCount']:,} y refrescó catálogo, TCG, OCG y GOAT, conservando datos y baraja tras recargar. Traditional se deriva de TCG. La cobertura causal continúa en seis familias TCG parciales, 57 IDs explícitos, 126 asociaciones carta/acción, 53 adaptadores de prioridad y 35 ejemplos. Spark, Spirit, Blackout, Droll, sus costes, límites, búsqueda y replay se conservan. El disparo de salida de Mirrorjade admite declinación explícita; su activación posterior sigue pendiente. Los dossiers guardan evidencia declarada y dudas, sin autenticar fuentes ni instalar un pool oficial.

Persisten 98 identidades heredadas inciertas y tres registros con estadísticas desconocidas, con posible solapamiento. La búsqueda acotada no demuestra enumeración ni optimalidad global; actualizar textos no implementa efectos. Las actualizaciones requieren el HTML abierto, red y almacenamiento. Una actualización del programa descarga otro HTML verificado que el usuario guarda y abre; no instala silenciosamente el programa. La comprobación HTTP no certifica todos los orígenes file, equipos físicos ni lectores.
'''
    for name, title, links in [
        ('README.md','Analizador de barajas Yu-Gi-Oh','[Estado](docs/ESTADO_PROYECTO.md) · [Cambios](docs/CAMBIOS_REVISION36.md) · [Desarrollo](docs/DESARROLLO.md) · [Evidencia](evidence/README.md)'),
        ('docs/ESTADO_PROYECTO.md','Estado del proyecto','[Índice R36](../evidence/revision36/index.json) · [Cambios](CAMBIOS_REVISION36.md)'),
        ('docs/DESARROLLO.md','Desarrollo y validación','Compilar: `python3 tools/build.py`. Verificar: `python3 tests/run_all.py --no-build`. Son 136 comandos más sintaxis e integridad. El HTML final no requiere módulos auxiliares.'),
        ('evidence/README.md','Evidencia de la entrega','[Índice R36](revision36/index.json) · [Aceptación](release-acceptance.json) · [Criterios](project-criteria.json). Los siete documentos R35 están archivados byte por byte en `history/revision35-accepted`.')]:
        plan(name, ('# ' + title + '\n\n' + body + '\n' + links + '\n').encode())
    plan('CAMBIOS.md', ('# Cambios · revisión 36\n\n' + body + '\n---\n\n## Historial conservado\n\n').encode() + plain(ROOT / 'CAMBIOS.md'))
    plan('docs/CAMBIOS_REVISION36.md', ('# Interfaz Alpha1285, videos verificados y siembra estable · R36\n\n' + body).encode())

    # Recheck immutable inputs and every collision before the first write.
    require(plain(BASE / 'source.json') == cfg_raw, 'Configuration changed during planning')
    for name, digest in gate_hashes.items():
        require(sha(plain(BASE / name)) == digest, 'Gate changed during planning')
    require(not git('status', '--porcelain=v1', '--untracked-files=all'), 'Worktree changed during planning')
    for name, data in outputs.items():
        target = ROOT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if name in ALLOWED_DOCS:
            require(not target.is_symlink(), 'Documentation symlink refused')
            target.write_bytes(data)
        else:
            with target.open('xb') as handle:
                handle.write(data)
    require(all(fingerprint(ROOT / name) == digest for name, digest in protected.items()),
            'Protected tracked source changed')
    require(plain(proof_path) == proof_raw, 'Candidate source proof changed')
    require(plain(ROOT / 'Analizador_YuGiOh.html') == html, 'HTML changed')
    entries = []
    evidence = ROOT / 'evidence/revision36'
    for path in sorted(evidence.rglob('*')):
        if path.is_file() and path != evidence / 'index.json':
            require(not path.is_symlink(), 'Evidence symlink refused')
            data = plain(path)
            entries.append({'path':str(path.relative_to(ROOT)), 'bytes':len(data), 'sha256':sha(data)})
    index = {'schema':'ygo-release-evidence-index/v1', 'revision':cfg['revision'],
             'sourceCommit':cfg['sourceCommit'], 'buildId':BUILD, 'htmlSha256':HTML_SHA,
             'files':entries, 'manualActualUsePerformed':False, 'criteriaClosed':[]}
    index_raw = jb(index)
    with (evidence / 'index.json').open('xb') as handle:
        handle.write(index_raw)
    written = sorted(outputs) + ['evidence/revision36/index.json']
    receipt = {'schema':'ygo-r36-documentation-finalized/v1', 'pass':True,
               'sourceCommit':cfg['sourceCommit'], 'buildId':BUILD, 'htmlSha256':HTML_SHA,
               'revision':cfg['revision'], 'bytes':cfg['bytes'], 'indexFiles':len(entries),
               'indexSha256':sha(index_raw), 'gateHashes':gate_hashes,
               'helperSha256':sha(plain(Path(__file__))), 'sourceProtectedUnchanged':True,
               'verifiedCriteria':29, 'totalCriteria':32, 'pendingCriteria':['C29','C30','C31'],
               'manualCsvTasks':27, 'manualOverviewTasks':16, 'manualActualUsePerformed':False,
               'writtenFiles':written, 'physicalDevicesTested':False, 'assistiveTechnologyTested':False}
    with (BASE / 'documentation-finalized.json').open('xb') as handle:
        handle.write(jb(receipt))
    print(json.dumps({'pass':True, 'sourceCommit':cfg['sourceCommit'], 'indexFiles':len(entries)}), flush=True)


if __name__ == '__main__':
    main()
