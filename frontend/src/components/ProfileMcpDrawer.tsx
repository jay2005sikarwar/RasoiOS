import React, { useState } from "react";
import { Check, ChevronDown, ChevronRight, Code2, Copy, LogOut, Shield, X } from "lucide-react";
import { api } from "../lib/api";
import type { Diet, UserProfile } from "../lib/types";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const CITY_DEFAULT_ADDRESS: Record<string, string> = {
  Bengaluru: "MG Road, Indiranagar, Bengaluru",
  Mumbai: "Bandra West, Mumbai",
  Delhi: "Connaught Place, New Delhi",
  Hyderabad: "Banjara Hills, Hyderabad",
  Pune: "Koregaon Park, Pune",
  Chennai: "T. Nagar, Chennai",
};
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export const ProfileMcpDrawer: React.FC<{
  user: UserProfile;
  token: string;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}> = ({ user, token, onClose, onUpdated, onLogout }) => {
  const [diet, setDiet] = useState<Diet>(user.diet);
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [budget, setBudget] = useState(user.budget);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [showDev, setShowDev] = useState(false);
  const [copied, setCopied] = useState(false);

  const mcpUrl = `${window.location.origin}/mcp`;
  const mcpConfigSnippet = JSON.stringify(
    {
      mcpServers: {
        rasoios: {
          type: "streamable-http",
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2
  );

  const toggleAllergen = (a: string) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  const save = async () => {
    setSaving(true);
    setSavedMsg("");
    try {
      const res = await api.updateProfile({ diet, city, address, budget, allergens });
      onUpdated(res.user);
      setCity(res.user.city);
      setAddress(res.user.address);
      setSavedMsg(`Saved · Showing restaurants in ${res.user.city}`);
    } finally {
      setSaving(false);
    }
  };

  const copyConfig = async () => {
    await navigator.clipboard.writeText(mcpConfigSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 bg-zinc-900/35 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md bg-white border-l border-zinc-200 h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-zinc-900">Your Preferences</h2>
            <p className="text-xs text-zinc-500">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Form */}
        <section className="space-y-4 rounded-2xl border border-zinc-200 bg-[#FAF9F7] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
            <Shield className="w-4 h-4 text-emerald-600" />
            Dietary &amp; Allergen Protection
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-medium text-zinc-500 block mb-1">Diet</label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as Diet)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-900"
              >
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-Veg</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-zinc-500 block mb-1">City</label>
              <select
                value={city}
                onChange={(e) => {
                  const nextCity = e.target.value;
                  setCity(nextCity);
                  if (CITY_DEFAULT_ADDRESS[nextCity]) {
                    setAddress(CITY_DEFAULT_ADDRESS[nextCity]);
                  }
                }}
                className="w-full rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-900"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium text-zinc-500 block mb-1">Delivery Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-zinc-500 block mb-1">Default Budget: ₹{budget}</label>
            <input
              type="range"
              min={150}
              max={3000}
              step={50}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-full accent-orange-600"
            />
          </div>

          <div>
            <p className="text-[11px] font-medium text-zinc-500 mb-1.5">Blocked Allergens</p>
            <div className="flex flex-wrap gap-1.5">
              {ALLERGENS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAllergen(a)}
                  className={`px-2.5 py-1 rounded-full text-[11px] border transition-colors cursor-pointer ${
                    allergens.includes(a)
                      ? "bg-rose-50 border-rose-300 text-rose-700 font-medium"
                      : "bg-white border-zinc-200 text-zinc-500 hover:border-zinc-300"
                  }`}
                >
                  {a.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
            className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
          {savedMsg && <p className="text-xs text-emerald-700 font-medium text-center">{savedMsg}</p>}
        </section>

        {/* Developer MCP Section (collapsed cleanly by default) */}
        <section className="rounded-2xl border border-zinc-200 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDev((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Code2 className="w-4 h-4 text-zinc-400" />
              Connect External AI Assistants (MCP)
            </span>
            {showDev ? <ChevronDown className="w-4 h-4 text-zinc-400" /> : <ChevronRight className="w-4 h-4 text-zinc-400" />}
          </button>
          {showDev && (
            <div className="px-4 pb-4 space-y-2.5 border-t border-zinc-100 pt-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-zinc-500">Claude Desktop · Cursor · MCP Inspector</p>
                <button
                  type="button"
                  onClick={() => void copyConfig()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 hover:text-orange-700 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="rounded-xl bg-zinc-50 border border-zinc-200 p-3 text-[10px] font-mono text-zinc-700 overflow-x-auto">
                {mcpConfigSnippet}
              </pre>
            </div>
          )}
        </section>

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-zinc-200 text-zinc-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );
};
