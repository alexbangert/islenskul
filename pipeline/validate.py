"""Checks authored Icelandic against BÍN and a small rule set. Exit code 1 on errors.

The rules work on sets of possible readings: a sentence fails only if no
reading of its words satisfies the rule. Ambiguity therefore never causes a
false alarm, but it can hide a mistake.
"""
import re
import sys
from itertools import takewhile

from common import (
    analyses, bin_lemma, expand, guesses, load_curriculum, load_dir, POS_TO_OFL, tokenize,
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
    out = set()
    for lemma, ofl, tag in readings(form, vocab):
        m = re.match(r"^(?:GM|MM)-[FV]H-[NÞ]T-([123]P)-(ET|FT)", tag)
        if ofl == "so" and m:
            out.add((m.group(1), m.group(2), lemma))
    return out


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

        # Prepositions govern the case of the following noun phrase.
        if tok in PREPOSITIONS and nxt and not (tok == "við" and finite(nxt, vocab)) \
                and not (tok == "við" and prev and finite(prev, vocab) and any(p == "1P" and n == "FT" for p, n, _ in finite(prev, vocab))):
            np = noun_phrase(tokens, i + 1, vocab)
            if np:
                cases = {f[0] for f in shared(np, vocab)}
                if not cases & PREPOSITIONS[tok]:
                    errors.append(f"case after '{tok}': {' '.join(np)} is {sorted(cases) or 'inconsistent'}")

        verbs = finite(tok, vocab) if any(o == "so" for _, o, _ in readings(tok, vocab)) else set()
        if verbs and tok not in PREPOSITIONS and tok not in SUBJECTS:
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


def exercise_texts(e):
    kind = e["type"]
    if kind in ("translate", "order", "listen"):
        for i, a in enumerate(e["accepted"]):
            # Alternatives may use words the course has not taught.
            yield e["id"], a, i == 0
    elif kind == "inflect":
        for a in e["accepted"]:
            yield e["id"], e["text"].replace("___", a), True
    elif kind == "cloze":
        yield e["id"], e["text"].replace("___", e["options"][e["answer"]]), True
    else:
        yield e["id"], e["line"]["is"], True
        yield e["id"], e["options"][e["answer"]], True


def lesson_texts(lesson):
    """(where, text, strict) for every Icelandic sentence the learner sees as correct."""
    for p in lesson["intro"]["phrases"]:
        yield "intro", p["is"], True
    for l in lesson["dialogue"]["lines"]:
        yield "dialogue", l["is"], True
    for e in lesson["exercises"]:
        yield from exercise_texts(e)
    for b in lesson["bites"]:
        for w in b["words"]:
            if "example" in w:
                yield w["id"], w["example"]["is"], True
    for g in guesses(lesson):
        for p in [*g["examples"], g["solution"]]:
            yield "guess", p["is"], True
    yield "writing", lesson["writing"]["sample"]["is"], True
    for t in lesson["speaking"]["turns"]:
        yield "speaking", t["partner"]["is"], True
        for o in t["options"]:
            if o["ok"]:
                yield "speaking", o["is"], True
    if lesson["speaking"].get("closing"):
        yield "speaking", lesson["speaking"]["closing"]["is"], True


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


GAPPED = {"translate", "inflect", "order", "listen", "build"}


def grammar_errors(text, vocab, phrases):
    return [e for part in re.split(r"[.!?,:]", text) for e in check_grammar(mask_phrases(tokenize(part), phrases), vocab)]


def check_gap(e, vocab, phrases):
    """(errors, notes) for the wrong options, from which choices and gaps are built."""
    gap, errors, notes = e["gap"], [], []
    first = e["text"].replace("___", e["accepted"][0]) if e["type"] == "inflect" else e["accepted"][0]
    if e["type"] == "inflect":
        frame = e["text"]
        if gap["word"] != e["accepted"][0]:
            errors.append("gap word differs from the solution")
    else:
        word = re.compile(rf"(?<!\w){re.escape(gap['word'])}(?!\w)")
        if len(word.findall(first)) != 1:
            errors.append(f"gap '{gap['word']}' must occur exactly once")
        if word.search("".join(re.findall(r"\{[^}]*\}", first))):
            errors.append(f"gap '{gap['word']}' is inside the gender slot")
        frame = word.sub("___", first)
    if errors:
        return errors, notes
    right = {tuple(tokenize(s)) for a in e["accepted"]
             for s in expand(frame.replace("___", a) if e["type"] == "inflect" else a)}
    if len({w.lower() for w in [gap["word"], *gap["wrong"]]}) != len(gap["wrong"]) + 1:
        errors.append("gap options are not distinct")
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


def shown_options(e):
    """Wrong answers of an exercise that the learner gets to read."""
    if "options" in e:
        return [o for i, o in enumerate(e["options"]) if i != e["answer"]]
    return e["gap"]["wrong"]


def check_bites(lesson, words, vocab, phrases, asked=False):
    """Small portions in a sound order. `vocab`, `phrases` and `asked` (the learner chose
    a form for themselves) describe the state before the lesson."""
    bites, errors = lesson["bites"], []
    vocab, phrases = set(vocab), list(phrases)
    exercises = {e["id"]: e for e in lesson["exercises"]}
    lines = lesson["dialogue"]["lines"]
    by_id = {f"{w['is']}.{w['pos']}": w for w in words}
    names = {i for i, w in by_id.items() if w["pos"].startswith("name-")}
    add_words({"words": [by_id[i] for i in names]}, vocab, phrases)

    taught = [w["id"] for b in bites for w in b["words"]]
    done = [s["id"] for b in bites for s in b["steps"] if s["type"] == "exercise"]
    for kind, got, want in (("word", taught, set(by_id) - names), ("exercise", done, set(exercises))):
        errors += [f"{kind} '{x}' is in no bite" for x in sorted(want - set(got))]
        errors += [f"{kind} '{x}' is unknown" for x in sorted(set(got) - want)]
        errors += [f"{kind} '{x}' is in several bites" for x in sorted({x for x in got if got.count(x) > 1})]
    if errors:
        return errors

    tables = {(t["id"], i) for t in load_dir("grammar") for i, s in enumerate(t["sections"]) if "table" in s}
    later = [by_id[w] for w in taught]
    for b in bites:
        def fail(message):
            errors.append(f"bite '{b['id']}': {message}")
        own = [by_id[w["id"]] for w in b["words"]]
        add_words({"words": own}, vocab, phrases)
        later = [w for w in later if w not in own]
        in_phrases = {l for p in phrases for t in p for l, _, _ in analyses(t)}

        def check_option(text):
            for t in tokenize(text):
                if not analyses(t):
                    fail(f"unknown form '{t}' in option '{text}'")
                elif any(w["is"] == t for w in later) or not any(
                        (l, o) in vocab or l in in_phrases for l, o, _ in analyses(t)):
                    fail(f"option uses '{t}' too early: {text}")

        kinds = [s["type"] for s in b["steps"]]
        if own and "words" not in kinds:
            fail("new words are never shown")
        practice = [i for i, k in enumerate(kinds) if k != "words"]
        if "words" in kinds and practice and practice[0] < kinds.index("words"):
            fail(f"'{kinds[practice[0]]}' comes before the words")
        if later and set(kinds) & {"dialogue", "speaking", "writing"}:
            fail("dialogue, speaking and writing need all words of the lesson")
        for w, word in zip(b["words"], own):
            if "example" not in w:
                if word["pos"] not in ("phrase", "intj"):
                    fail(f"'{word['is']}' needs an example")
            elif not contains_word(w["example"]["is"], word):
                fail(f"example does not show '{word['is']}'")
        if len(b["words"]) > 5 or len(b["steps"]) > 10:
            fail("too large")
        texts = [w["example"]["is"] for w in b["words"] if "example" in w]
        for i, s in enumerate(b["steps"]):
            if s["type"] == "self":
                if not {"words", "guess"} <= set(kinds[:i]):
                    fail("'self' needs words and a guess before it")
                asked = True
            elif s["type"] == "table":
                if (s["topic"], s["section"]) not in tables:
                    fail(f"no table in {s['topic']}, section {s['section']}")
            elif s["type"] == "exercise":
                if not asked and any("{" in a for a in exercises[s["id"]].get("accepted", [])):
                    fail(f"{s['id']} depends on the learner, who was not asked yet")
                texts += [t for _, t, strict in exercise_texts(exercises[s["id"]]) if strict]
                for o in shown_options(exercises[s["id"]]):
                    check_option(o)
            elif s["type"] == "guess":
                texts += [p["is"] for p in [*s["examples"], s["solution"]]]
                if s["answer"] >= len(s["options"]):
                    fail("answer index out of range")
                if len(s["rule"].split()) > 20:
                    fail("rule is longer than 20 words")
                for o in s["options"] if s["optionsLang"] == "is" else []:
                    check_option(o)
            elif s["type"] == "chat":
                if not 0 <= s["from"] <= s["to"] < len(lines) or s["you"] not in lesson["dialogue"]["speakers"]:
                    fail("chat refers to missing lines or speakers")
                    continue
                texts += [l["is"] for l in lines[s["from"]:s["to"] + 1]]
                mine = {str(i) for i in range(s["from"], s["to"] + 1) if lines[i]["speaker"] == s["you"]}
                if set(s["wrong"]) != mine:
                    fail("chat needs wrong answers for exactly the learner's lines")
                for i, options in s["wrong"].items():
                    for o in options:
                        if tokenize(o["is"]) == tokenize(lines[int(i)]["is"]):
                            fail(f"wrong answer equals the line: {o['is']}")
                        check_option(o["is"])
        for text in texts:
            for e in check_sentence(text, vocab, phrases):
                fail(f"{e}  <- {text}")
            # Plural pronouns share a lemma with the singular, so compare the words too.
            for w in later:
                if w["pos"] != "phrase" and w["is"] in tokenize(text):
                    fail(f"'{w['is']}' comes later  <- {text}")
    return list(dict.fromkeys(errors))


def main():
    lessons = {l["id"]: l for l in load_dir("lessons")}
    topics = {t["id"] for t in load_dir("grammar")}
    # Sentence-building tasks carry the lesson whose vocabulary they need in their id.
    builds = [(t["id"], e) for t in load_dir("grammar") for e in t.get("build", [])]
    first_lesson = {g: l["id"] for l in reversed(load_curriculum()) for g in l["grammar"]}
    vocab, phrases, errors, count = set(), [], [], 0
    texts, unproven, asked = [], [], False
    for entry in load_curriculum():
        if entry["id"] in lessons:
            errors += [f"{entry['id']}: {e}" for e in check_bites(lessons[entry["id"]], entry["words"], vocab, phrases, asked)]
            asked |= any(s["type"] == "self" for b in lessons[entry["id"]]["bites"] for s in b["steps"])
            errors += [f"{entry['id']}: missing grammar topic '{b['topic']}'"
                       for b in lessons[entry["id"]]["bites"] if b.get("topic", "") not in topics | {""}]
        add_words(entry, vocab, phrases)
        for topic, e in builds:
            if e["id"][:5] != entry["id"]:
                continue
            problems = check_parts(e)
            if topic not in first_lesson or entry["id"] < first_lesson[topic]:
                problems.append(f"comes before its topic '{topic}'")
            for i, text in enumerate(e["accepted"]):
                count += 1
                texts.append((topic, e["id"], text))
                problems += [f"{x}  <- {text}" for x in check_sentence(text, vocab, phrases, i == 0)]
            gap_errors, gap_notes = check_gap(e, vocab, phrases)
            unproven += [(e["id"], e["de"], s) for s in gap_notes]
            errors += [f"{topic} {e['id']}: {x}" for x in problems + gap_errors]
        lesson = lessons.get(entry["id"])
        if not lesson:
            continue
        for g in entry["grammar"]:
            if g not in topics:
                errors.append(f"{entry['id']}: missing grammar topic '{g}'")
        for e in lesson["exercises"]:
            if "answer" in e and e["answer"] >= len(e["options"]):
                errors.append(f"{e['id']}: answer index out of range")
            if e["type"] in GAPPED:
                gap_errors, gap_notes = check_gap(e, vocab, phrases)
                errors += [f"{e['id']}: {x}" for x in gap_errors]
                unproven += [(e["id"], e["de"], s) for s in gap_notes]
        if sum(bool(e.get("typed")) for e in lesson["exercises"]) not in (2, 3):
            errors.append(f"{entry['id']}: needs 2 or 3 typed exercises")
        used = set()
        for where, text, strict in lesson_texts(lesson):
            count += 1
            texts.append((entry["id"], where, text))
            errors += [f"{entry['id']} {where}: {e}  <- {text}" for e in check_sentence(text, vocab, phrases, strict)]
            for s in expand(text):
                toks = tokenize(s)
                used |= {l for t in toks for l, _, _ in analyses(t)}
                used |= {" ".join(p) for p in phrases if any(toks[i:i + len(p)] == p for i in range(len(toks)))}
        for w in entry["words"]:
            if bin_lemma(w["is"], w["pos"]) not in used and w["is"] not in used:
                print(f"NOTE  {entry['id']}: word never used in the lesson: {w['is']}")
    for t in load_dir("grammar"):
        for s in t["sections"]:
            for ex in s.get("examples", []):
                count += 1
                texts.append((t["id"], "example", ex["is"]))
                errors += [f"{t['id']}: {e}  <- {ex['is']}" for e in check_sentence(ex["is"], vocab, phrases)]
    if "--greynir" in sys.argv:
        greynir(texts)
    # Wrong only by meaning, or by a rule not covered here: worth a look.
    if "--options" in sys.argv:
        for i, de, s in unproven:
            print(f"CHECK {i}: {de} != {s}")
    print(f"{len(unproven)} wrong options rest on meaning (list them with --options)")
    for e in errors:
        print("ERROR", e)
    print(f"{len(lessons)} lessons, {count} sentences, {len(errors)} errors")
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
