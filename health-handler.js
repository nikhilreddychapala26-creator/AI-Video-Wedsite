const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const fs = require("node:fs");
const path = require("node:path");
const run = promisify(execFile);

async function checkFfmpeg() {
    try {
        const { stdout } = await run("ffmpeg", ["-version"], { timeout: 5000, windowsHide: true });
        return { available: true, version: stdout.split("\n")[0] || "FFmpeg available" };
    } catch {
        return { available: false, message: "FFmpeg was not found on PATH." };
    }
}

async function checkFfprobe() {
    try {
        const { stdout } = await run("ffprobe", ["-version"], { timeout: 5000, windowsHide: true });
        return { available: true, version: stdout.split("\n")[0] || "FFprobe available" };
    } catch {
        return { available: false, message: "FFprobe was not found on PATH." };
    }
}

async function checkPiper() {
    let voices = {};
    try { voices = JSON.parse(process.env.PIPER_VOICES_JSON || "{}"); } catch { return { available: false, message: "PIPER_VOICES_JSON is not valid JSON." }; }
    const voiceEntries = Object.entries(voices).filter(([, model]) => typeof model === "string" && model);
    if (!voiceEntries.length) return { available: false, message: "No local Piper character voice models are configured." };
    try {
        await fs.promises.access(voiceEntries[0][1], fs.constants.R_OK);
        await run(process.env.PIPER_BINARY || "piper", ["--help"], { timeout: 5000, windowsHide: true });
        return { available: true, configuredCharacters: voiceEntries.map(([name]) => name) };
    } catch { return { available: false, message: "Piper executable or configured voice model is unavailable." }; }
}

async function checkLipSync() {
    const repository = process.env.WAV2LIP_REPO;
    const checkpoint = process.env.WAV2LIP_CHECKPOINT;
    if (!repository || !checkpoint) return { available: false, message: "WAV2LIP_REPO and WAV2LIP_CHECKPOINT are not configured." };
    try {
        await Promise.all([fs.promises.access(path.join(repository, "inference.py"), fs.constants.R_OK), fs.promises.access(checkpoint, fs.constants.R_OK)]);
        return { available: true, repositoryConfigured: true, checkpointConfigured: true };
    } catch { return { available: false, message: "Wav2Lip inference script or checkpoint is missing." }; }
}

async function checkOllama() {
    const base = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
    try {
        const response = await fetch(base + "/api/tags", { signal: AbortSignal.timeout(4000) });
        if (!response.ok) return { available: false, message: "Ollama returned HTTP " + response.status };
        const data = await response.json();
        return { available: true, models: (data.models || []).map(model => model.name) };
    } catch {
        return { available: false, message: "Ollama is not reachable at " + base };
    }
}

module.exports = async function handleHealth(req, res) {
    const [ffmpeg, ffprobe, ollama, piper, lipSync] = await Promise.all([checkFfmpeg(), checkFfprobe(), checkOllama(), checkPiper(), checkLipSync()]);
    res.json({
        status: ffmpeg.available && ffprobe.available && ollama.available ? "ready-for-local-story-and-render-tools" : "setup-required",
        capabilities: {
            storyGeneration: { available: ollama.available, ...ollama },
            characterTextToSpeech: piper,
            lipSync,
            mp4RenderingTool: { available: ffmpeg.available && ffprobe.available, ffmpeg, ffprobe }
        },
        note: "This checks local prerequisites. Piper TTS and Wav2Lip are available only when their local models and dependencies are configured; AI video clip generation is not connected."
    });
};
