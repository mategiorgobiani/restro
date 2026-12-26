
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { rateLimit } = require("express-rate-limit");
require("dotenv").config();

const db = require("./database");

const app = express();
// Allow NOIRÉ frontend to access the backend
app.use((req, res, next) => {
    const allowedOrigins = [
        "https://restro-liart.vercel.app"
    ];

    const origin = req.headers.origin;

    if (allowedOrigins.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader(
            "Access-Control-Allow-Methods",
            "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        );
        res.setHeader(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization"
        );
    }

    if (req.method === "OPTIONS") {
        return res.sendStatus(204);
    }

    next();
});
const PORT = process.env.PORT || 3000;
const PUBLIC_BASE_URL = (
    process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`
).replace(/\/$/, "");

// ======================================
// CONFIGURATION
// ======================================

const allowedOrigins = [
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    process.env.STORE_URL
].filter(Boolean).flatMap(value =>
    value.split(",").map(origin => origin.trim()).filter(Boolean)
);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Origin is not allowed by CORS policy."));
    }
}));

app.use(express.json({ limit: "1mb" }));

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many attempts. Please try again in 15 minutes."
    }
});

const uploadsDir = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use("/uploads", express.static(uploadsDir));

// ======================================
// IMAGE UPLOAD
// ======================================

const allowedMimeTypes = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif"
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),

    filename: (req, file, cb) => {
        const extension = allowedMimeTypes[file.mimetype];

        if (!extension) {
            return cb(new Error("Unsupported image format."));
        }

        cb(null, crypto.randomBytes(16).toString("hex") + extension);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (!allowedMimeTypes[file.mimetype]) {
            return cb(new Error("Only JPG, PNG, WEBP and GIF images are allowed."));
        }

        cb(null, true);
    }
});

function isRealImage(filePath, mimeType) {
    const buffer = fs.readFileSync(filePath);

    if (mimeType === "image/jpeg") {
        return buffer.length >= 3 &&
            buffer[0] === 0xff &&
            buffer[1] === 0xd8 &&
            buffer[2] === 0xff;
    }

    if (mimeType === "image/png") {
        return buffer.length >= 8 &&
            buffer.subarray(0, 8).equals(
                Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
            );
    }

    if (mimeType === "image/gif") {
        const header = buffer.subarray(0, 6).toString("ascii");
        return header === "GIF87a" || header === "GIF89a";
    }

    if (mimeType === "image/webp") {
        return buffer.length >= 12 &&
            buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
            buffer.subarray(8, 12).toString("ascii") === "WEBP";
    }

    return false;
}

// ======================================
// HELPERS
// ======================================

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
    const hash = crypto.scryptSync(password, salt, 64).toString("hex");
    return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
    try {
        const [salt, originalHash] = storedHash.split(":");
        const hash = crypto.scryptSync(password, salt, 64);
        const original = Buffer.from(originalHash, "hex");

        return original.length === hash.length &&
            crypto.timingSafeEqual(hash, original);
    } catch {
        return false;
    }
}

function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

function createSession(userId) {
    const token = crypto.randomBytes(32).toString("hex");
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    db.prepare(`
        INSERT INTO sessions (tokenHash, userId, expiresAt, createdAt)
        VALUES (?, ?, ?, ?)
    `).run(
        hashToken(token),
        userId,
        expires.toISOString(),
        now.toISOString()
    );

    return token;
}

function safeUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role || "customer"
    };
}

function parseProduct(product) {
    return {
        ...product,
        sizes: JSON.parse(product.sizes || '["S","M","L","XL"]'),
        active: Number(product.active) === 1
    };
}

function getProduct(id) {
    return db.prepare("SELECT * FROM products WHERE id = ?").get(id);
}

function parseOrderItems(order) {
    const items = JSON.parse(order.items);

    if (!Array.isArray(items)) {
        throw new Error("Invalid order items.");
    }

    return items;
}

// Restore stock for an order. Call only inside a database transaction
// after successfully changing its status to Cancelled.
function restoreOrderStock(order) {
    const items = parseOrderItems(order);
    const quantities = new Map();

    for (const item of items) {
        const id = Number(item.id);
        const quantity = Number(item.quantity);

        if (
            !Number.isInteger(id) || id < 1 ||
            !Number.isInteger(quantity) || quantity < 1
        ) {
            throw new Error("Invalid product information in order.");
        }

        quantities.set(id, (quantities.get(id) || 0) + quantity);
    }

    const updateStock = db.prepare(`
        UPDATE products
        SET stock = stock + ?, updatedAt = ?
        WHERE id = ?
    `);

    const now = new Date().toISOString();

    for (const [productId, quantity] of quantities) {
        updateStock.run(quantity, now, productId);
    }
}

// ======================================
// AUTHENTICATION
// ======================================

function requireAuth(req, res, next) {
    try {
        const header = req.headers.authorization || "";

        if (!header.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Please log in first."
            });
        }

        const token = header.slice(7);

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Invalid session."
            });
        }

        const tokenHash = hashToken(token);

        const session = db.prepare(`
            SELECT
                sessions.userId,
                sessions.expiresAt,
                users.name,
                users.email,
                users.role
            FROM sessions
            JOIN users ON users.id = sessions.userId
            WHERE sessions.tokenHash = ?
        `).get(tokenHash);

        if (!session) {
            return res.status(401).json({
                success: false,
                message: "Invalid session. Please log in again."
            });
        }

        if (new Date(session.expiresAt).getTime() <= Date.now()) {
            db.prepare("DELETE FROM sessions WHERE tokenHash = ?").run(tokenHash);

            return res.status(401).json({
                success: false,
                message: "Session expired. Please log in again."
            });
        }

        req.user = {
            id: session.userId,
            name: session.name,
            email: session.email,
            role: session.role || "customer"
        };

        req.tokenHash = tokenHash;
        next();

    } catch (error) {
        console.error("Authentication error:", error);

        res.status(500).json({
            success: false,
            message: "Authentication failed."
        });
    }
}

function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Administrator access required."
        });
    }

    next();
}

// ======================================
// BASIC ROUTES
// ======================================

app.get("/", (req, res) => {
    res.send("NOIRÉ Backend is running!");
});

app.get("/api/status", (req, res) => {
    res.json({
        success: true,
        message: "NOIRÉ API is working!"
    });
});

// ======================================
// REGISTER
// ======================================

app.post("/api/auth/register", authLimiter, (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Please fill in all fields."
            });
        }

        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (cleanName.length < 2 || cleanName.length > 60) {
            return res.status(400).json({
                success: false,
                message: "Name must be between 2 and 60 characters."
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email."
            });
        }

        if (password.length < 8 || password.length > 128) {
            return res.status(400).json({
                success: false,
                message: "Password must contain 8–128 characters."
            });
        }

        const existing = db.prepare(
            "SELECT id FROM users WHERE email = ?"
        ).get(cleanEmail);

        if (existing) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        const id = "USR-" + crypto.randomUUID();
        const createdAt = new Date().toISOString();
        const passwordHash = hashPassword(password);

        // Public registration always creates a customer account.
        // Existing admin roles in the database are preserved.
        const role = "customer";

        db.prepare(`
            INSERT INTO users
            (id, name, email, passwordHash, createdAt, role)
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, cleanName, cleanEmail, passwordHash, createdAt, role);

        const token = createSession(id);

        res.status(201).json({
            success: true,
            message: "Account created successfully!",
            token,
            user: { id, name: cleanName, email: cleanEmail, role }
        });

    } catch (error) {
        console.error("Register error:", error);

        res.status(500).json({
            success: false,
            message: "Could not create account."
        });
    }
});

// ======================================
// LOGIN
// ======================================

app.post("/api/auth/login", authLimiter, (req, res) => {
    try {
        const { email, password } = req.body;

        if (typeof email !== "string" || typeof password !== "string") {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const user = db.prepare(
            "SELECT * FROM users WHERE email = ?"
        ).get(email.trim().toLowerCase());

        if (!user || !verifyPassword(password, user.passwordHash)) {
            return res.status(401).json({
                success: false,
                message: "Incorrect email or password."
            });
        }

        const token = createSession(user.id);

        res.json({
            success: true,
            message: "Login successful!",
            token,
            user: safeUser(user)
        });

    } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
            success: false,
            message: "Could not log in."
        });
    }
});

// ======================================
// CURRENT USER / LOGOUT
// ======================================

app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ success: true, user: req.user });
});

app.post("/api/auth/logout", requireAuth, (req, res) => {
    db.prepare("DELETE FROM sessions WHERE tokenHash = ?")
        .run(req.tokenHash);

    res.json({
        success: true,
        message: "Logged out successfully."
    });
});

// ======================================
// ADMIN IMAGE UPLOAD
// ======================================

app.post(
    "/api/admin/upload",
    requireAuth,
    requireAdmin,
    upload.single("image"),
    (req, res) => {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please select an image."
            });
        }

        try {
            if (!isRealImage(req.file.path, req.file.mimetype)) {
                fs.unlinkSync(req.file.path);

                return res.status(400).json({
                    success: false,
                    message: "The uploaded file is not a valid image."
                });
            }

            res.status(200).json({
                success: true,
                imageUrl: `${PUBLIC_BASE_URL}/uploads/${req.file.filename}`
            });

        } catch (error) {
            if (fs.existsSync(req.file.path)) {
                fs.unlinkSync(req.file.path);
            }

            throw error;
        }
    }
);

// ======================================
// PUBLIC PRODUCTS
// ======================================

app.get("/api/products", (req, res) => {
    try {
        const products = db.prepare(`
            SELECT * FROM products
            WHERE active = 1
            ORDER BY id DESC
        `).all();

        res.json({
            success: true,
            products: products.map(parseProduct)
        });

    } catch (error) {
        console.error("Public products error:", error);

        res.status(500).json({
            success: false,
            message: "Could not load products."
        });
    }
});

app.get("/api/products/:id", (req, res) => {
    try {
        const product = db.prepare(`
            SELECT * FROM products
            WHERE id = ? AND active = 1
        `).get(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        res.json({
            success: true,
            product: parseProduct(product)
        });

    } catch (error) {
        console.error("Single product error:", error);

        res.status(500).json({
            success: false,
            message: "Could not load product."
        });
    }
});

// ======================================
// ADMIN PRODUCTS — GET
// ======================================

app.get("/api/admin/products", requireAuth, requireAdmin, (req, res) => {
    try {
        const products = db.prepare(`
            SELECT * FROM products
            WHERE active = 1
            ORDER BY id DESC
        `).all();

        res.set("Cache-Control", "no-store");

        res.json({
            success: true,
            products: products.map(parseProduct)
        });

    } catch (error) {
        console.error("Admin products error:", error);

        res.status(500).json({
            success: false,
            message: "Could not load admin products."
        });
    }
});

// ======================================
// ADMIN PRODUCTS — ADD
// ======================================

app.post("/api/admin/products", requireAuth, requireAdmin, (req, res) => {
    try {
        const { name, description, price, image, sizes, stock } = req.body;

        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Product name is required."
            });
        }

        if (typeof image !== "string" || !image.trim()) {
            return res.status(400).json({
                success: false,
                message: "Product image is required."
            });
        }

        const numericPrice = Number(price);
        const numericStock = Number(stock ?? 0);

        if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid price."
            });
        }

        if (!Number.isInteger(numericStock) || numericStock < 0) {
            return res.status(400).json({
                success: false,
                message: "Stock must be 0 or higher."
            });
        }

        const cleanSizes = Array.isArray(sizes)
            ? [...new Set(
                sizes
                    .filter(s => typeof s === "string")
                    .map(s => s.trim())
                    .filter(Boolean)
            )]
            : ["S", "M", "L", "XL"];

        if (!cleanSizes.length) {
            return res.status(400).json({
                success: false,
                message: "At least one size is required."
            });
        }

        const now = new Date().toISOString();

        const result = db.prepare(`
            INSERT INTO products
            (name, description, price, image, sizes, stock, active, createdAt, updatedAt)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
        `).run(
            name.trim(),
            String(description || ""),
            numericPrice,
            image.trim(),
            JSON.stringify(cleanSizes),
            numericStock,
            now,
            now
        );

        res.status(201).json({
            success: true,
            message: "Product added successfully.",
            product: parseProduct(getProduct(result.lastInsertRowid))
        });

    } catch (error) {
        console.error("Add product error:", error);

        res.status(500).json({
            success: false,
            message: "Could not add product."
        });
    }
});

// ======================================
// ADMIN PRODUCTS — EDIT
// ======================================

app.patch("/api/admin/products/:id", requireAuth, requireAdmin, (req, res) => {
    try {
        const existing = getProduct(req.params.id);

        if (!existing || Number(existing.active) !== 1) {
            return res.status(404).json({
                success: false,
                message: "Active product not found."
            });
        }

        const name = req.body.name ?? existing.name;
        const description = req.body.description ?? existing.description;
        const price = Number(req.body.price ?? existing.price);
        const image = req.body.image ?? existing.image;
        const stock = Number(req.body.stock ?? existing.stock);
        const sizes = req.body.sizes ?? JSON.parse(existing.sizes || "[]");

        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Product name is required."
            });
        }

        if (!Number.isFinite(price) || price <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid price."
            });
        }

        if (!Number.isInteger(stock) || stock < 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid stock."
            });
        }

        if (
            !Array.isArray(sizes) ||
            !sizes.length ||
            sizes.some(size => typeof size !== "string" || !size.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "At least one valid size is required."
            });
        }

        db.prepare(`
            UPDATE products
            SET name = ?, description = ?, price = ?, image = ?,
                sizes = ?, stock = ?, updatedAt = ?
            WHERE id = ? AND active = 1
        `).run(
            name.trim(),
            String(description || ""),
            price,
            String(image || ""),
            JSON.stringify([...new Set(sizes.map(size => size.trim()))]),
            stock,
            new Date().toISOString(),
            req.params.id
        );

        res.json({
            success: true,
            message: "Product updated successfully.",
            product: parseProduct(getProduct(req.params.id))
        });

    } catch (error) {
        console.error("Update product error:", error);

        res.status(500).json({
            success: false,
            message: "Could not update product."
        });
    }
});

// ======================================
// ADMIN PRODUCTS — DELETE
// ======================================

app.delete("/api/admin/products/:id", requireAuth, requireAdmin, (req, res) => {
    try {
        const result = db.prepare(`
            UPDATE products
            SET active = 0, updatedAt = ?
            WHERE id = ? AND active = 1
        `).run(new Date().toISOString(), req.params.id);

        if (!result.changes) {
            return res.status(404).json({
                success: false,
                message: "Active product not found."
            });
        }

        res.json({
            success: true,
            message: "Product removed from the store."
        });

    } catch (error) {
        console.error("Delete product error:", error);

        res.status(500).json({
            success: false,
            message: "Could not delete product."
        });
    }
});

// ======================================
// CREATE ORDER — CASH ON DELIVERY
// ======================================

app.post("/api/orders", requireAuth, (req, res) => {
    try {
        const { customer, items, paymentMethod } = req.body;

        if (!customer || typeof customer !== "object" || Array.isArray(customer)) {
            return res.status(400).json({
                success: false,
                message: "Customer information is required."
            });
        }

        if (typeof customer.name !== "string" || !customer.name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Customer name is required."
            });
        }

        if (!Array.isArray(items) || !items.length || items.length > 100) {
            return res.status(400).json({
                success: false,
                message: "Your cart is empty or invalid."
            });
        }

        if (paymentMethod !== "cash") {
            return res.status(400).json({
                success: false,
                message: "Only Cash on Delivery is currently available."
            });
        }

        const cleanCustomer = {
            name: customer.name.trim().slice(0, 100),
            phone: typeof customer.phone === "string"
                ? customer.phone.trim().slice(0, 40)
                : "",
            address: typeof customer.address === "string"
                ? customer.address.trim().slice(0, 300)
                : "",
            email: req.user.email
        };

        if (!cleanCustomer.phone || !cleanCustomer.address) {
            return res.status(400).json({
                success: false,
                message: "Phone number and delivery address are required."
            });
        }

        const mergedCart = new Map();

        for (const item of items) {
            if (!item || typeof item !== "object") {
                return res.status(400).json({
                    success: false,
                    message: "A product in your cart is invalid."
                });
            }

            const productId = Number(item.id);
            const quantity = Number(item.quantity);
            const size = typeof item.size === "string" ? item.size.trim() : "";

            if (
                !Number.isInteger(productId) || productId < 1 ||
                !Number.isInteger(quantity) || quantity < 1 || quantity > 99 ||
                size.length > 20
            ) {
                return res.status(400).json({
                    success: false,
                    message: "A product in your cart is invalid or unavailable."
                });
            }

            const key = `${productId}::${size}`;
            const current = mergedCart.get(key) || {
                id: productId,
                size,
                quantity: 0
            };

            current.quantity += quantity;

            if (current.quantity > 99) {
                return res.status(400).json({
                    success: false,
                    message: "The quantity for a product cannot exceed 99."
                });
            }

            mergedCart.set(key, current);
        }

        const id = "NR-" + Date.now() + "-" +
            crypto.randomBytes(3).toString("hex").toUpperCase();
        const createdAt = new Date().toISOString();

        // All stock checks, stock deductions and order creation happen
        // in one transaction to prevent overselling.
        const createOrder = db.transaction(() => {
            const safeItems = [];
            const totalQuantityByProduct = new Map();
            let total = 0;

            for (const cartItem of mergedCart.values()) {
                const product = db.prepare(`
                    SELECT id, name, price, sizes, stock
                    FROM products
                    WHERE id = ? AND active = 1
                `).get(cartItem.id);

                if (!product) {
                    throw new Error("A product in your cart is invalid or unavailable.");
                }

                const availableSizes = JSON.parse(product.sizes || "[]");

                if (!availableSizes.includes(cartItem.size)) {
                    throw new Error(
                        `Size ${cartItem.size} is not available for ${product.name}.`
                    );
                }

                const requested = (totalQuantityByProduct.get(product.id) || 0)
                    + cartItem.quantity;

                if (requested > Number(product.stock)) {
                    throw new Error(`${product.name} does not have enough stock.`);
                }

                totalQuantityByProduct.set(product.id, requested);

                safeItems.push({
                    id: product.id,
                    name: product.name,
                    price: product.price,
                    quantity: cartItem.quantity,
                    size: cartItem.size
                });

                total += product.price * cartItem.quantity;
            }

            const updateStock = db.prepare(`
                UPDATE products
                SET stock = stock - ?, updatedAt = ?
                WHERE id = ? AND active = 1 AND stock >= ?
            `);

            for (const [productId, quantity] of totalQuantityByProduct) {
                const result = updateStock.run(
                    quantity,
                    createdAt,
                    productId,
                    quantity
                );

                if (result.changes !== 1) {
                    throw new Error("Stock changed. Please refresh your cart and try again.");
                }
            }

            db.prepare(`
                INSERT INTO orders
                (id, customer, items, total, paymentMethod, createdAt, status, userId)
                VALUES (?, ?, ?, ?, 'cash', ?, 'Pending', ?)
            `).run(
                id,
                JSON.stringify(cleanCustomer),
                JSON.stringify(safeItems),
                total,
                createdAt,
                req.user.id
            );

            return {
                id,
                customer: cleanCustomer,
                items: safeItems,
                total,
                paymentMethod: "cash",
                createdAt,
                status: "Pending"
            };
        });

        const order = createOrder();

        res.status(201).json({
            success: true,
            message: "Order created successfully!",
            order
        });

    } catch (error) {
        console.error("Create order error:", error);

        const clientErrorMessages = [
            "A product in your cart is invalid or unavailable.",
            "does not have enough stock.",
            "Size ",
            "Stock changed."
        ];

        if (clientErrorMessages.some(message =>
            error.message.startsWith(message)
        )) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        res.status(500).json({
            success: false,
            message: "Could not create order."
        });
    }
});

// ======================================
// CUSTOMER ORDERS
// ======================================

app.get("/api/my/orders", requireAuth, (req, res) => {
    try {
        const orders = db.prepare(`
            SELECT * FROM orders
            WHERE userId = ?
            ORDER BY createdAt DESC
        `).all(req.user.id);

        res.json({
            success: true,
            orders
        });

    } catch (error) {
        console.error("Customer orders error:", error);

        res.status(500).json({
            success: false,
            message: "Could not load your orders."
        });
    }
});

// ======================================
// CUSTOMER CANCEL ORDER
// ======================================

app.patch("/api/my/orders/:id/cancel", requireAuth, (req, res) => {
    try {
        const cancelOrder = db.transaction(() => {
            const order = db.prepare(`
                SELECT * FROM orders
                WHERE id = ? AND userId = ?
            `).get(req.params.id, req.user.id);

            if (!order) {
                return { error: "NOT_FOUND" };
            }

            const created = new Date(order.createdAt).getTime();
            const age = Date.now() - created;

            if (
                !Number.isFinite(created) ||
                age < 0 ||
                age > 72 * 60 * 60 * 1000
            ) {
                return { error: "EXPIRED" };
            }

            if (order.status !== "Pending") {
                return { error: "NOT_PENDING" };
            }

            const result = db.prepare(`
                UPDATE orders
                SET status = 'Cancelled'
                WHERE id = ? AND userId = ? AND status = 'Pending'
            `).run(req.params.id, req.user.id);

            if (result.changes !== 1) {
                return { error: "NOT_PENDING" };
            }

            restoreOrderStock(order);

            return { success: true };
        });

        const result = cancelOrder();

        if (result.error === "NOT_FOUND") {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        if (result.error === "EXPIRED") {
            return res.status(403).json({
                success: false,
                message: "The 72-hour cancellation period has expired."
            });
        }

        if (result.error === "NOT_PENDING") {
            return res.status(400).json({
                success: false,
                message: "Only pending orders can be cancelled."
            });
        }

        res.json({
            success: true,
            message: "Your order has been cancelled and stock restored."
        });

    } catch (error) {
        console.error("Cancel order error:", error);

        res.status(500).json({
            success: false,
            message: "Could not cancel order."
        });
    }
});

// ======================================
// ADMIN ORDERS — GET
// ======================================

app.get("/api/orders", requireAuth, requireAdmin, (req, res) => {
    try {
        const orders = db.prepare(`
            SELECT * FROM orders
            ORDER BY createdAt DESC
        `).all();

        res.set("Cache-Control", "no-store");

        res.json({
            success: true,
            orders
        });

    } catch (error) {
        console.error("Admin orders error:", error);

        res.status(500).json({
            success: false,
            message: "Could not load orders."
        });
    }
});

// ======================================
// ADMIN ORDERS — UPDATE STATUS
// ======================================

app.patch("/api/orders/:id/status", requireAuth, requireAdmin, (req, res) => {
    try {
        const allowed = [
            "Pending",
            "Processing",
            "Completed",
            "Cancelled"
        ];

        const { status } = req.body;

        if (!allowed.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status."
            });
        }

        const updateStatus = db.transaction(() => {
            const order = db.prepare(
                "SELECT * FROM orders WHERE id = ?"
            ).get(req.params.id);

            if (!order) {
                return { error: "NOT_FOUND" };
            }

            if (order.status === "Cancelled" && status !== "Cancelled") {
                return { error: "ALREADY_CANCELLED" };
            }

            if (order.status === "Completed" && status === "Cancelled") {
                return { error: "COMPLETED" };
            }

            if (status === "Cancelled" && order.status !== "Cancelled") {
                const result = db.prepare(`
                    UPDATE orders
                    SET status = 'Cancelled'
                    WHERE id = ? AND status = ?
                `).run(req.params.id, order.status);

                if (result.changes !== 1) {
                    return { error: "UPDATE_FAILED" };
                }

                if (order.status === "Pending" || order.status === "Processing") {
                    restoreOrderStock(order);
                }

                return { success: true };
            }

            db.prepare(`
                UPDATE orders SET status = ? WHERE id = ?
            `).run(status, req.params.id);

            return { success: true };
        });

        const result = updateStatus();

        if (result.error === "NOT_FOUND") {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        if (result.error === "ALREADY_CANCELLED") {
            return res.status(400).json({
                success: false,
                message: "A cancelled order cannot be reactivated."
            });
        }

        if (result.error === "COMPLETED") {
            return res.status(400).json({
                success: false,
                message: "A completed order cannot be cancelled here."
            });
        }

        if (result.error === "UPDATE_FAILED") {
            return res.status(409).json({
                success: false,
                message: "Order status changed. Refresh and try again."
            });
        }

        res.json({
            success: true,
            message: "Order status updated."
        });

    } catch (error) {
        console.error("Order status error:", error);

        res.status(500).json({
            success: false,
            message: "Could not update order status."
        });
    }
});

// ======================================
// ADMIN ORDERS — DELETE
// ======================================

app.delete("/api/orders/:id", requireAuth, requireAdmin, (req, res) => {
    try {
        const deleteOrder = db.transaction(() => {
            const order = db.prepare(
                "SELECT * FROM orders WHERE id = ?"
            ).get(req.params.id);

            if (!order) {
                return { error: "NOT_FOUND" };
            }

            // If an active order is deleted, return its reserved stock.
            if (order.status === "Pending" || order.status === "Processing") {
                restoreOrderStock(order);
            }

            const result = db.prepare(
                "DELETE FROM orders WHERE id = ?"
            ).run(req.params.id);

            if (result.changes !== 1) {
                return { error: "NOT_FOUND" };
            }

            return { success: true };
        });

        const result = deleteOrder();

        if (result.error === "NOT_FOUND") {
            return res.status(404).json({
                success: false,
                message: "Order not found."
            });
        }

        res.json({
            success: true,
            message: "Order deleted."
        });

    } catch (error) {
        console.error("Delete order error:", error);

        res.status(500).json({
            success: false,
            message: "Could not delete order."
        });
    }
});

// ======================================
// ERROR HANDLER
// ======================================

app.use((error, req, res, next) => {
    console.error("Server error:", error);

    if (res.headersSent) {
        return next(error);
    }

    if (error.message === "Origin is not allowed by CORS policy.") {
        return res.status(403).json({
            success: false,
            message: "This website origin is not allowed to access the API."
        });
    }

    if (error instanceof multer.MulterError) {
        const message = error.code === "LIMIT_FILE_SIZE"
            ? "Image must be smaller than 5 MB."
            : error.message;

        return res.status(400).json({
            success: false,
            message
        });
    }

    if (
        error.message === "Unsupported image format." ||
        error.message.startsWith("Only JPG")
    ) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }

    res.status(500).json({
        success: false,
        message: "Something went wrong."
    });
});

// ======================================
// UNKNOWN ROUTES
// ======================================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`
    });
});

// ======================================
// START SERVER
// ======================================

app.listen(PORT, () => {
    console.log("----------------------------------");
    console.log("NOIRÉ Database connected!");
    console.log("NOIRÉ Backend is running on port " + PORT + "!");
    console.log("Image upload route: /api/admin/upload");
    console.log("----------------------------------");
});
