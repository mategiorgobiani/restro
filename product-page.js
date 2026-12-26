
const API_URL = "https://backenddddddddddd.vercel.app/api/auth";

const params = new URLSearchParams(window.location.search);
const productId = params.get("id");

const detailImage = document.getElementById("detailImage");
const detailName = document.getElementById("detailName");
const detailPrice = document.getElementById("detailPrice");
const quantityElement = document.getElementById("quantity");

const minusBtn = document.getElementById("minusBtn");
const plusBtn = document.getElementById("plusBtn");
const addBtn = document.getElementById("detailAddBtn");

let product = null;
let quantity = 1;
let selectedSize = "";

function getImageUrl(image) {
    if (!image) return "";

    if (image.startsWith("http://") || image.startsWith("https://")) {
        return image;
    }

    return `http://localhost:3000${image.startsWith("/") ? "" : "/"}${image}`;
}

async function loadProduct() {
    if (!productId) {
        showError("Product not found.");
        return;
    }

    try {
        const response = await fetch(
            `${API_URL}/products/${encodeURIComponent(productId)}`
        );

        const data = await response.json();

        if (!response.ok || !data.success || !data.product) {
            throw new Error(data.message || "Product not found.");
        }

        product = data.product;
        renderProduct();

    } catch (error) {
        console.error("Product loading error:", error);
        showError("Could not load this product.");
    }
}

function renderProduct() {
    detailImage.src = getImageUrl(product.image);
    detailImage.alt = product.name;

    detailName.textContent = product.name;
    detailPrice.textContent = Number(product.price).toFixed(2) + " GEL";

    document.title = "NOIRÉ | " + product.name;

    const sizes = Array.isArray(product.sizes) && product.sizes.length
        ? product.sizes
        : ["S", "M", "L", "XL"];

    const sizeButtons = document.querySelectorAll(".size-btn");

    sizeButtons.forEach(button => {
        const available = sizes.includes(button.dataset.size);

        button.style.display = available ? "inline-flex" : "none";
        button.disabled = !available;
        button.classList.remove("active");
    });

    const firstAvailable = [...sizeButtons].find(button =>
        sizes.includes(button.dataset.size)
    );

    if (firstAvailable) {
        firstAvailable.classList.add("active");
        selectedSize = firstAvailable.dataset.size;
    }

    const outOfStock = Number(product.stock) <= 0;

    addBtn.disabled = outOfStock;
    addBtn.textContent = outOfStock ? "OUT OF STOCK" : "ADD TO BAG";
}

function showError(message) {
    detailName.textContent = message;
    detailPrice.textContent = "";
    addBtn.disabled = true;
}

document.querySelectorAll(".size-btn").forEach(button => {
    button.addEventListener("click", function() {
        if (this.disabled) return;

        document.querySelectorAll(".size-btn").forEach(btn => {
            btn.classList.remove("active");
        });

        this.classList.add("active");
        selectedSize = this.dataset.size;
    });
});

plusBtn.addEventListener("click", function() {
    if (!product) return;

    quantity++;
    quantityElement.textContent = quantity;
});

minusBtn.addEventListener("click", function() {
    if (quantity > 1) {
        quantity--;
    }

    quantityElement.textContent = quantity;
});

addBtn.addEventListener("click", function() {
    if (!product || !selectedSize) return;

    let cart = JSON.parse(localStorage.getItem("noireCart")) || [];

    const existingItem = cart.find(item =>
        String(item.id) === String(product.id) &&
        item.size === selectedSize
    );

    if (existingItem) {
        existingItem.quantity += quantity;
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            price: Number(product.price),
            image: product.image,
            quantity: quantity,
            size: selectedSize
        });
    }

    localStorage.setItem("noireCart", JSON.stringify(cart));

    addBtn.textContent = "ADDED TO BAG ✓";
    addBtn.disabled = true;

    setTimeout(() => {
        addBtn.textContent = "ADD TO BAG";
        addBtn.disabled = false;
    }, 1500);
});

loadProduct();
