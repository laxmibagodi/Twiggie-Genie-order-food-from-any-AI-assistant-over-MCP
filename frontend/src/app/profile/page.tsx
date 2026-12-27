"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import {
  apiFetch,
  DatasetMeta,
  FeaturedDish,
  fetchDatasetMeta,
  fetchFeaturedDishes,
  UserProfile,
} from "@/lib/api";
import { getDishPhoto } from "@/lib/photos";

const DIET_META: Record<string, { label: string; desc: string; dot: string }> = {
  veg: { label: "Veg", desc: "Pure vegetarian", dot: "bg-[#22C55E]" },
  jain: { label: "Jain", desc: "No onion, no garlic", dot: "bg-[#22C55E]" },
  eggetarian: { label: "Eggetarian", desc: "Veg + eggs", dot: "bg-amber-400" },
  nonveg: { label: "Non-veg", desc: "All meats & seafood", dot: "bg-[#EF4444]" },
};

const ALLERGEN_LABELS: Record<string, string> = {
  peanut: "Peanuts (Moongphali)",
  tree_nut: "Tree Nuts (Kaju)",
  dairy: "Dairy (Doodh)",
  gluten: "Gluten (Gehun)",
  soy: "Soy",
  egg: "Egg (Anda)",
  shellfish: "Shellfish (Jhinga)",
};

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [meta, setMeta] = useState<DatasetMeta | null>(null);
  const [featured, setFeatured] = useState<FeaturedDish[]>([]);
  const [address, setAddress] = useState("42 Indiranagar 100ft Road, Bengaluru");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState(450);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDatasetMeta().then(setMeta).catch(() => {});
    const tok = localStorage.getItem("twiggy_token");
    if (!tok) {
      router.push("/auth");
      return;
    }
    apiFetch<UserProfile>("/api/auth/me", tok)
      .then((me) => {
        setUser(me);
        setAddress(me.address);
        setCity(me.city);
        setDiet(me.diet);
        setAllergens(me.allergens);
        setBudget(me.default_budget || 450);
      })
      .catch(() => router.push("/auth"));
  }, [router]);

  useEffect(() => {
    fetchFeaturedDishes(city).then(setFeatured).catch(() => {});
  }, [city]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const tok = localStorage.getItem("twiggy_token");
    if (!tok) return;
    setSaving(true);
    setError(null);
    try {
      await apiFetch<UserProfile>("/api/auth/me", tok, {
        method: "PATCH",
        body: JSON.stringify({
          address,
          city,
          diet,
          allergens,
          default_budget: budget,
        }),
      });
      router.push("/chat");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const previewDish = featured[0];

  return (
    <div className="flex min-h-screen flex-col bg-[#050A07] text-[#F5F7F5]">
      <TopBar user={user} showNav rightBadge="Taste & Safety" />

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-start gap-8 px-6 py-8 lg:grid-cols-12">
        {/* Left: Set up your food profile */}
        <form
          onSubmit={handleSave}
          className="tg-card flex flex-col gap-6 p-7 lg:col-span-8"
        >
          <div>
            <h1 className="text-2xl font-bold text-[#F5F7F5]">
              Set up your food profile
            </h1>
            <p className="mt-1 text-xs text-[#8FA596]">
              Genie har order mein aapke rules yaad rakhega — diet, allergens
              aur default budget.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="flex flex-col gap-1.5 text-xs md:col-span-2">
              <span className="text-[#F5F7F5]">Delivery address</span>
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="rounded-xl border border-[#1B3325] bg-[#050A07] px-3.5 py-2.5 text-sm text-[#F5F7F5] focus:border-[#22C55E] focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs">
              <span className="text-[#F5F7F5]">City</span>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="rounded-xl border border-[#1B3325] bg-[#050A07] px-3.5 py-2.5 text-sm text-[#F5F7F5] focus:border-[#22C55E] focus:outline-none"
              >
                {(meta?.cities || ["Bengaluru"]).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="text-xs text-[#F5F7F5]">Dietary preference</span>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(meta?.diets || ["veg", "jain", "eggetarian", "nonveg"]).map((val) => {
                const d = DIET_META[val] || { label: val, desc: val, dot: "bg-[#22C55E]" };
                const active = diet === val;
                return (
                  <button
                    type="button"
                    key={val}
                    onClick={() => setDiet(val)}
                    className={`flex flex-col gap-1.5 rounded-xl border p-3.5 text-left transition ${
                      active
                        ? "border-[#22C55E] bg-[#22C55E]/15"
                        : "border-[#1B3325] bg-[#050A07] hover:border-[#22C55E]/50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${d.dot}`} />
                      <span className="text-sm font-bold text-[#F5F7F5]">
                        {d.label}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#8FA596]">{d.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#F5F7F5]">Allergens to strictly block</span>
              <span className="font-semibold text-[#EF4444]">
                Hard block active
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(meta?.allergens || ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"]).map((key) => {
                const label = ALLERGEN_LABELS[key] || key;
                const active = allergens.includes(key);
                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() =>
                      setAllergens((prev) =>
                        active
                          ? prev.filter((x) => x !== key)
                          : [...prev, key]
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                      active
                        ? "border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]"
                        : "border-[#1B3325] bg-[#050A07] text-[#8FA596] hover:text-[#F5F7F5]"
                    }`}
                  >
                    {active && <AlertTriangle className="h-3.5 w-3.5" />}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-[#1B3325] bg-[#050A07] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#F5F7F5]">Default per-meal budget</span>
              <span className="font-mono text-sm font-bold text-[#22C55E]">
                ₹{budget}
              </span>
            </div>
            <input
              type="range"
              min={150}
              max={2500}
              step={50}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="mt-3 w-full accent-[#22C55E]"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[#8FA596]">
              <span>₹150</span>
              <span>₹1,200</span>
              <span>₹2,500+</span>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => router.push("/chat")}
              className="rounded-xl border border-[#1B3325] bg-[#050A07] px-5 py-2.5 text-xs font-semibold text-[#F5F7F5] hover:border-[#22C55E]"
            >
              Skip for now
            </button>
            <button
              type="submit"
              disabled={saving}
              className="tg-btn rounded-xl px-6 py-2.5 text-xs disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save & start ordering"}
            </button>
          </div>
        </form>

        {/* Right: food photo card and small guard info card */}
        <aside className="flex flex-col gap-5 lg:col-span-4">
          <div className="tg-card overflow-hidden">
            <div className="relative h-52">
              <img
                src="/food/dosa.jpg"
                alt="Safe Match Preview"
                className="h-full w-full object-cover"
              />
              <span className="absolute left-3 top-3 rounded-full border border-[#22C55E]/40 bg-[#050A07]/85 px-3 py-1 text-[11px] font-semibold text-[#22C55E]">
                Safe Match Preview
              </span>
            </div>
            <div className="p-5">
              <div className="text-xs font-semibold text-[#22C55E] uppercase">
                {diet} • {city}
              </div>
              <h3 className="mt-1 text-base font-bold text-[#F5F7F5]">
                {previewDish ? previewDish.name : "Live Safe Picks"}
              </h3>
              <p className="mt-1 text-xs text-[#8FA596]">
                Genie automatically hides dishes with blocked allergens and
                respects your ₹{budget} budget.
              </p>
            </div>
          </div>

          <div className="tg-card flex items-center gap-4 p-4">
            <img
              src="/food/paneer.jpg"
              alt="Hard Allergen Guard"
              className="h-16 w-16 shrink-0 rounded-xl border border-[#1B3325] object-cover"
            />
            <div>
              <div className="text-sm font-bold text-[#F5F7F5]">
                Hard Allergen Guard
              </div>
              <div className="mt-0.5 text-xs text-[#8FA596]">
                {allergens.length} allergens blocked · {diet} active
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
