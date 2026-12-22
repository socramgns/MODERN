#!/usr/bin/env python3
"""Publish a verified standalone release to the dedicated application feed.

All write operations use a temporary bare repository and temporary index. Source
checkout authentication is passed privately in Git's environment, never printed.
The only remote write is a normal, non-force push to the fixed feed branch.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

REPOSITORY = "socramgns/MODERN"
FEED_BRANCH = "actualizaciones/analizador-yugioh"
FEED_REF = "refs/heads/" + FEED_BRANCH
HTML_PATH = "Analizador_YuGiOh.html"
MANIFEST_PATH = "updates/app-version.json"
SCHEMA = "ygo-application-release/v1"
CANONICAL_ID = "ygo-alpha-1263-canonical-release"
MAX_HTML_BYTES = 64 * 1024 * 1024
SHA256 = re.compile(r"[a-f0-9]{64}\Z")
COMMIT = re.compile(r"[a-f0-9]{40}\Z")
SOURCE_BRANCH = re.compile(r"entrega/analizador-yugioh-estable([1-9][0-9]*)(?:[._-][A-Za-z0-9._-]+)?\Z")
KNOWN_URLS = {"https://github.com/socramgns/MODERN", "https://github.com/socramgns/MODERN.git",
              "git@github.com:socramgns/MODERN.git", "ssh://git@github.com/socramgns/MODERN.git"}


class PublishError(ValueError):
    """A stable, non-sensitive error suitable for CI output."""


def require(value, code):
    if not value:
        raise PublishError(code)


class Git:
    def __init__(self, root, environment=None):
        self.root = Path(root)
        self.environment = dict(os.environ)
        # Never refresh the user's index as a side effect of read-only status.
        self.environment["GIT_OPTIONAL_LOCKS"] = "0"
        self.environment["GIT_TERMINAL_PROMPT"] = "0"
        for key in ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES"]:
            self.environment.pop(key, None)
        self.environment.update(environment or {})

    def run(self, *arguments, data=None, optional=False, code="GIT_COMMAND_FAILED"):
        result = subprocess.run(["git", "-C", str(self.root), *arguments], input=data,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=self.environment)
        if result.returncode and not optional:
            # Git errors can include authentication details. Keep them private.
            raise PublishError(code)
        return result

    def text(self, *arguments, **options):
        return self.run(*arguments, **options).stdout.decode("utf-8").strip()


def revision(value):
    require(isinstance(value, str) and len(value) <= 100, "INVALID_REVISION")
    match = re.fullmatch(r"(\d{4})\.(0[1-9]|1[0-2])-stable\.([1-9]\d*(?:\.\d+)*)", value, re.ASCII)
    require(match, "INVALID_REVISION")
    parts = tuple(map(int, [match[1], match[2], *match[3].split(".")]))
    require(all(part <= 9007199254740991 for part in parts), "INVALID_REVISION")
    return parts


def compare_revision(left, right):
    a, b = revision(left), revision(right)
    length = max(len(a), len(b))
    a, b = a + (0,) * (length - len(a)), b + (0,) * (length - len(b))
    return (a > b) - (a < b)


def json_data(raw):
    require(len(raw) <= 16384, "MANIFEST_TOO_LARGE")

    def unique(pairs):
        out = {}
        for key, value in pairs:
            require(key not in out, "DUPLICATE_MANIFEST_KEY")
            out[key] = value
        return out

    try:
        result = json.loads(raw.decode("utf-8"), object_pairs_hook=unique)
    except (UnicodeError, json.JSONDecodeError) as error:
        raise PublishError("INVALID_MANIFEST_JSON") from error
    require(isinstance(result, dict), "INVALID_MANIFEST")
    return result


def validate_manifest(manifest, published=False):
    require(manifest.get("schema") == SCHEMA, "INVALID_MANIFEST_SCHEMA")
    parts = revision(manifest.get("revision"))
    for key in ["buildId", "htmlSha256"]:
        require(isinstance(manifest.get(key), str) and SHA256.fullmatch(manifest[key]), "INVALID_" + key.upper())
    require(type(manifest.get("bytes")) is int and 0 < manifest["bytes"] <= MAX_HTML_BYTES, "INVALID_HTML_SIZE")
    require(manifest.get("htmlPath") == HTML_PATH, "INVALID_HTML_PATH")
    allowed = {"schema", "revision", "buildId", "htmlSha256", "bytes", "htmlPath", "version", "sourceCommit", "sourceBranch"}
    require(set(manifest) <= allowed, "UNEXPECTED_MANIFEST_FIELD")
    if "version" in manifest:
        require(isinstance(manifest["version"], str) and 0 < len(manifest["version"]) <= 120, "INVALID_VERSION")
    if published or "sourceCommit" in manifest or "sourceBranch" in manifest:
        require(isinstance(manifest.get("sourceCommit"), str) and COMMIT.fullmatch(manifest["sourceCommit"]), "INVALID_SOURCE_COMMIT")
        branch = manifest.get("sourceBranch")
        match = SOURCE_BRANCH.fullmatch(branch) if isinstance(branch, str) and len(branch) <= 200 else None
        require(match, "INVALID_SOURCE_BRANCH")
        require(int(match[1]) == parts[2], "SOURCE_REVISION_MISMATCH")
    return manifest


def validate_html(raw, manifest):
    require(len(raw) == manifest["bytes"], "HTML_SIZE_MISMATCH")
    require(hashlib.sha256(raw).hexdigest() == manifest["htmlSha256"], "HTML_DIGEST_MISMATCH")
    try:
        html = raw.decode("utf-8")
    except UnicodeError as error:
        raise PublishError("INVALID_HTML_UTF8") from error
    require(re.match(r"\s*<!doctype html>", html, re.I)
            and re.search(r"<html(?:\s|>)", html, re.I)
            and re.search(r"<head(?:\s|>)", html, re.I)
            and re.search(r"<body(?:\s|>)", html, re.I)
            and re.search(r"</body>\s*</html>\s*\Z", html, re.I), "INVALID_HTML_SHAPE")
    matches = list(re.finditer(r"<script\b[^>]*>\s*window\.YGO_BUILD_MANIFEST\s*=\s*", html, re.I))
    require(len(matches) == 1, "INVALID_HTML_BUILD_HEADER")
    start = matches[0].end()
    try:
        build, length = json.JSONDecoder().raw_decode(html[start:start + 131072])
    except json.JSONDecodeError as error:
        raise PublishError("INVALID_HTML_BUILD_JSON") from error
    require(isinstance(build, dict) and re.match(r"\s*;", html[start + length:start + length + 80]), "INVALID_HTML_BUILD_JSON")
    require(build.get("canonicalId") == CANONICAL_ID, "WRONG_HTML_APPLICATION")
    require(build.get("buildId") == manifest["buildId"] and build.get("revision") == manifest["revision"], "HTML_BUILD_MISMATCH")
    return build


def source_fingerprint(root, git=None, commit=None):
    result = hashlib.sha256()
    tracked = {}
    if git is not None:
        for record in git.run("ls-tree", "-rz", "--full-tree", commit, "--", "manifest.json", "tools", "src").stdout.split(b"\0"):
            if not record:
                continue
            header, name = record.split(b"\t", 1)
            mode, kind, digest = header.decode().split()
            name = name.decode("utf-8")
            if "__pycache__" not in Path(name).parts:
                require(mode in {"100644", "100755"} and kind == "blob", "UNSAFE_SOURCE_PATH")
                tracked[name] = digest
    seen = set()
    files = [root / "manifest.json"] + sorted((root / "tools").rglob("*")) + sorted((root / "src").rglob("*"))
    for path in files:
        if path.is_file() and "__pycache__" not in path.parts:
            require(not path.is_symlink() and path.resolve().is_relative_to(root), "UNSAFE_SOURCE_PATH")
            name, data = str(path.relative_to(root)), path.read_bytes()
            if git is not None:
                # Compare Git object identity too: status flags such as
                # assume-unchanged and ignored files cannot hide source changes.
                identity = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data, usedforsecurity=False).hexdigest()
                require(tracked.get(name) == identity, "SOURCE_BYTES_MISMATCH")
            seen.add(name)
            result.update(name.encode() + b"\0" + data + b"\0")
    if git is not None:
        require(seen == set(tracked), "SOURCE_BYTES_MISMATCH")
    return result.hexdigest()


def source_release(root, source_commit, source_branch):
    git = Git(root)
    require(COMMIT.fullmatch(source_commit or ""), "INVALID_SOURCE_COMMIT")
    branch_match = SOURCE_BRANCH.fullmatch(source_branch or "")
    require(branch_match and len(source_branch) <= 200, "INVALID_SOURCE_BRANCH")
    require(git.text("config", "--get", "remote.origin.url", optional=True) in KNOWN_URLS, "WRONG_REPOSITORY")
    require(git.text("rev-parse", "HEAD") == source_commit, "SOURCE_HEAD_MISMATCH")
    actual_branch = git.text("symbolic-ref", "--quiet", "--short", "HEAD", optional=True)
    require(not actual_branch or actual_branch == source_branch, "SOURCE_BRANCH_MISMATCH")
    require(git.text("rev-parse", "--show-toplevel") == str(root), "INVALID_SOURCE_ROOT")
    critical = [HTML_PATH, MANIFEST_PATH, "manifest.json", "src", "tools", ".github/workflows/verify-html.yml", "tests/run_all.py"]
    require(not git.text("status", "--porcelain=v1", "--untracked-files=all", "--", *critical), "DIRTY_SOURCE")
    for file in [HTML_PATH, MANIFEST_PATH, "manifest.json"]:
        path = root / file
        require(path.is_file() and not path.is_symlink(), "MISSING_SOURCE_FILE")
        if file in {HTML_PATH, MANIFEST_PATH}:
            require(path.stat().st_size <= (MAX_HTML_BYTES if file == HTML_PATH else 16384), "SOURCE_FILE_TOO_LARGE")
        require(git.run("show", source_commit + ":" + file).stdout == path.read_bytes(), "SOURCE_BYTES_MISMATCH")
    manifest = validate_manifest(json_data((root / MANIFEST_PATH).read_bytes()))
    require(int(branch_match[1]) == revision(manifest["revision"])[2], "SOURCE_REVISION_MISMATCH")
    if "sourceCommit" in manifest:
        require(manifest["sourceCommit"] == source_commit and manifest["sourceBranch"] == source_branch, "SOURCE_METADATA_MISMATCH")
    project = json.loads((root / "manifest.json").read_text())
    require(project.get("revision") == manifest["revision"], "PROJECT_REVISION_MISMATCH")
    require(source_fingerprint(root, git, source_commit) == manifest["buildId"], "SOURCE_BUILD_MISMATCH")
    require((root / HTML_PATH).stat().st_size == manifest["bytes"], "HTML_SIZE_MISMATCH")
    html = (root / HTML_PATH).read_bytes()
    validate_html(html, manifest)
    manifest = {**manifest, "sourceCommit": source_commit, "sourceBranch": source_branch}
    return git, manifest, html


def remote_commit(git):
    output = git.text("ls-remote", "--heads", "origin", FEED_REF, code="FEED_READ_FAILED")
    if not output:
        return None
    fields = output.split()
    require(len(fields) == 2 and COMMIT.fullmatch(fields[0]) and fields[1] == FEED_REF, "INVALID_REMOTE_FEED_REF")
    return fields[0]


def previous_release(git, commit):
    git.run("fetch", "--no-tags", "--no-write-fetch-head", "--no-recurse-submodules", "--no-auto-maintenance", "origin", commit, code="FEED_FETCH_FAILED")
    entries = {}
    # Inspect only the two paths owned by this publisher. Other channels may
    # share this branch; their blobs, modes, trees and submodule references must
    # survive untouched, without being interpreted as application files.
    for record in git.run("ls-tree", "-z", "--full-tree", commit, "--", "app-version.json", HTML_PATH).stdout.split(b"\0"):
        if not record:
            continue
        header, name = record.split(b"\t", 1)
        mode, kind, digest = header.decode().split()
        name = name.decode("utf-8")
        require(name in {"app-version.json", HTML_PATH} and mode == "100644" and kind == "blob", "UNEXPECTED_FEED_PATH")
        entries[name] = digest
    require({"app-version.json", HTML_PATH} <= set(entries), "INCOMPLETE_FEED")
    require(int(git.text("cat-file", "-s", entries["app-version.json"])) <= 16384, "MANIFEST_TOO_LARGE")
    require(int(git.text("cat-file", "-s", entries[HTML_PATH])) <= MAX_HTML_BYTES, "INVALID_HTML_SIZE")
    manifest = validate_manifest(json_data(git.run("show", commit + ":app-version.json").stdout), published=True)
    validate_html(git.run("show", commit + ":" + HTML_PATH).stdout, manifest)
    return manifest, entries


def publish(root, source_commit, source_branch, dry_run=False, *, _transport_url=None, _before_push=None):
    """Validate source and publish. Private hooks support isolated, offline tests."""
    root = Path(root).resolve()
    source_git, manifest, html = source_release(root, source_commit, source_branch)
    # actions/checkout stores its built-in GITHUB_TOKEN in this local extraheader.
    # Carry it to the temporary repository through private environment config.
    headers = source_git.text("config", "--get-all", "http.https://github.com/.extraheader", optional=True).splitlines()
    auth = {"GIT_CONFIG_COUNT": str(len(headers))}
    for index, header in enumerate(headers):
        auth["GIT_CONFIG_KEY_" + str(index)] = "http.https://github.com/.extraheader"
        auth["GIT_CONFIG_VALUE_" + str(index)] = header
    with tempfile.TemporaryDirectory(prefix="ygo-application-feed-") as directory:
        temporary = Path(directory)
        repository = temporary / "repository.git"
        repository.mkdir()
        environment = {**auth, "GIT_INDEX_FILE": str(temporary / "feed.index"),
                       "GIT_AUTHOR_NAME": "github-actions[bot]", "GIT_COMMITTER_NAME": "github-actions[bot]",
                       "GIT_AUTHOR_EMAIL": "41898282+github-actions[bot]@users.noreply.github.com",
                       "GIT_COMMITTER_EMAIL": "41898282+github-actions[bot]@users.noreply.github.com"}
        git = Git(repository, environment)
        git.run("init", "--bare", "--quiet")
        git.run("remote", "add", "origin", _transport_url or source_git.text("config", "--get", "remote.origin.url"))
        old_commit = remote_commit(git)
        if old_commit:
            old, _entries = previous_release(git, old_commit)
            comparison = compare_revision(manifest["revision"], old["revision"])
            require(comparison >= 0, "OLDER_RELEASE")
            if comparison == 0:
                require(all(manifest[key] == old[key] for key in ["buildId", "htmlSha256", "bytes", "htmlPath"]), "RELEASE_CONFLICT")
                return {"pass": True, "status": "UP_TO_DATE", "dryRun": dry_run, "commit": old_commit,
                        "branch": FEED_BRANCH, "sourceCommit": source_commit, "revision": manifest["revision"]}
            require(manifest["buildId"] != old["buildId"], "BUILD_REVISION_MISMATCH")
        if old_commit:
            git.run("read-tree", old_commit)
        else:
            git.run("read-tree", "--empty")
        published_manifest = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode()
        for name, data in [("app-version.json", published_manifest), (HTML_PATH, html)]:
            digest = git.text("hash-object", "-w", "--stdin", data=data)
            git.run("update-index", "--add", "--cacheinfo", "100644," + digest + "," + name)
        tree = git.text("write-tree")
        if old_commit:
            changed = git.run("diff-tree", "--no-commit-id", "--no-renames", "--name-only", "-r", "-z", old_commit, tree).stdout.split(b"\0")
            require(set(filter(None, changed)) <= {b"app-version.json", HTML_PATH.encode("utf-8")}, "UNRELATED_FEED_PATH_CHANGED")
        parents = ["-p", old_commit] if old_commit else []
        message = f"Publicar analizador {manifest['revision']}\n\nsourceCommit: {source_commit}\nsourceBranch: {source_branch}\n".encode()
        commit = git.text("commit-tree", tree, *parents, data=message)
        result = {"pass": True, "status": "DRY_RUN" if dry_run else "PUBLISHED", "dryRun": dry_run,
                  "commit": commit, "previousCommit": old_commit, "branch": FEED_BRANCH,
                  "sourceCommit": source_commit, "revision": manifest["revision"],
                  "htmlSha256": manifest["htmlSha256"], "bytes": len(html),
                  "files": sorted({"app-version.json", HTML_PATH}), "otherFeedPathsPreserved": True}
        if dry_run:
            return result
        if _before_push:
            _before_push()
        require(remote_commit(git) == old_commit, "FEED_CHANGED")
        # A concurrent update after the comparison is rejected by normal Git
        # fast-forward rules: the candidate has only the observed feed parent.
        git.run("push", "--porcelain", "origin", commit + ":" + FEED_REF, code="FEED_PUSH_REJECTED")
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--source-commit", default=os.environ.get("GITHUB_SHA"))
    parser.add_argument("--source-branch", default=os.environ.get("GITHUB_REF_NAME"))
    parser.add_argument("--dry-run", action="store_true", help="Validate and build only in a temporary repository; do not push.")
    args = parser.parse_args()
    try:
        if os.environ.get("GITHUB_ACTIONS") == "true":
            require(os.environ.get("GITHUB_EVENT_NAME") == "push", "PUSH_EVENT_REQUIRED")
            require(os.environ.get("GITHUB_REPOSITORY") == REPOSITORY, "WRONG_REPOSITORY")
            require(os.environ.get("GITHUB_REF") == "refs/heads/" + (args.source_branch or ""), "SOURCE_BRANCH_MISMATCH")
            require(args.source_commit == os.environ.get("GITHUB_SHA"), "SOURCE_HEAD_MISMATCH")
        result = publish(args.root, args.source_commit, args.source_branch, args.dry_run)
    except (PublishError, OSError, UnicodeError, json.JSONDecodeError) as error:
        result = {"pass": False, "status": "ERROR", "code": str(error) if isinstance(error, PublishError) else "INVALID_SOURCE_OR_GIT_IO"}
    print(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    return 0 if result["pass"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
