"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
} from "lucide-react";
import { isWhatsAppReplyWindowOpen } from "@/lib/whatsapp/reply-window";
import { DeleteConversationButton } from "./delete-conversation-button";
import { ReplyForm } from "./reply-form";
import { Attachment } from "./media";
import {
  loadMediaStates,
  loadMessages,
  markMessagesRead,
  type ChatMessage,
} from "./actions";

export type Contact = {
  phone: string;
  name: string | null;
  unread: number;
  id: string;
  preview: string | null;
  type: string;
  receivedAt: Date;
  activity: Date;
};
const date = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jerusalem",
});
const labels: Record<string, string> = {
  audio: "Message vocal",
  image: "Photo",
  video: "Vidéo",
  document: "Document",
  location: "Localisation",
  reaction: "Réaction",
  sticker: "Sticker",
};
function label(type: string) {
  return Object.hasOwn(labels, type) ? labels[type] : "Message WhatsApp";
}

export function Inbox({
  contacts,
  storageReady,
}: {
  contacts: Contact[];
  storageReady: boolean;
}) {
  const [selected, select] = useState("");
  const [search, setSearch] = useState("");
  const router = useRouter();
  const current = contacts.find((c) => c.phone === selected);
  const filtered = contacts.filter(
    (c) =>
      (c.name ?? "").toLowerCase().includes(search.trim().toLowerCase()) ||
      ("+" + c.phone).includes(search.replace(/\s/g, "")),
  );
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const interval = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return (
    <main className="flex h-dvh min-w-0 flex-col px-2 pb-2 sm:px-5 sm:pb-5">
      <header className="flex h-16 shrink-0 items-center gap-2 pl-12">
        <MessageCircle size={21} className="text-emerald-300" />
        <h1 className="text-lg font-semibold">WhatsApp</h1>
        <span className="text-sm text-white/60">{contacts.length}</span>
        <button
          aria-label="Actualiser les conversations"
          className="ml-auto p-3"
          onClick={() => router.refresh()}
        >
          <RefreshCw size={17} />
        </button>
      </header>
      {!storageReady && (
        <p className="mb-2 rounded-lg bg-amber-300/10 px-3 py-2 text-xs text-amber-100">
          Stockage privé à configurer. Les nouveaux médias restent en attente.
        </p>
      )}
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/10 bg-white/[.035]">
        <aside
          className={`${current ? "hidden" : "flex"} w-full flex-col border-white/10 md:flex md:w-[34%] md:min-w-64 md:border-r`}
        >
          <label className="m-3 flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-white/70">
            <Search size={17} />
            <input
              type="search"
              aria-label="Rechercher un contact"
              placeholder="Nom ou numéro"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-base outline-none"
            />
          </label>
          <div className="flex-1 overflow-y-auto">
            {!filtered.length && (
              <p className="p-6 text-sm text-white/65">Aucune conversation</p>
            )}
            {filtered.map((c) => (
              <button
                key={c.phone}
                onClick={() => select(c.phone)}
                aria-pressed={selected === c.phone}
                className="flex w-full items-center gap-3 border-t border-white/5 p-3 text-left hover:bg-white/5 aria-pressed:bg-emerald-300/10"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-400/15 font-semibold text-emerald-100">
                  {c.name?.slice(0, 1).toUpperCase() || "WA"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <strong dir="auto" className="truncate text-sm">
                      {c.name || "+" + c.phone}
                    </strong>
                    <small className="shrink-0 text-[10px] text-white/60">
                      {date.format(c.activity)}
                    </small>
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <span dir="auto" className="truncate text-xs text-white/65">
                      {c.preview || label(c.type)}
                    </span>
                    {c.unread > 0 && (
                      <span className="rounded-full bg-emerald-300 px-2 text-xs font-bold text-black">
                        {c.unread}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </aside>
        {current ? (
          <Thread
            key={current.phone}
            contact={current}
            back={() => select("")}
          />
        ) : (
          <div className="hidden flex-1 place-items-center text-sm text-white/55 md:grid">
            Sélectionne une conversation
          </div>
        )}
      </div>
    </main>
  );
}

function Thread({ contact, back }: { contact: Contact; back: () => void }) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const loading = useRef(false);
  const loaded = useRef(false);
  const { phone } = contact;
  const refresh = useCallback(
    async (before?: ChatMessage) => {
      if (loading.current) return;
      loading.current = true;
      setBusy(true);
      try {
        const rows = await loadMessages(
          phone,
          before ? { id: before.id, time: before.time } : undefined,
        );
        const element = list.current;
        if (!element) return;
        const height = element.scrollHeight;
        const nearBottom =
          height - element.scrollTop - element.clientHeight < 120;
        setMessages((previous) => {
          const unique = new Map(previous.map((m) => [m.id, m]));
          for (const row of rows) unique.set(row.id, row);
          return [...unique.values()].sort(
            (a, b) =>
              a.time.getTime() - b.time.getTime() || (a.id < b.id ? -1 : 1),
          );
        });
        if (before || !loaded.current) setMore(rows.length === 50);
        loaded.current = true;
        requestAnimationFrame(() => {
          if (before) element.scrollTop += element.scrollHeight - height;
          else if (nearBottom) element.scrollTop = element.scrollHeight;
        });
        setError(false);
        const ids = rows.filter((row) => row.unread).map((row) => row.id);
        if (ids.length && !document.hidden) {
          await markMessagesRead(ids);
          router.refresh();
        }
      } catch {
        setError(true);
      } finally {
        loading.current = false;
        setBusy(false);
      }
    },
    [phone, router],
  );
  const activity = contact.activity.getTime();
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh, activity, contact.id]);
  const pendingIds = messages
    .filter((m) => m.mediaStatus === "pending")
    .map((m) => m.id)
    .slice(0, 50)
    .join(",");
  const refreshFiles = useCallback(async (ids: string[]) => {
    try {
      const updates = await loadMediaStates(ids);
      const files = new Map(updates.map((row) => [row.id, row]));
      setMessages((previous) =>
        previous.map((m) =>
          files.has(m.id) ? { ...m, ...files.get(m.id) } : m,
        ),
      );
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    if (!pendingIds) return;
    const timer = setInterval(() => {
      if (!document.hidden) void refreshFiles(pendingIds.split(","));
    }, 8000);
    return () => clearInterval(timer);
  }, [pendingIds, refreshFiles]);
  return (
    <section className="flex min-w-0 flex-1 flex-col bg-black/10">
      <header className="flex items-center gap-2 border-b border-white/10 p-3">
        <button className="p-2 md:hidden" onClick={back} aria-label="Retour">
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 dir="auto" className="truncate font-semibold">
            {contact.name || "Contact WhatsApp"}
          </h2>
          <a
            className="flex items-center gap-1 text-xs text-white/65"
            href={"tel:+" + phone}
          >
            <Phone size={12} />+{phone}
          </a>
        </div>
        <DeleteConversationButton
          phone={phone}
          contactName={contact.name || "ce contact"}
        />
      </header>
      <div
        ref={list}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 [overflow-anchor:none] sm:p-5"
      >
        {more && (
          <button
            disabled={busy}
            className="mx-auto block text-xs text-emerald-200"
            onClick={() => refresh(messages[0])}
          >
            Messages précédents
          </button>
        )}
        {busy && !messages.length && <p>Chargement…</p>}
        {error && (
          <button className="text-sm text-amber-200" onClick={() => refresh()}>
            Chargement impossible · Réessayer
          </button>
        )}
        {messages.map((m) => (
          <article
            key={m.id}
            className={`w-fit max-w-[90%] rounded-2xl px-3 py-2 text-sm sm:max-w-[78%] ${m.incoming ? "rounded-tl-sm bg-white/10" : "ml-auto rounded-tr-sm bg-emerald-800"}`}
          >
            {m.type !== "text" && (
              <div className="mb-1 text-xs text-emerald-100">
                {label(m.type)}
              </div>
            )}
            <Attachment message={m} refresh={() => void refreshFiles([m.id])} />
            {m.text && (
              <p
                dir="auto"
                className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
              >
                {m.text}
              </p>
            )}
            <time className="mt-1 block text-right text-[10px] text-white/60">
              {date.format(m.time)}
            </time>
          </article>
        ))}
      </div>
      <footer className="max-h-[45%] overflow-y-auto border-t border-white/10 p-2">
        <ReplyForm
          inboundMessageId={contact.id}
          canReply={isWhatsAppReplyWindowOpen(contact.receivedAt)}
        />
      </footer>
    </section>
  );
}
