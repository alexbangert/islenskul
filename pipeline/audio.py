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

from common import GENERATED, ROOT, load_dir, load_units, load_vocabulary, steps

OUT = ROOT / "public/audio"
DEFAULT_VOICE = "salka"


def collect():
    """{(voice, text)} for everything that has a play button."""
    texts = {w["is"] for w in load_vocabulary()["words"]}
    for _, unit in load_units():
        texts |= {w["example"]["is"] for w in unit["words"]}
        for g in steps(unit, "guess"):
            texts |= {p["is"] for p in [*g["examples"], g["solution"]]}
    for drill in json.loads((GENERATED / "drills.json").read_text()):
        for e in drill["exercises"]:
            texts |= set(e["accepted"]) if e["type"] == "build" else {e["text"].replace("___", e["options"][e["answer"]])}
    for topic in load_dir("grammar"):
        texts |= {e["is"] for s in topic["sections"] for e in s.get("examples", [])}
    return {(DEFAULT_VOICE, t) for t in texts}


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
