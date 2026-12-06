import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { loadEnvFile } from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";

try {
    loadEnvFile();
} catch (error) {
    if (error.code !== "ENOENT") throw error;
}

const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const configuredPort = Number.parseInt(process.env.PORT, 10);
const port = Number.isInteger(configuredPort) && configuredPort > 0 && configuredPort <= 65535
    ? configuredPort
    : 3000;
const maxImageBytes = readInteger(process.env.HF_MAX_IMAGE_BYTES, 5 * 1024 * 1024, 1, 25 * 1024 * 1024);
const imageEditTimeoutMs = readInteger(process.env.HF_SPACE_TIMEOUT_MS, 600000, 10000, 900000);
const huggingFaceToken = process.env.HF_TOKEN?.trim() || process.env.HUGGINGFACE_TOKEN?.trim() || "";
const imageEditSpaceUrl = "https://waitinghere-krea2t-revamped.hf.space";
const contentTypes = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".webp": "image/webp"
};

function readInteger(value, fallback, minimum, maximum) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : fallback;
}

function sendJson(response, status, body) {
    const data = Buffer.from(JSON.stringify(body));
    response.writeHead(status, {
        "Cache-Control": "no-store",
        "Content-Length": data.length,
        "Content-Type": "application/json; charset=utf-8"
    });
    response.end(data);
}

async function readJsonBody(request, maximumBytes) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > maximumBytes) throw Object.assign(new Error("The request body is too large."), { status: 413 });
        chunks.push(chunk);
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
        throw Object.assign(new Error("The request body must contain valid JSON."), { status: 400 });
    }
}

function validateImageDataUrl(value, maximumBytes = maxImageBytes) {
    if (typeof value !== "string") return { error: "Select a PNG, JPG, JPEG, or WEBP image first." };
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
    if (!match) return { error: "The image must be a PNG, JPG, JPEG, or WEBP data URL." };

    const mimeType = match[1].toLowerCase();
    const base64 = match[2];
    const image = Buffer.from(base64, "base64");
    if (!image.length || image.toString("base64") !== base64) {
        return { error: "The selected image could not be decoded. Choose it again." };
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
    if (!isPng && !isJpeg && !isWebp) return { error: "The image data does not match its file type." };

    return { dataUrl: `data:${mimeType};base64,${base64}` };
}

function formatMegabytes(bytes) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function upstreamStatusMessage(status) {
    if (status === 401 || status === 403) return "Hugging Face rejected HF_TOKEN. Check that it is active and has read access to this Space.";
    if (status === 404) return "The Hugging Face image-editing endpoint was not found. Check the Space API configuration.";
    if (status === 402) return "The Space requires additional usage credits or has reached its allowance.";
    if (status === 429) return "The Space is busy or its usage limit was reached. Wait and try again.";
    if (status === 503) return "The Space is starting or temporarily unavailable. Try again shortly.";
    if (status === 413) return "The image is too large for the Hugging Face Space to accept.";
    if (status === 400) return "The Space rejected the image or prompt. Check them and try again.";
    return `The Hugging Face Space returned HTTP ${status}. Try again later.`;
}

function parseSpaceEventStream(eventStream) {
    let result = null;
    for (const block of eventStream.split(/\r?\n\r?\n/)) {
        const lines = block.split(/\r?\n/);
        const eventName = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
        const data = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
        if (!data || data === "null") continue;
        if (eventName === "error" || eventName === "exception") {
            let detail = "";
            try {
                const parsed = JSON.parse(data);
                detail = typeof parsed === "string" ? parsed : parsed?.error || parsed?.detail || "";
            } catch {
                detail = data;
            }
            const safeDetail = typeof detail === "string"
                ? detail.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, 220)
                : "";
            if (/401|403|unauthori[sz]ed|forbidden|token/i.test(safeDetail)) {
                throw new Error("Hugging Face rejected HF_TOKEN. Check that it is active and has read access to this Space.");
            }
            throw new Error(safeDetail
                ? `The Space could not process this request: ${safeDetail}`
                : "The Space reported a processing failure. Check its runtime logs for the detailed error.");
        }
        try {
            const parsed = JSON.parse(data);
            const output = (Array.isArray(parsed) ? parsed : [parsed])
                .find((item) => item && typeof item === "object" && Array.isArray(item.images));
            if (output) result = output;
            else if (eventName === "complete" || eventName === "done") result = parsed;
        } catch {
            if (eventName === "error" || eventName === "exception") {
                throw new Error("The Space reported a processing failure. Check its runtime logs for the detailed error.");
            }
        }
    }
    return result;
}

async function handleImageEdit(request, response) {
    if (request.method !== "POST") {
        response.writeHead(405, { Allow: "POST", "Content-Type": "application/json; charset=utf-8" });
        response.end(JSON.stringify({ error: "Use POST to submit an image edit." }));
        return;
    }
    if (!huggingFaceToken) {
        sendJson(response, 503, { error: "HF_TOKEN is not configured. Add your Hugging Face token to the ignored .env file and restart the local server." });
        return;
    }

    let body;
    try {
        body = await readJsonBody(request, Math.ceil(maxImageBytes * 4 / 3) + 128 * 1024);
    } catch (error) {
        sendJson(response, error.status || 400, { error: error.message });
        return;
    }

    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
        sendJson(response, 400, { error: "Enter editing instructions before generating an image." });
        return;
    }
    if (prompt.length > 2000) {
        sendJson(response, 400, { error: "Keep editing instructions under 2,000 characters." });
        return;
    }
    const image = validateImageDataUrl(body?.imageDataUrl);
    if (image.error) {
        sendJson(response, 400, { error: image.error });
        return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), imageEditTimeoutMs);
    try {
        const submission = await fetch(`${imageEditSpaceUrl}/gradio_api/call/v2/generate`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${huggingFaceToken}`,
                "Content-Type": "application/json"
            },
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
            sendJson(response, submission.status === 413 || submission.status === 400 ? submission.status : 502, {
                error: upstreamStatusMessage(submission.status)
            });
            return;
        }

        const submitted = await submission.json();
        const eventId = typeof submitted?.event_id === "string" ? submitted.event_id : "";
        if (!eventId) {
            sendJson(response, 502, { error: "The Hugging Face Space returned an invalid job response." });
            return;
        }

        const events = await fetch(`${imageEditSpaceUrl}/gradio_api/call/generate/${encodeURIComponent(eventId)}`, {
            headers: {
                Accept: "text/event-stream",
                Authorization: `Bearer ${huggingFaceToken}`
            },
            signal: controller.signal
        });
        if (!events.ok) {
            sendJson(response, 502, { error: upstreamStatusMessage(events.status) });
            return;
        }

        const spaceResult = parseSpaceEventStream(await events.text());
        const generatedImage = spaceResult?.images?.find((item) => typeof item === "string" && /^data:image\/(?:png|jpeg|webp);base64,/i.test(item));
        if (!generatedImage) {
            sendJson(response, 502, { error: "The Hugging Face Space completed without returning an image." });
            return;
        }
        const validatedResult = validateImageDataUrl(generatedImage, 25 * 1024 * 1024);
        if (validatedResult.error) {
            sendJson(response, 502, { error: "The Hugging Face Space returned an invalid image." });
            return;
        }
        sendJson(response, 200, { imageDataUrl: validatedResult.dataUrl });
    } catch (error) {
        if (error?.name === "AbortError") {
            sendJson(response, 504, { error: "Image editing timed out. Keep your image and prompt, then try again." });
        } else if (error instanceof TypeError) {
            console.error("Hugging Face connection failed:", error?.code || error?.name || "network error");
            sendJson(response, 502, { error: "Could not connect to the Hugging Face Space. Check your connection and try again." });
        } else {
            console.error("Hugging Face image edit failed:", error?.name || "unknown error");
            sendJson(response, 502, { error: error.message || "The image edit failed. Try again." });
        }
    } finally {
        clearTimeout(timeout);
    }
}

function serveStaticFile(request, response, pathname) {
    if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
        response.end("Method Not Allowed");
        return;
    }
    if (pathname.split(/[\\/]+/).some((part) => part.startsWith("."))) {
        response.writeHead(404);
        response.end("Not Found");
        return;
    }

    const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
    const filePath = path.resolve(projectDirectory, relativePath);
    if (filePath !== projectDirectory && !filePath.startsWith(`${projectDirectory}${path.sep}`)) {
        response.writeHead(404);
        response.end("Not Found");
        return;
    }

    let fileStat;
    try {
        fileStat = statSync(filePath);
        if (!fileStat.isFile()) throw new Error("Not a file");
    } catch {
        response.writeHead(404);
        response.end("Not Found");
        return;
    }

    response.writeHead(200, {
        "Cache-Control": "no-cache",
        "Content-Length": fileStat.size,
        "Content-Type": contentTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream"
    });
    if (request.method === "HEAD") response.end();
    else createReadStream(filePath).pipe(response);
}

const server = createServer((request, response) => {
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
        response.writeHead(400);
        response.end("Bad Request");
        return;
    }

    if (pathname === "/api/edit-image") {
        void handleImageEdit(request, response);
        return;
    }
    serveStaticFile(request, response, pathname);
});

server.listen(port, "127.0.0.1", () => {
    console.log(`AIproject local site: http://localhost:${port}`);
});
