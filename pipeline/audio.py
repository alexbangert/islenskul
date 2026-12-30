"""Renders every Icelandic sentence with Piper and writes the audio manifest.

File names are hashes of voice and text, so only new or changed text is rendered.
"""
import hashlib
import json
import subprocess
import tempfile
import wave
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from piper_tts import PiperVoice

from common import GENERATED, ROOT, expand, guesses, load_curriculum, load_dir

OUT = ROOT / "public/audio"
DEFAULT_VOICE = "salka"


def collect():
    """{(voice, text)} for everything that has a play button."""
    jobs = set()
    for lesson in load_dir("lessons"):
        speakers = lesson["dialogue"]["speakers"]
        for p in lesson["intro"]["phrases"]:
            jobs.add((DEFAULT_VOICE, p["is"]))
        for l in lesson["dialogue"]["lines"]:
            jobs.add((speakers[l["speaker"]]["voice"], l["is"]))
        for e in lesson["exercises"]:
            if "accepted" in e and e["type"] != "inflect":
                jobs |= {(DEFAULT_VOICE, s) for a in e["accepted"] for s in expand(a)}
            elif e["type"] == "inflect":
                jobs |= {(DEFAULT_VOICE, e["text"].replace("___", a)) for a in e["accepted"]}
            elif e["type"] == "cloze":
                jobs.add((DEFAULT_VOICE, e["text"].replace("___", e["options"][e["answer"]])))
            else:
                jobs.add((DEFAULT_VOICE, e["line"]["is"]))
                jobs.add((DEFAULT_VOICE, e["options"][e["answer"]]))
        jobs.add((DEFAULT_VOICE, lesson["writing"]["sample"]["is"]))
        jobs |= {(DEFAULT_VOICE, w["example"]["is"]) for b in lesson["bites"] for w in b["words"] if "example" in w}
        for step in guesses(lesson):
            jobs |= {(DEFAULT_VOICE, p["is"]) for p in [*step["examples"], step["solution"]]}
        sp = lesson["speaking"]
        for t in sp["turns"]:
            jobs.add((sp["partner"]["voice"], t["partner"]["is"]))
            jobs |= {(DEFAULT_VOICE, o["is"]) for o in t["options"] if o["ok"]}
        if sp.get("closing"):
            jobs.add((sp["partner"]["voice"], sp["closing"]["is"]))
    available = {l["id"] for l in load_dir("lessons")}
    for entry in load_curriculum():
        if entry["id"] in available:
            jobs |= {(DEFAULT_VOICE, w["is"]) for w in entry["words"]}
    for topic in load_dir("grammar"):
        for s in topic["sections"]:
            jobs |= {(DEFAULT_VOICE, e["is"]) for e in s.get("examples", [])}
        for e in topic.get("build", []):
            jobs |= {(DEFAULT_VOICE, s) for a in e["accepted"] for s in expand(a)}
    return jobs


def file_name(voice, text):
    return hashlib.sha1(f"{voice}:{text}".encode()).hexdigest()[:16] + ".mp3"


def render(voice, text, target):
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        with wave.open(tmp.name, "wb") as w:
            voice.synthesize_wav(text, w)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", tmp.name,
             "-af", "loudnorm=I=-18:TP=-2,adelay=60,apad=pad_dur=0.15",
             "-ar", "22050", "-ac", "1", "-b:a", "48k", str(target)],
            check=True,
        )


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = sorted(collect())
    manifest = {f"{v}:{t}": file_name(v, t) for v, t in jobs}
    todo = defaultdict(list)
    for v, t in jobs:
        if not (OUT / file_name(v, t)).exists():
            todo[v].append(t)

    def run_voice(item):
        name, texts = item
        voice = PiperVoice.load(ROOT / f"pipeline/voices/is_IS-{name}-medium.onnx")
        for t in texts:
            render(voice, t, OUT / file_name(name, t))

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(run_voice, todo.items()))

    # Files this script made earlier whose text no longer exists.
    for f in OUT.glob("*.mp3"):
        if f.name not in set(manifest.values()):
            f.unlink()

    (GENERATED / "audio.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n")
    size = sum(f.stat().st_size for f in OUT.glob("*.mp3")) // 1024
    print(f"{sum(map(len, todo.values()))} rendered, {len(manifest)} total, {size} KB")


if __name__ == "__main__":
    main()
