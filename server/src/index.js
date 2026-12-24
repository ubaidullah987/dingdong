import "dotenv/config";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import http from "node:http";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import multer from "multer";
import authRoutes from "./routes/auth.js";
import channelRoutes from "./routes/channels.js";
import messageRoutes from "./routes/messages.js";
import userRoutes from "./routes/users.js";
import { requireAuth } from "./auth.js";
import { attachSocketServer } from "./socket.js";
import { prisma } from "./prisma.js";

const app = express();
const server = http.createServer(app);
const clientOrigin = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(rootDir, "../uploads");
mkdirSync(uploadsDir, { recursive: true });

app.use(cors({ origin: clientOrigin, credentials: true }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/uploads", express.static(uploadsDir));

app.get("/", (req, res) => {
  res.send("Local Chat Server is Running!");
});
app.use("/api/auth", authRoutes);
app.use("/api/channels/:id/messages", messageRoutes);
app.use("/api/channels", channelRoutes);
app.use("/api/users", userRoutes);

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_req, file, callback) => {
    const safeExtension = path.extname(file.originalname).toLowerCase().slice(0, 10);
    callback(null, `${randomUUID()}${safeExtension}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!["image/jpeg", "image/png", "image/gif", "image/webp"].includes(file.mimetype)) {
      return callback(new Error("Only JPEG, PNG, GIF, or WebP images are allowed."));
    }
    callback(null, true);
  },
});
app.post("/api/uploads", requireAuth, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose an image to upload." });
  res.status(201).json({ attachmentUrl: `/uploads/${req.file.filename}` });
});

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) return res.status(400).json({ error: error.message });
  if (error?.message?.startsWith("Only JPEG, PNG, GIF, or WebP images are allowed.")) {
    return res.status(400).json({ error: error.message });
  }
  if (error?.name === "ZodError") return res.status(400).json({ error: error.issues[0]?.message ?? "Invalid request." });
  if (error?.code === "P2003" || error?.code === "P2025") return res.status(404).json({ error: "The requested resource was not found." });
  console.error(error);
  res.status(500).json({ error: "An unexpected server error occurred." });
});

attachSocketServer(server, clientOrigin);
const port = Number(process.env.PORT ?? 4000);
server.listen(port, () => console.log(`Chat server listening on http://localhost:${port}`));

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}
