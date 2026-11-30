const OLLAMA_BASE_URL = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2";

module.exports = async function handleCharacters(req, res) {
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
    const story = typeof req.body?.story === "string" ? req.body.story.trim() : "";
    if (!story) return res.status(400).json({ error: "Enter a story before creating characters." });

    const prompt = `Read the story and identify its important characters. Do not insert preset characters or invent characters unrelated to the plot. For each character create a distinctive detailed visual design for a high-quality 3D animated film.
Return ONLY valid JSON in this exact shape:
{"characters":[{"name":"...","role":"...","age":"...","appearance":"...","clothing":"...","personality":"..."}]}
Include 1 to 12 characters. Preserve names and story facts. Make designs visually distinct. Story:
${story}`;

    try {
        const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(120000),
            body: JSON.stringify({
                model: OLLAMA_MODEL,
                stream: false,
                format: "json",
                messages: [
                    { role: "system", content: "You identify story characters and return only valid JSON matching the requested schema." },
                    { role: "user", content: prompt }
                ],
                options: { temperature: 0.3 }
            })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            return res.status(502).json({ error: data.error || `Ollama returned HTTP ${response.status}. Check that Ollama is running and the model is installed.` });
        }
        const raw = data.message?.content?.trim() || "";
        let parsed;
        try { parsed = JSON.parse(raw); }
        catch { return res.status(502).json({ error: "Ollama returned invalid character JSON. Please try again." }); }
        const characters = Array.isArray(parsed.characters) ? parsed.characters.slice(0, 12) : [];
        if (!characters.length) return res.status(502).json({ error: "No characters were found in this story." });
        return res.status(200).json({ characters, model: OLLAMA_MODEL });
    } catch (error) {
        const unavailable = error.cause?.code === "ECONNREFUSED" || error.name === "TimeoutError" || error.name === "AbortError";
        return res.status(503).json({
            error: unavailable
                ? "Cannot reach Ollama. Open the Ollama app, make sure it is running at 127.0.0.1:11434, and confirm the selected model is downloaded."
                : `Ollama request failed: ${error.message}`
        });
    }
};
