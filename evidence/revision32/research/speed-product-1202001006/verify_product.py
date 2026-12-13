#!/usr/bin/env python3
"""Recheck one retained Speed product and five technical candidates, offline.

This verifies stored bytes and a bounded extraction. It does not authenticate
the origin again, select official passcodes, install a pool or close C29.
"""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import parse_qs, urlsplit
import hashlib
import json
import re

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
PID = '1202001006'
TITLE = 'SPEED DUEL: TRIALS OF THE KINGDOM Sneak Peak'
SOURCE_SHA = 'c5f3276fdb244ce1f5468947cd0c086346caef34b99fae2936a35a5d0e1a6b5b'
CATALOGUE_SHA = '0c7f05ccd033ab94186b62f909605a66bed0209ebffcef33da51b161a434f78f'
CATALOGUE_MANIFEST_SHA = '882c29b841e4ce1672a279daaa828daaf2a07d69bc1645fc76dd2530f0bddc90'
TECHNICAL_COMMIT = 'ae5dedb957c2c48ab86554fee08a0fca73d8b1cf'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load(path):
    return json.loads(path.read_text())


def space(value):
    return ' '.join(str(value).split())


class ProductParser(HTMLParser):
    """Recognize the exact retained gallery's title, date and card rows."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title, self.date, self.text, self.rows = [], [], [], []
        self.h1, self.preview, self.title_parts = False, False, []
        self.row, self.div_depth, self.name_depth = None, 0, 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = set(attrs.get('class', '').split())
        if tag == 'h1':
            self.h1 = True
            self.title_parts = []
        if tag == 'p' and attrs.get('id') == 'previewed':
            self.preview = True
        if tag == 'div':
            if self.row is not None:
                self.div_depth += 1
            elif 't_row' in classes:
                self.row = {'cid': None, 'nameParts': [], 'attributeLabels': []}
                self.div_depth = 1
        if self.row is not None:
            if tag == 'img' and attrs.get('src', '').startswith('external/image/parts/attribute/attribute_icon_'):
                label = attrs.get('alt')
                require(label in {'SPELL', 'TRAP', 'DARK', 'LIGHT', 'EARTH', 'FIRE', 'WIND', 'WATER', 'DIVINE'}, 'Unknown rendered card attribute')
                self.row['attributeLabels'].append(label)
            if tag == 'span':
                if self.name_depth:
                    self.name_depth += 1
                elif 'card_name' in classes:
                    self.name_depth = 1
            if tag == 'input' and 'link_value' in classes:
                value = attrs.get('value', '')
                cids = parse_qs(urlsplit(value).query).get('cid', [])
                require(len(cids) == 1 and re.fullmatch(r'[1-9][0-9]*', cids[0]), 'Missing or ambiguous official CID')
                require(self.row['cid'] in (None, cids[0]), 'Conflicting CID within one row')
                self.row['cid'] = cids[0]

    def handle_endtag(self, tag):
        if tag == 'h1':
            self.title.append(space(''.join(self.title_parts)))
            self.h1 = False
        if tag == 'p':
            self.preview = False
        if self.row is not None:
            if tag == 'span' and self.name_depth:
                self.name_depth -= 1
            if tag == 'div':
                self.div_depth -= 1
                if self.div_depth == 0:
                    require(len(self.row['attributeLabels']) == 1, 'Missing or ambiguous rendered card attribute')
                    label = self.row['attributeLabels'][0]
                    row = {'cid': self.row['cid'], 'name': space(''.join(self.row['nameParts'])), 'category': label if label in {'SPELL', 'TRAP'} else 'MONSTER'}
                    require(row['cid'] and row['name'], 'Incomplete official card row')
                    self.rows.append(row)
                    self.row, self.name_depth = None, 0

    def handle_data(self, data):
        self.text.append(data)
        if self.h1:
            self.title_parts.append(data)
        if self.preview:
            self.date.append(data)
        if self.row is not None and self.name_depth:
            self.row['nameParts'].append(data)


def verify():
    manifest = load(HERE / 'manifest.json')
    require(manifest['scope'] == 'BOUNDED_PRODUCT_DOCUMENTATION_NOT_LEGAL_POOL', 'Unexpected package scope')
    for row in manifest['files']:
        relative = Path(row['path'])
        require(not relative.is_absolute() and '..' not in relative.parts, 'Unsafe package path')
        path = HERE / relative
        require(path.is_file(), 'Missing required source: ' + row['path'])
        data = path.read_bytes()
        require(len(data) == row['bytes'] and sha(data) == row['sha256'], 'Package bytes differ: ' + row['path'])
    require({str(p.relative_to(HERE)) for p in HERE.rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.name != 'manifest.json'} == {r['path'] for r in manifest['files']}, 'Unbound package file')
    ledger = load(HERE / 'ledger.json')
    require(ledger['productPid'] == PID and ledger['productName'] == TITLE, 'Product identity differs')
    require(ledger['completeCapturedProductRoster'] is True and ledger['completeSpeedPool'] is False, 'Product/pool completeness confusion')
    require(ledger['officialPasscodesVerified'] is False and ledger['officiallyCertifiedPool'] is False and ledger['currentListProven'] is False and ledger['criteriaClosed'] == [] and ledger['runtimePoolInstalled'] is False, 'Unsupported certification or installation claim')
    require(ledger['region'] is None and ledger['printingEvidenceComplete'] is False and ledger['sourceOriginAuthenticatedInThisReview'] is False, 'Unknown provenance promoted to verified')
    source = HERE / ledger['source']['path']
    require(source.is_file(), 'Missing retained product source')
    raw = source.read_bytes()
    require(sha(raw) == SOURCE_SHA, 'Retained product source differs from fixed capture')
    receipt = load(HERE / ledger['source']['receiptPath'])
    witness = load(HERE / ledger['source']['witnessPath'])
    for retained in [receipt, witness]:
        require(retained['pid'] == PID and retained['productName'] == TITLE and retained['sha256'] == SOURCE_SHA and retained['bytes'] == len(raw) and retained['cardCount'] == 5 and retained['sourceDocument'] == ledger['source']['path'], 'Retained source receipt/witness differs')
        require(retained['currentListProven'] is False and retained['completePool'] is False and retained['passcodeMapProvided'] is False and retained['criteriaClosed'] == [], 'Retained source authority differs')
    require(ledger['source']['retrievedAt'] == receipt['retrievedAt'] == '2026-12-10T20:36:23.371408+00:00', 'Original capture date was relabeled')
    require(ledger['source']['url'] == receipt['sourceUrl'] == witness['sourceUrl'], 'Source URL differs')
    parsed = ProductParser()
    parsed.feed(raw.decode('utf-8'))
    require(parsed.title.count(TITLE) == 1, 'Captured product heading differs')
    require(space(''.join(parsed.date)) == '( Release Date : 11/30/2019 )' and ledger['productReleaseDate'] == '2019-11-30', 'Product release date differs')
    require(re.search(r'Total of\s+5\s+Card\(s\)', space(' '.join(parsed.text))), 'Source total does not confirm five cards')
    require(len(parsed.rows) == 5 and len({r['cid'] for r in parsed.rows}) == 5, 'Duplicate or missing product rows')
    require([(r['cid'], r['name']) for r in parsed.rows] == [(r['cid'], r['name']) for r in witness['cards']], 'Reextraction differs from retained witness')
    catalogue_path = ROOT / 'src/data/cards.json'
    catalogue_manifest_path = ROOT / 'src/data/catalog-manifest.json'
    require(catalogue_path.is_file() and catalogue_manifest_path.is_file(), 'Required repository catalogue source unavailable')
    catalogue_raw = catalogue_path.read_bytes()
    require(sha(catalogue_raw) == CATALOGUE_SHA and sha(catalogue_manifest_path.read_bytes()) == CATALOGUE_MANIFEST_SHA, 'Repository catalogue bindings differ')
    catalogue_manifest = load(catalogue_manifest_path)
    require(catalogue_manifest['sourceCommit'] == TECHNICAL_COMMIT and catalogue_manifest['rowSchema'][13] == 'alias', 'Technical catalogue schema/source differs')
    catalogue = json.loads(catalogue_raw)
    require(len(catalogue) == 21986, 'Technical catalogue count differs')
    require(len(ledger['cards']) == 5, 'Ledger card count differs')
    for official, item in zip(parsed.rows, ledger['cards']):
        require(item['officialCid'] == official['cid'] and item['officialName'] == official['name'] and item['rosterCategory'] == official['category'], 'Ledger official row differs')
        matches = [r for r in catalogue if r[1] == official['name'] and {1: 'MONSTER', 2: 'SPELL', 4: 'TRAP'}.get(int(r[3]) & 7) == official['category']]
        require(len(matches) == 1 and matches[0][6] == 'cards.cdb', 'Technical exact-name/category candidates changed')
        require(item['candidateTechnicalPasscodes'] == [matches[0][0]], 'Technical candidate ID differs')
        require(item['candidateTechnicalFamilyIds'] == [matches[0][13] or matches[0][0]], 'Technical alias-family candidate differs')
        require(item['selectedPasscode'] is None and item['officialPasscodeVerified'] is False and item['printingCode'] is None and item['printingRegion'] is None and item['speedLogoWitness'] is None, 'Candidate promoted to an official identity or printing')
    return {'schema': 'ygo-bounded-speed-product-verification/v1', 'pass': True, 'scope': manifest['scope'], 'productPid': PID, 'packageFilesVerified': len(manifest['files']), 'catalogueBindingsVerified': 2, 'officialRosterCidsReextracted': 5, 'exactTechnicalCandidateRows': 5, 'officialPasscodesSelected': 0, 'originAuthenticatedInThisRun': False, 'completeSpeedPool': False, 'runtimePoolInstalled': False, 'criteriaClosed': []}


if __name__ == '__main__':
    try:
        result = verify()
    except Exception as error:
        print(json.dumps({'pass': False, 'error': str(error)[:500], 'criteriaClosed': []}, ensure_ascii=False))
        raise SystemExit(1)
    print(json.dumps(result, ensure_ascii=False))
