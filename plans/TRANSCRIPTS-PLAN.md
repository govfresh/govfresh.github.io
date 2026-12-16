# Plan: transcripts for GovFresh videos and podcasts

Status: Approved (2026-12-15). Steps 1 to 5 built. Step 6: 4 of 14 cleaned (govfresh-podcast-11, govfresh-podcast-12, tgwn-7, tgwn-2). The Government We Need episodes label host turns "Host" where the raw text does not show which co-host spoke.

Answers: 1 Yes (local Whisper), 2 Yes (leave out NotebookLM audio), 3 Yes (dropdown in govfresh-ui), 4 No (no download button), 5 Yes (keep out of site search).

## Problem

GovFresh videos and podcast episodes have no transcripts. People who are deaf or hard of hearing, people who can't play sound, and search engines can't get what is said in them. ScanGov already solved this: a light-edit cleanup skill and a "Transcript" dropdown under each video. GovFresh should reuse both, not build its own.

## Goal

Every GovFresh video and podcast episode has a cleaned-up transcript in a "Transcript" dropdown right under the player. It works the same way as ScanGov's, meets WCAG 2.2 AA in light and dark, and is easy to add for new episodes.

## Scope

In:

- 3 demo videos (`_demos`): data.gov metrics dashboard (`V_q2ga7SA_I`), CA.gov (`XkNgOpiv-Go`), Project ScanGov (`hNXllQR_pTk`).
- 14 GovFresh Podcast episodes (about 10.5 hours) (`_podcast`), audio in the `govfresh/podcast-archive` repo.

Out:

- Videos embedded inside Signal posts (`_posts`), which are other people's videos.
- The Code for America playlist on `_orgs/code-for-america.md` (not GovFresh's, and a playlist).
- The 25 research audio overviews and 1 brief (NotebookLM). See question 2.

## What ScanGov has today

- **Cleanup skill:** `~/.claude/skills/transcript-cleanup/SKILL.md`. Light edits only: punctuation, filler words, Oxford comma, garbled names. Its name fixes are ScanGov-only.
- **Dropdown:** `scangov/components/_includes/transcript.html`. A Bootstrap accordion, closed by default, with a file icon and "Transcript" button. It reads paragraphs from `_data/transcripts.json`, keyed by YouTube ID, and shows nothing when there is no transcript.
- **Layout use:** `scangov-com/_includes/layouts/post.html` puts it right under the video and tightens the video's bottom margin when a transcript exists.

ScanGov is Eleventy with Nunjucks. GovFresh is Jekyll with Liquid, so the include is ported, not copied.

## Decisions

### 1. One cleanup skill, two word lists

Make the existing skill work for both sites instead of copying it.

- Keep the edits and rules as they are.
- Move the name fixes into a "Names by site" list: ScanGov (ScanGov, scangov.org, Claude Code) and GovFresh (GovFresh, govfresh.com, Code for America, OpenOakland, data.gov, CA.gov, Login.gov, cloud.gov, 18F, USDS, plus guest names from the episode's front matter).
- Add speaker labels for interviews: start a paragraph with the speaker's first name in bold (for example `**Luke:**`) when the speaker changes. Use `host` and `short-name` from the episode's front matter.
- Long episodes (up to about an hour, 9,000+ words) are cleaned in chunks of about 1,500 words, then joined, so nothing is dropped.

### 2. Getting the raw text

- **Videos:** download each video's auto captions from YouTube Studio (Subtitles > Download .txt). Three files, done by hand. No scraping.
- **Podcasts:** run Whisper locally on each MP3. Nothing is sent to an outside service. Build whisper.cpp from source for Apple silicon (Metal) in `~/tools/whisper.cpp`, since this Mac's Homebrew is the Intel build under Rosetta, and use the `medium.en` model (checksum checked against whisper.cpp's models README). Build with `-DCMAKE_OSX_ARCHITECTURES=arm64 -DGGML_METAL=ON -DGGML_NATIVE=OFF`.
- Get the MP3s from one sparse, shallow clone of `govfresh/podcast-archive` in `~/Git/govfresh/podcast-archive`, outside the site repo, pulling only the needed files with `git lfs pull --include`. Never fetch them one by one from `media.githubusercontent.com`.
- Raw text is saved to `data/source/transcripts/raw/<key>.txt` with a `manifest.json` (source, date, tool, model), per the rate-limit rule. It is never re-made on build.

### 3. Data format

One file per transcript: `_data/transcripts/<key>.yml`, read as `site.data.transcripts[key]`. One file per episode keeps diffs small and avoids one huge JSON file.

- Key: YouTube ID for videos (`hNXllQR_pTk`), audio file name without `.mp3` for podcasts (`tgwn-9`).
- Shape: a list of paragraphs. Each item is either a string, or `{speaker, text}` for interviews.

```yaml
- speaker: Luke
  text: "Welcome to The GovFresh Podcast. Today I'm talking with Steve Spiker..."
- speaker: Spike
  text: "Thanks for having me."
```

### 4. Shared dropdown in govfresh-ui

Per the gf-ui rules, the component lives in govfresh-ui and is vendored into govfresh.github.io. Other govfresh-ui sites can then use it too.

- `govfresh-ui/includes/media-transcript.html` (unique name, so it can't clash with a site file). Takes `key`, and an optional `id` for when one page has two players.
- Same markup as ScanGov: Bootstrap accordion, closed by default, `aria-expanded` and `aria-controls`, button text "Transcript" with a hidden icon. Bootstrap's JS is already loaded from `assets/gf-ui/bootstrap.bundle.min.js`.
- Speaker names show as `<strong>Spike:</strong>`, not by color alone.
- Changes to ScanGov's version for GovFresh pages:
  - The dropdown header's level follows the page. On podcast, event and org pages the player sits under its own "Watch" or "Listen" heading, so the header is the next level down (passed in as `level`), keeping headings in order. On demo pages the player sits above the h1, so the transcript goes under the title, date and length instead, at level 2.
  - Long transcripts get a scrolling body with a max height, a visible focus ring, and `tabindex="0"` with a label so keyboard users can scroll it.
- Styles go in `theme/gf-components.css` and are checked in light, dark and `forced-colors`.
- Browser test in `govfresh-ui/tests/` with axe-core and keyboard checks.

### 5. Where it shows on GovFresh

- `_includes/video.html`: after the player, include the dropdown when `site.data.transcripts[page.video]` exists. Tighten the player's `mb-4` to `mb-3` then, as ScanGov does.
- `_includes/audio.html`: on podcast pages, include it inside the Listen card under the player and subscribe links, keyed by `page.audio | remove: ".mp3"`.
- Pages with no transcript look exactly as they do now.

### 6. Search and structured data

- `episode.jsonld` and `video.jsonld` gain a `transcript` property with the plain text when one exists. Search engines then index what is said.
- Transcripts are left out of `search-index.json` so site search results stay short. See question 5.

### 7. Adding transcripts to new episodes

- Update `_demos/_YYYY-MM-DD-template.md` with a comment: transcript goes in `_data/transcripts/<video id>.yml`.
- Add a short "Transcripts" section to the site README: get raw text, run the cleanup skill, save the file, check the page.

## Build order

1. Update the cleanup skill (word lists, speakers, chunking). About 30 minutes.
2. Build `media-transcript.html` in govfresh-ui with styles and a browser test. Pass axe and keyboard checks. About 2 hours.
3. Vendor it into govfresh.github.io and wire up `video.html` and `audio.html`, with one sample transcript. About 1 hour.
4. Add the 3 demo video transcripts (YouTube captions, then cleanup). About 1 hour.
5. Build whisper.cpp, clone podcast-archive, and transcribe the 14 episodes locally. Start with the newest episode, check usage, then do the rest. Run whisper-cli under `caffeinate -i` so the Mac doesn't sleep mid-run; awake, whisper-cli runs about 17 times faster than real time (52 minutes of audio in 3 minutes).
6. Clean up the 14 podcast transcripts with the skill, in batches of 3 to 5 episodes per pull request, with a quick read of each for names. About 3 hours.
7. Add the JSON-LD `transcript` property, the template note and the README section. About 30 minutes.

Steps 1 to 4 ship first as one pull request per repo (govfresh-ui, then govfresh.github.io). Podcasts follow in batches.

## Accessibility checks (each pull request)

- axe-core with `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa` on a demo page and a podcast page, dropdown closed and open, light and dark: zero violations.
- Keyboard: Tab reaches the button, Enter and Space open and close it, the scrolling body can be focused and scrolled, focus is never hidden.
- Button target at least 24 by 24 px. Text contrast 4.5:1 in both themes.
- No sideways scroll at 320 px or 200% zoom. Nothing clipped with WCAG text spacing.
- High contrast mode shows the button border and focus ring.
- Headings stay in order on every layout that uses it.

## Risks

- Speech-to-text gets guest names and acronyms wrong. The skill lists every judgment-call fix so each one is checked by hand.
- Whisper does not know who is speaking. Speaker labels come from the cleanup step and need a read-through on every interview.
- Early episodes may have poor audio. Any section that can't be made out is marked `[inaudible]`, never guessed.

## Questions

1. Use local Whisper (`whisper-cpp`, built from source for Apple silicon) for the podcast audio? (recommendation: Yes)
2. Leave the 25 NotebookLM research audio overviews out for now? (recommendation: Yes)
3. Put the shared dropdown in govfresh-ui, not only in govfresh.github.io? (recommendation: Yes)
4. Add a "Download .txt" button under each transcript? (recommendation: No, keep it the same as ScanGov for now)
5. Keep transcripts out of site search? (recommendation: Yes)
