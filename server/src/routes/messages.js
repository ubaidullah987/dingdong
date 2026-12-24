import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth } from "../auth.js";

const router = Router({ mergeParams: true });
const messageInclude = {
  sender: { select: { id: true, username: true, avatarUrl: true } },
};

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const channelId = z.string().uuid().parse(req.params.id);
    const { limit, cursor } = z.object({
      limit: z.coerce.number().int().min(1).max(100).default(30),
      cursor: z.string().uuid().optional(),
    }).parse(req.query);
    const membership = await prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId: req.user.id } },
      select: { id: true },
    });
    if (!membership) return res.status(403).json({ error: "You are not a member of this channel." });

    let before;
    if (cursor) {
      before = await prisma.message.findFirst({
        where: { id: cursor, channelId },
        select: { createdAt: true, id: true },
      });
      if (!before) return res.status(400).json({ error: "Invalid message cursor." });
    }
    const rows = await prisma.message.findMany({
      where: {
        channelId,
        ...(before ? { OR: [
          { createdAt: { lt: before.createdAt } },
          { createdAt: before.createdAt, id: { lt: before.id } },
        ] } : {}),
      },
      include: messageInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const messages = rows.slice(0, limit).reverse();
    res.json({
      messages,
      hasMore,
      nextCursor: hasMore && messages.length ? messages[0].id : null,
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/:messageId", async (req, res, next) => {
  try {
    const { channelId, messageId } = z.object({
      channelId: z.string().uuid(),
      messageId: z.string().uuid(),
    }).parse({ channelId: req.params.id, messageId: req.params.messageId });
    const { content } = z.object({ content: z.string().trim().min(1).max(5000) }).parse(req.body);
    const membership = await prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId: req.user.id } },
      select: { id: true },
    });
    if (!membership) return res.status(403).json({ error: "You are not a member of this channel." });
    const message = await prisma.message.findFirst({
      where: { id: messageId, channelId },
    });
    if (!message) return res.status(404).json({ error: "Message not found." });
    if (message.senderId !== req.user.id) return res.status(403).json({ error: "You can only edit your own messages." });
    const updated = await prisma.message.update({
      where: { id: message.id },
      data: { content, editedAt: new Date() },
      include: messageInclude,
    });
    res.json({ message: updated });
  } catch (error) {
    next(error);
  }
});

router.delete("/:messageId", async (req, res, next) => {
  try {
    const { channelId, messageId } = z.object({
      channelId: z.string().uuid(),
      messageId: z.string().uuid(),
    }).parse({ channelId: req.params.id, messageId: req.params.messageId });
    const membership = await prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId: req.user.id } },
      select: { id: true },
    });
    if (!membership) return res.status(403).json({ error: "You are not a member of this channel." });
    const message = await prisma.message.findFirst({
      where: { id: messageId, channelId },
    });
    if (!message) return res.status(404).json({ error: "Message not found." });
    if (message.senderId !== req.user.id) return res.status(403).json({ error: "You can only delete your own messages." });
    const updated = await prisma.message.update({
      where: { id: message.id },
      data: { isDeleted: true, content: "" },
      include: messageInclude,
    });
    res.json({ message: updated });
  } catch (error) {
    next(error);
  }
});

export default router;
