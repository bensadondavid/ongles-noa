"use client";

import { DropdownMenu } from "radix-ui";
import { useState, useTransition } from "react";
import { EllipsisVertical, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteWhatsAppConversation } from "@/app/dashboard/messages/actions";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type DeleteConversationButtonProps = {
  phone: string;
  contactName: string;
};

export function DeleteConversationButton({
  phone,
  contactName,
}: DeleteConversationButtonProps) {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  function deleteConversation() {
    startTransition(async () => {
      try {
        await deleteWhatsAppConversation(phone);
        toast.success("Conversation supprimée");
      } catch {
        toast.error("Impossible de supprimer la conversation");
      }
    });
  }

  return (
    <AlertDialog open={confirm} onOpenChange={setConfirm}>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          disabled={pending}
          aria-label="Options de la conversation"
          className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-[#4f3b34]/10"
        >
          <EllipsisVertical size={19} />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            className="z-50 rounded-xl border border-[#cdbbb2] bg-white p-1 font-sans text-sm shadow-xl"
          >
            <DropdownMenu.Item
              onSelect={() => setConfirm(true)}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-[#873e49] outline-none focus:bg-rose-300/10"
            >
              <Trash2 size={16} />
              Supprimer la conversation
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer cette conversation ?</AlertDialogTitle>
          <AlertDialogDescription>
            Tous les messages échangés avec {contactName} seront définitivement
            supprimés du dashboard, y compris les fichiers privés. Une nouvelle
            conversation apparaîtra si ce contact écrit à nouveau.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={deleteConversation}>
            Supprimer définitivement
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
