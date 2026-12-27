"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Flame,
  Mic,
  MicOff,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import { TopBar } from "@/components/TopBar";
import {
  apiFetch,
  DatasetMeta,
  FeaturedDish,
  fetchDatasetMeta,
  fetchFeaturedDishes,
  UserProfile,
} from "@/lib/api";

const EXAMPLE_CHIPS = [
  "Jain thali under ₹350",
  "Spicy veg under ₹300 in 30 mins",
  "Chicken biryani for two",
];

export default function LandingPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [featured, setFeatured] = useState<FeaturedDish[]>([]);
  const [meta, setMeta] = useState<DatasetMeta | null>(null);
  const [prompt, setPrompt] = useState("Kuch teekha under ₹300, no peanuts");
  const [listening, setListening] = useState(false);

  useEffect(() => {
    fetchFeaturedDishes("Bengaluru")
      .then(setFeatured)
      .catch(() => {});
    fetchDatasetMeta().then(setMeta).catch(() => {});
    const tok = localStorage.getItem("twiggy_token");
    if (tok) {
      apiFetch<UserProfile>("/api/auth/me", tok)
        .then(setUser)
        .catch(() => {});
    }
  }, []);

  function startOrder(q?: string) {
    const query = (q ?? prompt).trim();
    if (query) localStorage.setItem("twiggy_pending_prompt", query);
    const tok = localStorage.getItem("twiggy_token");
    router.push(tok ? "/chat" : "/auth");
  }

  function handleVoice() {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SpeechRec as any)();
    rec.lang = "en-IN";
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => {
      setPrompt(e.results[0][0].transcript);
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  const heroDish = featured[0];

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#050A07] text-[#F5F7F5]">
      <TopBar user={user} />

      <div className="relative flex flex-1 flex-col justify-between">
        {/* Full-width biryani photo with flying leaves and spices + dark fade on left */}
        <div className="pointer-events-none absolute inset-0 z-0">
          <img
            src="/food/hero-biryani.jpg"
            alt="Steaming Hyderabadi Veg Biryani with mint leaves and spices"
            className="h-full w-full object-cover object-right"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#050A07] via-[#050A07]/65 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050A07] via-transparent to-transparent" />
        </div>

        <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-8 px-6 py-12 lg:grid-cols-12">
          <div className="flex flex-col gap-7 lg:col-span-7">
            <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#22C55E]/40 bg-[#0C1510]/85 px-3.5 py-1.5 text-xs font-medium text-[#22C55E]">
              <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
              Allergen-checked AI food concierge
            </div>

            <div className="space-y-3">
              <h1 className="text-4xl font-extrabold tracking-tight text-[#F5F7F5] sm:text-6xl">
                Hungry? Just say it.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#8FA596]">
                Bhookh lagi hai? Bas bol do! Tell Twiggy Genie your cravings,
                budget, and allergies — garam-garam Indian dishes with live
                allergen safety in seconds.
              </p>
            </div>

            {/* Wide prompt bar with mic + Order with Genie */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                startOrder();
              }}
              className="tg-card flex flex-col items-stretch gap-2.5 border-[#22C55E]/50 p-2.5 shadow-[0_0_40px_rgba(34,197,94,0.2)] sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-3 px-3">
                <Sparkles className="h-5 w-5 shrink-0 text-[#22C55E]" />
                <input
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Kuch teekha under ₹300, no peanuts..."
                  className="w-full bg-transparent py-1.5 text-sm text-[#F5F7F5] placeholder-[#8FA596] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleVoice}
                  aria-label="Speak your order"
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border border-[#1B3325] bg-[#050A07] ${
                    listening ? "text-[#EF4444]" : "text-[#22C55E]"
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  type="submit"
                  className="tg-btn inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs"
                >
                  Order with Genie
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>

            {/* Example chips */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="text-[#8FA596]">Try asking:</span>
              {EXAMPLE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => startOrder(chip)}
                  className="rounded-full border border-[#1B3325] bg-[#0C1510]/85 px-3.5 py-1.5 text-[#F5F7F5] hover:border-[#22C55E]"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Floating info cards on right */}
          <div className="hidden min-h-[340px] flex-col justify-between lg:col-span-5 lg:flex">
            <div className="tg-card flex items-center gap-3 self-end border-[#22C55E]/40 px-4 py-3 shadow-[0_0_28px_rgba(34,197,94,0.18)]">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#22C55E]/40 bg-[#050A07] text-[#22C55E]">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-bold text-[#F5F7F5]">
                  Peanut-Free Verified
                </div>
                <div className="text-xs text-[#22C55E]">
                  {meta ? `${meta.dishes_count} Dishes • ${meta.restaurants_count} Restaurants` : "Live Dataset • Guarded"}
                </div>
              </div>
            </div>

            {heroDish && (
              <Link
                href="/chat"
                className="tg-card flex items-center gap-3 self-start px-4 py-3 hover:border-[#22C55E]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#22C55E]/40 bg-[#050A07] text-[#22C55E]">
                  <Flame className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-sm font-bold text-[#F5F7F5]">
                    {heroDish.name} • ₹{heroDish.price}
                  </div>
                  <div className="text-xs text-[#8FA596]">
                    {heroDish.eta_minutes} min ETA • {heroDish.restaurant_name}
                  </div>
                </div>
              </Link>
            )}
          </div>
        </main>

        {/* 3 Feature cards below */}
        <footer className="relative z-10 mx-auto w-full max-w-7xl px-6 pb-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="tg-card flex items-center gap-3.5 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#22C55E]/40 bg-[#050A07] text-[#22C55E]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold text-[#F5F7F5]">
                  Hard Allergen Guard
                </div>
                <div className="text-xs text-[#8FA596]">
                  Blocks unsafe ingredients automatically
                </div>
              </div>
            </div>
            <div className="tg-card flex items-center gap-3.5 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#22C55E]/40 bg-[#050A07] text-[#22C55E]">
                <Zap className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold text-[#F5F7F5]">
                  Live Kitchen & ETA
                </div>
                <div className="text-xs text-[#8FA596]">
                  Real-time prep + travel ETA check
                </div>
              </div>
            </div>
            <div className="tg-card flex items-center gap-3.5 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#22C55E]/40 bg-[#050A07] text-[#22C55E]">
                <Terminal className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold text-[#F5F7F5]">MCP Ready</div>
                <div className="text-xs text-[#8FA596]">
                  Order from Claude or Cursor via token
                </div>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
