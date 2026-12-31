import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  connectionTimeout: 10000,
});

export async function sendVerificationEmail(toEmail, code) {
  await transporter.sendMail({
    from: `"DingDong" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject: 'Your DingDong Verification Code',
    text: `Your verification code is: ${code}`,
    html: `<p>Your DingDong verification code is: <strong>${code}</strong></p>`,
  });
}
