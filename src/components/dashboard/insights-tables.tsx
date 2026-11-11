"use client"

import Link from "next/link"
import { formatINR } from "@/lib/currency"
import { SortableTable } from "@/components/dashboard/sortable-table"

const money = (amount: number) => formatINR(amount, { maximumFractionDigits: 0 })

/**
 * The tables on the Sales and stock page. They live here, in the browser part of the app, because each column says how to sort and how
 * to draw itself, and functions cannot be sent from the server part. The page sends plain rows.
 */
export function TopProductsTable({ rows }: { rows: { productId: string; name: string; units: number; income: number; profit: number | null }[] }) {
  return (
    <SortableTable
      rows={rows}
      rowKey={(row) => row.productId}
      initialSort={{ key: "income", direction: "desc" }}
      empty="No sales in these dates."
      columns={[
        { key: "name", label: "Product", sortValue: (row) => row.name.toLowerCase(), render: (row) => <Link href={`/dashboard/products/${row.productId}`} className="font-semibold text-foreground hover:underline">{row.name}</Link> },
        { key: "units", label: "Units", align: "right", sortValue: (row) => row.units, render: (row) => row.units },
        { key: "income", label: "Income", align: "right", sortValue: (row) => row.income, render: (row) => money(row.income) },
        { key: "profit", label: "Profit", align: "right", sortValue: (row) => row.profit, render: (row) => (row.profit === null ? <span className="text-neutral-400">No cost</span> : money(row.profit)) },
      ]}
    />
  )
}

export function SourceIncomeTable({ rows }: { rows: { source: string; customers: number; income: number }[] }) {
  return (
    <SortableTable
      rows={rows}
      rowKey={(row) => row.source}
      initialSort={{ key: "income", direction: "desc" }}
      empty="No sales to customers in LeadHub in these dates."
      columns={[
        { key: "source", label: "Source", sortValue: (row) => row.source.toLowerCase(), render: (row) => <span className="font-semibold text-foreground">{row.source}</span> },
        { key: "customers", label: "Customers", align: "right", sortValue: (row) => row.customers, render: (row) => row.customers },
        { key: "income", label: "Income", align: "right", sortValue: (row) => row.income, render: (row) => money(row.income) },
      ]}
    />
  )
}

export function DemandTable({ rows }: { rows: { productId: string; name: string; interested: number; waiting: number; stock: number }[] }) {
  return (
    <SortableTable
      rows={rows}
      rowKey={(row) => row.productId}
      initialSort={{ key: "waiting", direction: "desc" }}
      empty="Nobody has been linked to a product yet. Link customers to the products they asked about and the demand shows here."
      columns={[
        { key: "name", label: "Product", sortValue: (row) => row.name.toLowerCase(), render: (row) => <Link href={`/dashboard/products/${row.productId}`} className="font-semibold text-foreground hover:underline">{row.name}</Link> },
        { key: "interested", label: "Asked about it", align: "right", sortValue: (row) => row.interested, render: (row) => row.interested },
        { key: "waiting", label: "Cannot buy it today", align: "right", sortValue: (row) => row.waiting, render: (row) => (row.waiting > 0 ? <span className="font-bold text-amber-700">{row.waiting}</span> : 0) },
        { key: "stock", label: "In stock", align: "right", sortValue: (row) => row.stock, render: (row) => (row.stock === 0 ? <span className="font-bold text-red-700">0</span> : row.stock) },
      ]}
    />
  )
}

export function OffersTable({ rows }: { rows: { id: string; name: string; shared: boolean; given: number; used: number }[] }) {
  return (
    <SortableTable
      rows={rows}
      rowKey={(row) => row.id}
      initialSort={{ key: "used", direction: "desc" }}
      empty="No offers were given or used in these dates."
      columns={[
        { key: "name", label: "Offer", sortValue: (row) => row.name.toLowerCase(), render: (row) => <Link href={`/dashboard/offers/${row.id}`} className="font-semibold text-foreground hover:underline">{row.name}</Link> },
        { key: "given", label: "Given", align: "right", sortValue: (row) => row.given, render: (row) => (row.shared ? <span className="text-neutral-400">Shared</span> : row.given) },
        { key: "used", label: "Used", align: "right", sortValue: (row) => row.used, render: (row) => row.used },
      ]}
    />
  )
}

export function LeadSourcesTable({ rows }: { rows: { source: string; count: number }[] }) {
  return (
    <SortableTable
      rows={rows}
      rowKey={(row) => row.source}
      initialSort={{ key: "count", direction: "desc" }}
      empty="No new leads in these dates."
      columns={[
        { key: "source", label: "Source", sortValue: (row) => row.source.toLowerCase(), render: (row) => <span className="font-semibold text-foreground">{row.source}</span> },
        { key: "count", label: "Leads", align: "right", sortValue: (row) => row.count, render: (row) => row.count },
      ]}
    />
  )
}
