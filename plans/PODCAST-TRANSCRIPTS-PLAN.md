# Plan: clean up the remaining podcast transcripts

Status: In progress (2026-12-28). The raw Whisper text for all 14 episodes is in `data/source/transcripts/raw/`, so no audio needs to be downloaded or transcribed again.

## Done

4 of 14 episodes are cleaned up and live: govfresh-podcast-11, govfresh-podcast-12, tgwn-7, and tgwn-2.

Batch 1 (tgwn-6, tgwn-3, tgwn-4) is cleaned up and waiting to merge.

## Left to do

7 episodes, in batches of 3, one pull request per batch:

1. ~~tgwn-6, tgwn-3, tgwn-4~~ (done, waiting to merge)
2. tgwn-5, tgwn-1, tgwn-8
3. tgwn-9, govfresh-podcast-10, govfresh-podcast-13
4. govfresh-podcast-14

## How

- Clean up `data/source/transcripts/raw/<name>.txt` with the transcript-cleanup skill and save it as `_data/transcripts/<name>.yml`.
- Take speaker labels from the matching `_podcast` page (`host`, `guest`, `short-name`). Drop any names Whisper made up.
- In The Government We Need episodes, label a co-host turn "Host" when the raw text does not show which co-host spoke.
- Work in parts of about 1,500 words, keep the speakers' own wording, and list judgment-call fixes for review.
- Check each podcast page shows its transcript and its JSON-LD has a `transcript` property.
- Accessibility on each podcast page, dropdown closed and open, light and dark: axe-core with `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa` (zero violations), keyboard (open, close, scroll the transcript box, focus never hidden), no sideways scroll at 320 px and 200% zoom, and high contrast mode.
- Run each batch in a new session to keep usage down.

## Optional

- Replace the "Host" labels in tgwn-7, tgwn-2, tgwn-6, and tgwn-3 if the speakers are known.
- tgwn-7 spells the co-host "Jessica McLeod". Luke's 2025 post spells it "Jessica MacLeod", which tgwn-6 uses. Fix tgwn-7 to match if that is right.
