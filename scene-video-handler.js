const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { promisify } = require("node:util");
const { execFile } = require("node:child_process");
const multer = require("multer");
const run = promisify(execFile);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 30 * 1024 * 1024, files: 12 }
}).array("scenes", 12);

function safeDuration(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(2, Math.min(12, number)) : 4;
}

module.exports = function handleSceneVideo(req, res) {
    upload(req, res, async error => {
        if (error) return res.status(400).json({ error: error.message });
        const scenes = req.files || [];
        if (!scenes.length) return res.status(400).json({ error: "Upload at least one scene image." });
        if (scenes.some(file => !["image/png", "image/jpeg", "image/webp"].includes(file.mimetype))) {
            return res.status(400).json({ error: "Scene images must be PNG, JPG, or WebP files." });
        }

        const ratio = req.body?.aspectRatio === "16:9" ? "16:9" : "9:16";
        const width = ratio === "16:9" ? 1280 : 720;
        const height = ratio === "16:9" ? 720 : 1280;
        const secondsPerScene = safeDuration(req.body?.secondsPerScene);
        const fps = 24;
        const frames = Math.round(secondsPerScene * fps);
        const workDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ai-video-scenes-"));
        const outputDir = path.join(__dirname, "renders");
        const outputName = "story-scenes-" + Date.now() + ".mp4";
        const outputPath = path.join(outputDir, outputName);

        try {
            await fs.promises.mkdir(outputDir, { recursive: true });
            const args = ["-y"];
            const filters = [];
            const labels = [];
            for (let i = 0; i < scenes.length; i++) {
                const extension = scenes[i].mimetype === "image/png" ? ".png" : scenes[i].mimetype === "image/webp" ? ".webp" : ".jpg";
                const imagePath = path.join(workDir, "scene-" + i + extension);
                await fs.promises.writeFile(imagePath, scenes[i].buffer);
                args.push("-loop", "1", "-t", String(secondsPerScene), "-i", imagePath);
                const label = "scene" + i;
                // A gentle Ken Burns push-in creates motion from a still image; it is not AI-generated frame animation.
                filters.push("[" + i + ":v]scale=" + width + ":" + height + ":force_original_aspect_ratio=increase,crop=" + width + ":" + height + ",zoompan=z='min(zoom+0.0008,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=" + frames + ":s=" + width + "x" + height + ":fps=" + fps + ",setsar=1,format=yuv420p[" + label + "]");
                labels.push("[" + label + "]");
            }
            filters.push(labels.join("") + "concat=n=" + scenes.length + ":v=1:a=0[outv]");
            args.push("-filter_complex", filters.join(";"), "-map", "[outv]", "-an",
                "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24",
                "-r", String(fps), "-pix_fmt", "yuv420p", "-movflags", "+faststart", outputPath);
            await run("ffmpeg", args, { timeout: 20 * 60 * 1000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
            return res.json({
                ok: true,
                file: "/renders/" + outputName,
                scenesRendered: scenes.length,
                secondsPerScene,
                totalSeconds: scenes.length * secondsPerScene,
                aspectRatio: ratio,
                resolution: width + "x" + height,
                motion: "Ken Burns pan/zoom on each still image",
                note: "This creates a motion-video draft from still images. It does not generate new AI animation frames."
            });
        } catch (failure) {
            await fs.promises.rm(outputPath, { force: true }).catch(() => {});
            const missing = failure.code === "ENOENT";
            return res.status(missing ? 503 : 500).json({
                error: missing ? "FFmpeg was not found. Install FFmpeg and add it to PATH." : "Scene video rendering failed: " + (failure.stderr || failure.message).slice(-1500)
            });
        } finally {
            await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
        }
    });
};
