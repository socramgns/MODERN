#!/usr/bin/env python3
"""Offline source-pipeline tests with actual SQLite/Git content validation.

Only the upstream transport is replaced by explicit local adapters. No network
or publication is performed, and the native runtime is not claimed by this suite.
"""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import build_universal_assets as assets
import build_universal_rules_release as releases
import fetch_universal_sources as sources
import prepare_native_rules_update as updates


class LocalSources:
    """Actual source bytes; only remote URL resolution is an offline fixture."""
    def __init__(self, root):
        self.root = Path(root)
        self.databases = self.root / 'databases'
        self.scripts = self.root / 'CardScripts'
        self.databases.mkdir(); self.scripts.mkdir()
        self.lock = assets.default_source_lock()
        self.lock['databases']['commit'] = 'a' * 40
        self.lock['scripts']['duplicateBasenames'] = {}
        self.calls, self.downloads = [], []
        self.database_bytes = {}
        self._write_databases(1000)
        self.database_bytes['a' * 40] = {name: (self.databases / name).read_bytes() for name in assets.DB_SOURCES}
        self.database_head = 'a' * 40
        for name, data in self.database_bytes[self.database_head].items():
            self.lock['databases']['files'][name] = {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
        for name, text in {'constant.lua': 'return 1\n', 'utility.lua': 'return 2\n',
                           'unofficial/proc_unofficial.lua': 'return 3\n',
                           'COPYING': 'Explicit fixture licence text\n', 'README.md': 'Explicit source fixture\n'}.items():
            path = self.scripts / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)
        self._git('init', '--quiet', '--template=', str(self.scripts), cwd=self.root)
        self.script_head = self._commit('Initial source fixture')
        self.lock['scripts']['commit'] = self.script_head

    def _write_databases(self, attack):
        import sqlite3
        for index, name in enumerate(assets.DB_SOURCES):
            path = self.databases / name
            path.unlink(missing_ok=True)
            with sqlite3.connect(path) as connection:
                connection.execute('CREATE TABLE datas (id INTEGER PRIMARY KEY,ot INTEGER,alias INTEGER,setcode INTEGER,type INTEGER,atk INTEGER,def INTEGER,level INTEGER,race INTEGER,attribute INTEGER,category INTEGER)')
                connection.execute('CREATE TABLE texts (id INTEGER PRIMARY KEY,name TEXT,desc TEXT)')
                connection.execute('INSERT INTO datas VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                                   (100 + index, 3, 0, 0, 0x21, attack + index, 500, 4, 1, 16, 0))
                connection.execute('INSERT INTO texts VALUES (?,?,?)',
                                   (100 + index, 'Fixture card ' + str(index), 'Not an inferred effect.'))

    def _git(self, *args, cwd=None):
        return subprocess.run(['git', '-c', 'core.hooksPath=/dev/null', *args],
                              cwd=cwd or self.scripts, check=True, capture_output=True).stdout

    def _commit(self, message):
        self._git('add', '.')
        self._git('-c', 'user.name=Native source test', '-c', 'user.email=fixture@example.invalid',
                  '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', message)
        return self._git('rev-parse', 'HEAD').decode().strip()

    def advance(self, collision=False):
        self._write_databases(2000)
        self.database_head = 'b' * 40
        self.database_bytes[self.database_head] = {name: (self.databases / name).read_bytes() for name in assets.DB_SOURCES}
        (self.scripts / 'utility.lua').write_text('return 22\n')
        if collision:
            for name in ['official/c123.lua', 'unofficial/c123.lua']:
                path = self.scripts / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text('return 123\n')
        self.script_head = self._commit('Changed source fixture')
        lock = copy.deepcopy(self.lock)
        lock['databases']['commit'] = self.database_head
        lock['scripts']['commit'] = self.script_head
        for name, data in self.database_bytes[self.database_head].items():
            lock['databases']['files'][name] = {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
        return lock

    def runner(self, *args, cwd=None):
        self.calls.append({'args': args, 'cwd': str(cwd) if cwd else None})
        if args[0] == 'ls-remote':
            assert args[2:] == ('HEAD',)
            heads = {self.lock['databases']['repository'] + '.git': self.database_head,
                     self.lock['scripts']['repository'] + '.git': self.script_head}
            assert args[1] in heads, 'Unexpected upstream repository'
            return (heads[args[1]] + '\tHEAD\n').encode()
        if args[:3] == ('remote', 'add', 'origin'):
            assert args[3] == self.lock['scripts']['repository'] + '.git'
            # Explicit test-only transport substitution: fetch from actual local
            # Git objects, without replacing content/blob validation.
            return sources.git('remote', 'add', 'origin', str(self.scripts), cwd=cwd)
        if args[0] == 'init':
            return sources.git('init', '--quiet', '--template=', args[-1], cwd=cwd)
        return sources.git(*args, cwd=cwd)

    def downloader(self, address):
        self.downloads.append(address)
        for commit, files in self.database_bytes.items():
            prefix = 'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/' + commit + '/'
            if address.startswith(prefix) and address[len(prefix):] in files:
                return files[address[len(prefix):]]
        raise AssertionError('Unexpected source URL: ' + address)

    def base(self, root, sequence=1000):
        packs = Path(root) / 'base-assets'
        assets.build(self.databases, self.scripts, packs, source_lock=self.lock)
        destination = Path(root) / 'base-release'
        releases.build(packs, destination, sequence)
        return destination / 'manifest.json'


class AcquisitionTests(unittest.TestCase):
    def test_head_requires_exact_unique_sha_and_literal_head(self):
        calls = []
        def runner(*args):
            calls.append(args)
            return ('c' * 40 + '\tHEAD\n').encode()
        repository = assets.default_source_lock()['scripts']['repository']
        self.assertEqual(sources.discover_head(repository, runner), 'c' * 40)
        self.assertEqual(calls, [('ls-remote', repository + '.git', 'HEAD')])
        for text in ['', 'c' * 40 + ' HEAD\n', 'C' * 40 + '\tHEAD\n', 'c' * 39 + '\tHEAD\n',
                     'c' * 40 + '\trefs/heads/master\n', ('c' * 40 + '\tHEAD\n') * 2]:
            with self.subTest(text=text), self.assertRaises(sources.SourceError):
                sources.discover_head(repository, lambda *_args: text.encode())

    def test_downloader_rejects_non_fixed_urls_without_contacting_network(self):
        prefix = 'https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/' + 'a' * 40 + '/'
        addresses = ['http://raw.githubusercontent.com/ProjectIgnis/BabelCDB/' + 'a' * 40 + '/cards.cdb',
                     prefix.replace('ProjectIgnis', 'Other') + 'cards.cdb',
                     prefix.replace('raw.githubusercontent.com', 'example.com') + 'cards.cdb',
                     prefix.replace('a' * 40, 'master') + 'cards.cdb', prefix + '../cards.cdb',
                     prefix + 'cards.cdb?query=1', prefix + 'other.cdb']
        with patch.object(sources.urllib.request, 'build_opener', side_effect=AssertionError('No network expected')):
            for address in addresses:
                with self.subTest(address=address), self.assertRaisesRegex(sources.SourceError, 'UNEXPECTED_SOURCE_URL'):
                    sources.download(address)

    def test_locked_fetch_validates_real_sources_without_discovering_head_or_mutating_lock(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir()
            fixture = LocalSources(root / 'fixture')
            before = copy.deepcopy(fixture.lock)
            fixture.advance()  # Both upstream fixture HEADs move after locking.
            result = sources.prepare(fixture.lock, root / 'output', runner=fixture.runner, downloader=fixture.downloader)
            self.assertFalse(result['changed'])
            self.assertEqual(fixture.lock, before)
            self.assertEqual(result['lock'], before)
            self.assertFalse(any(call['args'][0] == 'ls-remote' for call in fixture.calls))
            self.assertEqual(len(fixture.downloads), 5)
            self.assertTrue(all('/' + before['databases']['commit'] + '/' in address for address in fixture.downloads))
            self.assertEqual(assets.git(result['scripts'], 'rev-parse', 'HEAD').decode().strip(), before['scripts']['commit'])
            report = json.loads((root / 'output/source-acquisition.json').read_bytes())
            self.assertEqual(report['mode'], 'LOCKED_IMMUTABLE_COMMITS')
            self.assertFalse(report['published'])
            self.assertEqual((report['cardEntries'], report['luaFiles']), (5, 3))
            self.assertEqual(assets.load_source_lock(root / 'output/source-lock.json'), before)

    def test_matching_descriptor_does_not_replace_real_database_content_validation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            invalid = copy.deepcopy(fixture.lock)
            content = b'This is not a SQLite database.'
            fixture.database_bytes[fixture.database_head]['cards.cdb'] = content
            invalid['databases']['files']['cards.cdb'] = {'bytes': len(content), 'sha256': hashlib.sha256(content).hexdigest()}
            with self.assertRaisesRegex(ValueError, 'SQLite source'):
                sources.prepare(invalid, root / 'output', runner=fixture.runner, downloader=fixture.downloader)
            self.assertFalse((root / 'output').exists())
            self.assertEqual(list(root.glob('.native-sources-*')), [])

    def test_refresh_resolves_each_head_once_and_pins_all_downloads_to_that_commit(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            before = copy.deepcopy(fixture.lock); expected = fixture.advance()
            result = sources.prepare(fixture.lock, root / 'output', True, runner=fixture.runner, downloader=fixture.downloader)
            self.assertTrue(result['changed'])
            self.assertEqual(result['lock'], expected)
            self.assertEqual(fixture.lock, before)
            self.assertEqual(len([call for call in fixture.calls if call['args'][0] == 'ls-remote']), 2)
            self.assertTrue(all('/' + expected['databases']['commit'] + '/' in address for address in fixture.downloads))
            fetches = [call['args'] for call in fixture.calls if call['args'][0] == 'fetch']
            self.assertEqual(len(fetches), 1)
            self.assertEqual(fetches[0][-1], expected['scripts']['commit'])
            self.assertEqual(assets.git(result['scripts'], 'rev-parse', 'HEAD').decode().strip(), expected['scripts']['commit'])
            self.assertEqual(json.loads((root / 'output/source-acquisition.json').read_bytes())['mode'], 'DISCOVERED_IMMUTABLE_HEADS')

    def test_locked_hash_mismatch_leaves_no_output_or_partial_source_tree(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            invalid = copy.deepcopy(fixture.lock); invalid['databases']['files']['cards.cdb']['sha256'] = 'f' * 64
            with self.assertRaisesRegex(sources.SourceError, 'LOCKED_DATABASE_MISMATCH'):
                sources.prepare(invalid, root / 'output', runner=fixture.runner, downloader=fixture.downloader)
            self.assertFalse((root / 'output').exists())
            self.assertEqual(list(root.glob('.native-sources-*')), [])
            self.assertFalse(fixture.calls)

    def test_unreviewed_alias_collision_rejects_real_git_tree_without_publishing_sources(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            before = copy.deepcopy(fixture.lock); fixture.advance(collision=True)
            with self.assertRaisesRegex(ValueError, 'collisions'):
                sources.prepare(fixture.lock, root / 'output', True, runner=fixture.runner, downloader=fixture.downloader)
            self.assertFalse((root / 'output').exists())
            self.assertEqual(fixture.lock, before)
            self.assertEqual(list(root.glob('.native-sources-*')), [])

    def test_existing_output_and_invalid_repository_fail_before_any_transport(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); output = root / 'output'; output.mkdir(); (output / 'sentinel').write_text('preserved')
            def no_call(*_args, **_kwargs):
                raise AssertionError('Transport must not be used')
            lock = assets.default_source_lock()
            with self.assertRaisesRegex(sources.SourceError, 'SOURCE_OUTPUT_ALREADY_EXISTS'):
                sources.prepare(lock, output, True, runner=no_call, downloader=no_call)
            self.assertEqual((output / 'sentinel').read_text(), 'preserved')
            bad = copy.deepcopy(lock); bad['scripts']['repository'] = 'https://example.com/CardScripts'
            with self.assertRaisesRegex(ValueError, 'repository'):
                sources.prepare(bad, root / 'other', True, runner=no_call, downloader=no_call)
            self.assertFalse((root / 'other').exists())
            self.assertEqual(lock, assets.default_source_lock())


class PreparationTests(unittest.TestCase):
    def test_current_feed_lock_uses_new_commits_and_hashes_without_mutating_seed_policy(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            policy = copy.deepcopy(fixture.lock); seed = copy.deepcopy(policy)
            current = fixture.advance()
            manifest = assets.build(fixture.databases, fixture.scripts, root / 'current-assets', source_lock=current)
            base = {'cardDataCommit': manifest['cardDataCommit'],
                    'binding': {'scriptsCommit': manifest['scriptsCommit']}, 'assets': manifest}
            original_base = copy.deepcopy(base)
            lock = updates.lock_from_release(base, policy)
            self.assertEqual(lock, assets.validate_source_lock(current))
            self.assertNotEqual(lock['databases']['commit'], policy['databases']['commit'])
            self.assertNotEqual(lock['scripts']['commit'], policy['scripts']['commit'])
            self.assertNotEqual(lock['databases']['files']['cards.cdb'], policy['databases']['files']['cards.cdb'])
            self.assertEqual(policy, seed)
            self.assertEqual(base, original_base)
            lock['databases']['files']['cards.cdb']['bytes'] = 1
            lock['scripts']['aliasPolicy'].clear()
            self.assertEqual(policy, seed)
            self.assertEqual(base, original_base)

    def test_current_feed_lock_rejects_invalid_sources_and_duplicate_database_rows(self):
        policy = assets.default_source_lock()
        base = {'cardDataCommit': policy['databases']['commit'],
                'binding': {'scriptsCommit': policy['scripts']['commit']},
                'assets': {'sources': {'databases': [dict(file=name, **descriptor)
                                                    for name, descriptor in policy['databases']['files'].items()]}}}
        before = copy.deepcopy(policy)
        changes = [
            lambda x: x.pop('assets'),
            lambda x: x['assets']['sources'].update(databases=None),
            lambda x: x['assets']['sources']['databases'].pop(),
            lambda x: x['assets']['sources']['databases'].__setitem__(1, copy.deepcopy(x['assets']['sources']['databases'][0])),
            lambda x: x['assets']['sources']['databases'][0].update(file='another.cdb'),
            lambda x: x['assets']['sources']['databases'][0].update(bytes=True),
            lambda x: x['assets']['sources']['databases'][0].update(sha256='not a digest'),
            lambda x: x.update(cardDataCommit='master'),
            lambda x: x['binding'].update(scriptsCommit='main'),
        ]
        for index, change in enumerate(changes):
            invalid = copy.deepcopy(base); change(invalid)
            with self.subTest(case=index), self.assertRaises(ValueError):
                updates.lock_from_release(invalid, policy)
        self.assertEqual(policy, before)

    def test_invalid_base_and_sequence_exhaustion_cannot_create_work_directory(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); base = root / 'base.json'
            for value in [{}, {'schema': 'ygo-native-rules-release/v1', 'sequence': True},
                          {'schema': 'ygo-native-rules-release/v1', 'sequence': updates.MAX_SEQUENCE}]:
                base.write_text(json.dumps(value))
                with self.assertRaises(ValueError):
                    updates.prepare(root / 'work', assets.default_source_lock(), base)
                self.assertFalse((root / 'work').exists())

    def test_unchanged_local_sources_preserve_sequence_and_manifest_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            base = fixture.base(root); original = base.read_bytes(); before = copy.deepcopy(fixture.lock)
            plan = updates.prepare(root / 'work', fixture.lock, base, databases=fixture.databases, scripts=fixture.scripts,
                                   core_profile=ROOT / 'src/vendor/ocgcore/core-profile.json')
            self.assertEqual(plan['status'], 'UP_TO_DATE')
            self.assertEqual((plan['previousSequence'], plan['sequence']), (1000, 1000))
            self.assertEqual((root / 'work/release/manifest.json').read_bytes(), original)
            self.assertEqual(plan['baseManifestSha256'], hashlib.sha256(original).hexdigest())
            self.assertEqual(plan['manifestSha256'], hashlib.sha256(original).hexdigest())
            self.assertEqual(plan['sourceMode'], 'VERIFIED_LOCAL_COMMITS')
            self.assertTrue(plan['nativeVerificationRequired']); self.assertFalse(plan['published'])
            self.assertEqual(fixture.lock, before)
            self.assertEqual(base.read_bytes(), original)

    def test_changed_local_sources_increment_once_and_bind_plan_to_exact_output(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            base = fixture.base(root); original = base.read_bytes(); lock = fixture.advance(); before = copy.deepcopy(lock)
            plan = updates.prepare(root / 'work', lock, base, databases=fixture.databases, scripts=fixture.scripts,
                                   core_profile=ROOT / 'src/vendor/ocgcore/core-profile.json')
            manifest = (root / 'work/release/manifest.json').read_bytes()
            output_lock = (root / 'work/source-lock.json').read_bytes()
            self.assertEqual(plan['status'], 'CANDIDATE_PREPARED')
            self.assertEqual((plan['previousSequence'], plan['sequence']), (1000, 1001))
            self.assertEqual(plan['manifestSha256'], hashlib.sha256(manifest).hexdigest())
            self.assertEqual(plan['sourceLockSha256'], hashlib.sha256(output_lock).hexdigest())
            self.assertEqual(plan['baseManifestSha256'], hashlib.sha256(original).hexdigest())
            self.assertEqual(plan['scriptsCommit'], lock['scripts']['commit'])
            self.assertEqual(plan['cardDataCommit'], lock['databases']['commit'])
            self.assertEqual(json.loads(manifest)['binding'], plan['binding'])
            self.assertEqual(lock, before)
            self.assertEqual(base.read_bytes(), original)
            self.assertFalse(plan['published'])

    def test_existing_work_and_incompatible_local_modes_fail_without_modification(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            base = fixture.base(root); work = root / 'work'; work.mkdir(); (work / 'sentinel').write_text('unchanged')
            with self.assertRaisesRegex(ValueError, 'UPDATE_OUTPUT_ALREADY_EXISTS'):
                updates.prepare(work, fixture.lock, base, databases=fixture.databases, scripts=fixture.scripts)
            self.assertEqual((work / 'sentinel').read_text(), 'unchanged')
            for kwargs in [{'databases': fixture.databases}, {'scripts': fixture.scripts},
                           {'refresh': True, 'databases': fixture.databases, 'scripts': fixture.scripts}]:
                with self.subTest(kwargs=str(kwargs)), self.assertRaisesRegex(ValueError, 'INVALID_LOCAL_SOURCES'):
                    updates.prepare(root / 'invalid', fixture.lock, base, **kwargs)
                self.assertFalse((root / 'invalid').exists())

    def test_bootstrap_uses_legacy_source_pins_but_builds_selected_core_sequence_one(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            base = fixture.base(root)
            legacy = json.loads(base.read_bytes())
            legacy['binding'].update(updates.profiles.LEGACY_BINDING)
            legacy['sequence'] = 1009
            base.write_bytes(assets.json_bytes(legacy))
            original = base.read_bytes()
            policy = fixture.lock
            lock = updates.lock_from_release(legacy, policy)
            selected = updates.profiles.load(ROOT, ROOT / 'src/vendor/ocgcore/core-profile.json')
            plan = updates.prepare(root / 'work', lock, base, databases=fixture.databases, scripts=fixture.scripts,
                                   core_profile=ROOT / 'src/vendor/ocgcore/core-profile.json', bootstrap=True)
            output = json.loads((root / 'work/release/manifest.json').read_bytes())
            self.assertEqual(plan['status'], 'CANDIDATE_PREPARED')
            self.assertEqual((plan['previousSequence'], plan['sequence']), (1009, 1))
            self.assertEqual(plan['branch'], selected['branch'])
            self.assertEqual(plan['nativeCompatibilityFamily'], selected['nativeCompatibilityFamily'])
            self.assertEqual(updates.profiles.binding3(output['binding']), selected['binding'])
            self.assertEqual(output['binding']['scriptsCommit'], legacy['binding']['scriptsCommit'])
            self.assertEqual(output['cardDataCommit'], legacy['cardDataCommit'])
            self.assertEqual(base.read_bytes(), original)
            self.assertNotIn('nativeCompatibilityFamily', output)  # Release v1 needs no extra fields.
            self.assertFalse(plan['published'])

    def test_preparation_rejects_implicit_new_core_and_cross_family_normal_base(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            base = fixture.base(root)
            with self.assertRaisesRegex(ValueError, '^NEW_HTML_REQUIRED$'):
                updates.prepare(root / 'implicit', fixture.lock, base,
                                databases=fixture.databases, scripts=fixture.scripts)
            self.assertFalse((root / 'implicit').exists())
            value = json.loads(base.read_bytes()); value['binding'].update(updates.profiles.LEGACY_BINDING)
            base.write_bytes(assets.json_bytes(value))
            with self.assertRaisesRegex(ValueError, '^NEW_HTML_REQUIRED$'):
                updates.prepare(root / 'normal', fixture.lock, base,
                                databases=fixture.databases, scripts=fixture.scripts,
                                core_profile=ROOT / 'src/vendor/ocgcore/core-profile.json')
            self.assertFalse((root / 'normal').exists())

    def test_bootstrap_requires_legacy_base_and_canonical_profile_before_creating_output(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); (root / 'fixture').mkdir(); fixture = LocalSources(root / 'fixture')
            base = fixture.base(root)
            profile = ROOT / 'src/vendor/ocgcore/core-profile.json'
            with self.assertRaisesRegex(ValueError, '^BOOTSTRAP_REQUIRES_LEGACY_BASE$'):
                updates.prepare(root / 'wrong-base', fixture.lock, base,
                                databases=fixture.databases, scripts=fixture.scripts,
                                core_profile=profile, bootstrap=True)
            copied = root / 'profile.json'; copied.write_bytes(profile.read_bytes())
            with self.assertRaisesRegex(ValueError, '^UNEXPECTED_CORE_PROFILE_PATH$'):
                updates.prepare(root / 'wrong-profile', fixture.lock, base,
                                databases=fixture.databases, scripts=fixture.scripts,
                                core_profile=copied, bootstrap=True)
            self.assertFalse((root / 'wrong-base').exists())
            self.assertFalse((root / 'wrong-profile').exists())


if __name__ == '__main__':
    unittest.main(verbosity=2)
