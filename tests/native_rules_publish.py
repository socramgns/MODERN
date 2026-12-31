#!/usr/bin/env python3
"""Offline publisher contract tests using synthetic packets and disposable Git.

Validation reports here are deliberately synthetic fixtures, not evidence of
native gameplay. Actual native validation is tested by the separate Node gate.
"""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("publish_native_rules", ROOT / "tools/publish_native_rules.py")
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)


def git(root, *args, data=None):
    result = subprocess.run(["git", "-C", str(root), *args], input=data, capture_output=True,
                            env={**os.environ, "GIT_OPTIONAL_LOCKS": "0", "GIT_TERMINAL_PROMPT": "0"})
    if result.returncode:
        raise AssertionError("Synthetic Git fixture failure: " + result.stderr.decode())
    return result.stdout


class NativePublisherTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="native-publish-test-")
        self.addCleanup(temporary.cleanup)
        self.parent = Path(temporary.name)
        self.root = self.parent / "checkout"
        self.remote = self.parent / "remote.git"
        self.directory = self.parent / "packet"
        self.validation = self.parent / "validation.json"
        for path in [self.root, self.remote, self.directory]:
            path.mkdir()
        git(self.root, "init", "--quiet", "-b", "synthetic-development")
        git(self.root, "config", "user.name", "Synthetic fixtures")
        git(self.root, "config", "user.email", "fixture@example.invalid")
        git(self.root, "remote", "add", "origin", publisher.REMOTE)
        git(self.remote, "init", "--bare", "--quiet")
        vendor = self.root / "src/vendor/ocgcore"
        vendor.mkdir(parents=True)
        core = b"Synthetic WASM artifact; not executable.\n"
        (vendor / "core.sync.wasm").write_bytes(core)
        receipt = {"wasmSha256": publisher.sha(core), "sdkArtifacts": {}, "fixtureOnly": True}
        for name in ["sdk.browser.js", "sdk.node.mjs"]:
            content = ("Synthetic " + name + "\n").encode()
            (vendor / name).write_bytes(content)
            receipt["sdkArtifacts"][name] = {"bytes": len(content), "sha256": publisher.sha(content)}
        self.receipt = receipt
        (vendor / "source-receipt.json").write_bytes(publisher.json_bytes(receipt))
        (self.root / "user.txt").write_text("An existing tracked source.\n")
        git(self.root, "add", ".")
        git(self.root, "commit", "--quiet", "-m", "Synthetic caller checkout")
        (self.root / "user.txt").write_text("Uncommitted user work preserved.\n")
        (self.root / "untracked.txt").write_text("Untracked user work preserved.\n")
        self.write_packet(1000)
        self.seed_application()

    def write_packet(self, sequence, label="first"):
        binding = {"coreHash": self.receipt["wasmSha256"],
                   "sdkHash": self.receipt["sdkArtifacts"]["sdk.browser.js"]["sha256"],
                   "scriptsCommit": "a" * 40, "cardDataHash": "b" * 64,
                   "scriptsManifestHash": "c" * 64,
                   "protocolVersion": "ocgcore-wasm/0.1.7-api11.0-local-patched"}
        files = {}
        for name in publisher.COMPRESSED:
            raw = ("Synthetic contract fixture " + name + " " + label + "\n").encode()
            (self.directory / name).write_bytes(raw)
            files[name] = {"bytes": len(raw), "sha256": publisher.sha(raw), "rawBytes": len(raw), "rawSha256": publisher.sha(raw)}
        self.release = {"schema": "ygo-native-rules-release/v1", "sequence": sequence, "nativeApi": [11, 0],
                        "binding": binding, "cardDataCommit": "d" * 40, "files": files,
                        "notices": {"COPYING": "Synthetic licence notice.\n", "README": "Synthetic upstream source notice.\n"},
                        "scope": {"officialPoolVerified": False, "competitiveProvisional": True}}
        raw = publisher.json_bytes(self.release)
        (self.directory / "manifest.json").write_bytes(raw)
        self.report = {"schema": "ygo-native-rules-verification/v1", "pass": True,
                       "manifestSha256": publisher.sha(raw), "binding": binding,
                       "files": {name: {key: row[key] for key in ["bytes", "sha256"]} for name, row in files.items()},
                       "executedArtifacts": {"coreHash": self.receipt["wasmSha256"], **self.receipt["sdkArtifacts"]},
                       "nativeProbe": {"pass": True, "checks": 3, "checkNames": publisher.CHECKS,
                                       "freshReplays": 3, "universalCertified": False},
                       "fixtureOnly": True}
        self.validation.write_bytes(publisher.json_bytes(self.report))

    def remote_commit(self, ref=publisher.REF):
        result = subprocess.run(["git", "-C", str(self.remote), "rev-parse", "--verify", ref], capture_output=True)
        return result.stdout.decode().strip() if result.returncode == 0 else None

    def append_remote(self, files, *, modes=None, ref=publisher.REF, parent=None):
        previous = self.remote_commit(ref)
        worker = publisher.Git(self.remote, {**publisher.BOT, "GIT_INDEX_FILE": str(self.parent / "remote-writer.index")})
        base = previous or parent
        worker.run("read-tree", base) if base else worker.run("read-tree", "--empty")
        for name, raw in files.items():
            digest = worker.text("hash-object", "-w", "--stdin", data=raw)
            worker.run("update-index", "--add", "--cacheinfo", (modes or {}).get(name, "100644") + "," + digest + "," + name)
        tree = worker.text("write-tree")
        parents = ["-p", base] if base else []
        commit = worker.text("commit-tree", tree, *parents, data=b"Synthetic remote writer\n")
        worker.run("update-ref", ref, commit, *([previous] if previous else []))
        return commit

    def seed_application(self):
        self.append_remote({"Analizador_YuGiOh.html": b"Stable application bytes\n",
                            "app-version.json": b'{"stable":"preserved"}\n',
                            "README.md": b"Existing repository notes\n",
                            "other/executable.sh": b"#!/bin/sh\nexit 0\n",
                            "other/link": b"../README.md"},
                           modes={"other/executable.sh": "100755", "other/link": "120000"})

    def snapshot(self):
        return {str(path.relative_to(self.root)): hashlib.sha256(path.read_bytes()).hexdigest()
                for path in self.root.rglob("*") if path.is_file()}

    def protected(self, ref=publisher.REF):
        return [row for row in git(self.remote, "ls-tree", "-rz", ref).split(b"\0")
                if row and not row.split(b"\t", 1)[1].startswith(b"native-rules/")]

    def publish(self, **options):
        return publisher.publish(self.root, self.directory, self.validation, _transport_url=str(self.remote), **options)

    def expect_error(self, code, **options):
        before, old = self.snapshot(), self.remote_commit()
        with self.assertRaisesRegex(publisher.PublishError, "^" + code + "$"):
            self.publish(**options)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(self.remote_commit(), old)

    def test_default_is_dry_run_and_preserves_every_caller_byte(self):
        before, old = self.snapshot(), self.remote_commit()
        result = self.publish()
        self.assertEqual(result["status"], "DRY_RUN")
        self.assertTrue(result["dryRun"])
        self.assertFalse(result["published"])
        self.assertEqual(self.remote_commit(), old)
        self.assertEqual(self.snapshot(), before)

    def test_publish_writes_exact_native_set_and_preserves_all_other_git_objects(self):
        before, protected, old = self.snapshot(), self.protected(), self.remote_commit()
        result = self.publish(dry_run=False)
        self.assertTrue(result["published"])
        self.assertEqual(result["status"], "PUBLISHED")
        self.assertEqual(self.remote_commit(), result["commit"])
        self.assertEqual(git(self.remote, "rev-parse", result["commit"] + "^").decode().strip(), old)
        paths = git(self.remote, "ls-tree", "-r", "--name-only", publisher.REF, "--", "native-rules/").decode().splitlines()
        self.assertEqual(paths, sorted("native-rules/" + name for name in publisher.PUBLISHED))
        self.assertEqual(self.protected(), protected)
        self.assertEqual(self.snapshot(), before)
        actual = git(self.remote, "show", publisher.REF + ":native-rules/source-validation.json")
        self.assertEqual(json.loads(actual), self.report)

    def test_identical_sequence_is_noop_even_with_new_report_timing(self):
        first = self.publish(dry_run=False)
        self.report["milliseconds"] = 123
        self.validation.write_bytes(publisher.json_bytes(self.report))
        second = self.publish(dry_run=False)
        self.assertEqual(second["status"], "UP_TO_DATE")
        self.assertFalse(second["published"])
        self.assertEqual(first["commit"], second["commit"])

    def test_downgrade_and_same_sequence_conflict_are_rejected(self):
        self.publish(dry_run=False)
        self.write_packet(999)
        self.expect_error("SEQUENCE_DOWNGRADE", dry_run=False)
        self.write_packet(1000, "different bytes")
        self.expect_error("SEQUENCE_CONFLICT", dry_run=False)

    def test_newer_sequence_is_normal_child_and_keeps_application(self):
        self.publish(dry_run=False)
        protected, old = self.protected(), self.remote_commit()
        self.write_packet(1001, "new data")
        result = self.publish(dry_run=False)
        self.assertEqual(git(self.remote, "rev-parse", result["commit"] + "^").decode().strip(), old)
        self.assertEqual(self.protected(), protected)

    def test_corrupt_or_symlink_resources_fail_before_remote_write(self):
        name = publisher.COMPRESSED[0]
        path = self.directory / name
        original = path.read_bytes()
        path.write_bytes(original + b"changed")
        self.expect_error("RESOURCE_BYTES_MISMATCH", dry_run=False)
        path.unlink()
        target = self.parent / "outside.gz"
        target.write_bytes(original)
        path.symlink_to(target)
        self.expect_error("UNSAFE_SOURCE_FILE", dry_run=False)

    def test_report_must_bind_manifest_files_probe_and_executed_artifacts(self):
        original = publisher.json_bytes(self.report)
        cases = [(lambda report: report.update({"pass": False}), "INVALID_VALIDATION_REPORT"),
                 (lambda report: report.update({"manifestSha256": "f" * 64}), "VALIDATION_BINDING_MISMATCH"),
                 (lambda report: report["nativeProbe"].update({"freshReplays": 2}), "INCOMPLETE_NATIVE_VALIDATION"),
                 (lambda report: report["nativeProbe"].update({"checkNames": ["OTHER"]}), "INCOMPLETE_NATIVE_VALIDATION"),
                 (lambda report: report["files"][publisher.COMPRESSED[0]].update({"bytes": 1}), "VALIDATION_RESOURCE_MISMATCH"),
                 (lambda report: report["executedArtifacts"].update({"coreHash": "f" * 64}), "EXECUTED_ARTIFACT_MISMATCH")]
        for mutate, code in cases:
            with self.subTest(code=code):
                report = json.loads(original)
                mutate(report)
                self.validation.write_bytes(publisher.json_bytes(report))
                self.expect_error(code, dry_run=False)
        self.validation.write_bytes(original)

    def test_changed_vendor_artifact_is_rejected(self):
        (self.root / "src/vendor/ocgcore/sdk.node.mjs").write_text("Changed SDK\n")
        self.expect_error("SDK_BINDING_MISMATCH", dry_run=False)

    def test_corrupt_existing_packet_cannot_be_reported_as_up_to_date(self):
        self.publish(dry_run=False)
        self.append_remote({"native-rules/scripts.json.gz": b"Corrupt old data\n"})
        self.expect_error("EXISTING_RESOURCE_CORRUPT", dry_run=False)

    def test_unexpected_native_executable_is_not_carried_into_new_package(self):
        self.publish(dry_run=False)
        self.append_remote({"native-rules/unreviewed.js": b"Unexpected executable\n"})
        self.write_packet(1001)
        self.expect_error("UNEXPECTED_EXISTING_NATIVE_PATH", dry_run=False)

    def test_concurrent_writer_is_preserved_and_not_overwritten(self):
        protected, snapshot = self.protected(), self.snapshot()
        concurrent = []
        def race():
            concurrent.append(self.append_remote({"README.md": b"Concurrent application writer\n"}))
        with self.assertRaisesRegex(publisher.PublishError, "^FEED_CHANGED$"):
            self.publish(dry_run=False, _before_push=race)
        self.assertEqual(self.remote_commit(), concurrent[0])
        self.assertEqual(git(self.remote, "show", publisher.REF + ":README.md"), b"Concurrent application writer\n")
        self.assertEqual(self.snapshot(), snapshot)
        self.assertNotEqual(self.protected(), protected)

    def test_writer_after_last_reference_check_is_rejected_by_normal_push(self):
        snapshot = self.snapshot()
        concurrent = []
        def race():
            concurrent.append(self.append_remote({"other/concurrent.txt": b"A writer after the last read\n"}))
        with self.assertRaisesRegex(publisher.PublishError, "^FEED_PUSH_REJECTED$"):
            self.publish(dry_run=False, _after_ref_check=race)
        self.assertEqual(self.remote_commit(), concurrent[0])
        self.assertEqual(git(self.remote, "show", publisher.REF + ":other/concurrent.txt"), b"A writer after the last read\n")
        self.assertEqual(self.snapshot(), snapshot)

    def select_profile(self, sdk_label='one'):
        """Real local bytes with a private synthetic verification receipt."""
        vendor = self.root / 'src/vendor/ocgcore'
        core = b'New synthetic core family; not executable.\n'
        (vendor / 'core.sync.wasm').write_bytes(core)
        self.receipt['wasmSha256'] = publisher.sha(core)
        raw = ('New synthetic SDK ' + sdk_label).encode()
        (vendor / 'sdk.browser.js').write_bytes(raw)
        self.receipt['sdkArtifacts']['sdk.browser.js'] = {'bytes': len(raw), 'sha256': publisher.sha(raw)}
        (vendor / 'source-receipt.json').write_bytes(publisher.json_bytes(self.receipt))
        binding = {'coreHash': publisher.sha(core), 'sdkHash': publisher.sha(raw), 'protocolVersion': publisher.profiles.PROTOCOL}
        family = publisher.profiles.family(binding)
        branch = publisher.profiles.CORE_BRANCH_PREFIX + binding['coreHash'][:8] + '-' + family[:12]
        profile = {'schema': 'ygo-native-core-profile/v1', 'nativeApi': [11, 0], 'binding': binding,
                   'nativeCompatibilityFamily': family, 'updateBranch': branch}
        path = vendor / 'core-profile.json'
        path.write_bytes(publisher.json_bytes(profile))
        self.write_packet(1, sdk_label)
        return path, branch, family

    def test_new_core_without_profile_is_rejected_on_empty_legacy_remote(self):
        self.select_profile()
        # Even the private transport cannot waive selection without the fixture marker.
        self.receipt.pop('fixtureOnly')
        (self.root / 'src/vendor/ocgcore/source-receipt.json').write_bytes(publisher.json_bytes(self.receipt))
        git(self.remote, 'update-ref', '-d', publisher.REF)
        self.expect_error('NEW_HTML_REQUIRED', dry_run=False)

    def test_bootstrap_removes_only_native_namespace_and_preserves_legacy_objects(self):
        self.publish(dry_run=False)
        self.append_remote({'native-rules/old-executable.js': b'Legacy data removed in new family only\n'})
        legacy, protected = self.remote_commit(), self.protected()
        path, branch, family = self.select_profile()
        before = self.snapshot()
        result = self.publish(core_profile=path, bootstrap=True, dry_run=False)
        ref = 'refs/heads/' + branch
        self.assertEqual(result['branch'], branch)
        self.assertEqual(result['nativeCompatibilityFamily'], family)
        self.assertEqual(self.remote_commit(), legacy)
        self.assertEqual(self.remote_commit(ref), result['commit'])
        self.assertEqual(git(self.remote, 'rev-parse', result['commit'] + '^').decode().strip(), legacy)
        self.assertEqual(self.protected(ref), protected)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(set(git(self.remote, 'ls-tree', '-r', '--name-only', ref, '--', 'native-rules/').decode().splitlines()),
                         {'native-rules/' + name for name in publisher.PUBLISHED})
        self.assertEqual(git(self.remote, 'show', publisher.REF + ':native-rules/old-executable.js'),
                         b'Legacy data removed in new family only\n')

    def test_two_sdk_families_on_same_core_have_distinct_channels_and_sequence_spaces(self):
        self.publish(dry_run=False)
        legacy = self.remote_commit()
        path, first, _ = self.select_profile('first')
        first_result = self.publish(core_profile=path, bootstrap=True, dry_run=False)
        self.assertEqual(self.publish(core_profile=path, dry_run=False)['status'], 'UP_TO_DATE')
        self.write_packet(2, 'second packet')
        updated = self.publish(core_profile=path, dry_run=False)
        self.assertEqual(git(self.remote, 'rev-parse', updated['commit'] + '^').decode().strip(), first_result['commit'])
        path, second, _ = self.select_profile('second')
        self.assertNotEqual(first, second)
        self.assertEqual(first.split('-core-')[1][:8], second.split('-core-')[1][:8])
        second_result = self.publish(core_profile=path, bootstrap=True, dry_run=False)
        self.assertEqual(second_result['sequence'], 1)
        self.assertEqual(self.remote_commit('refs/heads/' + first), updated['commit'])
        self.assertEqual(self.remote_commit(), legacy)

    def test_bootstrap_is_explicit_sequence_one_and_requires_absent_target(self):
        self.expect_error('BOOTSTRAP_REQUIRES_CORE_PROFILE', bootstrap=True)
        path, branch, _ = self.select_profile()
        self.expect_error('BOOTSTRAP_REQUIRED', core_profile=path)
        self.write_packet(2)
        self.expect_error('BOOTSTRAP_SEQUENCE_MUST_BE_ONE', core_profile=path, bootstrap=True)
        self.write_packet(1)
        self.publish(core_profile=path, bootstrap=True, dry_run=False)
        self.expect_error('BOOTSTRAP_BRANCH_EXISTS', core_profile=path, bootstrap=True)

    def test_profile_rejects_arbitrary_path_binding_family_and_free_branch(self):
        path, _branch, _family = self.select_profile()
        elsewhere = self.parent / 'profile.json'; elsewhere.write_bytes(path.read_bytes())
        self.expect_error('UNEXPECTED_CORE_PROFILE_PATH', core_profile=elsewhere, bootstrap=True)
        original = json.loads(path.read_bytes())
        for key, value, code in [('nativeCompatibilityFamily', 'f' * 64, 'CORE_PROFILE_FAMILY_MISMATCH'),
                                 ('updateBranch', publisher.BRANCH, 'INVALID_CORE_PROFILE_BRANCH'),
                                 ('binding', {**original['binding'], 'sdkHash': 'f' * 64}, 'CORE_PROFILE_BINDING_MISMATCH')]:
            profile = {**original, key: value}; path.write_bytes(publisher.json_bytes(profile))
            self.expect_error(code, core_profile=path, bootstrap=True)
        path.write_bytes(publisher.json_bytes(original))

    def test_bootstrap_checks_races_of_both_refs_without_overwriting_either_writer(self):
        path, branch, _ = self.select_profile()
        ref = 'refs/heads/' + branch
        for late in [False, True]:
            with self.subTest(legacy_writer_after_check=late):
                race = lambda: self.append_remote({'concurrent.txt': b'Concurrent legacy writer\n'})
                with self.assertRaisesRegex(publisher.PublishError, '^LEGACY_FEED_CHANGED$'):
                    self.publish(core_profile=path, bootstrap=True, dry_run=False,
                                 **{'_after_ref_check' if late else '_before_push': race})
                self.assertIsNone(self.remote_commit(ref))
        writers = []
        def target_race():
            writers.append(self.append_remote({'target-writer.txt': b'Concurrent new family writer\n'},
                                              ref=ref, parent=self.remote_commit()))
        with self.assertRaisesRegex(publisher.PublishError, '^FEED_CHANGED$'):
            self.publish(core_profile=path, bootstrap=True, dry_run=False, _before_push=target_race)
        self.assertEqual(self.remote_commit(ref), writers[0])

    def test_cli_has_no_synthetic_transport_or_fixture_bypass(self):
        self.select_profile()
        result = subprocess.run(['python', str(ROOT / 'tools/publish_native_rules.py'), '--root', str(self.root),
                                 '--directory', str(self.directory), '--validation', str(self.validation)], capture_output=True)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(json.loads(result.stdout)['code'], 'NEW_HTML_REQUIRED')

    def test_bootstrap_requires_existing_legacy_base(self):
        path, _branch, _family = self.select_profile()
        git(self.remote, 'update-ref', '-d', publisher.REF)
        self.expect_error('BOOTSTRAP_LEGACY_BRANCH_MISSING', core_profile=path, bootstrap=True)

    def test_profile_channel_rejects_downgrade_conflict_and_foreign_existing_binding(self):
        path, branch, _family = self.select_profile()
        self.publish(core_profile=path, bootstrap=True, dry_run=False)
        self.write_packet(2)
        self.publish(core_profile=path, dry_run=False)
        self.write_packet(1)
        self.expect_error('SEQUENCE_DOWNGRADE', core_profile=path)
        self.write_packet(2, 'conflicting bytes')
        self.expect_error('SEQUENCE_CONFLICT', core_profile=path)
        self.write_packet(3)
        foreign = json.loads(git(self.remote, 'show', 'refs/heads/' + branch + ':native-rules/manifest.json'))
        foreign['binding']['sdkHash'] = 'f' * 64
        self.append_remote({'native-rules/manifest.json': publisher.json_bytes(foreign)}, ref='refs/heads/' + branch)
        self.expect_error('NEW_HTML_REQUIRED', core_profile=path)

    def test_new_channel_writer_after_reference_check_is_preserved_by_normal_push(self):
        path, branch, _family = self.select_profile()
        ref = 'refs/heads/' + branch
        legacy = self.remote_commit()
        writers = []
        def race():
            writers.append(self.append_remote({'new-family-concurrent.txt': b'Preserve new family writer\n'},
                                              ref=ref, parent=legacy))
        with self.assertRaisesRegex(publisher.PublishError, '^FEED_PUSH_REJECTED$'):
            self.publish(core_profile=path, bootstrap=True, dry_run=False, _after_ref_check=race)
        self.assertEqual(self.remote_commit(ref), writers[0])
        self.assertEqual(self.remote_commit(), legacy)


if __name__ == "__main__":
    unittest.main(verbosity=2)
