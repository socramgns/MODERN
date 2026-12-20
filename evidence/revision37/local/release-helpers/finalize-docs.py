#!/usr/bin/env python3
"""Write accepted R37 documentation only after seven bound release gates pass."""
from pathlib import Path
import copy
import json
import shutil
import subprocess

import release_common as C

ROOT, BASE = C.ROOT, C.BASE

def put(name, value):
    path = ROOT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    data = C.json_bytes(value) if isinstance(value, (dict, list)) else value.encode()
    path.write_bytes(data)
    path.chmod(0o644)

def retain(source, name):
    target = ROOT / name
    C.absent(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(C.plain(source))
    target.chmod(0o644)

def main():
    C.absent(BASE/'documentation-finalized.json')
    cfg_raw = C.plain(BASE/'source.json')
    cfg = json.loads(cfg_raw)
    C.validate_cfg(cfg)
    C.check_source(cfg, cfg['sourceCommit'])
    reports, gate_raw, _ = C.check_gates(cfg)
    C.check_reviews(cfg)
    metrics = C.read(BASE/'metrics.json')
    C.require(metrics.get('buildId') == cfg['buildId'] and metrics.get('htmlSha256') == cfg['htmlSha256'],
              'Runtime inventory is not bound to candidate bytes')
    node = C.read(BASE/'mirrorjade-source-results.json')
    gui = C.read(BASE/'mirrorjade-browser-results.json')
    reference = C.read(BASE/'reference-view.json')
    albaz_gui = C.read(BASE/'albaz-browser-results.json')
    for report, label in [(node,'Mirrorjade source'), (gui,'Mirrorjade browser'), (reference,'Reference view'), (albaz_gui,'Albaz compiled integration')]:
        C.require(report.get('pass') is True, label+' did not pass')
        checks = report.get('checks', report.get('tests', []))
        C.require(checks and all(row.get('pass') is True for row in checks), label+' contains failed cases')
    for report in [gui, reference, albaz_gui]:
        C.require(report.get('buildId') == cfg['buildId'] and report.get('htmlSha256') == cfg['htmlSha256'],
                  'HTML test binding differs')
    protected = {p:C.git('show',cfg['sourceCommit']+':'+p) for p in
        [os_name.decode() for os_name in C.git('ls-tree','-r','--name-only','-z',cfg['sourceCommit']).split(b'\0') if os_name]
        if p == 'manifest.json' or p == 'Analizador_YuGiOh.html'
        or p == 'updates/app-version.json' or p.startswith(('src/','tools/','tests/','.github/'))}
    # Preserve complete raw receipts separately from concise current documents.
    destinations = {
        'ci/acceptance.json':'remote-ci/acceptance.json',
        'diagnostic/acceptance.json':'compatibility/acceptance.json',
        'live-technical-data.json':'live-upstream/receipt.json',
        'frozen-source-review.json':'verification-source/frozen-source-review.json',
        'reproducible-build.json':'verification-source/reproducible-build.json',
        'release/published-feed/receipt.json':'published-feed/receipt.json',
        'release/published-feed/app-version.json':'published-feed/app-version.json',
        'release/live-program-download/receipt.json':'live-program-download/receipt.json',
        'source.json':'verification-source/source.json',
        'diagnostic-source.json':'compatibility/source.json',
        'metrics.json':'local/metrics.json',
        'mirrorjade-source-results.json':'local/mirrorjade-source-results.json',
        'mirrorjade-browser-results.json':'local/mirrorjade-browser-results.json',
        'albaz-browser-results.json':'local/albaz-browser-results.json',
        'local-preparation.json':'local/local-preparation.json',
        'priority-startup-probe.json':'local/priority-startup-probe.json',
        'reference-view.json':'local/reference-view.json',
    }
    for source, target in destinations.items():
        retain(BASE/source, 'evidence/revision37/'+target)
    for name in ['freeze-and-rebuild.py','finalize-docs.py','release_common.py','finish-release.py',
                 'backup-project.py','observe-ci.py','observe-diagnostic.py','live-data.py',
                 'finalizer-preparation-review.json','finish-backup-preparation-review.json',
                 'prior-backup-guards.json']:
        retain(BASE/name, 'evidence/revision37/local/release-helpers/'+name)
    for name in ['mirrorjade-source.log','mirrorjade-browser.log','reference-view.log','build.log',
                 'reproducible-build.log','ci-observer.log','diagnostic-observer.log','live-data.log']:
        if (BASE/name).is_file():
            retain(BASE/name, 'evidence/revision37/local/logs/'+name)
    for path in sorted((BASE/'regressions').glob('*')):
        if path.is_file() and path.suffix in ['.json','.log']:
            retain(path, 'evidence/revision37/local/regressions/'+path.name)
    for path in sorted((BASE/'history').rglob('*')):
        if path.is_file() and path.suffix in ['.json','.log']:
            retain(path, 'evidence/revision37/local/history/'+str(path.relative_to(BASE/'history')))
    # Manual reports remain templates, never inferred from automation.
    manual = C.read(ROOT/'evidence/revision36/manual/C30-C31-NOT_RUN.json')
    manual.update(buildId=cfg['buildId'], htmlSha256=cfg['htmlSha256'])
    C.require(manual['testedAt'] is None and manual['performedByReporter'] is False
              and all(f['result']=='NOT_RUN' for f in manual['flows']), 'Manual status must remain truthful')
    put('evidence/revision37/manual/C30-C31-NOT_RUN.json',manual)
    retain(ROOT/'evidence/revision36/manual/registro-anuncios-NOT_RUN.csv',
           'evidence/revision37/manual/registro-anuncios-NOT_RUN.csv')
    binding = {k:cfg[k] for k in ['revision','sourceCommit','sourceBranch','buildId','htmlSha256','bytes']}
    ci, diag = reports[C.GATES[0]], reports[C.GATES[1]]
    feed, download = reports[C.GATES[5]], reports[C.GATES[6]]
    accepted = {'schema':'ygo-release-acceptance/v1','pass':True,**binding,
        'candidateCommit':cfg['sourceCommit'],'acceptedAt':C.now(),
        'validatedRemoteGroups':141,'runnerCommandGroups':139,'retainedR36CommandGroups':136,
        'newCommandGroups':3,'remoteRunUrl':cfg['runUrl'],
        'fullRawRemoteReportDownloaded':False,'upstreamRawReportHashRecomputed':False,
        'nativeThreeEngineStartupsVerified':True,'directFileAllThreeVerifiedInThisRevision':True,
        'compatibilityDiagnosticRun':diag.get('runId'),'feedPublicationVerified':True,
        'feedCommit':feed['feedCommit'],'liveProgramDownloadRequiredAndVerified':True,
        'liveProgramDownloadChecks':8,'programDownloadBaselineRevision':'2026.12-stable.36',
        'programDownloadPolicyStatesCompared':10,'requiredBaselineRestrictionLists':['tcg','tcgTraditional','ocg'],
        'absentBaselineRestrictionListsPreserved':True,'targetDownloadedButNotExecutedInBaseline':True,
        'visualReference':'Alpha1285','visualChecks':len(reference['checks']),
        'mirrorjadeSourceChecks':len(node['tests']),'mirrorjadeBrowserChecks':len(gui['checks']),'albazBrowserChecks':len(albaz_gui['checks']),
        'nativeReportRoundtripVerified':True,'nativeReportExport':albaz_gui['nativeExport'],
        'albazColdStartRegistrationVerified':True,'withdrawnR37CandidateSource':'ff9fc41d86040b7f59f3bb166f42c1a92d184eea',
        'withdrawnR37Run':49970501820,'withdrawnR37PublisherStepsExecuted':0,
        'withdrawnInventoryCandidateSource':C.WITHDRAWN_INVENTORY_SOURCE,
        'withdrawnInventoryCandidateRun':C.WITHDRAWN_INVENTORY_RUN,
        'withdrawnInventoryCandidatePass':False,'withdrawnInventoryPublisherStepsExecuted':0,
        'withdrawnInventoryCandidateGroups':141,'withdrawnInventoryCandidatePassedGroups':134,
        'withdrawnInventoryCandidateFailedGroups':list(C.WITHDRAWN_INVENTORY_FAILED_GROUPS),
        'responseInventoryRegistrationGuardVerified':True,
        'legacyMechabaNonFieldPackets':15,'installedMirrorjadeNonFieldPackets':1,
        'reviewedLegacyBrowserInventoryAssertionsUpdated':['tests/expanded_examples_browser.py','tests/release12_browser.py'],
        'mirrorjadeDepartureActivationImplemented':True,'mirrorjadeDepartureUseLimit':None,
        'registeredIds':metrics['registeredIds'],'cardActionAssociations':metrics['cardActionAssociations'],
        'priorityAdapters':metrics['priorityAdapters'],'includedExamples':metrics['includedExamples'],
        'provisionalCompetitiveScore':True,'verifiedCriteria':29,'totalCriteria':32,
        'pendingCriteria':['C29','C30','C31'],'newlyClosedCriteria':[],
        'wholeGameCoveragePercent':None,'remainingEffortPercent':None,
        'manualActualUsePerformed':False,'physicalDevicesTested':False,'assistiveTechnologyTested':False,
        'manualCsvTasks':27,'manualOverviewTasks':16,
        'sourceIdentityResolved':0,'legacyMigrationsApplied':0,'unknownStatsWithinUnmatchedIds':True,
        'previousAcceptedRelease':{'revision':'2026.12-stable.36','sourceCommit':C.PREVIOUS_SOURCE,
            'documentationCommit':C.PREVIOUS_HEAD,'htmlSha256':C.PREVIOUS_SHA}}
    put('evidence/release-acceptance.json',accepted)
    put('evidence/remote-acceptance.json',ci)
    put('evidence/revision37/release-status.json',accepted)
    criteria = C.read(ROOT/'evidence/project-criteria.json')
    criteria.update(revision=cfg['revision'],buildId=cfg['buildId'],htmlSha256=cfg['htmlSha256'],
        acceptedCandidateCommit=cfg['sourceCommit'],verifiedCriteria=29,totalCriteria=32,
        pendingCriteria=['C29','C30','C31'],newlyVerifiedCriteria=[],wholeGameCoveragePercent=None,
        remainingEffortPercent=None)
    historical = copy.deepcopy(criteria.get('globalEngineeringEstimate'))
    criteria['historicalEngineeringEstimateR29'] = historical
    criteria['globalEngineeringEstimate'] = {'estimatePercent':None,'exactMeasurement':False,
        'measuredEffortOrTime':False,'reason':'No weighted global scope or effort measurement exists; historical R29 estimate is not a current metric.'}
    criteria['reviewedR37Scope'] = {'mirrorjadeOptionalDeparture':True,'albazPriorityAdapter':True,
        'validatedReplayPrefixContinuation':True,'newlyClosedCriteria':[],
        'dataIdentityMigrations':0,'physicalDevicesTested':False,'assistiveTechnologyTested':False}
    put('evidence/project-criteria.json',criteria)
    link = 'https://github.com/socramgns/MODERN/raw/'+cfg['sourceCommit']+'/Analizador_YuGiOh.html?download=1'
    headline = (f"Entrega **{cfg['revision']}**: [HTML único sin comprimir]({link}). "
        f"Fuente `{cfg['sourceCommit']}`; build `{cfg['buildId']}`; SHA-256 `{cfg['htmlSha256']}`; {cfg['bytes']:,} bytes.")
    behavior = ("Mirrorjade ofrece activar o declinar su efecto opcional después de terminar la cadena que causó una salida física admitida. "
        "Exige que haya sido Invocado por Fusión en el campo de su propietario y llegue al Cementerio o destierro boca arriba. "
        "La activación admite las respuestas revisadas, sin devolver costes ni usos. Si resuelve, programa la destrucción de los monstruos rivales "
        "actuales en la End Phase de ese turno; esa destrucción no inicia otra cadena. No se inventa un límite por turno para este efecto. "
        "Se conserva la programación histórica de la ruta atómica de destierro, sin duplicarla.")
    limits = ("El motor conserva seis familias TCG parciales y procedimientos finitos; no simula todos los efectos del catálogo. "
        f"El inventario registra {metrics['registeredIds']} IDs explícitos, {metrics['cardActionAssociations']} asociaciones carta/acción, "
        f"{metrics['priorityAdapters']} adaptadores de prioridad y {metrics['includedExamples']} ejemplos. "
        "El catálogo incorporado conserva 21.986 registros, 21.888 cotejados técnicamente y 98 identidades heredadas pendientes; "
        "las tres estadísticas desconocidas pertenecen a esas 98 identidades. Las nuevas fuentes por CID no autorizan transferir valores a otro passcode.")
    checks = (f"El [CI exacto]({cfg['runUrl']}) supera **141/141 grupos**, conservando los 136 comandos de R36 y añadiendo tres, además de sintaxis e integridad. "
        f"Las nuevas pruebas tienen {len(node['tests'])} casos de modelo y {len(gui['checks'])} comprobaciones de Mirrorjade en el HTML y {len(albaz_gui['checks'])} de la integración de Albaz. "
        f"La referencia visual conserva {len(reference['checks'])} comprobaciones. El diagnóstico comprueba 14 casos en cada uno de Chromium, Firefox y WebKit "
        "y la apertura local en los tres. También se verifican el build aislado, proveedores reales, los bytes publicados y ocho controles de descarga R36→R37. "
        "El informe remoto completo no se descargó; su hash anunciado no se recomputó.")
    pending = ("Hay **29 de 32 criterios** de alcance registrados verificados; ese recuento no mide porcentaje global, esfuerzo, tiempo ni cobertura de todo el juego. "
        "C29 sigue pendiente por inventarios oficiales fechados y mapas de identidad, impresión, región, plataforma, Skills, desbloqueos, Legend y contextos históricos. "
        "C30 requiere uso real de tecnología de asistencia y C31 pruebas en equipos físicos identificados. Sus tres flujos, 27 tareas CSV y 16 indicaciones siguen NOT_RUN. "
        "La puntuación competitiva permanece **provisional** por decisión del usuario; el importador de resultados reales está preparado.")
    updates = ("Las actualizaciones de datos requieren el HTML abierto, la opción activada, red y almacenamiento. "
        "Catálogo usa un TTL de 24 horas y listas/versión de seis horas; Traditional se deriva de TCG y se consultan TCG, OCG y GOAT. "
        "Actualizar datos o textos no implementa efectos. Una actualización del programa descarga otro HTML verificado que el usuario guarda y abre. "
        "La búsqueda acotada y sus continuaciones con prefijo validado no prueban enumeración ni optimalidad global. "
        "Las comprobaciones automatizadas no certifican todos los orígenes file, lectores ni equipos físicos.")
    visual = ("Se conserva la distribución Alpha1285 y la posición de sus objetos visuales: nueve botones principales de formato; "
        "herramientas adicionales y Traditional en ⚙. Sólo se muestran reproducciones actuales verificadas por el motor. "
        "La escala T0–T3.5 sigue visible como provisional. Spark, Spirit, Blackout y Droll conservan sus costes, límites, búsqueda y replay.")
    put('README.md','# Analizador de barajas Yu-Gi-Oh\n\n'+headline+'\n\n'+visual+'\n\n'+behavior+'\n\n'+checks+'\n\n'+limits+'\n\n'+pending+'\n\n'+updates+
        '\n\n[Estado](docs/ESTADO_PROYECTO.md) · [Cambios R37](docs/CAMBIOS_REVISION37.md) · [Alcance](docs/ALCANCE_COMBOS.md) · [Datos R37](docs/REVISION_DATOS_FORMATOS_R37.md) · [Evidencia](evidence/README.md)\n')
    put('docs/ESTADO_PROYECTO.md','# Estado del proyecto · R37\n\n'+headline+'\n\n'+behavior+'\n\n'+visual+'\n\n'+checks+'\n\n'+limits+'\n\n'+pending+'\n\n'+updates+
        '\n\nLa evidencia nueva de formatos contiene diez respuestas HTTP 200 (siete HTML y tres imágenes), tres CIDs con estadísticas y un dossier de cinco candidatos SBTK. Las propuestas permanecen separadas: cero selecciones automáticas, migraciones o pools oficiales instalados. Los bytes, recibos y citas se conservan para revisión. Las FAQ japonesas oficiales de Mirrorjade se documentan como referencias OCG; no certifican todas las reglas TCG.\n\nLa entrega anterior y sus intentos fallidos conservan sus identidades en el historial. [Documentos R36 archivados](../evidence/history/revision36-accepted/archive-manifest.json) · [Índice R37](../evidence/revision37/index.json).\n')
    put('docs/DESARROLLO.md','# Desarrollo y validación\n\n'+headline+'\n\n'+checks+
        '\n\nCompilar: `python3 tools/build.py`. Verificar: `python3 tests/run_all.py --no-build`. Son 139 comandos más sintaxis e integridad; se conservan los presupuestos de los 136 grupos previos. Los dos nuevos grupos de navegador disponen de 1200 y 900 segundos; el paso integral dispone de 105 minutos y el job de 120, sin cambiar sus comprobaciones. El HTML de entrega funciona sin instalar dependencias.\n\n'+updates+
        '\n\n`mirrorjade-departure.js` se carga después de `trigger-order.js` y antes de Albaz/Blackout. La continuación de búsqueda admite un `replayPrefix` explícito que debe reproducirse y terminar exactamente en el estado inicial suministrado. No modifica los consumidores anteriores ni convierte campos declarados en invocaciones presenciadas.\n')
    put('docs/CAMBIOS_REVISION37.md','# Cambios R37\n\n'+headline+'\n\n'+behavior+
        '\n\nLa primera candidata R37 (`ff9fc41d86040b7f59f3bb166f42c1a92d184eea`) fue retirada al detectar que el arranque omitía el adaptador de Albaz. La CI `49970501820` se canceló con cero pasos del publicador. Sus 23 controles Mirrorjade y el diagnóstico anterior pertenecen a esos bytes y no acreditan la integración de Albaz. La corrección registra el adaptador de forma idempotente tras cargar catálogo y orden de disparos; la capacidad refleja el registro real. La nueva prueba del HTML verifica esa carga y una Fusión real con Mirrorjade rival. [Intento preservado](../evidence/revision37/history/source-attempt1/index.json).\n\nLa segunda candidata R37 (`380b73eb9b1557324e0f86cbc1de28f12837fb4a`) terminó la CI `50552371417` con 134 de 141 grupos aprobados y siete fallidos. El publicador se omitió con cero pasos y no se promovió esa entrega. Cinco pruebas aisladas anunciaban Mirrorjade sin tener instalado su módulo; dos comprobaciones del HTML completo todavía exigían el inventario anterior. La corrección anuncia el paquete opcional tras su registro real, conserva los quince contratos previos y comprueba por separado Mirrorjade (`44146295`, zonas `gy` y `banished`, restricción `NONE`). Los informes de aquella candidata se conservan con sus hashes y no se atribuyen a esta aceptación. [Intento fallido preservado](../evidence/revision37/history/source-attempt2/index.json) · [Corrección del inventario](CORRECCION_INVENTARIO_R37.md).\n\nAlbaz incorpora un adaptador finito de prioridad para el jugador 0: paga el descarte y consume su uso al activar, elige materiales legales al resolver y permite que el propietario de un Mirrorjade rival usado como material decida su disparo posterior. Las salidas no revisadas siguen fuera del perfil. La búsqueda puede continuar desde una historia ejecutada mediante un prefijo validado y devuelve testigos completos.\n\n'+visual+'\n\n'+checks+'\n\n'+pending+'\n\n[Investigación de datos R37](REVISION_DATOS_FORMATOS_R37.md) · [Fuentes Mirrorjade](../evidence/revision37/references/mirrorjade/README.md).\n')
    changelog = (ROOT/'CAMBIOS.md').read_text()
    put('CAMBIOS.md','# R37 · '+cfg['revision']+'\n\nMirrorjade: salida opcional tras cadena, respuestas y destrucción diferida; Albaz con prioridad y continuación de búsqueda con historial validado. Visual Alpha1285 y puntuación provisional conservados. [Detalle](docs/CAMBIOS_REVISION37.md).\n\n'+changelog)
    scope = (ROOT/'docs/ALCANCE_COMBOS.md').read_text()
    start = scope.index('Se conserva la distribución visual')
    scope = '# Alcance del motor de combos y los datos\n\n'+headline+'\n\n'+scope[start:]
    scope = scope.replace('Cobertura causal aceptada en R36','Cobertura causal aceptada en R37')
    scope = scope.replace('126 asociaciones carta/acción',str(metrics['cardActionAssociations'])+' asociaciones carta/acción').replace('53 adaptadores de prioridad',str(metrics['priorityAdapters'])+' adaptadores de prioridad')
    scope = scope.replace('Son los conteos registrados en el recibo R36','Son los conteos registrados en el recibo R37')
    paragraphs = []
    for paragraph in scope.split('\n\n'):
        if paragraph.startswith('En **R36**'):
            paragraphs.append(behavior)
        elif paragraph.startswith('El [recibo de CI R36]'):
            paragraphs.append(checks)
        elif paragraph.startswith('[Estado del proyecto]'):
            paragraphs.append('[Estado del proyecto](ESTADO_PROYECTO.md) · [Cambios R37](CAMBIOS_REVISION37.md) · [Índice R37](../evidence/revision37/index.json) · [Evidencia](../evidence/README.md).')
        else:
            paragraphs.append(paragraph.replace('[registro R36](../evidence/revision36/manual/', '[registro R37](../evidence/revision37/manual/'))
    scope = '\n\n'.join(paragraphs)
    put('docs/ALCANCE_COMBOS.md',scope)
    put('evidence/README.md','# Evidencia de la entrega R37\n\n'+headline+'\n\n'+checks+'\n\n'+pending+
        '\n\n[Índice con SHA-256 y tamaño de cada archivo R37](revision37/index.json) · [Aceptación](release-acceptance.json) · [CI observado](remote-acceptance.json) · [Fuentes Mirrorjade](revision37/references/mirrorjade/README.md) · [Investigación de datos](revision37/research/README.md) · [R36 preservada](history/revision36-accepted/archive-manifest.json). La integridad de bytes no autentica por sí sola una fuente ni certifica disponibilidad actual.\n')
    for name, data in protected.items():
        C.require(C.plain(ROOT/name) == data, 'Finalizer modified protected file: '+name)
    C.require(C.plain(BASE/'source.json') == cfg_raw, 'Source config changed during finalization')
    rows = []
    for path in sorted((ROOT/'evidence/revision37').rglob('*')):
        C.require(not path.is_symlink(), 'Evidence symlink refused')
        if path.is_file():
            data = C.plain(path)
            rows.append({'path':str(path.relative_to(ROOT)),'bytes':len(data),'sha256':C.sha(data)})
    index = {'schema':'ygo-r37-evidence-index/v1',**binding,'pass':True,'files':rows,
        'fullRemoteReportDownloaded':False,'physicalDevicesTested':False,'assistiveTechnologyTested':False}
    C.absent(ROOT/'evidence/revision37/index.json')
    put('evidence/revision37/index.json',index)
    C.verify_index(cfg)
    C.new_json(BASE/'documentation-finalized.json',{'schema':'ygo-r37-documentation-finalization/v1',
        **binding,'pass':True,'sourceProtectedUnchanged':True,'verifiedCriteria':29,'totalCriteria':32,
        'pendingCriteria':['C29','C30','C31'],'gateHashes':{n:C.sha(d) for n,d in gate_raw.items()},
        'indexSha256':C.sha(C.plain(ROOT/'evidence/revision37/index.json')),'finalizedAt':C.now()})
    print(json.dumps({'pass':True,'evidenceFiles':len(rows),'sourceProtectedUnchanged':True}))

if __name__ == '__main__':
    main()
