export function getDishPhoto(
  name: string,
  cuisine?: string,
  vegType?: string
): string | null {
  const n = (name || "").toLowerCase();
  const c = (cuisine || "").toLowerCase();

  // Match by dish name first (all local food photos are vegetarian-safe)
  if (n.includes("dosa") || n.includes("idli") || n.includes("vada") || n.includes("uttapam")) {
    return "/food/dosa.jpg";
  }
  if (n.includes("paneer") || n.includes("tikka") || n.includes("tandoor") || n.includes("kebab")) {
    return vegType === "nonveg" ? null : "/food/paneer.jpg";
  }
  if (n.includes("biryani") || n.includes("pulao") || n.includes("rice")) {
    return vegType === "nonveg" ? null : "/food/hero-biryani.jpg";
  }
  if (n.includes("thali") || n.includes("dal") || n.includes("curry") || n.includes("masala")) {
    return vegType === "nonveg" ? null : "/food/thali.jpg";
  }

  // Fallback by cuisine (still never showing meat for veg dishes)
  if (c.includes("south indian")) return "/food/dosa.jpg";
  if (c.includes("north indian")) return "/food/paneer.jpg";
  if (c.includes("biryani")) return vegType === "nonveg" ? null : "/food/hero-biryani.jpg";
  if (c.includes("healthy") || c.includes("street food")) return "/food/thali.jpg";

  return null;
}
