#!/usr/bin/env python3
"""Rough cut: removes silent pauses from a video using ffmpeg.

Usage: python3 rough_cut.py INPUT OUTPUT [--noise -30] [--min-silence 0.5] [--pad 0.12]
Prints the cuts it made so a person can approve them before the real edit.
"""
import argparse
import re
import subprocess
import sys


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def duration(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", path])
    return float(r.stdout.strip())


def has_video(path):
    r = run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries",
             "stream=index", "-of", "csv=p=0", path])
    return r.stdout.strip() != ""


def silences(path, noise, min_silence):
    r = run(["ffmpeg", "-hide_banner", "-i", path, "-af",
             f"silencedetect=noise={noise}dB:d={min_silence}", "-f", "null", "-"])
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    return list(zip(starts, ends))


def keep_segments(total, quiet, pad):
    segs, cursor = [], 0.0
    for start, end in quiet:
        if start - cursor > 0.05:
            segs.append((cursor, min(start + pad, total)))
        cursor = max(end - pad, 0.0)
    if total - cursor > 0.05:
        segs.append((cursor, total))
    return segs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--noise", type=float, default=-30)
    ap.add_argument("--min-silence", type=float, default=0.5)
    ap.add_argument("--pad", type=float, default=0.12)
    a = ap.parse_args()

    total = duration(a.input)
    segs = keep_segments(total, silences(a.input, a.noise, a.min_silence), a.pad)
    if not segs:
        sys.exit("Nothing to keep: the whole clip looks silent.")

    video = has_video(a.input)
    parts, labels = [], ""
    for i, (s, e) in enumerate(segs):
        if video:
            parts.append(f"[0:v]trim=start={s:.3f}:end={e:.3f},setpts=PTS-STARTPTS[v{i}]")
            labels += f"[v{i}]"
        parts.append(f"[0:a]atrim=start={s:.3f}:end={e:.3f},asetpts=PTS-STARTPTS[a{i}]")
        labels += f"[a{i}]"
    n = len(segs)
    concat = f"{labels}concat=n={n}:v={1 if video else 0}:a=1" + ("[v][a]" if video else "[a]")
    graph = ";".join(parts + [concat])
    maps = ["-map", "[v]", "-map", "[a]"] if video else ["-map", "[a]"]

    r = run(["ffmpeg", "-y", "-hide_banner", "-i", a.input, "-filter_complex", graph, *maps, a.output])
    if r.returncode != 0:
        sys.exit(r.stderr[-800:])

    kept = sum(e - s for s, e in segs)
    print(f"Original: {total:.1f}s -> Rough cut: {kept:.1f}s ({n} pieces, {total - kept:.1f}s of silence removed)")
    for i, (s, e) in enumerate(segs, 1):
        print(f"  piece {i}: {s:.1f}s - {e:.1f}s")


if __name__ == "__main__":
    main()
