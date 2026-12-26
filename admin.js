
const API_URL = "https://backenddddddddddd.vercel.app/api/auth";

let allOrders = [];
let allProducts = [];
let editingProductId = null;
let selectedImageFile = null;

const token = localStorage.getItem("noireToken");

// ======================================
// API
// ======================================

function authHeaders(json = false) {
    return {
        ...(json ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`
    };
}

async function apiRequest(url, options = {}) {
    const response = await fetch(`${API}${url}`, {
        ...options,
        cache: "no-store",
        headers: {
            ...authHeaders(!!options.body),
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.message || `Error ${response.status}`);
    }

    return data;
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

function parseJSON(value, fallback = []) {
    if (Array.isArray(value)) return value;

    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
}

function money(value) {
    return `${Number(value || 0).toFixed(2)} GEL`;
}

function isActive(product) {
    return product.active === true ||
        product.active === 1 ||
        product.active === "1";
}

// ======================================
// STYLES
// ======================================

function addAdminStyles() {
    if (document.getElementById("noireAdminExtraStyles")) return;

    const style = document.createElement("style");
    style.id = "noireAdminExtraStyles";

    style.textContent = `
        #noireProductsPage {
            display: none;
        }

        #noireProductsPage.active-page {
            display: block;
        }

        .noire-products-wrap {
            color: #eee;
            padding: 5px 0 30px;
        }

        .noire-products-wrap > p {
            color: #999;
            margin-top: 8px;
            font-size: 14px;
        }

        .noire-product-form {
            background: #1b1b1b;
            border: 1px solid #303030;
            border-radius: 13px;
            padding: 24px;
            margin: 24px 0 32px;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 15px;
        }

        .noire-product-form h3 {
            color: #fff;
            font-size: 19px;
            font-weight: 500;
        }

        .noire-product-form input,
        .noire-product-form textarea {
            width: 100%;
            padding: 13px;
            background: #252525;
            color: #eee;
            border: 1px solid #444;
            border-radius: 7px;
            font: inherit;
            outline: none;
        }

        .noire-product-form input:focus,
        .noire-product-form textarea:focus {
            border-color: #d6b77a;
        }

        .noire-product-form textarea {
            min-height: 90px;
            resize: vertical;
        }

        .noire-full {
            grid-column: 1 / -1;
        }

        .noire-admin-btn {
            border: 0;
            padding: 11px 17px;
            border-radius: 7px;
            cursor: pointer;
            font-weight: 600;
            background: #d6b77a;
            color: #171717;
        }

        .noire-admin-btn:hover {
            opacity: .88;
        }

        .noire-admin-btn:disabled {
            opacity: .5;
            cursor: not-allowed;
        }

        .noire-admin-btn.secondary {
            background: #333;
            color: #eee;
        }

        .noire-admin-btn.danger {
            background: #642d2d;
            color: #ffcccc;
        }

        .noire-image-preview-wrap {
            display: flex;
            align-items: center;
            gap: 16px;
            flex-wrap: wrap;
        }

        #productImagePreview {
            width: 110px;
            height: 130px;
            object-fit: cover;
            border-radius: 8px;
            border: 1px solid #444;
            background: #252525;
        }

        .noire-image-help {
            color: #999;
            font-size: 12px;
            line-height: 1.6;
        }

        .noire-message {
            padding: 13px;
            margin: 14px 0;
            border-radius: 7px;
            background: #292929;
            color: #eee;
            border: 1px solid #444;
        }

        .noire-table-scroll {
            width: 100%;
            overflow-x: auto;
            background: #1b1b1b;
            border-radius: 10px;
            margin-top: 16px;
        }

        .noire-products-table {
            width: 100%;
            min-width: 720px;
            border-collapse: collapse;
        }

        .noire-products-table th,
        .noire-products-table td {
            padding: 13px;
            text-align: left;
            border-bottom: 1px solid #303030;
            color: #ddd;
            font-size: 13px;
        }

        .noire-products-table th {
            color: #aaa;
            font-size: 11px;
            text-transform: uppercase;
        }

        .noire-products-table img {
            width: 55px;
            height: 65px;
            object-fit: cover;
            border-radius: 5px;
        }

        .noire-product-actions {
            display: flex;
            gap: 7px;
            flex-wrap: wrap;
        }

        .noire-product-actions button {
            padding: 8px 11px;
            font-size: 12px;
        }

        .noire-order-code {
            background: #333;
            color: #d6b77a;
            border: 1px solid #555;
            border-radius: 6px;
            padding: 7px 10px;
            cursor: pointer;
            font-weight: 600;
        }

        .noire-order-code:hover {
            background: #444;
        }

        #orderDetailsModal {
            display: none;
            position: fixed;
            inset: 0;
            z-index: 99999;
            background: rgba(0, 0, 0, .78);
            padding: 20px;
            align-items: center;
            justify-content: center;
        }

        #orderDetailsModal.open {
            display: flex;
        }

        .order-details-box {
            background: #1b1b1b;
            color: #eee;
            width: 100%;
            max-width: 680px;
            max-height: 85vh;
            overflow-y: auto;
            border: 1px solid #444;
            border-radius: 12px;
            padding: 25px;
        }

        .order-details-box h2 {
            margin-bottom: 20px;
            color: #fff;
        }

        .order-details-box h3 {
            margin: 22px 0 12px;
            color: #d6b77a;
        }

        .order-detail-row {
            padding: 10px 0;
            border-bottom: 1px solid #333;
            display: flex;
            justify-content: space-between;
            gap: 15px;
            overflow-wrap: anywhere;
        }

        .order-detail-row span:first-child {
            color: #999;
        }

        .order-detail-row span:last-child {
            text-align: right;
        }

        .order-detail-product {
            background: #252525;
            padding: 13px;
            margin: 8px 0;
            border-radius: 7px;
        }

        .order-details-close {
            width: 100%;
            margin-top: 20px;
        }

        @media (max-width: 650px) {
            .noire-product-form {
                grid-template-columns: 1fr;
                padding: 15px;
            }

            .noire-full {
                grid-column: auto;
            }

            .order-details-box {
                padding: 17px;
            }
        }
    `;

    document.head.appendChild(style);
}

// ======================================
// PRODUCT PAGE
// ======================================

function createProductsPage() {
    addAdminStyles();

    const nav = document.querySelector(".sidebar");
    const main = document.querySelector(".main") ||
        document.querySelector("main");

    if (!document.getElementById("productsNavLink") && nav) {
        const link = document.createElement("button");

        link.id = "productsNavLink";
        link.type = "button";
        link.className = "nav-link";
        link.textContent = "◈ Products";
        link.dataset.page = "products";

        nav.appendChild(link);
    }

    if (document.getElementById("noireProductsPage")) return;

    const page = document.createElement("section");

    page.id = "noireProductsPage";
    page.className = "page";

    page.innerHTML = `
        <div class="noire-products-wrap">

            <h2>Product Management</h2>
            <p>Add, edit and manage your NOIRÉ products.</p>

            <div id="productMessage" class="noire-message" hidden></div>

            <form id="productForm" class="noire-product-form">

                <h3 class="noire-full" id="productFormTitle">
                    Add New Product
                </h3>

                <input id="productName"
                    placeholder="Product name"
                    maxlength="120"
                    required>

                <input id="productPrice"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Price (GEL)"
                    required>

                <div class="noire-full">
                    <label for="productImageFile"
                        style="display:block;margin-bottom:10px;color:#ddd;">
                        Product photo
                    </label>

                    <input id="productImageFile"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif">

                    <div class="noire-image-preview-wrap" style="margin-top:14px;">
                        <img id="productImagePreview"
                            alt="Product preview"
                            hidden>

                        <div class="noire-image-help">
                            JPG, PNG, WEBP or GIF. Maximum 5 MB.
                        </div>
                    </div>
                </div>

                <textarea id="productDescription"
                    class="noire-full"
                    placeholder="Product description"></textarea>

                <input id="productSizes"
                    placeholder="Sizes: S, M, L, XL"
                    value="S, M, L, XL">

                <input id="productStock"
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Stock quantity"
                    value="10">

                <div class="noire-full"
                    style="display:flex;gap:10px;flex-wrap:wrap;">

                    <button class="noire-admin-btn"
                        type="submit"
                        id="saveProductBtn">
                        Add Product
                    </button>

                    <button class="noire-admin-btn secondary"
                        type="button"
                        id="cancelEditBtn"
                        hidden>
                        Cancel Edit
                    </button>
                </div>
            </form>

            <h3>Active Products</h3>

            <div class="noire-table-scroll">
                <table class="noire-products-table">
                    <thead>
                        <tr>
                            <th>Photo</th>
                            <th>Name</th>
                            <th>Price</th>
                            <th>Stock</th>
                            <th>Sizes</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody id="adminProductsTable">
                        <tr><td colspan="6">Loading products...</td></tr>
                    </tbody>
                </table>
            </div>
        </div>
    `;

    if (main) main.appendChild(page);
    else document.body.appendChild(page);

    document.getElementById("productForm")
        .addEventListener("submit", saveProduct);

    document.getElementById("cancelEditBtn")
        .addEventListener("click", resetProductForm);

    document.getElementById("adminProductsTable")
        .addEventListener("click", productTableAction);

    document.getElementById("productImageFile")
        .addEventListener("change", previewSelectedImage);
}

// ======================================
// PRODUCT MESSAGES
// ======================================

function showProductMessage(message) {
    const box = document.getElementById("productMessage");
    if (!box) return;

    box.textContent = message;
    box.hidden = false;
}

// ======================================
// IMAGE PREVIEW
// ======================================

function previewSelectedImage(event) {
    const file = event.target.files[0];
    const preview = document.getElementById("productImagePreview");

    selectedImageFile = null;

    if (!file) {
        preview.hidden = true;
        preview.removeAttribute("src");
        return;
    }

    const allowed = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif"
    ];

    if (!allowed.includes(file.type)) {
        showProductMessage("Unsupported image format.");
        event.target.value = "";
        preview.hidden = true;
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showProductMessage("Image must be smaller than 5 MB.");
        event.target.value = "";
        preview.hidden = true;
        return;
    }

    selectedImageFile = file;

    const reader = new FileReader();

    reader.onload = () => {
        preview.src = reader.result;
        preview.hidden = false;
    };

    reader.readAsDataURL(file);
}

// ======================================
// UPLOAD IMAGE
// ======================================

async function uploadProductImage(file) {
    const formData = new FormData();
    formData.append("image", file);

    const response = await fetch(`${API}/admin/upload`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`
        },
        body: formData
    });

    const responseText = await response.text();

    let data = {};

    try {
        data = JSON.parse(responseText);
    } catch {
        throw new Error(
            `Invalid upload response (${response.status}).`
        );
    }

    if (!response.ok || !data.success || !data.imageUrl) {
        throw new Error(
            data.message || `Image upload failed (${response.status}).`
        );
    }

    return data.imageUrl;
}

// ======================================
// LOAD PRODUCTS
// ======================================

async function loadProducts() {
    const tbody = document.getElementById("adminProductsTable");
    if (!tbody) return;

    tbody.innerHTML =
        `<tr><td colspan="6">Loading products...</td></tr>`;

    try {
        const data = await apiRequest("/admin/products");

        if (!Array.isArray(data.products)) {
            throw new Error("Invalid products response from server.");
        }

        allProducts = data.products.filter(isActive);

        renderProducts();

    } catch (error) {
        console.error("Load products error:", error);

        tbody.innerHTML = `
            <tr><td colspan="6">${escapeHTML(error.message)}</td></tr>
        `;
    }
}

// ======================================
// RENDER PRODUCTS
// ======================================

function renderProducts() {
    const tbody = document.getElementById("adminProductsTable");
    if (!tbody) return;

    allProducts = allProducts.filter(isActive);

    if (!allProducts.length) {
        tbody.innerHTML =
            `<tr><td colspan="6">No active products found.</td></tr>`;
        return;
    }

    tbody.innerHTML = allProducts.map(product => {
        const sizes = parseJSON(product.sizes, []);
        const image = product.image || "";

        return `
            <tr>
                <td>
                    ${
                        image
                            ? `<img src="${escapeHTML(image)}"
                                alt="${escapeHTML(product.name)}"
                                onerror="this.style.display='none'">`
                            : "No photo"
                    }
                </td>

                <td>${escapeHTML(product.name)}</td>
                <td>${money(product.price)}</td>
                <td>${escapeHTML(product.stock ?? 0)}</td>
                <td>${escapeHTML(sizes.join(", "))}</td>

                <td>
                    <div class="noire-product-actions">
                        <button class="noire-admin-btn secondary"
                            data-action="edit"
                            data-id="${escapeHTML(product.id)}">
                            Edit
                        </button>

                        <button class="noire-admin-btn danger"
                            data-action="delete"
                            data-id="${escapeHTML(product.id)}">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

// ======================================
// SAVE PRODUCT
// ======================================

async function saveProduct(event) {
    event.preventDefault();

    const name = document.getElementById("productName").value.trim();
    const price = Number(document.getElementById("productPrice").value);
    const description =
        document.getElementById("productDescription").value.trim();

    const sizes = document.getElementById("productSizes")
        .value.split(",")
        .map(size => size.trim())
        .filter(Boolean);

    const stock = Number(document.getElementById("productStock").value);

    if (!name || !Number.isFinite(price) || price <= 0 ||
        !Number.isInteger(stock) || stock < 0 || !sizes.length) {
        showProductMessage("Please check all product fields.");
        return;
    }

    const existing = editingProductId !== null
        ? allProducts.find(p => Number(p.id) === Number(editingProductId))
        : null;

    if (editingProductId !== null && !existing) {
        showProductMessage("Product not found.");
        return;
    }

    const button = document.getElementById("saveProductBtn");
    button.disabled = true;

    try {
        let image = existing?.image || "";

        if (selectedImageFile) {
            showProductMessage("Uploading image...");
            image = await uploadProductImage(selectedImageFile);
        }

        if (!image) {
            showProductMessage("Please choose a product photo.");
            return;
        }

        const product = {
            name,
            price,
            description,
            image,
            sizes,
            stock
        };

        if (editingProductId !== null) {
            await apiRequest(`/admin/products/${editingProductId}`, {
                method: "PATCH",
                body: JSON.stringify(product)
            });

            showProductMessage("Product updated successfully.");

        } else {
            await apiRequest("/admin/products", {
                method: "POST",
                body: JSON.stringify(product)
            });

            showProductMessage("Product added successfully.");
        }

        resetProductForm();
        await loadProducts();

    } catch (error) {
        showProductMessage(error.message);
        console.error(error);

    } finally {
        button.disabled = false;
    }
}

// ======================================
// EDIT PRODUCT
// ======================================

function editProduct(id) {
    const product = allProducts.find(
        p => Number(p.id) === Number(id)
    );

    if (!product) return;

    editingProductId = product.id;
    selectedImageFile = null;

    document.getElementById("productName").value = product.name || "";
    document.getElementById("productPrice").value = product.price ?? "";
    document.getElementById("productDescription").value =
        product.description || "";

    document.getElementById("productSizes").value =
        parseJSON(product.sizes, []).join(", ");

    document.getElementById("productStock").value = product.stock ?? 0;
    document.getElementById("productImageFile").value = "";

    const preview = document.getElementById("productImagePreview");

    if (product.image) {
        preview.src = product.image;
        preview.hidden = false;
    } else {
        preview.hidden = true;
    }

    document.getElementById("productFormTitle").textContent = "Edit Product";
    document.getElementById("saveProductBtn").textContent = "Save Changes";
    document.getElementById("cancelEditBtn").hidden = false;

    document.getElementById("productForm").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

// ======================================
// RESET PRODUCT FORM
// ======================================

function resetProductForm() {
    editingProductId = null;
    selectedImageFile = null;

    const form = document.getElementById("productForm");
    if (!form) return;

    form.reset();

    document.getElementById("productStock").value = 10;
    document.getElementById("productSizes").value = "S, M, L, XL";

    document.getElementById("productFormTitle").textContent =
        "Add New Product";

    document.getElementById("saveProductBtn").textContent = "Add Product";
    document.getElementById("cancelEditBtn").hidden = true;

    const preview = document.getElementById("productImagePreview");
    preview.hidden = true;
    preview.removeAttribute("src");

    document.getElementById("productImageFile").value = "";
}

// ======================================
// DELETE PRODUCT
// ======================================

async function deleteProduct(id) {
    const product = allProducts.find(
        p => Number(p.id) === Number(id)
    );

    if (!product) return;

    if (!confirm(`Delete "${product.name}" from NOIRÉ?`)) return;

    try {
        const result = await apiRequest(`/admin/products/${id}`, {
            method: "DELETE"
        });

        if (!result.success) {
            throw new Error(result.message || "Delete failed.");
        }

        allProducts = allProducts.filter(
            p => Number(p.id) !== Number(id)
        );

        renderProducts();
        showProductMessage("Product deleted successfully.");

        await loadProducts();

    } catch (error) {
        console.error("Delete product error:", error);
        showProductMessage("Delete error: " + error.message);
    }
}

function productTableAction(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const id = button.dataset.id;

    if (button.dataset.action === "edit") {
        editProduct(id);
    }

    if (button.dataset.action === "delete") {
        deleteProduct(id);
    }
}

// ======================================
// ORDERS - DATA
// ======================================

function readCustomer(order) {
    if (typeof order.customer === "string") {
        return parseJSON(order.customer, {});
    }

    return order.customer || {};
}

function readItems(order) {
    return parseJSON(order.items, []);
}

function getCustomerName(customer, order) {
    return customer.name ||
        customer.fullName ||
        order.customerName ||
        "—";
}

function getCustomerPhone(customer, order) {
    return customer.phone ||
        customer.telephone ||
        order.phone ||
        "—";
}

function getCustomerEmail(customer, order) {
    return customer.email ||
        order.email ||
        "—";
}

function getCustomerAddress(customer, order) {
    return [
        customer.address || order.address,
        customer.city || order.city,
        customer.postalCode || order.postalCode
    ].filter(Boolean).join(", ") || "—";
}

// ======================================
// ORDERS - RENDER
// ======================================

function renderOrders() {
    const tbody = document.getElementById("ordersTable");
    if (!tbody) return;

    if (!allOrders.length) {
        tbody.innerHTML = `
            <tr><td colspan="10">No orders found.</td></tr>
        `;
        return;
    }

    tbody.innerHTML = allOrders.map(order => {
        const customer = readCustomer(order);
        const items = readItems(order);

        const products = items.map(item => `
            ${escapeHTML(item.name || "Product")}
            (${escapeHTML(item.size || "—")})
            × ${escapeHTML(item.quantity || 1)}
        `).join("<br>");

        const phone = getCustomerPhone(customer, order);
        const address = getCustomerAddress(customer, order);

        return `
            <tr>
                <td>
                    <button
                        type="button"
                        class="noire-order-code"
                        data-order-details="${escapeHTML(order.id)}">
                        #${escapeHTML(order.id)}
                    </button>
                </td>

                <td>${escapeHTML(getCustomerName(customer, order))}</td>

                <td>${escapeHTML(getCustomerEmail(customer, order))}</td>

                <td>
                    ${
                        phone !== "—"
                            ? `<a href="tel:${escapeHTML(phone)}">${escapeHTML(phone)}</a>`
                            : "—"
                    }
                </td>

                <td>${escapeHTML(address)}</td>

                <td>${products || "—"}</td>

                <td>${money(order.total)}</td>

                <td>${escapeHTML(order.paymentMethod || "—")}</td>

                <td>
                    <select data-order-status="${escapeHTML(order.id)}">
                        ${["Pending", "Processing", "Completed", "Cancelled"]
                            .map(status => `
                                <option value="${status}"
                                    ${order.status === status ? "selected" : ""}>
                                    ${status}
                                </option>
                            `).join("")}
                    </select>
                </td>

                <td>
                    <button
                        class="noire-admin-btn danger"
                        data-delete-order="${escapeHTML(order.id)}">
                        Delete
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

// ======================================
// ORDER DETAILS MODAL
// ======================================

function createOrderDetailsModal() {
    if (document.getElementById("orderDetailsModal")) return;

    const modal = document.createElement("div");
    modal.id = "orderDetailsModal";

    modal.innerHTML = `
        <div class="order-details-box">
            <h2 id="orderDetailsTitle">Order Details</h2>
            <div id="orderDetailsContent"></div>

            <button
                type="button"
                class="noire-admin-btn secondary order-details-close"
                id="closeOrderDetails">
                CLOSE
            </button>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById("closeOrderDetails")
        .addEventListener("click", closeOrderDetails);

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            closeOrderDetails();
        }
    });
}

function openOrderDetails(id) {
    const order = allOrders.find(
        item => String(item.id) === String(id)
    );

    if (!order) {
        alert("Order not found.");
        return;
    }

    const customer = readCustomer(order);
    const items = readItems(order);

    const phone = getCustomerPhone(customer, order);
    const address = getCustomerAddress(customer, order);
    const email = getCustomerEmail(customer, order);
    const name = getCustomerName(customer, order);

    const date = order.createdAt
        ? new Date(order.createdAt).toLocaleString()
        : "—";

    const productsHTML = items.map(item => `
        <div class="order-detail-product">
            <strong>${escapeHTML(item.name || "Product")}</strong>

            <div class="order-detail-row">
                <span>Size</span>
                <span>${escapeHTML(item.size || "—")}</span>
            </div>

            <div class="order-detail-row">
                <span>Quantity</span>
                <span>${escapeHTML(item.quantity || 1)}</span>
            </div>

            <div class="order-detail-row">
                <span>Price</span>
                <span>${money(item.price)}</span>
            </div>

            <div class="order-detail-row">
                <span>Subtotal</span>
                <span>${money(
                    Number(item.price || 0) * Number(item.quantity || 1)
                )}</span>
            </div>
        </div>
    `).join("");

    document.getElementById("orderDetailsTitle").textContent =
        `Order #${order.id}`;

    document.getElementById("orderDetailsContent").innerHTML = `
        <h3>Customer Information</h3>

        <div class="order-detail-row">
            <span>Name</span>
            <span>${escapeHTML(name)}</span>
        </div>

        <div class="order-detail-row">
            <span>Email</span>
            <span>${escapeHTML(email)}</span>
        </div>

        <div class="order-detail-row">
            <span>Phone</span>
            <span>${escapeHTML(phone)}</span>
        </div>

        <div class="order-detail-row">
            <span>Address</span>
            <span>${escapeHTML(address)}</span>
        </div>

        <h3>Products</h3>

        ${productsHTML || "<p>No products found.</p>"}

        <h3>Order Information</h3>

        <div class="order-detail-row">
            <span>Order ID</span>
            <span>${escapeHTML(order.id)}</span>
        </div>

        <div class="order-detail-row">
            <span>Date</span>
            <span>${escapeHTML(date)}</span>
        </div>

        <div class="order-detail-row">
            <span>Payment</span>
            <span>${escapeHTML(order.paymentMethod || "—")}</span>
        </div>

        <div class="order-detail-row">
            <span>Status</span>
            <span>${escapeHTML(order.status || "Pending")}</span>
        </div>

        <div class="order-detail-row">
            <strong>Total</strong>
            <strong>${money(order.total)}</strong>
        </div>
    `;

    document.getElementById("orderDetailsModal")
        .classList.add("open");
}

function closeOrderDetails() {
    document.getElementById("orderDetailsModal")
        ?.classList.remove("open");
}

// ======================================
// LOAD ORDERS
// ======================================

async function loadOrders() {
    const tbody = document.getElementById("ordersTable");
    if (!tbody) return;

    tbody.innerHTML = `
        <tr><td colspan="10">Loading orders...</td></tr>
    `;

    try {
        const data = await apiRequest("/orders");

        if (!Array.isArray(data.orders)) {
            throw new Error("Invalid orders response from server.");
        }

        allOrders = data.orders;

        renderOrders();
        updateDashboard();

    } catch (error) {
        console.error("Load orders error:", error);

        tbody.innerHTML = `
            <tr>
                <td colspan="10">
                    Could not load orders: ${escapeHTML(error.message)}
                </td>
            </tr>
        `;
    }
}

// ======================================
// UPDATE ORDER STATUS
// ======================================

async function updateOrderStatus(id, status) {
    try {
        await apiRequest(`/orders/${encodeURIComponent(id)}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status })
        });

        await loadOrders();

    } catch (error) {
        alert("Status update failed: " + error.message);
        await loadOrders();
    }
}

// ======================================
// DELETE ORDER
// ======================================

async function deleteOrder(id) {
    if (!confirm("Delete this order permanently?")) return;

    try {
        await apiRequest(`/orders/${encodeURIComponent(id)}`, {
            method: "DELETE"
        });

        await loadOrders();

    } catch (error) {
        alert("Delete failed: " + error.message);
    }
}

// ======================================
// DASHBOARD
// ======================================

function updateDashboard() {
    const totalOrders = document.getElementById("totalOrders");
    const totalRevenue = document.getElementById("totalRevenue");
    const latestOrder = document.getElementById("latestOrder");

    if (totalOrders) {
        totalOrders.textContent = allOrders.length;
    }

    if (totalRevenue) {
        const revenue = allOrders
            .filter(order => order.status !== "Cancelled")
            .reduce((sum, order) => {
                return sum + Number(order.total || 0);
            }, 0);

        totalRevenue.textContent = money(revenue);
    }

    if (latestOrder) {
        latestOrder.textContent = allOrders.length
            ? `#${allOrders[0].id}`
            : "No orders yet";
    }
}

// ======================================
// NAVIGATION
// ======================================

function showAdminPage(pageId, activeLink) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active-page");
        page.style.display = "none";
    });

    const page = document.getElementById(pageId);

    if (page) {
        page.classList.add("active-page");
        page.style.display = "block";
    }

    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.remove("active");
    });

    if (activeLink) {
        activeLink.classList.add("active");
    }
}

function setupNavigation() {
    document.addEventListener("click", event => {
        const link = event.target.closest(".nav-link[data-page]");
        if (!link) return;

        event.preventDefault();

        const pageName = link.dataset.page;

        if (pageName === "products") {
            showAdminPage("noireProductsPage", link);
            loadProducts();
        }

        if (pageName === "orders") {
            showAdminPage("ordersPage", link);
            loadOrders();
        }

        if (pageName === "dashboard") {
            showAdminPage("dashboardPage", link);
            loadOrders();
        }
    });

    // Open order details
    document.addEventListener("click", event => {
        const button = event.target.closest("[data-order-details]");

        if (button) {
            openOrderDetails(button.dataset.orderDetails);
        }
    });

    // Change order status
    document.addEventListener("change", event => {
        if (event.target.matches("[data-order-status]")) {
            updateOrderStatus(
                event.target.dataset.orderStatus,
                event.target.value
            );
        }
    });

    // Delete order
    document.addEventListener("click", event => {
        const button = event.target.closest("[data-delete-order]");

        if (button) {
            deleteOrder(button.dataset.deleteOrder);
        }
    });
}

// ======================================
// INITIALIZE
// ======================================

async function initializeAdmin() {
    if (!token) {
        alert("Please log in first.");
        window.location.href = "login.html";
        return;
    }

    try {
        const data = await apiRequest("/auth/me");

        if (!data.user || data.user.role !== "admin") {
            alert("Administrator access required.");
            window.location.href = "index.html";
            return;
        }

        createProductsPage();
        createOrderDetailsModal();
        setupNavigation();

        await Promise.all([
            loadOrders(),
            loadProducts()
        ]);

    } catch (error) {
        console.error("Admin initialization error:", error);
        alert(error.message || "Could not verify administrator account.");
    }
}

initializeAdmin();
