const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { promisify } = require("node:util");
const { execFile } = require("node:child_process");
const multer = require("multer");
const run = promisify(execFile);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 100 * 1024 * 1024, files: 12 }
}).fields([
    { name: "clips", maxCount: 10 },
    { name: "music", maxCount: 1 },
    { name: "sfx", maxCount: 1 }
]);

function safeNumber(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
}

module.exports = function handleRender(req, res) {
    upload(req, res, async (uploadError) => {
        if (uploadError) return res.status(400).json({ error: uploadError.message });
        const clips = req.files?.clips || [];
        const music = req.files?.music?.[0];
        const sfx = req.files?.sfx?.[0];
        if (!clips.length) return res.status(400).json({ error: "Upload at least one video clip in the clips field." });
        if (clips.some(file => !file.mimetype.startsWith("video/"))) {
            return res.status(400).json({ error: "Every clips upload must be a video file." });
        }
        if (music && !music.mimetype.startsWith("audio/")) return res.status(400).json({ error: "Music must be an audio file." });
        if (sfx && !sfx.mimetype.startsWith("audio/")) return res.status(400).json({ error: "SFX must be an audio file." });

        const ratio = req.body?.aspectRatio === "16:9" ? "16:9" : "9:16";
        const width = ratio === "16:9" ? 1920 : 1080;
        const height = ratio === "16:9" ? 1080 : 1920;
        const dialogueVolume = safeNumber(req.body?.dialogueVolume, 100) / 100;
        const musicVolume = safeNumber(req.body?.musicVolume, 18) / 100;
        const sfxVolume = safeNumber(req.body?.sfxVolume, 35) / 100;
        const workDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ai-video-render-"));
        const outputDir = path.join(__dirname, "renders");
        const outputName = "video-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ".mp4";
        const outputPath = path.join(outputDir, outputName);

        try {
            await fs.promises.mkdir(outputDir, { recursive: true });
            const args = ["-y"];
            for (let i = 0; i < clips.length; i++) {
                const filePath = path.join(workDir, "clip-" + i + path.extname(clips[i].originalname || ".mp4"));
                await fs.promises.writeFile(filePath, clips[i].buffer);
                args.push("-i", filePath);
            }
            let musicIndex = -1, sfxIndex = -1, inputIndex = clips.length;
            if (music) {
                const p = path.join(workDir, "music" + path.extname(music.originalname || ".mp3"));
                await fs.promises.writeFile(p, music.buffer);
                musicIndex = inputIndex++;
                args.push("-stream_loop", "-1", "-i", p);
            }
            if (sfx) {
                const p = path.join(workDir, "sfx" + path.extname(sfx.originalname || ".mp3"));
                await fs.promises.writeFile(p, sfx.buffer);
                sfxIndex = inputIndex++;
                args.push("-stream_loop", "-1", "-i", p);
            }

            const filters = [];
            for (let i = 0; i < clips.length; i++) {
                filters.push(`[${i}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}]`);
                filters.push(`[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${dialogueVolume}[a${i}]`);
            }
            const concatInputs = clips.map((_, i) => `[v${i}][a${i}]`).join("");
            filters.push(`${concatInputs}concat=n=${clips.length}:v=1:a=1[basev][basea]`);
            let audioLabel = "basea";
            const mixInputs = ["[basea]"];
            if (musicIndex >= 0) {
                filters.push(`[${musicIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${musicVolume}[music]`);
                mixInputs.push("[music]");
            }
            if (sfxIndex >= 0) {
                filters.push(`[${sfxIndex}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${sfxVolume}[effects]`);
                mixInputs.push("[effects]");
            }
            if (mixInputs.length > 1) {
                filters.push(`${mixInputs.join("")}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=2,alimiter=limit=0.95[mixed]`);
                audioLabel = "mixed";
            }

            args.push("-filter_complex", filters.join(";"), "-map", "[basev]", "-map", `[${audioLabel}]`,
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
                "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", outputPath);
            await run("ffmpeg", args, { timeout: 15 * 60 * 1000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
            return res.status(200).json({
                ok: true,
                file: "/renders/" + outputName,
                aspectRatio: ratio,
                resolution: width + "x" + height,
                clipsCombined: clips.length,
                musicMixed: Boolean(music),
                sfxMixed: Boolean(sfx)
            });
        } catch (error) {
            await fs.promises.rm(outputPath, { force: true }).catch(() => {});
            const missing = error.code === "ENOENT";
            return res.status(missing ? 503 : 500).json({
                error: missing ? "FFmpeg is not installed or is not available on PATH." : "MP4 rendering failed: " + (error.stderr || error.message).slice(-1800)
            });
        } finally {
            await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
        }
    });
};
