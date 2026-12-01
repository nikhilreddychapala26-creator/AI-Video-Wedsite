require("dotenv").config();
const express = require("express");
const path = require("path");
const handleStory = require("./story-handler");
const handleCharacters = require("./characters-handler");
const handleHealth = require("./health-handler");
const handleRender = require("./render-handler");
const handleTts = require("./tts-handler");
const handleLipSync = require("./lipsync-handler");
const handleSceneVideo = require("./scene-video-handler");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

// Log API request start and completion without printing story text or personal content.
app.use((req, res, next) => {
    if (req.path.startsWith("/api/")) {
        const startedAt = Date.now();
        const details = req.path === "/api/story"
            ? ` continuation=${req.body?.continuation === true}, previousScenesChars=${typeof req.body?.previousScenes === "string" ? req.body.previousScenes.length : 0}`
            : "";
        console.log(`[API] ${req.method} ${req.path} started${details}`);
        res.on("finish", () => {
            console.log(`[API] ${req.method} ${req.path} finished status=${res.statusCode} durationMs=${Date.now() - startedAt}`);
        });
    }
    next();
});

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.post("/api/story", handleStory);
app.post("/api/characters", handleCharacters);
app.get("/api/health", handleHealth);
app.post("/api/render", handleRender);
app.post("/api/tts", handleTts);
app.post("/api/lipsync", handleLipSync);
app.post("/api/generate-video", handleSceneVideo);
app.get("/video-generation", (req, res) => res.sendFile(path.join(__dirname, "video-generation.html")));

if (require.main === module) {
    app.listen(PORT, () => console.log(`AI Video Studio server running at http://localhost:${PORT}`));
}
module.exports = app;
