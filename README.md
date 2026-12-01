# AI Video Studio

A story-to-storyboard web app built with Express and a local Ollama model.

## Current workflow

1. Enter a story and choose a visual style.
2. Generate story-specific character profiles with Ollama.
3. Edit the cast and add reference-image previews (currently browser-local previews only).
4. Choose a target aspect ratio (9:16 or 16:9), runtime (5, 10, 15, or 20 minutes), dialogue language (English, Telugu, or both), and voice direction.
5. Generate or continue a continuity-aware storyboard. The production settings are included in the prompt, along with scene pacing and dialogue/lip-sync preparation notes.
6. Adjust dialogue, narration, music, and SFX mix targets. These are planning values, not yet a rendered audio mix.
7. Check local prerequisites at `GET /api/health`. The endpoint reports whether Ollama and FFmpeg are reachable/installed.

## Run locally

Requirements:
- Node.js (a current LTS release)
- Ollama running at `http://127.0.0.1:11434`
- A model available in Ollama (default: `llama3.2`)
- FFmpeg on PATH for future local MP4 rendering

Install and start:

```bash
npm install
ollama pull llama3.2
npm start
```

Open `http://localhost:3000`.

Optional environment variables:
- `PORT` — server port (default `3000`)
- `OLLAMA_BASE_URL` — Ollama URL (default `http://127.0.0.1:11434`)
- `OLLAMA_MODEL` — model name (default `llama3.2`)

## Important capability boundaries

This branch adds production settings and storyboard instructions, not a complete video renderer. It does **not** yet generate video clips, synthesize character voices, enforce generated-image identity, perform real lip-sync, mix audio files, or export a finished MP4. Those require selecting and connecting image/video, TTS, lip-sync and rendering providers. The reference-image upload currently previews the image in the browser and does not upload it to a generation provider.

## Implemented in this branch

- Preserve the existing Express/Ollama story and character workflow.
- 9:16 and 16:9 output targets.
- 5/10/15/20-minute storyboard runtime targets.
- English, Telugu, or bilingual dialogue instructions.
- Per-character voice direction and dialogue labels in storyboard prompts.
- Existing character continuity bible and wardrobe/prop continuity prompts.
- Existing audio mix target controls.
- Local Ollama and FFmpeg readiness diagnostic endpoint.

## Not yet implemented

- Provider-backed image/video generation.
- Persistent reference-image storage and provider-side character conditioning.
- Actual TTS voice generation and stable per-character voice IDs.
- Real audio mixing/ducking and sound-effect rendering.
- Lip-sync generation.
- FFmpeg assembly/export pipeline and end-to-end MP4 tests.
