"use client";

import { useEffect, useState, useTransition } from "react";
import { Send, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { replyToWhatsAppMessage, type ReplyState } from "./actions";
import { VoiceRecorder } from "./voice-recorder";

type ReplyFormProps = {
  inboundMessageId: string;
  canReply: boolean;
  quote: { id: string; preview: string } | null;
  clearQuote: (id: string) => void;
};

const initial: ReplyState = { status: "idle", message: "" };

export function ReplyForm(props: ReplyFormProps) {
  if (!props.canReply)
    return (
      <p className="rounded-2xl bg-white/70 p-3 text-sm text-[#6f574e]">
        La fenêtre de 24 h est terminée. Utilise un modèle approuvé pour
        reprendre la conversation.
      </p>
    );
  return <Composer {...props} />;
}

function Composer({ inboundMessageId, quote, clearQuote }: ReplyFormProps) {
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<File | null>(null);
  const [recording, setRecording] = useState(false);
  const [state, setState] = useState(initial);
  const [pending, startTransition] = useTransition();

  function submit() {
    if (pending || recording || (!voice && !text.trim())) return;
    const data = new FormData();
    data.set("inboundMessageId", inboundMessageId);
    if (quote) data.set("quoteId", quote.id);
    if (voice) data.set("voice", voice);
    else data.set("text", text);
    startTransition(async () => {
      try {
        const result = await replyToWhatsAppMessage(initial, data);
        setState(result);
        if (result.status === "success") {
          setVoice(null);
          setText("");
          if (quote) clearQuote(quote.id);
        }
      } catch {
        setState({
          status: "error",
          message:
            "Envoi non confirmé. Vérifie la réception avant de réessayer.",
        });
      }
    });
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="relative rounded-3xl border border-[#cdbbb2] bg-white p-1 focus-within:border-[#7d6258]"
    >
      {quote && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border-l-2 border-[#806b61] bg-[#f1e7e2] pl-3">
          <div className="min-w-0 flex-1 text-xs">
            <span className="text-[#6f574e]">Réponse à</span>
            <p dir="auto" className="truncate">
              {quote.preview}
            </p>
          </div>
          <button
            type="button"
            disabled={pending}
            aria-label="Annuler la citation"
            className="p-3"
            onClick={() => clearQuote(quote.id)}
          >
            <X size={18} />
          </button>
        </div>
      )}
      <div className="flex min-w-0 items-center gap-1">
        {voice ? (
          <VoicePreview file={voice} />
        ) : (
          <textarea
            aria-label="Répondre sur WhatsApp"
            name="text"
            disabled={pending || recording}
            maxLength={4096}
            rows={1}
            id="whatsapp-reply"
            dir="auto"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setState(initial);
            }}
            placeholder="Écrire un message…"
            className="min-h-11 min-w-0 max-h-28 flex-1 resize-none bg-transparent px-3 pt-2 pb-3 text-base leading-6 text-[#49352d] outline-none placeholder:text-[#6f574e] [field-sizing:content] disabled:opacity-60"
            hidden={recording}
          />
        )}

        {voice ? (
          <button
            type="button"
            className="p-3 text-[#873e49]"
            aria-label="Supprimer le brouillon vocal"
            disabled={pending}
            onClick={() => {
              setVoice(null);
              setState(initial);
            }}
          >
            <Trash2 size={19} />
          </button>
        ) : (
          !text.trim() && (
            <VoiceRecorder
              onBusy={setRecording}
              onReady={setVoice}
              disabled={pending || !!text.trim()}
            />
          )
        )}
        {!recording && (voice || text.trim()) && (
          <Button
            type="submit"
            disabled={pending || (!voice && !text.trim())}
            aria-label={
              pending ? "Envoi…" : voice ? "Envoyer le vocal" : "Envoyer"
            }
            className="size-11 shrink-0 rounded-full bg-[#6f574e] text-white hover:bg-[#49352d]"
          >
            <Send aria-hidden="true" />
          </Button>
        )}
      </div>
      {!recording && state.message && (
        <p
          role="status"
          className={
            state.status === "error"
              ? "px-3 pb-2 text-xs text-[#873e49]"
              : "px-3 pb-2 text-xs text-[#6f574e]"
          }
        >
          {state.message}
        </p>
      )}
    </form>
  );
}

function VoicePreview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(file);
    const timer = setTimeout(() => setUrl(src), 0);
    return () => {
      clearTimeout(timer);
      URL.revokeObjectURL(src);
    };
  }, [file]);
  return (
    <audio
      controls
      aria-label="Réécouter le vocal"
      src={url || undefined}
      className="h-10 min-w-0 flex-1"
    />
  );
}
