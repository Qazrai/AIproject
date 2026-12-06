import "dotenv/config";
import express from "express";
import OpenAI from "openai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const port = readInteger(process.env.PORT, 3000, 1, 65535);
const baseURL = (process.env.UNSLOTH_BASE_URL || "http://127.0.0.1:8888/v1").trim();
const apiKey = (process.env.UNSLOTH_API_KEY || "").trim();
const model = (process.env.UNSLOTH_MODEL || "").trim();
const timeoutMs = readInteger(process.env.UNSLOTH_REQUEST_TIMEOUT_MS, 120000, 1000, 600000);
const maxImageBytes = readInteger(process.env.UNSLOTH_MAX_IMAGE_BYTES, 5 * 1024 * 1024, 1, 25 * 1024 * 1024);
const temperature = readNumber(process.env.UNSLOTH_TEMPERATURE, 0.6, 0, 2);
const topP = readNumber(process.env.UNSLOTH_TOP_P, 0.95, 0, 1);
const presencePenalty = readNumber(process.env.UNSLOTH_PRESENCE_PENALTY, 1.5, -2, 2);
const topK = readInteger(process.env.UNSLOTH_TOP_K, 20, 0, 1000);
const minP = readNumber(process.env.UNSLOTH_MIN_P, 0, 0, 1);
const repetitionPenalty = readNumber(process.env.UNSLOTH_REPETITION_PENALTY, 1, 0, 10);
const visionSupported = process.env.UNSLOTH_MODEL_SUPPORTS_VISION?.trim().toLowerCase() === "true";
const openai = apiKey ? new OpenAI({ baseURL, apiKey, timeout: timeoutMs, maxRetries: 0 }) : null;

function readInteger(value, fallback, minimum, maximum) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
}

function readNumber(value, fallback, minimum, maximum) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
}

function getMissingConfiguration() {
    const missing = [];
    if (!apiKey) missing.push("UNSLOTH_API_KEY");
    if (!model || model.startsWith("replace_with_")) missing.push("UNSLOTH_MODEL");
    return missing;
}

function validateImageDataUrl(value) {
    if (typeof value !== "string") return { error: "Select a PNG, JPG, JPEG, or WEBP image first." };

    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
    if (!match) return { error: "The image must be a valid PNG, JPG, JPEG, or WEBP data URL." };

    const mimeType = match[1].toLowerCase();
    const base64 = match[2];
    const image = Buffer.from(base64, "base64");
    if (!image.length || image.toString("base64") !== base64) {
        return { error: "The selected image could not be decoded. Please choose it again." };
    }
    if (image.length > maxImageBytes) {
        return { error: `The image exceeds the ${formatMegabytes(maxImageBytes)} size limit.` };
    }

    const isPng = mimeType === "image/png"
        && image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isJpeg = mimeType === "image/jpeg"
        && image.length >= 3
        && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
    const isWebp = mimeType === "image/webp"
        && image.subarray(0, 4).toString("ascii") === "RIFF"
        && image.subarray(8, 12).toString("ascii") === "WEBP";

    if (!isPng && !isJpeg && !isWebp) {
        return { error: "The image data does not match its declared file type." };
    }

    return { dataUrl: `data:${mimeType};base64,${base64}` };
}

function formatMegabytes(bytes) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function apiErrorMessage(error) {
    if (error?.status === 400 && /no model loaded/i.test(error.message || "")) {
        return "The model is available but not loaded. Load it in Unsloth Studio, or enable Model auto-switch under Settings > API, then try again.";
    }
    if (error?.status === 401 || error?.status === 403) {
        return "Unsloth rejected UNSLOTH_API_KEY. Check the key in your server .env file.";
    }
    if (error?.status === 404) {
        return `Unsloth could not find model "${model}". Check UNSLOTH_MODEL and the server's loaded models.`;
    }
    if (error?.status === 400) {
        return `Unsloth rejected the image request. Confirm that "${model}" supports vision and accepts the configured sampling parameters. Details: ${error.message}`;
    }
    if (error?.name === "APIConnectionTimeoutError" || error?.code === "ETIMEDOUT") {
        return "The Unsloth request timed out. Try a smaller image or increase UNSLOTH_REQUEST_TIMEOUT_MS.";
    }
    if (error?.name === "APIConnectionError") {
        return `Cannot connect to Unsloth at ${baseURL}. Make sure the local model server is running.`;
    }
    return "The Unsloth model request failed. Check the server log and model configuration.";
}

app.disable("x-powered-by");
app.use(express.json({ limit: `${Math.ceil(maxImageBytes * 4 / 3) + 64 * 1024}b` }));

app.get("/api/config", async (_request, response) => {
    const missing = getMissingConfiguration();
    if (missing.length) {
        response.status(503).json({ error: `Configure ${missing.join(" and ")} in your server .env file, then restart the backend.` });
        return;
    }

    try {
        const models = await openai.models.list();
        const modelAvailable = models.data.some((availableModel) => availableModel.id === model);
        response.json({ model, modelAvailable, visionSupported, maxImageBytes, timeoutMs });
    } catch (error) {
        response.status(502).json({ error: apiErrorMessage(error) });
    }
});

app.post("/api/analyze-image", async (request, response) => {
    const missing = getMissingConfiguration();
    if (missing.length) {
        response.status(503).json({ error: `Configure ${missing.join(" and ")} in your server .env file, then restart the backend.` });
        return;
    }
    if (!visionSupported) {
        response.status(503).json({ error: `Vision support is not confirmed for "${model}". Verify the model supports image inputs, then set UNSLOTH_MODEL_SUPPORTS_VISION=true in .env.` });
        return;
    }

    const prompt = typeof request.body?.prompt === "string" ? request.body.prompt.trim() : "";
    if (!prompt) {
        response.status(400).json({ error: "Enter a prompt describing what you want the AI to analyze." });
        return;
    }
    if (prompt.length > 10000) {
        response.status(400).json({ error: "Keep the prompt under 10,000 characters." });
        return;
    }

    const image = validateImageDataUrl(request.body?.imageDataUrl);
    if (image.error) {
        response.status(400).json({ error: image.error });
        return;
    }

    try {
        const completion = await openai.chat.completions.create({
            model,
            messages: [{
                role: "user",
                content: [
                    { type: "text", text: prompt },
                    { type: "image_url", image_url: { url: image.dataUrl } }
                ]
            }],
            temperature,
            top_p: topP,
            presence_penalty: presencePenalty,
            top_k: topK,
            min_p: minP,
            repetition_penalty: repetitionPenalty
        });

        const content = completion.choices?.[0]?.message?.content;
        const answer = typeof content === "string"
            ? content.trim()
            : Array.isArray(content)
                ? content.filter((block) => block?.type === "text" && typeof block.text === "string")
                    .map((block) => block.text.trim()).filter(Boolean).join("\n")
                : "";

        if (!answer) {
            response.status(502).json({ error: "Unsloth returned an empty response. Check the model's vision and chat-completions support." });
            return;
        }

        response.json({ response: answer });
    } catch (error) {
        console.error("Unsloth request failed:", error?.status || error?.code || error?.name || "unknown error");
        response.status(error?.status === 400 ? 400 : 502).json({ error: apiErrorMessage(error) });
    }
});

app.use((error, _request, response, _next) => {
    if (error?.type === "entity.too.large") {
        response.status(413).json({ error: `The request is too large. Maximum image size is ${formatMegabytes(maxImageBytes)}.` });
        return;
    }
    if (error instanceof SyntaxError && error.status === 400) {
        response.status(400).json({ error: "The request body must contain valid JSON." });
        return;
    }
    console.error("Local analyzer server error:", error?.message || "unknown error");
    response.status(500).json({ error: "The local analyzer server encountered an error." });
});

app.use(express.static(projectDirectory, { dotfiles: "ignore", index: "index.html" }));

app.listen(port, "127.0.0.1", () => {
    console.log(`AIproject local site and API: http://localhost:${port}`);
    if (getMissingConfiguration().length) {
        console.warn(`Missing configuration: ${getMissingConfiguration().join(", ")}. Copy .env.example to .env and update the values.`);
    }
});
