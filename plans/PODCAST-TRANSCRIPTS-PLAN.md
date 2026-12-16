# Plan: clean up the remaining podcast transcripts

Status: On hold (2026-12-16). Moved from step 6 of `TRANSCRIPTS-PLAN.md`.

## Done

4 of 14 episodes are cleaned up and live: govfresh-podcast-11, govfresh-podcast-12, tgwn-7, and tgwn-2.

## Left to do

10 episodes, in batches of 3, one pull request per batch:

1. tgwn-6, tgwn-3, tgwn-4
2. tgwn-5, tgwn-1, tgwn-8
3. tgwn-9, govfresh-podcast-10, govfresh-podcast-13
4. govfresh-podcast-14

## How

- Clean up `data/source/transcripts/raw/<name>.txt` with the transcript-cleanup skill and save it as `_data/transcripts/<name>.yml`.
- Take speaker labels from the matching `_podcast` page (`host`, `guest`, `short-name`). Drop any names Whisper made up.
- In The Government We Need episodes, label a co-host turn "Host" when the raw text does not show which co-host spoke.
- Work in parts of about 1,500 words, keep the speakers' own wording, and list judgment-call fixes for review.
- Check each podcast page shows its transcript and passes the accessibility checks in `TRANSCRIPTS-PLAN.md`.
- Run each batch in a new session to keep usage down.

## Optional

- Replace the "Host" labels in tgwn-7 and tgwn-2 if the speakers are known.
