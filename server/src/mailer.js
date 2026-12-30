import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendVerificationEmail(toEmail, code) {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  const { error } = await resend.emails.send({
    from: process.env.RESEND_FROM_EMAIL || "DingDong <onboarding@resend.dev>",
    to: toEmail,
    subject: "Verify your DingDong account",
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: auto;">
        <h2>Welcome to DingDong</h2>
        <p>Enter this 6-digit code to verify your email address:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 6px; padding: 16px; background: #f4f4f5; text-align: center; border-radius: 8px;">
          ${code}
        </div>
        <p style="color: #666; font-size: 13px; margin-top: 16px;">This code expires in 15 minutes.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
}