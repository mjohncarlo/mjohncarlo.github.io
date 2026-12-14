// Contact message box: sends each message to Gmail through Web3Forms.
// The access key only tells Web3Forms which inbox to deliver to; it is meant to be public.
const ACCESS_KEY = "e2e4d683-9ddb-4a6d-acbe-7c66f0d46f00";
const ENDPOINT = "https://api.web3forms.com/submit";
const FALLBACK_EMAIL = "marasiganjohncarlo55@gmail.com";
const COOLDOWN = 5000; // ms between sends, to slow down floods
const MIN_TYPING = 800; // ms the typing dots show, so the reply doesn't flash in

const body = document.getElementById("chat-body");
const form = document.getElementById("chat-form");
const email = document.getElementById("chat-email");
const input = document.getElementById("chat-input");
const send = document.getElementById("chat-send");
const time = document.getElementById("chat-time");
const botcheck = document.getElementById("chat-botcheck");

let busy = false;
let coolingDown = false;

if (time) {
    time.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

// Messages are always added as plain text, never as HTML.
function bubble(kind, text) {
    const p = document.createElement("p");
    p.className = `bubble ${kind}`;
    p.textContent = text;
    body.append(p);
    body.scrollTop = body.scrollHeight;
    return p;
}

function typing() {
    const p = document.createElement("p");
    p.className = "bubble in typing";
    p.setAttribute("aria-label", "John Carlo is typing");
    for (let i = 0; i < 3; i++) {
        p.append(document.createElement("span"));
    }
    body.append(p);
    body.scrollTop = body.scrollHeight;
    return p;
}

function updateSend() {
    send.disabled = busy || coolingDown || !input.value.trim();
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function deliver(from, message) {
    const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
            access_key: ACCESS_KEY,
            subject: `New message from ${from}`,
            from_name: "Portfolio contact",
            email: from,
            replyto: from,
            message,
            botcheck: false
        })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
        throw new Error(result.message || `Request failed (${response.status})`);
    }
}

if (body && form && email && input && send) {
    input.addEventListener("input", updateSend);

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const message = input.value.trim();
        if (!message || busy || coolingDown) {
            return;
        }

        // A reply needs somewhere to go: point the visitor at the email field first.
        if (!email.value.trim() || !email.checkValidity()) {
            email.focus();
            email.reportValidity();
            return;
        }

        const from = email.value.trim();
        bubble("out", message);
        input.value = "";
        busy = true;
        updateSend();
        const dots = typing();

        let sent = false;
        try {
            // Bots tick the hidden honeypot; act as if it worked but send nothing.
            if (!botcheck?.checked) {
                await Promise.all([deliver(from, message), wait(MIN_TYPING)]);
            } else {
                await wait(MIN_TYPING);
            }
            sent = true;
        } catch (error) {
            console.error("Contact message failed:", error);
        }

        dots.remove();
        if (sent) {
            bubble("in", "Thanks for reaching out!");
            bubble("in", "Your message has been received. I'll review it and get back to you at the email address you provided as soon as I can.");
        } else {
            bubble("in", `Sorry, that didn't go through. You can email me directly at ${FALLBACK_EMAIL}.`);
        }

        busy = false;
        if (sent) {
            coolingDown = true;
            setTimeout(() => {
                coolingDown = false;
                updateSend();
            }, COOLDOWN);
        } else {
            input.value = message; // give the visitor their text back to try again
        }
        updateSend();
    });
}
