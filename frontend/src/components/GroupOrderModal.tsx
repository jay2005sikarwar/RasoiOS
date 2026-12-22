import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Link2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import type { CartView, OrderPreview, RestaurantItem, UserProfile } from "../lib/types";
import { getDishImage } from "../lib/foodImages";
import { RatingPill, VegBadge } from "./BrandUI";

export interface GroupOrderData {
  code: string;
  hostUserId: string;
  hostName: string;
  restaurantId: string;
  restaurantName: string;
  city: string;
  cuisine: string;
  rating: number;
  isOpen: boolean;
  status: string;
  subtotal: number;
  itemCount: number;
  participants: string[];
  items: Array<{
    id: number;
    participantName: string;
    participantDiet: string;
    dishId: string;
    dishName: string;
    vegType: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  menu: Array<{
    id: string;
    name: string;
    veg_type: "veg" | "egg" | "nonveg";
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
    price: number;
    rating: number;
  }>;
}

export const GroupOrderModal: React.FC<{
  user: UserProfile | null;
  initialCode?: string | null;
  restaurants: RestaurantItem[];
  onClose: () => void;
  onMergedToCheckout: (cart: CartView, preview: OrderPreview | null) => void;
}> = ({ user, initialCode = null, restaurants, onClose, onMergedToCheckout }) => {
  const [group, setGroup] = useState<GroupOrderData | null>(null);
  const [joinCode, setJoinCode] = useState(initialCode || "");
  const [loading, setLoading] = useState(Boolean(initialCode));
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  // Friend entry state
  const [friendName, setFriendName] = useState(user?.name.split(" ")[0] || "");
  const [friendDiet, setFriendDiet] = useState<"veg" | "jain" | "eggetarian" | "nonveg">(user?.diet || "veg");
  const [friendAllergen, setFriendAllergen] = useState(user?.allergens[0] || "");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadGroup = async (code: string) => {
    setLoading(true);
    setErr("");
    try {
      const data = await api.getGroupOrder(code.trim().toUpperCase());
      setGroup(data);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) void loadGroup(initialCode);
  }, [initialCode]);

  // Light live refresh while group is open
  useEffect(() => {
    if (!group || group.status !== "OPEN") return;
    const t = setInterval(() => {
      api.getGroupOrder(group.code).then(setGroup).catch(() => {});
    }, 4500);
    return () => clearInterval(t);
  }, [group?.code, group?.status]);

  const handleCreate = async (restaurantId: string) => {
    setLoading(true);
    setErr("");
    try {
      const created = await api.createGroupOrder(restaurantId);
      setGroup(created);
      window.history.replaceState({}, "", `?group=${created.code}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const shareUrl = group ? `${window.location.origin}/?group=${group.code}` : "";

  const copyShareLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleAddItem = async (dishId: string) => {
    if (!group) return;
    if (!friendName.trim()) {
      setErr("Enter your name first so friends know who ordered this.");
      return;
    }
    setBusyId(dishId);
    setErr("");
    try {
      const updated = await api.addGroupOrderItem(group.code, {
        participantName: friendName.trim(),
        participantDiet: friendDiet,
        participantAllergens: friendAllergen ? [friendAllergen] : [],
        dishId,
        quantity: 1,
      });
      setGroup(updated);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (itemId: number) => {
    if (!group) return;
    try {
      const updated = await api.removeGroupOrderItem(group.code, itemId);
      setGroup(updated);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const handleCheckout = async () => {
    if (!group) return;
    setLoading(true);
    setErr("");
    try {
      const res = await api.checkoutGroupOrder(group.code);
      window.history.replaceState({}, "", window.location.pathname);
      onMergedToCheckout(res.cart, res.preview);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const isHost = Boolean(group && user && group.hostUserId === user.id);

  // Deduplicate menu for crisp display
  const uniqueMenu = group
    ? Array.from(
        new Map(
          group.menu.map((d) => [d.name.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "").toLowerCase(), d])
        ).values()
      ).slice(0, 12)
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-3xl border border-zinc-200 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 bg-[#FAF9F7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0D3B22] text-white flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-extrabold text-zinc-900 truncate">
                {group ? `Group Order · ${group.restaurantName}` : "Start or Join a Group Order"}
              </h2>
              <p className="text-xs text-zinc-500">
                {group
                  ? `Code ${group.code} · ${group.participants.length} friend${group.participants.length === 1 ? "" : "s"} joined · Safe diet checks per person`
                  : "Share a live link so friends can add their own dishes with personal allergy checks."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {err && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 px-4 py-3 text-sm">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#E23744]" />
              <span>{err}</span>
            </div>
          )}

          {!group ? (
            <div className="space-y-6">
              {/* Join existing code */}
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 space-y-2.5">
                <label className="text-sm font-bold text-zinc-900 block">Have a friend&apos;s group code?</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. GRP-A1B2C3"
                    className="flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase focus:outline-none focus:border-[#0D3B22]"
                  />
                  <button
                    type="button"
                    disabled={!joinCode.trim() || loading}
                    onClick={() => void loadGroup(joinCode)}
                    className="px-5 py-2.5 rounded-xl bg-[#0D3B22] hover:bg-[#092b18] text-white text-sm font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Join
                  </button>
                </div>
              </div>

              {/* Create new group order */}
              {user && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-zinc-900">
                    Or pick an open restaurant to host a new group order
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {restaurants
                      .filter((r) => r.is_open)
                      .slice(0, 6)
                      .map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          disabled={loading}
                          onClick={() => void handleCreate(r.id)}
                          className="text-left rounded-2xl border border-zinc-200 hover:border-[#0D3B22] bg-white p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-zinc-900 truncate">{r.name}</span>
                              <RatingPill rating={r.rating} />
                            </div>
                            <p className="text-xs text-zinc-500 mt-0.5 truncate">
                              {r.cuisine} · {r.city} · {r.estimated_eta_minutes} mins
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-[#0D3B22] text-xs font-bold shrink-0">
                            <Link2 className="w-3.5 h-3.5" /> Start
                          </span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Share link + friend profile + menu */}
              <div className="lg:col-span-7 space-y-4">
                {/* Share Link Box */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0D3B22]">Shareable Group Link</div>
                    <code className="text-xs text-emerald-900 break-all">{shareUrl}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyShareLink()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D3B22] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied link" : "Copy link"}
                  </button>
                </div>

                {/* Your Name & Safety Profile */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl border border-zinc-200 bg-[#FAF9F7] p-3.5">
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600 block mb-1">Your name</label>
                    <input
                      type="text"
                      value={friendName}
                      onChange={(e) => setFriendName(e.target.value)}
                      placeholder="Friend's name"
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0D3B22]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600 block mb-1">Diet check</label>
                    <select
                      value={friendDiet}
                      onChange={(e) => setFriendDiet(e.target.value as typeof friendDiet)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0D3B22]"
                    >
                      <option value="veg">Veg</option>
                      <option value="jain">Jain</option>
                      <option value="eggetarian">Eggetarian</option>
                      <option value="nonveg">Non-Veg</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-600 block mb-1">Allergen to block</label>
                    <select
                      value={friendAllergen}
                      onChange={(e) => setFriendAllergen(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#0D3B22]"
                    >
                      <option value="">None</option>
                      <option value="peanut">Peanut</option>
                      <option value="dairy">Dairy</option>
                      <option value="gluten">Gluten</option>
                      <option value="soy">Soy</option>
                      <option value="tree_nut">Tree nut</option>
                      <option value="egg">Egg</option>
                      <option value="shellfish">Shellfish</option>
                    </select>
                  </div>
                </div>

                {/* Menu Picker */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-zinc-700 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#267E3E]" />
                    Add dishes (guardrails enforced for {friendName || "each friend"})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {uniqueMenu.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-xl border border-zinc-200 bg-white p-2.5 flex items-center gap-2.5"
                      >
                        <img
                          src={getDishImage(d.name, group.cuisine, d.id)}
                          alt={d.name}
                          className="w-12 h-12 rounded-lg object-cover shrink-0 bg-zinc-100"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <VegBadge type={d.veg_type} />
                            <span className="text-xs font-bold text-zinc-900 truncate">
                              {d.name.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "")}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">
                            ₹{d.price}
                            {d.allergens.length > 0 ? ` · ${d.allergens.join(", ")}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === d.id || group.status !== "OPEN"}
                          onClick={() => void handleAddItem(d.id)}
                          className="p-1.5 rounded-lg border border-emerald-600/40 text-[#267E3E] hover:bg-[#267E3E] hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
                          title="Add to group cart"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Combined Group Cart */}
              <div className="lg:col-span-5 rounded-2xl border border-zinc-200 bg-[#FAF9F7] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-900">Group Cart ({group.itemCount})</h3>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-zinc-600">
                    {group.status}
                  </span>
                </div>

                {group.items.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-8 text-center">
                    No items added yet. Pick a dish or share the link with friends!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {group.items.map((it) => (
                      <div
                        key={it.id}
                        className="rounded-xl bg-white border border-zinc-200 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-900 truncate">
                            {it.quantity}× {it.dishName.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "")}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {it.participantName} ({it.participantDiet}) · ₹{it.lineTotal}
                          </div>
                        </div>
                        {group.status === "OPEN" && (
                          <button
                            type="button"
                            onClick={() => void handleRemove(it.id)}
                            className="p-1 text-zinc-400 hover:text-rose-600 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-auto pt-3 border-t border-zinc-200 space-y-3">
                  <div className="flex items-center justify-between text-sm font-extrabold text-zinc-900">
                    <span>Group Subtotal</span>
                    <span>₹{group.subtotal}</span>
                  </div>
                  {isHost ? (
                    <button
                      type="button"
                      disabled={group.items.length === 0 || group.status !== "OPEN" || loading}
                      onClick={() => void handleCheckout()}
                      className="w-full py-2.5 rounded-xl bg-[#E23744] hover:bg-[#c82d39] text-white text-sm font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {group.status === "CHECKED_OUT" ? "Moved to Checkout" : "Move Group Cart to Checkout"}
                    </button>
                  ) : (
                    <p className="text-[11px] text-zinc-500 text-center">
                      Waiting for host <strong>{group.hostName}</strong> to review &amp; place the order.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
