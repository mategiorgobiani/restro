
require("dotenv").config();

const Database = require("better-sqlite3");
const path = require("path");
const { pool, initDatabase } = require("./database-postgres");

const sqlite = new Database(path.join(__dirname, "noire.db"));

async function migrate() {
    try {
        await initDatabase();

        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const users = sqlite.prepare("SELECT * FROM users").all();
            const sessions = sqlite.prepare("SELECT * FROM sessions").all();
            const orders = sqlite.prepare("SELECT * FROM orders").all();
            const products = sqlite.prepare("SELECT * FROM products").all();

            for (const u of users) {
                await client.query(`
                    INSERT INTO users
                    (id, name, email, "passwordHash", role, "createdAt")
                    VALUES ($1, $2, $3, $4, $5, $6)
                    ON CONFLICT (id) DO NOTHING
                `, [u.id, u.name, u.email, u.passwordHash, u.role || "customer", u.createdAt]);
            }

            for (const s of sessions) {
                await client.query(`
                    INSERT INTO sessions
                    ("tokenHash", "userId", "expiresAt", "createdAt")
                    VALUES ($1, $2, $3, $4)
                    ON CONFLICT ("tokenHash") DO NOTHING
                `, [s.tokenHash, s.userId, s.expiresAt, s.createdAt]);
            }

            for (const o of orders) {
                await client.query(`
                    INSERT INTO orders
                    (id, customer, items, total, "paymentMethod", "createdAt", status, "userId")
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    ON CONFLICT (id) DO NOTHING
                `, [o.id, o.customer, o.items, o.total, o.paymentMethod, o.createdAt, o.status || "Pending", o.userId]);
            }

            for (const p of products) {
                await client.query(`
                    INSERT INTO products
                    (id, name, description, price, image, sizes, stock, active, "createdAt", "updatedAt")
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                    ON CONFLICT (id) DO NOTHING
                `, [p.id, p.name, p.description, p.price, p.image, p.sizes, p.stock, p.active, p.createdAt, p.updatedAt]);
            }

            await client.query(`
                SELECT setval(
                    pg_get_serial_sequence('products', 'id'),
                    COALESCE((SELECT MAX(id) FROM products), 1),
                    true
                )
            `);

            await client.query("COMMIT");

            console.log("Migration completed!");
            console.log("Users:", users.length);
            console.log("Sessions:", sessions.length);
            console.log("Orders:", orders.length);
            console.log("Products:", products.length);
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error("Migration failed:", error.message);
    } finally {
        sqlite.close();
        await pool.end();
    }
}

migrate();
