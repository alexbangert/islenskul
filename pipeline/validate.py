"""Checks authored Icelandic against BÍN and a small rule set. Exit code 1 on errors.

The rules work on sets of possible readings: a sentence fails only if no
reading of its words satisfies the rule. Ambiguity therefore never causes a
false alarm, but it can hide a mistake.
"""
import json
import re
import sys
from itertools import takewhile

from common import (
    GENERATED, POS_TO_OFL, analyses, bin_lemma, expand, form_of, load_dir, load_names, load_units, load_vocabulary,
    steps, tokenize, word_id,
)

PREPOSITIONS = {
    "frá": {"ÞGF"}, "af": {"ÞGF"}, "hjá": {"ÞGF"}, "úr": {"ÞGF"}, "undir": {"ÞF", "ÞGF"},
    "um": {"ÞF"}, "til": {"EF"}, "án": {"EF"}, "milli": {"EF"}, "yfir": {"ÞF", "ÞGF"},
    "í": {"ÞF", "ÞGF"}, "á": {"ÞF", "ÞGF"}, "með": {"ÞF", "ÞGF"},
    "við": {"ÞF", "ÞGF"}, "fyrir": {"ÞF", "ÞGF"}, "eftir": {"ÞF", "ÞGF"},
}
VERB_OBJECT = {
    "eiga": {"ÞF"}, "fá": {"ÞF"}, "vilja": {"ÞF"}, "kaupa": {"ÞF"}, "selja": {"ÞF"},
    "borða": {"ÞF"}, "drekka": {"ÞF"}, "læra": {"ÞF"}, "tala": {"ÞF"}, "skilja": {"ÞF"},
    "finna": {"ÞF"}, "lesa": {"ÞF"}, "borga": {"ÞF"}, "sjá": {"ÞF"}, "taka": {"ÞF"},
    "nota": {"ÞF"}, "hitta": {"ÞF"}, "elska": {"ÞF"}, "heimsækja": {"ÞF"}, "panta": {"ÞF"},
    "leigja": {"ÞF"}, "spila": {"ÞF"}, "skrifa": {"ÞF"}, "elda": {"ÞF"}, "þurfa": {"ÞF"},
    "hafa": {"ÞF"}, "hjálpa": {"ÞGF"}, "gleyma": {"ÞGF"}, "svara": {"ÞGF"},
}
SUBJECTS = {
    "ég": ("1P", "ET", None), "þú": ("2P", "ET", None), "hann": ("3P", "ET", "KK"),
    "hún": ("3P", "ET", "KVK"), "það": ("3P", "ET", "HK"), "við": ("1P", "FT", None),
    "þið": ("2P", "FT", None), "þeir": ("3P", "FT", "KK"), "þær": ("3P", "FT", "KVK"),
    "þau": ("3P", "FT", "HK"),
}
NOMINAL = {"kk", "kvk", "hk", "lo", "pfn", "fn", "afn"}
ADVERB_LIKE = {"ao", "fs", "st", "uh", "nhm"}


def nominal_features(form, vocab):
    """{(case, number, gender)} for nominal readings within the vocabulary."""
    out = set()
    for lemma, ofl, tag in readings(form, vocab):
        if ofl not in NOMINAL:
            continue
        case = re.search(r"(NF|ÞGF|ÞF|EF)(ET|FT)", tag)
        gender = re.search(r"(KK|KVK|HK)", tag)
        if case:
            g = gender.group(1) if gender else ofl.upper() if ofl in ("kk", "kvk", "hk") else None
            out.add((case.group(1), case.group(2), g))
    return out


def readings(form, vocab):
    r = analyses(form)
    known = {x for x in r if vocab is None or (x[0], x[1]) in vocab}
    return known or r


def is_only(form, ofls, vocab):
    r = readings(form, vocab)
    return bool(r) and all(o in ofls for _, o, _ in r)


def finite(form, vocab):
    """{(person, number, lemma)} of finite active readings, impersonal ones excluded."""
    out = {"F": set(), "V": set()}
    for lemma, ofl, tag in readings(form, vocab):
        m = re.match(r"^(?:GM|MM)-([FV])H-[NÞ]T-([123]P)-(ET|FT)", tag)
        if ofl == "so" and m:
            out[m.group(1)].add((m.group(2), m.group(3), lemma))
    # "sé" is "I see" here, not the subjunctive of "vera", which the path does not teach.
    return out["F"] or out["V"]


def noun_phrase(tokens, start, vocab):
    """Consecutive nominal tokens from `start` up to and including the first noun or pronoun."""
    phrase = []
    for t in tokens[start:]:
        if t is None or not nominal_features(t, vocab):
            break
        phrase.append(t)
        if any(o in ("kk", "kvk", "hk", "pfn") for _, o, _ in readings(t, vocab)):
            break
    return phrase


def shared(phrase, vocab):
    """Features on which all words of the phrase agree."""
    feats = [nominal_features(t, vocab) for t in phrase]
    # A closing word that can be a noun is one: "íslenska" is not the adjective here.
    nouns = {(l, o) for l, o, _ in readings(phrase[-1], vocab) if o in ("kk", "kvk", "hk")}
    result = nominal_features(phrase[-1], nouns) if nouns else feats[-1]
    for f in feats[:-1]:
        result = {
            r for r in result
            if any(r[0] == x[0] and r[1] == x[1] and (None in (r[2], x[2]) or r[2] == x[2]) for x in f)
        }
    return result


def check_grammar(tokens, vocab=None):
    """Rule violations in one tokenized sentence; None marks phrase tokens to skip."""
    errors = []
    for i, tok in enumerate(tokens):
        if tok is None:
            continue
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        prev = tokens[i - 1] if i > 0 else None

        # "Hún á bók": directly after a subject, and without another verb, "á" means "has".
        owns = tok == "á" and prev in SUBJECTS and not any(t and finite(t, vocab) for t in tokens[:i])

        # Prepositions govern the case of the following noun phrase.
        if tok in PREPOSITIONS and not owns and nxt and not (tok == "við" and finite(nxt, vocab)) \
                and not (tok == "við" and prev and finite(prev, vocab) and any(p == "1P" and n == "FT" for p, n, _ in finite(prev, vocab))):
            np = noun_phrase(tokens, i + 1, vocab)
            if np:
                cases = {f[0] for f in shared(np, vocab)}
                if not cases & PREPOSITIONS[tok]:
                    errors.append(f"case after '{tok}': {' '.join(np)} is {sorted(cases) or 'inconsistent'}")

        verbs = finite(tok, vocab) if any(o == "so" for _, o, _ in readings(tok, vocab)) else set()
        if verbs and (owns or tok not in PREPOSITIONS) and tok not in SUBJECTS:
            near = [t for t in (prev, nxt) if t in SUBJECTS]
            # A coordinated "Anna og hún" is plural, whatever its last member is.
            coordinated = i >= 2 and tokens[i - 2] == "og"
            if near and not coordinated:
                if not any((p, n) == SUBJECTS[s][:2] for s in near for p, n, _ in verbs):
                    errors.append(f"verb '{tok}' does not agree with '{near[0]}'")
            elif prev and not near:
                feats = {f for f in nominal_features(prev, vocab) if f[0] == "NF"}
                if feats and is_only(prev, {"kk", "kvk", "hk"}, vocab):
                    want = {("3P", "FT")} if coordinated else {("3P", f[1]) for f in feats}
                    if not any((p, n) in want for p, n, _ in verbs):
                        errors.append(f"verb '{tok}' does not agree with '{prev}'")

            # Verbs govern the case of a directly following object.
            objects = [VERB_OBJECT[l] for _, _, l in verbs if l in VERB_OBJECT]
            if objects and all(l in VERB_OBJECT for _, _, l in verbs):
                start = i + 2 if nxt in SUBJECTS and prev not in SUBJECTS else i + 1
                if start < len(tokens) and tokens[start] == "ekki":
                    start += 1
                inverted = nxt is not None and nxt not in SUBJECTS and prev not in SUBJECTS
                np = [] if inverted else noun_phrase(tokens, start, vocab)
                if np:
                    cases = {f[0] for f in shared(np, vocab)}
                    if not any(cases & o for o in objects):
                        errors.append(f"object case after '{tok}': {' '.join(np)}")

        # An attributive adjective agrees with the noun right after it.
        if nxt and is_only(tok, {"lo"}, vocab) and is_only(nxt, {"kk", "kvk", "hk"}, vocab):
            if not shared([tok, nxt], vocab):
                errors.append(f"'{tok} {nxt}' do not agree")

        # A predicate adjective agrees with the subject of "vera".
        if any(l == "vera" for _, _, l in verbs):
            subject, start = None, i + 1
            if prev in SUBJECTS and not (i >= 2 and tokens[i - 2] == "og"):
                subject = {SUBJECTS[prev][1:]}
            elif nxt in SUBJECTS:
                subject, start = {SUBJECTS[nxt][1:]}, i + 2
            elif nxt == "þetta":
                start = i + 2
            elif prev and is_only(prev, {"kk", "kvk", "hk"}, vocab) and not (i >= 2 and tokens[i - 2] == "og"):
                subject = {(n, g) for c, n, g in nominal_features(prev, vocab) if c == "NF"}
            rest = tokens[start:]
            skipped = list(takewhile(lambda t: t is None or is_only(t, ADVERB_LIKE, vocab), rest))
            rest = rest[len(skipped):]
            if subject and rest and rest[0] and is_only(rest[0], {"lo"}, vocab) \
                    and not (len(rest) > 1 and rest[1] and is_only(rest[1], {"kk", "kvk", "hk"}, vocab)):
                ok = any(
                    c == "NF" and any(n == sn and (sg is None or g == sg) for sn, sg in subject)
                    for c, n, g in nominal_features(rest[0], vocab)
                )
                if not ok:
                    errors.append(f"adjective '{rest[0]}' does not agree with the subject")

            # A noun equated by "vera" is nominative; only a longer genitive ("tveggja ára") is a measure.
            np = [] if set(skipped) & set(PREPOSITIONS) else noun_phrase(rest, 0, vocab)
            if np and is_only(np[-1], {"kk", "kvk", "hk"}, vocab):
                feats = shared(np, vocab)
                if not {f[0] for f in feats} & ({"NF", "EF"} if len(np) > 1 else {"NF"}):
                    errors.append(f"'{' '.join(np)}' after 'vera' is not nominative")
                elif subject and not any(f[1] == n for f in feats for n, _ in subject):
                    errors.append(f"'{' '.join(np)}' does not match the number of the subject")
    return errors


def mask_phrases(tokens, phrases):
    tokens = list(tokens)
    for p in sorted(phrases, key=len, reverse=True):
        for i in range(len(tokens) - len(p) + 1):
            if tokens[i:i + len(p)] == p:
                tokens[i:i + len(p)] = [None] * len(p)
    return tokens


def check_sentence(text, vocab, phrases, strict=True):
    errors = []
    for sentence in expand(text):
        # Commas and colons also end the span in which words can agree.
        for part in re.split(r"[.!?,:]", sentence):
            tokens = tokenize(part)
            for t in tokens:
                if not analyses(t):
                    errors.append(f"unknown form '{t}'")
            masked = mask_phrases(tokens, phrases)
            if strict:
                for t in masked:
                    if t and analyses(t) and not any((l, o) in vocab for l, o, _ in analyses(t)):
                        errors.append(f"not introduced yet: '{t}'")
            errors += check_grammar(masked, vocab if strict else None)
    return list(dict.fromkeys(errors))


def check_parts(exercise):
    """The building blocks must be exactly the base forms of the first solution."""
    tokens = tokenize(expand(exercise["accepted"][0])[0])
    for part in exercise["parts"]:
        # "þeir" is filed under "hann", so match the visible word first.
        hit = next((t for t in tokens if t == part.lower()), None) or next(
            (t for t in tokens if any(l.lower() == part.lower() for l, _, _ in analyses(t))), None)
        if hit is None:
            return [f"building block '{part}' is not in the solution"]
        tokens.remove(hit)
    return [f"no building block for '{' '.join(tokens)}'"] if tokens else []


def grammar_errors(text, vocab, phrases):
    return [e for part in re.split(r"[.!?,:]", text) for e in check_grammar(mask_phrases(tokenize(part), phrases), vocab)]


def check_gap(e, vocab, phrases):
    """(errors, notes) for the wrong options, from which choices and gaps are built."""
    gap, errors, notes = e["gap"], [], []
    first = e["accepted"][0]
    word = re.compile(rf"(?<!\w){re.escape(gap['word'])}(?!\w)")
    if len(word.findall(first)) != 1:
        errors.append(f"gap '{gap['word']}' must occur exactly once")
    if word.search("".join(re.findall(r"\{[^}]*\}", first))):
        errors.append(f"gap '{gap['word']}' is inside the gender slot")
    if errors:
        return errors, notes
    frame = word.sub("___", first)
    right = {tuple(tokenize(s)) for a in e["accepted"] for s in expand(a)}
    if len({w.lower() for w in [gap["word"], *gap["wrong"]]}) != len(gap["wrong"]) + 1:
        errors.append("gap options are not distinct")
    if len(gap["wrong"]) < 2:
        errors.append("fewer than two wrong options")
    for w in gap["wrong"]:
        if not analyses(w.lower()):
            errors.append(f"unknown form '{w}'")
            continue
        for s in expand(frame.replace("___", w)):
            if tuple(tokenize(s)) in right:
                errors.append(f"option '{w}' is also accepted")
            elif not grammar_errors(s, vocab, phrases):
                notes.append(s)
    return errors, list(dict.fromkeys(notes))


def add_words(entry, vocab, phrases):
    for w in entry["words"]:
        if w["pos"] == "phrase":
            phrases.append(tokenize(w["is"]))
        else:
            vocab.update((bin_lemma(w["is"], w["pos"]), ofl) for ofl in POS_TO_OFL[w["pos"]])


def contains_word(text, word):
    """Whether a sentence shows the headword, in whatever form."""
    tokens = tokenize(text)
    if word["pos"] == "phrase":
        phrase = tokenize(word["is"])
        return any(tokens[i:i + len(phrase)] == phrase for i in range(len(tokens)))
    if word["pos"] == "pron" and word["is"] in SUBJECTS:
        return word["is"] in tokens
    lemma = bin_lemma(word["is"], word["pos"])
    return any(l == lemma and o in POS_TO_OFL[word["pos"]] for t in tokens for l, o, _ in analyses(t))


# What the accusative singular looks like, given the base form.
PATTERNS = {
    "m-strong": lambda nf, acc: nf.endswith(("ur", "ll")) and acc == nf[:-2 if nf.endswith("ur") else -1],
    "m-i": lambda nf, acc: nf.endswith("i") and acc == nf[:-1] + "a",
    "f-a": lambda nf, acc: nf.endswith("a") and acc.endswith("u") and acc.replace("ö", "a")[:-1] == nf.replace("ö", "a")[:-1],
    "f-none": lambda nf, acc: not nf.endswith("a") and acc == nf,
    "n": lambda nf, acc: acc == nf,
}


def check_noun(noun):
    """The pattern must fit the gender and the forms in BÍN."""
    nf, acc, pattern = noun["is"], form_of(noun, "ÞFET"), noun["pattern"]
    if pattern[0] != noun["pos"][-1]:
        return [f"{word_id(noun)}: pattern '{pattern}' does not fit the gender"]
    return [] if PATTERNS[pattern](nf, acc) else [f"{word_id(noun)}: {nf}/{acc} does not follow pattern '{pattern}'"]


def check_units(units, vocabulary, drills, tables):
    """Small portions in a sound order: nothing, wrong options included, uses a word too early."""
    errors, vocab, seen, known_units = [], set(), set(), set()
    add_words({"words": load_names()}, vocab, [])
    taught = [w["id"] for _, u in units for w in u["words"]]
    errors += [f"word '{w}' is taught more than once" for w in sorted({w for w in taught if taught.count(w) > 1})]
    errors += [f"word '{w}' is unknown" for w in sorted(set(taught) - set(vocabulary))]
    errors += [f"word '{w}' is never taught" for w in sorted(set(vocabulary) - set(taught))]
    ids = [u["id"] for _, u in units]
    errors += [f"unit id '{i}' is used twice" for i in sorted({i for i in ids if ids.count(i) > 1})]
    if errors:
        return errors
    later = [vocabulary[w] for w in taught]
    for stage, unit in units:
        def fail(message):
            errors.append(f"{stage['id']} '{unit['id']}': {message}")
        own = [vocabulary[w["id"]] for w in unit["words"]]
        add_words({"words": own}, vocab, [])
        later = [w for w in later if w not in own]
        seen |= {word_id(w) for w in own}
        known_units.add(unit["id"])

        kinds = [s["type"] for s in unit["steps"]]
        if ("words" in kinds) != bool(own) or (own and kinds[0] != "words"):
            fail("new words come first, and only where there are any")
        if len(own) > 6 or len(kinds) > 10:
            fail("too large")
        texts = []
        for w, word in zip(unit["words"], own):
            if not contains_word(w["example"]["is"], word):
                fail(f"example does not show '{word['is']}'")
            texts.append(w["example"]["is"])
        for s in unit["steps"]:
            if s["type"] == "table" and (s["topic"], s["section"]) not in tables:
                fail(f"no table in {s['topic']}, section {s['section']}")
            elif s["type"] == "guess":
                texts += [p["is"] for p in [*s["examples"], s["solution"]]]
                if s["answer"] >= len(s["options"]):
                    fail("answer index out of range")
                if len(s["rule"].split()) > 20:
                    fail("rule is longer than 20 words")
                for t in (t for o in s["options"] if s["optionsLang"] == "is" for t in tokenize(o)):
                    if not any((l, o) in vocab for l, o, _ in analyses(t)):
                        fail(f"option uses '{t}' too early")
            elif s["type"] == "drill":
                for w in s["words"]:
                    if w not in seen:
                        fail(f"drills '{w}' too early")
                        continue
                    drill = drills[f"{w}:{s['skill']}"]
                    usable = [e for e in drill["exercises"] if e["unit"] in known_units
                              and ("frames" not in s or e["id"] in s["frames"])]
                    if not usable:
                        fail(f"no sentence for '{drill['id']}'")
                    for e in usable:
                        texts.append(e["accepted"][0] if e["type"] == "build" else e["text"].replace("___", e["options"][e["answer"]]))
        for text in dict.fromkeys(texts):
            for e in check_sentence(text, vocab, []):
                fail(f"{e}  <- {text}")
            # "hún" shares its lemma with other pronouns, so compare the words too.
            for w in later:
                if w["is"] in tokenize(text):
                    fail(f"'{w['is']}' comes later  <- {text}")
    return list(dict.fromkeys(errors))


def main():
    vocabulary = {word_id(w): w for w in load_vocabulary()["words"]}
    drills = {d["id"]: d for d in json.loads((GENERATED / "drills.json").read_text())}
    topics = load_dir("grammar")
    units = load_units()
    tables = {(t["id"], i) for t in topics for i, s in enumerate(t["sections"]) if "table" in s}
    errors = [e for w in vocabulary.values() if "pattern" in w for e in check_noun(w)]
    errors += check_units(units, vocabulary, drills, tables)
    errors += [f"{u['id']}: missing grammar topic '{u['topic']}'" for _, u in units
               if u["topic"] not in {t["id"] for t in topics}]

    vocab, texts, unproven = set(), [], []
    add_words({"words": [*vocabulary.values(), *load_names()]}, vocab, [])
    for d in drills.values():
        for e in d["exercises"]:
            where = f"{d['id']} {e['id']}"
            if e["type"] == "cloze":
                text, problems = e["text"].replace("___", e["options"][e["answer"]]), []
            else:
                text, problems = e["accepted"][0], check_parts(e)
                gap_errors, notes = check_gap(e, vocab, [])
                problems += gap_errors
                unproven += [(where, e["de"], s) for s in notes]
            texts.append((d["id"], e["id"], text, e["de"]))
            errors += [f"{where}: {x}" for x in problems + [f"{x}  <- {text}" for x in check_sentence(text, vocab, [])]]
    for _, u in units:
        for p in [*(w["example"] for w in u["words"]), *(p for g in steps(u, "guess") for p in [*g["examples"], g["solution"]])]:
            texts.append((u["id"], "unit", p["is"], p["de"]))
    # Topics may look further ahead than the path does.
    for t in topics:
        for ex in (ex for s in t["sections"] for ex in s.get("examples", [])):
            texts.append((t["id"], "example", ex["is"], ex["de"]))
            errors += [f"{t['id']}: {e}  <- {ex['is']}" for e in check_sentence(ex["is"], None, [], strict=False)]
    if "--greynir" in sys.argv:
        greynir([t[:3] for t in texts])
    if "--list" in sys.argv:
        for _, _, text, de in texts:
            print(f"{text}  =  {de}")
    # Wrong only by meaning, or by a rule not covered here: worth a look.
    if "--options" in sys.argv:
        for i, de, s in unproven:
            print(f"CHECK {i}: {de} != {s}")
    print(f"{len(unproven)} wrong options rest on meaning (list them with --options)")
    for e in errors:
        print("ERROR", e)
    print(f"{len(units)} units, {len(texts)} sentences, {len(errors)} errors")
    return 1 if errors else 0


def greynir(texts):
    import reynir_correct as rc
    for lesson, where, text in dict.fromkeys(texts):
        for s in expand(text):
            for part in re.findall(r"[^.!?]+[.!?]", s):
                for a in rc.check_single(part.strip()).annotations:
                    # Exclamation marks, and fragments it cannot parse, are fine here.
                    if a.code in ("E001", "E007"):
                        continue
                    print(f"WARN  {lesson} {where}: {a.code} {a.text}  <- {part.strip()}")


if __name__ == "__main__":
    sys.exit(main())
