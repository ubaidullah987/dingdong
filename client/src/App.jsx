import ChatPane from "./components/ChatPane.jsx";
import VerifyEmail from "./components/VerifyEmail.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  LogOut, MessageSquarePlus, Search, Users, X, MessageCircle, Image as ImageIcon, Shield, Eye, EyeOff,
} from "lucide-react";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

function withApiOrigin(url) {
  if (!url) return url;
  return url.startsWith("http") ? url : `${API}${url}`;
}

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
  });
  const body = response.status === 204 ? {} : await response.json();
  if (!response.ok) {
    const err = new Error(body.error ?? "Request failed.");
    err.data = body;
    throw err;
  }
  return body;
}

function Avatar({ user, small = false }) {
  return (
    <div className={`avatar ${small ? "avatar-small" : ""}`}>
      {user?.avatarUrl ? (
        <img src={withApiOrigin(user.avatarUrl)} alt="" />
      ) : (
        user?.username?.slice(0, 1).toUpperCase() ?? "?"
      )}
    </div>
  );
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // "login" | "register" | "forgot" | "reset"
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  // Email verification state
  const [pendingEmail, setPendingEmail] = useState(null);
  const [resending, setResending] = useState(false);
  const [signupCodeSent, setSignupCodeSent] = useState(false);
  const [signupCode, setSignupCode] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setStatus("");
    setBusy(true);
    try {
      if (mode === "forgot") {
        await request("/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email: form.email.trim().toLowerCase() }),
        });
        setStatus("If that email exists, a 6-digit reset code has been sent.");
        setMode("reset");
        return;
      }

      if (mode === "reset") {
        await request("/api/auth/reset-password", {
          method: "POST",
          body: JSON.stringify({
            email: form.email.trim().toLowerCase(),
            code: resetCode.trim(),
            newPassword,
          }),
        });
        setResetCode("");
        setNewPassword("");
        setMode("login");
        setStatus("Password updated! You can sign in now.");
        return;
      }

      if (mode === "register") {
        if (!emailVerified) {
          setError("Please verify your account.");
          return;
        }
        if (form.password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
      }

      const data = await request(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(form),
      });

      onAuthenticated(data.user);
    } catch (err) {
      if (mode === "login" && err.data?.needsVerification) {
        setPendingEmail(err.data.email || form.email.trim().toLowerCase());
        return;
      }
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendCodeInline() {
    setError("");
    setStatus("");
    const targetEmail = form.email.trim().toLowerCase();
    if (!targetEmail) {
      setError("Please enter your email address first.");
      return;
    }

    setResending(true);
    try {
      await request("/api/auth/send-signup-code", {
        method: "POST",
        body: JSON.stringify({ email: targetEmail }),
      });
      setSignupCodeSent(true);
      setEmailVerified(false);
      setStatus("6-digit code sent! Enter it below to verify your email.");
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  }

  async function handleVerifySignupCode() {
    setError("");
    setStatus("");
    const targetEmail = form.email.trim().toLowerCase();
    if (!signupCode.trim()) {
      setError("Enter the 6-digit code from your email.");
      return;
    }

    setVerifyingCode(true);
    try {
      await request("/api/auth/verify-signup-code", {
        method: "POST",
        body: JSON.stringify({ email: targetEmail, code: signupCode.trim() }),
      });
      setEmailVerified(true);
      setSignupCodeSent(false);
      setStatus("Email verified! Now set your password to finish.");
    } catch (err) {
      setError(err.message);
    } finally {
      setVerifyingCode(false);
    }
  }

  if (pendingEmail) {
    return (
      <VerifyEmail
        email={pendingEmail}
        onVerified={(verifiedUser) => {
          setPendingEmail(null);
          onAuthenticated(verifiedUser);
        }}
        onBack={() => setPendingEmail(null)}
      />
    );
  }

  return (
    <main className="glass-bg">
      <div className="glass-glow glass-glow-1" />
      <div className="glass-glow glass-glow-2" />

      <div className="glass-card">
        <form onSubmit={submit} className="glass-form">
          <div className="glass-brand">
            <div className="glass-icon">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
                width="26"
                height="26"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
                />
              </svg>
            </div>
            <h1>
              {mode === "login"
                ? "Sign In to DingDong"
                : mode === "register"
                  ? "Create your account"
                  : mode === "forgot"
                    ? "Reset your password"
                    : "Enter reset code"}
            </h1>
            <p className="glass-subtitle">
              {mode === "login"
                ? "Your space. Your people."
                : mode === "register"
                  ? "Start a private conversation."
                  : mode === "forgot"
                    ? "We'll email you a 6-digit reset code."
                    : "Check your inbox and choose a new password."}
            </p>
          </div>

          {mode === "register" && (
            <label className="glass-label">
              Username
              <input
                className="glass-input"
                autoComplete="username"
                placeholder="Choose a username"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                required
                minLength={2}
                maxLength={24}
              />
            </label>
          )}

          {(mode === "login" || mode === "register" || mode === "forgot") && (
            <>
              <label className="glass-label">
                Email
                <div className="glass-input-wrap">
                  <input
                    className={`glass-input ${mode === "register" ? "glass-input-with-btn" : ""}`}
                    type="email"
                    autoComplete="email"
                    placeholder="Enter your email"
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      if (mode === "register") {
                        setEmailVerified(false);
                        setSignupCodeSent(false);
                        setStatus("");
                        setError("");
                      }
                    }}
                    required
                  />
                  {mode === "register" && (
                    <button
                      type="button"
                      className="glass-inline-btn"
                      onClick={handleSendCodeInline}
                      disabled={resending}
                    >
                      {resending ? "Sending…" : emailVerified ? "verified" : "send code"}
                    </button>
                  )}
                </div>
              </label>

              {mode === "register" && status && (
                <p className="glass-status">{status}</p>
              )}
            </>
          )}

          {mode === "register" && signupCodeSent && !emailVerified && (
            <label className="glass-label">
              Verification code
              <div className="glass-input-wrap">
                <input
                  className="glass-input glass-input-with-btn"
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter 6-digit code"
                  value={signupCode}
                  onChange={(e) => setSignupCode(e.target.value)}
                  maxLength={6}
                />
                <button
                  type="button"
                  className="glass-inline-btn"
                  onClick={handleVerifySignupCode}
                  disabled={verifyingCode}
                >
                  {verifyingCode ? "Checking…" : "verify"}
                </button>
              </div>
            </label>
          )}

          {(mode === "login" || mode === "register") && (
            <label className="glass-label">
              <span className="glass-label-row">
                <span>Password</span>
                {mode === "login" && (
                  <button
                    type="button"
                    className="text-button glass-link"
                    onClick={() => {
                      setError("");
                      setStatus("");
                      setMode("forgot");
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </span>
              <div className="glass-input-wrap">
                <input
                  className="glass-input glass-input-with-icon"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="Enter password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  onFocus={() => {
                    if (mode === "register" && !emailVerified) {
                      setError("Please verify your email first.");
                    }
                  }}
                  required
                  minLength={mode === "login" ? 1 : 8}
                  maxLength={72}
                />
                <button
                  type="button"
                  className="glass-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
          )}

          {mode === "register" && (
            <label className="glass-label">
              Confirm password
              <div className="glass-input-wrap">
                <input
                  className="glass-input glass-input-with-icon"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  onFocus={() => {
                    if (!emailVerified) {
                      setError("Please verify your email first.");
                    }
                  }}
                  required
                  minLength={8}
                  maxLength={72}
                />
                <button
                  type="button"
                  className="glass-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
          )}

          {mode === "reset" && (
            <>
              <label className="glass-label">
                6-digit code
                <input
                  className="glass-input"
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter 6-digit code"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  required
                  minLength={6}
                  maxLength={6}
                />
              </label>
              <label className="glass-label">
                New password
                <div className="glass-input-wrap">
                  <input
                    className="glass-input glass-input-with-icon"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    maxLength={72}
                  />
                  <button
                    type="button"
                    className="glass-eye-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
            </>
          )}

          {mode !== "register" && status && <p className="glass-status">{status}</p>}
          {error && <p className="form-error glass-error">{error}</p>}

          <button className="glass-submit" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign In"
                : mode === "register"
                  ? "Create Account"
                  : mode === "forgot"
                    ? "Send Reset Code"
                    : "Update Password"}
          </button>

          <p className="glass-switch">
            {mode === "login" ? (
              <>
                New here?{" "}
                <button
                  type="button"
                  className="text-button glass-link"
                  onClick={() => {
                    setError("");
                    setStatus("");
                    setMode("register");
                  }}
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                {mode === "register" ? "Already have an account?" : "Remembered it?"}{" "}
                <button
                  type="button"
                  className="text-button glass-link"
                  onClick={() => {
                    setError("");
                    setStatus("");
                    setMode("login");
                  }}
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </form>
      </div>
    </main>
  );
}

function RecentInbox({ onStartNew }) {
  return (
    <main className="chat-pane start-screen">
      <div className="start-screen-inner">
        <div className="start-card">
          <div className="start-illustration">
            <MessageCircle size={34} />
          </div>
          <h2>Welcome to DingDong</h2>
          <p>
            Private, real-time messaging with zero clutter. Pick a chat from the
            sidebar or start a new conversation.
          </p>
          <button
            type="button"
            className="primary-button"
            onClick={onStartNew}
          >
            Start a message
          </button>
        </div>

        <div className="quick-actions-row">
          <button type="button" className="quick-action" onClick={onStartNew}>
            <span className="quick-action-icon">
              <MessageSquarePlus size={18} />
            </span>
            <span>New chat</span>
          </button>

          <button type="button" className="quick-action" onClick={onStartNew}>
            <span className="quick-action-icon">
              <Users size={18} />
            </span>
            <span>Find people</span>
          </button>

          <button type="button" className="quick-action" onClick={onStartNew}>
            <span className="quick-action-icon">
              <ImageIcon size={18} />
            </span>
            <span>Share media</span>
          </button>

          <button type="button" className="quick-action" onClick={onStartNew}>
            <span className="quick-action-icon">
              <Shield size={18} />
            </span>
            <span>Private DMs</span>
          </button>
        </div>
      </div>
    </main>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [channels, setChannels] = useState([]);
  const [users, setUsers] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [showPeople, setShowPeople] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const socketRef = useRef(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  const refreshChannels = useCallback(async () => {
    const data = await request("/api/channels");
    setChannels(data.channels);
    return data.channels;
  }, []);

  useEffect(() => {
    request("/api/auth/me")
      .then(({ user: current }) => setUser(current))
      .catch(() => {})
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let disposed = false;
    Promise.all([refreshChannels(), request("/api/users")])
      .then(([, { users: nextUsers }]) => {
        if (disposed) return;
        setUsers(nextUsers);
      })
      .catch((err) => setError(err.message));

    const socket = io(API, { withCredentials: true, transports: ["websocket", "polling"] });
    socketRef.current = socket;
    socket.on("new_message", (message) => {
      if (message.channelId === activeRef.current?.id) {
        setMessages((current) =>
          current.some((item) => item.id === message.id) ? current : [...current, message]
        );
      }
      refreshChannels().catch((err) => setError(err.message));
    });
    socket.on("message_updated", (message) => {
      setMessages((current) => current.map((item) => (item.id === message.id ? message : item)));
    });
    socket.on("user_status_change", (status) => {
      setUsers((current) =>
        current.map((item) => (item.id === status.id ? { ...item, ...status } : item))
      );
      setChannels((current) =>
        current.map((channel) => ({
          ...channel,
          members: channel.members.map((member) =>
            member.user.id === status.id ? { ...member, user: { ...member.user, ...status } } : member
          ),
        }))
      );
      setActive((current) => {
        if (!current) return current;
        return {
          ...current,
          members: current.members?.map((member) =>
            member.user.id === status.id ? { ...member, user: { ...member.user, ...status } } : member
          ),
        };
      });
    });
    socket.on("user_typing", (typingUser) => {
      if (typingUser.channelId && typingUser.channelId !== activeRef.current?.id) return;
      setTypingUsers((current) =>
        current.some((item) => item.id === typingUser.id) ? current : [...current, typingUser]
      );
    });
    socket.on("user_stopped_typing", ({ channelId, userId }) => {
      if (channelId && channelId !== activeRef.current?.id) return;
      setTypingUsers((current) => current.filter((item) => item.id !== userId));
    });
    socket.on("socket_error", ({ error: message }) => setError(message));
    return () => {
      disposed = true;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, refreshChannels]);

  useEffect(() => {
    if (!user || !active) return undefined;
    let cancelled = false;
    setMessages([]);
    setTypingUsers([]);
    request(`/api/channels/${active.id}/messages?limit=30`)
      .then(({ messages: initial, hasMore: more }) => {
        if (!cancelled) {
          setMessages(initial);
          setHasMore(more);
        }
      })
      .catch((err) => setError(err.message));
    socketRef.current?.emit("join_channel", active.id);
    return () => {
      cancelled = true;
      socketRef.current?.emit("typing_stop", active.id);
      socketRef.current?.emit("leave_channel", active.id);
    };
  }, [user, active?.id]);

  async function loadOlder() {
    if (!active || !hasMore || loadingOlder || !messages.length) return;
    setLoadingOlder(true);
    try {
      const cursor = messages[0].id;
      const data = await request(`/api/channels/${active.id}/messages?limit=30&cursor=${cursor}`);
      setMessages((current) => [...data.messages, ...current]);
      setHasMore(data.hasMore);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleChatPaneSend({ content, file }) {
    if (!active || !socketRef.current) return;
    let attachmentUrl;
    if (file) {
      const data = new FormData();
      data.append("file", file);
      try {
        const res = await request("/api/uploads", { method: "POST", body: data });
        attachmentUrl = res.attachmentUrl;
      } catch (err) {
        setError(err.message);
        return;
      }
    }
    if (!content && !attachmentUrl) return;
    socketRef.current.emit("send_message", {
      channelId: active.id,
      content: content ?? "",
      ...(attachmentUrl ? { attachmentUrl } : {}),
    });
  }

  async function startDm(target) {
    try {
      const { channel } = await request("/api/channels/dm", {
        method: "POST",
        body: JSON.stringify({ targetUserId: target.id }),
      });
      setChannels((current) =>
        current.some((item) => item.id === channel.id) ? current : [...current, channel]
      );
      setActive(channel);
      setShowPeople(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function logout() {
    try {
      await request("/api/auth/logout", { method: "POST", body: "{}" });
      socketRef.current?.disconnect();
      setUser(null);
      setActive(null);
    } catch (err) {
      setError(err.message);
    }
  }

  const activeOther = useMemo(
    () =>
      active?.isDirectMessage
        ? active.members?.map((member) => member.user).find((item) => item.id !== user?.id)
        : null,
    [active, user?.id]
  );

  const dmList = useMemo(() => {
    return channels.filter((channel) => {
      if (!channel.isDirectMessage) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const other = channel.members?.map((m) => m.user).find((item) => item.id !== user?.id);
      const lastContent = channel.messages?.[0]?.content ?? "";
      return (
        other?.username?.toLowerCase().includes(q) ||
        lastContent.toLowerCase().includes(q)
      );
    });
  }, [channels, searchQuery, user?.id]);

  const normalizedMessages = useMemo(
    () =>
      messages.map((msg) => ({
        ...msg,
        attachmentUrl: withApiOrigin(msg.attachmentUrl),
      })),
    [messages]
  );

  const peerForChatPane = useMemo(() => {
    if (!activeOther) return null;
    return {
      ...activeOther,
      avatarUrl: withApiOrigin(activeOther.avatarUrl),
    };
  }, [activeOther]);

  if (checkingAuth) return <div className="loading-screen">Loading your workspace…</div>;
  if (!user) return <AuthScreen onAuthenticated={setUser} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="workspace-title">
          <div className="brand-mark mini">D</div>
          <span>DingDong</span>
        </div>
        <div className="sidebar-search">
          <Search size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent text-sm outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="sidebar-section">
          <div className="section-heading">
            <span>ALL MESSAGES</span>
          </div>
          {dmList.map((channel) => {
            const other = channel.members?.map((member) => member.user).find((item) => item.id !== user.id);
            return (
              <button
                key={channel.id}
                className={`dm-link ${active?.id === channel.id ? "selected" : ""}`}
                onClick={() => setActive(channel)}
              >
                <span className={`presence-dot ${other?.isOnline ? "online" : ""}`} />
                {other?.username ?? "Direct message"}
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: "auto", padding: "0 12px 12px", width: "100%" }}>
          <button
            type="button"
            className="primary-button wide"
            onClick={() => setShowPeople(true)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              width: "100%",
              whiteSpace: "nowrap",
              padding: "10px 14px",
              borderRadius: "8px",
            }}
          >
            <MessageSquarePlus size={16} />
            <span>New message</span>
          </button>
        </div>

        <div className="profile-card">
          <Avatar user={user} small />
          <div className="profile-copy">
            <strong>{user.username}</strong>
            <span>
              <i className="presence-dot online" /> Active
            </span>
          </div>
          <button className="icon-button" title="Log out" onClick={logout}>
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      {active?.isDirectMessage ? (
        <main className="flex h-screen flex-1 flex-col overflow-hidden">
          {error && (
            <div className="error-banner">
              {error}
              <button onClick={() => setError("")}>
                <X size={15} />
              </button>
            </div>
          )}
          <ChatPane
            currentUser={user}
            peer={peerForChatPane}
            messages={normalizedMessages}
            typingUsers={typingUsers}
            hasMore={hasMore}
            loadingMore={loadingOlder}
            onLoadMore={loadOlder}
            onSendMessage={handleChatPaneSend}
            onEditMessage={(messageId, content) =>
              socketRef.current?.emit("edit_message", { channelId: active.id, messageId, content })
            }
            onDeleteMessage={(messageId) =>
              socketRef.current?.emit("delete_message", { channelId: active.id, messageId })
            }
            onTypingStart={() => socketRef.current?.emit("typing_start", active.id)}
            onTypingStop={() => socketRef.current?.emit("typing_stop", active.id)}
            onBack={() => setActive(null)}
          />
        </main>
      ) : (
        <div className="flex h-screen flex-1 flex-col overflow-hidden">
          {error && (
            <div className="error-banner">
              {error}
              <button onClick={() => setError("")}>
                <X size={15} />
              </button>
            </div>
          )}
          <RecentInbox onStartNew={() => setShowPeople(true)} />
        </div>
      )}

      {showPeople && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowPeople(false);
          }}
        >
          <PeopleModal users={users} onClose={() => setShowPeople(false)} onSelect={startDm} />
        </div>
      )}
    </div>
  );
}

function PeopleModal({ users, onClose, onSelect }) {
  const [query, setQuery] = useState("");
  const matches = users.filter((item) =>
    item.username.toLowerCase().includes(query.toLowerCase())
  );
  return (
    <div className="modal-card people-modal">
      <button type="button" className="modal-close" onClick={onClose}>
        <X size={18} />
      </button>
      <div className="modal-icon">
        <Users />
      </div>
      <h2>Find people</h2>
      <p className="muted">Start a direct conversation.</p>
      <div className="people-search">
        <Search size={17} />
        <input
          autoFocus
          placeholder="Search by username"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="people-list">
        {matches.map((person) => (
          <button
            key={person.id}
            onClick={() => onSelect(person)}
            className="people-option"
          >
            <Avatar user={person} small />
            <span>
              {person.username}
              <small>{person.isOnline ? "Online" : "Offline"}</small>
            </span>
            <i className={`presence-dot ${person.isOnline ? "online" : ""}`} />
          </button>
        ))}
        {!matches.length && <p className="muted panel-empty">No people found.</p>}
      </div>
    </div>
  );
}

export default App;
