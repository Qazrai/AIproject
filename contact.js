"use strict";

const contactForm = document.querySelector("#contact-form");
const contactStatus = document.querySelector("#contact-form-status");
const contactSubmit = document.querySelector("#contact-submit");
let handlingSubmit = false;

contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (handlingSubmit || !contactForm.reportValidity()) return;

    handlingSubmit = true;
    contactSubmit.disabled = true;
    contactSubmit.setAttribute("aria-busy", "true");
    contactStatus.hidden = false;
    contactStatus.dataset.state = "error";
    contactStatus.textContent = "This form is not connected to message delivery yet. Your message has not been sent.";
    contactSubmit.disabled = false;
    contactSubmit.removeAttribute("aria-busy");
    handlingSubmit = false;
});

contactForm.addEventListener("input", () => {
    contactStatus.hidden = true;
    contactStatus.textContent = "";
    delete contactStatus.dataset.state;
});
