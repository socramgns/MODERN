#!/usr/bin/env python3
"""Publish a verified same-core packet to the fixed native rules feed.

The default is a dry run. Only --publish permits a normal Git push. The caller's
checkout, index and refs are never updated. A private transport hook exists only
for offline tests; the command line always uses socramgns/MODERN over HTTPS.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("_native_feed_git", ROOT / "tools/publish_update_feed.py")
_helper = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_helper)
Git, PublishError, require = _helper.Git, _helper.PublishError, _helper.require
_profile_spec = importlib.util.spec_from_file_location("_native_core_profile", ROOT / "tools/native_core_profile.py")
profiles = importlib.util.module_from_spec(_profile_spec)
_profile_spec.loader.exec_module(profiles)

REPOSITORY = "socramgns/MODERN"
REMOTE = "https://github.com/" + REPOSITORY + ".git"
BRANCH = "actualizaciones/analizador-yugioh"
REF = "refs/heads/" + BRANCH
PREFIX = "native-rules/"
COMPRESSED = ("card-data.json.gz", "scripts.json.gz", "script-sources.json.gz")
PUBLISHED = {*COMPRESSED, "manifest.json", "COPYING", "CardScripts-README.md", "README.md", "source-validation.json"}
CHECKS = ["DRAW_AND_RECOVERY", "EMPTY_DECK_RESTRICTION", "XYZ_MATERIALS"]
SHA = re.compile(r"[0-9a-f]{64}\Z")
COMMIT = re.compile(r"[0-9a-f]{40}\Z")
MAX_JSON = 2 * 1024 * 1024
MAX_RESOURCE = 32 * 1024 * 1024
BOT = {"GIT_AUTHOR_NAME": "github-actions[bot]", "GIT_COMMITTER_NAME": "github-actions[bot]",
       "GIT_AUTHOR_EMAIL": "41898282+github-actions[bot]@users.noreply.github.com",
       "GIT_COMMITTER_EMAIL": "41898282+github-actions[bot]@users.noreply.github.com"}


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")


def parse(raw):
    require(len(raw) <= MAX_JSON, "JSON_TOO_LARGE")
    def unique(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result and key not in {"__proto__", "constructor", "prototype"}, "UNSAFE_JSON_KEY")
            result[key] = value
        return result
    def invalid(_value):
        raise PublishError("INVALID_JSON_NUMBER")
    try:
        result = json.loads(raw.decode("utf-8"), object_pairs_hook=unique, parse_constant=invalid)
    except (UnicodeError, json.JSONDecodeError) as cause:
        raise PublishError("INVALID_JSON") from cause
    require(isinstance(result, dict), "INVALID_JSON_OBJECT")
    return result


def read_regular(path, limit):
    require(path.is_file() and not path.is_symlink(), "UNSAFE_SOURCE_FILE")
    require(0 < path.stat().st_size <= limit, "SOURCE_FILE_SIZE")
    return path.read_bytes()


def validate_release(release):
    require(release.get("schema") == "ygo-native-rules-release/v1", "INVALID_RELEASE_SCHEMA")
    require(type(release.get("sequence")) is int and 1 <= release["sequence"] <= 9007199254740991, "INVALID_SEQUENCE")
    require(release.get("nativeApi") == [11, 0], "INVALID_NATIVE_API")
    binding = release.get("binding")
    require(isinstance(binding, dict) and set(binding) == {"coreHash", "sdkHash", "scriptsCommit", "scriptsManifestHash", "cardDataHash", "protocolVersion"}, "INVALID_BINDING")
    for name in ["coreHash", "sdkHash", "scriptsManifestHash", "cardDataHash"]:
        require(isinstance(binding[name], str) and SHA.fullmatch(binding[name]), "INVALID_BINDING_HASH")
    require(isinstance(binding["scriptsCommit"], str) and COMMIT.fullmatch(binding["scriptsCommit"]), "INVALID_SCRIPTS_COMMIT")
    require(binding["protocolVersion"] == "ocgcore-wasm/0.1.7-api11.0-local-patched", "NEW_HTML_REQUIRED")
    require(isinstance(release.get("cardDataCommit"), str) and COMMIT.fullmatch(release["cardDataCommit"]), "INVALID_DATA_COMMIT")
    require(release.get("scope") == {"officialPoolVerified": False, "competitiveProvisional": True}, "INVALID_SCOPE")
    files = release.get("files")
    require(isinstance(files, dict) and set(files) == set(COMPRESSED), "INVALID_RESOURCE_SET")
    total = 0
    for row in files.values():
        require(isinstance(row, dict) and type(row.get("bytes")) is int and 0 < row["bytes"] <= MAX_RESOURCE, "INVALID_RESOURCE_SIZE")
        require(isinstance(row.get("sha256"), str) and SHA.fullmatch(row["sha256"]), "INVALID_RESOURCE_HASH")
        total += row["bytes"]
    require(total <= 48 * 1024 * 1024, "INVALID_TOTAL_RESOURCE_SIZE")
    notices = release.get("notices")
    require(isinstance(notices, dict) and set(notices) == {"COPYING", "README"}
            and all(isinstance(value, str) and 0 < len(value.encode("utf-8")) <= 256 * 1024 for value in notices.values()), "INVALID_NOTICES")
    return release


def packet_files(directory, validation, root):
    directory = Path(directory).resolve()
    manifest_raw = read_regular(directory / "manifest.json", MAX_JSON)
    release = validate_release(parse(manifest_raw))
    report_raw = read_regular(Path(validation), MAX_JSON)
    report = parse(report_raw)
    require(report.get("schema") == "ygo-native-rules-verification/v1" and report.get("pass") is True, "INVALID_VALIDATION_REPORT")
    require(report.get("manifestSha256") == sha(manifest_raw) and report.get("binding") == release["binding"], "VALIDATION_BINDING_MISMATCH")
    probe = report.get("nativeProbe")
    require(isinstance(probe, dict) and probe.get("pass") is True and probe.get("checks") == 3
            and probe.get("freshReplays") == 3 and probe.get("checkNames") == CHECKS
            and probe.get("universalCertified") is False, "INCOMPLETE_NATIVE_VALIDATION")
    descriptors = report.get("files")
    require(isinstance(descriptors, dict) and set(descriptors) == set(COMPRESSED), "VALIDATION_FILE_SET")
    resources = {}
    for name in COMPRESSED:
        row = release["files"][name]
        raw = read_regular(directory / name, MAX_RESOURCE)
        descriptor = {"bytes": len(raw), "sha256": sha(raw)}
        require(descriptor == {"bytes": row["bytes"], "sha256": row["sha256"]}, "RESOURCE_BYTES_MISMATCH")
        require(descriptors[name] == descriptor, "VALIDATION_RESOURCE_MISMATCH")
        resources[name] = raw
    vendor = root / "src/vendor/ocgcore"
    receipt = parse(read_regular(vendor / "source-receipt.json", MAX_JSON))
    require(sha(read_regular(vendor / "core.sync.wasm", MAX_RESOURCE)) == receipt.get("wasmSha256") == release["binding"]["coreHash"], "CORE_BINDING_MISMATCH")
    executed = report.get("executedArtifacts")
    require(isinstance(executed, dict) and executed.get("coreHash") == receipt["wasmSha256"], "EXECUTED_ARTIFACT_MISMATCH")
    for name in ["sdk.browser.js", "sdk.node.mjs"]:
        row = receipt.get("sdkArtifacts", {}).get(name, {})
        raw = read_regular(vendor / name, MAX_RESOURCE)
        require(len(raw) == row.get("bytes") and sha(raw) == row.get("sha256"), "SDK_BINDING_MISMATCH")
        require(executed.get(name) == {"bytes": row["bytes"], "sha256": row["sha256"]}, "EXECUTED_ARTIFACT_MISMATCH")
    require(receipt["sdkArtifacts"]["sdk.browser.js"]["sha256"] == release["binding"]["sdkHash"], "SDK_BINDING_MISMATCH")
    readme = ("# Datos y efectos compatibles del analizador\n\n"
              "Este directorio contiene datos técnicos y fuentes Lua para el mismo núcleo y SDK del HTML.\n"
              "El cliente verifica los recursos completos y ejecuta tres regresiones nativas antes de instalarlos.\n"
              "Estas regresiones no certifican todos los efectos ni las cinco mejores jugadas posibles.\n"
              "La puntuación competitiva permanece provisional; no se certifica un pool oficial fechado.\n\n"
              "`scripts.json.gz` contiene las fuentes Lua completas. `COPYING` y `CardScripts-README.md`\n"
              "conservan los avisos de origen. La licencia global de la aplicación no cambia.\n"
              "La procedencia y estado de los datos técnicos constan en el manifiesto de recursos.\n")
    resources.update({"manifest.json": manifest_raw, "COPYING": release["notices"]["COPYING"].encode("utf-8"),
                      "CardScripts-README.md": release["notices"]["README"].encode("utf-8"),
                      "README.md": readme.encode("utf-8"), "source-validation.json": json_bytes(report)})
    require(set(resources) == PUBLISHED, "INVALID_PUBLISHED_SET")
    return release, resources


def remote_commit(git, ref=REF):
    answer = git.text("ls-remote", "--heads", "origin", ref, code="FEED_READ_FAILED")
    if not answer:
        return None
    pieces = answer.split()
    require(len(pieces) == 2 and COMMIT.fullmatch(pieces[0]) and pieces[1] == ref, "INVALID_FEED_REF")
    return pieces[0]


def previous(git, commit):
    git.run("fetch", "--no-tags", "--no-write-fetch-head", "--no-recurse-submodules", "--no-auto-maintenance", "origin", commit, code="FEED_FETCH_FAILED")
    answer = git.run("show", commit + ":native-rules/manifest.json", optional=True)
    if answer.returncode:
        # An existing application-only feed is a valid initial native-feed base.
        require(not git.run("ls-tree", "-r", "--name-only", commit, "--", PREFIX).stdout, "INCOMPLETE_EXISTING_NATIVE_FEED")
        return None
    entries = git.run("ls-tree", "-rz", commit, "--", PREFIX).stdout.split(b"\0")
    found = set()
    for entry in entries:
        if not entry:
            continue
        header, path = entry.split(b"\t", 1)
        mode, kind, _digest = header.split()
        require(mode == b"100644" and kind == b"blob" and path in {(PREFIX + name).encode() for name in PUBLISHED}, "UNEXPECTED_EXISTING_NATIVE_PATH")
        found.add(path)
    require(found == {(PREFIX + name).encode() for name in PUBLISHED}, "INCOMPLETE_EXISTING_NATIVE_FEED")
    return validate_release(parse(answer.stdout))


def verify_previous_resources(git, commit, release, resources):
    require(git.run("show", commit + ":native-rules/manifest.json").stdout == resources["manifest.json"], "SEQUENCE_CONFLICT")
    for name in COMPRESSED:
        raw = git.run("show", commit + ":native-rules/" + name, code="INCOMPLETE_EXISTING_NATIVE_FEED").stdout
        require(len(raw) == release["files"][name]["bytes"] and sha(raw) == release["files"][name]["sha256"], "EXISTING_RESOURCE_CORRUPT")
    for name in ["COPYING", "CardScripts-README.md"]:
        require(git.run("show", commit + ":native-rules/" + name).stdout == resources[name], "EXISTING_NOTICE_CORRUPT")


def publish(root, directory, validation, dry_run=True, *, core_profile=None, bootstrap=False,
            _transport_url=None, _before_push=None, _after_ref_check=None):
    """Validate and prepare/publish. Private hooks are only for local tests."""
    root = Path(root).resolve()
    release, resources = packet_files(directory, validation, root)
    try:
        selection = profiles.load(root, core_profile, _allow_synthetic_legacy=_transport_url is not None)
        profiles.require_release_family(release, selection)
    except ValueError as cause:
        raise PublishError(str(cause)) from cause
    require(not bootstrap or selection['explicitProfile'], "BOOTSTRAP_REQUIRES_CORE_PROFILE")
    branch = selection['branch']
    ref = "refs/heads/" + branch
    source = Git(root)
    require(source.text("config", "--get", "remote.origin.url", optional=True) in {REMOTE, REMOTE[:-4]}, "WRONG_REPOSITORY")
    headers = source.text("config", "--get-all", "http.https://github.com/.extraheader", optional=True).splitlines()
    auth = {"GIT_CONFIG_COUNT": str(len(headers))}
    for index, header in enumerate(headers):
        auth["GIT_CONFIG_KEY_" + str(index)] = "http.https://github.com/.extraheader"
        auth["GIT_CONFIG_VALUE_" + str(index)] = header
    with tempfile.TemporaryDirectory(prefix="ygo-native-feed-") as temporary_name:
        temporary = Path(temporary_name)
        bare = temporary / "repository.git"
        bare.mkdir()
        git = Git(bare, {**auth, **BOT, "GIT_INDEX_FILE": str(temporary / "feed.index")})
        git.run("init", "--bare", "--quiet")
        git.run("remote", "add", "origin", _transport_url or REMOTE)
        old_commit = remote_commit(git, ref)
        legacy_commit = remote_commit(git) if selection['explicitProfile'] else old_commit
        if bootstrap:
            require(old_commit is None, "BOOTSTRAP_BRANCH_EXISTS")
            require(release['sequence'] == 1, "BOOTSTRAP_SEQUENCE_MUST_BE_ONE")
            require(legacy_commit is not None, "BOOTSTRAP_LEGACY_BRANCH_MISSING")
        elif selection['explicitProfile']:
            require(old_commit is not None, "BOOTSTRAP_REQUIRED")
        old = previous(git, old_commit) if old_commit else None
        if old:
            try:
                profiles.require_release_family(old, selection)
            except ValueError as cause:
                raise PublishError(str(cause)) from cause
        elif old_commit and selection['explicitProfile']:
            raise PublishError("INCOMPLETE_EXISTING_NATIVE_FEED")
        base_commit = legacy_commit if bootstrap else old_commit
        if bootstrap:
            git.run("fetch", "--no-tags", "--no-write-fetch-head", "--no-recurse-submodules", "--no-auto-maintenance", "origin", base_commit, code="FEED_FETCH_FAILED")
        result = {"schema": "ygo-native-rules-publication/v1", "pass": True, "dryRun": dry_run,
                  "published": False, "branch": branch, "repository": REPOSITORY,
                  "sequence": release["sequence"], "manifestSha256": sha(resources["manifest.json"]),
                  "binding": release["binding"], "previousCommit": old_commit,
                  "bootstrap": bool(bootstrap), "baseCommit": base_commit,
                  "legacyCommit": legacy_commit,
                  "nativeCompatibilityFamily": selection['nativeCompatibilityFamily'],
                  "applicationFilesPreserved": True, "files": sorted(PREFIX + name for name in resources)}
        if old:
            require(release["sequence"] >= old["sequence"], "SEQUENCE_DOWNGRADE")
            if release["sequence"] == old["sequence"]:
                verify_previous_resources(git, old_commit, release, resources)
                return {**result, "status": "UP_TO_DATE", "commit": old_commit}
            # Core or protocol changes belong to a new HTML, not this feed.
            require(all(old["binding"][key] == release["binding"][key] for key in ["coreHash", "sdkHash", "protocolVersion"]), "NEW_HTML_REQUIRED")
        if base_commit:
            git.run("read-tree", base_commit)
            if bootstrap:
                # Reset this namespace in the temporary index only. Every other
                # mode, object and path is retained from the legacy commit.
                paths = git.run("ls-files", "-z", "--", PREFIX).stdout
                if paths:
                    removals = b''.join(b'0 ' + b'0' * 40 + b'\t' + path + b'\0'
                                        for path in paths.split(b'\0') if path)
                    git.run("update-index", "-z", "--index-info", data=removals)
        else:
            git.run("read-tree", "--empty")
        for name, data in sorted(resources.items()):
            digest = git.text("hash-object", "-w", "--stdin", data=data)
            git.run("update-index", "--add", "--cacheinfo", "100644," + digest + "," + PREFIX + name)
        tree = git.text("write-tree")
        if base_commit:
            changed = git.run("diff-tree", "-r", "--no-commit-id", "--name-only", "-z", base_commit, tree).stdout.split(b"\0")
            require(all(not name or (name.startswith(PREFIX.encode()) if bootstrap else name in {(PREFIX + item).encode() for item in PUBLISHED}) for name in changed), "UNEXPECTED_FEED_CHANGE")
            # Verify exact mode/object/path equality for every protected path.
            before = [row for row in git.run("ls-tree", "-rz", base_commit).stdout.split(b"\0") if row and not row.split(b"\t", 1)[1].startswith(PREFIX.encode())]
            after = [row for row in git.run("ls-tree", "-rz", tree).stdout.split(b"\0") if row and not row.split(b"\t", 1)[1].startswith(PREFIX.encode())]
            require(before == after, "APPLICATION_TREE_CHANGED")
        parents = ["-p", base_commit] if base_commit else []
        commit = git.text("commit-tree", tree, *parents,
                          data=("Publish verified native rules " + str(release["sequence"]) + "\n\nmanifestSha256: " + result["manifestSha256"] + "\n").encode())
        result.update({"commit": commit, "status": "DRY_RUN" if dry_run else "PUBLISHED"})
        if dry_run:
            return result
        if _before_push:
            _before_push()
        require(remote_commit(git, ref) == old_commit, "FEED_CHANGED")
        if selection['explicitProfile']:
            require(remote_commit(git) == legacy_commit, "LEGACY_FEED_CHANGED")
        if _after_ref_check:
            _after_ref_check()
        if selection['explicitProfile']:
            require(remote_commit(git) == legacy_commit, "LEGACY_FEED_CHANGED")
        # A writer racing after this comparison is rejected by ordinary fast-forward rules.
        git.run("push", "--porcelain", "origin", commit + ":" + ref, code="FEED_PUSH_REJECTED")
        return {**result, "published": True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--validation", type=Path, required=True)
    parser.add_argument("--core-profile", type=Path, help="Explicit canonical vendor profile for a separate core channel.")
    parser.add_argument("--bootstrap", action="store_true", help="Create sequence one from the unchanged legacy branch.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--publish", action="store_true", help="Permit a normal push to the fixed feed branch.")
    mode.add_argument("--dry-run", action="store_true", help="Validate and prepare without publishing (default).")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    try:
        if os.environ.get("GITHUB_ACTIONS") == "true":
            require(os.environ.get("GITHUB_REPOSITORY") == REPOSITORY, "WRONG_REPOSITORY")
            require(os.environ.get("GITHUB_EVENT_NAME") in {"schedule", "workflow_dispatch", "push"}, "INVALID_PUBLICATION_EVENT")
        result = publish(args.root, args.directory, args.validation, dry_run=not args.publish,
                         core_profile=args.core_profile, bootstrap=args.bootstrap)
    except (PublishError, OSError, UnicodeError, json.JSONDecodeError) as cause:
        result = {"schema": "ygo-native-rules-publication/v1", "pass": False, "published": False,
                  "dryRun": not args.publish, "status": "ERROR", "code": str(cause) if isinstance(cause, PublishError) else "INVALID_PACKET_OR_GIT_IO"}
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_bytes(json_bytes(result))
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    return 0 if result["pass"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
