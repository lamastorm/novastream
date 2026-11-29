import React from "react";

export const PLATFORMS = [
  {
    id: 213,
    providerId: 8,
    name: "Netflix",
    color: "from-red-600 to-rose-700",
    badge: "N",
  },
  {
    id: 1112,
    providerId: 283,
    name: "Crunchyroll",
    color: "from-orange-500 to-amber-600",
    badge: "CR",
  },
  {
    id: 2739,
    providerId: 337,
    name: "Disney+",
    color: "from-blue-600 to-indigo-700",
    badge: "D+",
  },
  {
    id: 1024,
    providerId: 119,
    name: "Prime Video",
    color: "from-sky-600 to-cyan-700",
    badge: "PV",
  },
  {
    id: 49,
    providerId: 1899,
    name: "HBO Max",
    color: "from-purple-600 to-violet-800",
    accent: "bg-purple-500",
    badge: "MAX",
  },
  {
    id: 2552,
    providerId: 350,
    name: "Apple TV+",
    color: "from-zinc-600 to-zinc-800",
    accent: "bg-white",
    badge: "TV+",
  },
];

export default function PlatformFilter({ selectedPlatform, onSelectPlatform }) {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 mb-7 select-none">
      {PLATFORMS.map((platform) => {
        const isSelected = selectedPlatform === platform.id;
        return (
          <button
            key={platform.id}
            tabIndex={0}
            data-focusable="true"
            onClick={() => onSelectPlatform(isSelected ? null : platform.id)}
            className={`erodium-card relative overflow-hidden flex items-center justify-center gap-2 py-3 px-3 rounded-xl border text-xs sm:text-sm font-black tracking-tight cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              isSelected
                ? `bg-gradient-to-r ${platform.color} text-white border-white/40`
                : "bg-[#111113] hover:bg-zinc-900 text-zinc-200 hover:text-white border-white/10 hover:border-orange-500/60"
            }`}
          >
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/50 border border-white/10 font-black tracking-wider">
              {platform.badge}
            </span>
            <span className="truncate">{platform.name}</span>
          </button>
        );
      })}
    </div>
  );
}
