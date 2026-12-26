
const savedOrder = localStorage.getItem("noireLastOrder");

function parseData(value, fallback) {
    try {
        return typeof value === "string"
            ? JSON.parse(value)
            : value || fallback;
    } catch {
        return fallback;
    }
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value || "—";
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function safeMoney(value) {
    const number = Number(value);

    return (Number.isFinite(number) ? number : 0).toFixed(2) + " GEL";
}

if (!savedOrder) {
    const container = document.querySelector(".container");

    if (container) {
        container.innerHTML = `
            <div class="success-icon">!</div>
            <h1>No order found.</h1>
            <p class="subtitle">
                Please return to the store to place an order.
            </p>
            <a href="index.html" class="home-button">
                BACK TO STORE
            </a>
        `;
    }
} else {
    const order = parseData(savedOrder, {});
    const customer = parseData(order.customer, {});
    const items = parseData(order.items, []);

    setText("orderId", order.id || order.orderId);
    setText("customerName", customer.name);
    setText("customerEmail", customer.email);
    setText("customerPhone", customer.phone);
    setText("customerCity", customer.city);

    const address = [
        customer.street,
        customer.apartment
    ].filter(Boolean).join(", ");

    setText("customerAddress", address);

    const paymentNames = {
        cash: "Cash on Delivery",
        tbc: "TBC Bank",
        bog: "Bank of Georgia"
    };

    setText(
        "paymentMethod",
        paymentNames[order.paymentMethod] || order.paymentMethod
    );

    setText("orderTotal", safeMoney(order.total));

    const itemsContainer = document.getElementById("orderItems");

    if (itemsContainer) {
        if (Array.isArray(items) && items.length > 0) {
            itemsContainer.innerHTML = items.map(item => {
                const name = escapeHTML(item.name || "Product");
                const size = escapeHTML(item.size || "Not specified");
                const quantity = Number(item.quantity) || 1;
                const price = Number(item.price) || 0;

                return `
                    <div class="product-row">
                        <div class="product-info">
                            <strong>${name}</strong>
                            <small>
                                Size: ${size} · Quantity: ${quantity}
                            </small>
                        </div>

                        <strong>${safeMoney(price * quantity)}</strong>
                    </div>
                `;
            }).join("");
        } else {
            itemsContainer.textContent = "No products found.";
        }
    }
}
