import React, { useEffect, useState } from "react";
import { ArrowRight, MapPin, ShieldCheck } from "lucide-react";
import { api, saveToken } from "../lib/api";
import type { UserProfile } from "../lib/types";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

const HERO_SLIDES = [
  {
    src: "/img/thali.jpg",
    tag: "Signature Thali",
    caption: "Royal Brass Thali · Dal Makhani, Naan & Kheer",
  },
  {
    src: "/img/tikka.jpg",
    tag: "Tandoor Grill",
    caption: "Smoky Paneer Tikka Skewers · Mint Chutney",
  },
  {
    src: "/img/north-indian.jpg",
    tag: "Chef’s Pick",
    caption: "Creamy Paneer Butter Masala · Garlic Naan",
  },
  {
    src: "/img/south-indian.jpg",
    tag: "Classic Crisp",
    caption: "Golden Masala Dosa · Coconut Chutney & Sambar",
  },
  {
    src: "/img/chaat.jpg",
    tag: "Evening Street",
    caption: "Crispy Samosa & Dahi Papdi Chaat",
  },
];

export const AuthModal: React.FC<{ onAuthenticated: (user: UserProfile, token: string) => void }> = ({
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("aarav@twiggy.demo");
  const [password, setPassword] = useState("Password123!");
  const [name, setName] = useState("");
  const [diet, setDiet] = useState<"veg" | "jain" | "eggetarian" | "nonveg">("veg");
  const [city, setCity] = useState("Bengaluru");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState(500);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((s) => (s + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const toggleAllergen = (a: string) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res =
        mode === "login"
          ? await api.login(email, password)
          : await api.signup({ email, password, name, diet, allergens, city, budget });
      saveToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const quickDemo = async (demoEmail: string) => {
    setError("");
    setLoading(true);
    try {
      const res = await api.login(demoEmail, "Password123!");
      saveToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] bg-white">
      {/* Left Side: Cinematic Auto-Crossfading Editorial Food Showcase */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-zinc-950 min-h-screen">
        {HERO_SLIDES.map((slide, idx) => (
          <img
            key={slide.src}
            src={slide.src}
            alt={slide.caption}
            className={`absolute inset-0 w-full h-full object-cover transition-all duration-[1200ms] ease-out ${
              idx === activeSlide ? "opacity-100 scale-105" : "opacity-0 scale-100"
            }`}
          />
        ))}
        {/* Deep rich editorial vignette for razor-sharp magazine typography */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(10,10,12,0.58) 0%, rgba(10,10,12,0.12) 38%, rgba(10,10,12,0.62) 72%, rgba(10,10,12,0.92) 100%)",
          }}
        />

        {/* Top Wordmark */}
        <div className="relative z-10 p-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[#E23744] text-white font-display font-extrabold text-lg inline-flex items-center justify-center shadow-lg shadow-black/25">
              R
            </span>
            <span className="font-display font-extrabold text-xl text-white tracking-tight drop-shadow-sm">
              RasoiOS
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-black/40 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/20">
            <MapPin className="w-3.5 h-3.5 text-[#E23744]" />
            6 Indian Cities
          </span>
        </div>

        {/* Bottom Editorial Copy & Interactive Dish Switcher */}
        <div className="relative z-10 p-10 space-y-6">
          <div className="space-y-3 max-w-lg">
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300">
              <span className="w-6 h-px bg-amber-300" />
              {HERO_SLIDES[activeSlide].tag}
            </span>
            <h2 className="font-display text-4xl xl:text-[44px] font-extrabold text-white leading-[1.08] tracking-tight drop-shadow">
              Cravings delivered.
              <br />
              Every bite verified.
            </h2>
            <p className="text-sm text-zinc-200 leading-relaxed">
              {HERO_SLIDES[activeSlide].caption} — explore 120+ open kitchens with live GPS tracking and allergen checks built into every dish.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-6 max-w-md pt-4 border-t border-white/20">
            <div>
              <div className="text-2xl font-extrabold text-white">120+</div>
              <div className="text-[11px] text-zinc-300">Restaurants</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-white">3,000+</div>
              <div className="text-[11px] text-zinc-300">Menu dishes</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-white">~25 min</div>
              <div className="text-[11px] text-zinc-300">Avg. delivery</div>
            </div>
          </div>

          {/* Clickable Interactive Dish Preview Strip */}
          <div className="flex items-center gap-3 pt-1">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.src}
                type="button"
                onClick={() => setActiveSlide(idx)}
                title={slide.caption}
                className={`relative rounded-xl overflow-hidden transition-all duration-300 cursor-pointer ${
                  idx === activeSlide
                    ? "w-16 h-16 ring-2 ring-[#E23744] ring-offset-2 ring-offset-black/70 scale-105"
                    : "w-12 h-12 opacity-65 hover:opacity-100 ring-1 ring-white/40"
                }`}
              >
                <img src={slide.src} alt={slide.tag} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Side: Clean, Sharp, Pure-White Real Product Sign-In Surface */}
      <div className="flex flex-col justify-between min-h-screen px-6 sm:px-12 lg:px-16 py-8 bg-white">
        {/* Mobile Wordmark */}
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2 lg:hidden">
            <span className="w-8 h-8 rounded-lg bg-[#E23744] text-white font-display font-extrabold text-sm inline-flex items-center justify-center">
              R
            </span>
            <span className="font-display font-extrabold text-lg text-zinc-900">RasoiOS</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError("");
            }}
            className="text-xs font-semibold text-zinc-600 hover:text-zinc-900 cursor-pointer"
          >
            {mode === "login" ? (
              <>
                New here? <span className="text-[#E23744] font-bold">Create account</span>
              </>
            ) : (
              <>
                Already have an account? <span className="text-[#E23744] font-bold">Sign in</span>
              </>
            )}
          </button>
        </div>

        {/* Form Block */}
        <div className="w-full max-w-sm mx-auto space-y-6 my-8">
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl font-extrabold text-zinc-900 tracking-tight">
              {mode === "login" ? "Sign in" : "Create account"}
            </h1>
            <p className="text-sm text-zinc-500">
              {mode === "login"
                ? "Enter your details to order food near you."
                : "Set your dietary profile once — protected on every order."}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-700">Full name</label>
                <input
                  type="text"
                  required
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-700">Email address</label>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-700">Password</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors"
              />
            </div>

            {mode === "signup" && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-zinc-700">Diet</label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value as typeof diet)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
                    >
                      <option value="veg">Vegetarian</option>
                      <option value="jain">Jain</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-zinc-700">City</label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-700">Default budget: ₹{budget}</label>
                  <input
                    type="range"
                    min={150}
                    max={2500}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full accent-[#E23744] mt-1"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-700 block mb-1.5">Allergens to avoid</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGENS.map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleAllergen(a)}
                        className={`px-2.5 py-1 rounded-md text-[11px] border font-medium transition-colors cursor-pointer ${
                          allergens.includes(a)
                            ? "bg-rose-50 border-[#E23744] text-[#E23744]"
                            : "bg-white border-zinc-200 text-zinc-600 hover:border-zinc-400"
                        }`}
                      >
                        {a.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-[#E23744] bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 font-medium">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-lg bg-[#E23744] hover:bg-[#c82d39] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? "Signing in..." : mode === "login" ? "Continue" : "Create account"}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Subtle Quick Demo Strip */}
          <div className="pt-5 border-t border-zinc-200 space-y-2.5">
            <p className="text-[11px] font-semibold text-zinc-500">Quick demo sign-in</p>
            <div className="flex flex-wrap gap-2">
              {[
                { email: "aarav@twiggy.demo", label: "Aarav · Veg" },
                { email: "meera@twiggy.demo", label: "Meera · Jain" },
                { email: "rohan@twiggy.demo", label: "Rohan · Non-veg" },
              ].map((d) => (
                <button
                  key={d.email}
                  type="button"
                  disabled={loading}
                  onClick={() => void quickDemo(d.email)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer"
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Clean Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-zinc-400 pt-4 border-t border-zinc-100">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#267E3E]" />
            The World&apos;s First MCP-Powered AI Food Commerce Layer
          </span>
          <span>Bengaluru · Mumbai · Delhi · Hyderabad · Pune · Chennai</span>
        </div>
      </div>
    </div>
  );
};
