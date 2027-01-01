import express from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../prisma.js";
import {
  signToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
} from "../auth.js";
import { sendVerificationEmail } from "../mailer.js";

const router = express.Router();

// In-memory store for pre-signup email verification codes: email -> { code, expiresAt, verified }
const pendingEmailCodes = new Map();

function generateCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    isOnline: user.isOnline,
    lastSeen: user.lastSeen,
    createdAt: user.createdAt,
    isVerified: user.isVerified,
  };
}

// POST /api/auth/send-signup-code
router.post("/send-signup-code", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: "Email is required." });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing && existing.isVerified) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists." });
    }

    const code = generateCode();
    const expiresAt = Date.now() + 15 * 60 * 1000;

    pendingEmailCodes.set(normalizedEmail, {
      code,
      expiresAt,
      verified: false,
    });

    await sendVerificationEmail(normalizedEmail, code);

    return res.json({
      message: "Verification code sent to your email.",
      email: normalizedEmail,
    });
  } catch (err) {
    console.error("Send signup code error:", err);
    return res.status(500).json({ error: "Failed to send verification code." });
  }
});

// POST /api/auth/verify-signup-code
router.post("/verify-signup-code", async (req, res) => {
  try {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ error: "Email and code are required." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const entry = pendingEmailCodes.get(normalizedEmail);

    if (!entry) {
      return res.status(400).json({
        error: "No verification code found for this email. Click 'send code' first.",
      });
    }

    if (Date.now() > entry.expiresAt) {
      pendingEmailCodes.delete(normalizedEmail);
      return res.status(400).json({
        error: "Verification code expired. Please request a new one.",
      });
    }

    if (entry.code !== String(code).trim()) {
      return res.status(400).json({ error: "Invalid verification code." });
    }

    pendingEmailCodes.set(normalizedEmail, { ...entry, verified: true });
    return res.json({ verified: true, email: normalizedEmail });
  } catch (err) {
    console.error("Verify signup code error:", err);
    return res.status(500).json({ error: "Failed to verify code." });
  }
});

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: "All fields are required." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedUsername = username.trim();

    // 1. Check if the email already exists
    const existingByEmail = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingByEmail) {
      if (existingByEmail.isVerified) {
        return res
          .status(409)
          .json({ error: "An account with this email already exists." });
      }

      // Check that the requested username isn't taken by a DIFFERENT user
      const usernameTaken = await prisma.user.findFirst({
        where: {
          username: trimmedUsername,
          NOT: { id: existingByEmail.id },
        },
      });
      if (usernameTaken) {
        return res.status(409).json({ error: "That username is already taken." });
      }

      // Require email verification before completing registration
      const pending = pendingEmailCodes.get(normalizedEmail);
      if (!pending || !pending.verified || Date.now() > pending.expiresAt) {
        return res.status(400).json({
          error: "Please verify your account.",
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const updatedUser = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: {
          username: trimmedUsername,
          passwordHash,
          isVerified: true,
          verificationToken: null,
          verificationExpires: null,
        },
      });

      pendingEmailCodes.delete(normalizedEmail);

      const token = signToken(updatedUser.id);
      setAuthCookie(res, token);
      return res.status(200).json({ user: sanitizeUser(updatedUser) });
    }

    // 2. Email is brand new — make sure the username isn't taken by anyone else
    const existingByUsername = await prisma.user.findUnique({
      where: { username: trimmedUsername },
    });

    if (existingByUsername) {
      return res.status(409).json({ error: "That username is already taken." });
    }

    // 3. Require email verification via /send-signup-code and /verify-signup-code
    const pending = pendingEmailCodes.get(normalizedEmail);
    if (!pending || !pending.verified || Date.now() > pending.expiresAt) {
      return res.status(400).json({
        error: "Please verify your account.",
      });
    }

    // 4. Create the verified user and log them in
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        username: trimmedUsername,
        email: normalizedEmail,
        passwordHash,
        isVerified: true,
        verificationToken: null,
        verificationExpires: null,
      },
    });

    pendingEmailCodes.delete(normalizedEmail);

    const token = signToken(user.id);
    setAuthCookie(res, token);
    return res.status(201).json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({
      error: err.message || "Registration failed. Please try again.",
    });
  }
});

// POST /api/auth/verify-email
router.post("/verify-email", async (req, res) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res
        .status(400)
        .json({ error: "Email and verification code are required." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    if (user.isVerified) {
      const token = signToken(user.id);
      setAuthCookie(res, token);
      return res.json({ user: sanitizeUser(user) });
    }

    if (
      !user.verificationToken ||
      user.verificationToken !== String(code).trim()
    ) {
      return res.status(400).json({ error: "Invalid verification code." });
    }

    if (!user.verificationExpires || user.verificationExpires < new Date()) {
      return res.status(400).json({
        error: "Verification code has expired. Please request a new one.",
      });
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        isVerified: true,
        verificationToken: null,
        verificationExpires: null,
      },
    });

    const token = signToken(updatedUser.id);
    setAuthCookie(res, token);
    return res.json({ user: sanitizeUser(updatedUser) });
  } catch (err) {
    console.error("Verify email error:", err);
    return res
      .status(500)
      .json({ error: "Verification failed. Please try again." });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ error: "Email and password are required." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        error: "Please verify your email first.",
        needsVerification: true,
        email: user.email,
      });
    }

    const token = signToken(user.id);
    setAuthCookie(res, token);
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
});

// POST /api/auth/resend-verification
router.post("/resend-verification", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    if (user.isVerified) {
      return res.status(400).json({ error: "This email is already verified." });
    }

    const code = generateCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        verificationToken: code,
        verificationExpires: expiresAt,
      },
    });

    await sendVerificationEmail(user.email, code);

    return res.json({
      message: "New verification code sent",
      email: user.email,
    });
  } catch (err) {
    console.error("Resend verification error:", err);
    return res
      .status(500)
      .json({ error: "Failed to resend verification code." });
  }
});

// POST /api/auth/forgot-password
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: "Email is required." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // Return a generic message even if the email doesn't exist (prevents email enumeration)
    if (!user) {
      return res.json({
        message: "If that email exists, a 6-digit reset code has been sent.",
      });
    }

    const code = generateCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        verificationToken: code,
        verificationExpires: expiresAt,
      },
    });

    await sendVerificationEmail(user.email, code);

    return res.json({
      message: "If that email exists, a 6-digit reset code has been sent.",
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return res.status(500).json({ error: "Failed to send reset code." });
  }
});

// POST /api/auth/reset-password
router.post("/reset-password", async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;

    if (!email || !code || !newPassword) {
      return res
        .status(400)
        .json({ error: "Email, reset code, and new password are required." });
    }

    if (String(newPassword).length < 8) {
      return res
        .status(400)
        .json({ error: "New password must be at least 8 characters long." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    if (
      !user.verificationToken ||
      user.verificationToken !== String(code).trim()
    ) {
      return res.status(400).json({ error: "Invalid reset code." });
    }

    if (!user.verificationExpires || user.verificationExpires < new Date()) {
      return res.status(400).json({
        error: "Reset code has expired. Please request a new one.",
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        isVerified: true,
        verificationToken: null,
        verificationExpires: null,
      },
    });

    return res.json({ message: "Password updated! You can sign in now." });
  } catch (err) {
    console.error("Reset password error:", err);
    return res
      .status(500)
      .json({ error: "Failed to reset password. Please try again." });
  }
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

// GET /api/auth/me
router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
