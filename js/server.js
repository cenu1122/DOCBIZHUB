
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const path = require("path");

const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand
} = require("@aws-sdk/client-s3");

const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const app = express();

app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || "http://localhost:5500"
}));

app.use(express.json({ limit: "20kb" }));

const MAX_SIZE = 1024 * 1024 * 1024;

const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY
  }
});

const bucket = process.env.R2_BUCKET;

app.post("/api/upload-url", async (req, res) => {
  try {
    const { filename, contentType, size } = req.body;

    if (!filename || !Number.isFinite(size) ||
        size <= 0 || size > MAX_SIZE) {
      return res.status(400).json({ error: "Invalid file or size." });
    }

    const safeName = path.basename(filename).replace(/[^\w.-]/g, "_");
    const key = "uploads/" + crypto.randomUUID() + "-" + safeName;
    const type = contentType || "application/octet-stream";

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: type
    });

    const uploadUrl = await getSignedUrl(s3, command, {
      expiresIn: 3600
    });

    res.json({ uploadUrl, key });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create upload URL." });
  }
});

app.post("/api/download-url", async (req, res) => {
  try {
    const { key, filename } = req.body;

    if (typeof key !== "string" || !key.startsWith("uploads/")) {
      return res.status(400).json({ error: "Invalid file key." });
    }

    const safeName = path.basename(filename || "download");

    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition:
        "attachment; filename*=UTF-8''" + encodeURIComponent(safeName)
    });

    const downloadUrl = await getSignedUrl(s3, command, {
      expiresIn: 604800
    });

    res.json({ downloadUrl });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create download URL." });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("DOCBIZHUB storage server running on port " + PORT);
});
