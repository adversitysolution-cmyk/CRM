import { describe, expect, it } from "vitest"
import { lowStockEvent, lowStockMessage } from "@/lib/low-stock"

describe("lowStockEvent", () => {
  it("warns once when stock drops to the warning level", () => {
    expect(lowStockEvent(5, 2, 2)).toBe("low")
    expect(lowStockEvent(3, 1, 2)).toBe("low")
  })
  it("does not warn again while it stays low", () => {
    expect(lowStockEvent(2, 1, 2)).toBeNull()
    expect(lowStockEvent(1, 1, 2)).toBeNull()
  })
  it("says it is sold out once, when the last one goes", () => {
    expect(lowStockEvent(1, 0, 2)).toBe("out")
    expect(lowStockEvent(8, 0, 2)).toBe("out")
    expect(lowStockEvent(0, 0, 2)).toBeNull()
  })
  it("never warns when stock goes up or stays the same, and re-arms after a restock", () => {
    expect(lowStockEvent(1, 6, 2)).toBeNull()
    expect(lowStockEvent(4, 4, 2)).toBeNull()
    expect(lowStockEvent(6, 2, 2)).toBe("low")
  })
  it("never warns for a product with no warning level when it is still in stock", () => {
    expect(lowStockEvent(5, 3, 0)).toBeNull()
    expect(lowStockEvent(1, 0, 0)).toBe("out")
  })
})

describe("lowStockMessage", () => {
  it("mentions people waiting only when there are some", () => {
    expect(lowStockMessage("out", "MacBook", 0, 2, 3).body).toContain("3 people have asked")
    expect(lowStockMessage("out", "MacBook", 0, 2, 1).body).toContain("1 person has asked")
    expect(lowStockMessage("out", "MacBook", 0, 2, 0).body).not.toContain("asked")
    expect(lowStockMessage("low", "MacBook", 2, 2, 0).body).toBe("Only 2 left, and your warning level is 2.")
  })
})
