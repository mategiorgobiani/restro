
const API_URL = "https://backenddddddddddd.vercel.app/api/auth";
const registerForm = document.getElementById("registerForm");
const loginForm = document.getElementById("loginForm");

const registerTab = document.getElementById("registerTab");
const loginTab = document.getElementById("loginTab");

const formTitle = document.getElementById("formTitle");
const formSubtitle = document.getElementById("formSubtitle");
const authMessage = document.getElementById("authMessage");

function showMessage(message, type = "error") {
    authMessage.textContent = message;
    authMessage.className = type === "success"
        ? "message success"
        : "message";
}

function showRegister() {
    registerForm.classList.remove("hidden");
    loginForm.classList.add("hidden");

    registerTab.classList.add("active");
    loginTab.classList.remove("active");

    formTitle.textContent = "Create account";
    formSubtitle.textContent = "Join NOIRÉ and discover your style.";

    showMessage("");
}

function showLogin() {
    loginForm.classList.remove("hidden");
    registerForm.classList.add("hidden");

    loginTab.classList.add("active");
    registerTab.classList.remove("active");

    formTitle.textContent = "Welcome back";
    formSubtitle.textContent = "Sign in to your NOIRÉ account.";

    showMessage("");
}

registerTab.addEventListener("click", showRegister);
loginTab.addEventListener("click", showLogin);

async function sendAuthRequest(endpoint, data, button) {
    const originalText = button.textContent;

    button.disabled = true;
    button.textContent = "PLEASE WAIT...";

    try {
        const response = await fetch(`${API_URL}/${endpoint}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });

        const responseText = await response.text();

        let result;

        try {
            result = JSON.parse(responseText);
        } catch {
            throw new Error(
                "The server returned an invalid response. Check that the correct NOIRÉ backend is running."
            );
        }

        if (!response.ok) {
            throw new Error(
                result.message || "Authentication failed."
            );
        }

        if (!result.token || !result.user) {
            throw new Error("The server did not return account information.");
        }

        localStorage.setItem("noireToken", result.token);
        localStorage.setItem("noireUser", JSON.stringify(result.user));

        showMessage("Success! Redirecting...", "success");

        window.location.href = "index.html";

    } catch (error) {
        if (error instanceof TypeError) {
            showMessage("Cannot connect to NOIRÉ server. Make sure the backend is running.");
        } else {
            showMessage(error.message || "Something went wrong.");
        }
    } finally {
        button.disabled = false;
        button.textContent = originalText;
    }
}

registerForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;

    if (name.length < 2) {
        showMessage("Name must contain at least 2 characters.");
        return;
    }

    if (password.length < 8) {
        showMessage("Password must contain at least 8 characters.");
        return;
    }

    const button = registerForm.querySelector(".submit-btn");

    await sendAuthRequest("register", {
        name,
        email,
        password
    }, button);
});

loginForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    if (!email || !password) {
        showMessage("Please enter your email and password.");
        return;
    }

    const button = loginForm.querySelector(".submit-btn");

    await sendAuthRequest("login", {
        email,
        password
    }, button);
});
