"""Builds content/generated/* and public/data/form-index.json from BÍN."""
import json
import re
import sys

from common import (
    GENERATED, ROOT, bin_lemma, load_dir, load_names, load_units, load_vocabulary, paradigm, word_id,
)
from drills import build_drills

# Forms a beginner can plausibly produce; keeps the index small.
KEEP = {
    "verb": re.compile(r"^(OP-(ÞF|ÞGF|ÞF|það)-)?(GM|MM)-(FH|NH|BH)"),
    "adj": re.compile(r"^(FSB|FVB|MST)"),
}


def main() -> int:
    errors, words, index = [], [], {}
    vocabulary = {word_id(w): w for w in load_vocabulary()["words"]}
    taught = []
    for stage, unit in load_units():
        for entry in unit["words"]:
            if entry["id"] not in vocabulary:
                errors.append(f"{unit['id']}: not in the vocabulary: {entry['id']}")
                continue
            taught.append((stage["id"], unit["id"], vocabulary[entry["id"]]))
    for stage, unit, w in [*taught, *((None, None, n) for n in load_names())]:
        found = paradigm(w["is"], w["pos"])
        if not found:
            errors.append(f"not in BÍN: {word_id(w)}")
            continue
        keep = KEEP.get(w["pos"])
        for _, forms in found:
            for form, tag in forms:
                if keep and not keep.match(tag):
                    continue
                entry = [bin_lemma(w["is"], w["pos"]), tag]
                bucket = index.setdefault(form.lower(), [])
                if entry not in bucket:
                    bucket.append(entry)
        if stage:
            words.append({"id": word_id(w), "is": w["is"], "pos": w["pos"], "de": w["de"], "level": w["level"],
                          "stage": stage, "unit": unit})
    drills = build_drills()

    topics = load_dir("grammar")
    for topic in topics:
        for section in topic["sections"]:
            table = section.get("table")
            if not table:
                continue
            for row in table["rows"]:
                row["cells"] = [resolve_cell(c, topic["id"], errors) for c in row["cells"]]

    GENERATED.mkdir(exist_ok=True)
    (ROOT / "public/data").mkdir(parents=True, exist_ok=True)
    dump(GENERATED / "words.json", words)
    dump(GENERATED / "drills.json", drills)
    dump(GENERATED / "grammar.json", sorted(topics, key=lambda t: t["order"]))
    (ROOT / "public/data/form-index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":"))
    )
    print(f"{len(words)} words, {len(index)} forms, {sum(len(d["exercises"]) for d in drills)} drill sentences, {len(topics)} grammar topics")
    for e in errors:
        print("ERROR", e)
    return 1 if errors else 0


def resolve_cell(cell: str, topic: str, errors: list) -> dict:
    if cell.startswith("="):
        return {"text": cell[1:], "quiz": False}
    lemma, pos, tag = cell.split("|")
    forms = [f for _, p in paradigm(lemma, pos)[:1] for f, t in p if t == tag]
    if not forms:
        errors.append(f"{topic}: no form for {cell}")
        return {"text": "?", "quiz": False}
    return {"text": forms[0], "quiz": True}


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    sys.exit(main())
