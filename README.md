# GovFresh

Design / Technology / Democracy

* [Website](https://govfresh.com)
* [Subscribe](https://govfresh.com/subscribe/)
* [Collaborate](https://govfresh.com/collaborate/)
* [Connect](https://govfresh.com/connect/)
* [Project board](https://github.com/orgs/govfresh/projects/2/views/1)
* [Code of conduct](https://govfresh.com/conduct/)
* [License](https://govfresh.com/license/)

## Transcripts

Videos and podcast episodes show a "Transcript" dropdown under the player when a transcript file exists.

1. Get the raw text. For a YouTube video, download its captions from YouTube Studio (Subtitles, then Download .txt). For a podcast episode, run Whisper on the MP3 and save the text to `data/source/transcripts/raw/<key>.txt`, with an entry in `data/source/transcripts/manifest.json`.
2. Clean it up with the transcript-cleanup skill: light edits only, speaker labels for interviews, and `[inaudible]` where words can't be made out.
3. Save it as `_data/transcripts/<key>.yml`. The key is the YouTube video ID, or the podcast audio file name without `.mp3`. Each item is a paragraph: a quoted string for one speaker, or `speaker` and `text` for interviews.
4. Check the page: the dropdown opens, speaker names are right, and the page's JSON-LD has a `transcript` property.

Transcripts are kept out of site search.

## Maintainers

* [Luke Fretwell](https://github.com/lukefretwell)
