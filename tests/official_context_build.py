#!/usr/bin/env python3
"""Reject stale or overclaimed documentary evidence before publishing HTML."""
from pathlib import Path
import importlib.util
import json
import shutil
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('ygo_build_checks', ROOT / 'tools/build.py')
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


class OfficialBuildTests(unittest.TestCase):
    def make_root(self, folder):
        root = Path(folder)
        (root / 'src/data').mkdir(parents=True)
        (root / 'src/modules').mkdir()
        shutil.copytree(ROOT / 'src/data/official', root / 'src/data/official')
        shutil.copy2(ROOT / 'src/data/official-context-verification.json', root / 'src/data/official-context-verification.json')
        shutil.copy2(ROOT / 'src/modules/085-ygo-alpha-1216-canonical-release.js', root / 'src/modules/085-ygo-alpha-1216-canonical-release.js')
        return root

    def test_exact_saved_bytes_revalidate_without_portable_origin_authentication(self):
        result = build.official_context(ROOT)
        self.assertTrue(result['pass'])
        self.assertTrue(result['storedBytesRecheckedAtBuild'])
        self.assertFalse(result['retrievalAuthenticatedInThisBuild'])
        self.assertFalse(result['currentListProven'])
        self.assertEqual(result['restrictedNamesCompared'], 256)
        self.assertEqual(result['restrictionCounts'], {'0': 156, '1': 93, '2': 7, '3': 0})

    def test_newly_reviewed_limit_remains_a_name_without_official_passcode_claims(self):
        verifier_spec = importlib.util.spec_from_file_location('ygo_reviewed_restrictions', ROOT / 'tools/verify_official.py')
        verifier = importlib.util.module_from_spec(verifier_spec)
        verifier_spec.loader.exec_module(verifier)
        snapshot = verifier.embedded_snapshot(ROOT)
        matches = [row for row in snapshot['data']
                   if verifier.normalized(row['name']) == 'perfectron hydradrive dragon']
        self.assertEqual(matches, [{'name': 'PERFECTRON HYDRADRIVE DRAGON', 'max': 1}])
        catalogue = json.loads((ROOT / 'src/data/cards.json').read_text())
        candidates = [row[0] for row in catalogue
                      if verifier.normalized(row[1]) == 'perfectron hydradrive dragon']
        self.assertEqual(sorted(candidates), [13203964, 511027001])
        self.assertFalse(build.official_context(ROOT)['officialPasscodesVerified'])

    def test_pre_correction_table_fails_against_the_new_saved_document(self):
        verifier_spec = importlib.util.spec_from_file_location('ygo_reviewed_restriction_regression', ROOT / 'tools/verify_official.py')
        verifier = importlib.util.module_from_spec(verifier_spec)
        verifier_spec.loader.exec_module(verifier)
        snapshot = verifier.embedded_snapshot(ROOT)
        snapshot['data'] = [row for row in snapshot['data']
                            if verifier.normalized(row['name']) != 'perfectron hydradrive dragon']
        metadata = json.loads((ROOT / 'src/data/official/tcg-2026-10-19-receipt.json').read_text())
        document = (ROOT / 'src/data/official/tcg-2026-10-19.html').read_bytes()
        comparison = verifier.review_document(document, metadata, snapshot, as_of='2026-12-04')
        self.assertFalse(comparison['pass'])
        self.assertFalse(comparison['transportAuthenticatedInThisRun'])
        self.assertEqual(comparison['missingFromSnapshot'], [{'name': 'Perfectron Hydradrive Dragon', 'max': 1}])
        self.assertEqual(comparison['missingFromDocument'], [])
        self.assertEqual(comparison['differentLimits'], [])

    def test_altered_document_bytes_fail_before_compilation(self):
        with tempfile.TemporaryDirectory() as folder:
            root = self.make_root(folder)
            document = root / 'src/data/official/tcg-2026-10-19.html'
            document.write_bytes(document.read_bytes() + b' altered')
            with self.assertRaisesRegex(ValueError, 'document hash mismatch'):
                build.official_context(root)

    def test_altered_embedded_table_invalidates_the_comparison(self):
        with tempfile.TemporaryDirectory() as folder:
            root = self.make_root(folder)
            module = root / 'src/modules/085-ygo-alpha-1216-canonical-release.js'
            source = module.read_text()
            source = source.replace('const KONAMI_TCG1125=Object.freeze({', 'const KONAMI_TCG1125=Object.freeze({"99":[],', 1)
            module.write_text(source)
            with self.assertRaisesRegex(ValueError, 'table changed'):
                build.official_context(root)

    def test_retrieval_metadata_alone_cannot_change_the_scope(self):
        for flag in ['currentListProven', 'officialPoolVerified', 'officialRulingsVerified',
                     'officialPasscodesVerified', 'competitiveCertified']:
            with self.subTest(flag=flag), tempfile.TemporaryDirectory() as folder:
                root = self.make_root(folder)
                path = root / 'src/data/official-context-verification.json'
                data = json.loads(path.read_text()); data[flag] = True
                path.write_text(json.dumps(data))
                with self.assertRaisesRegex(ValueError, 'cannot certify'):
                    build.official_context(root)

    def test_evidence_paths_cannot_escape_source_directory(self):
        with tempfile.TemporaryDirectory() as folder:
            root = self.make_root(folder)
            path = root / 'src/data/official-context-verification.json'
            data = json.loads(path.read_text()); data['documentPath'] = '../outside.html'
            path.write_text(json.dumps(data))
            with self.assertRaisesRegex(ValueError, 'must remain'):
                build.official_context(root)


if __name__ == '__main__':
    unittest.main(verbosity=2)
