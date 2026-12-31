"""Practice sentences: every noun in every sentence frame that suits it.

A drill is one skill of one word ("hestur.noun-m:ÞFET"). It is reviewed as a
whole, while its sentence changes from one time to the next.
"""
from common import form_of, load_frames, load_units, load_vocabulary, paradigm, steps, word_id

PRONOUN = {"m": ("Hann", "Er"), "f": ("Hún", "Sie"), "n": ("Það", "Es")}
GENDER = {"m": "männlich", "f": "weiblich", "n": "sächlich"}
ARTICLE = {"m": ("ein", "der"), "f": ("eine", "die"), "n": ("ein", "das")}
# Likely mix-ups first: the other cases, then the plural.
WRONG_TAGS = ("NFET", "ÞFET", "ÞGFET", "EFET", "NFFT", "ÞGFFT", "EFFT")


def german(noun, case, negative=False):
    """"ein Hund", "keinen Hund"."""
    word, gender = noun["de"], noun["deGender"]
    article = ARTICLE[gender][0]
    if case == "ÞFET":
        word = noun.get("deAcc", word)
        article = "einen" if gender == "m" else article
    return f"{'k' if negative else ''}{article} {word}"


def wrong_forms(noun, form):
    forms = {t: f for f, t in reversed(paradigm(noun["is"], noun["pos"])[0][1])}
    others = [forms[t] for t in WRONG_TAGS if t in forms and forms[t] != form]
    return list(dict.fromkeys(others))[:3]


def explain(noun, case, form):
    base, pattern = noun["is"], noun["pattern"]
    if case == "NFET":
        return f"Nach „er“ (ist) steht der Nominativ, also die Grundform „{form}“."
    if pattern == "n":
        return f"Sächliche Wörter sind im Akkusativ gleich wie im Nominativ: {base}, {form}."
    if pattern == "f-none":
        return f"Weibliche Wörter ohne Endung bleiben im Akkusativ meist gleich: {base}, {form}."
    if pattern == "f-a":
        umlaut = " und das a davor zu ö" if form[:-1] != base[:-1] else ""
        return f"Im Akkusativ wird aus -a ein -u{umlaut}: {base}, {form}."
    if pattern == "m-i":
        return f"Im Akkusativ wird aus -i ein -a: {base}, {form}."
    ending = "ein l" if base.endswith("ll") else "das -ur"
    return f"Im Akkusativ fällt {ending} weg: {base}, {form}."


def gender_exercise(noun, unit):
    gender = noun["pos"][-1]
    pronoun = PRONOUN[gender][0]
    note = ""
    if noun["deGender"] != gender:
        note = f" Im Deutschen ist es anders: {ARTICLE[noun['deGender']][1]} {noun['de']}."
    return {
        "id": "pronoun", "type": "cloze", "unit": unit,
        "text": f"Þetta er {noun['is']}. ___ er hér.",
        "de": f"Das ist {german(noun, 'NFET')}. {PRONOUN[noun['deGender']][1]} ist hier.",
        "options": [p for p, _ in PRONOUN.values()],
        "answer": list(PRONOUN).index(gender),
        "explanation": f"„{noun['is']}“ ist {GENDER[gender]}, also „{pronoun.lower()}“.{note}",
    }


def case_exercise(noun, frame, unit):
    form = form_of(noun, frame["case"])
    de = frame["de"].replace("{ein}", german(noun, frame["case"])).replace("{kein}", german(noun, frame["case"], True))
    return {
        "id": frame["id"], "type": "build", "unit": unit,
        "parts": [*frame["parts"], noun["is"]],
        "de": de,
        "accepted": [frame["is"].replace("___", form)],
        "gap": {"word": form, "lemma": noun["is"], "wrong": wrong_forms(noun, form)},
        "explanation": explain(noun, frame["case"], form),
    }


def build_drills():
    vocabulary = {word_id(w): w for w in load_vocabulary()["words"]}
    order = [u["id"] for _, u in load_units()]
    introduced = {w["id"].split(".")[0]: u["id"] for _, u in load_units() for w in u["words"]}
    # The unit from which all words of a frame are known.
    frames = [(f, max((introduced[p] for p in f["parts"]), key=order.index)) for f in load_frames()]
    drills = {}
    for _, unit in load_units():
        for step in steps(unit, "drill"):
            for wid in step["words"]:
                key = f"{wid}:{step['skill']}"
                if key in drills:
                    continue
                noun = vocabulary[wid]
                if step["skill"] == "gender":
                    exercises = [gender_exercise(noun, introduced[noun["is"]])]
                else:
                    exercises = [case_exercise(noun, f, known) for f, known in frames
                                 if f["case"] == step["skill"] and set(f["groups"]) & set(noun["groups"])]
                drills[key] = {"id": key, "word": wid, "skill": step["skill"], "pattern": noun["pattern"],
                               "exercises": exercises}
    return list(drills.values())
