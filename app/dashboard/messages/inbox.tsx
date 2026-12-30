"use client";

import Link from "next/link";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowDown,
  Clock3,
  Mic,
  Image as Photo,
  Video,
  FileText,
  ContactRound,
  MessageCircle,
  Phone,
  Reply,
  RefreshCw,
  Search,
} from "lucide-react";
import { WARNING_BYTES } from "@/lib/whatsapp/retention";
import {
  dayLabel,
  localDay,
  timeLabel,
  replyTime,
  remainingLabel,
  shouldQuote,
} from "@/lib/whatsapp/inbox-display";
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
  clientId: string | null;
  nextVisit: Date | null;
  name: string | null;
  unread: number;
  id: string;
  preview: string | null;
  type: string;
  receivedAt: Date;
  activity: Date;
};
const colors = [
  "bg-[#f4d8d4] text-[#873e49]",
  "bg-[#e4cfc2] text-[#49352d]",
  "bg-[#dfcec6] text-[#4f3b34]",
  "bg-[#dcebe1] text-[#295341]",
  "bg-[#dee6f3] text-[#34547f]",
];
function avatar(c: Contact) {
  const initials =
    c.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join("")
      .toUpperCase() || "WA";
  return (
    <span
      aria-hidden="true"
      className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold ${colors[Number(c.phone.slice(-3)) % colors.length]}`}
    >
      {initials}
    </span>
  );
}
function PreviewIcon({ type }: { type: string }) {
  const Icon =
    type === "audio"
      ? Mic
      : type === "image"
        ? Photo
        : type === "video"
          ? Video
          : type === "document"
            ? FileText
            : null;
  return Icon ? (
    <Icon size={14} aria-hidden className="shrink-0 text-[#6f574e]" />
  ) : null;
}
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
  storedBytes,
  initialTime,
  initialPhone,
  initialClientId,
  initialUnread,
}: {
  contacts: Contact[];
  storageReady: boolean;
  storedBytes: number;
  initialTime: Date;
  initialPhone?: string;
  initialClientId: string;
  initialUnread: boolean;
}) {
  const [now, setNow] = useState(initialTime);
  const [unreadOnly, setUnreadOnly] = useState(initialUnread);
  const unreadCount = contacts.filter((c) => c.unread > 0).length;
  const linked = initialPhone
    ? contacts.find((c) => c.phone === initialPhone)
    : initialClientId
      ? contacts.find((c) => c.clientId === initialClientId)
      : undefined;
  const [selected, select] = useState(linked?.phone ?? "");
  const [search, setSearch] = useState("");
  const router = useRouter();
  const current = contacts.find((c) => c.phone === selected);
  const filtered = contacts
    .filter((c) => !unreadOnly || c.unread > 0)
    .filter(
      (c) =>
        (c.name ?? "").toLowerCase().includes(search.trim().toLowerCase()) ||
        ("+" + c.phone).includes(search.replace(/\s/g, "")),
    );
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) {
        setNow(new Date());
        router.refresh();
      }
    };
    const interval = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return (
    <div className="flex h-dvh min-w-0 flex-col bg-background font-sans text-[#493932] sm:px-4 sm:pb-4">
      <header
        className={`${current ? "hidden md:flex" : "flex"} h-16 shrink-0 items-center gap-2 pl-16 pr-2`}
      >
        <MessageCircle size={21} className="text-[#49352d]" />
        <h1 className="font-primary text-xl font-bold">WhatsApp</h1>
        <span className="text-sm text-[#493932]">{contacts.length}</span>
        <button
          aria-label="Actualiser les conversations"
          className="ml-auto p-3"
          onClick={() => router.refresh()}
        >
          <RefreshCw size={17} />
        </button>
      </header>
      {initialClientId && !linked && !current && (
        <p
          role="status"
          className="mb-2 rounded-lg bg-[#f1e7e2] px-3 py-2 text-sm"
        >
          Aucune conversation associée de façon certaine à cette fiche. Vérifie
          le numéro ou les doublons.
        </p>
      )}
      {storedBytes >= WARNING_BYTES && (
        <p
          role="alert"
          className="mb-2 ml-14 md:ml-0 rounded-lg bg-[#f4d8d4] px-3 py-2 text-xs text-[#873e49]"
        >
          Médias WhatsApp · {Math.floor(storedBytes / 1_000_000)} Mo utilisés,
          hors galerie. Dès 750 Mo, le nettoyage quotidien cible aussi les
          fichiers de plus de 90 jours.
        </p>
      )}
      {!storageReady && (
        <p className="mb-2 ml-14 md:ml-0 rounded-lg bg-[#f4d8d4] px-3 py-2 text-xs text-[#873e49]">
          Stockage privé à configurer. Les nouveaux médias restent en attente.
        </p>
      )}
      <div className="flex min-h-0 flex-1 overflow-hidden border border-[#cdbbb2] bg-[#faf7f5] sm:rounded-2xl">
        <aside
          className={`${current ? "hidden" : "flex"} w-full flex-col border-[#cdbbb2] md:flex md:w-[34%] md:min-w-64 md:border-r`}
        >
          <label className="m-3 flex items-center gap-2 rounded-xl bg-[#4f3b34]/[0.065] px-3 py-2 text-[#6f574e]">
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
          <div className="flex flex-wrap gap-1 px-2 pb-3 text-xs font-medium">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={unreadOnly === value}
                onClick={() => setUnreadOnly(value)}
                className="min-h-10 rounded-full bg-[#f1e7e2] px-2.5 text-[#6f574e] aria-pressed:bg-[#6f574e] aria-pressed:text-white"
              >
                {value ? `Non lues (${unreadCount})` : "Toutes"}
              </button>
            ))}
            <Link
              prefetch={false}
              className="inline-flex min-h-10 items-center rounded-full bg-[#f1e7e2] px-2.5 text-[#6f574e]"
              href="/dashboard/waitlist"
            >
              Liste d’attente
            </Link>
          </div>
          <div className="flex-1 overflow-y-auto">
            {!filtered.length && (
              <p className="p-6 text-sm text-[#6f574e]">Aucune conversation</p>
            )}
            {filtered.map((c) => (
              <button
                key={c.phone}
                onClick={() => select(c.phone)}
                aria-pressed={selected === c.phone}
                className="flex w-full items-center gap-3 border-t border-[#cdbbb2]/40 p-3 text-left hover:bg-[#f1e7e2] aria-pressed:bg-[#e4cfc2]"
              >
                {avatar(c)}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <strong dir="auto" className="truncate text-sm">
                      {c.name || "+" + c.phone}
                    </strong>
                    <small className="shrink-0 text-[11px] text-[#6f574e]">
                      {dayLabel(c.activity, now, true)}
                    </small>
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <PreviewIcon type={c.type} />
                    <span
                      dir="auto"
                      className="min-w-0 flex-1 truncate text-[13px] text-[#6f574e]"
                    >
                      {c.preview || label(c.type)}
                    </span>
                    {c.unread > 0 && (
                      <span className="rounded-full bg-[#6f574e] px-2 text-xs font-bold text-white">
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
            now={now}
            contact={current}
            back={() => select("")}
          />
        ) : (
          <div className="hidden flex-1 place-items-center text-sm text-[#6f574e] md:grid">
            Sélectionne une conversation
          </div>
        )}
      </div>
    </div>
  );
}

function Thread({
  contact,
  back,
  now,
}: {
  contact: Contact;
  back: () => void;
  now: Date;
}) {
  const remaining = replyTime(contact.receivedAt, now);
  const [away, setAway] = useState(false);
  const router = useRouter();
  const [quote, setQuote] = useState<{ id: string; preview: string } | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  // Images, the keyboard and the draft can change the viewport after rendering.
  useEffect(() => {
    const viewport = list.current;
    const body = content.current;
    if (!viewport || !body) return;
    const observer = new ResizeObserver(() => {
      if (followLatest.current) viewport.scrollTop = viewport.scrollHeight;
    });
    observer.observe(viewport);
    observer.observe(body);
    return () => observer.disconnect();
  }, []);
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
        if (before) followLatest.current = false;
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
          else if (followLatest.current)
            element.scrollTop = element.scrollHeight;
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
  function respond(m: ChatMessage) {
    if (!remaining) return;
    setQuote({ id: m.id, preview: m.text || label(m.type) });
    document.getElementById("whatsapp-reply")?.focus({ preventScroll: true });
  }

  return (
    <section className="@container flex min-w-0 flex-1 flex-col bg-[#f1e7e2]">
      <header className="flex min-h-16 items-center gap-1 border-b border-[#cdbbb2] bg-[#faf7f5] py-2 pl-12 pr-1 md:pl-2 @min-[480px]:gap-3 @min-[480px]:px-4">
        <button
          className="grid size-10 shrink-0 place-items-center md:hidden"
          onClick={back}
          aria-label="Retour"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="hidden @min-[480px]:block">{avatar(contact)}</div>
        <div className="min-w-0 flex-1">
          <h2 dir="auto" className="truncate font-semibold">
            {contact.name || "Contact WhatsApp"}
          </h2>
          <a
            className="flex items-center gap-1 text-xs text-[#6f574e]"
            href={"tel:+" + phone}
          >
            <Phone size={12} className="shrink-0" />
            <span className="truncate">+{phone}</span>
          </a>
          {remaining > 0 && (
            <span className="block text-[11px] text-[#6f574e] @min-[390px]:hidden">
              Encore {remainingLabel(remaining)}
            </span>
          )}
        </div>
        {remaining > 0 && (
          <span
            className={`hidden @min-[390px]:flex shrink-0 items-center gap-1 text-[11px] tabular-nums ${remaining < 3600000 ? "text-[#873e49]" : "text-[#6f574e]"}`}
            title="Temps restant pour répondre"
            aria-label={
              "Temps restant pour répondre " + remainingLabel(remaining)
            }
          >
            <Clock3 size={13} />
            {remainingLabel(remaining)}
          </span>
        )}
        {contact.clientId && (
          <a
            href={
              "/dashboard/users?client=" + encodeURIComponent(contact.clientId)
            }
            aria-label="Fiche cliente"
            title="Fiche cliente"
            className="grid size-10 shrink-0 place-items-center rounded-full text-[#6f574e] hover:bg-[#4f3b34]/10"
          >
            <ContactRound size={19} />
          </a>
        )}
        <DeleteConversationButton
          phone={phone}
          contactName={contact.name || "ce contact"}
        />
      </header>
      {contact.clientId && (
        <div className="flex items-center justify-between gap-2 border-b border-[#cdbbb2] bg-[#faf7f5] px-3 py-1 text-xs text-[#6f574e]">
          <span>
            {contact.nextVisit
              ? `Prochain RDV · ${dayLabel(contact.nextVisit, now)} à ${timeLabel(contact.nextVisit)}`
              : "Aucun RDV confirmé à venir"}
          </span>
          <a
            className="shrink-0 rounded-lg px-2 py-2.5 font-semibold hover:bg-[#f1e7e2]"
            href={`/dashboard?clientId=${encodeURIComponent(contact.clientId)}`}
          >
            + Nouveau RDV
          </a>
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          onScroll={(e) => {
            const el = e.currentTarget;
            const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
            followLatest.current = distance < 42;
            setAway(distance > 100);
          }}
          ref={list}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 [overflow-anchor:none] sm:p-5"
        >
          <div ref={content} className="space-y-1.5">
            {more && (
              <button
                disabled={busy}
                className="mx-auto block text-xs text-[#6f574e]"
                onClick={() => refresh(messages[0])}
              >
                Messages précédents
              </button>
            )}
            {busy && !messages.length && <p>Chargement…</p>}
            {error && (
              <button
                className="text-sm text-[#873e49]"
                onClick={() => refresh()}
              >
                Chargement impossible · Réessayer
              </button>
            )}
            {messages.map((m, index) => (
              <Fragment key={m.id}>
                {(!index ||
                  localDay(m.time) !== localDay(messages[index - 1].time)) && (
                  <div className="flex justify-center py-2">
                    <span className="rounded-full bg-white/70 px-3 py-1 text-[11px] font-medium text-[#6f574e]">
                      {dayLabel(m.time, now)}
                    </span>
                  </div>
                )}
                <Bubble
                  incoming={m.incoming}
                  selected={quote?.id === m.id}
                  reply={remaining ? () => respond(m) : undefined}
                >
                  {m.quoteType && (
                    <blockquote
                      dir="auto"
                      className="mb-2 line-clamp-2 rounded-md border-l-2 border-[#806b61] bg-[#4f3b34]/[0.065] p-2 text-xs text-[#6f574e] [overflow-wrap:anywhere]"
                    >
                      {m.quoteText || label(m.quoteType)}
                    </blockquote>
                  )}
                  {m.type !== "text" &&
                    m.type !== "audio" &&
                    m.type !== "image" && (
                      <div className="mb-1 text-xs text-[#6f574e]">
                        {label(m.type)}
                      </div>
                    )}
                  <Attachment
                    now={now}
                    message={m}
                    refresh={() => void refreshFiles([m.id])}
                  />
                  {m.text && (
                    <p
                      dir="auto"
                      className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                    >
                      {m.text}
                    </p>
                  )}
                  <time className="mt-0.5 block text-right text-[10px] tabular-nums text-[#6f574e]">
                    {timeLabel(m.time)}
                  </time>
                </Bubble>
              </Fragment>
            ))}
          </div>
        </div>
        {away && (
          <button
            aria-label="Revenir au dernier message"
            onClick={() =>
              list.current?.scrollTo({
                top: list.current.scrollHeight,
                behavior: "smooth",
              })
            }
            className="absolute right-3 bottom-3 grid size-11 place-items-center rounded-full border border-white/15 bg-[#6f574e] text-white shadow-lg"
          >
            <ArrowDown size={20} />
          </button>
        )}
      </div>
      <footer className="max-h-[45%] shrink-0 overflow-y-auto border-t border-[#cdbbb2] px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
        <ReplyForm
          quote={quote}
          clearQuote={(id) =>
            setQuote((current) => (current?.id === id ? null : current))
          }
          inboundMessageId={contact.id}
          canReply={remaining > 0}
        />
      </footer>
    </section>
  );
}

function Bubble({
  incoming,
  selected,
  reply,
  children,
}: {
  incoming: boolean;
  selected: boolean;
  reply?: () => void;
  children: React.ReactNode;
}) {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [offset, setOffset] = useState(0);
  function reset() {
    origin.current = null;
    setOffset(0);
  }
  return (
    <article
      className={`group relative w-fit max-w-[84%] rounded-[18px] px-3 py-1.5 text-[14px] leading-5 sm:max-w-[75%] ${incoming ? "rounded-tl-md bg-white shadow-sm" : "ml-auto rounded-tr-md bg-[#e4cfc2] shadow-sm"} ${selected ? "ring-1 ring-[#806b61]" : ""}`}
      style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
      onTouchStart={(e) => {
        reset();
        if (
          !reply ||
          e.touches.length !== 1 ||
          (e.target as HTMLElement).closest(
            "input,audio,video,dialog,button:not([data-photo]),a",
          )
        )
          return;
        const touch = e.touches[0];
        origin.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchMove={(e) => {
        const start = origin.current;
        if (!start) return;
        const t = e.touches[0];
        if (e.touches.length !== 1 || Math.abs(t.clientY - start.y) > 30)
          return reset();
        setOffset(Math.min(30, Math.max(0, t.clientX - start.x) * 0.5));
      }}
      onTouchCancel={reset}
      onTouchEnd={(e) => {
        const start = origin.current;
        const t = e.changedTouches[0];
        reset();
        if (start && shouldQuote(t.clientX - start.x, t.clientY - start.y))
          reply?.();
      }}
    >
      {children}
      {reply && (
        <button
          type="button"
          aria-label="Répondre à ce message"
          aria-pressed={selected}
          title="Répondre"
          onClick={reply}
          className={`absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-[#6f574e] transition-opacity hover:bg-[#4f3b34]/10 hover:text-[#49352d] focus-visible:opacity-100 aria-pressed:text-[#6f574e] [@media(hover:hover)]:opacity-0 group-hover:opacity-100 ${incoming ? "left-full" : "right-full"}`}
        >
          <Reply size={16} />
        </button>
      )}
    </article>
  );
}
