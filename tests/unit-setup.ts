import { vi } from "vitest"

vi.mock("server-only", () => ({}))

process.env.DATABASE_URL ??= "postgresql://leadhub:leadhub@localhost:5432/leadhub_test"
process.env.APP_URL ??= "http://localhost:3000"
process.env.ENCRYPTION_KEY ??= "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
process.env.META_APP_SECRET ??= "test_secret"
process.env.META_VERIFY_TOKEN ??= "test_verify"
process.env.META_GRAPH_VERSION ??= "v23.0"

