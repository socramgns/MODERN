#!/usr/bin/env python3
"""Verify retained research offline; no network, writes, or pool certification."""

import hashlib
import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlsplit


ROOT = Path(__file__).resolve().parent
VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}


class Node:
    def __init__(self, tag="root", attrs=()):
        self.tag = tag
        self.attrs = dict(attrs)
        self.children = []

    def walk(self):
        yield self
        for child in self.children:
            if isinstance(child, Node):
                yield from child.walk()

    def text(self):
        return " ".join(child.text() if isinstance(child, Node) else child for child in self.children)

    def has_class(self, name):
        return name in self.attrs.get("class", "").split()


class Document(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.root = Node()
        self.stack = [self.root]
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs)
        self.stack[-1].children.append(node)
        if tag not in VOID_TAGS:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, attrs))

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                return

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def only(items):
    items = list(items)
    assert len(items) == 1, f"Expected one element, found {len(items)}"
    return items[0]


def normalized(value):
    return " ".join(value.split())


def product_rows(path):
    document = Document(path)
    date_view = only(node for node in document.root.walk() if node.attrs.get("id") == "card_list_3")
    result = []
    for row in date_view.walk():
        if not row.has_class("t_row"):
            continue
        nodes = list(row.walk())
        date = normalized(only(node for node in nodes if node.has_class("time")).text()).replace("/", "-")
        category = normalized(only(node for node in nodes if node.has_class("catergory")).text())
        main = only(node for node in nodes if node.has_class("main"))
        name = only(node for node in main.walk() if node.tag == "p").text().strip()
        detail = only(node for node in main.walk() if node.has_class("link_value")).attrs["value"]
        pid = only(parse_qs(urlsplit(detail).query)["pid"])
        result.append({"date": date, "name": name, "category": category, "pid": pid, "sourcePath": detail})
    assert len({row["pid"] for row in result}) == len(result)
    return result


def roster_rows(path):
    document = Document(path)
    roster = only(node for node in document.root.walk() if node.attrs.get("id") == "card_list")
    result = []
    for row in roster.walk():
        if not row.has_class("t_row"):
            continue
        nodes = list(row.walk())
        cid = only(node for node in nodes if node.has_class("cid")).attrs["value"]
        name = only(node for node in nodes if node.tag == "img" and node.attrs.get("id", "").startswith("card_image_")).attrs["alt"]
        detail = only(node for node in nodes if node.has_class("link_value")).attrs["value"]
        assert only(parse_qs(urlsplit(detail).query)["cid"]) == cid
        result.append({"cid": cid, "name": name, "detailPath": detail})
    assert len({row["cid"] for row in result}) == len(result)
    assert len({row["name"] for row in result}) == len(result)
    text = normalized(document.root.text())
    assert f"Total of {len(result)} Card(s)" in text
    return result


def load(relative):
    return json.loads((ROOT / relative).read_text(encoding="utf-8"))


def verify():
    manifest = load("manifest.json")
    listed = {entry["path"] for entry in manifest["files"]}
    actual = {str(path.relative_to(ROOT)) for path in ROOT.rglob("*") if path.is_file() and path.name != "manifest.json"}
    assert listed == actual, "Manifest file inventory differs"
    for entry in manifest["files"]:
        data = (ROOT / entry["path"]).read_bytes()
        assert len(data) == entry["bytes"], entry["path"]
        assert hashlib.sha256(data).hexdigest() == entry["sha256"], entry["path"]
    assert manifest["captureDate"] == "2026-12-06"
    assert manifest["fileCountExcludingManifest"] == len(listed)
    assert manifest["bytesExcludingManifest"] == sum(entry["bytes"] for entry in manifest["files"])
    for path in ROOT.rglob("*.json"):
        value = json.loads(path.read_text(encoding="utf-8"))
        for flag in ("currentListProven", "officiallyCertifiedPool", "completePool"):
            assert value[flag] is False, (path.name, flag)
        assert value["criteriaClosed"] == [], path.name
        assert value["captureDate"] == "2026-12-06", path.name
        if value.get("sourceDocument"):
            data = (ROOT / value["sourceDocument"]).read_bytes()
            assert value["sourceBytes"] == len(data), path.name
            assert value["sourceSha256"] == hashlib.sha256(data).hexdigest(), path.name
    receipts = [load(path) for path in sorted(listed) if path.startswith("receipts/")]
    for receipt in receipts:
        if receipt.get("documentPath"):
            data = (ROOT / receipt["documentPath"]).read_bytes()
            assert receipt["httpStatus"] == 200
            assert len(data) == receipt["bytes"]
            assert hashlib.sha256(data).hexdigest() == receipt["sha256"]
    primary = [row for row in receipts if row["phase"] == "source-research"]
    assert len(primary) == 13
    assert sum(row.get("httpStatus") == 200 for row in primary) == 6
    assert sum(row.get("failureKind") == "PROXY_TUNNEL_403" for row in primary) == 6
    assert sum(row.get("httpStatus") == 404 for row in primary) == 1
    status = load("witnesses/source-status.json")
    assert status["attempts"] == [{"id": row["id"], "httpStatus": row.get("httpStatus"), "failureKind": row.get("failureKind")} for row in primary]
    assert status["counts"] == {"attempts": 13, "http200": 6, "proxyTunnel403": 6, "http404": 1}
    speed = load("witnesses/speed-products.json")
    products = product_rows(ROOT / speed["sourceDocument"])
    speed_rows = [row for row in products if "【SPEED DUEL】" in row["category"]]
    assert speed["products"] == speed_rows
    assert speed["productCount"] == len(speed_rows) == 25
    assert len(products) == 938
    for filename, expected in (("speed-battle-city-finals-roster.json", 198), ("dark-beginning-2-roster.json", 250)):
        witness = load("witnesses/" + filename)
        assert witness["cards"] == roster_rows(ROOT / witness["sourceDocument"])
        assert witness["cardCount"] == len(witness["cards"]) == expected
        assert witness["passcodeMapProvided"] is False
    historical = load("witnesses/historical-products.json")
    historical_rows = product_rows(ROOT / historical["sourceDocument"])
    assert historical["products"] == historical_rows
    assert historical["totalRenderedDateRows"] == len(historical_rows) == 938
    subsets = {
        "candidateProductsFrom2002Through2005April1": [row["pid"] for row in historical_rows if "2002-01-01" <= row["date"] <= "2005-04-01"],
        "productsAfterApril1ThroughAugust1": [row["pid"] for row in historical_rows if "2005-04-01" < row["date"] <= "2005-08-01"],
        "suspiciousPlaceholderDateProducts": [row["pid"] for row in historical_rows if row["date"] == "1990-01-01"],
    }
    for key, expected in subsets.items():
        assert historical[key]["productPids"] == expected
        assert historical[key]["count"] == len(expected)
    assert [len(value) for value in subsets.values()] == [59, 8, 46]
    facts = load("witnesses/speed-product-facts.json")
    product_text = normalized(Document(ROOT / facts["sourceDocument"]).root.text())
    for quote in facts["retainedStatements"]:
        assert quote in product_text, quote
    assert facts["physicalBoxCounts"] == {"commonCardCopies": 200, "skillCardCopies": 20}
    assert facts["rosterUniqueCidCount"] == 198
    assert facts["countsEquivalent"] is False
    print(json.dumps({"result": "PASS", "captureDate": "2026-12-06", "filesVerifiedExcludingManifest": len(listed), "htmlDocuments": len(list(ROOT.glob("sources/*.html"))), "sourceReceipts": len(receipts), "speedProducts": 25, "speedRosterUniqueCids": 198, "historicalRows": 938, "historicalSubsets": [59, 8, 46], "darkBeginning2UniqueCids": 250, "criteriaClosed": []}, ensure_ascii=False))


if __name__ == "__main__":
    verify()
