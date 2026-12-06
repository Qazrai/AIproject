import { auth, db, storage, ensurePostsCollection } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { collection, collectionGroup, doc, getDoc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getDownloadURL, ref, uploadBytesResumable } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";

const profileTrigger = document.querySelector("#profile-trigger");
const profileMenu = document.querySelector("#profile-menu");
const signOutButton = document.querySelector("#sign-out");
const profileUsername = document.querySelector("#profile-username");
const profilePicture = document.querySelector("#profile-picture");
const sessionLoading = document.querySelector("#session-loading");
const notice = document.querySelector("#site-notice");
const postForm = document.querySelector("#post-form");
const imageInput = document.querySelector("#post-image");
const uploadDropzone = document.querySelector("#upload-dropzone");
const imagePreviewPanel = document.querySelector("#image-preview-panel");
const imagePreview = document.querySelector("#image-preview");
const selectedFileName = document.querySelector("#selected-file-name");
const postFeedback = document.querySelector("#post-feedback");
const captionInput = document.querySelector("#post-caption");
const captionCount = document.querySelector("#caption-count");
const postFeed = document.querySelector("#post-feed");
const feedCount = document.querySelector("#feed-count");
const feedLoading = document.querySelector("#feed-loading");
const feedEmpty = document.querySelector("#feed-empty");
const feedError = document.querySelector("#feed-error");
const uploadButton = postForm.querySelector("[type=submit]");
const uploadButtonLabel = document.querySelector("#upload-button-label");
const uploadProgress = document.querySelector("#upload-progress");
const uploadProgressText = document.querySelector("#upload-progress-text");
const uploadProgressPercent = document.querySelector("#upload-progress-percent");
const uploadProgressBar = document.querySelector("#upload-progress-bar");
const kreaImageInput = document.querySelector("#krea-image-input");
const kreaUpload = document.querySelector("#krea-upload");
const kreaImageActions = document.querySelector("#krea-image-actions");
const kreaFileName = document.querySelector("#krea-file-name");
const kreaImageReplaceButton = document.querySelector("#krea-image-replace");
const kreaImageRemoveButton = document.querySelector("#krea-image-remove");
const kreaEditPrompt = document.querySelector("#krea-edit-prompt");
const kreaGenerateButton = document.querySelector("#krea-generate");
const kreaResetButton = document.querySelector("#krea-reset");
const kreaDownloadButton = document.querySelector("#krea-download");
const kreaLoading = document.querySelector("#krea-loading");
const kreaStatus = document.querySelector("#krea-status");
const kreaComparison = document.querySelector("#krea-comparison");
const kreaOriginalPreview = document.querySelector("#krea-original-preview");
const kreaEditedPreview = document.querySelector("#krea-edited-preview");
const kreaResultPlaceholder = document.querySelector("#krea-result-placeholder");
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES_BY_EXTENSION = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp"
};
let previewUrl = null;
let kreaSelectedFile = null;
let kreaPreviewUrl = null;
let kreaEditedDataUrl = null;
let isGeneratingKreaImage = false;
let noticeTimer;
let currentUsername = "Community Member";
let currentProfilePicture = profilePicture.src;
let currentUser = null;
let isUploading = false;
let profileReady = false;
let uploadedImageUrlForRetry = null;
let postDocumentForRetry = null;
let postSaveAttempted = false;
let unsubscribePosts = null;
let activeUserId = null;
const renderedPosts = new Map();

onAuthStateChanged(auth, (user) => {
    if (!user) {
        currentUser = null;
        profileReady = false;
        uploadButton.disabled = true;
        activeUserId = null;
        unsubscribePosts?.();
        unsubscribePosts = null;
        window.location.replace("login.html");
        return;
    }

    if (activeUserId === user.uid) return;
    activeUserId = user.uid;
    currentUser = user;
    profileReady = false;
    uploadButton.disabled = true;
    signOutButton.disabled = false;
    currentUsername = user.displayName?.trim().slice(0, 80) || user.email?.split("@")[0] || "Community Member";
    currentProfilePicture = getSafeProfilePicture(user.photoURL);
    profileUsername.textContent = currentUsername;
    profilePicture.src = currentProfilePicture;
    document.body.classList.remove("auth-pending");
    sessionLoading.hidden = true;
    listenForPosts();

    loadUserProfile(user);
});

async function loadUserProfile(user) {
    try {
        const profileSnapshot = await getDoc(doc(db, "users", user.uid));
        if (auth.currentUser?.uid !== user.uid) return;

        const profile = profileSnapshot.exists() ? profileSnapshot.data() : {};
        currentUsername = typeof profile.username === "string" && profile.username.trim()
            ? profile.username.trim().slice(0, 80)
            : user.displayName?.trim().slice(0, 80) || user.email?.split("@")[0] || "Community Member";
        currentProfilePicture = getSafeProfilePicture(profile.profilePicture || user.photoURL);
        profileUsername.textContent = currentUsername;
        profilePicture.src = currentProfilePicture;
        profilePicture.alt = `Profile picture for ${currentUsername}`;
        profilePicture.onerror = () => {
            profilePicture.onerror = null;
            profilePicture.src = "https://i.pravatar.cc/96?img=12";
        };

        // Backfill old or incomplete user records once so post rules can verify
        // author fields against this user's own canonical profile document.
        const hasProfilePicture = typeof profile.profilePicture === "string" && profile.profilePicture.trim();
        if (!profileSnapshot.exists()
            || currentUsername !== (typeof profile.username === "string" ? profile.username.trim() : "")
            || !hasProfilePicture
            || currentProfilePicture !== profile.profilePicture.trim()
            || !profile.createdAt) {
            const profileUpdate = {
                uid: user.uid,
                email: user.email,
                username: currentUsername,
                profilePicture: currentProfilePicture,
                lastLogin: serverTimestamp()
            };
            if (!profile.createdAt) profileUpdate.createdAt = serverTimestamp();
            await setDoc(doc(db, "users", user.uid), profileUpdate, { merge: true });
        }

        try {
            await ensurePostsCollection(user.uid);
        } catch (error) {
            console.error("Could not initialize the signed-in user's posts subcollection.", error);
            showNotice("Your profile loaded, but the posts collection could not be initialized.");
        }

        if (auth.currentUser?.uid === user.uid) {
            profileReady = true;
            uploadButton.disabled = false;
        }
    } catch (error) {
        console.error("Could not load the signed-in user's profile from Firestore.", error);
        if (auth.currentUser?.uid === user.uid) {
            showNotice("Your account is signed in, but profile details could not be loaded. Showing defaults.");
            setPostFeedback("Posting is temporarily unavailable because your profile could not be verified.");
        }
    }
}

window.addEventListener("pagehide", () => {
    unsubscribePosts?.();
    unsubscribePosts = null;
});

window.addEventListener("pageshow", () => {
    if (currentUser && !unsubscribePosts) listenForPosts();
});

function listenForPosts() {
    unsubscribePosts?.();
    feedLoading.hidden = false;
    feedEmpty.hidden = true;
    feedError.hidden = true;
    postFeed.hidden = true;

    const postsQuery = query(collectionGroup(db, "posts"), orderBy("createdAt", "desc"), limit(50));
    unsubscribePosts = onSnapshot(postsQuery, (snapshot) => {
        const fragment = document.createDocumentFragment();
        const visiblePostIds = new Set();

        snapshot.forEach((postSnapshot) => {
            const data = postSnapshot.data({ serverTimestamps: "estimate" });
            const postId = postSnapshot.id;
            visiblePostIds.add(postId);
            let post = renderedPosts.get(postId);
            if (!post) {
                post = document.querySelector("#post-template").content.firstElementChild.cloneNode(true);
                renderedPosts.set(postId, post);
            }
            const username = typeof data.username === "string" && data.username.trim()
                ? data.username.trim()
                : "Community Member";
            const profileImageUrl = getSafeProfilePicture(data.profilePicture);
            const imageUrl = getSafeStorageImageUrl(data.imageUrl);
            const createdAt = data.createdAt?.toDate?.();
            const time = post.querySelector("time");

            post.dataset.postId = postId;
            post.querySelector(".post-author h3").textContent = username;
            post.querySelector(".post-caption strong").textContent = username;
            post.querySelector(".caption-text").textContent = typeof data.caption === "string" ? data.caption : "";
            const avatar = post.querySelector(".post-header .avatar");
            avatar.onerror = () => {
                avatar.onerror = null;
                avatar.src = "https://i.pravatar.cc/96?img=12";
            };
            if (avatar.getAttribute("src") !== profileImageUrl) avatar.src = profileImageUrl;
            avatar.alt = `Profile picture for ${username}`;

            const postImage = post.querySelector(".post-image");
            const imageFallback = post.querySelector(".post-image-fallback");
            if (!imageUrl) {
                postImage.removeAttribute("src");
                postImage.hidden = true;
                imageFallback.hidden = false;
            } else if (postImage.getAttribute("src") !== imageUrl) {
                postImage.hidden = false;
                imageFallback.hidden = true;
                postImage.onerror = () => {
                    postImage.hidden = true;
                    imageFallback.hidden = false;
                };
                postImage.src = imageUrl;
            }
            postImage.alt = `Post image shared by ${username}`;

            if (createdAt instanceof Date && !Number.isNaN(createdAt.valueOf())) {
                time.dateTime = createdAt.toISOString();
                time.textContent = new Intl.DateTimeFormat(undefined, {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit"
                }).format(createdAt);
            } else {
                time.textContent = "Just now";
            }

            fragment.append(post);
        });

        for (const postId of renderedPosts.keys()) {
            if (!visiblePostIds.has(postId)) renderedPosts.delete(postId);
        }

        postFeed.replaceChildren(fragment);
        const count = snapshot.size;
        feedCount.textContent = `${count} ${count === 1 ? "post" : "posts"}`;
        feedLoading.hidden = true;
        feedError.hidden = true;
        feedEmpty.hidden = count !== 0;
        postFeed.hidden = count === 0;
    }, (error) => {
        console.error("Could not load Firestore posts.", error);
        feedLoading.hidden = true;
        feedEmpty.hidden = true;
        postFeed.hidden = true;
        feedError.hidden = false;
        feedError.textContent = error.code === "permission-denied"
            ? "Posts could not be loaded. Check the Firestore rules for the posts collection."
            : error.code === "failed-precondition"
                ? "Posts could not be loaded. A Firestore index may need to finish building."
                : "Posts could not be loaded. Check your connection and try again.";
        feedCount.textContent = "Unavailable";
    });
}

function getSafeStorageImageUrl(value) {
    if (typeof value !== "string" || !value.trim()) return "";

    try {
        const imageUrl = new URL(value);
        return imageUrl.protocol === "https:" && imageUrl.hostname === "firebasestorage.googleapis.com"
            ? imageUrl.href
            : "";
    } catch {
        return "";
    }
}

function getSafeProfilePicture(value) {
    if (typeof value !== "string" || !value.trim()) {
        return "https://i.pravatar.cc/96?img=12";
    }

    try {
        const imageUrl = new URL(value, window.location.href);
        return imageUrl.protocol === "https:" || imageUrl.protocol === "http:"
            ? value.trim()
            : "https://i.pravatar.cc/96?img=12";
    } catch {
        return "https://i.pravatar.cc/96?img=12";
    }
}

function showNotice(text) {
    notice.textContent = text;
    notice.hidden = false;
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => {
        notice.hidden = true;
    }, 2800);
}

function setMenuOpen(open) {
    profileMenu.hidden = !open;
    profileTrigger.setAttribute("aria-expanded", String(open));
}

profileTrigger.addEventListener("click", () => {
    setMenuOpen(profileMenu.hidden);
});

document.addEventListener("click", (event) => {
    if (!event.target.closest(".profile-menu-wrap")) setMenuOpen(false);
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !profileMenu.hidden) {
        setMenuOpen(false);
        profileTrigger.focus();
    }
});

document.querySelector("#profile-action").addEventListener("click", () => {
    setMenuOpen(false);
    showNotice("Profile details will be available here soon.");
});

document.querySelector("#settings-action").addEventListener("click", () => {
    setMenuOpen(false);
    showNotice("Settings are coming soon.");
});

signOutButton.addEventListener("click", async () => {
    signOutButton.disabled = true;
    signOutButton.textContent = "Signing out...";

    try {
        await signOut(auth);
        window.location.replace("login.html");
    } catch {
        showNotice("Sign out failed. Please try again.");
        signOutButton.disabled = false;
        signOutButton.textContent = "Log Out";
    }
});

function clearImageSelection() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    imageInput.value = "";
    imagePreview.removeAttribute("src");
    selectedFileName.textContent = "";
    imagePreviewPanel.hidden = true;
    uploadDropzone.hidden = false;
    uploadedImageUrlForRetry = null;
    postDocumentForRetry = null;
    postSaveAttempted = false;
}

function setPostFeedback(text, state = "error") {
    postFeedback.textContent = text;
    if (text) postFeedback.dataset.state = state;
    else delete postFeedback.dataset.state;
}

function getImageType(file) {
    const extension = file.name.split(".").pop()?.toLowerCase();
    const expectedType = IMAGE_TYPES_BY_EXTENSION[extension];
    if (!expectedType || (file.type && file.type !== expectedType)) return null;
    return expectedType;
}

function validateImage(file) {
    if (!file) return "Choose an image before uploading your post.";
    if (file.size > MAX_IMAGE_BYTES) return "The image must be 5 MB or smaller.";
    if (!getImageType(file)) return "Choose a JPG, JPEG, PNG, or WEBP image file.";
    return "";
}

async function isDecodableImage(file) {
    if (typeof createImageBitmap === "function") {
        try {
            const bitmap = await createImageBitmap(file);
            bitmap.close();
            return true;
        } catch {
            return false;
        }
    }

    return new Promise((resolve) => {
        const imageUrl = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(imageUrl);
            resolve(true);
        };
        image.onerror = () => {
            URL.revokeObjectURL(imageUrl);
            resolve(false);
        };
        image.src = imageUrl;
    });
}

imageInput.addEventListener("change", async () => {
    const file = imageInput.files[0];
    uploadedImageUrlForRetry = null;
    postDocumentForRetry = null;
    setPostFeedback("");
    if (!file) {
        clearImageSelection();
        return;
    }

    const validationError = validateImage(file);
    if (validationError) {
        clearImageSelection();
        setPostFeedback(validationError);
        return;
    }

    if (!(await isDecodableImage(file))) {
        if (imageInput.files[0] !== file) return;
        clearImageSelection();
        setPostFeedback("That file could not be read as a valid image.");
        return;
    }
    if (imageInput.files[0] !== file) return;

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    imagePreview.src = previewUrl;
    imagePreview.alt = `Preview of ${file.name}`;
    selectedFileName.textContent = file.name;
    uploadDropzone.hidden = true;
    imagePreviewPanel.hidden = false;
});

document.querySelector("#remove-image").addEventListener("click", clearImageSelection);

function getAiImageType(file) {
    const extension = file.name.split(".").pop()?.toLowerCase();
    const typeByExtension = {
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp"
    }[extension];
    const imageType = typeByExtension || file.type;
    const supportedTypes = ["image/png", "image/jpeg", "image/webp"];

    if (!supportedTypes.includes(imageType) || (file.type && file.type !== imageType)) return null;
    return imageType;
}

function readImageAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result !== "string") {
                reject(new Error("The selected image could not be read."));
                return;
            }

            const separator = reader.result.indexOf(",");
            if (separator < 0) {
                reject(new Error("The selected image could not be converted to a data URL."));
                return;
            }

            resolve(`data:${getAiImageType(file)};base64,${reader.result.slice(separator + 1)}`);
        };
        reader.onerror = () => reject(reader.error || new Error("The selected image could not be read."));
        reader.readAsDataURL(file);
    });
}

function formatFileSize(bytes) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function setKreaStatus(message, state = "") {
    kreaStatus.textContent = message;
    kreaStatus.hidden = !message;
    if (state) kreaStatus.dataset.state = state;
    else delete kreaStatus.dataset.state;
}

function updateKreaGenerateButton() {
    kreaGenerateButton.disabled = isGeneratingKreaImage || !kreaSelectedFile || !kreaEditPrompt.value.trim();
    kreaImageInput.disabled = isGeneratingKreaImage;
    kreaImageReplaceButton.disabled = isGeneratingKreaImage;
    kreaImageRemoveButton.disabled = isGeneratingKreaImage;
    kreaEditPrompt.disabled = isGeneratingKreaImage;
    kreaResetButton.disabled = isGeneratingKreaImage;
    kreaLoading.hidden = !isGeneratingKreaImage;
}

function clearKreaEditedImage() {
    kreaEditedDataUrl = null;
    kreaEditedPreview.removeAttribute("src");
    kreaEditedPreview.hidden = true;
    kreaResultPlaceholder.hidden = false;
    kreaDownloadButton.disabled = true;
}

async function selectKreaImage(file) {
    if (isGeneratingKreaImage) return;
    if (!file || !getAiImageType(file)) {
        kreaImageInput.value = "";
        setKreaStatus("Choose a PNG, JPG, JPEG, or WEBP image.", "error");
        return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
        kreaImageInput.value = "";
        setKreaStatus(`Choose an image smaller than ${formatFileSize(MAX_IMAGE_BYTES)}.`, "error");
        return;
    }
    if (!(await isDecodableImage(file))) {
        kreaImageInput.value = "";
        setKreaStatus("That file could not be read as a valid image.", "error");
        return;
    }

    if (kreaPreviewUrl) URL.revokeObjectURL(kreaPreviewUrl);
    kreaPreviewUrl = URL.createObjectURL(file);
    kreaSelectedFile = file;
    kreaOriginalPreview.src = kreaPreviewUrl;
    kreaFileName.textContent = file.name;
    kreaUpload.hidden = true;
    kreaImageActions.hidden = false;
    kreaComparison.hidden = false;
    clearKreaEditedImage();
    setKreaStatus("");
    updateKreaGenerateButton();
}

function removeKreaImage() {
    if (isGeneratingKreaImage) return;
    if (kreaPreviewUrl) URL.revokeObjectURL(kreaPreviewUrl);
    kreaPreviewUrl = null;
    kreaSelectedFile = null;
    kreaImageInput.value = "";
    kreaOriginalPreview.removeAttribute("src");
    kreaFileName.textContent = "";
    kreaUpload.hidden = false;
    kreaImageActions.hidden = true;
    kreaComparison.hidden = true;
    clearKreaEditedImage();
    setKreaStatus("");
    updateKreaGenerateButton();
}

kreaImageInput.addEventListener("change", () => {
    const file = kreaImageInput.files[0];
    if (file) void selectKreaImage(file);
});

kreaImageReplaceButton.addEventListener("click", () => {
    if (isGeneratingKreaImage) return;
    kreaImageInput.value = "";
    kreaImageInput.click();
});

kreaImageRemoveButton.addEventListener("click", removeKreaImage);
kreaEditPrompt.addEventListener("input", updateKreaGenerateButton);

for (const eventName of ["dragenter", "dragover"]) {
    kreaUpload.addEventListener(eventName, (event) => {
        event.preventDefault();
        if (!isGeneratingKreaImage) kreaUpload.dataset.dragging = "true";
    });
}

for (const eventName of ["dragleave", "drop"]) {
    kreaUpload.addEventListener(eventName, (event) => {
        event.preventDefault();
        delete kreaUpload.dataset.dragging;
        if (eventName === "drop" && !isGeneratingKreaImage) {
            void selectKreaImage(event.dataTransfer?.files?.[0]);
        }
    });
}

kreaResetButton.addEventListener("click", () => {
    if (isGeneratingKreaImage) return;
    removeKreaImage();
    kreaEditPrompt.value = "";
    setKreaStatus("");
    updateKreaGenerateButton();
});

kreaDownloadButton.addEventListener("click", () => {
    if (!kreaEditedDataUrl) return;
    const mime = /^data:(image\/(?:png|jpeg|webp));base64,/i.exec(kreaEditedDataUrl)?.[1]?.toLowerCase();
    const extension = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
    const download = document.createElement("a");
    download.href = kreaEditedDataUrl;
    download.download = `ai-edited-image.${extension}`;
    document.body.append(download);
    download.click();
    download.remove();
});

kreaGenerateButton.addEventListener("click", async () => {
    if (isGeneratingKreaImage) return;
    const file = kreaSelectedFile;
    const prompt = kreaEditPrompt.value.trim();
    if (!file) {
        setKreaStatus("Choose an image before generating an edit.", "error");
        return;
    }
    if (!prompt) {
        setKreaStatus("Enter editing instructions before generating an image.", "error");
        kreaEditPrompt.focus();
        return;
    }

    isGeneratingKreaImage = true;
    setKreaStatus("");
    updateKreaGenerateButton();
    let timeoutId;
    try {
        const imageDataUrl = await readImageAsDataUrl(file);
        const controller = new AbortController();
        timeoutId = window.setTimeout(() => controller.abort(), 600000);
        const response = await fetch("/api/edit-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt, imageDataUrl }),
            signal: controller.signal
        });

        let result;
        try {
            result = await response.json();
        } catch {
            throw new Error(response.status === 404
                ? "The image editing backend is not available on this hosting site. Start the local server with npm start, or configure a production backend."
                : "The image editor returned an invalid response. Please try again.");
        }
        if (!response.ok) {
            throw new Error(response.status === 404
                ? "The image editing backend is not available on this hosting site. Start the local server with npm start, or configure a production backend."
                : typeof result.error === "string" ? result.error : `The image editor returned HTTP ${response.status}.`);
        }

        const image = result?.imageDataUrl;
        if (typeof image !== "string" || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(image)) {
            throw new Error("The image editor did not return a valid image.");
        }
        kreaEditedDataUrl = image;
        kreaEditedPreview.src = image;
        kreaEditedPreview.hidden = false;
        kreaResultPlaceholder.hidden = true;
        kreaDownloadButton.disabled = false;
        setKreaStatus("Your edited image is ready.", "success");
    } catch (error) {
        if (error.name === "AbortError") {
            setKreaStatus("Image editing timed out. Keep your image and prompt, then try again.", "error");
        } else if (error instanceof TypeError) {
            setKreaStatus("Could not reach the image editing backend. Start it with npm start and try again.", "error");
        } else {
            setKreaStatus(error.message || "Image editing failed. Your original image and instructions are still available.", "error");
        }
    } finally {
        window.clearTimeout(timeoutId);
        isGeneratingKreaImage = false;
        updateKreaGenerateButton();
    }
});

captionInput.addEventListener("input", () => {
    const remaining = captionInput.maxLength - captionInput.value.length;
    captionCount.textContent = `${remaining} ${remaining === 1 ? "character" : "characters"} remaining`;
});

function uploadErrorMessage(error) {
    const messages = {
        "storage/unauthorized": "Firebase Storage denied the upload. Check the Storage rules for this user's folder.",
        "storage/canceled": "The upload was canceled before it finished.",
        "storage/retry-limit-exceeded": "The upload could not finish after several attempts. Check your connection and try again.",
        "storage/quota-exceeded": "This Firebase Storage project has reached its available storage quota.",
        "storage/unauthenticated": "Your sign-in session expired. Please log in again.",
        "storage/invalid-checksum": "The uploaded file did not pass its integrity check. Please try again.",
        "storage/unknown": "Firebase Storage could not complete the upload. Please try again."
    };
    return messages[error.code] || "The image could not be uploaded. Check your connection and Firebase Storage setup.";
}

function postSaveErrorMessage(error) {
    if (error.code === "permission-denied") {
        return "The image is uploaded, but Firestore denied saving the post. Publish the posts rules and try again.";
    }
    if (error.code === "unavailable") {
        return "The image is uploaded, but Firestore is temporarily unavailable. Try saving the post again.";
    }
    return "The image is uploaded, but Firestore could not save the post. Try again; the image will not be uploaded twice.";
}

postForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isUploading) return;
    setPostFeedback("");

    const file = imageInput.files[0];
    const validationError = validateImage(file);
    if (validationError) {
        setPostFeedback(validationError);
        imageInput.focus();
        return;
    }
    if (!currentUser) {
        setPostFeedback("Your sign-in session is not ready. Please reload or log in again.");
        return;
    }
    if (!profileReady) {
        setPostFeedback("Your profile is still loading. Please try again in a moment.");
        return;
    }

    const caption = captionInput.value.trim();
    const imageType = getImageType(file);
    const safeBaseName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.[^.]*$/, "").slice(-95) || "image";
    const safeName = `${safeBaseName}.${imageType.split("/")[1]}`;
    const uniqueId = globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const imageRef = ref(storage, `posts/${currentUser.uid}/${uniqueId}_${safeName}`);

    isUploading = true;
    uploadButton.disabled = true;
    uploadButton.setAttribute("aria-busy", "true");
    uploadButtonLabel.textContent = uploadedImageUrlForRetry ? "Saving post..." : "Uploading...";
    imageInput.disabled = true;
    captionInput.disabled = true;
    document.querySelector("#remove-image").disabled = true;
    uploadProgress.hidden = false;
    uploadProgressBar.value = uploadedImageUrlForRetry ? 100 : 0;
    uploadProgressPercent.textContent = uploadedImageUrlForRetry ? "100%" : "0%";
    uploadProgressText.textContent = uploadedImageUrlForRetry ? "Saving post..." : "Uploading image...";

    try {
        if (!uploadedImageUrlForRetry) {
            const uploadTask = uploadBytesResumable(imageRef, file, { contentType: imageType });
            await new Promise((resolve, reject) => {
                uploadTask.on("state_changed", (snapshot) => {
                    const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
                    uploadProgressBar.value = percent;
                    uploadProgressPercent.textContent = `${percent}%`;
                    uploadProgressText.textContent = percent === 100 ? "Finishing upload..." : "Uploading image...";
                }, reject, resolve);
            });

            uploadedImageUrlForRetry = await getDownloadURL(uploadTask.snapshot.ref);
            uploadProgressText.textContent = "Saving post...";
            uploadButtonLabel.textContent = "Saving post...";
        }

        postDocumentForRetry ||= doc(collection(db, "users", currentUser.uid, "posts"));
        const postData = {
            postId: postDocumentForRetry.id,
            userId: currentUser.uid,
            username: currentUsername,
            profilePicture: currentProfilePicture,
            imageUrl: uploadedImageUrlForRetry,
            caption,
            createdAt: serverTimestamp()
        };

        if (postSaveAttempted) {
            const savedPost = await getDoc(postDocumentForRetry);
            if (savedPost.exists()) {
                const savedData = savedPost.data();
                if (savedData.userId !== currentUser.uid
                    || savedData.imageUrl !== uploadedImageUrlForRetry
                    || savedData.caption !== caption) {
                    throw new Error("The post document ID is already in use.");
                }
            } else {
                postSaveAttempted = false;
            }
        }

        if (!postSaveAttempted) {
            postSaveAttempted = true;
            await setDoc(postDocumentForRetry, postData);
        }

        postDocumentForRetry = null;
        postSaveAttempted = false;
        uploadedImageUrlForRetry = null;
        clearImageSelection();
        captionInput.value = "";
        captionCount.textContent = "500 characters remaining";
        setPostFeedback("Your post was shared successfully.", "success");
    } catch (error) {
        setPostFeedback(uploadedImageUrlForRetry ? postSaveErrorMessage(error) : uploadErrorMessage(error));
    } finally {
        isUploading = false;
        uploadButton.disabled = !profileReady;
        uploadButton.removeAttribute("aria-busy");
        uploadButtonLabel.textContent = "Upload Post";
        imageInput.disabled = false;
        captionInput.disabled = false;
        document.querySelector("#remove-image").disabled = false;
        uploadProgress.hidden = true;
    }
});
