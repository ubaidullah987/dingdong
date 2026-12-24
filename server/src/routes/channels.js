import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth } from "../auth.js";

const router = Router();

const channelInclude = {
  members: {
    include: {
      user: {
        select: {
          id: true,
          username: true,
          avatarUrl: true,
          isOnline: true,
          lastSeen: true,
        },
      },
    },
  },
  messages: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    include: {
      sender: { select: { id: true, username: true, avatarUrl: true } },
    },
  },
};

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const channels = await prisma.channel.findMany({
      where: {
        isDirectMessage: true,
        members: { some: { userId: req.user.id } },
      },
      include: channelInclude,
      orderBy: { createdAt: "desc" },
    });

    res.json({ channels });
  } catch (error) {
    next(error);
  }
});

router.post("/dm", async (req, res, next) => {
  try {
    const { targetUserId } = z.object({ targetUserId: z.string().uuid() }).parse(req.body);
    if (targetUserId === req.user.id) {
      return res.status(400).json({ error: "You cannot start a DM with yourself." });
    }

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    });
    if (!target) {
      return res.status(404).json({ error: "User not found." });
    }

    const existing = await prisma.channel.findFirst({
      where: {
        isDirectMessage: true,
        AND: [
          { members: { some: { userId: req.user.id } } },
          { members: { some: { userId: targetUserId } } },
          { members: { every: { userId: { in: [req.user.id, targetUserId] } } } },
        ],
      },
      include: channelInclude,
    });
    if (existing) {
      return res.json({ channel: existing });
    }

    const channel = await prisma.channel.create({
      data: {
        name: `dm-${req.user.id}-${targetUserId}`,
        isPrivate: true,
        isDirectMessage: true,
        members: {
          create: [
            { userId: req.user.id },
            { userId: targetUserId },
          ],
        },
      },
      include: channelInclude,
    });

    res.status(201).json({ channel });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/members", async (req, res, next) => {
  try {
    const channelId = z.string().uuid().parse(req.params.id);
    const membership = await prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId: req.user.id } },
    });
    if (!membership) {
      return res.status(403).json({ error: "You are not a member of this channel." });
    }

    const members = await prisma.channelMember.findMany({
      where: { channelId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
            isOnline: true,
            lastSeen: true,
          },
        },
      },
      orderBy: [{ user: { isOnline: "desc" } }, { user: { username: "asc" } }],
    });

    res.json({
      members: members.map(({ user, role, joinedAt }) => ({ ...user, role, joinedAt })),
    });
  } catch (error) {
    next(error);
  }
});

export default router;