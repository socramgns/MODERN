#!/usr/bin/env python3
"""Build deterministic, private prototype rule/data packs from verified local pins.

No network access, effect-text inference, legality inference or application
relicensing is performed. The output manifest is written last; consumers must
verify every referenced hash before replacing an existing asset set.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
DB_COMMIT = "b8268f3d719c358f7151892afddce82fb24a86a7"
SCRIPTS_COMMIT = "9351f16e30d5eb55787a864dcbb91707b556624e"
DB_SOURCES = {
    "cards.cdb": (7995392, "5f140d33a3bdab654b7c8e9764d9c05e4eeba2aa51a692f823655e467edac5c8"),
    "cards-rush.cdb": (1527808, "75ff2b3c2f2709a9bae88dd3507a9cbf59555c2bb568c1d347f3b40a96603419"),
    "cards-skills.cdb": (136192, "4bb2e1ad111d780a9dc217e865c3a915c4a8ea6606ea60c7141646c0ed443009"),
    "cards-unofficial.cdb": (2228224, "07293beb6d91706b9936d873769af97e668c38f53ec863eab1754bbdf388f47f"),
    "cards-skills-unofficial.cdb": (13312, "d64bd027d347e3aa0bad2ab00af3d4749623542ab4323f5c1ce43593e674d933"),
}
SOURCE_PRIORITY = {name: rank for rank, name in enumerate(DB_SOURCES)}
SCRIPT_DIRECTORIES = ("official", "pre-release", "rush", "skill", "goat", "pre-errata", "unofficial")
EXPECTED_SCRIPT_COLLISIONS = {
    "c95200011.lua": ("official/c95200011.lua", "unofficial/c95200011.lua"),
    "c95200012.lua": ("official/c95200012.lua", "unofficial/c95200012.lua"),
    "c95200013.lua": ("official/c95200013.lua", "unofficial/c95200013.lua"),
    "c95200102.lua": ("official/c95200102.lua", "unofficial/c95200102.lua"),
}
U64 = (1 << 64) - 1
QUERY = """SELECT d.id,d.ot,d.alias,d.setcode,d.type,d.atk,d.def,
                  d.level,d.race,d.attribute,d.category,t.name,t.desc
           FROM datas d JOIN texts t ON t.id=d.id ORDER BY d.id"""


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def json_bytes(value: object) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"), allow_nan=False).encode("utf-8") + b"\n"


def gzip_bytes(data: bytes) -> bytes:
    output = io.BytesIO()
    # GzipFile uses OS=255 and an empty filename on every host.
    with gzip.GzipFile(fileobj=output, mode="wb", filename="", mtime=0, compresslevel=9) as stream:
        stream.write(data)
    return output.getvalue()


def integer(value: object, field: str, low: int, high: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise ValueError(f"Invalid {field}: {value!r}")
    return value


def _keys(value: object, expected: set[str], field: str) -> dict:
    if not isinstance(value, dict) or set(value) != expected:
        raise ValueError(f"Invalid {field} fields")
    return value


def _hex(value: object, length: int, field: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[0-9a-f]{" + str(length) + r"}", value):
        raise ValueError(f"Invalid {field}")
    return value


def _script_path(value: object) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"(?:[A-Za-z0-9_-]+/)?[A-Za-z0-9_-]+\.lua", value):
        raise ValueError(f"Invalid script source path: {value!r}")
    pieces = value.split("/")
    if len(pieces) == 2 and pieces[0] not in SCRIPT_DIRECTORIES:
        raise ValueError(f"Unknown script source directory: {value}")
    return value


def _collision_policy(value: object) -> dict[str, tuple[str, ...]]:
    if not isinstance(value, dict):
        raise ValueError("Invalid script collision policy")
    collisions = {}
    for name, paths in value.items():
        if _script_path(name) != name or "/" in name:
            raise ValueError("Invalid script collision basename")
        if not isinstance(paths, (list, tuple)) or len(paths) < 2:
            raise ValueError("A collision must identify at least two paths")
        checked = [_script_path(path) for path in paths]
        if len(set(checked)) != len(checked) or any(path.split("/")[-1] != name for path in checked):
            raise ValueError("Invalid paths in script collision policy")
        collisions[name] = tuple(sorted(checked))
    return {name: collisions[name] for name in sorted(collisions)}


def default_source_lock() -> dict:
    """Return fresh pin metadata; callers never receive the module's mutable maps."""
    return {
        "schema": "ygo-native-rules-source-lock/v1",
        "databases": {
            "repository": "https://github.com/ProjectIgnis/BabelCDB", "commit": DB_COMMIT,
            "files": {name: {"bytes": size, "sha256": digest}
                      for name, (size, digest) in DB_SOURCES.items()},
        },
        "scripts": {
            "repository": "https://github.com/ProjectIgnis/CardScripts", "commit": SCRIPTS_COMMIT,
            "aliasPolicy": ["ROOT_HELPERS", *SCRIPT_DIRECTORIES],
            "duplicateBasenames": {name: list(paths) for name, paths in EXPECTED_SCRIPT_COLLISIONS.items()},
        },
    }


def validate_source_lock(value: object) -> dict:
    """Validate and detach an explicit source lock without changing default pins."""
    _keys(value, {"schema", "databases", "scripts"}, "source lock")
    if value["schema"] != "ygo-native-rules-source-lock/v1":
        raise ValueError("Unsupported source lock schema")
    databases = _keys(value["databases"], {"repository", "commit", "files"}, "database source")
    scripts = _keys(value["scripts"], {"repository", "commit", "aliasPolicy", "duplicateBasenames"}, "script source")
    if databases["repository"] != "https://github.com/ProjectIgnis/BabelCDB":
        raise ValueError("Unapproved database repository")
    if scripts["repository"] != "https://github.com/ProjectIgnis/CardScripts":
        raise ValueError("Unapproved script repository")
    db_commit = _hex(databases["commit"], 40, "database commit")
    script_commit = _hex(scripts["commit"], 40, "script commit")
    files = _keys(databases["files"], set(DB_SOURCES), "database file set")
    checked_files = {}
    for name in DB_SOURCES:
        descriptor = _keys(files[name], {"bytes", "sha256"}, "database descriptor")
        checked_files[name] = {
            "bytes": integer(descriptor["bytes"], "database bytes", 1, 0x7fffffff),
            "sha256": _hex(descriptor["sha256"], 64, "database SHA-256"),
        }
    policy = ["ROOT_HELPERS", *SCRIPT_DIRECTORIES]
    if scripts["aliasPolicy"] != policy:
        raise ValueError("Unapproved script alias priority")
    collisions = _collision_policy(scripts["duplicateBasenames"])
    return {
        "schema": value["schema"],
        "databases": {"repository": databases["repository"], "commit": db_commit, "files": checked_files},
        "scripts": {"repository": scripts["repository"], "commit": script_commit,
                    "aliasPolicy": policy, "duplicateBasenames": {name: list(paths) for name, paths in collisions.items()}},
    }


def load_source_lock(path: Path) -> dict:
    def unique_object(pairs):
        result = {}
        for name, value in pairs:
            if name in result:
                raise ValueError("Duplicate source-lock JSON key: " + name)
            result[name] = value
        return result
    return validate_source_lock(json.loads(Path(path).read_bytes(), object_pairs_hook=unique_object))


def _source_lock(value: object = None) -> dict:
    if value is None:
        return default_source_lock()
    if isinstance(value, (str, Path)):
        return load_source_lock(Path(value))
    return validate_source_lock(value)


def unsigned_sqlite_word(value: object, field: str) -> int:
    """Interpret a SQLite signed 64-bit storage word without floating point."""
    return integer(value, field, -(1 << 63), U64) & U64


def normalize_card(row: tuple) -> dict:
    if len(row) != 13:
        raise ValueError("Unexpected database row width")
    code, ot, alias, setcode, kind, attack, defense, level, race, attribute, category, name, description = row
    code = integer(code, "code", 1, 0xffffffff)
    kind = integer(kind, "type", 0, 0xffffffff)
    packed_level = integer(level, "level", 0, 0xffffffff)
    packed_setcodes = unsigned_sqlite_word(setcode, "setcode")
    race_word = unsigned_sqlite_word(race, "race")
    setcodes = [(packed_setcodes >> shift) & 0xffff for shift in range(0, 64, 16)]
    setcodes = [code for code in setcodes if code]
    is_link = bool(kind & 0x4000000)
    raw_defense = integer(defense, "defense", -0x80000000, 0x7fffffff)
    data = {
        "code": code, "alias": integer(alias, "alias", 0, 0xffffffff),
        "type": kind, "attack": integer(attack, "attack", -0x80000000, 0x7fffffff),
        "defense": 0 if is_link else raw_defense,
        "level": packed_level & 0xff,
        "race": str(race_word),
        "attribute": integer(attribute, "attribute", 0, 0xffffffff),
        "lscale": (packed_level >> 24) & 0xff,
        "rscale": (packed_level >> 16) & 0xff,
        "link_marker": integer(raw_defense, "link_marker", 0, 0xffffffff) if is_link else 0,
        "setcodes": setcodes,
    }
    if not isinstance(name, str) or not isinstance(description, str):
        raise ValueError(f"Missing text for passcode {code}")
    return {
        "data": data, "name": name, "description": description,
        # Technical source tags are facts about this database, not dated legal pools.
        "sourceTags": {
            "ot": integer(ot, "ot", 0, 0xffffffff),
            "category": str(unsigned_sqlite_word(category, "category")),
        },
        "raw": {"setcode": str(setcode), "race": str(race),
                "level": packed_level, "defense": raw_defense},
    }


def select_cards(records_by_source: dict[str, dict]) -> tuple[dict, dict, list]:
    unknown = set(records_by_source) - set(SOURCE_PRIORITY)
    if unknown:
        raise ValueError(f"Unknown CDB sources: {sorted(unknown)}")
    selected, selected_source, candidates = {}, {}, {}
    for source in sorted(records_by_source, key=SOURCE_PRIORITY.__getitem__):
        for code, record in records_by_source[source].items():
            if str(record["data"]["code"]) != code:
                raise ValueError("Record key and passcode differ")
            candidates.setdefault(code, []).append(source)
            if code not in selected:
                selected[code] = record["data"]
                selected_source[code] = source
    resolutions = [{"code": int(code), "selectedSource": selected_source[code],
                    "sources": sources, "policy": "EXPLICIT_SOURCE_PRIORITY"}
                   for code, sources in sorted(candidates.items(), key=lambda item: int(item[0]))
                   if len(sources) > 1]
    return selected, selected_source, resolutions


def read_databases(directory: Path, source_lock=None) -> tuple[dict, list]:
    lock = _source_lock(source_lock)["databases"]
    db_commit = lock["commit"]
    db_sources = lock["files"]
    present = {path.name for path in directory.glob("*.cdb")}
    if present != set(db_sources):
        raise ValueError(f"Pinned CDB file set differs: {sorted(present ^ set(db_sources))}")
    records, sources = {}, []
    for filename, descriptor in db_sources.items():
        expected_bytes, expected_hash = descriptor["bytes"], descriptor["sha256"]
        path = directory / filename
        if path.is_symlink():
            raise ValueError(f"Symlink CDB source: {filename}")
        content = path.read_bytes()
        if len(content) != expected_bytes or sha256(content) != expected_hash:
            raise ValueError(f"Pinned CDB checksum differs: {filename}")
        if not content.startswith(b"SQLite format 3\x00"):
            raise ValueError(f"Invalid SQLite source: {filename}")
        with sqlite3.connect(path.resolve().as_uri() + "?mode=ro&immutable=1", uri=True) as database:
            if database.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise ValueError(f"SQLite integrity failed: {filename}")
            rows = database.execute(QUERY).fetchall()
            count = database.execute("SELECT COUNT(*) FROM datas").fetchone()[0]
            text_count = database.execute("SELECT COUNT(*) FROM texts").fetchone()[0]
            if count != len(rows) or count != text_count:
                raise ValueError(f"Unpaired technical/text rows in {filename}")
        normalized = {}
        for row in rows:
            record = normalize_card(row)
            key = str(record["data"]["code"])
            if key in normalized:
                raise ValueError(f"Duplicate passcode in {filename}: {key}")
            normalized[key] = record
        records[filename] = normalized
        sources.append({"file": filename, "bytes": len(content), "sha256": expected_hash,
                        "records": len(rows), "commit": db_commit,
                        "url": f"https://raw.githubusercontent.com/ProjectIgnis/BabelCDB/{db_commit}/{filename}"})
    selected, selected_source, resolutions = select_cards(records)
    exclusions = [{"code": int(code), "source": selected_source[code],
                   "reason": "ZERO_CARD_TYPE", "runtimeUsable": False}
                  for code, data in sorted(selected.items(), key=lambda item: int(item[0]))
                  if data["type"] == 0]
    runtime_cards = {code: data for code, data in selected.items() if data["type"] != 0}
    return {
        "schema": "ygo-universal-card-data/v1", "sourceCommit": db_commit,
        "authority": "SECONDARY_TECHNICAL_PROJECT_IGNIS",
        "cardDataMap": runtime_cards, "recordsBySource": records,
        "selectedSource": selected_source, "duplicateResolutions": resolutions,
        "runtimeExclusions": exclusions,
        "selectionPolicy": list(DB_SOURCES),
        "legality": {"datedOfficialPoolVerified": False,
                     "sourceTagsAreLegalPool": False, "banlistIncluded": False},
    }, sources


def git(directory: Path, *args: str) -> bytes:
    return subprocess.run(["git", "-C", str(directory), *args],
                          check=True, capture_output=True).stdout


def script_aliases(paths: list[str], expected_collisions=None) -> tuple[dict, list]:
    reviewed = _collision_policy(EXPECTED_SCRIPT_COLLISIONS if expected_collisions is None else expected_collisions)
    candidates = {}
    for path in sorted(paths):
        _script_path(path)
        pieces = path.split("/")
        if len(pieces) > 2 or (len(pieces) == 2 and pieces[0] not in SCRIPT_DIRECTORIES):
            raise ValueError(f"Unknown script source directory: {path}")
        candidates.setdefault(pieces[-1], []).append(path)
    found_collisions = {name: tuple(sorted(items)) for name, items in candidates.items() if len(items) > 1}
    if found_collisions != reviewed:
        raise ValueError("Pinned script basename collisions differ from the reviewed policy")
    aliases, resolutions = {}, []
    def priority(path: str) -> int:
        return -1 if "/" not in path else SCRIPT_DIRECTORIES.index(path.split("/", 1)[0])
    for name, items in sorted(candidates.items()):
        chosen = min(items, key=priority)
        if name != chosen:
            aliases[name] = chosen
        if len(items) > 1:
            resolutions.append({"name": name, "selectedPath": chosen,
                                "paths": sorted(items), "policy": "EXPLICIT_DIRECTORY_PRIORITY"})
    return aliases, resolutions


def read_scripts(directory: Path, source_lock=None) -> tuple[dict, dict]:
    lock = _source_lock(source_lock)["scripts"]
    scripts_commit = lock["commit"]
    if git(directory, "rev-parse", "--show-object-format").decode().strip() != "sha1":
        raise ValueError("Unexpected CardScripts git object format")
    if git(directory, "rev-parse", "HEAD").decode().strip() != scripts_commit:
        raise ValueError("CardScripts HEAD differs from the reviewed pin")
    if git(directory, "status", "--porcelain", "--untracked-files=all", "--", "*.lua", "COPYING", "README.md"):
        raise ValueError("CardScripts Lua, notice or licence has uncommitted changes")
    entries = {}
    for item in git(directory, "ls-tree", "-r", "-z", "HEAD").split(b"\x00"):
        if not item:
            continue
        header, raw_path = item.split(b"\t", 1)
        mode, kind, blob = header.decode().split()
        path = raw_path.decode("utf-8")
        if path.endswith(".lua") or path in ("COPYING", "README.md"):
            if mode not in ("100644", "100755") or kind != "blob":
                raise ValueError(f"Unsupported source mode: {path}")
            entries[path] = blob
    lua_paths = sorted(path for path in entries if path.endswith(".lua"))
    actual = sorted(path.relative_to(directory).as_posix() for path in directory.rglob("*.lua"))
    if lua_paths != actual:
        raise ValueError("CardScripts Lua file set differs from the pinned tree")
    if "constant.lua" not in lua_paths or "utility.lua" not in lua_paths or "unofficial/proc_unofficial.lua" not in lua_paths:
        raise ValueError("Required native script helpers missing")
    scripts, files = {}, []
    for path in sorted(entries):
        source = directory / path
        if source.is_symlink():
            raise ValueError(f"Symlink script source: {path}")
        content = source.read_bytes()
        # Compare directly with the git blob too, including clean-filter transformations.
        git_blob = hashlib.sha1(b"blob " + str(len(content)).encode("ascii") + b"\x00" + content).hexdigest()
        if git_blob != entries[path]:
            raise ValueError(f"CardScripts working bytes differ from pinned blob: {path}")
        files.append({"path": path, "bytes": len(content), "sha256": sha256(content),
                      "gitBlob": entries[path]})
        if path.endswith(".lua"):
            scripts[path] = content.decode("utf-8", errors="strict")
    aliases, resolutions = script_aliases(lua_paths, lock["duplicateBasenames"])
    # Keep each source exactly once. Consumers expand aliases into the same string references.
    pack = {"schema": "ygo-universal-script-data/v1", "sourceCommit": scripts_commit,
            "scriptsMap": scripts, "aliases": aliases,
            "duplicateResolutions": resolutions,
            "aliasPolicy": ["ROOT_HELPERS", *SCRIPT_DIRECTORIES],
            "license": "AGPL-3.0-or-later"}
    source_manifest = {"schema": "ygo-universal-script-sources/v1", "commit": scripts_commit,
                       "repository": "https://github.com/ProjectIgnis/CardScripts",
                       "files": files, "luaFiles": len(lua_paths),
                       "luaBytes": sum(item["bytes"] for item in files if item["path"].endswith(".lua")),
                       "lookupAliasCount": len(aliases), "duplicateResolutions": resolutions}
    return pack, source_manifest


def artifact(name: str, data: bytes) -> dict:
    return {"file": name, "bytes": len(data), "sha256": sha256(data)}


def build(db_directory: Path, scripts_directory: Path, output: Path, source_lock=None) -> dict:
    lock = _source_lock(source_lock)
    db_commit, scripts_commit = lock["databases"]["commit"], lock["scripts"]["commit"]
    card_pack, db_sources = read_databases(db_directory, lock)
    script_pack, script_sources = read_scripts(scripts_directory, lock)
    payloads = {"card-data.json": json_bytes(card_pack), "scripts.json": json_bytes(script_pack),
                "script-sources.json": json_bytes(script_sources),
                "COPYING.scripts.AGPL-3.0": (scripts_directory / "COPYING").read_bytes(),
                "README.CardScripts.md": (scripts_directory / "README.md").read_bytes()}
    for name in ("card-data.json", "scripts.json"):
        payloads[name + ".gz"] = gzip_bytes(payloads[name])
    manifest = {
        "schema": "ygo-universal-assets/v1", "status": "LOCAL_PROTOTYPE_NOT_DISTRIBUTION_APPROVAL",
        "applicationLicenseChanged": False,
        "cardDataCommit": db_commit, "scriptsCommit": scripts_commit,
        "cardDataHash": sha256(payloads["card-data.json"]),
        "scriptsManifestHash": sha256(payloads["script-sources.json"]),
        "sources": {"databases": db_sources,
                    "scripts": {"repository": script_sources["repository"], "commit": scripts_commit,
                                "manifest": artifact("script-sources.json", payloads["script-sources.json"]) }},
        "counts": {"cardRecords": sum(item["records"] for item in db_sources),
                   "uniquePasscodes": len(card_pack["selectedSource"]),
                   "runtimeDataEntries": len(card_pack["cardDataMap"]),
                   "runtimeExclusions": len(card_pack["runtimeExclusions"]),
                   "cardSourceCollisions": len(card_pack["duplicateResolutions"]),
                   "luaFiles": script_sources["luaFiles"], "luaBytes": script_sources["luaBytes"],
                   "scriptAliases": len(script_pack["aliases"]),
                   "scriptBasenameCollisions": len(script_pack["duplicateResolutions"])},
        "files": {name: artifact(name, data) for name, data in sorted(payloads.items())},
        "licenses": {
            "scripts": {"spdx": "AGPL-3.0-or-later", "notice": "README.CardScripts.md",
                        "text": "COPYING.scripts.AGPL-3.0", "sourceCommit": scripts_commit},
            "databases": {"status": "UNSPECIFIED_IN_REPOSITORY_SNAPSHOT",
                          "applicationLicenseInferred": False,
                          "repository": "https://github.com/ProjectIgnis/BabelCDB", "sourceCommit": db_commit},
        },
        "limitations": ["No dated official card-pool or legality proof", "No competitive score calibration",
                        "Data/script source hashes do not establish all effects execute successfully",
                        "Verify these assets with a compatible pinned native core before exposing an effect",
                        "Script aliases must be expanded or resolved explicitly; never infer effects from card text"],
    }
    payloads["manifest.json"] = json_bytes(manifest)
    payloads["manifest.sha256"] = (sha256(payloads["manifest.json"]) + "  manifest.json\n").encode("ascii")
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".universal-build-", dir=output.parent) as staging:
        staging = Path(staging)
        for name, data in payloads.items():
            (staging / name).write_bytes(data)
        for name in payloads:
            if name not in ("manifest.json", "manifest.sha256"):
                (staging / name).replace(output / name)
        for name in ("manifest.json", "manifest.sha256"):
            (staging / name).replace(output / name)
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db-dir", type=Path, required=True)
    parser.add_argument("--scripts-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=ROOT / ".cache" / "universal")
    parser.add_argument("--source-lock", type=Path,
                        help="Explicit immutable source pins; defaults to the original reviewed capture")
    args = parser.parse_args()
    manifest = build(args.db_dir.resolve(), args.scripts_dir.resolve(), args.output.resolve(), args.source_lock)
    print(json.dumps({"output": str(args.output.resolve()), "counts": manifest["counts"],
                      "cardDataHash": manifest["cardDataHash"],
                      "scriptsManifestHash": manifest["scriptsManifestHash"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
