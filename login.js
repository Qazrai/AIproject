"use strict";

// Firebase web app configuration already present in this project's HTML.
// Client configuration identifies the Firebase project; never put service
// account keys or other private credentials in browser code.
const firebaseConfig = {
    apiKey: "AIzaSyBSzeldSs9fATc2_cTkzsAwgm2S-x5IRTE",
    authDomain: "dgmdaiproject.firebaseapp.com",
    projectId: "dgmdaiproject",
    storageBucket: "dgmdaiproject.firebasestorage.app",
    messagingSenderId: "725165401334",
    appId: "1:725165401334:web:472da640ce74672882f8d7",
    measurementId: "G-E0JS33PR70"
};

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js";
import {
    browserLocalPersistence,
    browserSessionPersistence,
    createUserWithEmailAndPassword,
    getAuth,
    sendPasswordResetEmail,
    setPersistence,
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfigured = Object.values(firebaseConfig).every((value) =>
    value && !value.startsWith("YOUR_")
);

let auth = null;
if (firebaseConfigured) {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    // Preserve the Firebase Analytics initialization already used by the page.
    isSupported().then((supported) => {
        if (supported) getAnalytics(app);
    }).catch(() => {});
}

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

        return messages[error.code] || `Unable to ${action}. Please check your Firebase setup and try again.`;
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

    async function ensureFirebaseReady() {
        if (auth) return true;
        showMessage("Firebase is not configured yet. Add your Firebase web app values in login.js first.");
        return false;
    }

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (isProcessing) return;
        clearMessage();
        if (!validateEmailAndPassword(loginForm) || !(await ensureFirebaseReady())) return;

        const submitButton = loginForm.querySelector("[type=submit]");
        const idleLabel = submitButton.textContent;
        setProcessing(true, submitButton, idleLabel, "Logging in…");

        try {
            const persistence = loginForm.elements.remember.checked
                ? browserLocalPersistence
                : browserSessionPersistence;
            await setPersistence(auth, persistence);
            await signInWithEmailAndPassword(
                auth,
                loginForm.elements.email.value.trim(),
                loginForm.elements.password.value
            );
            window.location.assign("index.html");
        } catch (error) {
            showMessage(firebaseErrorMessage(error, "log in"));
            setProcessing(false, submitButton, idleLabel, "Logging in…");
        }
    });

    signupForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (isProcessing) return;
        clearMessage();
        if (!validateEmailAndPassword(signupForm)) return;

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
        if (!(await ensureFirebaseReady())) return;

        const submitButton = signupForm.querySelector("[type=submit]");
        const idleLabel = submitButton.textContent;
        setProcessing(true, submitButton, idleLabel, "Creating account…");

        try {
            await createUserWithEmailAndPassword(
                auth,
                signupForm.elements.email.value.trim(),
                password.value
            );
            window.location.assign("index.html");
        } catch (error) {
            showMessage(firebaseErrorMessage(error, "create your account"));
            setProcessing(false, submitButton, idleLabel, "Creating account…");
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
        if (!(await ensureFirebaseReady())) return;

        isProcessing = true;
        document.querySelectorAll(".login-button").forEach((button) => {
            button.disabled = true;
            button.setAttribute("aria-busy", "true");
        });
        forgotPassword.setAttribute("aria-disabled", "true");
        forgotPassword.textContent = "Sending…";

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
