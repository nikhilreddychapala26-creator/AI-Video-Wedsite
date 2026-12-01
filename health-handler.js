const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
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
        return { available: true, version: stdout.split("\\n")[0] || "FFprobe available" };
    } catch {
        return { available: false, message: "FFprobe was not found on PATH." };
    }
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
    const [ffmpeg, ffprobe, ollama] = await Promise.all([checkFfmpeg(), checkFfprobe(), checkOllama()]);
    res.json({
        status: ffmpeg.available && ffprobe.available && ollama.available ? "ready-for-local-story-and-render-tools" : "setup-required",
        capabilities: {
            storyGeneration: { available: ollama.available, ...ollama },
            mp4RenderingTool: { available: ffmpeg.available && ffprobe.available, ffmpeg, ffprobe }
        },
        note: "This checks local prerequisites only. It does not generate video, synthesize voices, or perform lip-sync."
    });
};
