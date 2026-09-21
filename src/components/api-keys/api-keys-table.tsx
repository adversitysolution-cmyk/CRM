"use client"

import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { revokeApiKey } from "@/actions/api-keys"
import { EmptyState } from "@/components/empty-state"
import { KeyRound } from "lucide-react"

export type ApiKeyRow = {
  id: string
  name: string
  prefix: string
  createdAt: string
  lastUsedAt: string | null
  revoked: boolean
}

export function ApiKeysTable({ keys }: { keys: ApiKeyRow[] }) {
  const router = useRouter()

  if (keys.length === 0) {
    return <EmptyState icon={KeyRound} title="No API keys yet" description="Create one to let your applications read leads." />
  }

  async function handleRevoke(id: string) {
    await revokeApiKey(id)
    toast.success("Key revoked")
    router.refresh()
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Key</TableHead>
          <TableHead>Created</TableHead>
          <TableHead>Last used</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="w-24" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {keys.map((key) => (
          <TableRow key={key.id}>
            <TableCell className="font-medium">{key.name}</TableCell>
            <TableCell className="font-mono text-xs">{key.prefix}…</TableCell>
            <TableCell className="text-muted-foreground text-sm">
              {new Date(key.createdAt).toLocaleDateString()}
            </TableCell>
            <TableCell className="text-muted-foreground text-sm">
              {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString() : "Never"}
            </TableCell>
            <TableCell>
              <Badge variant={key.revoked ? "outline" : "default"}>
                {key.revoked ? "Revoked" : "Active"}
              </Badge>
            </TableCell>
            <TableCell>
              {!key.revoked && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="sm">
                      Revoke
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Revoke {key.name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This key stops working immediately. This cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => handleRevoke(key.id)}>
                        Revoke
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
