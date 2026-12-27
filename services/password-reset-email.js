export async function sendPasswordResetEmail({ user, url }) {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.PASSWORD_RESET_FROM,
        to: [user.email],
        subject: "Reset your KrishiHaat password",
        text: `Reset your password using this link within 30 minutes:\n\n${url}\n\nIf you did not request this, ignore this email.`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) console.error("Password reset email delivery failed", response.status);
  } catch {
    // Provider errors can contain recipient addresses or reset links.
    console.error("Password reset email delivery failed");
  }
}
