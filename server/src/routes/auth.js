import { Router } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { clearAuthCookie, requireAuth, setAuthCookie, signToken } from "../auth.js";

const router = Router();
const registerSchema = z.object({
  username: z.string().trim().min(2).max(24).regex(/^[a-zA-Z0-9_-]+$/),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
});
const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(72),
});
const publicUser = { id: true, username: true, email: true, avatarUrl: true, isOnline: true, lastSeen: true, createdAt: true };

router.post("/register", async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.$transaction(
      async (tx) => {
        const created = await tx.user.create({
          data: { username: input.username, email: input.email.toLowerCase(), passwordHash },
          select: publicUser,
        });
        const general = await tx.channel.findFirst({ where: { name: "general", isDirectMessage: false } });
        if (general) {
          await tx.channelMember.create({ data: { channelId: general.id, userId: created.id } });
        }
        return created;
      },
      {
        maxWait: 10000, // wait up to 10s to acquire a connection (default: 2000)
        timeout: 15000, // allow up to 15s for the transaction to run (default: 5000)
      }
    );
    setAuthCookie(res, signToken(user.id));
    res.status(201).json({ user });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ error: "That username or email is already in use." });
    next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    setAuthCookie(res, signToken(user.id));
    const { passwordHash, ...profile } = user;
    res.json({ user: profile });
  } catch (error) {
    next(error);
  }
});

router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

export default router;