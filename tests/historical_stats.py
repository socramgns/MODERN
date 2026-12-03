#!/usr/bin/env python3
"""Exact original-ID/type statistics review over pinned historical SQLite bytes.

No catalogue writes, network access, identity migrations or fabricated official
certifications. Temporary fixtures are explicitly adversarial data copies.
"""
from pathlib import Path
import copy
import hashlib
import importlib.util
import json
import shutil
import subprocess
import tempfile
import unittest
from unittest import mock

ROOT=Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location('review_historical_stats',ROOT/'tools/review_historical_stats.py')
H=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(H)
DIR=ROOT/H.DIRECTORY


class HistoricalStatisticsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.review=H.load_review()
        cls.baseline=H.get_baseline_rows()
        cls.manifest=H.read_json(ROOT/'src/data/catalog-manifest.json')
        cls.original_data_files={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in [ROOT/'src/data/cards.json',ROOT/'src/data/catalog-manifest.json',DIR/'historical-statistics-review.json']}
        cls.index={row[0]:i for i,row in enumerate(cls.baseline)}
        cls.first=cls.review['records'][0]

    def assertRejected(self,operation,code):
        with self.assertRaisesRegex((ValueError,TypeError),code):operation()

    def tempFixture(self):
        temp=tempfile.TemporaryDirectory(prefix='ygo-historical-review-')
        self.addCleanup(temp.cleanup)
        root=Path(temp.name)
        shutil.copytree(DIR,root/H.DIRECTORY)
        return root

    def test_01_actual_bytes_recompute_48_records_144_fields_and_3_exclusions(self):
        r=H.load_review()
        self.assertEqual(r,H._recompute_review()|{'reviewSha256':H.REVIEW_SHA256})
        self.assertEqual(r['recordCount'],48);self.assertEqual(r['patchedFieldCount'],144)
        self.assertEqual([x['id'] for x in r['excludedRecords']],[100000620,101111010,101111011])
        self.assertEqual(len(r['sources']),7)
        self.assertEqual(sum(x['targetRows'] for x in r['sourceAudits']),107)
        self.assertTrue(all(x['sha256Verified'] and x['gitBlobVerified'] and x['sqliteQuickCheck']=='ok' for x in r['sourceAudits']))

    def test_02_baseline_and_reviewed_hashes_bind_the_complete_catalogue(self):
        self.assertEqual(H.digest(H.encode(self.baseline)),H.BASELINE_SHA256)
        output,meta=H.apply_review(self.baseline,self.manifest)
        self.assertEqual(H.digest(H.encode(output)),H.REVIEWED_CATALOGUE_SHA256)
        self.assertEqual(meta['reviewedCatalogueSha256'],H.REVIEWED_CATALOGUE_SHA256)
        self.assertEqual(meta['baselineCatalogueSha256'],H.BASELINE_SHA256)
        self.assertEqual(meta['reviewSha256'],H.REVIEW_SHA256)
        self.assertEqual(meta['catalogueHashEncoding'],'PYTHON_JSON_COMPACT/UTF-8')
        self.assertEqual(meta['runtimeHashEncoding'],'JSON.stringify/UTF-8')
        self.assertEqual(H.runtime_digest(self.baseline),meta['baselineRuntimeSha256'])
        self.assertEqual(H.runtime_digest(output),meta['reviewedRuntimeSha256'])

    def test_03_only_144_missing_fields_change_every_identity_and_other_column_is_preserved(self):
        original=copy.deepcopy(self.baseline);manifest=copy.deepcopy(self.manifest)
        output,meta=H.apply_review(original,manifest)
        allowed={(r['id'],p['index']):p['to'] for r in self.review['records'] for p in r['patchedFields']}
        differences=[]
        for before,after in zip(original,output):
            self.assertEqual(before[0],after[0]);self.assertEqual(len(before),len(after))
            for n,(a,b) in enumerate(zip(before,after)):
                if a!=b:differences.append((before[0],n));self.assertIsNone(a);self.assertEqual(b,allowed[(before[0],n)])
        self.assertEqual(set(differences),set(allowed));self.assertEqual(len(differences),144)
        self.assertEqual(original,self.baseline);self.assertEqual(manifest,self.manifest)
        output[0][1]='caller edit';meta['records'][0]['name']='caller edit'
        self.assertEqual(self.baseline[0],original[0]);self.assertEqual(H.load_review(),self.review)

    def test_04_idempotence_uses_exact_approved_values_and_reconstructs_original_rows(self):
        first,meta=H.apply_review(self.baseline,self.manifest)
        second,meta2=H.apply_review(first,self.manifest)
        self.assertEqual(second,first);self.assertEqual(meta2,meta)
        self.assertEqual(H.reconstruct_baseline(first),self.baseline)
        self.assertEqual(H.get_baseline_rows(first),self.baseline)

    def test_05_unknown_statistics_reduce_51_to_3_without_promoting_any_source(self):
        output,meta=H.apply_review(self.baseline,self.manifest)
        missing=lambda rows:[r[0] for r in rows if r[3]&1 and any(not H.finite(r[n]) for n,_ in H.FIELDS)]
        self.assertEqual(len(missing(self.baseline)),51)
        self.assertEqual(sorted(missing(output)),[100000620,101111010,101111011])
        self.assertEqual(len(self.manifest['unmatchedLegacyRows']),98)
        self.assertTrue(all(r['id'] in {x['id'] for x in self.manifest['unmatchedLegacyRows']} for r in meta['records']))
        self.assertFalse(meta['sourceMatchingPromoted']);self.assertFalse(meta['officialIdentityCertified'])
        self.assertFalse(meta['officialAvailabilityVerified']);self.assertFalse(meta['automaticRuleImplementation'])
        self.assertEqual(meta['authority'],'SECONDARY_HISTORICAL_TECHNICAL_DATABASE')

    def test_06_conflicting_and_wrong_full_types_remain_unknown_with_all_evidence_preserved(self):
        output,_=H.apply_review(self.baseline,self.manifest)
        by_id={r[0]:r for r in output}
        for excluded in self.review['excludedRecords']:
            self.assertEqual(by_id[excluded['id']],self.baseline[self.index[excluded['id']]])
            self.assertTrue(all(by_id[excluded['id']][n] is None for n,_ in H.FIELDS))
            self.assertFalse(excluded['changesApplied']);self.assertTrue(excluded['sourceMatches'])
        self.assertEqual(self.review['excludedRecords'][0]['disposition'],'CONFLICTING_HISTORICAL_VALUES_PRESERVE_UNKNOWN')
        self.assertTrue(all(r['disposition']=='EXACT_TYPE_EVIDENCE_UNAVAILABLE_PRESERVE_UNKNOWN' for r in self.review['excludedRecords'][1:]))

    def test_07_target_type_flag_difference_cannot_be_accepted_as_a_broad_type_match(self):
        bad=copy.deepcopy(self.baseline);bad[self.index[self.first['id']]][3]+=0x2000000
        self.assertRejected(lambda:H.apply_review(bad,self.manifest),'IDENTITY_OR_TYPE_CHANGED')

    def test_08_target_id_name_description_or_source_changes_cannot_rebind_original_evidence(self):
        for column,value in [(0,999999999),(1,'different name'),(2,'different description'),(6,'cards.cdb')]:
            bad=copy.deepcopy(self.baseline);bad[self.index[self.first['id']]][column]=value
            self.assertRejected(lambda:H.apply_review(bad,self.manifest),'TARGET_MISSING|IDENTITY_OR_TYPE_CHANGED|ORIGINAL_ROW_CHANGED')

    def test_09_existing_zero_variable_markers_and_other_known_values_are_never_overwritten(self):
        output,_=H.apply_review(self.baseline,self.manifest)
        patched={r['id'] for r in self.review['records']};known=0
        for before,after in zip(self.baseline,output):
            if before[0] not in patched:
                for index,_ in H.FIELDS:
                    if H.finite(before[index]):self.assertEqual(after[index],before[index]);known+=1
        self.assertGreater(known,10000)
        for value in [0,-1,-2,100,False,2100.0]:
            bad=copy.deepcopy(self.baseline);bad[self.index[self.first['id']]][8]=value
            self.assertRejected(lambda:H.apply_review(bad,self.manifest),'EXISTING_VALUE_CONFLICT')

    def test_10_nonfinite_and_missing_or_duplicated_catalogue_rows_are_rejected(self):
        for mutate,code in [(lambda rows:rows.pop(self.index[self.first['id']]),'TARGET_MISSING'),(lambda rows:rows.append(copy.deepcopy(rows[0])),'DUPLICATE_ID'),(lambda rows:rows[0].__setitem__(8,float('nan')),'Out of range float values')]:
            bad=copy.deepcopy(self.baseline);mutate(bad);self.assertRejected(lambda:H.apply_review(bad,self.manifest),code)

    def test_11_partial_applied_rows_retain_only_null_or_exact_supported_integer_values(self):
        partially=copy.deepcopy(self.baseline);record=self.first
        partially[self.index[record['id']]][8]=record['statistics']['atk']
        out,_=H.apply_review(partially,self.manifest)
        expected,_=H.apply_review(self.baseline,self.manifest)
        self.assertEqual(out,expected)
        partially[self.index[record['id']]][9]=99999999
        self.assertRejected(lambda:H.apply_review(partially,self.manifest),'EXISTING_VALUE_CONFLICT')

    def test_12_no_name_join_or_mapping_target_can_supply_a_patch_for_another_identity(self):
        bad=copy.deepcopy(self.review);bad['records'][0]['id']=57157964
        self.assertRejected(lambda:H.apply_review(self.baseline,self.manifest,bad),'CALLER_MISMATCH')
        self.assertEqual(H.load_review()['records'][0]['id'],self.first['id'])

    def test_13_caller_cannot_change_approved_type_values_source_or_certifications(self):
        mutations=[lambda r:r['records'][0].__setitem__('typeBits',1),lambda r:r['records'][0]['patchedFields'][0].__setitem__('to',0),lambda r:r['records'][0].__setitem__('sourceIds',[]),lambda r:r.__setitem__('officialIdentityCertified',True),lambda r:r['sources'][0].__setitem__('url','https://example.org/other.cdb')]
        for change in mutations:
            bad=copy.deepcopy(self.review);change(bad);self.assertRejected(lambda:H.apply_review(self.baseline,self.manifest,bad),'CALLER_MISMATCH')

    def test_14_manifest_cannot_promote_reviewed_legacy_identity_to_current_source_matching(self):
        bad=copy.deepcopy(self.manifest);bad['unmatchedLegacyRows']=[r for r in bad['unmatchedLegacyRows'] if r['id']!=self.first['id']]
        self.assertRejected(lambda:H.apply_review(self.baseline,bad),'SOURCE_MATCH_PROMOTION_FORBIDDEN')

    def test_15_source_byte_change_is_rejected_before_opening_modified_sqlite(self):
        root=self.tempFixture();p=root/H.DIRECTORY/H.SOURCE_PINS[0][6];raw=bytearray(p.read_bytes());raw[-1]^=1;p.write_bytes(raw)
        self.assertRejected(lambda:H.load_review(root),'SOURCE_BYTES_MISMATCH')

    def test_16_source_commit_url_hash_path_or_retrieval_claim_cannot_replace_code_pins(self):
        root=self.tempFixture();p=root/H.DIRECTORY/'historical-statistics-source-receipts.json';original=H.read_json(p)
        for key,value in [('commit','0'*40),('url','https://example.org/other.cdb'),('sha256','0'*64),('storedFile','../../escape.cdb'),('httpStatus',201),('tlsValidationDisabled',True)]:
            bad=copy.deepcopy(original);bad['sources'][0][key]=value;p.write_text(json.dumps(bad))
            self.assertRejected(lambda:H.load_review(root),'SOURCE_PIN_MISMATCH')
        p.write_text(json.dumps(original))

    def test_17_original_target_bytes_cannot_be_rewritten_even_with_a_coinciding_id(self):
        root=self.tempFixture();p=root/H.DIRECTORY/'historical-statistics-original-targets.json';rows=H.read_json(p);rows[0][3]+=0x2000000;p.write_bytes(H.encode(rows))
        self.assertRejected(lambda:H.load_review(root),'ORIGINAL_TARGET_BYTES_MISMATCH')

    def test_18_saved_review_and_summary_changes_are_not_authenticated_by_claimed_fingerprints(self):
        root=self.tempFixture();p=root/H.DIRECTORY/'historical-statistics-review.json';bad=H.read_json(p);bad['records'][0]['statistics']['atk']=0;p.write_text(json.dumps(bad))
        self.assertRejected(lambda:H.load_review(root),'REVIEW_CONTENT_MISMATCH')
        bad['reviewSha256']=H.digest(H.encode({k:v for k,v in bad.items() if k!='reviewSha256'}));p.write_text(json.dumps(bad))
        self.assertRejected(lambda:H.load_review(root),'REVIEW_PIN_MISMATCH')

    def test_19_duplicate_json_and_reserved_keys_are_rejected_without_interpreting_code(self):
        root=self.tempFixture();p=root/H.DIRECTORY/'historical-statistics-source-receipts.json'
        for text in ['{"sources":[],"sources":[]}','{"__proto__":{}}','{"n":NaN}']:
            p.write_text(text);self.assertRejected(lambda:H.load_review(root),'DUPLICATE_OR_RESERVED_JSON_KEY|NONFINITE_JSON')

    def test_20_foreign_invalid_assets_are_counted_but_not_imported_or_used_as_evidence(self):
        audits=self.review['sourceAudits'];foreign=[tuple(r) for a in audits for r in a['outsideScopeInvalidRowDeclarations']]
        self.assertEqual(len(foreign),20);self.assertEqual(len(set(foreign)),11)
        self.assertEqual([a['outsideScopeInvalidRows'] for a in audits],[0,10,10,0,0,0,0])
        self.assertTrue(all(r['id']>0 for r in self.review['records']))
        self.assertEqual(sum(a['targetRows'] for a in audits),107)

    def test_21_stats_ranges_distinguish_zero_variable_link_markers_and_packed_level(self):
        for value in [-2,-1,0,2147483647]:self.assertTrue(H.valid_stat(value,8,33))
        for value in [-3,2147483648,None,True,1.5]:self.assertFalse(H.valid_stat(value,8,33))
        self.assertFalse(H.valid_stat(-1,9,0x4000001));self.assertTrue(H.valid_stat(0,9,0x4000001))
        self.assertTrue(H.valid_stat(0xffffffff,10,1));self.assertFalse(H.valid_stat(0x100000000,10,1))

    def test_22_unrelated_runtime_changes_require_nonstrict_mode_and_do_not_change_frozen_base_anchor(self):
        live=copy.deepcopy(self.baseline);id_set={r['id'] for r in self.review['records']}|{r['id'] for r in self.review['excludedRecords']};i=next(i for i,r in enumerate(live) if r[0] not in id_set)
        live[i][2]+=' Synthetic legitimate current-source transport fixture.'
        self.assertRejected(lambda:H.apply_review(live,self.manifest),'BASELINE_CATALOGUE_MISMATCH')
        out,meta=H.apply_review(live,self.manifest,strict_baseline=False)
        self.assertEqual(out[i],live[i]);self.assertNotEqual(H.digest(H.encode(out)),meta['reviewedCatalogueSha256'])
        self.assertEqual(meta['reviewedCatalogueSha256'],H.REVIEWED_CATALOGUE_SHA256)
        self.assertEqual(H.reconstruct_baseline(out,require_hash=False),live)

    def test_24_browser_json_stringify_has_separate_pinned_hashes_and_matching_48_target_hashes(self):
        output,meta=H.apply_review(self.baseline,self.manifest)
        script="const fs=require('fs'),c=require('crypto'),v=JSON.parse(fs.readFileSync(0,'utf8'));const h=x=>c.createHash('sha256').update(JSON.stringify(x),'utf8').digest('hex');process.stdout.write(JSON.stringify({baseline:h(v.baseline),reviewed:h(v.reviewed),targets:v.targets.map(h)}));"
        payload={'baseline':self.baseline,'reviewed':output,'targets':[self.baseline[self.index[r['id']]] for r in self.review['records']]}
        result=subprocess.run(['node','-e',script],input=H.encode(payload),capture_output=True,check=True)
        hashes=json.loads(result.stdout)
        self.assertEqual(hashes['baseline'],H.BASELINE_RUNTIME_SHA256)
        self.assertEqual(hashes['reviewed'],H.REVIEWED_RUNTIME_SHA256)
        self.assertEqual(hashes['baseline'],meta['baselineRuntimeSha256'])
        self.assertEqual(hashes['reviewed'],meta['reviewedRuntimeSha256'])
        self.assertNotEqual(hashes['baseline'],H.BASELINE_SHA256)
        self.assertNotEqual(hashes['reviewed'],H.REVIEWED_CATALOGUE_SHA256)
        self.assertEqual(hashes['targets'],[r['originalRowSha256'] for r in self.review['records']])

    def test_25_all_catalogue_integers_are_exact_node_numbers_despite_shortest_decimal_spelling(self):
        # The differing race flag is exactly 2**62 in IEEE754. Node prints its
        # shortest equivalent decimal, whereas Python retains the original int.
        values=sorted({v for row in self.baseline for v in row if type(v) is int})
        script="const fs=require('node:fs'),v=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify({inexact:v.filter(s=>!Number.isFinite(Number(s))||BigInt(Number(s)).toString()!==s),changed:v.filter(s=>JSON.stringify(Number(s))!==s),large:{input:String(2n**62n),shortest:JSON.stringify(2**62),exact:BigInt(2**62).toString()}}));"
        result=subprocess.run(['node','-e',script],input=H.encode([str(v) for v in values]),capture_output=True,check=True)
        proof=json.loads(result.stdout)
        self.assertEqual(proof['inexact'],[])
        self.assertEqual(proof['changed'],[str(2**62)])
        self.assertEqual(proof['large'],{'input':'4611686018427387904','shortest':'4611686018427388000','exact':'4611686018427387904'})
        self.assertEqual(len([row for row in self.baseline if row[7]==2**62]),14)
        self.assertFalse(any(any(type(v)is int and v==2**62 for v in self.baseline[self.index[r['id']]]) for r in self.review['records']))

    def test_26_strict_application_checks_both_real_runtime_digests(self):
        actual=H.runtime_digest
        for fail_at,code in [(1,'BASELINE_RUNTIME_HASH_MISMATCH'),(2,'REVIEWED_RUNTIME_HASH_MISMATCH')]:
            calls=[]
            def altered(value):
                calls.append(None)
                return '0'*64 if len(calls)==fail_at else actual(value)
            with mock.patch.object(H,'runtime_digest',side_effect=altered):
                self.assertRejected(lambda:H.apply_review(self.baseline,self.manifest),code)
            self.assertEqual(len(calls),fail_at)

    def test_27_runtime_hash_data_is_not_executed_as_javascript(self):
        value=['process.exit(99)','${process.exit(99)}','`process.exit(99)`',{'code':'require("node:fs").readFileSync("/etc/passwd")'}]
        # With admitted strings and small integers Python and JS spelling agree.
        self.assertEqual(H.runtime_digest(value),H.digest(H.encode(value)))

    def test_28_runtime_hash_and_encoding_claims_cannot_replace_review_pins(self):
        for key,value in [('catalogueHashEncoding','JSON.stringify/UTF-8'),('runtimeHashEncoding','UTF-16'),('baselineRuntimeSha256','0'*64),('reviewedRuntimeSha256','0'*64)]:
            bad=copy.deepcopy(self.review);bad[key]=value
            self.assertRejected(lambda:H.apply_review(self.baseline,self.manifest,bad),'CALLER_MISMATCH')

    def test_29_missing_node_or_malformed_runtime_hash_fails_closed(self):
        with mock.patch.object(H.subprocess,'run',side_effect=FileNotFoundError('explicit unavailable-node fixture')):
            self.assertRejected(lambda:H.runtime_digest([]),'RUNTIME_ENCODING_VERIFICATION_FAILED')
        with mock.patch.object(H.subprocess,'run',return_value=subprocess.CompletedProcess(['node'],0,b'not-a-hash',b'')):
            self.assertRejected(lambda:H.runtime_digest([]),'RUNTIME_HASH_INVALID')

    def test_23_local_json_target_and_review_source_files_remain_unchanged(self):
        for name,expected in self.original_data_files.items():
            self.assertEqual(hashlib.sha256(Path(name).read_bytes()).hexdigest(),expected)


if __name__=='__main__':
    suite=unittest.defaultTestLoader.loadTestsFromTestCase(HistoricalStatisticsTests)
    result=unittest.TextTestRunner(verbosity=2).run(suite)
    print(json.dumps({'schema':'ygo-historical-statistics-tests/v1','pass':result.wasSuccessful(),'groups':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),'scope':'PINNED_REAL_SQLITE_EXACT_ORIGINAL_ID_FULL_TYPE_AND_EXPLICIT_ADVERSARIAL_TEMPORARY_COPIES_NO_OFFICIAL_CERTIFICATION'}))
    raise SystemExit(0 if result.wasSuccessful() else 1)
