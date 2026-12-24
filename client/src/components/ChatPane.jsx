import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ImagePlus, Send, Trash2, Pencil, X, Check } from "lucide-react";

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDayLabel(iso) {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

export default function ChatPane({
  currentUser,
  peer,
  messages,
  typingUsers = [],
  hasMore,
  loadingMore,
  onLoadMore,
  onBack,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onTypingStart,
  onTypingStop,
}) {
  const [text, setText] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [attachment, setAttachment] = useState(null);

  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimerRef = useRef(null);

  const isPeerTyping = typingUsers.some((u) => u.id !== currentUser.id);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isPeerTyping]);

  const groupedItems = useMemo(() => {
    const items = [];
    let lastDay = "";
    let lastSenderId = null;

    for (const msg of messages) {
      const day = new Date(msg.createdAt).toDateString();
      if (day !== lastDay) {
        items.push({ type: "date", id: `date-${day}`, label: formatDayLabel(msg.createdAt) });
        lastDay = day;
        lastSenderId = null;
      }
      const isGrouped = lastSenderId === msg.senderId;
      items.push({ type: "message", id: msg.id, message: msg, isGrouped });
      lastSenderId = msg.senderId;
    }
    return items;
  }, [messages]);

  function handleTextChange(e) {
    setText(e.target.value);
    onTypingStart?.();
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      onTypingStop?.();
    }, 1500);
  }

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && !attachment) return;

    onSendMessage({ content: trimmed, file: attachment });
    setText("");
    setAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    clearTimeout(typingTimerRef.current);
    onTypingStop?.();
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  function saveEdit(messageId) {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    onEditMessage(messageId, trimmed);
    setEditingId(null);
    setEditingText("");
  }

  const subtitle = isPeerTyping
    ? "typing..."
    : peer?.isOnline
      ? "Active now"
      : peer?.lastSeen
        ? `Last seen ${formatDayLabel(peer.lastSeen)} at ${formatTime(peer.lastSeen)}`
        : "Offline";

  return (
    <section className="flex h-full flex-col bg-[#0f1115] text-slate-100">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-800/80 bg-[#14161c] px-6 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              title="Back to recent messages"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700/70 bg-slate-800/50 text-slate-300 transition hover:bg-slate-700/70 hover:text-white"
            >
              <ArrowLeft size={16} />
            </button>
          )}

          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-700 bg-slate-800">
            {peer?.avatarUrl ? (
              <img src={peer.avatarUrl} alt={peer.username} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-slate-200">
                {peer?.username?.[0]?.toUpperCase() ?? "?"}
              </div>
            )}
            <span
              className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#14161c] ${
                peer?.isOnline ? "bg-emerald-500" : "bg-slate-500"
              }`}
            />
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-100">
              {peer?.username ?? "Direct Message"}
            </h2>
            <p className={`truncate text-xs ${peer?.isOnline || isPeerTyping ? "text-emerald-400" : "text-slate-400"}`}>
              {subtitle}
            </p>
          </div>
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        {hasMore && (
          <div className="mb-4 flex justify-center">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="rounded border border-slate-700 bg-[#1a1d24] px-3 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              {loadingMore ? "Loading..." : "Load older messages"}
            </button>
          </div>
        )}

        <div className="mx-auto flex max-w-4xl flex-col">
          {groupedItems.map((item) => {
            if (item.type === "date") {
              return (
                <div key={item.id} className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-800" />
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    {item.label}
                  </span>
                  <div className="h-px flex-1 bg-slate-800" />
                </div>
              );
            }

            const { message, isGrouped } = item;
            const isMine = message.senderId === currentUser.id;
            const isEditing = editingId === message.id;

            return (
              <div
                key={message.id}
                className={`group flex flex-col ${isMine ? "items-end" : "items-start"} ${
                  isGrouped ? "mt-1.5" : "mt-4"
                }`}
              >
                {!isGrouped && (
                  <span className="mb-1 px-1 text-[11px] font-medium text-slate-400">
                    {isMine ? currentUser.username : peer?.username}
                  </span>
                )}

                <div className={`flex max-w-[75%] items-start gap-2.5 ${isMine ? "flex-row-reverse" : "flex-row"}`}>
                  {!isMine && !isGrouped ? (
                    <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full border border-slate-700 bg-slate-800">
                      {peer?.avatarUrl ? (
                        <img src={peer.avatarUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[11px] font-semibold text-slate-300">
                          {peer?.username?.[0]?.toUpperCase() ?? "?"}
                        </div>
                      )}
                    </div>
                  ) : !isMine ? (
                    <div className="w-7 shrink-0" />
                  ) : null}

                  <div className="relative">
                    <div
                      className={`rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                        isMine
                          ? "border border-slate-600/50 bg-[#2a3140] text-slate-50"
                          : "border border-slate-800 bg-[#171a21] text-slate-200"
                      }`}
                    >
                      {message.isDeleted ? (
                        <p className="text-xs italic text-slate-500">
                          This message was deleted
                        </p>
                      ) : isEditing ? (
                        <div className="flex flex-col gap-2">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={2}
                            className="w-64 rounded border border-slate-600 bg-[#0f1115] p-1.5 text-sm text-slate-100 focus:border-slate-400 focus:outline-none"
                          />
                          <div className="flex justify-end gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200"
                            >
                              <X size={12} /> Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEdit(message.id)}
                              className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-900 hover:bg-white"
                            >
                              <Check size={12} /> Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {message.attachmentUrl && (
                            <img
                              src={message.attachmentUrl}
                              alt="Attachment"
                              className="mb-2 max-h-72 rounded-md border border-slate-700/60 object-cover"
                            />
                          )}
                          <div className="flex items-end gap-3">
                            {message.content && (
                              <p className="whitespace-pre-wrap break-words">{message.content}</p>
                            )}
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {message.editedAt ? "edited · " : ""}
                              {formatTime(message.createdAt)}
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Hover actions */}
                    {isMine && !message.isDeleted && !isEditing && (
                      <div className="absolute -left-16 top-1.5 hidden items-center gap-0.5 rounded border border-slate-700 bg-[#1a1d24] p-0.5 text-slate-400 group-hover:flex">
                        <button
                          type="button"
                          title="Edit"
                          onClick={() => {
                            setEditingId(message.id);
                            setEditingText(message.content);
                          }}
                          className="rounded p-1 hover:bg-slate-800 hover:text-slate-100"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={() => onDeleteMessage(message.id)}
                          className="rounded p-1 hover:bg-slate-800 hover:text-red-400"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {isPeerTyping && (
            <div className="mt-4 flex items-center gap-2 pl-9">
              <span className="rounded-md border border-slate-800 bg-[#171a21] px-2.5 py-1 text-xs text-slate-400">
                {peer?.username} is typing...
              </span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Docked composer */}
      <div className="border-t border-slate-800/80 bg-[#0f1115] px-6 py-4">
        <form
          onSubmit={handleSubmit}
          className="mx-auto max-w-4xl rounded-lg border border-slate-700/80 bg-[#171a21] p-3 focus-within:border-slate-500"
        >
          {attachment && (
            <div className="mb-2 flex items-center justify-between rounded border border-slate-700 bg-[#1f232c] px-3 py-1.5 text-xs text-slate-200">
              <span className="truncate">{attachment.name}</span>
              <button
                type="button"
                onClick={() => {
                  setAttachment(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="ml-2 text-slate-400 hover:text-white"
              >
                Remove
              </button>
            </div>
          )}

          <textarea
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder={`Message ${peer?.username ?? ""}...`}
            className="w-full resize-none bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />

          <div className="mt-2 flex items-center justify-between border-t border-slate-800 pt-2">
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setAttachment(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <ImagePlus size={15} /> Attach image
              </button>
            </div>

            <button
              type="submit"
              disabled={!text.trim() && !attachment}
              className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-900 hover:bg-white disabled:opacity-40"
            >
              Send <Send size={13} />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}