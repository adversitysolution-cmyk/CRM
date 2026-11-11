export type LowStockEvent = "low" | "out"

/**
 * Whether a stock change should warn the team. It fires once when stock drops to the warning level (still some left) and once when it
 * runs out, never while it just stays low. Stock has to go back above the level before it can warn again, which is how it "re-arms".
 */
export function lowStockEvent(before: number, after: number, lowAt: number): LowStockEvent | null {
  if (after >= before) return null
  if (after <= 0) return before > 0 ? "out" : null
  return before > lowAt && after <= lowAt ? "low" : null
}

export function lowStockMessage(event: LowStockEvent, title: string, after: number, lowAt: number, waiting: number) {
  if (event === "out") {
    return { title: `${title} is sold out`, body: waiting > 0 ? `None left. ${waiting} ${waiting === 1 ? "person has" : "people have"} asked about it, so you may want to order more.` : "None left. Order more when you can." }
  }
  return { title: `${title} is running low`, body: `Only ${after} left, and your warning level is ${lowAt}.` }
}
