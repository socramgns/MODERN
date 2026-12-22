#!/usr/bin/env python3
"""CLI integration checks using a real native data/Lua packet, never core mocks."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
FILES = ['manifest.json', 'card-data.json.gz', 'scripts.json.gz', 'script-sources.json.gz']


class VerifierTests(unittest.TestCase):
    source = ROOT / '.cache/universal/native-feed-production/native-rules'

    def setUp(self):
        temporary_root = ROOT / '.cache/universal'
        temporary_root.mkdir(parents=True, exist_ok=True)
        self.temporary = tempfile.TemporaryDirectory(dir=temporary_root)
        self.base = Path(self.temporary.name)
        self.packet = self.base / 'packet'
        self.packet.mkdir()
        self.report = self.base / 'report.json'
        for name in FILES:
            shutil.copyfile(self.source / name, self.packet / name)

    def tearDown(self):
        self.temporary.cleanup()

    def run_verifier(self, report=None):
        return subprocess.run(
            ['node', str(ROOT / 'tools/verify_universal_rules_release.mjs'),
             '--directory', str(self.packet), '--report', str(report or self.report)],
            cwd=ROOT, text=True, capture_output=True, timeout=180)

    def test_real_packet_validates_and_executes_six_fresh_factories(self):
        result = self.run_verifier()
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        report = json.loads(self.report.read_text())
        self.assertEqual(report['schema'], 'ygo-native-rules-verification/v1')
        self.assertTrue(report['pass'])
        self.assertFalse(report['universalCertified'])
        self.assertFalse(report['nativeEngineMocked'])
        self.assertEqual(report['manifestSha256'], hashlib.sha256((self.packet / 'manifest.json').read_bytes()).hexdigest())
        self.assertEqual(report['nativeProbe']['checks'], 3)
        self.assertEqual(report['nativeProbe']['freshReplays'], 3)
        self.assertEqual(report['nativeProbe']['freshFactories'], 6)
        self.assertNotEqual(report['executedArtifacts']['sdk.node.mjs']['sha256'], report['binding']['sdkHash'])
        self.assertEqual(report['executedArtifacts']['sdk.browser.js']['sha256'], report['binding']['sdkHash'])
        for name, descriptor in report['files'].items():
            data = (self.packet / name).read_bytes()
            self.assertEqual(descriptor, {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})

    def test_corrupt_compressed_bytes_fail_before_native_execution(self):
        filename = self.packet / 'scripts.json.gz'
        content = bytearray(filename.read_bytes())
        content[-1] ^= 1
        filename.write_bytes(content)
        result = self.run_verifier()
        self.assertNotEqual(result.returncode, 0)
        report = json.loads(self.report.read_text())
        self.assertFalse(report['pass'])
        self.assertEqual(report['error']['code'], 'RULES_COMPRESSED_HASH')
        self.assertNotIn('nativeProbe', report)

    def test_changed_core_binding_requires_a_new_html(self):
        filename = self.packet / 'manifest.json'
        manifest = json.loads(filename.read_text())
        manifest['binding']['coreHash'] = 'f' * 64
        filename.write_text(json.dumps(manifest))
        result = self.run_verifier()
        self.assertNotEqual(result.returncode, 0)
        report = json.loads(self.report.read_text())
        self.assertFalse(report['pass'])
        self.assertEqual(report['error']['code'], 'RULES_NEW_HTML_REQUIRED')
        self.assertNotIn('nativeProbe', report)

    def test_hash_consistent_effect_regression_fails_the_actual_native_gate(self):
        # This is explicitly a synthetic candidate, not a real upstream commit.
        # Change behavior and all dependent content descriptors consistently:
        # integrity checks alone must not certify the changed Lua operation.
        manifest_path = self.packet / 'manifest.json'
        release = json.loads(manifest_path.read_text())
        scripts = json.loads(gzip.decompress((self.packet / 'scripts.json.gz').read_bytes()))
        index = json.loads(gzip.decompress((self.packet / 'script-sources.json.gz').read_bytes()))
        name = scripts['aliases'].get('c70368879.lua', 'c70368879.lua')
        before = scripts['scriptsMap'][name]
        scripts['scriptsMap'][name] = before.replace('Duel.Recover(1-tp,1000,REASON_EFFECT)', 'Duel.Recover(1-tp,1001,REASON_EFFECT)')
        self.assertNotEqual(before, scripts['scriptsMap'][name])
        source = scripts['scriptsMap'][name].encode()
        descriptor = next(row for row in index['files'] if row['path'] == name)
        descriptor['sha256'] = hashlib.sha256(source).hexdigest()
        descriptor['gitBlob'] = hashlib.sha1(b'blob ' + str(len(source)).encode() + b'\0' + source).hexdigest()

        for raw_name, value in [('scripts.json', scripts), ('script-sources.json', index)]:
            raw = (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')) + '\n').encode()
            packed = gzip.compress(raw, mtime=0)
            packed_name = raw_name + '.gz'
            (self.packet / packed_name).write_bytes(packed)
            release['files'][packed_name] = {
                'bytes': len(packed), 'sha256': hashlib.sha256(packed).hexdigest(),
                'rawBytes': len(raw), 'rawSha256': hashlib.sha256(raw).hexdigest()}
            release['assets']['files'][raw_name].update(bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest())
            if packed_name in release['assets']['files']:
                release['assets']['files'][packed_name].update(bytes=len(packed), sha256=hashlib.sha256(packed).hexdigest())
            if raw_name == 'script-sources.json':
                digest = hashlib.sha256(raw).hexdigest()
                release['binding']['scriptsManifestHash'] = digest
                release['assets']['scriptsManifestHash'] = digest
                release['assets']['sources']['scripts']['manifest'].update(bytes=len(raw), sha256=digest)
        manifest_path.write_text(json.dumps(release, ensure_ascii=False))
        result = self.run_verifier()
        self.assertNotEqual(result.returncode, 0)
        report = json.loads(self.report.read_text())
        self.assertFalse(report['pass'])
        self.assertEqual(report['error']['code'], 'RULES_NATIVE_PROBE_FAILED')
        self.assertEqual(sum(row['pass'] for row in report['checks']), 3)
        self.assertNotIn('nativeProbe', report)

    def test_input_resource_symlinks_are_rejected(self):
        filename = self.packet / 'scripts.json.gz'
        filename.unlink()
        filename.symlink_to((self.source / filename.name).resolve())
        result = self.run_verifier()
        self.assertNotEqual(result.returncode, 0)
        report = json.loads(self.report.read_text())
        self.assertFalse(report['pass'])
        self.assertEqual(report['error']['code'], 'RELEASE_FILE_REQUIRED')
        self.assertNotIn('nativeProbe', report)

    def test_report_cannot_overwrite_an_input_manifest(self):
        manifest = self.packet / 'manifest.json'
        before = manifest.read_bytes()
        result = self.run_verifier(report=manifest)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('REPORT_OVERWRITES_INPUT', result.stderr)
        self.assertEqual(manifest.read_bytes(), before)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory', type=Path, default=VerifierTests.source)
    args, remaining = parser.parse_known_args()
    VerifierTests.source = args.directory.resolve()
    unittest.main(argv=[__file__, *remaining], verbosity=2)
