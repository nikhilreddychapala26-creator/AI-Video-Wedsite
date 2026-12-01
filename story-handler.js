const OLLAMA_BASE_URL = (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2";
const clampPercent = (value, fallback) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(100, Number(value))) : fallback;

module.exports = async function handleStory(req, res) {
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

    const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
    const allowedStyles = ["cinematic", "animation", "realistic", "documentary"];
    const requestedStyle = typeof req.body?.style === "string" ? req.body.style : "cinematic";
    const style = allowedStyles.includes(requestedStyle) ? requestedStyle : "cinematic";
    const requestedMix = req.body?.audioMix && typeof req.body.audioMix === "object" ? req.body.audioMix : {};
    const requestedProduction = req.body?.production && typeof req.body.production === "object" ? req.body.production : {};
    const aspectRatio = requestedProduction.aspectRatio === "16:9" ? "16:9" : "9:16";
    const durationMinutes = [5, 10, 15, 20].includes(Number(requestedProduction.durationMinutes)) ? Number(requestedProduction.durationMinutes) : 5;
    const dialogueLanguage = ["English", "Telugu", "English and Telugu"].includes(requestedProduction.dialogueLanguage) ? requestedProduction.dialogueLanguage : "English";
    const voiceStyle = typeof requestedProduction.voiceStyle === "string" ? requestedProduction.voiceStyle.slice(0, 120) : "Distinct consistent voices per character";
    const allowedAnimationModes = ["2D", "3D", "Mixed 2D + 3D"];
    const requestedAnimationMode = requestedProduction.animationMode;
    const animationMode = allowedAnimationModes.includes(requestedAnimationMode) ? requestedAnimationMode : "3D";
    const animationDirection = animationMode === "2D"
        ? "Create every scene as 2D animation: flat or hand-drawn illustrated characters and backgrounds, layered artwork, expressive 2D poses, and clear instructions for 2D motion. Do not describe 3D models or 3D rendering."
        : animationMode === "Mixed 2D + 3D"
            ? "Create a deliberate hybrid 2D + 3D animation: specify which elements are 2D (such as characters, effects or illustrated overlays) and which are 3D (such as environments, props or camera space) in every scene. Keep the chosen hybrid technique visually coherent."
            : "Create every scene as 3D animation: volumetric 3D characters, modeled environments and props, spatial camera movement, lighting and depth. Do not describe flat 2D-only artwork.";
    const productionBrief = `VIDEO PRODUCTION TARGETS (planning only; no video has been rendered):
- Animation format: ${animationMode}
- ${animationDirection}
- Aspect ratio: ${aspectRatio} (${aspectRatio === "9:16" ? "vertical Shorts/Reels" : "widescreen long-form"})
- Target runtime: ${durationMinutes} minutes
- Dialogue language: ${dialogueLanguage}
- Character voice direction: ${voiceStyle}
- Divide the storyboard into scenes paced to fit the target runtime; estimate each scene duration and ensure total scene time is approximately ${durationMinutes} minutes.
- Write spoken dialogue in the selected language(s). For English and Telugu, provide natural corresponding lines in both languages.
- Include explicit per-character dialogue labels and emotional/performance directions to support later voice assignment and lip-sync.`;

    const audioMix = {
        dialogue: clampPercent(requestedMix.dialogue, 100),
        narration: clampPercent(requestedMix.narration, 60),
        music: clampPercent(requestedMix.music, 18),
        sfx: clampPercent(requestedMix.sfx, 35)
    };

    if (!topic) return res.status(400).json({ error: "Please enter a story topic." });

    const continuation = req.body?.continuation === true && typeof req.body?.previousScenes === "string";
    const previousScenes = continuation ? req.body.previousScenes.trim() : "";

    const prompt = continuation ? `You are continuing an existing production storyboard. Do NOT repeat its character bible, schedule, or earlier scenes. ${productionBrief} Read the original story and canonical character profiles, then continue directly from the last scene shown below. Preserve the exact plot, character identities, outfits, props, timeline, and intended ending. Start with the next scene number and write the remaining scenes needed to reach a satisfying, faithful ending. If the previous output stopped mid-scene, finish that scene first. End with a clear FINAL SCENE and the continuity checklist.\n\nORIGINAL STORY AND CHARACTER PROFILES:\n${topic}\n\nPREVIOUS STORYBOARD (continuity reference; continue after its final complete point):\n${previousScenes}\n\nReturn only the continuation, with readable headings.` : `You are a professional animation film director, character-continuity supervisor, and storyboard artist.
Create a polished, production-ready scene plan in ${style} style.\n\n${productionBrief}

AUDIO MIX TARGETS (for the eventual editor; audio has not been rendered):
- Character dialogue: ${audioMix.dialogue}%
- Narration / voice-over: ${audioMix.narration}%
- Background music: ${audioMix.music}%
- Sound effects: ${audioMix.sfx}%
Keep dialogue intelligible and foremost; duck music beneath speech and use sound effects selectively.

STORY AND CHARACTER PROFILES:
${topic}

CHARACTER IDENTITY LOCK:
1. Treat supplied character profiles as canonical design sheets.
2. Keep each face, eye shape/color, nose, mouth, skin/fur tone, hairstyle/color, age appearance, body proportions and distinctive marks unchanged in every scene.
3. Never redesign characters or change species/defining traits.
4. Repeat a concise specific identity description for every visible character in each scene.
5. Choose any unspecified identity detail once and keep it fixed.

WARDROBE AND LOCATION CONTINUITY:
1. Change clothing only when story day, season, weather, activity or location justifies it.
2. Clothing changes must never alter face, hair, age, body or identity.
3. State the outfit for each story day/location and keep it consistent within continuous time periods.
4. Track props and objects, including when picked up, used, handed over or put away.
5. Keep geography, weather, time, lighting and screen direction coherent.

OUTPUT:
A. Character Continuity Bible: face, physical identity, hair, age appearance, proportions, signature details and default outfit for every important character.
B. Day / Location / Wardrobe Continuity Schedule, explaining justified outfit changes.
C. Scene-by-scene storyboard. Include as many scenes as the story needs. For every scene provide title, story day/elapsed time, location/time, weather/lighting, characters present, each character's identity and outfit, action/emotion, camera shot/angle/movement/framing, dialogue, narration, props/continuity notes and transition.
D. Final checklist for face consistency, wardrobe, props, locations and transitions.

Preserve the user's plot, names, relationships and intended ending. Do not invent unrelated characters. Make every scene suitable for an individual image/video prompt. Include reference-image instructions wherever supported. A written prompt guides consistency but cannot guarantee identical generated faces. Return readable headings, not raw JSON.`;

    try {
        const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(300000),
            body: JSON.stringify({
                model: OLLAMA_MODEL,
                stream: false,
                messages: [
                    { role: "system", content: "You create detailed, coherent film storyboards. Follow the requested structure exactly." },
                    { role: "user", content: prompt }
                ],
                options: { temperature: 0.7, num_predict: 4096, num_ctx: 8192 }
            })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            return res.status(502).json({ error: data.error || `Ollama returned HTTP ${response.status}. Check that Ollama is running and the model is installed.` });
        }
        const text = data.message?.content?.trim();
        if (!text) return res.status(502).json({ error: "Ollama returned an empty scene plan. Please try again." });
        return res.status(200).json({ story: text, model: OLLAMA_MODEL });
    } catch (error) {
        const unavailable = error.cause?.code === "ECONNREFUSED" || error.name === "TimeoutError" || error.name === "AbortError";
        return res.status(503).json({
            error: unavailable
                ? "Cannot reach Ollama. Open the Ollama app, make sure it is running at 127.0.0.1:11434, and confirm the selected model is downloaded."
                : `Ollama request failed: ${error.message}`
        });
    }
};
