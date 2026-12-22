#!/usr/bin/env python3
"""Exact conversion/provenance tests; optionally verify complete local source packs."""
import argparse
import copy
import gzip
import hashlib
import importlib.util
import json
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
module_spec = importlib.util.spec_from_file_location("universal_assets", ROOT / "tools/build_universal_assets.py")
assets = importlib.util.module_from_spec(module_spec)
module_spec.loader.exec_module(assets)


def row(**changes):
    fields = dict(code=123, ot=3, alias=0, setcode=0, kind=0x21, attack=1000,
                  defense=500, level=4, race=1, attribute=16, category=0,
                  name="Example", description="An effect is not inferred from this text.")
    fields.update(changes)
    return tuple(fields.values())


class ConversionTests(unittest.TestCase):
    def test_all_four_setcodes_keep_high_bits_and_skip_empty_chunks(self):
        packed = (0xfedc << 48) | (0xabcd << 32) | 0x1234
        # SQLite INTEGER stores that bit pattern as a negative signed 64-bit value.
        record = assets.normalize_card(row(setcode=packed - (1 << 64)))
        self.assertEqual(record["data"]["setcodes"], [0x1234, 0xabcd, 0xfedc])
        self.assertEqual(record["raw"]["setcode"], str(packed - (1 << 64)))

    def test_race_never_rounds_through_javascript_float(self):
        exact = (1 << 62) | 17
        record = assets.normalize_card(row(race=exact))
        self.assertEqual(record["data"]["race"], str(exact))
        self.assertEqual(json.loads(assets.json_bytes(record))["data"]["race"], "4611686018427387921")

    def test_pendulum_scales_and_level_use_correct_bytes(self):
        record = assets.normalize_card(row(level=(13 << 24) | (7 << 16) | 0xff00 | 6))
        self.assertEqual((record["data"]["lscale"], record["data"]["rscale"], record["data"]["level"]), (13, 7, 6))

    def test_link_defense_is_marker_mask_and_defense_becomes_zero(self):
        record = assets.normalize_card(row(kind=0x4000021, defense=0x185, level=3))
        self.assertEqual(record["data"]["defense"], 0)
        self.assertEqual(record["data"]["link_marker"], 0x185)
        self.assertEqual(record["raw"]["defense"], 0x185)

    def test_unknown_attack_defense_are_preserved(self):
        record = assets.normalize_card(row(attack=-2, defense=-2))
        self.assertEqual((record["data"]["attack"], record["data"]["defense"]), (-2, -2))
        self.assertEqual(record["data"]["link_marker"], 0)

    def test_invalid_integer_or_text_fails(self):
        for field, value in (("code", 0), ("level", -1), ("kind", -1),
                             ("race", float(1 << 62)), ("setcode", 1 << 64),
                             ("attack", True), ("name", None)):
            with self.subTest(field=field), self.assertRaises(ValueError):
                assets.normalize_card(row(**{field: value}))

    def test_duplicate_source_priority_is_explicit_and_records_not_mutated(self):
        official = assets.normalize_card(row(attack=2000))
        unofficial = assets.normalize_card(row(attack=9999))
        records = {"cards-unofficial.cdb": {"123": unofficial}, "cards.cdb": {"123": official}}
        original = copy.deepcopy(records)
        selected, provenance, resolutions = assets.select_cards(records)
        self.assertEqual(selected["123"]["attack"], 2000)
        self.assertEqual(provenance["123"], "cards.cdb")
        self.assertEqual(resolutions, [{"code": 123, "selectedSource": "cards.cdb",
                                      "sources": ["cards.cdb", "cards-unofficial.cdb"],
                                      "policy": "EXPLICIT_SOURCE_PRIORITY"}])
        self.assertEqual(records, original)

    def test_unknown_source_and_mismatched_id_fail(self):
        with self.assertRaises(ValueError):
            assets.select_cards({"another.cdb": {}})
        with self.assertRaises(ValueError):
            assets.select_cards({"cards.cdb": {"124": assets.normalize_card(row())}})

    def test_reviewed_script_collisions_keep_official_and_all_sources(self):
        paths = ["constant.lua", "utility.lua", "unofficial/proc_unofficial.lua", "rush/c160001001.lua"]
        for collision in assets.EXPECTED_SCRIPT_COLLISIONS.values():
            paths.extend(collision)
        aliases, resolutions = assets.script_aliases(paths)
        self.assertEqual(aliases["proc_unofficial.lua"], "unofficial/proc_unofficial.lua")
        self.assertEqual(aliases["c95200011.lua"], "official/c95200011.lua")
        self.assertEqual(aliases["c160001001.lua"], "rush/c160001001.lua")
        self.assertEqual(len(resolutions), 4)
        self.assertNotIn("utility.lua", aliases)
        self.assertEqual(resolutions[0]["policy"], "EXPLICIT_DIRECTORY_PRIORITY")

    def test_unreviewed_missing_or_extra_collisions_fail(self):
        with self.assertRaises(ValueError):
            assets.script_aliases(["utility.lua"])
        paths = [path for pair in assets.EXPECTED_SCRIPT_COLLISIONS.values() for path in pair]
        with self.assertRaises(ValueError):
            assets.script_aliases(paths + ["official/c123.lua", "unofficial/c123.lua"])
        with self.assertRaises(ValueError):
            assets.script_aliases(paths + ["unknown/c124.lua"])

    def test_json_and_gzip_are_deterministic(self):
        first = assets.json_bytes({"ñ": [2, "x"], "a": {"z": 1}})
        second = assets.json_bytes({"a": {"z": 1}, "ñ": [2, "x"]})
        self.assertEqual(first, second)
        compressed = assets.gzip_bytes(first)
        self.assertEqual(compressed, assets.gzip_bytes(second))
        self.assertEqual(gzip.decompress(compressed), first)
        self.assertEqual(compressed[4:8], b"\x00\x00\x00\x00")
        self.assertEqual(compressed[9], 255)

    def test_missing_changed_or_unknown_cdb_fails_before_output_mutation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db = root / "db"
            db.mkdir()
            output = root / "output"
            output.mkdir()
            (output / "manifest.json").write_text("previous")
            with self.assertRaises(ValueError):
                assets.build(db, root / "missing-scripts", output)
            for name in assets.DB_SOURCES:
                (db / name).write_bytes(b"invalid")
            with self.assertRaisesRegex(ValueError, "checksum"):
                assets.build(db, root / "missing-scripts", output)
            (db / "extra.cdb").write_bytes(b"invalid")
            with self.assertRaisesRegex(ValueError, "file set"):
                assets.read_databases(db)
            self.assertEqual((output / "manifest.json").read_text(), "previous")
            self.assertEqual([file.name for file in output.iterdir()], ["manifest.json"])


class SourceLockTests(unittest.TestCase):
    def test_checked_in_lock_matches_original_pins_and_is_detached(self):
        original = assets.default_source_lock()
        loaded = assets.load_source_lock(ROOT / "config/native-rules-sources.json")
        self.assertEqual(loaded, original)
        checked = assets.validate_source_lock(original)
        checked["databases"]["files"]["cards.cdb"]["bytes"] = 1
        checked["scripts"]["duplicateBasenames"]["c95200011.lua"].clear()
        original["scripts"]["aliasPolicy"].clear()
        self.assertEqual(assets.default_source_lock(), loaded)
        self.assertEqual(assets.DB_SOURCES["cards.cdb"][0], loaded["databases"]["files"]["cards.cdb"]["bytes"])

    def test_invalid_source_locks_fail_closed(self):
        baseline = assets.default_source_lock()
        changes = [
            lambda x: x.update(schema="other/v1"),
            lambda x: x.update(extra=True),
            lambda x: x["databases"].update(repository="https://example.com/BabelCDB"),
            lambda x: x["scripts"].update(repository="https://github.com/Other/CardScripts"),
            lambda x: x["databases"].update(commit="A" * 40),
            lambda x: x["scripts"].update(commit="f" * 39),
            lambda x: x["databases"]["files"].pop("cards.cdb"),
            lambda x: x["databases"]["files"].update({"../cards.cdb": {"bytes": 10, "sha256": "f" * 64}}),
            lambda x: x["databases"]["files"]["cards.cdb"].update(bytes=True),
            lambda x: x["databases"]["files"]["cards.cdb"].update(bytes=0),
            lambda x: x["databases"]["files"]["cards.cdb"].update(sha256="z" * 64),
            lambda x: x["databases"]["files"]["cards.cdb"].update(url="https://example.com/db"),
            lambda x: x["scripts"].update(aliasPolicy=["ROOT_HELPERS", "unofficial", "official"]),
            lambda x: x["scripts"].update(duplicateBasenames=[]),
            lambda x: x["scripts"].update(duplicateBasenames={"c1.lua": ["official/c1.lua"]}),
            lambda x: x["scripts"].update(duplicateBasenames={"c1.lua": ["official/c1.lua", "unknown/c1.lua"]}),
            lambda x: x["scripts"].update(duplicateBasenames={"c1.lua": ["official/c1.lua", "../c1.lua"]}),
            lambda x: x["scripts"].update(duplicateBasenames={"c1.lua": ["official/c1.lua", "unofficial/c2.lua"]}),
            lambda x: x["scripts"].update(duplicateBasenames={"c1.lua": ["official/c1.lua", "official/c1.lua"]}),
            lambda x: x["scripts"].update(duplicateBasenames={"official/c1.lua": ["official/c1.lua", "unofficial/c1.lua"]}),
        ]
        for index, change in enumerate(changes):
            candidate = copy.deepcopy(baseline)
            change(candidate)
            with self.subTest(case=index), self.assertRaises(ValueError):
                assets.validate_source_lock(candidate)
        self.assertEqual(assets.default_source_lock(), baseline)

    def test_duplicate_json_keys_are_rejected_at_every_depth(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "lock.json"
            for text in ['{"schema":"a","schema":"b"}', '{"databases":{"commit":"a","commit":"b"}}']:
                path.write_text(text)
                with self.assertRaisesRegex(ValueError, "Duplicate"):
                    assets.load_source_lock(path)

    def test_collision_policy_is_explicit_and_never_replaces_default(self):
        paths = ["utility.lua", "official/c1.lua", "unofficial/c1.lua"]
        policy = {"c1.lua": ["unofficial/c1.lua", "official/c1.lua"]}
        original = copy.deepcopy(policy)
        aliases, resolutions = assets.script_aliases(paths, policy)
        self.assertEqual(aliases["c1.lua"], "official/c1.lua")
        self.assertEqual(resolutions[0]["paths"], ["official/c1.lua", "unofficial/c1.lua"])
        self.assertEqual(policy, original)
        with self.assertRaisesRegex(ValueError, "collisions"):
            assets.script_aliases(paths)
        with self.assertRaises(ValueError):
            assets.script_aliases(["utility.lua", "../escape.lua"], {})

    def test_bad_lock_cannot_modify_previous_output(self):
        lock = assets.default_source_lock()
        lock["scripts"]["commit"] = "not a commit"
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            output = root / "output"
            output.mkdir()
            (output / "manifest.json").write_text("preserved")
            with self.assertRaises(ValueError):
                assets.build(root / "db", root / "scripts", output, lock)
            self.assertEqual((output / "manifest.json").read_text(), "preserved")
            self.assertEqual(len(list(output.iterdir())), 1)

    def test_changed_pins_build_real_sqlite_and_git_sources_without_global_mutation(self):
        baseline = assets.default_source_lock()
        candidate = copy.deepcopy(baseline)
        candidate["databases"]["commit"] = "a" * 40
        candidate["scripts"]["duplicateBasenames"] = {}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db, scripts, output = root / "db", root / "scripts", root / "output"
            db.mkdir(); scripts.mkdir()
            for index, name in enumerate(assets.DB_SOURCES):
                path = db / name
                with sqlite3.connect(path) as connection:
                    connection.execute("CREATE TABLE datas (id INTEGER PRIMARY KEY,ot INTEGER,alias INTEGER,setcode INTEGER,type INTEGER,atk INTEGER,def INTEGER,level INTEGER,race INTEGER,attribute INTEGER,category INTEGER)")
                    connection.execute("CREATE TABLE texts (id INTEGER PRIMARY KEY,name TEXT,desc TEXT)")
                    record = row(code=100 + index)
                    connection.execute("INSERT INTO datas VALUES (?,?,?,?,?,?,?,?,?,?,?)", record[:11])
                    connection.execute("INSERT INTO texts VALUES (?,?,?)", (record[0], *record[11:]))
                data = path.read_bytes()
                candidate["databases"]["files"][name] = {"bytes": len(data), "sha256": assets.sha256(data)}
            for name, text in {"constant.lua": "return 1\n", "utility.lua": "return 2\n",
                               "unofficial/proc_unofficial.lua": "return 3\n",
                               "COPYING": "Fixture licence text\n", "README.md": "Fixture source notice\n"}.items():
                path = scripts / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(text)
            subprocess.run(["git", "init", "--quiet", "--template=", str(scripts)], check=True)
            subprocess.run(["git", "-C", str(scripts), "add", "."], check=True)
            subprocess.run(["git", "-C", str(scripts), "-c", "user.name=Source fixture", "-c", "user.email=fixture@example.invalid",
                            "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "Source fixture"], check=True)
            commit = subprocess.run(["git", "-C", str(scripts), "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
            candidate["scripts"]["commit"] = commit
            lock_path = root / "lock.json"
            lock_path.write_bytes(assets.json_bytes(candidate))
            manifest = assets.build(db, scripts, output, lock_path)
            self.assertEqual(manifest["cardDataCommit"], "a" * 40)
            self.assertEqual(manifest["scriptsCommit"], commit)
            self.assertEqual(manifest["counts"]["runtimeDataEntries"], 5)
            self.assertEqual(manifest["counts"]["luaFiles"], 3)
            self.assertEqual(manifest["counts"]["scriptBasenameCollisions"], 0)
            cards = json.loads((output / "card-data.json").read_bytes())
            script_pack = json.loads((output / "scripts.json").read_bytes())
            self.assertEqual(cards["sourceCommit"], "a" * 40)
            self.assertEqual(script_pack["sourceCommit"], commit)
            self.assertTrue(all(item["commit"] == "a" * 40 and "/" + "a" * 40 + "/" in item["url"]
                                for item in manifest["sources"]["databases"]))
            self.assertEqual(script_pack["aliases"]["proc_unofficial.lua"], "unofficial/proc_unofficial.lua")
            self.assertEqual(assets.default_source_lock(), baseline)
            # A correct size with a changed digest cannot reuse the accepted output.
            damaged = copy.deepcopy(candidate)
            damaged["databases"]["files"]["cards.cdb"]["sha256"] = "f" * 64
            previous = (output / "manifest.json").read_bytes()
            with self.assertRaisesRegex(ValueError, "checksum"):
                assets.build(db, scripts, output, damaged)
            self.assertEqual((output / "manifest.json").read_bytes(), previous)


def verify_built_pack(directory):
    manifest_bytes = (directory / "manifest.json").read_bytes()
    manifest = json.loads(manifest_bytes)
    expected = (directory / "manifest.sha256").read_text().split()[0]
    assert assets.sha256(manifest_bytes) == expected
    for name, descriptor in manifest["files"].items():
        data = (directory / name).read_bytes()
        assert len(data) == descriptor["bytes"], name
        assert assets.sha256(data) == descriptor["sha256"], name
        if name.endswith(".gz"):
            decoded = gzip.decompress(data)
            assert decoded == (directory / name[:-3]).read_bytes(), name
    cards = json.loads((directory / "card-data.json").read_bytes())
    scripts = json.loads((directory / "scripts.json").read_bytes())
    script_sources = json.loads((directory / "script-sources.json").read_bytes())
    assert len(cards["cardDataMap"]) == 24563
    assert len(cards["selectedSource"]) == 24575
    assert len(cards["runtimeExclusions"]) == 12
    excluded_codes = {str(item["code"]) for item in cards["runtimeExclusions"]}
    assert all(item["runtimeUsable"] is False and item["reason"] == "ZERO_CARD_TYPE"
               for item in cards["runtimeExclusions"])
    assert sum(len(rows) for rows in cards["recordsBySource"].values()) == 24575
    assert cards["duplicateResolutions"] == []
    assert len(scripts["scriptsMap"]) == 23060
    assert len(script_sources["files"]) == 23062
    assert len(scripts["duplicateResolutions"]) == 4
    assert manifest["cardDataHash"] == assets.sha256((directory / "card-data.json").read_bytes())
    assert manifest["scriptsManifestHash"] == assets.sha256((directory / "script-sources.json").read_bytes())
    expanded = dict(scripts["scriptsMap"])
    for alias, path in scripts["aliases"].items():
        assert path in scripts["scriptsMap"]
        assert alias not in expanded
        expanded[alias] = scripts["scriptsMap"][path]
    assert "Duel.Draw" in expanded["c70368879.lua"]
    assert expanded["proc_unofficial.lua"] == scripts["scriptsMap"]["unofficial/proc_unofficial.lua"]
    for source, records in cards["recordsBySource"].items():
        for code, record in records.items():
            if code in excluded_codes:
                assert record["data"]["type"] == 0
                assert code not in cards["cardDataMap"]
            else:
                assert record["data"] == cards["cardDataMap"][code]
            assert cards["selectedSource"][code] == source
    assert manifest["applicationLicenseChanged"] is False
    assert manifest["licenses"]["databases"]["status"] == "UNSPECIFIED_IN_REPOSITORY_SNAPSHOT"
    print("universal_assets: complete pinned packs, all records, aliases, integrity and provenance passed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--pack-dir", type=Path)
    args, remaining = parser.parse_known_args()
    suite = unittest.TestSuite(unittest.defaultTestLoader.loadTestsFromTestCase(case)
                               for case in (ConversionTests, SourceLockTests))
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    if not result.wasSuccessful():
        raise SystemExit(1)
    if args.pack_dir:
        verify_built_pack(args.pack_dir)
