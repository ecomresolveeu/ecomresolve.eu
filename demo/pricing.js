// Demo copy of priceOrder() from the Ecomresolve checkout (site/checkout-app/functions/api/checkout.js, 2026-12-10).
// The live checkout computes prices on the server; this static demo runs the same function in the browser.
// Keep in sync when the checkout's price logic changes.

// Price logic (all amounts in Rappen = CHF cents).
// Import VAT base = goods + shipping (+ duty, + separate clearance fee). BAZG: import tax amounts below CHF 5 are not
// levied (applies separately to duty and to import VAT). all_in_only: baskets that would trigger import VAT/duty are refused.
export function priceOrder(brand, rawItems, lang = "en") {
  const inclClr = brand.clearance_in_shipping === true;
  const L = lang === "de"
    ? { ship: inclClr ? "Versand in die Schweiz inkl. Verzollung" : "Versand in die Schweiz",
        imp: "Schweizer Einfuhr-MWST und Zoll, für Sie bezahlt" }
    : { ship: inclClr ? "Shipping to Switzerland incl. customs clearance" : "Shipping to Switzerland",
        imp: "Swiss import VAT and duty, paid on your behalf" };
  const items = Array.isArray(rawItems) ? rawItems.slice(0, 20) : [];
  const bySku = new Map((brand.products || []).map(p => [String(p.sku), p]));
  const lines = [];
  let goods = 0, vatOnGoods = 0, duty = 0;
  for (const it of items) {
    const p = bySku.get(String(it && it.sku));
    const qty = Math.floor(Number(it && it.qty));
    if (!p || !(qty >= 1 && qty <= 10) || !(p.price_chf > 0)) return { error: "invalid item" };
    const rate = Number(p.import_vat_rate);
    if (!(rate === 0.026 || rate === 0.081)) return { error: "product not configured" };
    if (brand.require_product_info === true && rate === 0.026 &&
        !(p.info_de && p.info_de.ingredients && p.info_de.producer)) return { error: "product not configured" };
    const unit = Math.round(p.price_chf * 100);
    goods += unit * qty;
    vatOnGoods += unit * qty * rate;
    duty += Math.round((p.duty_chf || 0) * 100) * qty;
    lines.push({ sku: p.sku, name: (lang === "de" && p.name_de) || p.name, qty, unit_rappen: unit });
  }
  if (!lines.length) return { error: "empty cart" };

  const shipping = Math.round((brand.shipping_chf || 0) * 100);
  if (brand.max_goods_and_shipping_chf && goods + shipping > brand.max_goods_and_shipping_chf * 100) return { error: "order above limit" };
  const avgRate = goods > 0 ? vatOnGoods / goods : 0;
  const vatOnShipping = shipping * avgRate;
  let clearance = inclClr ? 0 : Math.round((brand.clearance_fee_chf || 0) * 100);
  if (duty < 500) duty = 0;
  let vat = round5(vatOnGoods + vatOnShipping + (duty + clearance) * avgRate);
  if (vat < 500) vat = 0;
  if (vat + duty === 0) clearance = 0;
  const importCharges = vat + duty + clearance;
  if (brand.all_in_only === true && importCharges > 0) return { error: "import charges" };

  if (shipping > 0) lines.push({ sku: null, name: L.ship, qty: 1, unit_rappen: shipping });
  if (importCharges > 0) lines.push({ sku: null, qty: 1, unit_rappen: importCharges, name: L.imp });
  const total = lines.reduce((a, l) => a + l.unit_rappen * l.qty, 0);
  return { lines, breakdown: { goods, shipping, vat, duty, clearance }, total_rappen: total, currency: "CHF" };
}

function round5(rappen) { return Math.round(rappen / 5) * 5; }
