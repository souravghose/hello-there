import { InventoryProduct } from "@/components/admin/inventory-product";
import { formatDateTime, formatMoney, humanize } from "@/lib/admin/format";
import { shippingLines, type Order, type OrderItem } from "@/lib/admin/orders";
export function OrderDocument({
  order,
  items,
  store,
  packing,
}: {
  order: Order;
  items: OrderItem[];
  store: {
    store_name: string;
    contact_address: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    timezone: string;
  };
  packing: boolean;
}) {
  return (
    <article
      className="order-document rounded-xl border bg-background p-6 sm:p-10"
      aria-label={packing ? "Packing slip document" : "Invoice document"}
    >
      <div className="flex justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="font-display text-2xl">{store.store_name}</h1>
          {[store.contact_address, store.contact_email, store.contact_phone]
            .filter(Boolean)
            .map((line) => (
              <p key={line} className="mt-1 text-xs">
                {line}
              </p>
            ))}
        </div>
        <div className="text-right">
          <h2 className="font-display text-xl">{packing ? "Packing slip" : "Invoice"}</h2>
          <p className="mt-2 font-semibold">{order.order_number}</p>
          <p className="mt-1 text-xs">{formatDateTime(order.placed_at, store.timezone)}</p>
        </div>
      </div>
      <section className="my-6 grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="font-semibold">Customer</h3>
          <p className="mt-2 text-sm">{order.customer_name ?? "Not recorded"}</p>
          <p className="text-sm">{order.customer_phone}</p>
          {!packing && <p className="text-sm">{order.customer_email}</p>}
        </div>
        <div>
          <h3 className="font-semibold">Ship to</h3>
          {shippingLines(order.shipping_address).map((line, i) => (
            <p key={i} className="mt-1 text-sm">
              {line}
            </p>
          ))}
        </div>
      </section>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="py-3">Product / SKU / variant</th>
            <th className="px-2">Qty</th>
            {!packing && (
              <>
                <th className="px-2">Unit price</th>
                <th className="text-right">Total</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="break-inside-avoid border-b">
              <td className="py-3">
                <InventoryProduct
                  name={item.product_name}
                  imageUrl={item.image_url}
                  imageAlt={item.product_name}
                />
                <p className="mt-2 text-xs">
                  {item.sku ?? "—"} · {item.variant_label ?? "—"}
                </p>
              </td>
              <td className="px-2">{item.quantity}</td>
              {!packing && (
                <>
                  <td className="px-2">{formatMoney(item.unit_price, order.currency)}</td>
                  <td className="text-right">{formatMoney(item.line_total, order.currency)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!packing && (
        <section className="ml-auto mt-6 max-w-xs space-y-2 text-sm">
          {[
            ["Subtotal", order.subtotal],
            ["Discount", -order.discount_total],
            ["Shipping", order.shipping_total],
            ["Grand total", order.total],
          ].map(([label, total]) => (
            <div key={label} className="flex justify-between gap-4">
              <span>{label}</span>
              <strong>{formatMoney(Number(total), order.currency)}</strong>
            </div>
          ))}
          {order.discount_code && <p>Coupon: {order.discount_code}</p>}
          <p className="pt-3">Payment: {humanize(order.payment_status)}</p>
          <p>Method: {order.payment_method ? humanize(order.payment_method) : "Not recorded"}</p>
        </section>
      )}
    </article>
  );
}
