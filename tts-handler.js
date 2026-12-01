const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

function loadVoices() {
    try { return JSON.parse(process.env.PIPER_VOICES_JSON || "{}"); }
    catch { return {}; }
}

module.exports = async function handleTts(req, res) {
    const character = typeof req.body?.character === "string" ? req.body.character.trim() : "";
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!character || !text) return res.status(400).json({ error: "Character name and dialogue text are required." });
    if (text.length > 5000) return res.status(400).json({ error: "Dialogue is limited to 5,000 characters per request." });
    const voices = loadVoices();
    const modelPath = voices[character];
    if (typeof modelPath !== "string" || !modelPath) {
        return res.status(503).json({ error: "No Piper voice model is configured for this character. Configure PIPER_VOICES_JSON on the server." });
    }
    const binary = process.env.PIPER_BINARY || "piper";
    try { await fs.promises.access(modelPath, fs.constants.R_OK); }
    catch { return res.status(503).json({ error: "The configured Piper model file cannot be read on the server." }); }
    const outputDir = path.join(__dirname, "renders");
    await fs.promises.mkdir(outputDir, { recursive: true });
    const safeCharacter = character.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 32) || "character";
    const filename = "voice-" + safeCharacter + "-" + Date.now() + ".wav";
    const outputPath = path.join(outputDir, filename);
    const child = spawn(binary, ["--model", modelPath, "--output_file", outputPath], { stdio: ["pipe", "ignore", "pipe"], windowsHide: true });
    let stderr = "";
    child.stderr.on("data", chunk => { stderr = (stderr + chunk.toString()).slice(-3000); });
    const timeout = setTimeout(() => child.kill("SIGKILL"), 120000);
    child.on("error", async error => {
        clearTimeout(timeout);
        await fs.promises.rm(outputPath, { force: true }).catch(() => {});
        if (!res.headersSent) res.status(503).json({ error: error.code === "ENOENT" ? "Piper executable was not found. Install Piper and configure PIPER_BINARY." : error.message });
    });
    child.on("close", async (code, signal) => {
        clearTimeout(timeout);
        if (res.headersSent) return;
        if (code !== 0) {
            await fs.promises.rm(outputPath, { force: true }).catch(() => {});
            return res.status(500).json({ error: signal ? "Piper synthesis timed out." : "Piper synthesis failed: " + (stderr || "unknown error") });
        }
        return res.json({ ok: true, character, audio: "/renders/" + filename, format: "wav" });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(text + "\n");
};
