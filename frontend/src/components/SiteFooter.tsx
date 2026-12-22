import React from "react";
import type { InfoTab } from "./InfoModal";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const CUISINES = [
  "Biryani",
  "South Indian",
  "North Indian",
  "Street Food",
  "Chinese",
  "Healthy",
  "Desserts",
  "Seafood",
];

export const SiteFooter: React.FC<{
  onOpenInfo: (tab: InfoTab) => void;
  onBrowseMenu: (opts?: { cuisine?: string; city?: string }) => void;
  onOpenOrders: () => void;
  onOpenCart: () => void;
}> = ({ onOpenInfo, onBrowseMenu, onOpenOrders, onOpenCart }) => {
  return (
    <footer className="bg-[#0D3B22] text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand Block */}
          <div className="lg:col-span-4 space-y-4 pr-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white text-[#0D3B22] font-display font-extrabold text-xl inline-flex items-center justify-center shadow-xs select-none shrink-0">
                R
              </div>
              <span className="font-display font-extrabold text-2xl tracking-tight text-white">
                RasoiOS
              </span>
            </div>
            <p className="text-[15px] leading-relaxed text-emerald-100/85 max-w-xs">
              Menu items, allergen checks, and MCP-powered ordering from verified city kitchens — checked, structured, and open about rules.
            </p>
          </div>

          {/* Platform Column */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-sm font-bold text-white tracking-wide">App</h3>
            <ul className="space-y-3 text-[15px] text-emerald-100/85">
              <li>
                <button type="button" onClick={() => onBrowseMenu()} className="hover:text-white transition-colors cursor-pointer">
                  Browse menus
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenOrders} className="hover:text-white transition-colors cursor-pointer">
                  My orders
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenCart} className="hover:text-white transition-colors cursor-pointer">
                  Cart &amp; checkout
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo("developer")} className="hover:text-white transition-colors cursor-pointer">
                  Developer portal
                </button>
              </li>
            </ul>
          </div>

          {/* Menu Data Column */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-sm font-bold text-white tracking-wide">Menu data</h3>
            <ul className="space-y-3 text-[15px] text-emerald-100/85">
              {CUISINES.slice(0, 6).map((cuisine) => (
                <li key={cuisine}>
                  <button
                    type="button"
                    onClick={() => onBrowseMenu({ cuisine })}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {cuisine}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Cities Column */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-sm font-bold text-white tracking-wide">Cities</h3>
            <ul className="space-y-3 text-[15px] text-emerald-100/85">
              {CITIES.map((city) => (
                <li key={city}>
                  <button
                    type="button"
                    onClick={() => onBrowseMenu({ city })}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {city}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Legal Column */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-sm font-bold text-white tracking-wide">Support</h3>
            <ul className="space-y-3 text-[15px] text-emerald-100/85">
              <li>
                <button type="button" onClick={() => onOpenInfo("faq")} className="hover:text-white transition-colors cursor-pointer">
                  FAQ
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo("contact")} className="hover:text-white transition-colors cursor-pointer">
                  Contact
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo("sources")} className="hover:text-white transition-colors cursor-pointer">
                  Data sources
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo("terms")} className="hover:text-white transition-colors cursor-pointer">
                  Terms of Use
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo("privacy")} className="hover:text-white transition-colors cursor-pointer">
                  Privacy Policy
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Hairline Bar */}
        <div className="mt-12 pt-6 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-emerald-100/80">
          <div>
            © 2026 RasoiOS · The World&apos;s First MCP-Powered AI Food Commerce Layer.
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => onOpenInfo("privacy")}
              className="underline underline-offset-4 hover:text-white transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onOpenInfo("contact")}
              className="underline underline-offset-4 hover:text-white transition-colors cursor-pointer"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => onOpenInfo("developer")}
              className="underline underline-offset-4 hover:text-white transition-colors cursor-pointer"
            >
              Developer portal
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
