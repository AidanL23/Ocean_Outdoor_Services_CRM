export type LineItemInput = {
  qty: number;
  unit_price: number;
  discount_pct: number;
};

export function lineComputations(item: LineItemInput) {
  const pretaxGross = item.qty * item.unit_price;
  const discountAmount = pretaxGross * (item.discount_pct / 100);
  const total = pretaxGross - discountAmount;
  return { pretaxGross, discountAmount, total };
}

export function formatCurrency(value: number) {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}
