"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteLeadForm } from "@/actions/lead-forms";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function DeleteLeadFormButton({
  formId,
  formName,
}: {
  formId: string;
  formName: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function remove() {
    startTransition(async () => {
      try {
        const result = await deleteLeadForm(formId);
        if (!result.ok) {
          toast.error(result.message ?? "Could not delete the form");
          return;
        }
        setOpen(false);
        toast.success("Form deleted");
        router.refresh();
      } catch {
        toast.error("Could not delete the form. Try again.");
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Delete ${formName}`}
          className="shrink-0 gap-1.5 rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-700"
        >
          <Trash2 className="size-4" />
          <span className="hidden sm:inline">Delete</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {formName}?</AlertDialogTitle>
          <AlertDialogDescription>
            The form will disappear from Forms and its public link will stop
            working. Existing leads and submission history will be kept.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            onClick={remove}
            disabled={pending}
          >
            {pending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
            Delete form
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
