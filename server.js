import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const port = readInteger(process.env.PORT, 3000, 1, 65535);
const maxImageBytes = readInteger(process.env.HF_MAX_IMAGE_BYTES, 5 * 1024 * 1024, 1, 25 * 1024 * 1024);
const imageEditTimeoutMs = readInteger(process.env.HF_SPACE_TIMEOUT_MS, 600000, 10000, 900000);
const imageEditSpaceUrl = "https://waitinghere-krea2t-revamped.hf.space";

function readInteger(value, fallback, minimum, maximum) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
}

function validateImageDataUrl(value, maximumBytes = maxImageBytes) {
    if (typeof value !== "string") return { error: "Select a PNG, JPG, JPEG, or WEBP image first." };

    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
    if (!match) return { error: "The image must be a valid PNG, JPG, JPEG, or WEBP data URL." };

    const mimeType = match[1].toLowerCase();
    const base64 = match[2];
    const image = Buffer.from(base64, "base64");
    if (!image.length || image.toString("base64") !== base64) {
        return { error: "The selected image could not be decoded. Please choose it again." };
    }
    if (image.length > maximumBytes) {
        return { error: `The image exceeds the ${formatMegabytes(maximumBytes)} size limit.` };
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

app.disable("x-powered-by");
app.use(express.json({ limit: `${Math.ceil(maxImageBytes * 4 / 3) + 64 * 1024}b` }));

function imageEditSpaceError(status) {
    if (status === 401 || status === 403) return "The image editing Space denied this request. Check that its public API is available.";
    if (status === 404) return "The image editing API endpoint was not found. Check the Hugging Face Space status.";
    if (status === 402) return "The image editing Space requires additional usage credits or its allowance has been reached.";
    if (status === 429) return "The image editing Space is busy or its usage limit was reached. Wait a little and try again.";
    if (status === 503) return "The image editing Space is starting or temporarily unavailable. Try again shortly.";
    if (status === 413) return "The image was too large for the Hugging Face Space to accept.";
    if (status === 400) return "The image editing Space rejected the image or prompt. Check them and try again.";
    return `The image editing Space returned HTTP ${status}. Try again later.`;
}

function parseSpaceEventStream(eventStream) {
    let lastResult = null;
    for (const block of eventStream.split(/\r?\n\r?\n/)) {
        const lines = block.split(/\r?\n/);
        const eventName = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
        const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
        if (!data || data === "null") continue;
        if (eventName === "error" || eventName === "exception") {
            throw new Error("The image editing Space could not process this request.");
        }
        try {
            const parsed = JSON.parse(data);
            if (parsed && typeof parsed === "object" && Array.isArray(parsed.images)) {
                lastResult = parsed;
            } else if (eventName === "complete" || eventName === "done") {
                lastResult = parsed;
            }
        } catch {
            if (eventName === "error" || eventName === "exception") {
                throw new Error("The image editing Space could not process this request.");
            }
        }
    }
    return lastResult;
}

app.post("/api/edit-image", async (request, response) => {
    const prompt = typeof request.body?.prompt === "string" ? request.body.prompt.trim() : "";
    if (!prompt) {
        response.status(400).json({ error: "Enter editing instructions before generating an image." });
        return;
    }
    if (prompt.length > 2000) {
        response.status(400).json({ error: "Keep editing instructions under 2,000 characters." });
        return;
    }

    const image = validateImageDataUrl(request.body?.imageDataUrl);
    if (image.error) {
        response.status(400).json({ error: image.error });
        return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), imageEditTimeoutMs);
    try {
        const submission = await fetch(`${imageEditSpaceUrl}/gradio_api/call/v2/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                payload: {
                    mode: "edit",
                    prompt,
                    edit_prompt: prompt,
                    primary_image: image.dataUrl,
                    second_image: null
                }
            }),
            signal: controller.signal
        });
        if (!submission.ok) {
            response.status(submission.status === 413 ? 413 : submission.status === 400 ? 400 : submission.status === 429 ? 429 : submission.status === 503 ? 503 : 502)
                .json({ error: imageEditSpaceError(submission.status) });
            return;
        }

        const submitted = await submission.json();
        const eventId = typeof submitted?.event_id === "string" ? submitted.event_id : "";
        if (!eventId) {
            response.status(502).json({ error: "The image editing Space returned an invalid job response." });
            return;
        }

        const events = await fetch(`${imageEditSpaceUrl}/gradio_api/call/generate/${encodeURIComponent(eventId)}`, {
            headers: { Accept: "text/event-stream" },
            signal: controller.signal
        });
        if (!events.ok) {
            response.status(events.status === 429 ? 429 : events.status === 503 ? 503 : 502)
                .json({ error: imageEditSpaceError(events.status) });
            return;
        }

        const result = parseSpaceEventStream(await events.text());
        const generatedImage = result?.images?.find((item) => typeof item === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(item));
        if (!generatedImage) {
            response.status(502).json({ error: "The image editing Space completed without returning an image." });
            return;
        }

        const generatedImageValidation = validateImageDataUrl(generatedImage, 25 * 1024 * 1024);
        if (generatedImageValidation.error) {
            response.status(502).json({ error: "The image editing Space returned an invalid image." });
            return;
        }
        response.json({ imageDataUrl: generatedImageValidation.dataUrl });
    } catch (error) {
        if (error?.name === "AbortError") {
            response.status(504).json({ error: "Image editing took too long. Try again with a smaller image." });
        } else if (error instanceof TypeError) {
            console.error("Image editing Space connection failed:", error?.code || error?.name || "network error");
            response.status(502).json({ error: "Could not connect to the Hugging Face image editing Space. Try again shortly." });
        } else if (error?.message === "The image editing Space could not process this request.") {
            response.status(502).json({ error: error.message });
        } else {
            console.error("Image editing Space request failed:", error?.status || error?.code || error?.name || "unknown error");
            response.status(502).json({ error: "The image editing request failed. Your original image and prompt are still available." });
        }
    } finally {
        clearTimeout(timeout);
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
    console.error("Local website server error:", error?.message || "unknown error");
    response.status(500).json({ error: "The local website server encountered an error." });
});

app.use(express.static(projectDirectory, { dotfiles: "ignore", index: "index.html" }));

app.listen(port, "127.0.0.1", () => {
    console.log(`AIproject local site and API: http://localhost:${port}`);
});
