#!/usr/bin/env python3
"""Offline publication tests: only disposable local bare Git repositories."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("publish_update_feed", ROOT / "tools/publish_update_feed.py")
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)


def command(root, *args, data=None):
    environment = {**os.environ, "GIT_OPTIONAL_LOCKS": "0", "GIT_TERMINAL_PROMPT": "0"}
    result = subprocess.run(["git", "-C", str(root), *args], input=data, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, env=environment)
    if result.returncode:
        raise AssertionError("Synthetic Git command failed: " + " ".join(args) + ": " + result.stderr.decode())
    return result.stdout


class PublisherTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="ygo-feed-tests-")
        self.addCleanup(self.temporary.cleanup)
        self.directory = Path(self.temporary.name)
        self.root = self.directory / "source"
        self.remote = self.directory / "remote.git"
        self.root.mkdir()
        self.remote.mkdir()
        command(self.remote, "init", "--bare", "--quiet")
        self.branch = "entrega/analizador-yugioh-estable26"
        command(self.root, "init", "--quiet", "-b", self.branch)
        command(self.root, "config", "user.name", "Synthetic test")
        command(self.root, "config", "user.email", "synthetic@example.invalid")
        command(self.root, "remote", "add", "origin", "https://github.com/socramgns/MODERN.git")
        (self.root / "src").mkdir()
        (self.root / "tools").mkdir()
        (self.root / "updates").mkdir()
        (self.root / "src/fixture.js").write_text("/* Synthetic test fixture; no card evidence. */\n")
        (self.root / "tools/fixture.py").write_text("# Synthetic source fingerprint fixture.\n")
        self.write_release("2026.11-stable.26")

    def write_release(self, revision, html_changes=None):
        (self.root / "manifest.json").write_text(json.dumps({"revision": revision}))
        build = {"revision": revision, "buildId": publisher.source_fingerprint(self.root), "canonicalId": publisher.CANONICAL_ID}
        if html_changes:
            build.update(html_changes)
        html = ('<!DOCTYPE html><html lang="es"><head><script>window.YGO_BUILD_MANIFEST='
                + json.dumps(build) + ';</script></head><body>Disposable fixture</body></html>\n').encode()
        self.manifest = {"schema": publisher.SCHEMA, "revision": revision,
                         "buildId": publisher.source_fingerprint(self.root),
                         "htmlSha256": hashlib.sha256(html).hexdigest(), "bytes": len(html), "htmlPath": publisher.HTML_PATH}
        (self.root / publisher.HTML_PATH).write_bytes(html)
        (self.root / publisher.MANIFEST_PATH).write_text(json.dumps(self.manifest))
        self.commit()

    def commit(self):
        command(self.root, "add", ".")
        command(self.root, "commit", "--quiet", "--allow-empty", "-m", "Synthetic fixture")
        self.source_commit = command(self.root, "rev-parse", "HEAD").decode().strip()

    def publish(self, **kwargs):
        return publisher.publish(self.root, self.source_commit, self.branch,
                                 _transport_url=str(self.remote), **kwargs)

    def remote_commit(self):
        result = subprocess.run(["git", "--git-dir", str(self.remote), "rev-parse", "--verify", publisher.FEED_REF],
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        return result.stdout.decode().strip() if result.returncode == 0 else None

    def remote_file(self, file):
        return command(self.remote, "show", publisher.FEED_REF + ":" + file)

    def snapshot(self):
        # Includes the default index, all refs/objects/config, and worktree bytes.
        return {str(file.relative_to(self.root)): hashlib.sha256(file.read_bytes()).hexdigest()
                for file in self.root.rglob("*") if file.is_file()}

    def expect_error(self, code, **kwargs):
        before, old_remote = self.snapshot(), self.remote_commit()
        with self.assertRaisesRegex(publisher.PublishError, "^" + code + "$"):
            self.publish(**kwargs)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(self.remote_commit(), old_remote)

    def next_release(self, number):
        self.branch = "entrega/analizador-yugioh-estable" + str(number)
        command(self.root, "switch", "--quiet", "-c", self.branch)
        self.write_release("2026.11-stable." + str(number))

    def append_remote_commit(self, files, modes=None, gitlinks=None):
        # A separate writer uses plumbing, without touching the source checkout.
        git = publisher.Git(self.remote, {
            "GIT_INDEX_FILE": str(self.directory / "competitor.index"),
            "GIT_AUTHOR_NAME": "Synthetic competitor", "GIT_COMMITTER_NAME": "Synthetic competitor",
            "GIT_AUTHOR_EMAIL": "synthetic@example.invalid", "GIT_COMMITTER_EMAIL": "synthetic@example.invalid"})
        previous = self.remote_commit()
        git.run("read-tree", previous)
        for name, data in files.items():
            digest = git.text("hash-object", "-w", "--stdin", data=data)
            git.run("update-index", "--add", "--cacheinfo", (modes or {}).get(name, "100644") + "," + digest + "," + name)
        for name, commit in (gitlinks or {}).items():
            git.run("update-index", "--add", "--cacheinfo", "160000," + commit + "," + name)
        tree = git.text("write-tree")
        commit = git.text("commit-tree", tree, "-p", previous, data=b"Synthetic concurrent writer\n")
        git.run("update-ref", publisher.FEED_REF, commit, previous)
        return commit

    def test_valid_publication_exact_tree_provenance_and_unchanged_source(self):
        before = self.snapshot()
        result = self.publish()
        self.assertEqual(result["status"], "PUBLISHED")
        self.assertEqual(self.remote_commit(), result["commit"])
        self.assertEqual(command(self.remote, "ls-tree", "--name-only", publisher.FEED_REF).decode().splitlines(),
                         [publisher.HTML_PATH, "app-version.json"])
        manifest = json.loads(self.remote_file("app-version.json"))
        self.assertEqual(manifest["sourceCommit"], self.source_commit)
        self.assertEqual(manifest["sourceBranch"], self.branch)
        self.assertEqual(manifest["htmlSha256"], self.manifest["htmlSha256"])
        self.assertEqual(self.remote_file(publisher.HTML_PATH), (self.root / publisher.HTML_PATH).read_bytes())
        self.assertEqual(self.snapshot(), before)

    def test_dry_run_writes_no_remote_ref_and_no_source_bytes(self):
        before = self.snapshot()
        result = self.publish(dry_run=True)
        self.assertEqual(result["status"], "DRY_RUN")
        self.assertEqual(result["files"], [publisher.HTML_PATH, "app-version.json"])
        self.assertIsNone(self.remote_commit())
        self.assertEqual(self.snapshot(), before)

    def test_dry_run_existing_feed_preserves_all_source_and_remote_bytes(self):
        self.publish()
        self.next_release(27)
        before, old_remote = self.snapshot(), self.remote_commit()
        self.assertEqual(self.publish(dry_run=True)["status"], "DRY_RUN")
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(self.remote_commit(), old_remote)

    def test_repeat_publication_is_a_noop(self):
        first = self.publish()
        before = self.snapshot()
        second = self.publish()
        self.assertEqual(second["status"], "UP_TO_DATE")
        self.assertEqual(first["commit"], second["commit"])
        self.assertEqual(self.snapshot(), before)

    def test_future_release_is_a_normal_child_and_preserves_optional_readme(self):
        self.publish()
        self.append_remote_commit({"README.md": b"Synthetic feed notes\n"})
        old = self.remote_commit()
        self.next_release(27)
        result = self.publish()
        self.assertEqual(command(self.remote, "rev-parse", result["commit"] + "^").decode().strip(), old)
        self.assertEqual(self.remote_file("README.md"), b"Synthetic feed notes\n")
        self.assertEqual(json.loads(self.remote_file("app-version.json"))["revision"], "2026.11-stable.27")

    def test_old_revision_cannot_downgrade_feed(self):
        self.publish()
        self.next_release(25)
        self.expect_error("OLDER_RELEASE")

    def test_same_revision_cannot_replace_another_build(self):
        self.publish()
        (self.root / "src/fixture.js").write_text("/* A different source build. */\n")
        self.write_release("2026.11-stable.26")
        self.expect_error("RELEASE_CONFLICT")

    def test_source_html_digest_size_and_header_must_match(self):
        for key, value, expected in [("htmlSha256", "f" * 64, "HTML_DIGEST_MISMATCH"),
                                     ("bytes", self.manifest["bytes"] + 1, "HTML_SIZE_MISMATCH")]:
            original = dict(self.manifest)
            changed = {**original, key: value}
            (self.root / publisher.MANIFEST_PATH).write_text(json.dumps(changed))
            self.commit()
            self.expect_error(expected)
            (self.root / publisher.MANIFEST_PATH).write_text(json.dumps(original))
            self.commit()
        self.write_release("2026.11-stable.26", {"buildId": "f" * 64})
        self.expect_error("HTML_BUILD_MISMATCH")

    def test_source_build_fingerprint_cannot_be_forged(self):
        (self.root / "src/fixture.js").write_text("/* Changed without regenerating the build. */\n")
        self.commit()
        self.expect_error("SOURCE_BUILD_MISMATCH")

    def test_index_flags_or_ignored_files_cannot_hide_uncommitted_source(self):
        command(self.root, "update-index", "--assume-unchanged", "src/fixture.js")
        (self.root / "src/fixture.js").write_text("/* Hidden uncommitted change. */\n")
        self.expect_error("SOURCE_BYTES_MISMATCH")
        command(self.root, "update-index", "--no-assume-unchanged", "src/fixture.js")
        command(self.root, "restore", "src/fixture.js")
        (self.root / ".git/info/exclude").write_text("src/ignored.js\n")
        (self.root / "src/ignored.js").write_text("/* Ignored source is still not committed. */\n")
        self.expect_error("SOURCE_BYTES_MISMATCH")

    def test_dirty_critical_worktree_and_index_are_rejected(self):
        file = self.root / publisher.HTML_PATH
        original = file.read_bytes()
        file.write_bytes(original + b"dirty")
        self.expect_error("DIRTY_SOURCE")
        command(self.root, "add", publisher.HTML_PATH)
        self.expect_error("DIRTY_SOURCE")
        file.write_bytes(original)
        command(self.root, "add", publisher.HTML_PATH)
        (self.root / "src/untracked.js").write_text("/* Uncommitted source. */\n")
        self.expect_error("DIRTY_SOURCE")

    def test_unrelated_staged_index_entry_is_preserved(self):
        (self.root / "unrelated-notes.txt").write_text("Unrelated staged work must survive.\n")
        command(self.root, "add", "unrelated-notes.txt")
        before = self.snapshot()
        self.assertEqual(self.publish()["status"], "PUBLISHED")
        self.assertEqual(self.snapshot(), before)
        self.assertIn("unrelated-notes.txt", command(self.root, "diff", "--cached", "--name-only").decode())

    def test_unexpected_source_branch_or_version_is_rejected(self):
        original = self.branch
        for branch in ["master", "entrega/analizador-yugioh-estable0", "entrega/analizador-yugioh-estable26/escape"]:
            self.branch = branch
            self.expect_error("INVALID_SOURCE_BRANCH")
        self.branch = "entrega/analizador-yugioh-estable27"
        self.expect_error("SOURCE_BRANCH_MISMATCH")
        self.branch = original
        self.write_release("2026.11-stable.27")
        self.expect_error("SOURCE_REVISION_MISMATCH")

    def test_detached_ci_checkout_and_safe_future_suffix_are_supported(self):
        self.branch += "-minor.1"
        command(self.root, "branch", "-m", self.branch)
        command(self.root, "switch", "--quiet", "--detach", self.source_commit)
        self.assertEqual(self.publish()["status"], "PUBLISHED")
        self.assertEqual(json.loads(self.remote_file("app-version.json"))["sourceBranch"], self.branch)

    def test_wrong_repository_and_wrong_source_commit_are_rejected(self):
        command(self.root, "remote", "set-url", "origin", "https://github.com/other/MODERN.git")
        self.expect_error("WRONG_REPOSITORY")
        command(self.root, "remote", "set-url", "origin", "https://github.com/socramgns/MODERN.git")
        real = self.source_commit
        self.source_commit = "a" * 40
        self.expect_error("SOURCE_HEAD_MISMATCH")
        self.source_commit = "not-a-commit"
        self.expect_error("INVALID_SOURCE_COMMIT")
        self.source_commit = real

    def test_feed_race_is_aborted_without_overwriting_competing_commit(self):
        self.publish()
        self.next_release(27)
        before = self.snapshot()
        winner = []
        with self.assertRaisesRegex(publisher.PublishError, "^FEED_CHANGED$"):
            self.publish(_before_push=lambda: winner.append(self.append_remote_commit({"README.md": b"Concurrent update\n"})))
        self.assertEqual(self.remote_commit(), winner[0])
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(json.loads(self.remote_file("app-version.json"))["revision"], "2026.11-stable.26")

    def test_remote_hook_rejection_does_not_modify_source_or_feed(self):
        hook = self.remote / "hooks/pre-receive"
        hook.write_text("#!/bin/sh\nexit 1\n")
        hook.chmod(0o700)
        self.expect_error("FEED_PUSH_REJECTED")

    def test_native_rules_and_unrelated_git_objects_survive_application_publication(self):
        self.publish()
        other_files = {
            "native-rules/manifest.json": b'{"schema":"synthetic-native-rule-fixture","sequence":1000}\n',
            "native-rules/scripts.json.gz": b"\x1f\x8b\x00Synthetic compressed bytes\x00\xff",
            "native-rules/COPYING": b"Synthetic licence notice must survive exactly\n",
            "native-rules/nested/source-index.json": b"[1,2,3]\n",
            "native-rules/source-link": b"nested/source-index.json",
            "README.md": b"Shared feed documentation\n",
            "unexpected.txt": b"Another publisher owns this file\n",
            "tools/check.sh": b"#!/bin/sh\nexit 0\n",
            "notes/line\nbreak.txt": b"Git paths need not fit a printed line\n",
        }
        self.append_remote_commit(other_files, modes={"tools/check.sh": "100755", "native-rules/source-link": "120000"},
                                  gitlinks={"other-component": self.remote_commit()})
        old = self.remote_commit()
        old_native_tree = command(self.remote, "rev-parse", old + ":native-rules")
        def unrelated_records(commit):
            records = command(self.remote, "ls-tree", "-rz", "--full-tree", commit).split(b"\0")
            return [record for record in records if record and record.split(b"\t", 1)[1]
                    not in {publisher.HTML_PATH.encode(), b"app-version.json"}]
        old_records = unrelated_records(old)
        self.next_release(27)
        before = self.snapshot()
        dry = self.publish(dry_run=True)
        self.assertEqual(dry["status"], "DRY_RUN")
        self.assertTrue(dry["otherFeedPathsPreserved"])
        self.assertEqual(self.remote_commit(), old)
        self.assertEqual(self.snapshot(), before)
        result = self.publish()
        self.assertEqual(result["status"], "PUBLISHED")
        self.assertEqual(unrelated_records(result["commit"]), old_records)
        self.assertEqual(command(self.remote, "rev-parse", result["commit"] + ":native-rules"), old_native_tree)
        for name, data in other_files.items():
            self.assertEqual(self.remote_file(name), data)
        self.assertEqual(command(self.remote, "diff-tree", "--no-commit-id", "--name-only", "-r", old, result["commit"]).decode().splitlines(),
                         [publisher.HTML_PATH, "app-version.json"])
        self.assertEqual(self.snapshot(), before)

    def test_application_files_still_require_regular_blob_modes(self):
        self.publish()
        self.append_remote_commit({publisher.HTML_PATH: self.remote_file(publisher.HTML_PATH)},
                                  modes={publisher.HTML_PATH: "120000"})
        self.next_release(27)
        self.expect_error("UNEXPECTED_FEED_PATH")

    def test_corrupt_published_feed_is_rejected(self):
        self.publish()
        self.append_remote_commit({publisher.HTML_PATH: b"Corrupted HTML\n"})
        self.next_release(27)
        self.expect_error("HTML_SIZE_MISMATCH")

    def test_duplicate_or_unsafe_manifest_metadata_is_rejected(self):
        for patch, expected in [({"htmlPath": "../Analizador_YuGiOh.html"}, "INVALID_HTML_PATH"),
                                ({"sourceCommit": "wrong", "sourceBranch": self.branch}, "INVALID_SOURCE_COMMIT"),
                                ({"downloadUrl": "https://evil.example/a.html"}, "UNEXPECTED_MANIFEST_FIELD")]:
            (self.root / publisher.MANIFEST_PATH).write_text(json.dumps({**self.manifest, **patch}))
            self.commit()
            self.expect_error(expected)
        text = json.dumps(self.manifest)[:-1] + ',"bytes":1}'
        (self.root / publisher.MANIFEST_PATH).write_text(text)
        self.commit()
        self.expect_error("DUPLICATE_MANIFEST_KEY")

    def test_checkout_authentication_is_not_exposed_in_results(self):
        secret = "AUTHORIZATION: basic SYNTHETIC-SECRET-DO-NOT-LOG"
        command(self.root, "config", "http.https://github.com/.extraheader", secret)
        before = self.snapshot()
        result = self.publish()
        self.assertNotIn(secret, json.dumps(result))
        self.assertEqual(self.snapshot(), before)

    def test_cli_rejects_pull_requests_and_mismatched_github_source(self):
        for environment, code in [({"GITHUB_EVENT_NAME": "pull_request"}, "PUSH_EVENT_REQUIRED"),
                                  ({"GITHUB_REPOSITORY": "other/MODERN"}, "WRONG_REPOSITORY"),
                                  ({"GITHUB_SHA": "f" * 40}, "SOURCE_HEAD_MISMATCH")]:
            before = self.snapshot()
            variables = {**os.environ, "GITHUB_ACTIONS": "true", "GITHUB_EVENT_NAME": "push",
                         "GITHUB_REPOSITORY": publisher.REPOSITORY, "GITHUB_SHA": self.source_commit,
                         "GITHUB_REF": "refs/heads/" + self.branch, "GITHUB_REF_NAME": self.branch, **environment}
            result = subprocess.run([os.sys.executable, str(ROOT / "tools/publish_update_feed.py"),
                                     "--root", str(self.root), "--source-commit", self.source_commit,
                                     "--source-branch", self.branch, "--dry-run"],
                                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=variables)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["code"], code)
            self.assertEqual(self.snapshot(), before)
            self.assertIsNone(self.remote_commit())


if __name__ == "__main__":
    unittest.main(verbosity=2)
