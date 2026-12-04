"use strict";

document.addEventListener("DOMContentLoaded", () => {
    const loginView = document.querySelector("#login-view");
    const signupView = document.querySelector("#signup-view");
    const loginForm = document.querySelector("#login-form");
    const signupForm = document.querySelector("#signup-form");
    const heading = document.querySelector("#login-title");
    const subtitle = document.querySelector("#login-subtitle");
    const message = document.querySelector("#form-message");
    let transitionTimer;

    function showMessage(text, type) {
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

            requestAnimationFrame(() => {
                nextView.classList.remove("is-changing");
            });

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
            showMessage("Please fill in all required fields.", "error");
            (!email.value.trim() ? email : password).focus();
            return false;
        }

        if (!email.validity.valid) {
            showMessage("Please enter a valid email address.", "error");
            email.focus();
            return false;
        }

        return true;
    }

    loginForm.addEventListener("submit", (event) => {
        event.preventDefault();
        clearMessage();

        if (!validateEmailAndPassword(loginForm)) return;

        showMessage("Your information is valid. Login is not connected to an account service yet.", "success");
    });

    signupForm.addEventListener("submit", (event) => {
        event.preventDefault();
        clearMessage();

        if (!validateEmailAndPassword(signupForm)) return;

        const password = signupForm.elements.password;
        const confirmPassword = signupForm.elements.confirmPassword;

        if (!confirmPassword.value) {
            showMessage("Please fill in all required fields.", "error");
            confirmPassword.focus();
            return;
        }

        if (password.value !== confirmPassword.value) {
            showMessage("The passwords do not match. Please check both fields.", "error");
            confirmPassword.focus();
            return;
        }

        showMessage("Your information is valid. Account creation is not connected to an account service yet.", "success");
    });

    document.querySelector("#forgot-password").addEventListener("click", (event) => {
        event.preventDefault();
        showMessage("Password reset is not connected yet.", "error");
    });

    document.querySelectorAll(".login-form input").forEach((input) => {
        input.addEventListener("input", clearMessage);
    });
});
