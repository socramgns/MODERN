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
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(ConversionTests)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    if not result.wasSuccessful():
        raise SystemExit(1)
    if args.pack_dir:
        verify_built_pack(args.pack_dir)
