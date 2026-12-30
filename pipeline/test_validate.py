"""The validator must catch typical mistakes and accept correct sentences."""
from copy import deepcopy

from common import load_curriculum, load_dir, tokenize
from validate import add_words, check_bites, check_gap, check_grammar

VOCAB: set = set()
for lesson in load_curriculum():
    add_words(lesson, VOCAB, [])

BAD = [
    "Ég er frá Þýskaland", "Ég ert Anna", "Hann eru hér", "Hún er þreyttur", "Þær eru glaðir",
    "Jón er veik", "Anna og Jón er hér", "Hvað heitir ég", "Þau heitir Anna og Jón",
    "Ég hjálpa hann", "Við erum þreyttur", "Ég tala íslenska", "stór kona er hér og stórt maður",
    "Ég fer til Ísland", "Hún er kennara", "Þetta er konu", "Við erum læknir", "Þeir eru ekki kennari",
]
GOOD = [
    "Ég er frá Þýskalandi", "Hún er mjög þreytt", "Þau eru þreytt", "Anna og Jón eru hér",
    "Hvað heitir þú", "Ég hjálpa honum", "Ég tala íslensku", "Hvernig hefur þú það",
    "Við erum ekki veik", "Hver er þetta", "Ert þú svöng", "Ég fer til Íslands", "Er Páll líka veikur",
    "Hún er kennari", "Við erum læknar", "Eruð þið nemendur", "Þetta er vinkona", "Hver er þessi maður",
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


def bite_mistakes():
    """Each change to a real lesson must be noticed; the lessons themselves must pass."""
    vocab, phrases, checks = set(), [], {}
    for entry in load_curriculum()[:3]:
        lesson = next(l for l in load_dir("lessons") if l["id"] == entry["id"])

        def check(change, lesson=lesson, entry=entry, vocab=set(vocab), phrases=list(phrases)):
            copy = deepcopy(lesson)
            change(copy["bites"])
            return check_bites(copy, entry["words"], vocab, phrases)
        checks[entry["id"]] = check
        add_words(entry, vocab, phrases)

    def swap(b): b[0], b[3] = b[3], b[0]
    def twice(b): b[1]["steps"].append(b[0]["steps"][-1])
    def missing(b): b[2]["steps"].pop()
    def crowded(b): b[0]["words"] += b.pop(1)["words"]
    def early(b): b[0]["steps"][2]["examples"][0]["is"] = "Þeir heita Jón og Páll."
    def no_wrong(b): b[0]["steps"][5]["wrong"] = {}
    def guess_first(b): b[0]["steps"].insert(0, b[0]["steps"].pop(2))
    def dialogue_first(b): b[0]["steps"].append(b[5]["steps"].pop(0))
    def early_option(b): b[0]["steps"][5]["wrong"]["1"][0]["is"] = "Hver er Páll?"
    def other_example(b): b[0]["words"][0]["example"]["is"] = "Ég er Páll."
    def no_example(b): del b[0]["words"][0]["example"]
    # Lesson 3, first bite: words, pairs, guess, self, ...
    def self_first(b): b[0]["steps"].insert(0, b[0]["steps"].pop(3))
    def self_before_guess(b): b[0]["steps"].insert(2, b[0]["steps"].pop(3))
    def never_asked(b): b[0]["steps"].pop(3)
    def no_table(b): next(s for s in b[4]["steps"] if s["type"] == "table")["section"] = 3
    missed = [f.__name__ for f in (swap, twice, missing, crowded, early, no_wrong,
                                   guess_first, dialogue_first, early_option, other_example, no_example) if not checks["a1-02"](f)]
    missed += [f.__name__ for f in (self_first, self_before_guess, never_asked, no_table) if not checks["a1-03"](f)]
    return missed + [e for check in checks.values() for e in check(lambda b: None)]


def main():
    bad = [s for s in BAD if not check_grammar(tokenize(s), VOCAB)]
    good = [(s, check_grammar(tokenize(s), VOCAB)) for s in GOOD if check_grammar(tokenize(s), VOCAB)]
    print("missed mistakes:", bad)
    print("false alarms:", good)
    gaps = [g["gap"] for g in BAD_GAPS if not check_gap(g, VOCAB, [])[0]] + check_gap(GOOD_GAP, VOCAB, [])[0]
    print("gap mistakes:", gaps)
    bites = bite_mistakes()
    print("bite mistakes:", bites)
    return 1 if bad or good or gaps or bites else 0


if __name__ == "__main__":
    raise SystemExit(main())
