
(function () {
    const token = localStorage.getItem("noireToken");

    // გვერდი არ გამოჩნდეს, სანამ ანგარიშს შევამოწმებთ
    document.documentElement.style.visibility = "hidden";

    if (!token) {
        window.location.replace("login.html");
        return;
    }

    fetch("http://localhost:3000/api/auth/me", {
        headers: {
            "Authorization": `Bearer ${token}`
        }
    })
    .then(async response => {
        if (!response.ok) {
            throw new Error("Session expired");
        }

        return response.json();
    })
    .then(data => {
        localStorage.setItem("noireUser", JSON.stringify(data.user));
        document.documentElement.style.visibility = "visible";
    })
    .catch(() => {
        localStorage.removeItem("noireToken");
        localStorage.removeItem("noireUser");
        window.location.replace("login.html");
    });
})();
