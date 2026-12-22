"use client"

import * as React from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { giveScratchCard, type GivenCard } from "@/actions/scratch-cards-team"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { WhatsAppShareLink } from "@/components/share/whatsapp-share-link"

/** The telecaller enters the customer's budget. The matching offer gives them a scratch card with a random discount in its range. */
export function GiveScratchCard({ leadId, customerName, companyName }: { leadId: string; customerName: string; companyName: string }) {
  const [budget, setBudget] = React.useState("");
  const [card, setCard] = React.useState<GivenCard | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function give(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await giveScratchCard({ leadId, budget });
      if (result.ok && result.data) {
        setCard(result.data);
        toast.success(result.data.alreadyHad ? "This customer already has a card" : "Scratch card given");
      } else {
        setCard(null);
        setError(!result.ok ? result.message ?? "Could not give the card" : "Could not give the card");
      }
    });
  }

  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs space-y-4">
      <h3 className="text-base font-bold text-foreground">Give a scratch card</h3>
      <p className="text-xs text-neutral-600">Enter what this customer plans to spend. The matching offer gives them a card with a random discount in its range. The card works only for this customer.</p>
      <form onSubmit={give} className="flex flex-col gap-2 sm:flex-row sm:items-end" noValidate>
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="sc-budget" className="text-xs font-semibold text-neutral-700">Customer&apos;s budget (₹)</Label>
          <Input id="sc-budget" value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="numeric" placeholder="For example: 25000" className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm" />
        </div>
        <Button type="submit" disabled={pending || budget.trim() === ""} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">
          {pending ? <Loader2 className="size-4 animate-spin" /> : "Give card"}
        </Button>
      </form>
      {error && <p className="text-xs text-red-700">{error}</p>}
      {card && (
        <div className="space-y-3 rounded-xl bg-[#F5F8FF] p-4">
          <p className="text-xs font-semibold text-neutral-600">{card.alreadyHad ? "Already given. Same card:" : "Card given:"} {card.campaignName}</p>
          <p className="text-sm font-bold text-foreground">{card.prize}</p>
          <p className="font-mono text-base font-bold tracking-[0.2em] text-[#1212C8]">{card.code}</p>
          <WhatsAppShareLink text={`Hi ${customerName}, here is your scratch card from ${companyName}. Scratch it to see your discount: ${card.link}`} label="Send card on WhatsApp" />
        </div>
      )}
    </div>
  );
}
