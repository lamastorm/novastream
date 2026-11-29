import React from "react";
import { Play, Plus, Check } from "lucide-react";
import { IMAGE_BASE_URL } from "../api/tmdb";

function MediaCard({
  item,
  onSelect,
  isFavorite,
  onToggleFavorite,
  variant = "poster",
}) {
  if (!item) return null;

  const title = item.title || item.name || "Titre inconnu";
  const date = String(item.release_date || item.first_air_date || "");
  const year = date ? (isNaN(new Date(date).getFullYear()) ? "" : String(new Date(date).getFullYear())) : "";
  const voteNum = Number(item.vote_average);
  const rating = !isNaN(voteNum) && voteNum > 0 ? voteNum.toFixed(1) : null;
  const posterUrl =
    item.customPoster ||
    (item.poster_path
      ? `${IMAGE_BASE_URL}/w342${item.poster_path}`
      : "https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?w=400&auto=format&fit=crop&q=80");

  const isKnownTV =
    item.id === 1399 ||
    item.id === 94997 ||
    (item.title && item.title.toLowerCase().includes("game of thrones")) ||
    (item.name && item.name.toLowerCase().includes("game of thrones"));

  const isExplicitMovie =
    !isKnownTV &&
    (item.media_type === "movie" ||
      Boolean(
        item.release_date &&
          !item.first_air_date &&
          !item.number_of_seasons &&
          !item.seasons?.length &&
          !item.season &&
          !item.episode
      ));

  const isSeries =
    isKnownTV ||
    (!isExplicitMovie &&
      (item.media_type === "tv" ||
        Boolean(item.first_air_date && !item.release_date) ||
        Boolean(item.number_of_seasons) ||
        Boolean(item.seasons?.length) ||
        Boolean(item.name && !item.title) ||
        Number(item.season) > 1 ||
        Number(item.episode) > 1 ||
        item.source === "anime-sama" ||
        item.source === "anilist" ||
        item.source === "mal" ||
        String(item.id).startsWith("as_")));

  const hasProgress = Boolean(
    (isSeries && item.season !== undefined && item.episode !== undefined) ||
      item.watchedAt ||
      item.lastSeason ||
      item.lastEpisode ||
      item.progress !== undefined
  );

  const isAnime =
    item.original_language === "ja" &&
    (item.genre_ids?.includes(16) || item.genres?.some((g) => g.id === 16));

  const mediaTypeLabel = isAnime ? "Anime" : isSeries ? "Série" : "Film";
  const seasonNum = Number(item.season) || 1;
  const episodeNum = Number(item.episode) || 1;

  const landscapeUrl = item.backdrop_path
    ? `${IMAGE_BASE_URL}/w780${item.backdrop_path}`
    : posterUrl;

  if (variant === "landscape") {
    const timeLabel =
      item.currentTime > 10
        ? `${Math.floor(item.currentTime / 60)}:${String(Math.floor(item.currentTime % 60)).padStart(2, "0")}`
        : "";
    const progressPct = Number(item.progress) > 0 ? Math.min(100, Math.max(4, Number(item.progress))) : 0;

    return (
      <div
        tabIndex={0}
        role="button"
        data-focusable="true"
        onClick={() => onSelect(item)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(item);
          }
        }}
        className="erodium-card group relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-zinc-900 border border-white/10 hover:border-orange-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer flex-shrink-0 select-none"
      >
        <img
          src={landscapeUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
        />

        {/* Cinema bottom vignette */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 to-transparent" />

        {/* New Episode Badge */}
        {item.hasNewEpisode && (
          <div className="absolute top-2.5 left-2.5 z-20 px-2 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-black uppercase tracking-wide">
            {item.newEpisodeLabel || "🔥 Nouvel Ép."}
          </div>
        )}

        {/* Episode / Type Pill top-right */}
        <div className="absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded-md bg-black/80 border border-white/15 text-[10px] font-extrabold text-zinc-200">
          {isSeries ? `S${seasonNum} · E${episodeNum}` : mediaTypeLabel}
        </div>

        {/* Center Play Circle */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-11 h-11 rounded-full bg-white/95 text-black flex items-center justify-center opacity-85 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
            <Play className="w-5 h-5 fill-black ml-0.5" />
          </div>
        </div>

        {/* Bottom Title + Time + Flush Progress Bar */}
        <div className="absolute bottom-0 inset-x-0 z-10">
          <div className="px-3 pb-2 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-extrabold text-white truncate">
                {title}
              </h4>
              <p className="text-[11px] font-semibold text-zinc-300">
                {isSeries ? `Reprendre S${seasonNum}E${episodeNum}` : "Reprendre le film"}
                {timeLabel ? ` · ${timeLabel}` : ""}
              </p>
            </div>
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-orange-600 text-white flex-shrink-0">
              Reprendre
            </span>
          </div>
          <div className="w-full h-1 bg-zinc-800">
            <div
              className="h-full bg-erodium-gradient"
              style={{ width: `${progressPct || 12}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      tabIndex={0}
      role="button"
      data-focusable="true"
      onClick={() => onSelect(item)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(item);
        }
      }}
      className="erodium-card group relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-zinc-900 border border-white/10 hover:border-orange-500 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex-shrink-0 select-none"
    >
      {/* Full-bleed Poster */}
      <img
        src={posterUrl}
        alt={title}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover"
      />

      {/* New Episode Badge */}
      {item.hasNewEpisode && (
        <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-black uppercase tracking-wide shadow-md">
          {item.newEpisodeLabel || "🔥 Nouvel Ép."}
        </div>
      )}

      {/* Permanent Resume Pill for History Items */}
      {hasProgress && (
        <div className="absolute bottom-2 left-2 right-2 z-10 rounded-lg bg-black/95 border border-orange-500/50 text-white overflow-hidden">
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500 flex-shrink-0" />
              <span className="text-[11px] font-bold text-white truncate">
                {isSeries ? `S${seasonNum}E${episodeNum}` : "En cours"}
                {item.currentTime > 10
                  ? ` · ${Math.floor(item.currentTime / 60)}:${String(
                      Math.floor(item.currentTime % 60)
                    ).padStart(2, "0")}`
                  : ""}
              </span>
            </div>
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-erodium-gradient text-white flex items-center gap-1 flex-shrink-0">
              <Play className="w-2.5 h-2.5 fill-white" />
              Reprendre
            </span>
          </div>
          {Number(item.progress) > 0 && (
            <div className="w-full h-1 bg-zinc-800">
              <div
                className="h-full bg-erodium-gradient"
                style={{ width: `${Math.min(100, Math.max(4, Number(item.progress)))}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Static Cinema Bottom Title & Rating (Always readable on Xbox without hover!) */}
      {!hasProgress && (
        <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-8 pb-2.5 px-2.5 group-hover:opacity-0 group-focus-visible:opacity-0 transition-opacity duration-150 pointer-events-none">
          <h4 className="text-xs font-bold text-white line-clamp-1 leading-tight">
            {title}
          </h4>
          <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-300 mt-0.5">
            <span>{year || mediaTypeLabel}</span>
            {rating && <span className="text-amber-400">★ {rating}</span>}
          </div>
        </div>
      )}

      {/* Hover / Focus Overlay (SkyStream sleek dark gradient with Orange/Violet accents) */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-3">
        {/* Top Row: Category Badge & Watchlist + Button */}
        <div className="flex items-center justify-between w-full">
          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-erodium-gradient text-white shadow">
            {mediaTypeLabel}
          </span>

          {onToggleFavorite && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(item);
              }}
              title={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
              className="w-7 h-7 rounded-full bg-black/70 hover:bg-black text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isFavorite ? (
                <Check className="w-3.5 h-3.5 text-orange-400" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-white" />
              )}
            </button>
          )}
        </div>

        {/* Center Play Circle */}
        <div className="self-center w-11 h-11 rounded-full bg-erodium-gradient glow-erodium text-white flex items-center justify-center transform scale-90 group-hover:scale-105 transition-transform duration-300">
          <Play className="w-5 h-5 fill-white ml-0.5" />
        </div>

        {/* Bottom Info */}
        <div>
          <h4 className="text-xs sm:text-sm font-extrabold text-white line-clamp-2 leading-snug drop-shadow group-hover:text-orange-300 transition-colors">
            {title}
          </h4>
          <p className="text-[11px] font-medium text-zinc-300 mt-0.5">
            {[
              hasProgress && isSeries ? `S${seasonNum}E${episodeNum}` : year,
              rating ? `★ ${rating}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
    </div>
  );
}

export default React.memo(MediaCard);

