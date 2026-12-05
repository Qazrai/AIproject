// Shared Firebase setup for login.html and index.html.
// This is the existing Firebase web app configuration. Do not put service
// account credentials or other private keys in browser code.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getFirestore, runTransaction } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";

const firebaseConfig = {
    apiKey: "AIzaSyBSzeldSs9fATc2_cTkzsAwgm2S-x5IRTE",
    authDomain: "dgmdaiproject.firebaseapp.com",
    projectId: "dgmdaiproject",
    storageBucket: "dgmdaiproject.firebasestorage.app",
    messagingSenderId: "725165401334",
    appId: "1:725165401334:web:472da640ce74672882f8d7",
    measurementId: "G-E0JS33PR70"
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const storage = getStorage(firebaseApp);

export async function ensurePostsCollection(userId) {
    const initialPostRef = doc(db, "users", userId, "posts", "posts_initialized");
    await runTransaction(db, async (transaction) => {
        const initialPost = await transaction.get(initialPostRef);
        if (!initialPost.exists()) {
            transaction.set(initialPostRef, { _collectionInitialized: true });
        }
    });
}

// Analytics is optional; authentication and Firestore continue if unavailable.
isSupported().then((supported) => {
    if (supported) getAnalytics(firebaseApp);
}).catch(() => {});
