
const API_URL = "https://backenddddddddddd.vercel.app/api/auth";

let products = [];
let cart = JSON.parse(localStorage.getItem("noireCart")) || [];

const cartCount = document.getElementById("cartCount");
const cartBtn = document.getElementById("cartBtn");
const cartPanel = document.getElementById("cartPanel");
const cartItems = document.getElementById("cartItems");
const cartTotal = document.getElementById("cartTotal");
const overlay = document.getElementById("overlay");

const searchBtn = document.getElementById("searchBtn");
const searchPanel = document.getElementById("searchPanel");
const searchInput = document.getElementById("searchInput");
const closeSearch = document.getElementById("closeSearch");

const checkoutBtn = document.getElementById("checkoutBtn");
const closeCartBtn = document.getElementById("closeCart");

const productGrid = document.querySelector(".product-grid");

function getImageUrl(image) {
    if (!image) return "";

    if (image.startsWith("http://") || image.startsWith("https://")) {
        return image;
    }

    return `http://localhost:3000${image.startsWith("/") ? "" : "/"}${image}`;
}

async function loadProducts() {
    if (!productGrid) return;

    productGrid.innerHTML = `<p class="products-message">Loading collection...</p>`;

    try {
        const response = await fetch(`${API_URL}/products`);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not load products.");
        }

        products = Array.isArray(data) ? data : (data.products || []);

        renderProducts();
    } catch (error) {
        console.error("Products error:", error);

        productGrid.innerHTML = `
            <p class="products-message">
                Could not load products. Please try again later.
            </p>
        `;
    }
}

function renderProducts() {
    if (!productGrid) return;

    if (products.length === 0) {
        productGrid.innerHTML = `
            <p class="products-message">No products available yet.</p>
        `;
        return;
    }

    productGrid.innerHTML = products.map(product => {
        const image = getImageUrl(product.image);
        const stock = Math.max(0, Number(product.stock ?? 0));
        const soldOut = stock <= 0;

        let stockText = "";

        if (soldOut) {
            stockText = `<p class="stock-status sold-out">SOLD OUT</p>`;
        } else if (stock <= 5) {
            stockText = `<p class="stock-status low-stock">Only ${stock} left</p>`;
        } else {
            stockText = `<p class="stock-status in-stock">In stock: ${stock}</p>`;
        }

        return `
            <article class="product-card" data-name="${escapeHTML(product.name)}">
                <a href="product.html?id=${encodeURIComponent(product.id)}" class="product-image">
                    <img
                        src="${escapeHTML(image)}"
                        alt="${escapeHTML(product.name)}"
                        loading="lazy"
                    >
                </a>

                <div class="product-info">
                    <div>
                        <a href="product.html?id=${encodeURIComponent(product.id)}">
                            <h3>${escapeHTML(product.name)}</h3>
                        </a>

                        <p>${Number(product.price).toFixed(2)} GEL</p>

                        ${stockText}
                    </div>

                    <button
                        class="add-to-cart"
                        data-id="${escapeHTML(product.id)}"
                        aria-label="Add ${escapeHTML(product.name)} to bag"
                        ${soldOut ? "disabled" : ""}
                    >${soldOut ? "×" : "+"}</button>
                </div>
            </article>
        `;
    }).join("");

    applySearch();
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function saveCart() {
    localStorage.setItem("noireCart", JSON.stringify(cart));
    updateCart();
}

function updateCart() {
    const totalQuantity = cart.reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0
    );

    const totalPrice = cart.reduce(
        (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
        0
    );

    if (cartCount) cartCount.textContent = totalQuantity;
    if (cartTotal) cartTotal.textContent = totalPrice.toFixed(2) + " GEL";

    renderCart();
}

function renderCart() {
    if (!cartItems) return;

    if (cart.length === 0) {
        cartItems.innerHTML = `
            <div class="empty-cart">
                <p>Your bag is currently empty.</p>
            </div>
        `;
        return;
    }

    cartItems.innerHTML = cart.map(item => `
        <div class="cart-item">
            <div class="cart-item-info">
                <h3>${escapeHTML(item.name)}</h3>
                <p>${Number(item.price).toFixed(2)} GEL</p>

                <div class="cart-controls">
                    <button data-action="decrease" data-id="${escapeHTML(item.id)}">−</button>
                    <span>${item.quantity}</span>
                    <button data-action="increase" data-id="${escapeHTML(item.id)}">+</button>

                    <button class="remove-item" data-action="remove" data-id="${escapeHTML(item.id)}">
                        Remove
                    </button>
                </div>
            </div>
        </div>
    `).join("");
}

function addToCart(id) {
    const product = products.find(
        product => String(product.id) === String(id)
    );

    if (!product) {
        alert("Product not found.");
        return;
    }

    const stock = Math.max(0, Number(product.stock ?? 0));

    if (stock <= 0) {
        alert("This product is sold out.");
        return;
    }

    const existingItem = cart.find(
        item => String(item.id) === String(product.id)
    );

    if (existingItem) {
        if (existingItem.quantity >= stock) {
            alert(`Only ${stock} items are available.`);
            return;
        }

        existingItem.quantity++;
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            price: Number(product.price),
            image: product.image,
            quantity: 1
        });
    }

    saveCart();
    openCart();
}

function openCart() {
    cartPanel?.classList.add("active");
    overlay?.classList.add("active");
}

function closeCart() {
    cartPanel?.classList.remove("active");
    overlay?.classList.remove("active");
}

document.addEventListener("click", function(event) {
    const addButton = event.target.closest(".add-to-cart");

    if (addButton && !addButton.disabled) {
        addToCart(addButton.dataset.id);
    }
});

cartItems?.addEventListener("click", function(event) {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const id = button.dataset.id;

    const item = cart.find(
        item => String(item.id) === String(id)
    );

    if (!item) return;

    const action = button.dataset.action;

    if (action === "increase") {
        const product = products.find(
            product => String(product.id) === String(id)
        );

        const stock = Math.max(0, Number(product?.stock ?? 0));

        if (item.quantity >= stock) {
            alert(`Only ${stock} items are available.`);
            return;
        }

        item.quantity++;
    }

    if (action === "decrease") {
        item.quantity--;

        if (item.quantity <= 0) {
            cart = cart.filter(item => String(item.id) !== String(id));
        }
    }

    if (action === "remove") {
        cart = cart.filter(item => String(item.id) !== String(id));
    }

    saveCart();
});

cartBtn?.addEventListener("click", openCart);
closeCartBtn?.addEventListener("click", closeCart);
overlay?.addEventListener("click", closeCart);

searchBtn?.addEventListener("click", function() {
    searchPanel?.classList.add("active");
    searchInput?.focus();
});

closeSearch?.addEventListener("click", function() {
    searchPanel?.classList.remove("active");
});

function applySearch() {
    const searchValue = searchInput?.value.toLowerCase().trim() || "";

    document.querySelectorAll(".product-card[data-name]").forEach(card => {
        const name = (card.dataset.name || "").toLowerCase();
        card.style.display = name.includes(searchValue) ? "" : "none";
    });
}

searchInput?.addEventListener("input", applySearch);

checkoutBtn?.addEventListener("click", function() {
    if (cart.length === 0) {
        alert("Your bag is empty!");
        return;
    }

    window.location.href = "checkout.html";
});

updateCart();
loadProducts();
