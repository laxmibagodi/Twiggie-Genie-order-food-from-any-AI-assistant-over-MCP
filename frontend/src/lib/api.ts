export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  city: string;
  address: string;
  diet: string;
  allergens: string[];
  default_budget: number | null;
}

export interface CartItem {
  dish_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Cart {
  restaurant_id: string | null;
  restaurant_name: string | null;
  is_open: boolean | null;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  item_count: number;
  eta_minutes: number | null;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  delivery_address: string;
  eta_minutes: number;
  requires_high_value_confirmation: boolean;
  exceeds_default_budget: boolean;
  default_budget: number | null;
  warning: string | null;
}

export interface Order {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  delivery_address: string;
  status: string;
  eta_minutes: number;
  created_at: string;
}

export interface DishCardItem {
  id: string;
  restaurant_id: string;
  restaurant_name?: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes: number | null;
}

export interface ToolTraceItem {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  error?: { code?: string; message?: string } | null;
}

export interface FeaturedDish {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  cuisine: string;
  name: string;
  veg_type: string;
  spice_level: number;
  price: number;
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
}

export interface DatasetMeta {
  restaurants_count: number;
  dishes_count: number;
  cities: string[];
  cuisines: string[];
  diets: string[];
  allergens: string[];
}

export async function fetchDatasetMeta(): Promise<DatasetMeta> {
  return apiFetch<DatasetMeta>("/api/meta", null);
}

export async function fetchFeaturedDishes(city = "Bengaluru"): Promise<FeaturedDish[]> {
  return apiFetch<FeaturedDish[]>(`/api/featured?city=${encodeURIComponent(city)}`, null);
}

export async function apiFetch<T>(
  path: string,
  token: string | null,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.detail?.message || data?.detail || `Request failed (${res.status})`;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return data as T;
}

export async function streamChat(
  token: string,
  payload: {
    message: string;
    history: { role: string; content: string }[];
    pending_high_value_ack: boolean;
  },
  handlers: {
    onTool: (tc: ToolTraceItem) => void;
    onDelta: (text: string) => void;
    onDone: (result: {
      reply: string;
      tool_trace: ToolTraceItem[];
      dish_cards?: DishCardItem[];
      allergen_blocked?: { code?: string; message?: string } | null;
      cart: Cart;
      preview: OrderPreview | null;
      order: Order | null;
    }) => void;
  }
) {
  const res = await fetch(`${API_BASE}/api/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok || !res.body) {
    throw new Error(`Chat failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split("\n\n");
    buffer = parts.pop() || "";

    for (const part of parts) {
      const lines = part.split("\n");
      let event = "message";
      let dataStr = "";
      for (const line of lines) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:")) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      const parsed = JSON.parse(dataStr);
      if (event === "tool") handlers.onTool(parsed);
      else if (event === "delta") handlers.onDelta(parsed.text || "");
      else if (event === "done") handlers.onDone(parsed);
    }
  }
}
