import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Server,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Globe,
  Minimize2,
  Maximize2,
  ExternalLink,
  Languages,
  AlertCircle,
  Sparkles,
  Loader2,
  Play,
  Key,
  Volume2,
  VolumeX,
  Filter,
  Copy,
  List,
  Search,
  Check,
  Tv,
  ShieldCheck,
  SkipForward,
  PlayCircle,
} from "lucide-react";
import {
  STREAMING_SERVERS,
  LANGUAGE_OPTIONS,
  getMediaLanguageInfo,
  getServerDetails,
  getStreamingServersForMedia,
} from "../services/providers";
import { storage } from "../services/storage";
import { tmdbApi } from "../api/tmdb";
import { hlsExtractor } from "../services/hlsExtractor";
import { languageAdvisor } from "../services/languageAdvisor";
import { animeProvider } from "../services/animeProvider";
import { nativeMovieProvider } from "../services/nativeMovieProvider";
import { skyStreamProvider } from "../services/skyStreamProvider";
import { useMediaLiveViewers, liveCounter } from "../services/liveCounter";
import HlsPlayer from "./HlsPlayer";
import EnhancerPanel from "./EnhancerPanel";
import DnsHelpModal from "./DnsHelpModal";
import { adBlocker } from "../services/adBlocker";

export default function PlayerModal({
  media,
  initialSeason = 1,
  initialEpisode = 1,
  initialLanguage = "vf",
  onClose,
}) {
  const [adBlockActive, setAdBlockActive] = useState(() => adBlocker.isEnabled);
  const [strictPopupMode, setStrictPopupMode] = useState(() => adBlocker.strictMode);

  useEffect(() => {
    adBlocker.setPlayerActive(true);
    const unbind = adBlocker.addListener((type, val) => {
      if (type === "toggle") setAdBlockActive(val);
      if (type === "strictToggle") setStrictPopupMode(val);
    });
    return () => {
      adBlocker.setPlayerActive(false);
      unbind();
    };
  }, []);

  const needsVOSTFR = languageAdvisor.hasNoOfficialVF(media);
  const [selectedLanguage, setSelectedLanguage] = useState(() => {
    if (needsVOSTFR) return "vostfr";
    return (
      initialLanguage ||
      localStorage.getItem("erodium_default_lang") ||
      localStorage.getItem("novastream_default_lang") ||
      "vf"
    );
  });
  const [autoSwitchedNotice, setAutoSwitchedNotice] = useState(
    needsVOSTFR && initialLanguage === "vf"
  );

  const [playerMode, setPlayerMode] = useState("embed");
  const [directStreamUrl, setDirectStreamUrl] = useState(null);
  const [isHlsLoading, setIsHlsLoading] = useState(false);
  const [isDemoActive, setIsDemoActive] = useState(false);
  const [hlsStatus, setHlsStatus] = useState(null);
  const [availableDebridStreams, setAvailableDebridStreams] = useState([]);
  const [selectedDebridIndex, setSelectedDebridIndex] = useState(0);
  const [sourceFilter, setSourceFilter] = useState("all"); // "vf" | "vostfr" | "aac" | "rd_plus" | "4k" | "1080p" | "all"
  const [copiedLink, setCopiedLink] = useState(false);
  const [showAllSourcesModal, setShowAllSourcesModal] = useState(false);
  const [sourceSearchQuery, setSourceSearchQuery] = useState("");
  const [showSubtitleTip, setShowSubtitleTip] = useState(false);
  const [showDnsModal, setShowDnsModal] = useState(false);
  const sourcesScrollRef = useRef(null);
  // Enhancer: CSS filter string for video/iframe + ref to HLS video element
  const [videoFilter, setVideoFilter] = useState("");
  const hlsVideoRef = useRef(null);
  const videoViewportRef = useRef(null);

  const scrollSources = (dir) => {
    if (sourcesScrollRef.current) {
      sourcesScrollRef.current.scrollBy({ left: dir * 350, behavior: "smooth" });
    }
  };

  // Auto-resolve media if external source (AniList, MAL, TVmaze, Anime-Sama)
  const [currentMedia, setCurrentMedia] = useState(media);
  const [isResolving, setIsResolving] = useState(false);

  useEffect(() => {
    const isExternalId = isNaN(Number(media.id)) || String(media.id).startsWith("as_");
    if (
      media.source === "anilist" ||
      media.source === "mal" ||
      media.source === "tvmaze" ||
      media.source === "anime-sama" ||
      isExternalId
    ) {
      setIsResolving(true);
      const titleToSearch = media.title || media.name;
      const isAnimeSource =
        media.source === "anilist" ||
        media.source === "mal" ||
        media.source === "anime-sama";

      tmdbApi
        .searchMulti(titleToSearch)
        .then((searchRes) => {
          const results = searchRes.results || [];

          let match = null;
          if (isAnimeSource) {
            // Prefer Japanese-language TV animation to avoid live-action remakes (e.g. Netflix One Piece)
            match =
              results.find(
                (r) =>
                  r.media_type === "tv" &&
                  r.original_language === "ja" &&
                  r.genre_ids?.includes(16) &&
                  (r.poster_path || r.backdrop_path)
              ) ||
              results.find(
                (r) =>
                  r.media_type === "tv" &&
                  r.original_language === "ja" &&
                  (r.poster_path || r.backdrop_path)
              ) ||
              results.find(
                (r) =>
                  (r.media_type === "tv" || r.media_type === "movie") &&
                  (r.poster_path || r.backdrop_path)
              ) ||
              results[0];
          } else {
            match =
              results.find(
                (r) =>
                  (r.media_type === "tv" || r.media_type === "movie") &&
                  (r.poster_path || r.backdrop_path)
              ) || results[0];
          }

          if (match) {
            const updated = {
              ...media,
              id: match.id,
              media_type: match.media_type || (media.title ? "movie" : "tv"),
              title: match.title || match.name || media.title,
              original_language: match.original_language || media.original_language,
            };
            setCurrentMedia(updated);
            if (languageAdvisor.hasNoOfficialVF(updated) && selectedLanguage === "vf") {
              setSelectedLanguage("vostfr");
              setAutoSwitchedNotice(true);
            }
          }
          setIsResolving(false);
        })
        .catch(() => setIsResolving(false));
    } else if (!media.original_language && !isNaN(Number(media.id))) {
      // Auto-enrich legacy History / Favorites items missing original_language & genre_ids so Animes always get Anime-Sama!
      setIsResolving(true);
      const isTvGuess =
        media.media_type === "tv" ||
        Boolean(media.first_air_date && !media.release_date) ||
        Boolean(media.season || media.episode);
      const fetcher = tmdbApi.getDetails(isTvGuess ? "tv" : "movie", media.id);
      fetcher
        .then((det) => {
          if (det && det.id) {
            const enriched = {
              ...media,
              original_language: det.original_language,
              original_title: det.original_title || media.original_title,
              original_name: det.original_name || media.original_name,
              genres: det.genres || media.genres,
              genre_ids: Array.isArray(det.genres) ? det.genres.map((g) => g.id) : media.genre_ids,
              media_type: isTvGuess ? "tv" : "movie",
            };
            setCurrentMedia(enriched);
            const enrichedInfo = getMediaLanguageInfo(enriched);
            if (enrichedInfo.isAnime) {
              const targetLang = languageAdvisor.hasNoOfficialVF(enriched) ? "vostfr" : selectedLanguage;
              if (targetLang !== selectedLanguage) {
                setSelectedLanguage(targetLang);
                setAutoSwitchedNotice(true);
              }
              const animeServers = getStreamingServersForMedia(enriched, targetLang);
              if (animeServers[0]) setSelectedServer(animeServers[0]);
            }
          }
          setIsResolving(false);
        })
        .catch(() => setIsResolving(false));
    } else {
      if (currentMedia?.id !== media?.id) {
        setCurrentMedia(media);
      }
      if (languageAdvisor.hasNoOfficialVF(media) && selectedLanguage === "vf") {
        setSelectedLanguage("vostfr");
        setAutoSwitchedNotice(true);
      }
    }
  }, [media]);
  
  // Available servers for current media & language (Anime-Sama in #1 for animes)
  const availableServers = getStreamingServersForMedia(currentMedia, selectedLanguage);

  const [selectedServer, setSelectedServer] = useState(() => {
    const servers = getStreamingServersForMedia(
      currentMedia,
      needsVOSTFR ? "vostfr" : initialLanguage || "vf"
    );
    return servers[0];
  });
  const [season, setSeason] = useState(initialSeason);
  const [episode, setEpisode] = useState(initialEpisode);
  const [iframeKey, setIframeKey] = useState(0);
  const [autoNext, setAutoNext] = useState(() => {
    const saved = localStorage.getItem("erodium_auto_next");
    return saved !== null ? saved === "true" : true;
  });
  const [autoNextCountdown, setAutoNextCountdown] = useState(null);

  // État spécifique pour la passerelle officielle Anime-Sama
  const [animeData, setAnimeData] = useState(null);
  const [animeStreamUrl, setAnimeStreamUrl] = useState(null);
  const [isAnimeLoading, setIsAnimeLoading] = useState(false);
  const [animeError, setAnimeError] = useState(null);

  // État spécifique pour le Lecteur Erodium Natif (Films & Séries Direct HLS 0 Pub)
  const [nativeMovieStreamUrl, setNativeMovieStreamUrl] = useState(null);
  const [isNativeMovieLoading, setIsNativeMovieLoading] = useState(false);
  const [nativeMovieError, setNativeMovieError] = useState(null);

  // État spécifique pour le scraper SkyStream (0 Pub • 1080p FHD Direct)
  const [skyStreamUrl, setSkyStreamUrl] = useState(null);
  const [skyStreamSubtitles, setSkyStreamSubtitles] = useState([]);
  const [skyStreamSkipSegments, setSkyStreamSkipSegments] = useState([]);
  const [isSkyStreamLoading, setIsSkyStreamLoading] = useState(false);
  const [skyStreamError, setSkyStreamError] = useState(null);

  // État spécifique pour le Débrideur Stealth Oracle VidMoly (0 Pub HLS Natif)
  const [vidmolyDirectStream, setVidmolyDirectStream] = useState(null);
  const [isVidmolyLoading, setIsVidmolyLoading] = useState(false);
  const [vidmolyError, setVidmolyError] = useState(null);

  // État spécifique pour le Résolveur Pamdor (0 Pub • HLS Direct VF)
  const [pamdorDirectStream, setPamdorDirectStream] = useState(null);
  const [isPamdorLoading, setIsPamdorLoading] = useState(false);
  const [pamdorError, setPamdorError] = useState(null);

  // État spécifique pour PapaduStream (0 Pub • 1080p VF & Multi-Audio)
  const [papaduDirectStream, setPapaduDirectStream] = useState(null);
  const [isPapaduLoading, setIsPapaduLoading] = useState(false);
  const [papaduError, setPapaduError] = useState(null);

  // Mini-player mode (Picture-in-Picture)
  const [isMiniPlayer, setIsMiniPlayer] = useState(false);

  // Season & Episode Drawer State
  const [showEpisodeDrawer, setShowEpisodeDrawer] = useState(false);
  const [seriesDetails, setSeriesDetails] = useState(null);
  const [drawerSeason, setDrawerSeason] = useState(initialSeason);
  const [drawerEpisodes, setDrawerEpisodes] = useState([]);
  const [isLoadingDrawerEpisodes, setIsLoadingDrawerEpisodes] = useState(false);

  const isKnownTV =
    currentMedia.id === 1399 ||
    currentMedia.id === 94997 ||
    (currentMedia.title && currentMedia.title.toLowerCase().includes("game of thrones")) ||
    (currentMedia.name && currentMedia.name.toLowerCase().includes("game of thrones"));

  const isExplicitMovie =
    !isKnownTV &&
    (currentMedia.media_type === "movie" ||
      Boolean(currentMedia.release_date && !currentMedia.first_air_date && !currentMedia.number_of_seasons && !currentMedia.seasons?.length && !initialSeason && !initialEpisode));

  const isExplicitTV = isKnownTV || currentMedia.media_type === "tv";

  const isTV = isExplicitTV ||
    (!isExplicitMovie && (
      initialSeason > 1 ||
      initialEpisode > 1 ||
      Boolean(seriesDetails?.seasons?.length) ||
      Boolean(currentMedia.number_of_seasons) ||
      Boolean(currentMedia.seasons?.length) ||
      (Boolean(currentMedia.name) && !currentMedia.title) ||
      (Boolean(currentMedia.first_air_date) && !currentMedia.release_date) ||
      currentMedia.source === "anime-sama" ||
      currentMedia.source === "anilist" ||
      currentMedia.source === "mal" ||
      String(currentMedia.id).startsWith("as_")
    ));
  const mediaType = isTV ? "tv" : "movie";
  const title = currentMedia.title || currentMedia.name || "Lecture en cours";
  const liveViewersCount = useMediaLiveViewers(currentMedia.id, currentMedia.popularity);

  // Fetch TV Details for seasons
  useEffect(() => {
    if (!currentMedia?.id || isExplicitMovie) return;
    let isMounted = true;
    tmdbApi
      .getDetails("tv", currentMedia.id)
      .then((data) => {
        if (isMounted && data && (data.seasons?.length || data.number_of_seasons)) {
          setSeriesDetails(data);
          if (data.seasons && data.seasons.length > 0) {
            const hasCurrent = data.seasons.some((s) => s.season_number === season);
            if (!hasCurrent) {
              const firstSeason =
                data.seasons.find((s) => s.season_number > 0) || data.seasons[0];
              setDrawerSeason(firstSeason.season_number);
            } else {
              setDrawerSeason(season);
            }
          }
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [currentMedia?.id, isExplicitMovie]);

  // Fetch Season episodes when drawerSeason changes
  useEffect(() => {
    if (!isTV || !currentMedia?.id || drawerSeason === undefined || drawerSeason === null) return;
    let isMounted = true;
    setIsLoadingDrawerEpisodes(true);
    tmdbApi
      .getSeasonEpisodes(currentMedia.id, drawerSeason)
      .then((data) => {
        if (isMounted) {
          setDrawerEpisodes(data.episodes || []);
          setIsLoadingDrawerEpisodes(false);
        }
      })
      .catch((err) => {
        console.error("Error fetching season episodes in player drawer:", err);
        if (isMounted) setIsLoadingDrawerEpisodes(false);
      });
    return () => {
      isMounted = false;
    };
  }, [currentMedia?.id, drawerSeason, isTV]);

  // Détection des web séries / dramas asiatiques (ex: The Loyal Pin, IdolFactory, GMMTV)
  const isWebDrama =
    isTV &&
    (seriesDetails?.networks?.some((n) =>
      /youtube|workpoint|gmm|idolfactory|wetv|iqiyi|viki/i.test(n.name)
    ) ||
      currentMedia.original_language === "th" ||
      /the loyal pin|gap the series|bad buddy|tharn|kinnporsche|secret crush/i.test(title));

  const handleLaunchYouTubeOfficial = () => {
    window.open(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(
        title + " EP." + episode + " uncut"
      )}`,
      "_blank"
    );
  };

  // When language changes, reset server to first server of that language
  const handleLanguageChange = (langId) => {
    setSelectedLanguage(langId);
    localStorage.setItem("erodium_default_lang", langId);
    localStorage.setItem("novastream_default_lang", langId);
    const newServers = getStreamingServersForMedia(currentMedia, langId);
    setSelectedServer(newServers[0]);
    setIframeKey((k) => k + 1);
  };

  // Next Server helper (cycles through available servers for current language)
  const handleNextServer = () => {
    const servers = getStreamingServersForMedia(currentMedia, selectedLanguage);
    const currentIndex = servers.findIndex((s) => s.id === (selectedServer?.id || servers[0].id));
    const nextIndex = (currentIndex + 1) % servers.length;
    setSelectedServer(servers[nextIndex]);
    setIframeKey((k) => k + 1);
  };

  // Keep server in sync when language or server list changes
  useEffect(() => {
    const servers = getStreamingServersForMedia(currentMedia, selectedLanguage);
    const mediaInfo = getMediaLanguageInfo(currentMedia);

    // If it's an anime, automatically default to Lecteur Erodium (Server 1)
    if (mediaInfo.isAnime && servers[0]?.isAnimeSama && !selectedServer?.isAnimeSama) {
      setSelectedServer(servers[0]);
      return;
    }

    // If it's a classic film / series, ensure Anime-Sama is not active (switch to Erodium Natif #1)
    if (!mediaInfo.isAnime && selectedServer?.isAnimeSama) {
      setSelectedServer(servers[0]);
      return;
    }

    if (!servers.some((s) => s.id === selectedServer?.id)) {
      setSelectedServer(servers[0]);
    }
  }, [currentMedia, selectedLanguage, selectedServer]);

  // Résolution automatique du flux pour le serveur officiel Anime-Sama
  useEffect(() => {
    if (isResolving || !selectedServer?.isAnimeSama) return;
    let isMounted = true;
    setIsAnimeLoading(true);
    setAnimeError(null);

    const mediaTitle = currentMedia.title || currentMedia.name || "";
    const origTitle = currentMedia.original_title || currentMedia.original_name || "";
    animeProvider
      .getEpisodeStream({
        title: mediaTitle,
        originalTitle: origTitle,
        type: mediaType,
        season,
        episode,
        lang: selectedLanguage === "vostfr" ? "vostfr" : "vf",
      })
      .then((res) => {
        if (!isMounted) return;
        if (res && res.success && res.streamUrl) {
          setAnimeData(res);
          setAnimeStreamUrl(res.streamUrl);
          if (mediaType === "tv") {
            setTimeout(() => {
              if (!isMounted) return;
              animeProvider.prefetchEpisodeStream({
                title: mediaTitle,
                originalTitle: origTitle,
                type: "tv",
                season,
                episode: (parseInt(episode, 10) || 1) + 1,
                lang: selectedLanguage === "vostfr" ? "vostfr" : "vf",
              });
            }, 4000);
          }
        } else {
          setAnimeData(null);
          setAnimeStreamUrl(null);
          setAnimeError(res?.error || "Épisode non disponible sur Anime-Sama pour le moment.");
          const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
          const nextServer = curIdx >= 0 ? availableServers[curIdx + 1] : null;
          if (nextServer) setTimeout(() => { if (isMounted) setSelectedServer(nextServer); }, 400);
        }
        setIsAnimeLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setAnimeData(null);
        setAnimeStreamUrl(null);
        setAnimeError(err.message || "Erreur de connexion à Anime-Sama");
        setIsAnimeLoading(false);
        const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
        const nextServer = curIdx >= 0 ? availableServers[curIdx + 1] : null;
        if (nextServer) setTimeout(() => { if (isMounted) setSelectedServer(nextServer); }, 400);
      });

    return () => {
      isMounted = false;
    };
  }, [
    selectedServer?.id,
    isResolving,
    selectedServer?.isAnimeSama,
    currentMedia.id,
    currentMedia.title,
    currentMedia.name,
    season,
    episode,
    selectedLanguage,
  ]);

  // Résolution automatique du flux pour le Lecteur Erodium Natif (Films & Séries 0 Pub)
  useEffect(() => {
    if (!selectedServer?.isNativeStream && selectedServer?.id !== "erodium_direct") return;
    let isMounted = true;
    setIsNativeMovieLoading(true);
    setNativeMovieError(null);

    const mediaTitle = currentMedia.title || currentMedia.name || "";
    const mType = currentMedia.media_type || (currentMedia.title ? "movie" : "tv");

    nativeMovieProvider
      .getStream({
        tmdbId: currentMedia.id,
        imdbId: currentMedia.imdb_id || currentMedia.external_ids?.imdb_id,
        type: mType,
        season,
        episode,
        title: mediaTitle,
      })
      .then((res) => {
        if (!isMounted) return;
        if (res && res.success && res.streamUrl) {
          setNativeMovieStreamUrl(res.streamUrl);
          setIsNativeMovieLoading(false);
        } else {
          setNativeMovieStreamUrl(null);
          setNativeMovieError(res?.error || "Ce titre n'a pas encore de flux 0 Pub encodé.");
          setIsNativeMovieLoading(false);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setNativeMovieStreamUrl(null);
        setNativeMovieError(err.message || "Erreur de connexion au serveur Erodium");
        setIsNativeMovieLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [
    selectedServer?.id,
    selectedServer?.isNativeStream,
    currentMedia.id,
    currentMedia.title,
    currentMedia.name,
    currentMedia.imdb_id,
    currentMedia.external_ids?.imdb_id,
    season,
    episode,
  ]);

  // Résolution automatique du flux pour SkyStream (0 Pub • FHD Direct)
  useEffect(() => {
    if (isResolving || (!selectedServer?.isSkyStream && selectedServer?.id !== "skystream_direct")) return;
    let isMounted = true;
    setIsSkyStreamLoading(true);
    setSkyStreamError(null);

    const isTvShow =
      currentMedia.media_type === "tv" ||
      Boolean(currentMedia.name && !currentMedia.title) ||
      Boolean(currentMedia.number_of_seasons) ||
      isKnownTV ||
      (season && Number(season) > 0 && episode && Number(episode) > 0 && !isExplicitMovie);
    const mType = isTvShow ? "tv" : (currentMedia.media_type || "movie");
    const mediaTitle = isTvShow
      ? currentMedia.name || currentMedia.title || ""
      : currentMedia.title || currentMedia.name || "";
    const year = currentMedia.release_date
      ? currentMedia.release_date.split("-")[0]
      : currentMedia.first_air_date
      ? currentMedia.first_air_date.split("-")[0]
      : null;

    skyStreamProvider
      .getStream({
        title: mediaTitle,
        originalTitle: currentMedia.original_title || currentMedia.original_name || "",
        year,
        type: mType,
        season,
        episode,
        tmdbId: currentMedia.id,
        imdbId: currentMedia.imdb_id || currentMedia.external_ids?.imdb_id || "",
      })
      .then((res) => {
        if (!isMounted) return;
        if (res && res.success && res.streamUrl) {
          setSkyStreamUrl(res.streamUrl);
          setSkyStreamSubtitles(Array.isArray(res.subtitles) ? res.subtitles : []);
          setSkyStreamSkipSegments(Array.isArray(res.skipSegments) ? res.skipSegments : []);
          setIsSkyStreamLoading(false);

          // Précharger automatiquement l'épisode suivant (N+1) en tâche de fond après 4s
          if (mType === "tv") {
            setTimeout(() => {
              if (!isMounted) return;
              skyStreamProvider.prefetchStream({
                title: mediaTitle,
                year,
                type: "tv",
                season,
                episode: (parseInt(episode, 10) || 1) + 1,
                tmdbId: currentMedia.id,
              });
            }, 4000);
          }
        } else {
          setSkyStreamUrl(null);
          setSkyStreamSubtitles([]);
          setSkyStreamSkipSegments([]);
          const is502 = String(res?.error || "").includes("502");
          setSkyStreamError(
            is502
              ? "Le serveur SkyStream est momentanément indisponible (erreur 502). Bascule automatique vers le lecteur de secours..."
              : (res?.error || "Titre non répertorié sur le catalogue SkyStream. Bascule automatique vers le lecteur de secours...")
          );
          setIsSkyStreamLoading(false);
          const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
          const fallback = (curIdx >= 0 ? availableServers[curIdx + 1] : null) || availableServers.find((sv) => sv.id !== "skystream_direct");
          if (fallback) setTimeout(() => { if (isMounted) setSelectedServer(fallback); }, 400);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setSkyStreamUrl(null);
        setSkyStreamSubtitles([]);
        setSkyStreamSkipSegments([]);
        setSkyStreamError(err.message || "Erreur de connexion SkyStream. Bascule vers le lecteur de secours...");
        setIsSkyStreamLoading(false);
        const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
        const fallback = (curIdx >= 0 ? availableServers[curIdx + 1] : null) || availableServers.find((sv) => sv.id !== "skystream_direct");
        if (fallback) setTimeout(() => { if (isMounted) setSelectedServer(fallback); }, 400);
      });

    return () => {
      isMounted = false;
    };
  }, [
    selectedServer?.id,
    isResolving,
    selectedServer?.isSkyStream,
    currentMedia.id,
    currentMedia.title,
    currentMedia.name,
    currentMedia.release_date,
    currentMedia.first_air_date,
    season,
    episode,
  ]);

  // Débridage furtif automatique pour VidMoly via le serveur Oracle (0 Pub • 1080p HLS)
  useEffect(() => {
    if (isResolving) return;
    if (!selectedServer?.isVidmolyDirect && selectedServer?.id !== "vidmoly_vf") {
      setVidmolyDirectStream(null);
      setIsVidmolyLoading(false);
      setVidmolyError(null);
      return;
    }

    let isMounted = true;
    setIsVidmolyLoading(true);
    setVidmolyError(null);

    const isTv =
      currentMedia.media_type === "tv" ||
      Boolean(currentMedia.name && !currentMedia.title) ||
      Boolean(currentMedia.number_of_seasons) ||
      isKnownTV ||
      (season && Number(season) > 0 && episode && Number(episode) > 0 && !isExplicitMovie);

    const params = new URLSearchParams({
      tmdbId: String(currentMedia.id),
      type: isTv ? "tv" : "movie",
      season: String(season || 1),
      episode: String(episode || 1),
    });

    fetch(`/api/vidmoly-resolve?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (!isMounted) return;
        setIsVidmolyLoading(false);
        if (res && res.success && res.streamUrl) {
          setVidmolyDirectStream(res.streamUrl);
          setVidmolyError(null);
        } else {
          setVidmolyDirectStream(null);
          setVidmolyError(res?.error || "Extraction du flux VidMoly impossible pour ce titre.");
          const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
          const nextServer = curIdx >= 0 ? availableServers[curIdx + 1] : null;
          if (nextServer) setTimeout(() => { if (isMounted) setSelectedServer(nextServer); }, 400);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setIsVidmolyLoading(false);
        setVidmolyDirectStream(null);
        setVidmolyError(err?.message || "Erreur de connexion au serveur de débridage");
        const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
        const nextServer = curIdx >= 0 ? availableServers[curIdx + 1] : null;
        if (nextServer) setTimeout(() => { if (isMounted) setSelectedServer(nextServer); }, 400);
      });

    return () => {
      isMounted = false;
    };
  }, [isResolving, selectedServer?.id, currentMedia.id, season, episode]);

  // Résolution directe pour PapaduStream (1080p VF & Multi-Audio 0 Pub)
  useEffect(() => {
    if (isResolving) return;
    if (!selectedServer?.isPapadustreamDirect && selectedServer?.id !== "papadustream_vf") {
      setPapaduDirectStream(null);
      setIsPapaduLoading(false);
      setPapaduError(null);
      return;
    }

    let isMounted = true;
    setIsPapaduLoading(true);
    setPapaduError(null);

    const isTv =
      currentMedia.media_type === "tv" ||
      Boolean(currentMedia.name && !currentMedia.title) ||
      Boolean(currentMedia.number_of_seasons) ||
      isKnownTV ||
      (season && Number(season) > 0 && episode && Number(episode) > 0 && !isExplicitMovie);

    const params = new URLSearchParams({
      tmdbId: String(currentMedia.id || ""),
      imdbId: String(currentMedia.imdb_id || currentMedia.external_ids?.imdb_id || ""),
      title: String(currentMedia.title || currentMedia.name || ""),
      originalTitle: String(currentMedia.original_title || currentMedia.original_name || ""),
      type: isTv ? "tv" : "movie",
      season: String(season || 1),
      episode: String(episode || 1),
    });

    fetch(`/api/papadustream-resolve?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (!isMounted) return;
        setIsPapaduLoading(false);
        if (res && res.success && res.streamUrl) {
          setPapaduDirectStream(res.streamUrl);
          setPapaduError(null);
        } else {
          setPapaduDirectStream(null);
          setPapaduError(res?.error || "Titre indisponible sur PapaduStream.");
          const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
          const nextServer = curIdx >= 0 ? availableServers[curIdx + 1] : null;
          if (nextServer) setTimeout(() => { if (isMounted) setSelectedServer(nextServer); }, 400);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setIsPapaduLoading(false);
        setPapaduDirectStream(null);
        setPapaduError(err?.message || "Erreur de connexion au serveur PapaduStream");
        const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
        const nextServer = curIdx >= 0 ? availableServers[curIdx + 1] : null;
        if (nextServer) setTimeout(() => { if (isMounted) setSelectedServer(nextServer); }, 400);
      });

    return () => {
      isMounted = false;
    };
  }, [isResolving, selectedServer?.id, currentMedia.id, currentMedia.title, currentMedia.name, season, episode]);

  // Résolution directe pour Pamdor (0 Pub • HLS Direct VF)
    const handlePlayerError = (source, errMsg) => {
    console.warn('[PlayerModal] Error from ' + source + ':', errMsg);
    if (source === 'skystream') {
      setSkyStreamUrl(null);
      setSkyStreamError(errMsg || 'Flux SkyStream inaccessible');
      const fallback = availableServers.find((s) => s.id !== 'skystream_direct') || availableServers[1];
      if (fallback) setSelectedServer(fallback);
    } else if (source === 'vidmoly') {
      setVidmolyDirectStream(null);
      setVidmolyError(errMsg || 'Flux VidMoly inaccessible');
      const fallback = availableServers.find((s) => s.id !== 'skystream_direct' && s.id !== 'vidmoly_vf');
      if (fallback) setSelectedServer(fallback);
    } else if (source === 'papadu') {
      setPapaduDirectStream(null);
      setPapaduError(errMsg || 'Flux PapaduStream inaccessible');
      const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
      const fallback = curIdx >= 0 ? availableServers[curIdx + 1] : null;
      if (fallback) setSelectedServer(fallback);
    } else if (source === 'pamdor') {
      setPamdorDirectStream(null);
      setPamdorError(errMsg || 'Flux Pamdor inaccessible');
      const fallback = availableServers.find((s) => s.id !== 'skystream_direct' && s.id !== 'vidmoly_vf' && s.id !== 'pamdor_vf');
      if (fallback) setSelectedServer(fallback);
    }
  };

useEffect(() => {
    if (isResolving) return;
    if (!selectedServer?.isPamdorDirect && selectedServer?.id !== "pamdor_vf") {
      setPamdorDirectStream(null);
      setIsPamdorLoading(false);
      setPamdorError(null);
      return;
    }

    let isMounted = true;
    setIsPamdorLoading(true);
    setPamdorError(null);

    const title = currentMedia.title || currentMedia.name;
    const year = currentMedia.release_date
      ? currentMedia.release_date.split("-")[0]
      : (currentMedia.first_air_date ? currentMedia.first_air_date.split("-")[0] : "");

    const params = new URLSearchParams({
      title: String(title),
      originalTitle: String(currentMedia.original_title || currentMedia.original_name || ""),
      year: String(year),
    });

    fetch(`/api/pamdor-resolve?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (!isMounted) return;
        setIsPamdorLoading(false);
        if (res && res.success && res.streamUrl) {
          setPamdorDirectStream(res.streamUrl);
          setPamdorError(null);
        } else {
          setPamdorDirectStream(null);
          setPamdorError(res?.error || "Film introuvable sur Pamdor.");
          const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
          const nextServer = curIdx >= 0 ? availableServers[curIdx + 1] : null;
          if (nextServer) setTimeout(() => { if (isMounted) setSelectedServer(nextServer); }, 400);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setIsPamdorLoading(false);
        setPamdorDirectStream(null);
        setPamdorError(err?.message || "Erreur de connexion au serveur Pamdor");
        const curIdx = availableServers.findIndex((sv) => sv.id === selectedServer?.id);
        const nextServer = curIdx >= 0 ? availableServers[curIdx + 1] : null;
        if (nextServer) setTimeout(() => { if (isMounted) setSelectedServer(nextServer); }, 400);
      });

    return () => {
      isMounted = false;
    };
  }, [isResolving, selectedServer?.id, currentMedia.id, currentMedia.title, currentMedia.name]);

  // Register in History
  useEffect(() => {
    storage.addToHistory(
      {
        ...currentMedia,
        media_type: mediaType,
        name: currentMedia.name || currentMedia.title,
        title: currentMedia.title || currentMedia.name,
      },
      mediaType === "tv" ? season : undefined,
      mediaType === "tv" ? episode : undefined
    );
  }, [currentMedia, season, episode, mediaType]);

  // Synchroniser le média en cours de visionnage avec le réseau temps réel
  useEffect(() => {
    if (currentMedia?.id) {
      liveCounter.setWatchingMedia(currentMedia.id);
    }
    return () => {
      liveCounter.setWatchingMedia(null);
    };
  }, [currentMedia?.id]);

  // When switching to HLS mode or changing episode, attempt to resolve direct stream
  useEffect(() => {
    if (playerMode === "hls" && !isDemoActive) {
      setIsHlsLoading(true);
      setHlsStatus(null);
      hlsExtractor
        .resolveDirectStream(currentMedia, season, episode)
        .then((res) => {
          if (res?.success && res.url) {
            setDirectStreamUrl(res.url);
            setHlsStatus(res);
            const streams = res.streams || [];
            setAvailableDebridStreams(streams);
            setSelectedDebridIndex(0);
            if (streams.some((s) => s.isFrench && !s.isAudioDescription && !s.isVF2)) {
              setSourceFilter("vf");
            } else if (streams.some((s) => s.isVostfr)) {
              setSourceFilter("vostfr");
            } else if (streams.some((s) => s.isCached)) {
              setSourceFilter("rd_plus");
            } else {
              setSourceFilter("all");
            }
          } else {
            setDirectStreamUrl(null);
            setAvailableDebridStreams([]);
            setHlsStatus(res || { success: false, reason: "unknown" });
          }
          setIsHlsLoading(false);
        })
        .catch((e) => {
          setDirectStreamUrl(null);
          setHlsStatus({ success: false, reason: "network_error", message: e.message });
          setIsHlsLoading(false);
        });
    }
  }, [playerMode, currentMedia, season, episode, isDemoActive]);

  const activeServer = selectedServer || availableServers[0];
  const currentEmbedUrl = activeServer?.isAnimeSama
    ? animeStreamUrl || ""
    : activeServer
    ? activeServer.getUrl(mediaType, currentMedia.id, season, episode, title)
    : "";

  // Calcul de la saison et de l'épisode suivant pour transition transparente
  const validSeasonsList = (seriesDetails?.seasons || [])
    .filter((s) => s.season_number > 0)
    .sort((a, b) => a.season_number - b.season_number);
  const currentSeasonData = validSeasonsList.find((s) => s.season_number === season);
  const maxEpsInCurrentSeason = currentSeasonData?.episode_count || 0;
  const isEndOfCurrentSeason = maxEpsInCurrentSeason > 0 && episode >= maxEpsInCurrentSeason;
  const nextSeasonObj = isEndOfCurrentSeason ? validSeasonsList.find((s) => s.season_number > season) : null;
  const nextEpisodeLabel = nextSeasonObj
    ? `S${nextSeasonObj.season_number}:EP1`
    : `EP ${episode + 1}`;

  const lastNextEpisodeRef = useRef(0);
  const handleNextEpisode = () => {
    const now = Date.now();
    if (now - lastNextEpisodeRef.current < 2000) return;
    lastNextEpisodeRef.current = now;
    setAutoNextCountdown(null);

    // Si on atteint la fin de la saison et qu'il y a une saison suivante (ex: S2 EP 10 -> S3 EP 1)
    if (isEndOfCurrentSeason && nextSeasonObj) {
      setSeason(nextSeasonObj.season_number);
      setEpisode(1);
      setDrawerSeason(nextSeasonObj.season_number);
    } else {
      setEpisode((prev) => prev + 1);
    }

    setDirectStreamUrl(null);
    setNativeMovieStreamUrl(null);
    setSkyStreamUrl(null);
    setAnimeStreamUrl(null);
    setPapaduDirectStream(null);
    setVidmolyDirectStream(null);
    setPamdorDirectStream(null);
    setIframeKey((prev) => prev + 1);
  };

  const handlePrevEpisode = () => {
    setAutoNextCountdown(null);

    if (episode > 1) {
      setEpisode((prev) => prev - 1);
    } else {
      // Si on est à l'épisode 1 et qu'on clique sur précédent, basculer sur le dernier épisode de la saison précédente
      const prevSeasonObj = [...validSeasonsList].reverse().find((s) => s.season_number < season);
      if (prevSeasonObj) {
        setSeason(prevSeasonObj.season_number);
        setEpisode(prevSeasonObj.episode_count || 1);
        setDrawerSeason(prevSeasonObj.season_number);
      }
    }

    setDirectStreamUrl(null);
    setNativeMovieStreamUrl(null);
    setSkyStreamUrl(null);
    setAnimeStreamUrl(null);
    setPapaduDirectStream(null);
    setVidmolyDirectStream(null);
    setPamdorDirectStream(null);
    setIframeKey((prev) => prev + 1);
  };

  const handleSelectEpisode = (targetSeason, targetEpisode) => {
    setAutoNextCountdown(null);
    setSeason(targetSeason);
    setEpisode(targetEpisode);
    setDirectStreamUrl(null);
    setNativeMovieStreamUrl(null);
    setSkyStreamUrl(null);
    setIframeKey((prev) => prev + 1);
    setShowEpisodeDrawer(false);
  };

  const toggleAutoNext = () => {
    const nextVal = !autoNext;
    setAutoNext(nextVal);
    localStorage.setItem("erodium_auto_next", String(nextVal));
    if (!nextVal) setAutoNextCountdown(null);
  };

  // Interception des signaux de fin de vidéo des lecteurs externes via postMessage
  useEffect(() => {
    if (!isTV) return;
    const handleMessage = (e) => {
      try {
        const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (!d) return;
        const isEnded =
          d.event === "ended" ||
          d.event === "video_ended" ||
          d.type === "ended" ||
          d.status === "ended" ||
          d === "ended" ||
          d.event === "onComplete";

        if (isEnded && autoNext) {
          setAutoNextCountdown(5);
        }
      } catch {}
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [isTV, autoNext]);

  // Compte à rebours avant passage automatique à l'épisode suivant
  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) {
      setAutoNextCountdown(null);
      handleNextEpisode();
      return;
    }
    const timer = setTimeout(() => {
      setAutoNextCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [autoNextCountdown]);

  const containerRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!(document.fullscreenElement || document.webkitFullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    document.addEventListener("webkitfullscreenchange", handleFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFsChange);
      document.removeEventListener("webkitfullscreenchange", handleFsChange);
    };
  }, []);

  const toggleFullscreen = () => {
    const elem = containerRef.current || document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen().catch(() => {});
      } else if (elem.webkitRequestFullscreen) {
        elem.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  };

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") {
        onClose();
      } else if ((e.key === "f" || e.key === "F") && document.activeElement?.tagName !== "INPUT") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", handleKey);

    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const handleReload = () => {
    setIframeKey((prev) => prev + 1);
  };

  // Render Mini-Player Floating Window
  if (isMiniPlayer) {
    return (
      <div className="fixed bottom-4 right-4 z-50 w-80 sm:w-96 aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl border-2 border-orange-500/50 shadow-orange-500/20 flex flex-col animate-fade-in group">
        {/* Floating Mini Controls Header */}
        <div className="absolute top-0 inset-x-0 h-9 bg-gradient-to-b from-black/90 to-transparent z-30 px-3 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="text-[11px] font-bold text-white truncate max-w-[170px]">
            {title} {isTV && `(S${season} E${episode})`}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsMiniPlayer(false)}
              className="p-1 rounded-md bg-black/60 hover:bg-black text-white cursor-pointer"
              title="Agrandir en plein écran"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-md bg-red-600/80 hover:bg-red-600 text-white cursor-pointer"
              title="Fermer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Video Frame */}
        <iframe
          key={`mini-${selectedServer.id}-${currentMedia.id}-${season}-${episode}-${iframeKey}`}
          src={currentEmbedUrl}
          title={title}
          allowFullScreen
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          sandbox={adBlocker.getSandboxString(selectedServer, strictPopupMode)}
          className="w-full h-full border-0"
        />
      </div>
    );
  }

  // Regular Fullscreen / Cinema Mode
  return (
    <div ref={containerRef} className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-xl animate-fade-in">
      {/* Top Header Bar */}
      <div className="h-16 px-4 sm:px-6 flex items-center justify-between border-b border-white/10 glass z-20 relative">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white border border-white/5 transition-colors cursor-pointer"
            title="Quitter le lecteur"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {title}
            </h2>
            <div className="flex items-center gap-2 flex-wrap">
              {isTV && (
                <span className="text-xs text-orange-400 font-semibold">
                  Saison {season} • Épisode {episode}
                </span>
              )}
              {isTV && <span className="text-zinc-600 text-xs hidden sm:inline">•</span>}
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span>{liveViewersCount} {liveViewersCount > 1 ? "spectateurs" : "spectateur"} en direct</span>
              </div>
            </div>
          </div>
        </div>

        {/* Top Controls: Clean & uncluttered */}
        <div className="flex items-center gap-2">
          {/* Anime Language Selector: Simple VF / VOSTFR */}
          {getMediaLanguageInfo(currentMedia).isAnime && (
            <div className="flex items-center gap-1 bg-zinc-900/90 border border-white/10 rounded-xl p-1 shadow-inner">
              <button
                onClick={() => handleLanguageChange("vf")}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  selectedLanguage === "vf"
                    ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-md shadow-orange-600/30"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                🇫🇷 VF
              </button>
              <button
                onClick={() => handleLanguageChange("vostfr")}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  selectedLanguage === "vostfr"
                    ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-md shadow-orange-600/30"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                🇯🇵 VOSTFR
              </button>
            </div>
          )}

          {/* Episode switchers (if TV/Anime) with Season & Episode Drawer Button */}
          {isTV && (
            <div className="flex items-center gap-1 bg-zinc-900 border border-white/10 rounded-xl p-1 shadow-sm">
              <button
                onClick={handlePrevEpisode}
                disabled={episode <= 1}
                className="p-1.5 rounded-lg text-zinc-300 hover:text-white disabled:opacity-30 disabled:hover:text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Épisode précédent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              
              <button
                onClick={() => {
                  setDrawerSeason(season);
                  setShowEpisodeDrawer(true);
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-600/20 hover:bg-orange-600/40 text-orange-200 hover:text-white text-xs font-bold transition-all border border-orange-500/40 hover:scale-105 cursor-pointer shadow-sm"
                title="Changer de saison ou choisir un épisode dans la liste"
              >
                <List className="w-3.5 h-3.5 text-orange-400" />
                <span>S{season} : EP {episode}</span>
                <span className="text-[10px] text-zinc-400">▾</span>
              </button>

              <button
                onClick={handleNextEpisode}
                className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Épisode suivant"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Bouton Toggle Auto-Suivant */}
              <button
                onClick={toggleAutoNext}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
                  autoNext
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
                    : "bg-zinc-800 text-zinc-500 hover:text-zinc-300 border border-white/5"
                }`}
                title={autoNext ? "Épisode suivant automatique ACTIF" : "Épisode suivant automatique DÉSACTIVÉ"}
              >
                <SkipForward className={`w-3 h-3 ${autoNext ? "text-emerald-400" : "text-zinc-500"}`} />
                <span className="hidden sm:inline">Auto</span>
              </button>
            </div>
          )}

          {/* Toggle Fullscreen button (Mobile, TV, Xbox, PC) */}
          <button
            onClick={toggleFullscreen}
            data-focusable="true"
            className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-white/5 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-orange-500 flex items-center gap-1.5"
            title={isFullscreen ? "Quitter le plein écran (F)" : "Plein écran (F)"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-orange-400" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
            <span className="hidden lg:inline text-xs font-semibold">{isFullscreen ? "Normal" : "Plein écran"}</span>
          </button>

          {/* Close button */}
          <button
            onClick={onClose}
            data-focusable="true"
            className="p-2 rounded-xl bg-red-600/80 hover:bg-red-600 text-white transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-orange-500"
            title="Fermer (Échap)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Video Viewport */}
      <div ref={videoViewportRef} className="flex-1 min-h-0 relative w-full bg-black flex items-center justify-center overflow-hidden">
        {playerMode === "hls" ? (
          isHlsLoading ? (
            <div className="flex flex-col items-center gap-3 text-zinc-400">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
              <span className="text-sm font-semibold">Recherche de flux direct 1080p en cours...</span>
            </div>
          ) : directStreamUrl ? (
            <div className="w-full h-full relative">
              {isDemoActive && (
                <div className="absolute top-3 left-3 z-30 px-2.5 py-1 rounded-md bg-amber-500/80 text-black text-xs font-bold shadow-md">
                  🐰 Démo Technique MUX (Big Buck Bunny)
                </div>
              )}
              <HlsPlayer
                fullscreenContainerRef={videoViewportRef}
                key={directStreamUrl}
                streamUrl={directStreamUrl}
                title={isDemoActive ? "Démo Technique HLS - Big Buck Bunny" : title}
                poster={
                  currentMedia.backdrop_path
                    ? `https://image.tmdb.org/t/p/w1280${currentMedia.backdrop_path}`
                    : undefined
                }
                onEnded={handleNextEpisode}
                videoFilter={videoFilter}
                onVideoRef={(el) => { hlsVideoRef.current = el; }}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in">
              {hlsStatus?.reason === "unreleased" ? (
                <>
                  <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center mb-4 shadow-lg shadow-amber-500/20">
                    <AlertCircle className="w-7 h-7 text-amber-400" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Film non encore sorti !</h3>
                  <p className="text-xs sm:text-sm text-zinc-300 mb-6 leading-relaxed">
                    <strong>« {title} »</strong> n'est pas encore sorti en salle ou en streaming (date de sortie annoncée : <strong>{hlsStatus.releaseDate || "Prochainement"}</strong>). Aucun fichier vidéo ni flux direct n'existe encore nulle part.
                  </p>
                  <button
                    onClick={onClose}
                    className="px-5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs sm:text-sm border border-white/10 transition-all"
                  >
                    Retourner au catalogue
                  </button>
                </>
              ) : hlsStatus?.reason === "debrid_error" ? (
                <>
                  <div className="w-14 h-14 rounded-2xl bg-red-500/20 border border-red-500/30 flex items-center justify-center mb-4 shadow-lg shadow-red-500/20">
                    <AlertCircle className="w-7 h-7 text-red-400" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Compte Real-Debrid Expiré</h3>
                  <p className="text-xs sm:text-sm text-zinc-300 mb-6 leading-relaxed">
                    Votre clé API a bien été configurée, mais votre compte Real-Debrid est actuellement <strong>EXPIRÉ</strong> (comme affiché sur votre compte Real-Debrid). Les serveurs bloquent la génération du flux direct.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 w-full justify-center">
                    <button
                      onClick={() => setPlayerMode("embed")}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-orange-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Regarder sur Serveur 1 VF (Gratuit)</span>
                    </button>
                    <a
                      href="https://real-debrid.com/premium"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-600 text-white font-semibold text-xs border border-emerald-500/40 transition-all flex items-center justify-center gap-1.5"
                    >
                      <span>Renouveler Real-Debrid</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </>
              ) : hlsStatus?.reason === "no_streams" ? (
                <>
                  <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center mb-4 shadow-lg shadow-amber-500/20">
                    <AlertCircle className="w-7 h-7 text-amber-400" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Aucun flux débridé trouvé</h3>
                  <p className="text-xs sm:text-sm text-zinc-300 mb-6 leading-relaxed">
                    Aucun fichier haute fidélité n'a pu être extrait pour <strong>« {title} »</strong>. Vous pouvez le regarder immédiatement via nos serveurs de streaming intégrés.
                  </p>
                  <button
                    onClick={() => setPlayerMode("embed")}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-orange-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Basculer sur Serveur 1 VF</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
                    <Sparkles className="w-7 h-7 text-emerald-400" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Lecteur HLS Natif (0 Pub)</h3>
                  <p className="text-xs sm:text-sm text-zinc-300 mb-6 leading-relaxed">
                    Pour diffuser <strong>« {title} »</strong> directement dans notre lecteur HTML5 personnalisé sans aucune pub ni redirection externe, une clé <strong>Real-Debrid</strong> ou <strong>AllDebrid</strong> est requise (à renseigner dans Paramètres) pour débrider les fichiers sources 1080p/4K sans DRM.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 w-full justify-center">
                    <button
                      onClick={() => setPlayerMode("embed")}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-orange-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Regarder sur Serveur 1 VF</span>
                    </button>
                    <button
                      onClick={() => {
                        setIsDemoActive(true);
                        setDirectStreamUrl("https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8");
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white font-semibold text-xs border border-white/10 transition-all cursor-pointer"
                    >
                      🐰 Tester le lecteur vidéo (Démo)
                    </button>
                  </div>
                </>
              )}
            </div>
          )
        ) : isResolving ? (
          <div className="flex flex-col items-center gap-3 text-zinc-400">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
            <span className="text-sm font-semibold">Synchronisation des flux vidéo HD en cours...</span>
          </div>
        ) : (activeServer?.isSkyStream || activeServer?.id === "skystream_direct") ? (
          isSkyStreamLoading ? (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
              <h3 className="text-base font-bold text-white">Connexion au Lecteur 0 Pub HD...</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Extraction du flux vidéo direct Full HD pour « <strong>{title}</strong> »...
              </p>
            </div>
          ) : skyStreamUrl ? (
            <div className="w-full h-full relative">
              <HlsPlayer
                fullscreenContainerRef={videoViewportRef}
                key={skyStreamUrl}
                streamUrl={skyStreamUrl}
                onError={(msg) => handlePlayerError("skystream", msg)}
                title={title}
                poster={
                  currentMedia.backdrop_path
                    ? `https://image.tmdb.org/t/p/w1280${currentMedia.backdrop_path}`
                    : undefined
                }
                onEnded={handleNextEpisode}
                videoFilter={videoFilter}
                preferredLanguage={selectedLanguage}
                externalSubtitles={skyStreamSubtitles}
                skipSegments={skyStreamSkipSegments}
                tmdbId={currentMedia.id}
                mediaType={mediaType}
                season={season}
                episode={episode}
                isTV={isTV}
                nextEpisodeLabel={isTV ? nextEpisodeLabel : null}
                onNextEpisode={isTV ? handleNextEpisode : null}
                onPrevEpisode={isTV && (episode > 1 || season > 1) ? handlePrevEpisode : null}
                onOpenEpisodes={isTV ? () => { setDrawerSeason(season); setShowEpisodeDrawer(true); } : null}
                autoNext={autoNext}
                onVideoRef={(el) => { hlsVideoRef.current = el; }}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mb-4 shadow-lg shadow-amber-500/20">
                <ShieldCheck className="w-7 h-7 text-amber-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                {skyStreamError || "Titre bientôt disponible en 0 Pub"}
              </h3>
              <p className="text-xs text-zinc-300 mb-6 max-w-md leading-relaxed">
                {skyStreamError?.includes("502")
                  ? "Les serveurs de SkyStream subissent actuellement une panne temporaire (502 Bad Gateway chez l'hébergeur). Redirection automatique vers le lecteur de secours..."
                  : "Ce flux direct n'est pas disponible pour le moment. Redirection automatique vers le lecteur de secours..."}
              </p>
              {availableServers.length > 1 && (
                <button
                  onClick={() => {
                    const fallback = availableServers.find((s) => s.id !== "skystream_direct") || availableServers[1];
                    if (fallback) setSelectedServer(fallback);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-bold text-xs shadow-lg shadow-amber-600/30 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>▶ Basculer immédiatement sur le lecteur de secours</span>
                </button>
              )}
            </div>
          )
        ) : (activeServer?.isNativeStream || activeServer?.id === "erodium_direct") ? (
          isNativeMovieLoading ? (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
              <h3 className="text-base font-bold text-white">Connexion au Lecteur Erodium Natif...</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Extraction du flux direct 1080p FHD <strong>0 Pub</strong> pour « <strong>{title}</strong> »...
              </p>
            </div>
          ) : nativeMovieStreamUrl ? (
            <div className="w-full h-full relative">
              <HlsPlayer
                fullscreenContainerRef={videoViewportRef}
                key={nativeMovieStreamUrl}
                streamUrl={nativeMovieStreamUrl}
                title={title}
                poster={
                  currentMedia.backdrop_path
                    ? `https://image.tmdb.org/t/p/w1280${currentMedia.backdrop_path}`
                    : undefined
                }
                onEnded={handleNextEpisode}
                videoFilter={videoFilter}
                preferredLanguage={selectedLanguage}
                tmdbId={currentMedia.id}
                mediaType={mediaType}
                season={season}
                episode={episode}
                isTV={isTV}
                nextEpisodeLabel={isTV ? nextEpisodeLabel : null}
                onNextEpisode={isTV ? handleNextEpisode : null}
                onPrevEpisode={isTV && (episode > 1 || season > 1) ? handlePrevEpisode : null}
                onOpenEpisodes={isTV ? () => { setDrawerSeason(season); setShowEpisodeDrawer(true); } : null}
                autoNext={autoNext}
                onVideoRef={(el) => { hlsVideoRef.current = el; }}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center mb-4 shadow-lg shadow-orange-500/20">
                <ShieldCheck className="w-7 h-7 text-orange-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                {nativeMovieError || "Titre bientôt disponible en 0 Pub"}
              </h3>
              <p className="text-xs text-zinc-300 mb-6 max-w-md leading-relaxed">
                Erodium applique une politique stricte : <strong>100% de nos films sont diffusés sans aucune publicité, sans pop-up et en Full HD 1080p natif</strong>. Ce titre n'a pas encore de flux direct sans pub et sera disponible très prochainement.
              </p>
              <button
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs shadow-lg shadow-orange-600/30 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Explorer les films disponibles en direct</span>
              </button>
            </div>
          )
        ) : activeServer?.isAnimeSama && isAnimeLoading ? (
          <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
            <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
            <h3 className="text-base font-bold text-white">Connexion au Lecteur Erodium...</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Récupération du véritable doublage VF officiel pour « <strong>{title}</strong> » (Saison {season}, Épisode {episode})...
            </p>
          </div>
        ) : activeServer?.isAnimeSama && animeError && !animeStreamUrl ? (
          <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center mb-4 shadow-lg shadow-amber-500/20">
              <AlertCircle className="w-6 h-6 text-amber-400" />
            </div>
            <h3 className="text-base font-bold text-white mb-2">Non disponible sur ce lecteur</h3>
            <p className="text-xs text-zinc-300 mb-5 max-w-md leading-relaxed">
              {animeError}
            </p>
            <button
              onClick={() => {
                const altServer = availableServers.find((s) => !s.isAnimeSama) || availableServers[1];
                setSelectedServer(altServer);
                setIframeKey((k) => k + 1);
              }}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs shadow-lg shadow-orange-600/30 transition-all cursor-pointer"
            >
              ⚡ Basculer sur un autre lecteur
            </button>
          </div>
        ) : activeServer?.isAnimeSama && animeStreamUrl && (animeStreamUrl.includes("/api/hls-proxy") || animeStreamUrl.includes(".m3u8") || animeStreamUrl.includes(".mp4")) ? (
          <div className="w-full h-full relative">
            <HlsPlayer
                fullscreenContainerRef={videoViewportRef}
              key={animeStreamUrl}
              streamUrl={animeStreamUrl}
              onError={() => {
                const nextPlayer = animeData?.players?.find((p) => p.url && p.url !== animeStreamUrl);
                if (nextPlayer) {
                  setAnimeStreamUrl(nextPlayer.url);
                }
              }}
              title={title}
              poster={
                currentMedia.backdrop_path
                  ? `https://image.tmdb.org/t/p/w1280${currentMedia.backdrop_path}`
                  : undefined
              }
              onEnded={handleNextEpisode}
              videoFilter={videoFilter}
              preferredLanguage={selectedLanguage}
              tmdbId={currentMedia.id}
              mediaType={mediaType}
              season={season}
              episode={episode}
              isTV={isTV}
              nextEpisodeLabel={isTV ? nextEpisodeLabel : null}
              onNextEpisode={isTV ? handleNextEpisode : null}
              onPrevEpisode={isTV && (episode > 1 || season > 1) ? handlePrevEpisode : null}
              onOpenEpisodes={isTV ? () => { setDrawerSeason(season); setShowEpisodeDrawer(true); } : null}
              autoNext={autoNext}
              onVideoRef={(el) => { hlsVideoRef.current = el; }}
            />
          </div>
        ) : (activeServer?.isVidmolyDirect || activeServer?.id === "vidmoly_vf") ? (
          isVidmolyLoading ? (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
              <h3 className="text-base font-bold text-white">Débridage VidMoly 0 Pub en cours...</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Extraction du flux direct Full HD pour supprimer 100% des publicités et pop-ups sur TV & consoles.
              </p>
            </div>
          ) : vidmolyDirectStream ? (
            <div className="w-full h-full relative">
              <HlsPlayer
                fullscreenContainerRef={videoViewportRef}
                key={vidmolyDirectStream}
                streamUrl={vidmolyDirectStream}
                onError={(msg) => handlePlayerError("vidmoly", msg)}
                title={title}
                poster={
                  currentMedia.backdrop_path
                    ? `https://image.tmdb.org/t/p/w1280${currentMedia.backdrop_path}`
                    : undefined
                }
                onEnded={handleNextEpisode}
                videoFilter={videoFilter}
                preferredLanguage={selectedLanguage}
                tmdbId={currentMedia.id}
                mediaType={mediaType}
                season={season}
                episode={episode}
                isTV={isTV}
                nextEpisodeLabel={isTV ? nextEpisodeLabel : null}
                onNextEpisode={isTV ? handleNextEpisode : null}
                onPrevEpisode={isTV && (episode > 1 || season > 1) ? handlePrevEpisode : null}
                onOpenEpisodes={isTV ? () => { setDrawerSeason(season); setShowEpisodeDrawer(true); } : null}
                autoNext={autoNext}
                onVideoRef={(el) => { hlsVideoRef.current = el; }}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center mb-1 shadow-lg shadow-amber-500/20">
                <AlertCircle className="w-6 h-6 text-amber-400" />
              </div>
              <h3 className="text-base font-bold text-white mb-1">Flux VidMoly 0 Pub momentanément indisponible</h3>
              <p className="text-xs text-zinc-300 max-w-md leading-relaxed mb-3">
                {vidmolyError || "Le serveur de débridage n'a pas pu extraire ce titre sans publicité."}
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setIsVidmolyLoading(true);
                    setVidmolyError(null);
                    setIframeKey((k) => k + 1);
                  }}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                >
                  🔄 Réessayer
                </button>
                {availableServers.filter(s => s.id !== activeServer?.id).map((srv) => (
                  <button
                    key={srv.id}
                    onClick={() => setSelectedServer(srv)}
                    className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs border border-white/10 transition-all cursor-pointer"
                  >
                    ▶ Basculer sur {srv.name ? srv.name.split('(')[0].trim() : 'ce serveur'}
                  </button>
                ))}
              </div>
            </div>
          )
        ) : (activeServer?.isPapadustreamDirect || activeServer?.id === "papadustream_vf") ? (
          isPapaduLoading ? (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
              <h3 className="text-base font-bold text-white">Connexion au flux PapaduStream 1080p VF...</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Chargement du flux Full HD VF 0 Pub pour « <strong>{title}</strong> »...
              </p>
            </div>
          ) : papaduDirectStream ? (
            <div className="w-full h-full relative">
              <HlsPlayer
                fullscreenContainerRef={videoViewportRef}
                key={papaduDirectStream}
                streamUrl={papaduDirectStream}
                onError={(msg) => handlePlayerError("papadu", msg)}
                title={title}
                poster={
                  currentMedia.backdrop_path
                    ? `https://image.tmdb.org/t/p/w1280${currentMedia.backdrop_path}`
                    : undefined
                }
                onEnded={handleNextEpisode}
                videoFilter={videoFilter}
                preferredLanguage={selectedLanguage}
                tmdbId={currentMedia.id}
                mediaType={mediaType}
                season={season}
                episode={episode}
                isTV={isTV}
                nextEpisodeLabel={isTV ? nextEpisodeLabel : null}
                onNextEpisode={isTV ? handleNextEpisode : null}
                onPrevEpisode={isTV && (episode > 1 || season > 1) ? handlePrevEpisode : null}
                onOpenEpisodes={isTV ? () => { setDrawerSeason(season); setShowEpisodeDrawer(true); } : null}
                autoNext={autoNext}
                onVideoRef={(el) => { hlsVideoRef.current = el; }}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center mb-1 shadow-lg shadow-amber-500/20">
                <AlertCircle className="w-6 h-6 text-amber-400" />
              </div>
              <h3 className="text-base font-bold text-white mb-1">Titre indisponible sur PapaduStream</h3>
              <p className="text-xs text-zinc-300 max-w-md leading-relaxed mb-3">
                {papaduError || "Ce titre n'a pas été trouvé sur PapaduStream."}
              </p>
            </div>
          )
        ) : (activeServer?.isPamdorDirect || activeServer?.id === "pamdor_vf") ? (
          isPamdorLoading ? (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
              <h3 className="text-base font-bold text-white">Connexion au flux Pamdor 0 Pub...</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Recherche et extraction directe du flux VF haute vitesse sur le réseau Cloudflare Pamdor.
              </p>
            </div>
          ) : pamdorDirectStream ? (
            <div className="w-full h-full relative">
              <HlsPlayer
                fullscreenContainerRef={videoViewportRef}
                key={pamdorDirectStream}
                streamUrl={pamdorDirectStream}
                onError={(msg) => handlePlayerError("pamdor", msg)}
                title={title}
                poster={
                  currentMedia.backdrop_path
                    ? `https://image.tmdb.org/t/p/w1280${currentMedia.backdrop_path}`
                    : undefined
                }
                onEnded={handleNextEpisode}
                videoFilter={videoFilter}
                preferredLanguage={selectedLanguage}
                tmdbId={currentMedia.id}
                mediaType={mediaType}
                season={season}
                episode={episode}
                isTV={isTV}
                nextEpisodeLabel={isTV ? nextEpisodeLabel : null}
                onNextEpisode={isTV ? handleNextEpisode : null}
                onPrevEpisode={isTV && (episode > 1 || season > 1) ? handlePrevEpisode : null}
                onOpenEpisodes={isTV ? () => { setDrawerSeason(season); setShowEpisodeDrawer(true); } : null}
                autoNext={autoNext}
                onVideoRef={(el) => { hlsVideoRef.current = el; }}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-lg mx-auto animate-fade-in gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center mb-1 shadow-lg shadow-amber-500/20">
                <AlertCircle className="w-6 h-6 text-amber-400" />
              </div>
              <h3 className="text-base font-bold text-white mb-1">Film indisponible sur le catalogue Pamdor</h3>
              <p className="text-xs text-zinc-300 max-w-md leading-relaxed mb-3">
                {pamdorError || "Ce titre n'a pas été trouvé dans le catalogue Pamdor."}
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setIsPamdorLoading(true);
                    setPamdorError(null);
                    setIframeKey((k) => k + 1);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                >
                  🔄 Réessayer
                </button>
                <button
                  onClick={() => {
                    const sky = availableServers.find((s) => s.id === "skystream_direct");
                    if (sky) setSelectedServer(sky);
                  }}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs border border-white/10 transition-all cursor-pointer"
                >
                  ⚡ Lecteur Principal (SkyStream)
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="w-full h-full relative">
            <iframe
              key={`${selectedServer.id}-${currentMedia.id}-${season}-${episode}-${iframeKey}-${animeStreamUrl || ""}`}
              src={currentEmbedUrl}
              title={title}
              allowFullScreen
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              sandbox={adBlocker.getSandboxString(activeServer, strictPopupMode)}
              style={videoFilter ? { filter: videoFilter, transition: "filter 0.3s" } : undefined}
              className="w-full h-full border-0 absolute inset-0"
            />

            {/* Bouton Rapide Épisode Suivant en surimpression pour les flux externes */}
            {isTV && (
              <div className="absolute top-3 right-3 z-30 pointer-events-auto">
                <button
                  onClick={handleNextEpisode}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/85 hover:bg-orange-600 backdrop-blur-md border border-white/20 hover:border-orange-500 text-white text-xs font-bold shadow-xl transition-all hover:scale-105 cursor-pointer group/nextbtn"
                  title={`Passer immédiatement à l'épisode suivant (${nextEpisodeLabel})`}
                >
                  <SkipForward className="w-3.5 h-3.5 text-orange-400 group-hover/nextbtn:text-white" />
                  <span>Suivant ({nextEpisodeLabel})</span>
                </button>
              </div>
            )}

            {/* In-Player Rescue Bar (Floating overlay at top of video) */}
            {!activeServer?.isAnimeSama &&
              selectedLanguage === "vf" &&
              currentMedia.original_language &&
              currentMedia.original_language !== "fr" && (() => {
                const mediaOrigin = getMediaLanguageInfo(currentMedia);
                return (
                  <div className="absolute top-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-30 pointer-events-auto animate-fade-in">
                    <div className="flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-zinc-950/95 backdrop-blur-md border border-amber-500/40 text-amber-200 text-xs shadow-2xl max-w-xl">
                      <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                      <span className="truncate">
                        Écran noir ou <strong>Error 404</strong> ? Pas de VF disponible pour cette œuvre.
                      </span>
                      <button
                        onClick={() => handleLanguageChange("vostfr")}
                        className="px-3 py-1 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs whitespace-nowrap shadow-md shadow-orange-600/30 transition-all flex items-center gap-1.5 cursor-pointer ml-auto"
                      >
                        <span>▶️ Lancer en VOSTFR ({mediaOrigin.flag}/🇫🇷)</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

            {/* Overlay Compte à Rebours Épisode Suivant Automatique */}
            {autoNextCountdown !== null && (
              <div className="absolute bottom-6 right-6 z-40 animate-fade-in pointer-events-auto">
                <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-zinc-950/95 backdrop-blur-md border border-orange-500/50 shadow-2xl shadow-orange-500/20 text-white">
                  <div className="w-10 h-10 rounded-xl bg-orange-600 flex items-center justify-center font-black text-sm text-white shadow-md">
                    {autoNextCountdown}s
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <SkipForward className="w-3.5 h-3.5 text-orange-400" />
                      Épisode suivant dans {autoNextCountdown}s
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      {nextSeasonObj
                        ? `Saison ${nextSeasonObj.season_number} • Épisode 1`
                        : `Saison ${season} • Épisode ${episode + 1}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 ml-2">
                    <button
                      onClick={handleNextEpisode}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs shadow-md shadow-orange-600/30 transition-all cursor-pointer flex items-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-white" />
                      <span>Lire</span>
                    </button>
                    <button
                      onClick={() => setAutoNextCountdown(null)}
                      className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white font-semibold text-xs border border-white/10 transition-colors cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Bar: HLS mode banner with Filters and Stream Switcher */}
      {playerMode === "hls" ? (
        <div className="p-3 sm:p-4 border-t border-white/10 glass flex flex-col gap-2.5 z-20">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
              <Sparkles className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>Real-Debrid connecté : {availableDebridStreams.length} flux haute qualité disponibles.</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-zinc-400 hidden md:inline">
                💡 <strong className="text-zinc-300">Pas de son ?</strong> Choisissez une source avec le badge vert <strong>AAC</strong>.
              </span>
              <button
                onClick={() => setPlayerMode("embed")}
                className="text-xs text-zinc-400 hover:text-white underline"
              >
                Basculer sur serveurs gratuits (AutoEmbed)
              </button>
            </div>
          </div>

          {/* Filter Pills Row */}
          {availableDebridStreams.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto w-full pt-1 pb-1 scrollbar-none border-b border-white/5">
              <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-zinc-400 mr-2 flex-shrink-0">
                <Filter className="w-3.5 h-3.5 text-indigo-400" />
                <span>Filtrer :</span>
              </div>

              {availableDebridStreams.filter((s) => s.isFrench && !s.isAudioDescription).length > 0 && (
                <button
                  onClick={() => setSourceFilter("vf")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    sourceFilter === "vf"
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                      : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  }`}
                >
                  <span>🇫🇷 VF (Standard)</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                    {availableDebridStreams.filter((s) => s.isFrench && !s.isAudioDescription).length}
                  </span>
                </button>
              )}

              {availableDebridStreams.filter((s) => s.isVostfr).length > 0 && (
                <button
                  onClick={() => setSourceFilter("vostfr")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    sourceFilter === "vostfr"
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                      : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  }`}
                >
                  <span>💬 VOSTFR</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                    {availableDebridStreams.filter((s) => s.isVostfr).length}
                  </span>
                </button>
              )}

              {availableDebridStreams.filter((s) => s.hasAac).length > 0 && (
                <button
                  onClick={() => setSourceFilter("aac")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    sourceFilter === "aac"
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30"
                      : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  }`}
                  title="Sources avec audio AAC (son 100% garanti sur Chrome, Opera, etc.)"
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Son Garanti (AAC)</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                    {availableDebridStreams.filter((s) => s.hasAac).length}
                  </span>
                </button>
              )}

              {availableDebridStreams.filter((s) => s.isCached).length > 0 && (
                <button
                  onClick={() => setSourceFilter("rd_plus")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    sourceFilter === "rd_plus"
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30"
                      : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  }`}
                >
                  <span>⚡ En cache [RD+]</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                    {availableDebridStreams.filter((s) => s.isCached).length}
                  </span>
                </button>
              )}

              {availableDebridStreams.filter((s) => s.is4K).length > 0 && (
                <button
                  onClick={() => setSourceFilter("4k")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    sourceFilter === "4k"
                      ? "bg-amber-600 text-white shadow-md shadow-amber-600/30"
                      : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  }`}
                >
                  <span>🌐 4K Ultra HD</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                    {availableDebridStreams.filter((s) => s.is4K).length}
                  </span>
                </button>
              )}

              {availableDebridStreams.filter((s) => s.is1080p).length > 0 && (
                <button
                  onClick={() => setSourceFilter("1080p")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    sourceFilter === "1080p"
                      ? "bg-zinc-600 text-white shadow-md"
                      : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  }`}
                >
                  <span>1080p FHD</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                    {availableDebridStreams.filter((s) => s.is1080p).length}
                  </span>
                </button>
              )}

              <button
                onClick={() => setSourceFilter("all")}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  sourceFilter === "all"
                    ? "bg-zinc-200 text-zinc-900 shadow-md font-extrabold"
                    : "bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700"
                }`}
              >
                <span>Tous</span>
                <span className="px-1.5 py-0.2 rounded-full bg-black/30 text-[10px]">
                  {availableDebridStreams.length}
                </span>
              </button>
            </div>
          )}

          {/* Sources List Row */}
          {(() => {
            const filtered = availableDebridStreams.filter((s) => {
              if (sourceFilter === "vf") return s.isFrench && !s.isAudioDescription && !s.isVF2;
              if (sourceFilter === "vostfr") return s.isVostfr;
              if (sourceFilter === "aac") return s.hasAac;
              if (sourceFilter === "rd_plus") return s.isCached;
              if (sourceFilter === "4k") return s.is4K;
              if (sourceFilter === "1080p") return s.is1080p;
              return true;
            });

            if (filtered.length === 0) {
              return (
                <div className="py-2 text-center text-xs text-zinc-400">
                  <span>Aucune source ne correspond au filtre <strong>{sourceFilter.toUpperCase()}</strong>. </span>
                  <button
                    onClick={() => setSourceFilter("all")}
                    className="text-emerald-400 underline font-semibold ml-1"
                  >
                    Afficher toutes les sources
                  </button>
                </div>
              );
            }

            return (
              <div className="relative flex items-center w-full gap-2">
                {/* Scroll Left Button */}
                <button
                  onClick={() => scrollSources(-1)}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-white/5 flex-shrink-0 transition-colors hidden sm:flex items-center justify-center"
                  title="Défiler vers la gauche"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {/* Sources Scrollable Row */}
                <div
                  ref={sourcesScrollRef}
                  onWheel={(e) => {
                    if (e.deltaY !== 0) {
                      e.currentTarget.scrollLeft += e.deltaY;
                    }
                  }}
                  className="flex items-center gap-2 overflow-x-auto w-full pt-1 pb-1 scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-zinc-900 scroll-smooth"
                >
                  {filtered.map((stream, idx) => {
                    const isSelected = directStreamUrl === stream.url;
                    const rawName = stream.name?.replace("Torrentio\n", "") || `Source ${idx + 1}`;

                    return (
                      <button
                        key={`${stream.url}-${idx}`}
                        onClick={() => {
                          setSelectedDebridIndex(stream.streamIndex);
                          setDirectStreamUrl(stream.url);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 border flex-shrink-0 cursor-pointer ${
                          isSelected
                            ? "bg-emerald-600 text-white border-emerald-500 shadow-lg shadow-emerald-500/30 scale-105 ring-1 ring-white/20"
                            : "bg-zinc-800/90 text-zinc-300 hover:text-white border-white/5 hover:bg-zinc-700 hover:border-white/10"
                        }`}
                        title={stream.title}
                      >
                        <span>{rawName}</span>

                        {stream.isAudioDescription ? (
                          <span className="px-1.5 py-0.2 rounded bg-purple-500/30 text-purple-200 text-[10px] font-bold border border-purple-500/30">
                            👀 Audio-Description (AD)
                          </span>
                        ) : stream.isVF2 ? (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/30 text-amber-200 text-[10px] font-bold border border-amber-500/30">
                            ⚠️ VF2 (Secondaire / AD)
                          </span>
                        ) : stream.isFrench ? (
                          <span className="px-1.5 py-0.2 rounded bg-indigo-500/40 text-indigo-200 text-[10px] font-bold border border-indigo-500/30">
                            🇫🇷 VF Standard
                          </span>
                        ) : null}

                        {stream.is4K ? (
                          <span className="px-1 py-0.2 rounded bg-amber-500/30 text-amber-300 text-[10px] font-bold">
                            4K
                          </span>
                        ) : stream.is1080p ? (
                          <span className="px-1 py-0.2 rounded bg-zinc-700 text-zinc-300 text-[10px]">
                            1080p
                          </span>
                        ) : null}

                        {/* Audio compatibility badge */}
                        {stream.hasAac ? (
                          <span
                            className="px-1.5 py-0.2 rounded bg-emerald-500/30 text-emerald-200 text-[10px] font-bold flex items-center gap-0.5 border border-emerald-500/20"
                            title="Format audio AAC garanti 100% compatible avec votre navigateur"
                          >
                            <Volume2 className="w-2.5 h-2.5" />
                            <span>AAC</span>
                          </span>
                        ) : stream.hasDts || stream.hasEac3 ? (
                          <span
                            className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[10px] flex items-center gap-0.5"
                            title="Format audio DTS/EAC3 : peut nécessiter un lecteur externe comme VLC si muet"
                          >
                            <VolumeX className="w-2.5 h-2.5" />
                            <span>{stream.hasDts ? "DTS" : "EAC3"}</span>
                          </span>
                        ) : null}

                        {stream.size && (
                          <span className="text-[10px] text-zinc-400">
                            {stream.size}
                          </span>
                        )}

                        <span className="text-[10px] opacity-50">#{idx + 1}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Scroll Right Button */}
                <button
                  onClick={() => scrollSources(1)}
                  className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-white/5 flex-shrink-0 transition-colors hidden sm:flex items-center justify-center"
                  title="Défiler vers la droite"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {/* Full List Modal Trigger */}
                <button
                  onClick={() => setShowAllSourcesModal(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold border border-white/10 flex-shrink-0 flex items-center gap-1.5 transition-colors"
                  title="Ouvrir la liste complète des sources avec recherche"
                >
                  <List className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="hidden md:inline">Voir tout</span>
                </button>
              </div>
            );
          })()}
        </div>
      ) : (
        <>
          {/* Servers & Language Guidance */}
          <div className="p-3 sm:p-4 border-t border-white/10 glass flex flex-col gap-2.5 z-20">
            {/* Erodium Alternate Players Row for Anime */}
            {selectedServer?.isAnimeSama && animeData?.players?.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto w-full pb-2 scrollbar-none border-b border-white/5 animate-fade-in">
                <div className="flex items-center gap-1.5 text-xs font-bold text-orange-400 flex-shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                  <span>Hébergeurs Erodium (0 Pub) :</span>
                </div>
                {animeData.players.map((p, idx) => (
                  <button
                    key={p.url || idx}
                    onClick={() => {
                      setAnimeStreamUrl(p.url);
                      setIframeKey((k) => k + 1);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      animeStreamUrl === p.url
                        ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-md shadow-orange-600/30 scale-105 border border-orange-400"
                        : "bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700 border border-white/5"
                    }`}
                  >
                    {p.name?.replace("Lecteur", "Hébergeur") || `Hébergeur ${idx + 1}`}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              {/* Server Selectors for the active language */}
              <div className="flex items-center gap-2 overflow-x-auto w-full pb-1 lg:pb-0 scrollbar-none">
                <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300 mr-1 flex-shrink-0">
                  <Server className="w-3.5 h-3.5 text-orange-400" />
                  <span>Lecteurs :</span>
                </div>

                {availableServers.map((server, idx) => {
                  const isSelected = selectedServer.id === server.id;
                  return (
                    <button
                      key={server.id}
                      onClick={() => {
                        setSelectedServer(server);
                        setIframeKey((k) => k + 1);
                      }}
                      className={`text-xs px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5 border flex-shrink-0 cursor-pointer ${
                        isSelected
                          ? "bg-erodium-gradient glow-erodium text-white font-bold border-white/20 scale-[1.02]"
                          : "bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-white/10 hover:border-purple-500/40"
                      }`}
                    >
                      <span className="font-semibold">Lecteur {idx + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Full Sources Modal Dialog */}
      {showAllSourcesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div
            className="fixed inset-0"
            onClick={() => setShowAllSourcesModal(false)}
          />

          <div className="relative w-full max-w-2xl bg-zinc-950 rounded-2xl border border-white/10 shadow-2xl z-10 flex flex-col max-h-[85vh] overflow-hidden">
            {/* Header */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <List className="w-5 h-5 text-indigo-400" />
                <h3 className="text-base font-bold text-white">
                  Toutes les sources Real-Debrid ({availableDebridStreams.length})
                </h3>
              </div>
              <button
                onClick={() => setShowAllSourcesModal(false)}
                className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input */}
            <div className="p-3 border-b border-white/5 bg-zinc-900/50 flex items-center gap-2">
              <Search className="w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Rechercher par nom, format (ex: truefrench, aac, 4k, 1080p, web-dl)..."
                value={sourceSearchQuery}
                onChange={(e) => setSourceSearchQuery(e.target.value)}
                className="flex-1 bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none"
              />
              {sourceSearchQuery && (
                <button
                  onClick={() => setSourceSearchQuery("")}
                  className="text-zinc-500 hover:text-zinc-300 text-xs"
                >
                  Effacer
                </button>
              )}
            </div>

            {/* Scrollable list of sources */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {availableDebridStreams
                .filter((s) => {
                  if (!sourceSearchQuery.trim()) return true;
                  const q = sourceSearchQuery.toLowerCase();
                  return (
                    s.title?.toLowerCase().includes(q) ||
                    s.name?.toLowerCase().includes(q)
                  );
                })
                .map((stream, idx) => {
                  const isSelected = directStreamUrl === stream.url;
                  return (
                    <div
                      key={`${stream.url}-${idx}`}
                      onClick={() => {
                        setSelectedDebridIndex(stream.streamIndex);
                        setDirectStreamUrl(stream.url);
                        setShowAllSourcesModal(false);
                      }}
                      className={`p-3 rounded-xl transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2 border ${
                        isSelected
                          ? "bg-emerald-600/20 border-emerald-500 text-white"
                          : "bg-zinc-900/40 hover:bg-zinc-800/80 border-white/5 text-zinc-300"
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs text-white">
                            {stream.name?.replace("Torrentio\n", "")}
                          </span>
                          {stream.isAudioDescription ? (
                            <span className="px-1.5 py-0.2 rounded bg-purple-500/30 text-purple-200 text-[10px] font-bold">
                              👀 Audio-Description (AD)
                            </span>
                          ) : stream.isVF2 ? (
                            <span className="px-1.5 py-0.2 rounded bg-amber-500/30 text-amber-200 text-[10px] font-bold">
                              ⚠️ VF2 (Piste secondaire / AD)
                            </span>
                          ) : stream.isFrench ? (
                            <span className="px-1.5 py-0.2 rounded bg-indigo-500/30 text-indigo-300 text-[10px] font-bold">
                              🇫🇷 VF Standard
                            </span>
                          ) : null}

                          {stream.hasAac && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/30 text-emerald-200 text-[10px] font-bold flex items-center gap-0.5">
                              <Volume2 className="w-2.5 h-2.5" />
                              <span>AAC (Son OK)</span>
                            </span>
                          )}

                          {stream.isCached && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                              ⚡ RD+ Instantané
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-zinc-400 truncate max-w-xl">
                          {stream.filename}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 flex-shrink-0 self-end sm:self-center">
                        {stream.size && (
                          <span className="text-xs font-semibold text-zinc-400">
                            {stream.size}
                          </span>
                        )}
                        <button
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                            isSelected
                              ? "bg-emerald-500 text-white"
                              : "bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                          }`}
                        >
                          {isSelected ? "En lecture" : "Lire"}
                        </button>
                      </div>
                    </div>
              );
            })}
        </div>
      </div>
    </div>
  )}

      {/* Season & Episode Selector Drawer / Modal */}
      {showEpisodeDrawer && (
        <div className="fixed inset-0 z-50 flex items-stretch justify-end bg-black/80 backdrop-blur-md animate-fade-in">
          {/* Backdrop click to close */}
          <div
            className="flex-1 hidden md:block cursor-pointer"
            onClick={() => setShowEpisodeDrawer(false)}
          />

          {/* Drawer content */}
          <div className="w-full md:max-w-xl lg:max-w-2xl bg-zinc-950/95 border-l border-white/10 flex flex-col h-full shadow-2xl z-10 overflow-hidden">
            {/* Drawer Header */}
            <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-3 bg-zinc-900/60">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <List className="w-5 h-5 text-orange-400" />
                  <h3 className="text-base sm:text-lg font-bold text-white truncate">
                    Choisir un épisode
                  </h3>
                </div>
                <p className="text-xs text-zinc-400 truncate mt-0.5">
                  {title} • Saison {drawerSeason} ({drawerEpisodes.length} épisodes)
                </p>
              </div>

              <button
                onClick={() => setShowEpisodeDrawer(false)}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                title="Fermer le sélecteur"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Seasons Tabs Selector */}
            {seriesDetails?.seasons && seriesDetails.seasons.length > 0 && (
              <div className="p-3 border-b border-white/10 bg-black/30 flex items-center gap-2 overflow-x-auto scrollbar-thin scrollbar-thumb-zinc-700">
                {seriesDetails.seasons
                  .filter((s) => s.season_number > 0 || seriesDetails.seasons.length === 1)
                  .map((s) => {
                    const isCurrentTab = drawerSeason === s.season_number;
                    const isPlayingSeason = season === s.season_number;
                    return (
                      <button
                        key={s.id || s.season_number}
                        onClick={() => setDrawerSeason(s.season_number)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer border ${
                          isCurrentTab
                            ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white border-orange-400 shadow-md shadow-orange-600/30"
                            : "bg-zinc-900/80 text-zinc-400 hover:text-white hover:bg-zinc-800 border-white/5"
                        }`}
                      >
                        <span>{s.name || `Saison ${s.season_number}`}</span>
                        {isPlayingSeason && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        )}
                        <span className="text-[10px] opacity-60">({s.episode_count || "?"})</span>
                      </button>
                    );
                  })}
              </div>
            )}

            {/* Episodes List Viewport */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
              {isLoadingDrawerEpisodes ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3 text-zinc-400">
                  <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
                  <span className="text-xs font-semibold">Chargement des épisodes de la saison {drawerSeason}...</span>
                </div>
              ) : drawerEpisodes.length === 0 ? (
                <div className="py-16 text-center text-zinc-400 text-xs">
                  Aucun épisode répertorié pour cette saison.
                </div>
              ) : (
                drawerEpisodes.map((ep) => {
                  const isCurrentPlaying =
                    season === drawerSeason && episode === ep.episode_number;

                  return (
                    <div
                      key={ep.id || ep.episode_number}
                      onClick={() => handleSelectEpisode(drawerSeason, ep.episode_number)}
                      className={`p-2.5 sm:p-3 rounded-2xl border transition-all cursor-pointer flex gap-3 sm:gap-4 items-center group ${
                        isCurrentPlaying
                          ? "bg-orange-950/40 border-orange-500 ring-1 ring-orange-500/50 shadow-lg shadow-orange-950/50"
                          : "bg-zinc-900/60 hover:bg-zinc-800/80 border-white/5 hover:border-white/10"
                      }`}
                    >
                      {/* Episode Thumbnail */}
                      <div className="w-28 sm:w-36 aspect-video rounded-xl overflow-hidden bg-zinc-800 flex-shrink-0 relative">
                        {ep.still_path ? (
                          <img
                            src={`https://image.tmdb.org/t/p/w300${ep.still_path}`}
                            alt={ep.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-zinc-800 text-zinc-600">
                            <Tv className="w-6 h-6" />
                          </div>
                        )}

                        {/* Play button overlay */}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-r from-orange-600 to-amber-600 flex items-center justify-center shadow-lg">
                            <Play className="w-4 h-4 fill-white text-white translate-x-0.5" />
                          </div>
                        </div>

                        {/* Episode badge over image */}
                        <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-white font-black text-[10px] backdrop-blur-sm">
                          EP {ep.episode_number}
                        </div>
                      </div>

                      {/* Episode Details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h4
                            className={`text-xs sm:text-sm font-bold truncate ${
                              isCurrentPlaying ? "text-orange-300" : "text-zinc-200 group-hover:text-white"
                            }`}
                          >
                            {ep.name || `Épisode ${ep.episode_number}`}
                          </h4>

                          {isCurrentPlaying && (
                            <span className="px-2 py-0.5 rounded-full bg-orange-600/30 border border-orange-500/40 text-orange-200 text-[10px] font-bold flex items-center gap-1 flex-shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                              <span>En lecture</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-zinc-400 mb-1">
                          {ep.runtime ? <span>{ep.runtime} min</span> : null}
                          {ep.runtime && ep.air_date ? <span>•</span> : null}
                          {ep.air_date ? <span>{ep.air_date}</span> : null}
                        </div>

                        {ep.overview && (
                          <p className="text-[11px] text-zinc-400 line-clamp-2 leading-relaxed">
                            {ep.overview}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-3 border-t border-white/10 bg-zinc-900/60 flex items-center justify-between text-xs text-zinc-400">
              <span>Astuce : Vous pouvez aussi naviguer avec les flèches du lecteur.</span>
              <button
                onClick={() => setShowEpisodeDrawer(false)}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Guide de Contournement DNS FAI */}
      <DnsHelpModal
        isOpen={showDnsModal}
        onClose={() => setShowDnsModal(false)}
      />
    </div>
  );
}
