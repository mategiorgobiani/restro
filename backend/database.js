const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(__dirname, "noire.db"));

db.pragma("foreign_keys = ON");

// USERS — existing accounts are preserved
db.prepare(`
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        passwordHash TEXT NOT NULL,
        createdAt TEXT NOT NULL
    )
`).run();

// Add role to existing users without deleting anything
const userColumns = db.prepare("PRAGMA table_info(users)").all();

if (!userColumns.some(column => column.name === "role")) {
    db.prepare(`
        ALTER TABLE users
        ADD COLUMN role TEXT NOT NULL DEFAULT 'customer'
    `).run();
}

// SESSIONS
db.prepare(`
    CREATE TABLE IF NOT EXISTS sessions (
        tokenHash TEXT PRIMARY KEY,
        userId TEXT NOT NULL,
        expiresAt TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    )
`).run();

// ORDERS — preserve existing orders and add missing columns
db.prepare(`
    CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        customer TEXT NOT NULL,
        items TEXT NOT NULL,
        total REAL NOT NULL,
        paymentMethod TEXT,
        createdAt TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pending',
        userId TEXT,
        FOREIGN KEY (userId) REFERENCES users(id)
    )
`).run();

const orderColumns = db.prepare("PRAGMA table_info(orders)").all();

if (!orderColumns.some(column => column.name === "status")) {
    db.prepare(`
        ALTER TABLE orders
        ADD COLUMN status TEXT NOT NULL DEFAULT 'Pending'
    `).run();
}

if (!orderColumns.some(column => column.name === "userId")) {
    db.prepare(`
        ALTER TABLE orders
        ADD COLUMN userId TEXT REFERENCES users(id)
    `).run();
}

// PRODUCTS
db.prepare(`
    CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        price REAL NOT NULL,
        image TEXT NOT NULL DEFAULT '',
        sizes TEXT NOT NULL DEFAULT '["S","M","L","XL"]',
        stock INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
    )
`).run();

// Add the original NOIRÉ products only if the products table is empty
const productCount = db.prepare(
    "SELECT COUNT(*) AS count FROM products"
).get().count;

if (productCount === 0) {
    const now = new Date().toISOString();

    const insertProduct = db.prepare(`
        INSERT INTO products
        (id, name, description, price, image, sizes, stock, active, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const seedProducts = db.transaction(() => {
        insertProduct.run(
            1,
            "Essential Oversized Tee",
            "Essential NOIRÉ oversized streetwear T-shirt.",
            89,
            "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=1000",
            JSON.stringify(["S", "M", "L", "XL"]),
            50,
            now,
            now
        );

        insertProduct.run(
            2,
            "Urban Street Jacket",
            "Modern streetwear jacket.",
            189,
            "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=1000",
            JSON.stringify(["S", "M", "L", "XL"]),
            25,
            now,
            now
        );

        insertProduct.run(
            3,
            "Daily Essential Hoodie",
            "Everyday NOIRÉ streetwear hoodie.",
            149,
            "https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=1000",
            JSON.stringify(["S", "M", "L", "XL"]),
            30,
            now,
            now
        );
    });

    seedProducts();
}

// INDEXES
db.prepare(`
    CREATE INDEX IF NOT EXISTS idx_orders_userId
    ON orders(userId)
`).run();

db.prepare(`
    CREATE INDEX IF NOT EXISTS idx_sessions_userId
    ON sessions(userId)
`).run();

console.log("NOIRÉ Database connected!");
console.log("Users, sessions, orders and products are ready.");

module.exports = db;
