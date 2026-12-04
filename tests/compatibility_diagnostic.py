#!/usr/bin/env python3
"""Publish a bounded compatibility diagnostic through the check annotation API.

This reader does not execute or alter the compatibility test. Its reporting
step runs after that test even on failure; neither failure becomes a pass.
It reads only the test/build reports and the two public Actions identifiers.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import math
import os
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
MAX_INPUT_BYTES = 8 * 1024 * 1024
MAX_JSON_CHARACTERS = 50000
MAX_ANNOTATION_CHARACTERS = 60000
URL = re.compile(r'(?:https?|file)://[^\s\"\'<>]+', re.I)
SENSITIVE_KEY = re.compile(r'authorization|cookie|credential|password|secret|token', re.I)


def text(value, maximum=3000):
    cleaned = URL.sub('[URL]', str(value))
    return cleaned if len(cleaned) <= maximum else cleaned[:max(0, maximum - len('[TRUNCATED]'))] + '[TRUNCATED]'


def clean(value, depth=0):
    if depth > 10:
        return '[DEPTH_TRUNCATED]'
    if isinstance(value, str):
        return text(value)
    if type(value) is float and not math.isfinite(value):
        return '[NONFINITE_NUMBER]'
    if value is None or type(value) in [bool, int, float]:
        return value
    if isinstance(value, list):
        return [clean(item, depth + 1) for item in value[:20]]
    if isinstance(value, dict):
        return {str(key): clean(item, depth + 1) for key, item in list(value.items())[:40]
                if not SENSITIVE_KEY.search(str(key))}
    return text(value)


def read_report(path):
    try:
        if not path.is_file() or path.is_symlink():
            return None, {'status': 'MISSING'}
        if path.stat().st_size > MAX_INPUT_BYTES:
            return None, {'status': 'OVERSIZE'}
        raw = path.read_bytes()
        return json.loads(raw), {'status': 'READ', 'bytes': len(raw),
                                 'sha256': hashlib.sha256(raw).hexdigest()}
    except (OSError, ValueError, UnicodeError):
        return None, {'status': 'INVALID_OR_UNREADABLE'}


def detail(value):
    # A single failed check can contain a large model or boot structure.
    # Retain a sanitized bounded serialization rather than an unbounded tree.
    rendered = json.dumps(clean(value), ensure_ascii=True, separators=(',', ':'), allow_nan=False)
    return rendered if len(rendered) <= 3000 else rendered[:3000 - len('[TRUNCATED]')] + '[TRUNCATED]'


def browser_record(value):
    if not isinstance(value, dict):
        return {'status': 'INVALID_BROWSER_RECORD', 'pass': False}
    rows = value.get('tests') if isinstance(value.get('tests'), list) else []
    failed = [row for row in rows if isinstance(row, dict) and row.get('pass') is not True]
    names = [str(row.get('name', 'UNNAMED_TEST')) for row in failed[:20]]
    details = value.get('details') if isinstance(value.get('details'), dict) else {}
    record = {'engine': text(value.get('engine'), 100), 'status': text(value.get('status'), 100),
              'pass': value.get('pass') if type(value.get('pass')) is bool else None,
              'tests': len(rows), 'passedTests': sum(row.get('pass') is True for row in rows if isinstance(row, dict)),
              'failedTests': [text(name, 160) for name in names], 'failedTestCount': len(failed)}
    if 'error' in value:
        record['error'] = text(value['error'])
    if names:
        record['failedDetails'] = {text(name, 160): detail(details[name]) for name in names if name in details}
    if isinstance(value.get('fileNavigation'), dict):
        original = value['fileNavigation']
        record['fileNavigation'] = {'status': text(original.get('status'), 100),
                                    'verified': original.get('verified') is True}
        if 'error' in original:
            record['fileNavigation']['error'] = text(original['error'])
        if 'detail' in original:
            record['fileNavigation']['detail'] = detail(original['detail'])
    if isinstance(value.get('pageErrors'), list):
        record['pageErrors'] = [text(error) for error in value['pageErrors'][:3]]
    return record


def runtime_record(value):
    record = {key: text(value[key], 100) for key in ['engine', 'version', 'title'] if key in value}
    record['pass'] = value.get('pass') is True
    if 'error' in value:
        record['error'] = text(value['error'])
    return record


def serialized(payload):
    return json.dumps(payload, ensure_ascii=True, separators=(',', ':'), allow_nan=False)


def annotation_text(value):
    return value.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')


def bounded(payload):
    # Preserve engine/outcome/error first. Verbose failed-check details and
    # repeated page errors are supplementary and are trimmed before errors.
    for stage in range(4):
        encoded = serialized(payload)
        if len(encoded) <= MAX_JSON_CHARACTERS and len(annotation_text(encoded)) <= MAX_ANNOTATION_CHARACTERS:
            return encoded
        payload['diagnosticTruncated'] = True
        for browser in payload['browsers']:
            if stage == 0:
                browser['failedDetailsOmitted'] = 'failedDetails' in browser
                browser.pop('failedDetails', None)
            elif stage == 1:
                browser['pageErrorsOmitted'] = len(browser.get('pageErrors', []))
                browser.pop('pageErrors', None)
                if 'fileNavigation' in browser:
                    original = browser['fileNavigation']
                    browser['fileNavigation'] = {key: original[key] for key in ['status', 'verified'] if key in original}
            else:
                if 'error' in browser:
                    browser['error'] = text(browser['error'], 700 if stage == 2 else 200)
                browser['failedTests'] = [text(name, 80) for name in browser.get('failedTests', [])[:3]]
        if stage >= 2:
            for runtime in payload['runtimeChecks']:
                if 'error' in runtime:
                    runtime['error'] = text(runtime['error'], 400 if stage == 2 else 100)
    encoded = serialized(payload)
    if len(encoded) > MAX_JSON_CHARACTERS or len(annotation_text(encoded)) > MAX_ANNOTATION_CHARACTERS:
        raise ValueError('BOUNDED_DIAGNOSTIC_LIMIT_EXCEEDED')
    return encoded


def publish(report_path, runtime_path, build_path, output_path):
    report, receipt = read_report(report_path)
    build, build_receipt = read_report(build_path)
    runtimes, runtime_receipt = read_report(runtime_path)
    report = report if isinstance(report, dict) else {}
    build = build if isinstance(build, dict) else {}
    runtimes = runtimes if isinstance(runtimes, list) else []
    bindings_match = (report.get('buildId') == build.get('buildId') and
                      report.get('htmlSha256') == build.get('htmlSha256') and
                      all(re.fullmatch('[a-f0-9]{64}', str(report.get(key, ''))) for key in ['buildId', 'htmlSha256']))
    source, run = os.environ.get('GITHUB_SHA'), os.environ.get('GITHUB_RUN_ID')
    identifiers_valid = bool(re.fullmatch('[a-f0-9]{40}', str(source)) and re.fullmatch('[0-9]+', str(run)))
    browser_values = report.get('browsers') if isinstance(report.get('browsers'), list) else []
    records = [browser_record(value) for value in browser_values[:6]]
    runtime_records = [runtime_record(value) for value in runtimes[:3] if isinstance(value, dict)]
    native_engines = {value.get('engine') for value in runtime_records if value.get('pass') is True}
    engines_complete = (len(browser_values) == 3 and {value.get('engine') for value in records} == {'chromium', 'firefox', 'webkit'}
                        and all(value.get('pass') is True and value['tests'] > 0 for value in records))
    runtime_pass = len(runtimes) == 3 and len(runtime_records) == 3 and native_engines == {'chromium', 'firefox', 'webkit'}
    passed = bool(report.get('schema') == 'ygo-browser-compatibility/v1' and report.get('pass') is True
                  and report.get('crossBrowserVerified') is True and engines_complete and runtime_pass
                  and bindings_match and identifiers_valid)
    payload = {'schema': 'ygo-compatibility-diagnostic/v1', 'sourceCommit': source if identifiers_valid else None,
               'sourceRun': run if identifiers_valid else None, 'run': run if identifiers_valid else None,
               'buildId': next((value for value in [report.get('buildId'), build.get('buildId')]
                                if isinstance(value, str) and re.fullmatch('[a-f0-9]{64}', value)), None),
               'htmlSha256': next((value for value in [report.get('htmlSha256'), build.get('htmlSha256')]
                                   if isinstance(value, str) and re.fullmatch('[a-f0-9]{64}', value)), None), 'pass': passed,
               'compatibilityPass': report.get('pass') is True, 'buildBindingMatches': bindings_match,
               'identifiersValid': identifiers_valid, 'allThreeRuntimeChecksPassed': runtime_pass,
               'allThreeCompatibilityEnginesPassed': engines_complete, 'report': receipt,
               'runtimeReport': runtime_receipt, 'buildReport': build_receipt,
               'executedEngines': [text(value, 100) for value in report.get('executedEngines', [])[:6]]
                                 if isinstance(report.get('executedEngines'), list) else [],
               'pendingEngines': [text(value, 100) for value in report.get('pendingEngines', [])[:6]]
                                if isinstance(report.get('pendingEngines'), list) else [],
               'browsers': records, 'runtimeChecks': runtime_records, 'diagnosticTruncated': len(browser_values) > 6,
               'browserRecordsOmitted': max(0, len(browser_values) - 6),
               'runtimeRecordsOmitted': max(0, len(runtimes) - 3),
               'scope': 'EXISTING_STRICT_COMPATIBILITY_TEST_DIAGNOSTIC_NOT_COMPLETE_RELEASE_ACCEPTANCE'}
    log_path = ROOT / 'tests/compatibility-diagnostic.log'
    if not report and log_path.is_file() and not log_path.is_symlink():
        with log_path.open('rb') as stream:
            stream.seek(max(0, log_path.stat().st_size - 12000))
            payload['testLogTail'] = text(stream.read().decode('utf-8', errors='replace'))
    encoded = bounded(payload)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(encoded + '\n')
    print('::warning title=YGO_COMPATIBILITY_DIAGNOSTIC::' + annotation_text(encoded), flush=True)
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        with Path(summary).open('a') as stream:
            stream.write('<h1>Diagnostico de compatibilidad</h1><pre>' + html.escape(encoded) + '</pre>\n')
    return 0 if passed else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report', type=Path, default=ROOT / 'tests/compatibility-diagnostic-results.json')
    parser.add_argument('--runtime-report', type=Path, default=ROOT / 'tests/compatibility-diagnostic-runtime-results.json')
    parser.add_argument('--build', type=Path, default=ROOT / 'dist/build-manifest.json')
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/compatibility-diagnostic-annotation-results.json')
    arguments = parser.parse_args()
    return publish(arguments.report, arguments.runtime_report, arguments.build, arguments.output)


if __name__ == '__main__':
    raise SystemExit(main())
