import { redirect } from "next/navigation";
import { CheckoutForm } from "@/components/cart/checkout-form";
import { requireUser } from "@/lib/auth/guards";
import { connectDB } from "@/lib/db/connect";
import { formatINR } from "@/lib/utils";
import { User } from "@/models";
import { getBuyNowCart, getCart } from "@/services/cart.service";
import { quoteTotals } from "@/services/order.service";

export const metadata = { title: "Checkout" };

type Search = { buy?: string; product?: string; qty?: string };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  // Buy now (/checkout?product=…&buy=<variant>&qty=…): only that item, not the rest of the cart.
  const buyNow = sp.buy && sp.product ? { productId: sp.product, variantId: sp.buy, qty: Math.min(20, Math.max(1, Number(sp.qty) || 1)) } : undefined;
  const user = await requireUser(buyNow ? `/checkout?${new URLSearchParams({ product: buyNow.productId, buy: buyNow.variantId, qty: String(buyNow.qty) })}` : "/checkout");
  const cart = buyNow ? await getBuyNowCart(buyNow.productId, buyNow.variantId, buyNow.qty) : await getCart();
  if (buyNow && (!cart.lines.length || cart.lines.some((l) => l.problem))) redirect(cart.lines[0] ? `/products/${cart.lines[0].slug}` : "/");
  if (!cart.lines.length || cart.lines.some((l) => l.problem)) redirect("/cart");

  await connectDB();
  const [profile, totals] = await Promise.all([
    User.findById(user.id).select("addresses").lean(),
    quoteTotals(cart.lines),
  ]);
  const saved = profile?.addresses?.[0];

  return (
    <div className="container grid gap-8 py-8 md:grid-cols-[1fr_360px]">
      <section>
        <h1 className="mb-6 text-3xl">Checkout</h1>
        <CheckoutForm
          email={user.email ?? ""}
          total={totals.total}
          buyNow={buyNow}
          defaultAddress={
            saved
              ? {
                  fullName: saved.fullName, phone: saved.phone, line1: saved.line1, line2: saved.line2 ?? "",
                  city: saved.city, state: saved.state, pincode: saved.pincode,
                }
              : { fullName: user.name ?? "" }
          }
        />
      </section>
      <aside className="h-fit space-y-3 rounded-lg bg-surface p-5">
        <h2 className="text-xl">Order</h2>
        <ul className="space-y-2 text-sm">
          {cart.lines.map((l) => (
            <li key={l.variantId} className="flex justify-between gap-3">
              <span>{l.name}{l.variantLabel && ` · ${l.variantLabel}`} × {l.qty}</span>
              <span className="shrink-0">{formatINR(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-line pt-3 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(totals.subtotal)}</span></div>
          <div className="flex justify-between">
            <span>Shipping</span>
            <span>{totals.shippingFee ? formatINR(totals.shippingFee) : "Free"}</span>
          </div>
          {totals.gstAmount > 0 && (
            <div className="flex justify-between">
              <span>GST</span>
              <span>{formatINR(totals.gstAmount)}</span>
            </div>
          )}
        </div>
        <div className="flex justify-between font-semibold text-ink">
          <span>Total</span>
          <span>{formatINR(totals.total)}</span>
        </div>
      </aside>
    </div>
  );
}
