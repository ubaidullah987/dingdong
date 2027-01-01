import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendVerificationEmail(toEmail, code) {
  const { error } = await resend.emails.send({
    from: `DingDong <noreply@${process.env.EMAIL_DOMAIN}>`,
    to: toEmail,
    subject: 'Your DingDong Verification Code',
    text: `Your verification code is: ${code}`,
    html: `<p>Your DingDong verification code is: <strong>${code}</strong></p>`,
  });

  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
}
