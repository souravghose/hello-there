import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  normalizeOrdersSearch,
  orderCsv,
  ordersSearchSchema,
  ordersListQuery,
  ordersSummaryQuery,
  saveOrderNotes,
  shippingLines,
  type Order,
} from "@/lib/admin/orders";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/external-supabase/client", () => ({ getSupabase: () => ({ from }) }));

describe("bounded order reads", () => {
  beforeEach(() => from.mockReset());
  it("changes only private notes and detects concurrent edits or refused access", async () => {
    const select = vi
      .fn()
      .mockResolvedValue({ data: [{ id: "20000000-0000-4000-8000-000000000001" }], error: null });
    const query = { eq: vi.fn(), is: vi.fn(), select };
    query.eq.mockReturnValue(query);
    query.is.mockReturnValue(query);
    const update = vi.fn().mockReturnValue(query);
    from.mockReturnValue({ update });
    await saveOrderNotes("20000000-0000-4000-8000-000000000001", " New note ", "Old note");
    expect(update).toHaveBeenCalledWith({ notes: "New note" });
    expect(query.eq).toHaveBeenCalledWith("notes", "Old note");
    select.mockResolvedValue({ data: [], error: null });
    await expect(
      saveOrderNotes("20000000-0000-4000-8000-000000000001", "New note", null),
    ).rejects.toThrow("Refresh the order");
    expect(query.is).toHaveBeenCalledWith("notes", null);
  });
  it("applies search, dates and statuses before requesting just the selected page", async () => {
    const range = vi.fn().mockResolvedValue({ data: [], count: 81, error: null });
    const query = { or: vi.fn(), eq: vi.fn(), gte: vi.fn(), lte: vi.fn(), order: vi.fn(), range };
    for (const method of [query.or, query.eq, query.gte, query.lte, query.order])
      method.mockReturnValue(query);
    from.mockReturnValue({ select: () => query });
    const result = await ordersListQuery(
      ordersSearchSchema.parse({
        q: "AN-1",
        status: "shipped",
        payment: "paid",
        from: "2026-12-01",
        until: "2026-12-17",
        page: 3,
        size: 10,
      }),
    ).queryFn!({} as never);
    expect(range).toHaveBeenCalledWith(20, 29);
    expect(query.eq).toHaveBeenCalledWith("status", "shipped");
    expect(query.eq).toHaveBeenCalledWith("payment_status", "paid");
    expect(query.or).toHaveBeenCalledWith(expect.stringContaining("customer_phone.ilike.%AN-1%"));
    expect(query.gte).toHaveBeenCalledWith("placed_at", "2026-12-01T00:00:00+06:00");
    expect(query.lte).toHaveBeenCalledWith("placed_at", "2026-12-17T23:59:59.999+06:00");
    expect(result.total).toBe(81);
    expect(from).toHaveBeenCalledTimes(1);
  });
  it("keeps revenue currencies separate and refuses a truncated revenue figure", async () => {
    let revenueCount = 2;
    const eq = vi.fn();
    const not = vi.fn();
    from.mockImplementation(() => ({
      select: (_: string, options: { head?: boolean }) => {
        const result = options.head
          ? { count: 4, error: null }
          : {
              data: [
                { total: 100, currency: "BDT" },
                { total: 20, currency: "USD" },
              ],
              count: revenueCount,
              error: null,
            };
        const query = {
          eq,
          not,
          gte: vi.fn(),
          lte: vi.fn(),
          limit: vi.fn(),
          then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
        };
        for (const method of [eq, not, query.gte, query.lte, query.limit])
          method.mockReturnValue(query);
        return query;
      },
    }));
    const input = ordersSearchSchema.parse({});
    const result = await ordersSummaryQuery(input).queryFn!({} as never);
    expect(result.revenue).toEqual([
      ["BDT", 100],
      ["USD", 20],
    ]);
    expect(eq).toHaveBeenCalledWith("payment_status", "paid");
    expect(not).toHaveBeenCalledWith("status", "in", "(cancelled,refunded)");
    revenueCount = 1001;
    const truncated = await ordersSummaryQuery(input).queryFn!({} as never);
    expect(truncated.revenueLimited).toBe(true);
    expect(truncated.revenue).toEqual([]);
  });
});

describe("orders search", () => {
  it("keeps pages positive and limits page sizes", () => {
    expect(normalizeOrdersSearch(ordersSearchSchema.parse({ page: -2, size: 5000 }))).toMatchObject(
      { page: 1, size: 25 },
    );
    expect(normalizeOrdersSearch(ordersSearchSchema.parse({ page: 3, size: 50 }))).toMatchObject({
      page: 3,
      size: 50,
    });
  });
  it("does not offer statuses unsupported by the database", () => {
    expect(
      normalizeOrdersSearch(ordersSearchSchema.parse({ status: "packed", payment: "pending" })),
    ).toMatchObject({ status: "", payment: "" });
    expect(
      normalizeOrdersSearch(ordersSearchSchema.parse({ status: "delivered", payment: "paid" })),
    ).toMatchObject({ status: "delivered", payment: "paid" });
  });
});
describe("historical documents", () => {
  it("reads only shipping snapshot fields and excludes unrelated private fields", () => {
    expect(
      shippingLines({
        name: "Recipient",
        address_line1: "Saved address",
        city: "Dhaka",
        internal_note: "Private",
      }),
    ).toEqual(["Recipient", "Saved address", "Dhaka"]);
    expect(shippingLines(null)).toEqual([]);
  });
  it("exports stored totals without recomputing them and neutralizes spreadsheet formulas", () => {
    const order = {
      order_number: "AN-1",
      placed_at: "2026-12-17T00:00:00Z",
      customer_name: "=SUM(1,2)",
      customer_email: null,
      customer_phone: "+880123",
      currency: "BDT",
      total: 1234.5,
      payment_status: "paid",
      status: "delivered",
    } as Order;
    const csv = orderCsv([order]);
    expect(csv).toContain('"1234.5"');
    expect(csv).toContain('"\'=SUM(1,2)"');
    expect(csv).toContain('"\'+880123"');
  });
});
