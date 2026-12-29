#!/usr/bin/env python3
"""Finds, checks and adds the bird recordings used by the app.

For each bird in birds.json this looks up research-grade iNaturalist
observations whose sound is licensed CC0 or CC BY, runs the BirdNET sound
recognition model over each one, and keeps the clearest few seconds of the best
recordings. It writes the clips and recordings.json, which feeds the credits
screen. Birds that already have enough clips are skipped, so it is safe to
re-run after adding a bird.

    pip install numpy scipy ai-edge-litert
    python tools/fetch_sounds.py --birdnet FOLDER [--only bird-id ...]

FOLDER holds the BirdNET V2.4 FP32 model and its labels file, which come inside
the birdnetlib package under models/analyzer. Needs ffmpeg.
"""
import argparse
import json
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from ai_edge_litert.interpreter import Interpreter
from scipy.signal import butter, sosfiltfilt

RESOURCES = Path(__file__).resolve().parent.parent / "web"
SOUNDS = RESOURCES / "sounds"
API = "https://api.inaturalist.org/v1"
RATE = 48_000
WINDOW = 3 * RATE            # BirdNET listens to three seconds at a time.
HOP = WINDOW // 2
CLIP_WINDOWS = 3             # Three overlapping windows make a six-second clip.
MIN_CONFIDENCE = 0.6
LICENSES = {
    "cc0": ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/"),
    "cc-by": ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
}


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "bird-quiz-fetch/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def api(path, **params):
    time.sleep(1)  # iNaturalist asks for about one request a second.
    return json.loads(get(f"{API}/{path}?{urllib.parse.urlencode(params)}"))["results"]


def candidates(bird, limit):
    taxa = api("taxa", q=bird["scientificName"], rank="species", per_page=10)
    taxon = next((t for t in taxa if t["name"] == bird["scientificName"]), None)
    if taxon is None:
        taxon = next((t for t in taxa if t.get("preferred_common_name", "").lower() == bird["name"].lower()), None)
    if taxon is None:
        print(f"  {bird['name']}: not found on iNaturalist")
        return []
    found = []
    for observation in api("observations", taxon_id=taxon["id"], sounds="true", quality_grade="research",
                           sound_license="cc0,cc-by", order_by="votes", per_page=100):
        for sound in observation["sounds"]:
            if sound.get("license_code") in LICENSES and sound.get("file_url") and not sound.get("hidden"):
                user = observation["user"]
                found.append({"id": sound["id"], "url": sound["file_url"], "license": sound["license_code"],
                              "recordist": user.get("name") or user["login"], "user": user["login"],
                              "source": f"https://www.inaturalist.org/observations/{observation['id']}"})
                break
    return found[:limit]


def download(candidate, folder):
    path = folder / str(candidate["id"])
    try:
        path.write_bytes(get(candidate["url"]))
        raw = subprocess.run(["ffmpeg", "-v", "error", "-t", "90", "-i", str(path), "-ac", "1", "-ar", str(RATE),
                              "-f", "f32le", "-"], capture_output=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"  skipped {candidate['url']}: {error}")
        return None
    audio = np.frombuffer(raw, np.float32)
    return audio if len(audio) >= WINDOW + HOP * (CLIP_WINDOWS - 1) else None


class BirdNET:
    def __init__(self, folder):
        self.labels = [line.split("_") for line in next(folder.glob("*Labels.txt")).read_text().splitlines()]
        self.model = Interpreter(str(next(folder.glob("*V2.4_Model_FP32.tflite"))), num_threads=4)
        self.model.allocate_tensors()
        self.input = self.model.get_input_details()[0]["index"]
        self.output = self.model.get_output_details()[0]["index"]

    def index(self, bird):
        for i, (scientific, common) in enumerate(self.labels):
            if common.lower() == bird["name"].lower() or scientific == bird["scientificName"]:
                return i
        raise SystemExit(f"BirdNET does not know {bird['name']}")

    def scores(self, audio):
        rows = []
        for start in range(0, len(audio) - WINDOW + 1, HOP):
            self.model.set_tensor(self.input, audio[None, start:start + WINDOW])
            self.model.invoke()
            rows.append(1 / (1 + np.exp(-np.clip(self.model.get_tensor(self.output)[0], -15, 15))))
        return np.array(rows)


def activity(audio):
    """Share of the clip where something is clearly louder than the background."""
    frames = audio[:len(audio) // 960 * 960].reshape(-1, 960)
    level = 10 * np.log10((frames ** 2).mean(axis=1) + 1e-12)
    return float((level > np.percentile(level, 10) + 8).mean())


def best_clip(audio, scores, target, lenient):
    """The six seconds where the bird is surest and other sounds are weakest.

    Lenient also takes clips where the bird is certain once and then goes quiet.
    """
    others = np.delete(scores, target, axis=1).max(axis=1)
    best = None
    for i in range(len(scores) - CLIP_WINDOWS + 1):
        sure = scores[i:i + CLIP_WINDOWS, target]
        steady = sure.min() >= 0.25 and sure.mean() >= MIN_CONFIDENCE
        if not steady and not (lenient and sure.max() >= 0.9):
            continue
        clip = audio[i * HOP:i * HOP + WINDOW + HOP * (CLIP_WINDOWS - 1)]
        rating = sure.mean() - others[i:i + CLIP_WINDOWS].max() + 0.5 * min(activity(clip), 0.6)
        if best is None or rating > best[0]:
            best = (rating, float(sure.mean()), clip)
    return best


def save(clip, path):
    clip = sosfiltfilt(butter(4, 120, "highpass", fs=RATE, output="sos"), clip)
    fade = np.linspace(0, 1, RATE // 10)
    clip[:len(fade)] *= fade
    clip[-len(fade):] *= fade[::-1]
    level = np.sqrt((clip ** 2).mean())
    clip = clip * min(0.1 / level, 0.9 / np.abs(clip).max())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
                    "-ar", "44100", "-b:a", "96k", "-map_metadata", "-1", str(path)],
                   input=clip.astype(np.float32).tobytes(), check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--birdnet", type=Path, required=True)
    parser.add_argument("--only", nargs="+", default=[])
    parser.add_argument("--clips", type=int, default=3, help="clips to keep per bird")
    parser.add_argument("--candidates", type=int, default=24, help="recordings to try per bird")
    parser.add_argument("--lenient", action="store_true", help="for birds that sing with long pauses")
    args = parser.parse_args()

    SOUNDS.mkdir(exist_ok=True)
    index_file = RESOURCES / "recordings.json"
    recordings = json.loads(index_file.read_text())
    birds = json.loads((RESOURCES / "birds.json").read_text())["birds"]
    model = BirdNET(args.birdnet)

    for bird in birds:
        have = sum(r["birdID"] == bird["id"] for r in recordings)
        if have >= args.clips or (args.only and bird["id"] not in args.only):
            continue
        target = model.index(bird)
        rated = []
        with tempfile.TemporaryDirectory() as folder, ThreadPoolExecutor(4) as pool:
            options = candidates(bird, args.candidates)
            for option, audio in zip(options, pool.map(lambda c: download(c, Path(folder)), options)):
                clip = best_clip(audio, model.scores(audio), target, args.lenient) if audio is not None else None
                if clip:
                    rated.append((*clip, option))
        rated.sort(key=lambda r: -r[0])
        known = {r["file"] for r in recordings}
        kept, people = [], set()
        for rating, sure, clip, option in rated:
            if len(kept) == args.clips - have or option["user"] in people:
                continue
            people.add(option["user"])
            name = f"{bird['id']}-{option['id']}.mp3"
            if name in known:
                continue
            save(clip, SOUNDS / name)
            license_name, license_url = LICENSES[option["license"]]
            kept.append({"file": name, "birdID": bird["id"], "recordist": option["recordist"],
                         "license": license_name, "licenseURL": license_url, "sourceURL": option["source"]})
            print(f"  {name}: confidence {sure:.2f}, rating {rating:.2f}")
        recordings += kept
        index_file.write_text(json.dumps(recordings, indent=2, ensure_ascii=False) + "\n")
        print(f"{bird['name']}: kept {len(kept)} of {len(options)}", flush=True)


if __name__ == "__main__":
    main()
