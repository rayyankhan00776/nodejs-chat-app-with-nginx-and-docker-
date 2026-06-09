import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { Server } from "socket.io";

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDirectory = path.join(__dirname, "public");

const PORT = Number(process.env.PORT || 3000);
const MONGODB_URI = process.env.MONGODB_URI;
const MESSAGE_HISTORY_LIMIT = Number(process.env.MESSAGE_HISTORY_LIMIT || 50);

const messageSchema = new mongoose.Schema(
  {
    user: {
      type: String,
      required: true,
      trim: true,
      maxlength: 24,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
  },
  {
    timestamps: true,
  }
);

const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);

app.use(express.static(publicDirectory));

app.get("/healthz", (_request, response) => {
  response.json({
    ok: true,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

function formatMessage(message) {
  return {
    id: String(message._id),
    user: message.user,
    text: message.text,
    createdAt: message.createdAt instanceof Date ? message.createdAt.toISOString() : new Date(message.createdAt).toISOString(),
  };
}

async function sendRecentMessages(socket) {
  const messages = await Message.find().sort({ createdAt: -1 }).limit(MESSAGE_HISTORY_LIMIT).lean();
  socket.emit("chat history", messages.reverse().map(formatMessage));
}

io.on("connection", async (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  try {
    await sendRecentMessages(socket);
  } catch (error) {
    console.error("Failed to load chat history:", error);
    socket.emit("chat history", []);
  }

  socket.on("chat message", async (payload = {}) => {
    const user = String(payload.user || "").trim().slice(0, 24);
    const text = String(payload.text || "").trim().slice(0, 400);

    if (!user || !text) {
      return;
    }

    try {
      const storedMessage = await Message.create({ user, text });
      io.emit("chat message", formatMessage(storedMessage));
    } catch (error) {
      console.error("Failed to save chat message:", error);
      socket.emit("chat error", { message: "Message could not be saved right now." });
    }
  });

  socket.on("disconnect", () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

async function startServer() {
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is missing. Add it to your .env file.");
  }

  await mongoose.connect(MONGODB_URI);

  server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Server failed to start:", error);
  process.exit(1);
});