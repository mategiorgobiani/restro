
const API_URL = "https://backenddddddddddd.vercel.app/api/auth";
const token = localStorage.getItem("noireToken");

const accountName = document.getElementById("accountName");
const profileName = document.getElementById("profileName");
const profileEmail = document.getElementById("profileEmail");
const ordersContainer = document.getElementById("ordersContainer");
const orderCount = document.getElementById("orderCount");
const logoutBtn = document.getElementById("logoutBtn");

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function formatDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Date unavailable";
    }

    return date.toLocaleString();
}

function canCancelOrder(order) {
    if (order.status !== "Pending") return false;

    const created = new Date(order.createdAt).getTime();

    if (!Number.isFinite(created)) return false;

    return Date.now() - created <= 72 * 60 * 60 * 1000;
}

async function loadAccount() {
    try {
        const response = await fetch(`${API_URL}/auth/me`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error("Session expired");
        }

        const data = await response.json();
        const user = data.user;

        accountName.textContent = user.name;
        profileName.textContent = user.name;
        profileEmail.textContent = user.email;

        await loadOrders();

    } catch (error) {
        localStorage.removeItem("noireToken");
        localStorage.removeItem("noireUser");
        window.location.replace("login.html");
    }
}

async function loadOrders() {
    try {
        const response = await fetch(`${API_URL}/my/orders`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (!response.ok) {
            throw new Error("Could not load orders.");
        }

        const data = await response.json();
        const orders = Array.isArray(data.orders) ? data.orders : [];

        orderCount.textContent = `${orders.length} ORDERS`;

        if (orders.length === 0) {
            ordersContainer.innerHTML = `
                <div class="empty-orders">
                    You haven't placed any orders yet.
                </div>
            `;
            return;
        }

        ordersContainer.innerHTML = orders.map(order => {
            const items = Array.isArray(order.items) ? order.items : [];
            const status = String(order.status || "Pending").toLowerCase();

            const itemsHTML = items.map(item => `
                <div>
                    ${escapeHTML(item.name)}
                    ${item.size ? ` · Size: ${escapeHTML(item.size)}` : ""}
                    × ${Number(item.quantity) || 1}
                </div>
            `).join("");

            return `
                <article class="order-card">
                    <div class="order-top">
                        <div>
                            <div class="order-id">${escapeHTML(order.id)}</div>
                            <div class="order-date">${escapeHTML(formatDate(order.createdAt))}</div>
                        </div>

                        <span class="order-status ${escapeHTML(status)}">
                            ${escapeHTML(order.status || "Pending")}
                        </span>
                    </div>

                    <div class="order-items">
                        ${itemsHTML}
                    </div>

                    <div class="order-bottom">
                        <strong class="order-total">
                            ${Number(order.total || 0).toFixed(2)} GEL
                        </strong>

                        ${canCancelOrder(order) ? `
                            <button
                                class="cancel-order-btn"
                                data-order-id="${escapeHTML(order.id)}"
                            >
                                CANCEL ORDER
                            </button>
                        ` : ""}
                    </div>
                </article>
            `;
        }).join("");

    } catch (error) {
        ordersContainer.textContent = error.message;
    }
}

ordersContainer.addEventListener("click", async event => {
    const button = event.target.closest(".cancel-order-btn");

    if (!button) return;

    const orderId = button.dataset.orderId;

    if (!confirm("Are you sure you want to cancel this order?")) {
        return;
    }

    button.disabled = true;
    button.textContent = "CANCELLING...";

    try {
        const response = await fetch(
            `${API_URL}/my/orders/${encodeURIComponent(orderId)}/cancel`,
            {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || "Could not cancel order.");
        }

        await loadOrders();

    } catch (error) {
        alert(error.message);
        button.disabled = false;
        button.textContent = "CANCEL ORDER";
    }
});

logoutBtn.addEventListener("click", async () => {
    try {
        await fetch(`${API_URL}/auth/logout`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`
            }
        });
    } finally {
        localStorage.removeItem("noireToken");
        localStorage.removeItem("noireUser");
        window.location.replace("login.html");
    }
});

loadAccount();
