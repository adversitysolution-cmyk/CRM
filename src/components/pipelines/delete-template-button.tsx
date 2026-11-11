"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { deleteTemplate } from "@/actions/pipeline-templates"

export function DeleteTemplateButton({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} aria-label={`Delete template ${name}`} className="h-8 rounded-lg text-xs text-red-700 hover:bg-red-50"><Trash2 className="size-3" /></Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="data-[size=default]:max-w-md data-[size=default]:sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{name}”?</AlertDialogTitle>
            <AlertDialogDescription>Pipelines that were already created from this template are not changed. Only the saved template is removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={async () => {
              try {
                const result = await deleteTemplate(id)
                if (result.ok) { toast.success("Template deleted"); router.refresh() } else toast.error(result.message ?? "Could not delete the template")
              } catch { toast.error("Could not reach the server. Nothing was deleted.") }
            }}>Delete template</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
