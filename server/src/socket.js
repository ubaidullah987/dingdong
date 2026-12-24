import { Server } from "socket.io";
import { z } from "zod";
import { verifyToken } from "./auth.js";
import { prisma } from "./prisma.js";

const onlineSockets = new Map();
const messageSchema = z.object({
  channelId: z.string().uuid(),
  content: z.string().trim().max(5000).default(""),
  attachmentUrl: z.string().startsWith("/uploads/").max(2000).optional(),
}).refine((value) => value.content.length > 0 || Boolean(value.attachmentUrl), "A message cannot be empty.");

export function attachSocketServer(httpServer, clientOrigin) {
  const io = new Server(httpServer, {
    cors: { origin: clientOrigin, credentials: true },
  });

  io.use(async (socket, next) => {
    try {
      const cookie = socket.handshake.headers.cookie ?? "";
      const token = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("chat_token="))?.slice("chat_token=".length);
      if (!token) return next(new Error("Authentication required."));
      const userId = verifyToken(decodeURIComponent(token));
      const userExists = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
      if (!userExists) return next(new Error("Authentication required."));
      socket.data.userId = userId;
      next();
    } catch {
      next(new Error("Authentication required."));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.data.userId;
    const sockets = onlineSockets.get(userId) ?? new Set();
    const firstConnection = sockets.size === 0;
    sockets.add(socket.id);
    onlineSockets.set(userId, sockets);
    try {
      if (firstConnection) {
        const user = await prisma.user.update({
          where: { id: userId },
          data: { isOnline: true },
          select: { id: true, username: true, isOnline: true, lastSeen: true },
        });
        io.emit("user_status_change", user);
      }
    } catch (error) {
      console.error("Could not update online presence:", error);
    }

    socket.on("join_channel", async (channelId) => {
      const parsed = z.string().uuid().safeParse(channelId);
      if (!parsed.success) return socket.emit("socket_error", { error: "Invalid channel ID." });
      try {
        const member = await prisma.channelMember.findUnique({
          where: { channelId_userId: { channelId: parsed.data, userId } },
          select: { id: true },
        });
        if (!member) return socket.emit("socket_error", { error: "Channel membership required." });
        await socket.join(parsed.data);
      } catch (error) {
        console.error("Could not join channel:", error);
        socket.emit("socket_error", { error: "Could not join channel." });
      }
    });

    socket.on("leave_channel", (channelId) => {
      if (typeof channelId === "string") socket.leave(channelId);
    });

    socket.on("send_message", async (payload) => {
      const parsed = messageSchema.safeParse(payload);
      if (!parsed.success) return socket.emit("socket_error", { error: "Message content is invalid." });
      try {
        const member = await prisma.channelMember.findUnique({
          where: { channelId_userId: { channelId: parsed.data.channelId, userId } },
          select: { id: true },
        });
        if (!member) return socket.emit("socket_error", { error: "Channel membership required." });
        const message = await prisma.message.create({
          data: {
            channelId: parsed.data.channelId,
            senderId: userId,
            content: parsed.data.content,
            attachmentUrl: parsed.data.attachmentUrl,
          },
          include: { sender: { select: { id: true, username: true, avatarUrl: true } } },
        });
        io.to(parsed.data.channelId).emit("new_message", message);
        socket.to(parsed.data.channelId).emit("user_stopped_typing", { userId });
      } catch (error) {
        console.error("Could not send message:", error);
        socket.emit("socket_error", { error: "Could not send message." });
      }
    });

    socket.on("edit_message", async (payload) => {
      const parsed = z.object({
        channelId: z.string().uuid(),
        messageId: z.string().uuid(),
        content: z.string().trim().min(1).max(5000),
      }).safeParse(payload);
      if (!parsed.success) return socket.emit("socket_error", { error: "Edit request is invalid." });
      try {
        const member = await prisma.channelMember.findUnique({
          where: { channelId_userId: { channelId: parsed.data.channelId, userId } },
          select: { id: true },
        });
        if (!member) return socket.emit("socket_error", { error: "Channel membership required." });
        const message = await prisma.message.findFirst({
          where: { id: parsed.data.messageId, channelId: parsed.data.channelId },
        });
        if (!message || message.senderId !== userId) return socket.emit("socket_error", { error: "You can only edit your own messages." });
        const updated = await prisma.message.update({
          where: { id: message.id },
          data: { content: parsed.data.content, editedAt: new Date() },
          include: { sender: { select: { id: true, username: true, avatarUrl: true } } },
        });
        io.to(parsed.data.channelId).emit("message_updated", updated);
      } catch (error) {
        console.error("Could not edit message:", error);
        socket.emit("socket_error", { error: "Could not edit message." });
      }
    });

    socket.on("delete_message", async (payload) => {
      const parsed = z.object({
        channelId: z.string().uuid(),
        messageId: z.string().uuid(),
      }).safeParse(payload);
      if (!parsed.success) return socket.emit("socket_error", { error: "Delete request is invalid." });
      try {
        const member = await prisma.channelMember.findUnique({
          where: { channelId_userId: { channelId: parsed.data.channelId, userId } },
          select: { id: true },
        });
        if (!member) return socket.emit("socket_error", { error: "Channel membership required." });
        const message = await prisma.message.findFirst({
          where: { id: parsed.data.messageId, channelId: parsed.data.channelId },
        });
        if (!message || message.senderId !== userId) return socket.emit("socket_error", { error: "You can only delete your own messages." });
        const updated = await prisma.message.update({
          where: { id: message.id },
          data: { isDeleted: true, content: "" },
          include: { sender: { select: { id: true, username: true, avatarUrl: true } } },
        });
        io.to(parsed.data.channelId).emit("message_updated", updated);
      } catch (error) {
        console.error("Could not delete message:", error);
        socket.emit("socket_error", { error: "Could not delete message." });
      }
    });

    socket.on("typing_start", async (channelId) => {
      if (typeof channelId !== "string" || !socket.rooms.has(channelId)) return;
      try {
        const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, username: true } });
        if (user) socket.to(channelId).emit("user_typing", user);
      } catch (error) {
        console.error("Could not broadcast typing status:", error);
      }
    });

    socket.on("typing_stop", (channelId) => {
      if (typeof channelId === "string" && socket.rooms.has(channelId)) {
        socket.to(channelId).emit("user_stopped_typing", { userId });
      }
    });

    socket.on("disconnect", async () => {
      const activeSockets = onlineSockets.get(userId);
      if (!activeSockets) return;
      activeSockets.delete(socket.id);
      if (activeSockets.size > 0) return;
      onlineSockets.delete(userId);
      try {
        const user = await prisma.user.update({
          where: { id: userId },
          data: { isOnline: false, lastSeen: new Date() },
          select: { id: true, username: true, isOnline: true, lastSeen: true },
        });
        const remainingSockets = onlineSockets.get(userId);
        if (remainingSockets?.size) {
          const currentUser = await prisma.user.update({
            where: { id: userId },
            data: { isOnline: true },
            select: { id: true, username: true, isOnline: true, lastSeen: true },
          });
          io.emit("user_status_change", currentUser);
        } else {
          io.emit("user_status_change", user);
        }
      } catch (error) {
        console.error("Could not update offline presence:", error);
      }
    });
  });
  return io;
}
