# Video editor workspace

A simple setup so Claude can help edit face yoga reels on a computer.

## Folders
- `references/` : links or notes about reels whose style you like
- `raw/` : your unedited videos go here
- `assets/` : screenshots, screen recordings, extra footage (B-roll)
- `approved/` : final edits you approved
- `tools/rough_cut.py` : removes silent pauses (works, tested on a practice clip)
- `STYLE_SHEET.md` : your editing style (fill it in once, reuse every time)

## How to use (on a computer with Claude Code and ffmpeg)
1. Put a video in `raw/`.
2. Run: `python3 tools/rough_cut.py raw/my_video.mp4 approved/my_video_rough.mp4`
3. Check the printed cuts and watch the result.
4. Tell Claude what to change (captions, speed, trimming). Claude follows `STYLE_SHEET.md`.

## What is not set up yet
- Speech-to-text (transcript and captions) is not installed.
- Reading other creators' videos: Claude works from a transcript or notes you give it, not by watching links.
- Videos on your phone must be copied to the computer first.
