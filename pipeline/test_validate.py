"""The validator must catch typical mistakes and accept correct sentences."""
from common import load_curriculum, tokenize
from validate import add_words, check_gap, check_grammar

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


def main():
    bad = [s for s in BAD if not check_grammar(tokenize(s), VOCAB)]
    good = [(s, check_grammar(tokenize(s), VOCAB)) for s in GOOD if check_grammar(tokenize(s), VOCAB)]
    print("missed mistakes:", bad)
    print("false alarms:", good)
    gaps = [g["gap"] for g in BAD_GAPS if not check_gap(g, VOCAB, [])[0]] + check_gap(GOOD_GAP, VOCAB, [])[0]
    print("gap mistakes:", gaps)
    return 1 if bad or good or gaps else 0


if __name__ == "__main__":
    raise SystemExit(main())
