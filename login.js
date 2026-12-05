"use strict";

import { auth, db } from "./firebase.js";
import {
    browserLocalPersistence,
    browserSessionPersistence,
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
    setPersistence,
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, runTransaction, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

document.addEventListener("DOMContentLoaded", () => {
    const loginView = document.querySelector("#login-view");
    const signupView = document.querySelector("#signup-view");
    const loginForm = document.querySelector("#login-form");
    const signupForm = document.querySelector("#signup-form");
    const heading = document.querySelector("#login-title");
    const subtitle = document.querySelector("#login-subtitle");
    const message = document.querySelector("#form-message");
    const forgotPassword = document.querySelector("#forgot-password");
    let transitionTimer;
    let isProcessing = false;

    function showMessage(text, type = "error") {
        message.textContent = text;
        message.dataset.type = type;
        message.hidden = false;
    }

    function clearMessage() {
        message.textContent = "";
        message.hidden = true;
        delete message.dataset.type;
    }

    function switchView(showSignup) {
        if (isProcessing) return;

        const currentView = showSignup ? loginView : signupView;
        const nextView = showSignup ? signupView : loginView;

        window.clearTimeout(transitionTimer);
        clearMessage();
        currentView.classList.add("is-changing");

        transitionTimer = window.setTimeout(() => {
            currentView.hidden = true;
            currentView.classList.remove("is-changing");
            nextView.hidden = false;
            nextView.classList.add("is-changing");

            requestAnimationFrame(() => nextView.classList.remove("is-changing"));

            heading.textContent = showSignup ? "Create your account" : "Welcome back";
            subtitle.textContent = showSignup
                ? "Sign up to get started."
                : "Log in to continue to your account.";
            document.title = showSignup ? "Sign Up" : "Log In";
            nextView.querySelector("input")?.focus();
        }, 160);
    }

    document.querySelectorAll("[data-show-signup]").forEach((button) => {
        button.addEventListener("click", () => switchView(true));
    });

    document.querySelectorAll("[data-show-login]").forEach((button) => {
        button.addEventListener("click", () => switchView(false));
    });

    document.querySelectorAll("[data-password-toggle]").forEach((button) => {
        button.addEventListener("click", () => {
            const input = document.getElementById(button.dataset.passwordToggle);
            const shouldShow = input.type === "password";
            input.type = shouldShow ? "text" : "password";
            button.setAttribute("aria-pressed", String(shouldShow));
            button.setAttribute("aria-label", shouldShow ? "Hide password" : "Show password");
        });
    });

    function validateEmailAndPassword(form) {
        const email = form.elements.email;
        const password = form.elements.password;

        if (!email.value.trim() || !password.value) {
            showMessage("Please fill in all required fields.");
            (!email.value.trim() ? email : password).focus();
            return false;
        }

        if (!email.validity.valid) {
            showMessage("Please enter a valid email address.");
            email.focus();
            return false;
        }

        return true;
    }

    function firebaseErrorMessage(error, action) {
        const messages = {
            "auth/invalid-email": "Please enter a valid email address.",
            "auth/email-already-in-use": "An account already exists for this email. Try logging in instead.",
            "auth/weak-password": "That password is too weak. Choose a stronger password.",
            "auth/invalid-credential": "The email or password is incorrect. Check your details and try again.",
            "auth/user-not-found": "No account was found for that email. Check the address or create an account.",
            "auth/wrong-password": "The email or password is incorrect. Check your details and try again.",
            "auth/too-many-requests": "Too many attempts were made. Please wait a little and try again.",
            "auth/network-request-failed": "A network error interrupted the request. Check your connection and try again.",
            "auth/operation-not-allowed": "Email and password sign-in is not enabled for this Firebase project.",
            "auth/unauthorized-domain": "This website domain is not authorized in the Firebase project settings."
        };

        const firestoreMessages = {
            "permission-denied": "Firebase Authentication succeeded, but Firestore denied saving this user's record. Check the Firestore rules.",
            "unavailable": "Firebase Authentication succeeded, but Firestore is temporarily unavailable. The page will continue without updating the user record.",
            "failed-precondition": "Firebase Authentication succeeded, but Firestore could not save the user record. Check that Firestore is enabled for this project.",
            "unauthenticated": "Firebase Authentication succeeded, but Firestore did not recognize the active session while saving the user record."
        };

        return firestoreMessages[error.code]
            || messages[error.code]
            || `Unable to ${action}. Please check your Firebase setup and try again.`;
    }

    function setProcessing(processing, button, idleLabel, busyLabel) {
        isProcessing = processing;
        document.querySelectorAll(".login-button").forEach((submitButton) => {
            submitButton.disabled = processing;
            submitButton.setAttribute("aria-busy", String(processing));
        });
        forgotPassword.setAttribute("aria-disabled", String(processing));
        button.textContent = processing ? busyLabel : idleLabel;
    }

    function redirectAfterFirestoreWarning(text) {
        showMessage(`${text} Redirecting to your account page shortly.`, "error");
        window.setTimeout(() => window.location.assign("index.html"), 2800);
    }

    async function ensurePostsCollection(userId) {
        const initialPostRef = doc(db, "users", userId, "posts", "__collection_init__");
        await runTransaction(db, async (transaction) => {
            const initialPost = await transaction.get(initialPostRef);
            if (!initialPost.exists()) {
                transaction.set(initialPostRef, {
                    _collectionInitialized: true
                });
            }
        });
    }

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (isProcessing) return;
        clearMessage();
        if (!validateEmailAndPassword(loginForm)) return;

        const submitButton = loginForm.querySelector("[type=submit]");
        const idleLabel = submitButton.textContent;
        setProcessing(true, submitButton, idleLabel, "Logging in...");

        try {
            const persistence = loginForm.elements.remember.checked
                ? browserLocalPersistence
                : browserSessionPersistence;
            await setPersistence(auth, persistence);
            const credential = await signInWithEmailAndPassword(
                auth,
                loginForm.elements.email.value.trim(),
                loginForm.elements.password.value
            );

            try {
                const user = credential.user;
                const userRef = doc(db, "users", user.uid);
                const existingUser = await getDoc(userRef);
                const savedProfile = existingUser.exists() ? existingUser.data() : {};
                const profile = {
                    uid: user.uid,
                    email: user.email,
                    lastLogin: serverTimestamp(),
                    // Backfill older accounts with profile defaults on login.
                    username: typeof savedProfile.username === "string" && savedProfile.username.trim()
                        ? savedProfile.username.trim().slice(0, 80)
                        : user.displayName?.trim().slice(0, 80) || user.email?.split("@")[0] || "Community Member",
                    profilePicture: typeof savedProfile.profilePicture === "string" && savedProfile.profilePicture.trim()
                        ? savedProfile.profilePicture
                        : user.photoURL || "https://i.pravatar.cc/96?img=12"
                };

                // A deterministic UID document ID prevents duplicate profiles.
                // Older Auth accounts without a profile get createdAt on first login.
                if (!existingUser.exists() || !savedProfile.createdAt) profile.createdAt = serverTimestamp();
                await setDoc(userRef, profile, { merge: true });
                window.location.assign("index.html");
            } catch (error) {
                redirectAfterFirestoreWarning(firebaseErrorMessage(error, "save login information"));
            }
        } catch (error) {
            showMessage(firebaseErrorMessage(error, "log in"));
            setProcessing(false, submitButton, idleLabel, "Logging in...");
        }
    });

    signupForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (isProcessing) return;
        clearMessage();
        if (!validateEmailAndPassword(signupForm)) return;

        const username = signupForm.elements.username;
        if (!username.value.trim()) {
            showMessage("Please enter a username.");
            username.focus();
            return;
        }

        const password = signupForm.elements.password;
        const confirmPassword = signupForm.elements.confirmPassword;
        if (!confirmPassword.value) {
            showMessage("Please fill in all required fields.");
            confirmPassword.focus();
            return;
        }
        if (password.value !== confirmPassword.value) {
            showMessage("The passwords do not match. Please check both fields.");
            confirmPassword.focus();
            return;
        }
        const submitButton = signupForm.querySelector("[type=submit]");
        const idleLabel = submitButton.textContent;
        setProcessing(true, submitButton, idleLabel, "Creating account...");

        try {
            // New accounts default to local persistence so they remain signed in
            // when moving from login.html to index.html.
            await setPersistence(auth, browserLocalPersistence);
            const credential = await createUserWithEmailAndPassword(
                auth,
                signupForm.elements.email.value.trim(),
                password.value
            );

            try {
                const user = credential.user;
                await setDoc(doc(db, "users", user.uid), {
                    uid: user.uid,
                    email: user.email,
                    createdAt: serverTimestamp(),
                    username: username.value.trim().slice(0, 80),
                    profilePicture: user.photoURL || "https://i.pravatar.cc/96?img=12"
                }, { merge: true });
                await ensurePostsCollection(user.uid);
                window.location.assign("index.html");
            } catch (error) {
                redirectAfterFirestoreWarning(
                    `Your account was created, but its Firestore profile could not be saved. ${firebaseErrorMessage(error, "save the user profile")}`
                );
            }
        } catch (error) {
            showMessage(firebaseErrorMessage(error, "create your account"));
            setProcessing(false, submitButton, idleLabel, "Creating account...");
        }
    });

    forgotPassword.addEventListener("click", async (event) => {
        event.preventDefault();
        if (isProcessing) return;
        clearMessage();

        const email = loginForm.elements.email;
        if (!email.value.trim()) {
            showMessage("Enter your email address above, then choose Forgot Password?");
            email.focus();
            return;
        }
        if (!email.validity.valid) {
            showMessage("Please enter a valid email address before requesting a reset.");
            email.focus();
            return;
        }
        isProcessing = true;
        document.querySelectorAll(".login-button").forEach((button) => {
            button.disabled = true;
            button.setAttribute("aria-busy", "true");
        });
        forgotPassword.setAttribute("aria-disabled", "true");
        forgotPassword.textContent = "Sending...";

        try {
            await sendPasswordResetEmail(auth, email.value.trim());
            showMessage("If an account uses that email, a password reset message is on its way.", "success");
        } catch (error) {
            showMessage(firebaseErrorMessage(error, "send the password reset email"));
        } finally {
            isProcessing = false;
            document.querySelectorAll(".login-button").forEach((button) => {
                button.disabled = false;
                button.removeAttribute("aria-busy");
            });
            forgotPassword.removeAttribute("aria-disabled");
            forgotPassword.textContent = "Forgot Password?";
        }
    });

    document.querySelectorAll(".login-form input").forEach((input) => {
        input.addEventListener("input", clearMessage);
    });
});
