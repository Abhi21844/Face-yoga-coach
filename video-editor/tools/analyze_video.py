#!/usr/bin/env python3
"""Free video analysis (no paid credits): cuts, pacing, key frames, transcript.

Usage:
  python3 analyze_video.py INPUT [--out analysis] [--no-transcript]

INPUT is a video file, or (on a computer that can reach YouTube) a link, which
yt-dlp downloads first. For personal study of style only: respect the creator's
rights and the platform's terms. Do not re-post other people's footage.

Needs: ffmpeg, and python packages scenedetect + opencv-python-headless.
Optional: yt-dlp (links) and faster-whisper (transcript).
Output: OUT/<name>/report.md, scenes/ (one frame per scene), contact_sheet.jpg
Then a person (or Claude, which can open images) can look at the frames.
"""
import argparse
import os
import subprocess
import sys


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def fetch(url, folder):
    os.makedirs(folder, exist_ok=True)
    out = os.path.join(folder, "source.mp4")
    r = run(["yt-dlp", "-f", "bv*[height<=720]+ba/b[height<=720]/b", "--merge-output-format", "mp4",
             "-o", out, url])
    if r.returncode != 0 or not os.path.exists(out):
        sys.exit("Download failed (run this on a computer that can reach the site):\n" + r.stderr[-600:])
    return out


def duration(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path])
    return float(r.stdout.strip())


def find_scenes(path):
    from scenedetect import ContentDetector, detect
    found = detect(path, ContentDetector(threshold=27.0))
    total = duration(path)
    if not found:
        return [(0.0, total)]
    return [(s.seconds, e.seconds) for s, e in found]


def grab_frames(path, scenes, folder):
    os.makedirs(folder, exist_ok=True)
    files = []
    for i, (s, e) in enumerate(scenes, 1):
        mid = s + (e - s) / 2
        f = os.path.join(folder, f"scene_{i:02d}.jpg")
        run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{mid:.2f}", "-i", path,
             "-frames:v", "1", "-vf", "scale=270:-2", f])
        if os.path.exists(f):
            files.append(f)
    return files


def contact_sheet(files, out):
    if not files:
        return None
    cols = min(6, len(files))
    rows = -(-len(files) // cols)
    listing = os.path.join(os.path.dirname(out), "_list.txt")
    with open(listing, "w") as fh:
        for f in files:
            fh.write(f"file '{os.path.abspath(f)}'\nduration 1\n")
    r = run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listing,
             "-vf", f"tile={cols}x{rows}:padding=4:color=black", "-frames:v", "1", out])
    os.remove(listing)
    return out if r.returncode == 0 else None


def transcript(path):
    try:
        import numpy as np
        from faster_whisper import WhisperModel
    except ImportError:
        return None, "faster-whisper is not installed, so there is no transcript."
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-f", "f32le", "-ac", "1",
                          "-ar", "16000", "-"], capture_output=True).stdout
    if not raw:
        return [], "No audio found."
    audio = np.frombuffer(raw, dtype=np.float32)
    segs, _ = WhisperModel("tiny.en", device="cpu", compute_type="int8").transcribe(audio)
    return [(s.start, s.end, s.text.strip()) for s in segs], None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("--out", default="analysis")
    ap.add_argument("--no-transcript", action="store_true")
    a = ap.parse_args()

    name = "video" if a.input.startswith("http") else os.path.splitext(os.path.basename(a.input))[0]
    folder = os.path.join(a.out, name)
    os.makedirs(folder, exist_ok=True)
    path = fetch(a.input, folder) if a.input.startswith("http") else a.input

    total = duration(path)
    scenes = find_scenes(path)
    lengths = [e - s for s, e in scenes]
    frames = grab_frames(path, scenes, os.path.join(folder, "scenes"))
    sheet = contact_sheet(frames, os.path.join(folder, "contact_sheet.jpg"))
    words, note = (None, "Skipped by request.") if a.no_transcript else transcript(path)

    lines = [f"# Analysis of {name}", "",
             f"- Length: {total:.1f}s", f"- Scenes (cuts + 1): {len(scenes)}",
             f"- Average scene length: {sum(lengths) / len(lengths):.1f}s",
             f"- Shortest / longest: {min(lengths):.1f}s / {max(lengths):.1f}s",
             f"- Contact sheet: {os.path.relpath(sheet, folder) if sheet else 'not made'}", "",
             "## Scenes"]
    for i, (s, e) in enumerate(scenes, 1):
        lines.append(f"{i}. {s:.1f}s - {e:.1f}s ({e - s:.1f}s)  frame: scenes/scene_{i:02d}.jpg")
    lines += ["", "## Transcript"]
    if words:
        lines += [f"[{s:.1f}-{e:.1f}] {t}" for s, e, t in words]
    else:
        lines.append(note or "(no speech found)")
    lines += ["", "## Not measured here", "Colour grade, lighting and camera moves need a person or Claude to look at the frames."]
    with open(os.path.join(folder, "report.md"), "w") as fh:
        fh.write("\n".join(lines) + "\n")
    print(f"Done: {folder}/report.md  ({len(scenes)} scenes, avg {sum(lengths) / len(lengths):.1f}s)")


if __name__ == "__main__":
    main()
