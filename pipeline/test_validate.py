"""The validator must catch typical mistakes and accept correct sentences."""
from copy import deepcopy

from common import load_dir, load_units, load_vocabulary, tokenize, word_id
from drills import build_drills
from validate import add_words, check_gap, check_grammar, check_noun, check_units

# Wider than the current path, so that the rules are ready for later stages.
EXTRA = """frá.prep til.prep á.prep Þýskaland.name-n Ísland.name-n Anna.name-f Jón.name-m Páll.name-m þreyttur.adj glaður.adj
veikur.adj svangur.adj stór.adj heita.verb hjálpa.verb tala.verb hafa.verb fara.verb íslenska.noun-f læknir.noun-m maður.noun-m
nemandi.noun-m vinkona.noun-f þú.pron við.pron þið.pron þeir.pron þær.pron þau.pron hvað.pron hver.pron þessi.pron og.conj
mjög.adv líka.adv hvernig.adv"""
VOCAB: set = set()
add_words({"words": [*load_vocabulary()["words"], *(dict(zip(("is", "pos"), w.split("."))) for w in EXTRA.split())]}, VOCAB, [])

BAD = [
    "Ég er frá Þýskaland", "Ég ert Anna", "Hann eru hér", "Hún er þreyttur", "Þær eru glaðir",
    "Jón er veik", "Anna og Jón er hér", "Hvað heitir ég", "Þau heitir Anna og Jón",
    "Ég hjálpa hann", "Við erum þreyttur", "Ég tala íslenska", "stór kona er hér og stórt maður",
    "Ég fer til Ísland", "Hún er kennara", "Þetta er konu", "Við erum læknir", "Þeir eru ekki kennari",
    "Ég sé hestur", "Hún á taska", "Ég kaupi kaka", "Hann sér penni", "Ég á ekki bíll", "Þetta er hest", "Er þetta bíl",
]
GOOD = [
    "Ég er frá Þýskalandi", "Hún er mjög þreytt", "Þau eru þreytt", "Anna og Jón eru hér",
    "Hvað heitir þú", "Ég hjálpa honum", "Ég tala íslensku", "Hvernig hefur þú það",
    "Við erum ekki veik", "Hver er þetta", "Ert þú svöng", "Ég fer til Íslands", "Er Páll líka veikur",
    "Hún er kennari", "Við erum læknar", "Eruð þið nemendur", "Þetta er vinkona", "Hver er þessi maður",
    "Ég sé hest", "Hún á tösku", "Ég kaupi köku", "Ég á ekki bíl", "Þetta er ekki hestur", "Er þetta bíll",
]


GAP = {"type": "translate", "accepted": ["Ég er {þreyttur|þreytt|þreytt}."]}
BAD_GAPS = [
    {**GAP, "gap": {"word": "þreytt", "wrong": ["þreyttir", "þreyttar"]}},
    {**GAP, "gap": {"word": "er", "wrong": ["ert", "ert"]}},
    {**GAP, "gap": {"word": "er", "wrong": ["ert", "xyzq"]}},
    {"type": "translate", "accepted": ["Hún er hér.", "Hún er hérna."], "gap": {"word": "hér", "wrong": ["hérna", "heima"]}},
    {"type": "translate", "accepted": ["Jón er hér en hvar er Anna?"], "gap": {"word": "er", "wrong": ["eru", "ert"]}},
]
GOOD_GAP = {**GAP, "gap": {"word": "er", "wrong": ["ert", "erum"]}}


def unit_mistakes():
    """Each change to the real path must be noticed; the path itself must pass."""
    vocabulary = {word_id(w): w for w in load_vocabulary()["words"]}
    drills = {d["id"]: d for d in build_drills()}
    tables = {(t["id"], i) for t in load_dir("grammar") for i, s in enumerate(t["sections"]) if "table" in s}

    def check(change):
        units = deepcopy(load_units())
        change(units, {u["id"]: u for _, u in units})
        return check_units(units, vocabulary, drills, tables)

    def swap(l, u): l[1], l[2] = l[2], l[1]
    def twice(l, u): u["ending-i"]["words"].append(u["three-genders"]["words"][0])
    def missing(l, u): u["ending-i"]["words"].pop()
    def early_drill(l, u): u["three-genders"]["steps"][-1]["words"].append("hundur.noun-m")
    def early_example(l, u): u["first-words"]["words"][0]["example"]["is"] = "Þetta er hestur."
    def early_option(l, u): u["first-words"]["steps"][2]["options"][1] = "Hún er bók."
    def other_example(l, u): u["first-words"]["words"][0]["example"]["is"] = "Hann er hér."
    def guess_first(l, u): u["ending-i"]["steps"].insert(0, u["ending-i"]["steps"].pop(2))
    def wrong_case(l, u): u["male-ur"]["steps"][0]["solution"]["is"] = "Ég sé hundur."
    def no_frame(l, u): u["this-is"]["steps"][-1]["frames"] = ["not"]
    def no_table(l, u): u["mixed"]["steps"][0]["section"] = 7
    missed = [f.__name__ for f in (swap, twice, missing, early_drill, early_example, early_option, other_example,
                                   guess_first, wrong_case, no_frame, no_table) if not check(f)]
    return missed + check(lambda l, u: None)


BAD_NOUNS = [
    {"is": "kona", "pos": "noun-f", "pattern": "f-none"}, {"is": "bók", "pos": "noun-f", "pattern": "f-a"},
    {"is": "hestur", "pos": "noun-m", "pattern": "m-i"}, {"is": "epli", "pos": "noun-n", "pattern": "m-i"},
    {"is": "læknir", "pos": "noun-m", "pattern": "m-strong"},
]


def main():
    bad = [s for s in BAD if not check_grammar(tokenize(s), VOCAB)]
    good = [(s, check_grammar(tokenize(s), VOCAB)) for s in GOOD if check_grammar(tokenize(s), VOCAB)]
    print("missed mistakes:", bad)
    print("false alarms:", good)
    gaps = [g["gap"] for g in BAD_GAPS if not check_gap(g, VOCAB, [])[0]] + check_gap(GOOD_GAP, VOCAB, [])[0]
    print("gap mistakes:", gaps)
    units = unit_mistakes()
    print("unit mistakes:", units)
    nouns = [n for n in BAD_NOUNS if not check_noun(n)]
    print("missed patterns:", nouns)
    return 1 if bad or good or gaps or units or nouns else 0


if __name__ == "__main__":
    raise SystemExit(main())
