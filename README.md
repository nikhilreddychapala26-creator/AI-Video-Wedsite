# AI Video Studio

A story-to-storyboard web app built with Express and a local Ollama model, with a local FFmpeg-based MP4 assembly endpoint.

## Current workflow

1. Enter a story and choose a visual style.
2. Generate story-specific character profiles with Ollama.
3. Edit the cast and add reference-image previews. Reference images are currently browser-local previews; they are not sent to a generation model.
4. Choose 9:16 or 16:9, 5/10/15/20-minute storyboard runtime, English/Telugu/bilingual dialogue instructions, and character voice direction.
5. Generate or continue a continuity-aware storyboard with scene pacing and dialogue/performance directions.
6. Upload up to 10 existing video clips, plus optional background music and SFX tracks, then request an MP4 assembly.
7. Optionally synthesize character dialogue with local Piper TTS when voice models are configured.\n8. Optionally run local Wav2Lip inference using an existing face video and a dialogue WAV.\n9. Upload generated WAV voice tracks with video clips, optional music and SFX for MP4 assembly.\n10. Check local prerequisites at `GET /api/health` for Ollama, Piper, Wav2Lip, FFmpeg and FFprobe.

## Run locally

Requirements:
- Node.js 22 or a current compatible LTS release
- Ollama running at `http://127.0.0.1:11434`
- A model available in Ollama (default: `llama3.2`)
- FFmpeg and FFprobe installed and available on PATH\n- Optional: Piper executable installed and local `.onnx` voice models downloaded\n- Optional: Wav2Lip repository, Python dependencies and checkpoint file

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

## Local character voice synthesis (optional)\n\nThe app exposes `POST /api/tts` for one character dialogue line. Set `PIPER_VOICES_JSON` to a JSON object mapping exact character names to local Piper model paths. Set `PIPER_BINARY` if the executable is not named `piper` on PATH. For example, configure separate local model paths for `Aru` and `Mother` in the server environment. The character card sends the name and dialogue to Piper and provides a WAV preview. This is local speech synthesis, not voice cloning. Check each downloaded voice model license before use.\n\n## Local lip-sync (optional)\n\nThe website exposes `POST /api/lipsync`. Configure `WAV2LIP_REPO` to the local Wav2Lip checkout, `WAV2LIP_CHECKPOINT` to its trained checkpoint file, and optionally `PYTHON_BINARY` to the Python executable. Upload a face video and the dialogue WAV. The endpoint invokes `inference.py` and saves the output MP4 under `renders/`. This is an adapter only: Wav2Lip, its Python dependencies and checkpoint weights must be installed locally, and the result has not been validated with this project real footage yet.\n\n## MP4 assembly

The website's Render MP4 panel posts to `POST /api/render`. Upload video files using the `clips` field, optional generated dialogue WAVs using `voices`, and optional audio files using `music` and `sfx`. The renderer normalizes clips to the selected 9:16 or 16:9 canvas, joins them in upload order, mixes optional looping audio tracks, and encodes H.264/AAC MP4 output. Clips without an audio stream receive a generated silent audio track so they can be concatenated with clips that contain audio.

Limits: 10 video clips, 10 voice tracks, one music track and one SFX track; 100 MB per uploaded file, 22 files per request. Rendering is performed on the machine running the Node server; keep the page open until it finishes. Generated files are stored in the ignored `renders/` directory and served from `/renders/<filename>`.

## Capability boundaries

This is an editing/assembly step for **existing uploaded clips**. It does not create video clips from text or images. The storyboard's face/wardrobe continuity instructions do not guarantee identical generated faces. Reference images are not yet passed to an image/video generation provider. Actual character-specific TTS voice generation and real lip-sync are not yet connected. Piper can synthesize configured character dialogue locally. Music/SFX tracks can be mixed during MP4 assembly, but the app does not yet generate those audio assets.

## Implemented in this branch

- Preserve the existing Express/Ollama story and character workflow.
- 9:16 and 16:9 storyboard and render targets.
- 5/10/15/20-minute storyboard runtime targets.
- English, Telugu, or bilingual dialogue instructions.
- Character voice direction and storyboard continuity prompts.
- Browser-side reference image preview.\n- Optional local Piper per-character dialogue synthesis and WAV preview, when voice models are configured.\n- Character voice WAV track mixing in the MP4 renderer.\n- Optional local Wav2Lip inference endpoint and website controls for a face video plus dialogue audio.
- Local Ollama/FFmpeg/FFprobe readiness endpoint.
- FFmpeg MP4 assembly for uploaded clips, with optional music/SFX mixing.
- Automated tests for story production settings and a GitHub Actions workflow for syntax checks and tests.

## Still requiring provider integration

- Text/image-to-video generation.
- Persistent reference-image storage and provider-side character conditioning.
- Character-specific TTS voice IDs and speech synthesis.
- Real lip-sync generation.
- Automated end-to-end tests using real video and audio fixtures.


## First local video-generation milestone

Open `http://localhost:3000/video-generation` or use the link in the main studio. Upload up to 12 scene images in story order, choose vertical 9:16 or widescreen 16:9, and render a draft MP4. The `POST /api/generate-video` endpoint uses FFmpeg `zoompan` to add gentle camera motion to still images and joins the scenes into one H.264 MP4.

This is a local **still-image-to-motion-video** renderer, not text-to-video or AI-generated character motion. It requires FFmpeg on PATH. The next milestones are automatic scene-image generation, per-scene duration/transition controls, audio alignment, and then evaluation of a true local image-to-video model against the laptop's hardware limits.
