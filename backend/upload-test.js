
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

const uploadsDir = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use("/uploads", express.static(uploadsDir));

const allowedTypes = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif"
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        cb(null, crypto.randomBytes(16).toString("hex") + allowedTypes[file.mimetype]);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (!allowedTypes[file.mimetype]) {
            return cb(new Error("Unsupported image format."));
        }
        cb(null, true);
    }
});

app.get("/api/status", (req, res) => {
    res.json({
        success: true,
        message: "NOIRÉ Upload Test Server is running."
    });
});

app.post("/api/admin/upload", upload.single("image"), (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: "No image selected."
        });
    }

    res.json({
        success: true,
        imageUrl: `http://localhost:${PORT}/uploads/${req.file.filename}`
    });
});

app.listen(PORT, () => {
    console.log("NOIRÉ UPLOAD TEST SERVER");
    console.log("Running on port " + PORT);
    console.log("POST /api/admin/upload READY");
});
