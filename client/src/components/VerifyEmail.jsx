import { useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

export default function VerifyEmail({ email, isSignup = false, onVerified, onBack }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function handleVerify(e) {
    e.preventDefault();
    setError("");
    setMessage("");

    const trimmed = code.trim();
    if (trimmed.length !== 6) {
      setError("Enter the 6-digit verification code.");
      return;
    }

    setLoading(true);
    try {
      const verifyUrl = isSignup
        ? "/api/auth/verify-signup-code"
        : "/api/auth/verify-email";

      const res = await fetch(`${API_URL}${verifyUrl}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, code: trimmed }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Verification failed.");
        return;
      }

      onVerified(data.user);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError("");
    setMessage("");
    setResending(true);

    try {
      const resendUrl = isSignup
        ? "/api/auth/send-signup-code"
        : "/api/auth/resend-verification";

      const res = await fetch(`${API_URL}${resendUrl}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not resend code.");
        return;
      }

      setMessage("A new 6-digit code has been sent to your email.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <div style={styles.logo}>D</div>
        <h2 style={styles.title}>Check your email</h2>
        <p style={styles.subtitle}>
          We sent a 6-digit verification code to <strong>{email}</strong>.
        </p>

        <form onSubmit={handleVerify} style={styles.form}>
          <label htmlFor="verify-code" style={styles.label}>
            Verification code
          </label>
          <input
            id="verify-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            style={styles.input}
            autoFocus
          />

          {error && <p style={styles.error}>{error}</p>}
          {message && <p style={styles.success}>{message}</p>}

          <button type="submit" disabled={loading} style={styles.primaryBtn}>
            {loading ? "Verifying..." : "Verify"}
          </button>
        </form>

        <div style={styles.footer}>
          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            style={styles.linkBtn}
          >
            {resending ? "Sending..." : "Resend code"}
          </button>
          <span style={styles.separator}>|</span>
          <button type="button" onClick={onBack} style={styles.linkBtn}>
            {isSignup ? "Back to sign up" : "Back to sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  wrapper: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#0f1016",
    padding: "16px",
  },
  card: {
    width: "100%",
    maxWidth: "400px",
    background: "#181a24",
    border: "1px solid #2a2d3d",
    borderRadius: "8px",
    padding: "32px 24px",
    color: "#f4f4f8",
    textAlign: "center",
  },
  logo: {
    width: "40px",
    height: "40px",
    borderRadius: "8px",
    background: "#4f46e5",
    color: "#ffffff",
    fontWeight: "700",
    fontSize: "20px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: "16px",
  },
  title: {
    margin: "0 0 8px",
    fontSize: "22px",
    fontWeight: "600",
  },
  subtitle: {
    margin: "0 0 24px",
    fontSize: "14px",
    color: "#a1a5b7",
    lineHeight: "1.5",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    textAlign: "left",
  },
  label: {
    fontSize: "13px",
    color: "#c4c7d4",
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "12px",
    borderRadius: "6px",
    border: "1px solid #2f3347",
    background: "#11131b",
    color: "#ffffff",
    fontSize: "22px",
    fontWeight: "600",
    letterSpacing: "8px",
    textAlign: "center",
    outline: "none",
  },
  primaryBtn: {
    marginTop: "6px",
    padding: "11px 16px",
    borderRadius: "6px",
    border: "none",
    background: "#4f46e5",
    color: "#ffffff",
    fontSize: "14px",
    fontWeight: "600",
    cursor: "pointer",
  },
  error: {
    margin: 0,
    fontSize: "13px",
    color: "#f87171",
  },
  success: {
    margin: 0,
    fontSize: "13px",
    color: "#4ade80",
  },
  footer: {
    marginTop: "20px",
    fontSize: "13px",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: "10px",
  },
  linkBtn: {
    background: "none",
    border: "none",
    color: "#818cf8",
    cursor: "pointer",
    padding: 0,
    fontSize: "13px",
  },
  separator: {
    color: "#3f445a",
  },
};
