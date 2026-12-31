"""Shared helpers: content loading, BÍN lookup, tokenizing."""
import json
import re
from functools import lru_cache
from pathlib import Path

from islenska import Bin

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
GENERATED = CONTENT / "generated"

POS_TO_OFL = {
    "noun-m": {"kk"}, "noun-f": {"kvk"}, "noun-n": {"hk"},
    "name-m": {"kk"}, "name-f": {"kvk"}, "name-n": {"hk"},
    "verb": {"so"}, "adj": {"lo"}, "adv": {"ao"}, "prep": {"fs"},
    "conj": {"st", "nhm"}, "pron": {"pfn", "fn", "afn"},
    "num": {"to", "töl", "hk", "kvk"}, "intj": {"uh", "ao"},
}

# Clitic -ðu/-tu forms count as "verb + þú".
CONTRACTIONS = json.loads((CONTENT / "contractions.json").read_text())

# Course headwords that BÍN files under another lemma.
ALIASES = {
    "við": "ég", "þið": "þú", "þeir": "hann", "þær": "hún", "þau": "það",
    "hvað": "hver", "þetta": "þessi", "finnast": "finna", "seinna": "seint",
}

_bin = Bin()


def bin_lemma(word: str, pos: str) -> str:
    return ALIASES.get(word, word) if pos in ("pron", "verb", "adv") else word


@lru_cache(maxsize=None)
def analyses(form: str):
    """All BÍN readings (lemma, ofl, tag) of a lowercase or capitalized form."""
    out = set()
    for f in {form, form.capitalize()}:
        for e in _bin.lookup_ksnid(f)[1]:
            if e.bmynd.lower() == form.lower():
                out.add((e.ord, e.ofl, e.mark))
    return frozenset(out)


@lru_cache(maxsize=None)
def paradigm(lemma: str, pos: str):
    """[(bin_id, [(form, tag), ...]), ...] for a lemma, best match first."""
    ofl = POS_TO_OFL[pos]
    lemma = bin_lemma(lemma, pos)
    ids = []
    for e in _bin.lookup_ksnid(lemma)[1]:
        if e.ord == lemma and e.ofl in ofl and e.bin_id not in ids:
            ids.append(e.bin_id)
    return [(i, [(m.bmynd, m.mark) for m in _bin.lookup_id(i)]) for i in ids]


def tokenize(text: str) -> list[str]:
    text = re.sub(r"[.,!?;:\"„“”‚‘’'()…–—]", " ", text.lower())
    out = []
    for t in text.split():
        out.extend(CONTRACTIONS.get(t, t).split())
    return out


def expand(text: str) -> list[str]:
    """Resolves the {m|f|n} slot into concrete sentences."""
    m = re.search(r"\{([^}]*)\}", text)
    if not m:
        return [text]
    return list(dict.fromkeys(text.replace(m.group(0), p) for p in m.group(1).split("|")))


def load_vocabulary() -> dict:
    return json.loads((CONTENT / "vocabulary.json").read_text())


def word_id(w: dict) -> str:
    return f"{w['is']}.{w['pos']}"


def load_names() -> list[dict]:
    """Proper names, which sentences may use from the start."""
    return [dict(zip(("is", "pos"), n.split("|"))) for n in load_vocabulary()["names"]]


def load_frames() -> list[dict]:
    return json.loads((CONTENT / "frames.json").read_text())


def load_dir(name: str) -> list[dict]:
    return [json.loads(p.read_text()) for p in sorted((CONTENT / name).glob("*.json"))]


def load_units() -> list[tuple[dict, dict]]:
    """(stage, unit) in teaching order."""
    stages = sorted(load_dir("stages"), key=lambda s: s["number"])
    return [(s, u) for s in stages for u in s["units"]]


def steps(unit: dict, kind: str) -> list[dict]:
    return [s for s in unit["steps"] if s["type"] == kind]


def form_of(word: dict, tag: str) -> str:
    """The first BÍN form of a word with exactly this tag."""
    return next(f for f, t in paradigm(word["is"], word["pos"])[0][1] if t == tag)
