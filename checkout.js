
const API_URL = "https://backenddddddddddd.vercel.app/api/auth";
const token = localStorage.getItem("noireToken");

const cart = JSON.parse(localStorage.getItem("noireCart")) || [];

const itemsContainer = document.getElementById("checkoutItems");
const totalElement = document.getElementById("checkoutTotal");
const form = document.getElementById("checkoutForm");
const cardNotice = document.getElementById("cardNotice");
const placeOrderButton = document.getElementById("placeOrder");

function renderCheckout() {
    itemsContainer.innerHTML = "";

    let total = 0;

    cart.forEach(item => {
        const quantity = Number(item.quantity) || 1;
        const price = Number(item.price) || 0;

        total += price * quantity;

        const div = document.createElement("div");
        div.className = "checkout-item";

        const details = document.createElement("div");

        const name = document.createElement("strong");
        name.textContent = item.name;

        const size = document.createElement("p");
        size.textContent = `ზომა: ${item.size || "არ არის მითითებული"} | რაოდენობა: ${quantity}`;

        const priceElement = document.createElement("strong");
        priceElement.textContent = `${(price * quantity).toFixed(2)} GEL`;

        details.append(name, size);
        div.append(details, priceElement);

        itemsContainer.appendChild(div);
    });

    totalElement.textContent = total.toFixed(2) + " GEL";
}

renderCheckout();

// Payment selection
document.querySelectorAll('input[name="payment"]').forEach(input => {
    input.addEventListener("change", () => {
        if (input.value === "tbc" || input.value === "bog") {
            cardNotice.style.display = "block";
            cardNotice.textContent =
                "Online bank payment integration is not activated yet.";
        } else {
            cardNotice.style.display = "none";
        }
    });
});

// Place order
form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!token) {
        window.location.replace("login.html");
        return;
    }

    if (cart.length === 0) {
        alert("Your cart is empty!");
        return;
    }

    const payment = document.querySelector(
        'input[name="payment"]:checked'
    );

    if (!payment) {
        alert("Please select a payment method.");
        return;
    }

    if (payment.value !== "cash") {
        alert("Online payment is not activated yet. Please select Cash on Delivery.");
        return;
    }

    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const city = document.getElementById("city").value.trim();
    const street = document.getElementById("street").value.trim();
    const apartment = document.getElementById("apartment").value.trim();

    const address = [city, street, apartment]
        .filter(Boolean)
        .join(", ");

    if (!name || !email || !phone || !city || !street) {
        alert("Please complete all required delivery fields.");
        return;
    }

    const total = cart.reduce((sum, item) => {
        return sum +
            (Number(item.price) || 0) *
            (Number(item.quantity) || 1);
    }, 0);

    const order = {
        customer: {
            name,
            email,
            phone,
            address
        },
        items: cart.map(item => ({
            id: item.id,
            name: item.name,
            price: Number(item.price) || 0,
            quantity: Number(item.quantity) || 1,
            size: item.size || "არ არის მითითებული"
        })),
        total,
        paymentMethod: "cash"
    };

    placeOrderButton.disabled = true;
    placeOrderButton.textContent = "PROCESSING...";

    try {
        const response = await fetch(`${API_URL}/orders`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify(order)
        });

        const responseText = await response.text();

        let result;

        try {
            result = JSON.parse(responseText);
        } catch {
            throw new Error("Invalid server response. Check the backend.");
        }

        if (!response.ok || !result.success) {
            if (response.status === 401) {
                localStorage.removeItem("noireToken");
                localStorage.removeItem("noireUser");
                window.location.replace("login.html");
                return;
            }

            throw new Error(result.message || "Order could not be created.");
        }

        localStorage.setItem(
            "noireLastOrder",
            JSON.stringify(result.order)
        );

        localStorage.removeItem("noireCart");

        window.location.href = "success.html";

    } catch (error) {
        alert(error.message || "Server connection failed.");

        placeOrderButton.disabled = false;
        placeOrderButton.textContent = "PLACE ORDER";
    }
});
