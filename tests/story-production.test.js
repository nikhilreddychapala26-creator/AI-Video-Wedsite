const test = require("node:test");
const assert = require("node:assert/strict");
const handleStory = require("../story-handler");\nconst handleTts = require("../tts-handler");
function responseRecorder() { return { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } }; }
test("rejects an empty story", async () => {
 const res = responseRecorder();
 await handleStory({ method: "POST", body: { topic: " " } }, res);
 assert.equal(res.statusCode, 400);
});
test("includes production settings in the Ollama prompt", async (t) => {
 const originalFetch = global.fetch;
 let sent;
 global.fetch = async (_url, options) => { sent = JSON.parse(options.body); return { ok: true, status: 200, json: async () => ({ message: { content: "Scene plan" } }) }; };
 t.after(() => { global.fetch = originalFetch; });
 const res = responseRecorder();
 await handleStory({ method: "POST", body: { topic: "A story", production: { aspectRatio: "16:9", durationMinutes: 15, dialogueLanguage: "English and Telugu", voiceStyle: "Distinct consistent voices" } } }, res);
 assert.equal(res.statusCode, 200);
 const prompt = sent.messages[1].content;
 assert.match(prompt, /16:9/);
 assert.match(prompt, /15 minutes/);
 assert.match(prompt, /English and Telugu/);
 assert.match(prompt, /Distinct consistent voices/);
 assert.match(prompt, /lip-sync/i);
});
test("clamps invalid format and duration to safe defaults", async (t) => {
 const originalFetch = global.fetch;
 let sent;
 global.fetch = async (_url, options) => { sent = JSON.parse(options.body); return { ok: true, status: 200, json: async () => ({ message: { content: "Scene plan" } }) }; };
 t.after(() => { global.fetch = originalFetch; });
 const res = responseRecorder();
 await handleStory({ method: "POST", body: { topic: "A story", production: { aspectRatio: "4:3", durationMinutes: 999, dialogueLanguage: "unknown" } } }, res);
 const prompt = sent.messages[1].content;
 assert.match(prompt, /9:16/);
 assert.match(prompt, /5 minutes/);
 assert.match(prompt, /Dialogue language: English/);
});
\ntest("rejects TTS requests without a character and dialogue", async () => {\n const res = responseRecorder();\n await handleTts({ body: { character: "", text: "" } }, res);\n assert.equal(res.statusCode, 400);\n assert.match(res.body.error, /required/i);\n});\n