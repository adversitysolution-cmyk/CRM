import "server-only"
import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer"

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, color: "#1a1a1a", fontFamily: "Helvetica" },
  headerRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 24 },
  orgName: { fontSize: 16, fontWeight: 700 },
  title: { fontSize: 20, fontWeight: 700, textAlign: "right" },
  meta: { fontSize: 9, color: "#666666", textAlign: "right", marginTop: 4 },
  section: { marginBottom: 20 },
  label: { fontSize: 8, color: "#888888", textTransform: "uppercase", marginBottom: 2 },
  billTo: { fontSize: 11 },
  table: { borderTopWidth: 1, borderTopColor: "#E2DFD8", marginTop: 8 },
  tableHeaderRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a1a",
    paddingVertical: 6,
  },
  tableRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#ECE9E2", paddingVertical: 6 },
  colDescription: { flex: 4 },
  colQty: { flex: 1, textAlign: "right" },
  colUnitPrice: { flex: 1.5, textAlign: "right" },
  colTotal: { flex: 1.5, textAlign: "right" },
  tableHeaderText: { fontSize: 8, textTransform: "uppercase", color: "#666666" },
  summary: { marginTop: 16, alignItems: "flex-end" },
  summaryRow: { flexDirection: "row", width: 220, justifyContent: "space-between", marginBottom: 3 },
  summaryLabel: { color: "#666666" },
  totalRow: { flexDirection: "row", width: 220, justifyContent: "space-between", marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: "#1a1a1a" },
  totalLabel: { fontWeight: 700 },
  totalValue: { fontWeight: 700 },
  notes: { marginTop: 24, fontSize: 9, color: "#444444" },
})

export type QuotationPdfData = {
  number: string
  organizationName: string
  createdAt: Date
  validUntil: Date | null
  /// Org-wide payment/validity wording set from Settings — printed verbatim in the footer.
  termsText: string | null
  leadName: string | null
  leadEmail: string | null
  leadPhone: string | null
  lines: { description: string; quantity: number; unitPrice: number }[]
  taxRate: number | null
  discount: number | null
  notes: string | null
}

// currencyDisplay: "code" (renders "INR 1,234.00"), not the ₹ symbol — the
// base-14 Helvetica font this PDF uses has no glyph for it (U+20B9 postdates
// the standard PDF font encodings), so the symbol would render as a missing-
// character box.
function formatMoney(n: number) {
  return n.toLocaleString("en-IN", { style: "currency", currency: "INR", currencyDisplay: "code", maximumFractionDigits: 2 })
}

export function computeQuotationTotals(lines: { quantity: number; unitPrice: number }[], taxRate: number | null, discount: number | null) {
  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0)
  const afterDiscount = Math.max(0, subtotal - (discount ?? 0))
  const taxAmount = taxRate ? afterDiscount * (taxRate / 100) : 0
  const total = afterDiscount + taxAmount
  return { subtotal, afterDiscount, taxAmount, total }
}

function QuotationDocument({ data }: { data: QuotationPdfData }) {
  const { subtotal, taxAmount, total } = computeQuotationTotals(data.lines, data.taxRate, data.discount)

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <Text style={styles.orgName}>{data.organizationName}</Text>
          <View>
            <Text style={styles.title}>QUOTATION</Text>
            <Text style={styles.meta}>{data.number}</Text>
            <Text style={styles.meta}>{data.createdAt.toLocaleDateString()}</Text>
            {data.validUntil && <Text style={styles.meta}>Valid until {data.validUntil.toLocaleDateString()}</Text>}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Prepared for</Text>
          <Text style={styles.billTo}>{data.leadName ?? "—"}</Text>
          {data.leadEmail && <Text style={styles.billTo}>{data.leadEmail}</Text>}
          {data.leadPhone && <Text style={styles.billTo}>{data.leadPhone}</Text>}
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeaderRow}>
            <Text style={[styles.colDescription, styles.tableHeaderText]}>Description</Text>
            <Text style={[styles.colQty, styles.tableHeaderText]}>Qty</Text>
            <Text style={[styles.colUnitPrice, styles.tableHeaderText]}>Unit price</Text>
            <Text style={[styles.colTotal, styles.tableHeaderText]}>Total</Text>
          </View>
          {data.lines.map((line, i) => (
            <View key={i} style={styles.tableRow}>
              <Text style={styles.colDescription}>{line.description}</Text>
              <Text style={styles.colQty}>{line.quantity}</Text>
              <Text style={styles.colUnitPrice}>{formatMoney(line.unitPrice)}</Text>
              <Text style={styles.colTotal}>{formatMoney(line.quantity * line.unitPrice)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.summary}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Subtotal</Text>
            <Text>{formatMoney(subtotal)}</Text>
          </View>
          {data.discount ? (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Discount</Text>
              <Text>-{formatMoney(data.discount)}</Text>
            </View>
          ) : null}
          {data.taxRate ? (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Tax ({data.taxRate}%)</Text>
              <Text>{formatMoney(taxAmount)}</Text>
            </View>
          ) : null}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{formatMoney(total)}</Text>
          </View>
        </View>

        {data.notes && (
          <View style={styles.notes}>
            <Text style={styles.label}>Notes</Text>
            <Text>{data.notes}</Text>
          </View>
        )}

        {data.termsText && (
          <View style={styles.notes}>
            <Text style={styles.label}>Terms</Text>
            <Text>{data.termsText}</Text>
          </View>
        )}
      </Page>
    </Document>
  )
}

export async function renderQuotationPdf(data: QuotationPdfData): Promise<Buffer> {
  return renderToBuffer(<QuotationDocument data={data} />)
}
