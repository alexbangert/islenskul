"""Builds content/generated/* and public/data/form-index.json from BÍN."""
import json
import re
import sys

from common import GENERATED, ROOT, bin_lemma, load_curriculum, load_dir, paradigm

# Forms a beginner can plausibly produce; keeps the index small.
KEEP = {
    "verb": re.compile(r"^(OP-(ÞF|ÞGF|ÞF|það)-)?(GM|MM)-(FH|NH|BH)"),
    "adj": re.compile(r"^(FSB|FVB|MST)"),
}


def main() -> int:
    errors, words, index, seen = [], [], {}, {}
    bites = {l["id"]: {w["id"]: b["id"] for b in l.get("bites", []) for w in b["words"]} for l in load_dir("lessons")}
    show_feminine = False
    for lesson in load_curriculum():
        show_feminine |= "predicate-adjectives" in lesson["grammar"]
        for w in lesson["words"]:
            key = (w["is"], w["pos"])
            if key in seen:
                errors.append(f"{lesson['id']}: duplicate {key}, first in {seen[key]}")
            seen[key] = lesson["id"]
            bin_id = None
            if w["pos"] != "phrase":
                found = paradigm(*key)
                if not found:
                    errors.append(f"{lesson['id']}: not in BÍN: {key}")
                    continue
                bin_id = found[0][0]
                keep = KEEP.get(w["pos"])
                for _, forms in found:
                    for form, tag in forms:
                        if keep and not keep.match(tag):
                            continue
                        entry = [bin_lemma(*key), tag]
                        bucket = index.setdefault(form.lower(), [])
                        if entry not in bucket:
                            bucket.append(entry)
            word = {"id": f"{w['is']}.{w['pos']}", **w, "lesson": lesson["id"], "binId": bin_id}
            if bite := bites.get(lesson["id"], {}).get(word["id"]):
                word["bite"] = bite
            if show_feminine and w["pos"] == "adj":
                feminine = next((f for f, tag in found[0][1] if tag == "FSB-KVK-NFET"), None)
                if feminine and feminine != w["is"]:
                    word["feminine"] = feminine
            words.append(word)

    topics = load_dir("grammar")
    for topic in topics:
        topic.setdefault("build", [])
        for section in topic["sections"]:
            table = section.get("table")
            if not table:
                continue
            for row in table["rows"]:
                row["cells"] = [resolve_cell(c, topic["id"], errors) for c in row["cells"]]

    GENERATED.mkdir(exist_ok=True)
    (ROOT / "public/data").mkdir(parents=True, exist_ok=True)
    dump(GENERATED / "words.json", words)
    dump(GENERATED / "grammar.json", topics)
    (ROOT / "public/data/form-index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":"))
    )
    print(f"{len(words)} words, {len(index)} forms, {len(topics)} grammar topics")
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
