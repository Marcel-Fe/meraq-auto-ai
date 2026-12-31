"""Macht aus der amtlichen Liste der Schlüsselnummern kleine Dateien für die App.

Quelle: Kraftfahrt-Bundesamt, FZ 6 „Bestand an Kraftfahrzeugen und Kraftfahrzeuganhängern nach
Herstellern und Typen“, Datenlizenz Deutschland – Namensnennung – Version 2.0. Erscheint jährlich:
https://www.kba.de/DE/Statistik/Fahrzeuge/Bestand/ListeHerstellerTypSchluesselnummern/typschluesselnummern_node.html

NICHT verwenden: Verzeichnis SV 4 (mit kW und Hubraum). Dort ist die Weitergabe nur mit Zustimmung erlaubt.

Aufruf: python scripts/build-type-keys.py <fz6_JAHR.xlsx>
"""
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
OUT = Path(__file__).resolve().parent.parent / "public" / "kba"

book = zipfile.ZipFile(sys.argv[1])
shared = ["".join(t.text or "" for t in si.iter(NS + "t")) for si in ElementTree.fromstring(book.read("xl/sharedStrings.xml"))]


def cells(row):
    for c in row:
        v = c.find(NS + "v")
        if v is not None:
            yield (shared[int(v.text)] if c.get("t") == "s" else v.text).strip()


groups = defaultdict(lambda: defaultdict(list))
for sheet in (n for n in book.namelist() if n.startswith("xl/worksheets/sheet")):
    for row in ElementTree.fromstring(book.read(sheet)).iter(NS + "row"):
        r = list(cells(row))
        if len(r) == 5 and re.fullmatch(r"\d{4}", r[0]) and re.fullmatch(r"[0-9A-Z]{3}", r[2]) and r[4].isdigit():
            hsn, maker, tsn, name, count = (x.replace("|", "/") for x in r)
            groups[hsn[:2]][(hsn, maker)].append(f"{tsn}|{name}|{count}")

total = sum(len(v) for g in groups.values() for v in g.values())
if total < 50_000:
    sys.exit(f"Nur {total} Typen gelesen, der Aufbau der Datei hat sich wohl geändert. Nichts geschrieben.")
OUT.mkdir(parents=True, exist_ok=True)
for part, makers in groups.items():
    lines = []
    for (hsn, maker), types in sorted(makers.items()):
        lines += [f"#{hsn}|{maker}", *types]
    (OUT / f"{part}.txt").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
print(f"{total} Typen in {len(groups)} Dateien")
