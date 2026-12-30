// POST /api/auth/register
router.post("/register", async (req, res) => {
  let createdUserId = null;

  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: "All fields are required." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedUsername = username.trim();

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { username: trimmedUsername }],
      },
    });

    if (existing) {
      // Only block if the account is already verified
      if (existing.isVerified) {
        return res.status(409).json({
          error:
            existing.email === normalizedEmail
              ? "An account with this email already exists."
              : "That username is already taken.",
        });
      }

      // If it exists but is unverified, refresh the code and resend
      const code = generateCode();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      const passwordHash = await bcrypt.hash(password, 10);

      await prisma.user.update({
        where: { id: existing.id },
        data: {
          username: trimmedUsername,
          passwordHash,
          verificationToken: code,
          verificationExpires: expiresAt,
        },
      });

      await sendVerificationEmail(existing.email, code);

      return res.status(200).json({
        message: "Verification code resent",
        email: existing.email,
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const code = generateCode();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const user = await prisma.user.create({
      data: {
        username: trimmedUsername,
        email: normalizedEmail,
        passwordHash,
        isVerified: false,
        verificationToken: code,
        verificationExpires: expiresAt,
      },
    });
    createdUserId = user.id;

    await sendVerificationEmail(user.email, code);

    return res.status(201).json({
      message: "Verification code sent",
      email: user.email,
    });
  } catch (err) {
    // Clean up newly created user if sending the email failed
    if (createdUserId) {
      await prisma.user.delete({ where: { id: createdUserId } }).catch(() => {});
    }
    console.error("Register error:", err);
    return res.status(500).json({ error: err.message || "Registration failed. Please try again." });
  }
});
