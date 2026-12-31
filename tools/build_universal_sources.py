#!/usr/bin/env python3
"""Prepare a deterministic, private component-source snapshot; no publishing.

Upstream files come from pinned Git blobs, never recursive workspace copies.
Only explicitly listed local sources and public provenance fields are included.
The archive does not decide the licence of the application or certify compliance
of a future combined distribution.
"""
from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
WRAPPER = "70003ac4ffc55c32f4061d405a926a693ee2cc6a"
CORE = "1e3bcfd95560eea7bddd00ef79a13b247d9a6585"
UPDATED_CORE = "e7f3e9b461c09c1aca63a291883bb33ac21d6f58"
LUA = "6e22fedb74cf0c9b6656e9fce8b7331db847c605"
SCRIPTS = "9351f16e30d5eb55787a864dcbb91707b556624e"
WASM_HASH = "bb866e4a06c5607f0bb297df66c1500783e0e1469e8834d97f58e7a2505eda6c"
LOADER_HASH = "30aff3c609832a05d4c1a468849f6c40d14c24bcf64ccbfc58be8969c3277351"
TARBALL_SRI = "sha512-AT1+DAo+XXcwNut+1FWzzAOSqEWXYzqOmAPzTegRzhgzQbBHJX540IERTx1sIdCWNIqq3xe/hAfwY94zCAxInQ=="
ARCHIVE = "corresponding-source.tar.gz"
MANIFEST = "corresponding-source-manifest.json"
LOCAL_SOURCES = (
    "tools/build_universal_sources.py", "tools/build_universal_assets.py",
    "docs/universal-core-notices.md",
    "src/app/engine-router.js", "src/app/universal-core-runtime.js",
    "src/app/universal-core-decisions.js", "src/app/universal-core-search.js",
    "src/app/universal-core-worker.js", "src/app/universal-backend.js",
    "src/app/universal-workbench.js",
    "src/app/reference-view.js", "src/app/advanced-workbench.js",
    "tools/build_universal_html.py",
    "tools/build_universal_rules_release.py", "src/app/update-store.js",
    "tools/native_core_profile.py",
    "src/app/universal-rules-validation.js", "src/app/universal-rules-transport.js",
    "src/app/universal-rules-updater.js", "src/app/universal-core-probe.js",
    "src/app/universal-core-scenario.js",
    "src/app/catalog.js", "src/app/updates.js", "src/app/native-catalog-projection.js",
    "docs/universal-validation/native-feed-1001-publication.json",
    "docs/universal-validation/native-feed-current-publication.json", "src/app/universal-deck-entry.js",
    "src/app/universal-core-history.js", "src/app/universal-history-workbench.js",
    "src/app/universal-deck-samples.js", "src/app/universal-samples-workbench.js",
    "src/app/combo-workbench.js",
    "src/app/universal-core-format-probe.js",
    "src/app/universal-core-adversarial.js",
    "src/app/universal-observable-policy.js", "src/app/universal-policy-workbench.js",
    "src/app/rush-legend-evidence.js", "src/app/formats.js",
    "docs/universal-validation/native-feed-build-reference.json",
    "docs/universal-validation/native-feed-build-reference-377.json",
    "docs/universal-validation/native-feed-build-reference-378.json",
    "docs/universal-validation/native-feed-build-reference-379.json",
)


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def json_bytes(value: object) -> bytes:
    return json.dumps(value, sort_keys=True, ensure_ascii=False,
                      separators=(",", ":"), allow_nan=False).encode() + b"\n"


def safe_name(name: str) -> str:
    path = PurePosixPath(name)
    forbidden = {".git", ".env", ".aws", ".codex", ".agents", "node_modules",
                 "id_rsa", "id_ed25519", "credentials", "credentials.json"}
    if (not name or path.is_absolute() or "\\" in name or "\x00" in name
            or any(part in {"", ".", ".."} | forbidden for part in name.split("/"))
            or any(part.lower().endswith((".pem", ".p12", ".pfx", ".key"))
                   for part in path.parts)):
        raise ValueError(f"Unsafe or non-source archive path: {name!r}")
    return name


def git(repository: Path, *args: str, data: bytes | None = None) -> bytes:
    return subprocess.run(["git", "-C", str(repository), *args], input=data,
                          check=True, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE).stdout


def tree(repository: Path, commit: str) -> tuple[dict, dict]:
    if git(repository, "rev-parse", "HEAD").decode().strip() != commit:
        raise ValueError(f"Unexpected source HEAD: {repository.name}")
    blobs, links = {}, {}
    for item in git(repository, "ls-tree", "-rz", commit).split(b"\x00"):
        if not item:
            continue
        header, raw_name = item.split(b"\t", 1)
        mode, kind, oid = header.decode("ascii").split()
        name = safe_name(raw_name.decode("utf-8"))
        if mode == "160000" and kind == "commit":
            links[name] = oid
        elif mode in {"100644", "100755"} and kind == "blob":
            blobs[name] = {"gitBlob": oid, "mode": int(mode, 8) & 0o777}
        else:
            raise ValueError(f"Unsupported tracked source mode: {mode} {name}")
    # One bounded batch reads immutable tracked blobs, with no .git metadata,
    # untracked files, filesystem symlinks, worktree changes or credentials.
    names = sorted(blobs)
    response = git(repository, "cat-file", "--batch",
                   data="".join(blobs[name]["gitBlob"] + "\n" for name in names).encode())
    position = 0
    for name in names:
        end = response.index(b"\n", position)
        oid, kind, size = response[position:end].decode("ascii").split()
        length = int(size)
        content = response[end + 1:end + 1 + length]
        if (oid != blobs[name]["gitBlob"] or kind != "blob"
                or len(content) != length or response[end + 1 + length:end + 2 + length] != b"\n"):
            raise ValueError("Git source batch mismatch")
        blobs[name]["content"] = content
        position = end + 2 + length
    if position != len(response):
        raise ValueError("Trailing Git source batch data")
    return blobs, links


def add(files: dict, name: str, content: bytes, mode: int = 0o644,
        provenance: dict | None = None) -> None:
    safe_name(name)
    if name in files:
        raise ValueError(f"Duplicate archive path: {name}")
    files[name] = {"content": content, "mode": mode,
                   "provenance": provenance or {"kind": "EXPLICIT_LOCAL_SOURCE"}}


def add_tree(files: dict, source: dict, prefix: str, commit: str) -> None:
    for name, record in source.items():
        add(files, prefix + "/" + name, record["content"], record["mode"],
            {"kind": "PINNED_GIT_BLOB", "commit": commit,
             "path": name, "gitBlob": record["gitBlob"]})


def regular(path: Path) -> bytes:
    if (path.is_symlink() or not path.is_file()
            or any(parent.is_symlink() for parent in path.absolute().parents)):
        raise ValueError(f"Expected explicit regular source file: {path.name}")
    return path.read_bytes()


def apply_core_patch(original: bytes, patch: bytes, target: str) -> bytes:
    """Apply bounded, exact unified hunks; no filesystem paths are executed."""
    safe_name(target)
    lines = patch.decode("utf-8").splitlines(keepends=True)
    if len(lines) < 3 or lines[:2] != [f"--- a/{target}\n", f"+++ b/{target}\n"]:
        raise ValueError("Core patch target differs")
    source = original.decode("utf-8").splitlines(keepends=True)
    result, cursor, at, hunks = [], 0, 2, 0
    while at < len(lines):
        if not lines[at].strip():
            if any(line.strip() for line in lines[at:]):
                raise ValueError("Unexpected core patch trailer")
            break
        match = re.fullmatch(r"@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@[^\n]*\n", lines[at])
        if not match:
            raise ValueError("Invalid core patch hunk")
        old_start, old_count = int(match[1]), int(match[2] or 1)
        new_start, new_count = int(match[3]), int(match[4] or 1)
        start = old_start - 1 if old_count else old_start
        if start < cursor or start > len(source):
            raise ValueError("Core patch hunk offset differs")
        result.extend(source[cursor:start]); cursor = start
        if len(result) != (new_start - 1 if new_count else new_start):
            raise ValueError("Core patch output offset differs")
        at += 1; removed = added = 0
        while at < len(lines) and not lines[at].startswith("@@ "):
            line = lines[at]
            if line in {"", "\n", "\r\n"}:
                break
            if line[0] not in " +-":
                raise ValueError("Invalid core patch operation")
            if line[0] in " -":
                if cursor >= len(source) or source[cursor] != line[1:]:
                    raise ValueError("Core patch context differs")
                cursor += 1; removed += 1
            if line[0] in " +":
                result.append(line[1:]); added += 1
            at += 1
        if (removed, added) != (old_count, new_count):
            raise ValueError("Core patch hunk size differs")
        hunks += 1
    if not hunks:
        raise ValueError("Core patch has no hunks")
    result.extend(source[cursor:])
    return "".join(result).encode("utf-8")


def selected_profile(vendor: Path, receipt: dict) -> tuple[dict | None, dict | None]:
    if receipt.get("coreSourceCommit") == CORE and receipt.get("wasmSha256") == WASM_HASH:
        return None, None
    profile_name = safe_name(receipt.get("coreProfile", ""))
    profile_raw = regular(vendor / profile_name)
    if digest(profile_raw) != receipt.get("coreProfileSha256"):
        raise ValueError("Core profile receipt differs")
    profile = json.loads(profile_raw)
    binding = profile.get("binding", {})
    graph = profile.get("sourceGraph", {})
    if (profile.get("schema") != "ygo-native-core-profile/v1"
            or set(binding) != {"coreHash", "sdkHash", "protocolVersion"}
            or binding.get("coreHash") != receipt.get("wasmSha256")
            or binding.get("sdkHash") != receipt.get("sdkArtifacts", {}).get("sdk.browser.js", {}).get("sha256")
            or binding.get("protocolVersion") != "ocgcore-wasm/0.1.7-api11.0-local-patched"
            or graph.get("wrapperCommit") != WRAPPER
            or graph.get("wrapperPinnedCoreCommit") != CORE
            or graph.get("effectiveCoreBaseCommit") != UPDATED_CORE
            or receipt.get("coreSourceCommit") != UPDATED_CORE
            or graph.get("luaCommit") != LUA or graph.get("overrideExplicit") is not True
            or graph.get("wrapperGitlinkChanged") is not False
            or graph.get("localCorePatches") != receipt.get("nativeCorePatches")
            or profile.get("applicationLicenseChanged") is not False):
        raise ValueError("Explicit native core override differs")
    family = digest(json.dumps(binding, sort_keys=True, separators=(",", ":")).encode())
    if (profile.get("nativeCompatibilityFamily") != family
            or profile.get("updateBranch") != "actualizaciones/analizador-yugioh-core-" + binding["coreHash"][:8] + "-" + family[:12]):
        raise ValueError("Native core family differs")
    build = profile.get("build", {})
    name = safe_name(build.get("receipt", ""))
    raw = regular(vendor / name)
    if (name != receipt.get("wasmProvenance", {}).get("buildReceipt")
            or digest(raw) != build.get("receiptSha256")
            or digest(raw) != receipt.get("wasmProvenance", {}).get("buildReceiptSha256")):
        raise ValueError("Local native build receipt differs")
    compiled = json.loads(raw)
    if (compiled.get("pass") is not True or compiled.get("exitCode") != 0
            or compiled.get("sourceUnchangedDuringBuild") is not True
            or compiled.get("sourceInputsAtStart") != compiled.get("sourceInputsAtEnd")
            or compiled.get("sourceInputsAtStart") != build.get("compiledInputs")
            or len(compiled.get("sourceInputsAtStart", [])) != 217
            or not any(row.get("file") == "ocgcore.sync.wasm" and row.get("sha256") == binding["coreHash"]
                       for row in compiled.get("artifacts", []))
            or receipt.get("wasmProvenance", {}).get("originalPublishedNpmAttestationAppliesToSelectedWasm") is not False):
        raise ValueError("Local native build input or artifact proof differs")
    return profile, compiled


def validate_compiled_inputs(files: dict, compiled: dict) -> None:
    effective = {name.removeprefix("upstream-wrapper/"): record for name, record in files.items()
                 if name.startswith("upstream-wrapper/")}
    entries = compiled["sourceInputsAtStart"]
    if len(entries) != len(effective) or len({row["path"] for row in entries}) != len(entries):
        raise ValueError("Compiled native input inventory differs")
    for row in entries:
        name = safe_name(row["path"])
        record = effective.get(name)
        if record is None or len(record["content"]) != row["bytes"] or digest(record["content"]) != row["sha256"]:
            raise ValueError("Compiled native source input differs: " + name)


def public_provenance(research: Path) -> tuple[dict, bytes, bytes]:
    tarball = regular(research / "ocgcore-wasm-0.1.7.tgz")
    observed = "sha512-" + base64.b64encode(hashlib.sha512(tarball).digest()).decode()
    if observed != TARBALL_SRI:
        raise ValueError("Published npm tarball integrity mismatch")
    raw = json.loads(regular(research / "ocgcore-wasm-0.1.7-attestations.json"))
    candidates = [item for item in raw["attestations"]
                  if item.get("predicateType") == "https://slsa.dev/provenance/v1"]
    if len(candidates) != 1:
        raise ValueError("Expected one public SLSA v1 provenance bundle")
    candidate = candidates[0]
    payload = base64.b64decode(candidate["bundle"]["dsseEnvelope"]["payload"], validate=True)
    statement = json.loads(payload)
    subject = statement["subject"]
    if (len(subject) != 1 or subject[0]["name"] != "pkg:npm/ocgcore-wasm@0.1.7"
            or subject[0]["digest"]["sha512"] != hashlib.sha512(tarball).hexdigest()):
        raise ValueError("SLSA subject and published tarball differ")
    dependencies = statement["predicate"]["buildDefinition"]["resolvedDependencies"]
    if not any(item.get("uri", "").startswith("git+https://github.com/n1xx1/ocgcore-wasm@")
               and item.get("digest", {}).get("gitCommit") == WRAPPER for item in dependencies):
        raise ValueError("SLSA source commit differs")
    summary = {"npmPackage": "ocgcore-wasm@0.1.7", "tarballIntegrity": observed,
               "tarballBytes": len(tarball), "tarballSubjectDigestMatches": True,
               "wrapperCommitMatchesDecodedPayload": True,
               "attestationSignatureIndependentlyVerified": False,
               "wasmLocallyRebuilt": False, "wasmBitReproductionVerified": False,
               "upstreamBuildWorkflow": f"https://github.com/n1xx1/ocgcore-wasm/blob/{WRAPPER}/.github/workflows/build.yaml"}
    # Only the public signed bundle is retained. Registry transport URLs and
    # signed-access query strings are deliberately outside the allowlist.
    public = {"predicateType": candidate["predicateType"], "bundle": candidate["bundle"]}
    return summary, json_bytes(public), json_bytes(statement)


def collect(research: Path, assets: Path) -> tuple[dict, dict]:
    vendor = ROOT / "src/vendor/ocgcore"
    receipt_data = regular(vendor / "source-receipt.json")
    receipt = json.loads(receipt_data)
    profile, compiled = selected_profile(vendor, receipt)
    core_commit = profile["sourceGraph"]["effectiveCoreBaseCommit"] if profile else CORE
    wasm_hash = profile["binding"]["coreHash"] if profile else WASM_HASH
    wrapper, wrapper_links = tree(research / "ocgcore-wrapper", WRAPPER)
    core, core_links = tree(research / "ygopro-core", core_commit)
    lua, lua_links = tree(research / "ygopro-core/lua/src", LUA)
    if wrapper_links != {"cpp/ygo": CORE} or core_links != {"lua/src": LUA} or lua_links:
        raise ValueError("Pinned native submodule graph differs")
    if profile and git(research / "ygopro-core", "rev-parse", core_commit + "^{tree}").decode().strip() != profile["sourceGraph"]["effectiveCoreBaseTree"]:
        raise ValueError("Effective core base tree differs")
    files = {}
    add_tree(files, wrapper, "upstream-wrapper", WRAPPER)
    add_tree(files, core, "upstream-wrapper/cpp/ygo", core_commit)
    add_tree(files, lua, "upstream-wrapper/cpp/ygo/lua/src", LUA)
    if profile:
        touched = set()
        for patch in profile["sourceGraph"]["localCorePatches"]:
            target, patch_name = safe_name(patch["target"]), safe_name(patch["path"])
            if target in touched or target not in core or patch.get("compiledInput") != "cpp/ygo/" + target:
                raise ValueError("Duplicate or unavailable core patch target")
            touched.add(target)
            original = core[target]["content"]
            diff = regular(vendor / patch_name)
            if digest(diff) != patch["sha256"] or digest(original) != patch["originalSha256"]:
                raise ValueError("Core patch or base hash differs")
            changed = apply_core_patch(original, diff, target)
            if digest(changed) != patch["patchedSha256"]:
                raise ValueError("Patched core source hash differs")
            record = files["upstream-wrapper/cpp/ygo/" + target]
            record["content"] = changed
            record["provenance"] = {"kind": "VERIFIED_LOCAL_PATCH_OVER_PINNED_GIT_BLOB",
                                     "baseCommit": core_commit, "baseGitBlob": core[target]["gitBlob"],
                                     "patchPath": "native-profile/" + patch_name,
                                     "patchSha256": patch["sha256"],
                                     "originalSha256": patch["originalSha256"],
                                     "patchedSha256": patch["patchedSha256"]}
        validate_compiled_inputs(files, compiled)
        names = ["core-profile.json", "native-build/selected-core-build.json", "native-build/selected-sdk-build.json",
                 "native-build/baseline-core-build.json", "native-build/baseline-sdk-build.json",
                 "native-build/isolated-native-regressions.json", "native-build/isolated-preparation-verification.json"]
        names.extend(patch["path"] for patch in profile["sourceGraph"]["localCorePatches"])
        for name in names:
            add(files, "native-profile/" + safe_name(name), regular(vendor / name))
        sdk_raw = regular(vendor / safe_name(profile["build"]["sdkReceipt"]))
        sdk_build = json.loads(sdk_raw)
        if (digest(sdk_raw) != profile["build"]["sdkReceiptSha256"] or sdk_build.get("pass") is not True
                or sdk_build.get("sourceFilesUnchangedDuringSdkBuild") is not True):
            raise ValueError("Selected SDK build receipt differs")
        for entry in sdk_build["sourceFiles"]:
            source = regular(vendor / "sdk" / safe_name(entry["path"]))
            if len(source) != entry["bytes"] or digest(source) != entry["sha256"]:
                raise ValueError("Selected SDK source input differs: " + entry["path"])
        built_sdks = {entry["file"]: entry for entry in sdk_build.get("artifacts", [])}
        if (len(sdk_build.get("commands", [])) != 2
                or any(command.get("exitCode") != 0 for command in sdk_build["commands"])
                or any(built_sdks.get(name, {}).get("sha256") != receipt["sdkArtifacts"][name]["sha256"]
                       for name in ("sdk.browser.js", "sdk.node.mjs"))
                or sdk_build.get("matchingSyncLoader", {}).get("sha256") != LOADER_HASH):
            raise ValueError("Selected SDK outputs or loader differ")
        add(files, "native-profile/BUILD.md", (
            "# Explicit native source override\n\n"
            f"Wrapper base: {WRAPPER}; its unmodified Gitlink still pins {CORE}.\n"
            f"The populated cpp/ygo tree is instead {core_commit}, with the exact local\n"
            "patch archived in native-profile/patches. SOURCE-MANIFEST.json binds every\n"
            "effective file and all 217 recorded build inputs. Do not reset that tree\n"
            "with the wrapper's original submodule checkout.\n\n"
            "Use Emscripten 4.0.9 with workspace-local EM_CONFIG/EM_CACHE. From\n"
            "upstream-wrapper, run the unchanged bash scripts/build.sh. The selected\n"
            "core-build receipt records the command, environment, toolchain and outputs.\n"
            "The npm SLSA statement covers the original npm package, not this derived WASM.\n\n"
            "To rebuild the patched SDK, copy patched-sdk to project/src/vendor/ocgcore/sdk\n"
            "and from project run esbuild 0.25.12 on src/vendor/ocgcore/sdk/entry.ts,\n"
            "with --bundle --target=es2022 --external:node:* and the browser iife / Node esm\n"
            "platforms shown in selected-sdk-build.json. The relative source layout is\n"
            "intentional because it appears in diagnostic strings.\n"
        ).encode())

    if (receipt["wrapperSourceCommit"] != WRAPPER or receipt["coreSourceCommit"] != core_commit
            or receipt.get("applicationLicenseChanged") is not False
            or receipt["wasmSha256"] != wasm_hash
            or digest(regular(vendor / "core.sync.wasm")) != wasm_hash):
        raise ValueError("SDK source receipt or native binary binding differs")
    patches = {entry["path"]: entry for entry in receipt["patches"]}
    actual_changes = set()
    for name, record in wrapper.items():
        if not name.startswith("src/"):
            continue
        patched_path = "sdk/" + name
        content = regular(vendor / patched_path)
        if content != record["content"]:
            actual_changes.add(patched_path)
            patch = patches.get(patched_path)
            if (patch is None or patch["originalSha256"] != digest(record["content"])
                    or patch["patchedSha256"] != digest(content)):
                raise ValueError(f"Unrecorded or mismatched SDK patch: {patched_path}")
        add(files, "patched-sdk/" + name, content)
    if actual_changes != set(patches):
        raise ValueError("SDK patch receipt does not match actual changed sources")
    loader = regular(vendor / "sdk/lib/ocgcore.sync.mjs")
    if digest(loader) != LOADER_HASH:
        raise ValueError("Published sync loader hash differs")
    add(files, "patched-sdk/lib/ocgcore.sync.mjs", loader)
    add(files, "patched-sdk/entry.ts", regular(vendor / "sdk/entry.ts"))
    add(files, "patched-sdk/source-receipt.json", receipt_data)
    for name in ("LICENSE.wrapper.MIT.md", "COPYING.core.AGPL-3.0", "COPYING.scripts.AGPL-3.0"):
        add(files, "notices/" + name, regular(vendor / name))
    for name in LOCAL_SOURCES:
        add(files, "integration/" + name, regular(ROOT / name))

    manifest_bytes = regular(assets / "manifest.json")
    asset_manifest = json.loads(manifest_bytes)
    if (asset_manifest["scriptsCommit"] != SCRIPTS
            or asset_manifest.get("applicationLicenseChanged") is not False):
        raise ValueError("Script pack pin or licence status differs")
    for name in ("scripts.json.gz", "script-sources.json", "README.CardScripts.md", "COPYING.scripts.AGPL-3.0"):
        blob = regular(assets / name)
        expected = asset_manifest["files"][name]
        if len(blob) != expected["bytes"] or digest(blob) != expected["sha256"]:
            raise ValueError(f"Script source pack checksum differs: {name}")
        if name in {"README.CardScripts.md", "COPYING.scripts.AGPL-3.0"}:
            add(files, "cardscripts/" + name, blob)
    # Lua effect source text is already present in the separately embedded
    # scripts.json.gz. Do not duplicate ~48 MB of text in this native archive.
    script_source = {"commit": SCRIPTS, "repository": "https://github.com/ProjectIgnis/CardScripts",
                     "sourceAvailableInSeparateEmbeddedAsset": True,
                     "sourceAsset": asset_manifest["files"]["scripts.json.gz"],
                     "sourceIndex": asset_manifest["files"]["script-sources.json"],
                     "luaFiles": asset_manifest["counts"]["luaFiles"],
                     "scriptsManifestHash": asset_manifest["scriptsManifestHash"]}
    add(files, "cardscripts/separate-source-asset.json", json_bytes(script_source))
    add(files, "evidence/universal-assets-manifest.json", manifest_bytes)
    provenance, bundle, statement = public_provenance(research)
    if profile:
        provenance.update({"scope": "HISTORICAL_ORIGINAL_NPM_PACKAGE_NOT_SELECTED_DERIVED_WASM",
                           "selectedWasmCoveredByOriginalNpmAttestation": False,
                           "selectedLocalBuildReceipt": "native-profile/native-build/selected-core-build.json"})
    add(files, "evidence/npm-public-slsa-bundle.json", bundle)
    add(files, "evidence/npm-decoded-slsa-statement.json", statement)
    bindings = {}
    for name in ("sdk.browser.js", "sdk.node.mjs"):
        content = regular(vendor / name)
        entry = receipt["sdkArtifacts"][name]
        if digest(content) != entry["sha256"] or len(content) != entry["bytes"]:
            raise ValueError(f"SDK artifact does not match its source receipt: {name}")
        bindings[name] = entry
    manifest = {"schema": "ygo-universal-corresponding-component-source/v1",
                "status": "LOCAL_PROTOTYPE_NOT_DISTRIBUTION_APPROVAL",
                "applicationLicenseChanged": False,
                "combinedDistributionComplianceApproved": False,
                "sources": {"wrapperCommit": WRAPPER, "coreCommit": core_commit, "luaCommit": LUA,
                            **({"wrapperPinnedCoreCommit": CORE, "explicitCoreOverride": profile["sourceGraph"]} if profile else {})},
                "nativeBinary": {"file": "core.sync.wasm", "sha256": wasm_hash},
                "sdkArtifacts": bindings, "scripts": script_source, "provenance": provenance,
                "build": {"upstreamEmscriptenVersion": "4.0.9", "upstreamNodeVersion": "26.7.0",
                          "upstreamPnpmVersion": "12.0.0", "localSdkEsbuildVersion": "0.25.12",
                          "wasmRecompilationPerformedLocally": profile is not None,
                          **({"recordedNativeSourceInputs": 217,
                              "recordedNativeSourceInputsMatchArchive": True,
                              "selectedWasmCoveredByOriginalNpmAttestation": False,
                              "nativeCompatibilityFamily": profile["nativeCompatibilityFamily"]} if profile else {})},
                "scope": "Pinned engine/component sources plus an explicit integration source snapshot; no global application relicensing or distribution approval",
                "files": [{"path": name, "bytes": len(record["content"]),
                           "sha256": digest(record["content"]), "mode": record["mode"],
                           "provenance": record["provenance"]}
                          for name, record in sorted(files.items())]}
    return files, manifest


def archive_bytes(files: dict) -> bytes:
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w", format=tarfile.USTAR_FORMAT) as archive:
        for name, record in sorted(files.items()):
            member = tarfile.TarInfo(safe_name(name))
            member.size = len(record["content"])
            member.mode = record["mode"]
            member.uid = member.gid = member.mtime = 0
            member.uname = member.gname = ""
            archive.addfile(member, io.BytesIO(record["content"]))
    output = io.BytesIO()
    with gzip.GzipFile(fileobj=output, mode="wb", filename="", mtime=0, compresslevel=9) as stream:
        stream.write(raw.getvalue())
    return output.getvalue()


def verify_archive(content: bytes, manifest: dict) -> None:
    expected = {entry["path"]: entry for entry in manifest["files"]}
    with tarfile.open(fileobj=io.BytesIO(content), mode="r:gz") as archive:
        found = set()
        for member in archive:
            safe_name(member.name)
            if (not member.isfile() or member.name in found
                    or member.uid or member.gid or member.mtime or member.uname or member.gname):
                raise ValueError("Source archive contains a duplicate or non-regular member")
            found.add(member.name)
            if member.name == "SOURCE-MANIFEST.json":
                if member.mode != 0o644 or json.loads(archive.extractfile(member).read()) != manifest:
                    raise ValueError("Embedded source manifest differs")
                continue
            entry = expected.get(member.name)
            if (entry is None or member.size != entry["bytes"] or member.mode != entry["mode"]
                    or member.uid or member.gid or member.mtime or member.uname or member.gname
                    or digest(archive.extractfile(member).read()) != entry["sha256"]):
                raise ValueError(f"Source archive member mismatch: {member.name}")
        if found != set(expected) | {"SOURCE-MANIFEST.json"}:
            raise ValueError("Source archive member inventory differs")


def self_test() -> None:
    patch = b"--- a/example.cpp\n+++ b/example.cpp\n@@ -1,2 +1,2 @@\n keep\n-old\n+new\n"
    assert apply_core_patch(b"keep\nold\n", patch, "example.cpp") == b"keep\nnew\n"
    blank = b"--- a/example.cpp\n+++ b/example.cpp\n@@ -1,3 +1,3 @@\n keep\n \n-old\n+new\n"
    assert apply_core_patch(b"keep\n\nold\n", blank, "example.cpp") == b"keep\n\nnew\n"
    for original, changed, target in [
        (b"keep\nwrong\n", patch, "example.cpp"),
        (b"keep\nold\n", patch.replace(b"-1,2", b"-1,3"), "example.cpp"),
        (b"keep\nold\n", patch, "other.cpp"),
        (b"keep\nold\n", patch + b"--- a/other.cpp\n", "example.cpp"),
    ]:
        try:
            apply_core_patch(original, changed, target)
        except ValueError:
            pass
        else:
            raise AssertionError("Mismatched native patch accepted")
    input_files = {"upstream-wrapper/src.cpp": {"content": b"native input\n"}}
    input_build = {"sourceInputsAtStart": [{"path": "src.cpp", "bytes": 13, "sha256": digest(b"native input\n")} ]}
    validate_compiled_inputs(input_files, input_build)
    for changed_files, changed_build in [
        ({"upstream-wrapper/src.cpp": {"content": b"changed input"}}, input_build),
        (input_files, {"sourceInputsAtStart": input_build["sourceInputsAtStart"] * 2}),
    ]:
        try:
            validate_compiled_inputs(changed_files, changed_build)
        except ValueError:
            pass
        else:
            raise AssertionError("Mismatched native build inventory accepted")
    for name in ("../secret", "/root/key", "x/.git/config", "x/.env", "x/id_rsa", "x/test.pem", "a\\b"):
        try:
            safe_name(name)
        except ValueError:
            continue
        raise AssertionError(f"Unsafe source path accepted: {name}")
    sample = {}
    add(sample, "src/a.c", b"int a;\n")
    manifest = {"files": [{"path": "src/a.c", "bytes": 7,
                           "mode": 0o644, "sha256": digest(b"int a;\n")}]}
    add(sample, "SOURCE-MANIFEST.json", json_bytes(manifest))
    first = archive_bytes(sample)
    assert first == archive_bytes(dict(reversed(list(sample.items()))))
    verify_archive(first, manifest)
    with tempfile.TemporaryDirectory() as directory:
        location = Path(directory)
        (location / "source").write_bytes(b"public source")
        (location / "alias").symlink_to(location, target_is_directory=True)
        try:
            regular(location / "alias/source")
        except ValueError:
            pass
        else:
            raise AssertionError("Symlink parent source path accepted")
    with tempfile.TemporaryDirectory() as directory:
        repository = Path(directory)
        git(repository, "init", "--quiet")
        (repository / "tracked.c").write_bytes(b"int public_source;\n")
        git(repository, "add", "tracked.c")
        git(repository, "-c", "user.name=Source snapshot test", "-c",
            "user.email=source-test@example.invalid", "-c", "commit.gpgsign=false",
            "-c", "core.hooksPath=/dev/null", "commit", "--quiet", "-m", "Fixture")
        commit = git(repository, "rev-parse", "HEAD").decode().strip()
        (repository / ".env").write_bytes(b"FAKE_UNTRACKED_SECRET=fixture\n")
        (repository / "tracked.c").write_bytes(b"uncommitted fixture change\n")
        captured, links = tree(repository, commit)
        assert not links and set(captured) == {"tracked.c"}
        assert captured["tracked.c"]["content"] == b"int public_source;\n"
    sample["src/a.c"]["content"] = b"int b;\n"
    try:
        verify_archive(archive_bytes(sample), manifest)
    except ValueError:
        pass
    else:
        raise AssertionError("Tampered source archive accepted")
    print("universal_sources self-test: PASS (exact core patch/context and compiled-input checks; safe paths; pinned blobs; deterministic archive; tamper rejection)")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--research-dir", type=Path, default=Path("/workspace/universal-research"))
    parser.add_argument("--assets-dir", type=Path, default=ROOT / ".cache/universal")
    parser.add_argument("--output-dir", type=Path, default=ROOT / ".cache/universal")
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        return
    output = args.output_dir
    if args.verify:
        receipt = json.loads(regular(output / MANIFEST))
        content = regular(output / ARCHIVE)
        if digest(content) != receipt["archive"]["sha256"] or len(content) != receipt["archive"]["bytes"]:
            raise ValueError("Corresponding-source archive checksum differs")
        verify_archive(content, receipt["manifest"])
        print(json.dumps({"result": "PASS", "archive": ARCHIVE, "bytes": len(content),
                          "sha256": digest(content), "sourceFiles": len(receipt["manifest"]["files"])}))
        return
    files, manifest = collect(args.research_dir, args.assets_dir)
    add(files, "SOURCE-MANIFEST.json", json_bytes(manifest))
    content = archive_bytes(files)
    verify_archive(content, manifest)
    receipt = {"manifest": manifest, "archive": {"file": ARCHIVE,
               "bytes": len(content), "sha256": digest(content)}}
    output.mkdir(parents=True, exist_ok=True)
    for name, data in ((ARCHIVE, content), ("corresponding-source.sha256", (digest(content) + "  " + ARCHIVE + "\n").encode()),
                       (MANIFEST, json_bytes(receipt))):
        with tempfile.NamedTemporaryFile(dir=output, prefix=".source-", delete=False) as temporary:
            temporary.write(data)
            path = Path(temporary.name)
        path.replace(output / name)
    print(json.dumps({"result": "PASS", "archive": str(output / ARCHIVE),
                      "bytes": len(content), "sha256": digest(content),
                      "sourceFiles": len(manifest["files"]),
                      "applicationLicenseChanged": False,
                      "distributionApproved": False}))


if __name__ == "__main__":
    main()
