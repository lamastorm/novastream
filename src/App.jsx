import React, { useState, useEffect, lazy, Suspense } from "react";
import Navbar from "./components/Navbar";
import HeroBanner from "./components/HeroBanner";
import MediaRow from "./components/MediaRow";
import MediaCard from "./components/MediaCard";
import Top10Row from "./components/Top10Row";
import PlatformFilter, { PLATFORMS } from "./components/PlatformFilter";
import AlphabetBar from "./components/AlphabetBar";
const DetailModal = lazy(() => import("./components/DetailModal"));
const PlayerModal = lazy(() => import("./components/PlayerModal"));
const SettingsModal = lazy(() => import("./components/SettingsModal"));
import { ErrorBoundary } from "./components/ErrorBoundary";
import BottomNav from "./components/BottomNav";
import ErodiumIconBadge from "./components/ErodiumIconBadge";
import { tmdbApi } from "./api/tmdb";
import { catalogProvider } from "./services/catalogProvider";
import { anilistApi } from "./api/anilist";
import { jikanApi } from "./api/jikan";
import { tvmazeApi } from "./api/tvmaze";
import { traktApi, traktLists } from "./api/trakt";
import { storage } from "./services/storage";
import { languageAdvisor } from "./services/languageAdvisor";
import { deviceAdvisor } from "./services/deviceAdvisor";
import MoodSelector from "./components/MoodSelector";
import LiveCatalogStats from "./components/LiveCatalogStats";
import VpnBanner from "./components/VpnBanner";
import SearchOverlay from "./components/SearchOverlay";
const DonateModal = lazy(() => import("./components/DonateModal"));
const DmcaModal = lazy(() => import("./components/DmcaModal"));
const AuthModal = lazy(() => import("./components/AuthModal"));
import { MONETIZATION_CONFIG } from "./config/monetization";
import { seoService } from "./services/seoService";
import {
  Film,
  Tv,
  Play,
  Bookmark,
  Sparkles,
  Flame,
  Loader2,
  Dice5,
  Calendar,
  Layers,
  Compass,
  Star,
  CheckCircle2,
  Clock,
  Filter,
  Heart,
} from "lucide-react";

export default function App() {
  const [activeTab, setActiveTab] = useState("home"); // home, movies, series, anime, favorites
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchCategory, setSearchCategory] = useState("all"); // "all" | "movie" | "tv" | "anime"
  const [searchPage, setSearchPage] = useState(1);
  const [searchTotalPages, setSearchTotalPages] = useState(1);
  const [loadingMoreSearch, setLoadingMoreSearch] = useState(false);

  // External APIs State
  const [tvmazeSchedule, setTvmazeSchedule] = useState([]);
  const [animeSource, setAnimeSource] = useState("anilist_trending"); // anilist_trending, anilist_season, mal_top, tmdb_all
  const [selectedStudio, setSelectedStudio] = useState(null);
  const [selectedTraktList, setSelectedTraktList] = useState(traktLists[0].id);
  const [traktItems, setTraktItems] = useState([]);
  const [traktLoading, setTraktLoading] = useState(false);
  const [traktHomeFeatured, setTraktHomeFeatured] = useState([]);

  // Home data
  const [heroItem, setHeroItem] = useState(null);
  const [trendingMovies, setTrendingMovies] = useState([]);
  const [nowPlayingMovies, setNowPlayingMovies] = useState([]);
  const [recentVerifiedVf, setRecentVerifiedVf] = useState([]);
  const [newEpisodesMap, setNewEpisodesMap] = useState({});
  const [upcomingMovies, setUpcomingMovies] = useState([]);
  const [airingTodayTV, setAiringTodayTV] = useState([]);
  const [popularAnime, setPopularAnime] = useState([]);
  const [recentAnime, setRecentAnime] = useState([]);
  const [trendingTV, setTrendingTV] = useState([]);
  const [animeMovies, setAnimeMovies] = useState([]);
  const [animeShonen, setAnimeShonen] = useState([]);
  const [animeIsekai, setAnimeIsekai] = useState([]);
  const [loadingHome, setLoadingHome] = useState(true);

  // Mood filter (Que regarder ce soir ?)
  const [selectedMood, setSelectedMood] = useState(null);
  const [moodResults, setMoodResults] = useState([]);
  const [moodLoading, setMoodLoading] = useState(false);

  // Filters
  const [tabItems, setTabItems] = useState([]);
  const [tabLoading, setTabLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedGenre, setSelectedGenre] = useState(null);
  const [selectedPlatform, setSelectedPlatform] = useState(null);
  const [selectedLetter, setSelectedLetter] = useState(null);
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedSort, setSelectedSort] = useState("popularity.desc");
  const [selectedMinRating, setSelectedMinRating] = useState(null); // min rating filter

  // Watchlist category tab: 'all' | 'plan_to_watch' | 'watching' | 'completed'
  const [watchlistCategory, setWatchlistCategory] = useState("all");

  // Modals & Player state
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [activePlayer, setActivePlayer] = useState(null); // { media, season, episode }
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);
  const [dmcaOpen, setDmcaOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(() => storage.getUser());
  const [searchOverlayOpen, setSearchOverlayOpen] = useState(false);

  // Watchlist & History
  const [favorites, setFavorites] = useState(storage.getWatchlist());
  const [history, setHistory] = useState(storage.getHistory());

  // Synchronisation automatique au démarrage avec le Cloud Oracle si l'utilisateur est connecté
  useEffect(() => {
    const unsub = storage.subscribe(() => {
      setCurrentUser(storage.getUser());
      setFavorites(storage.getWatchlist());
      setHistory(storage.getHistory());
    });
    storage.pullFromCloud();
    return () => unsub();
  }, []);

  // Télécommande Téléphone -> Xbox / TV : écoute des lancements distants via Oracle
  useEffect(() => {
    if (!currentUser?.id && !currentUser?.pin) return;
    let deviceId = "";
    try {
      deviceId = localStorage.getItem("erodium_device_id");
      if (!deviceId) {
        deviceId = "dev_" + Math.random().toString(36).slice(2, 10);
        localStorage.setItem("erodium_device_id", deviceId);
      }
    } catch {}

    const poll = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const q = new URLSearchParams({
        action: "poll",
        userId: currentUser.id || "",
        pin: currentUser.pin || "",
        deviceId,
      });
      fetch(`/api/cast?${q.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.command?.media) {
            const cmd = res.command;
            setSelectedMedia(null);
            setActivePlayer({
              media: cmd.media,
              season: cmd.season || 1,
              episode: cmd.episode || 1,
              language: cmd.lang || "vf",
            });
          }
        })
        .catch(() => {});
    };

    const interval = setInterval(poll, 5000);
    return () => clearInterval(interval);
  }, [currentUser?.id, currentUser?.pin]);

  // Vérification automatique des nouveaux épisodes sur les séries/animes suivis
  useEffect(() => {
    const tvHistory = history.filter((h) => h && (h.media_type === "tv" || h.first_air_date) && !isNaN(Number(h.id))).slice(0, 6);
    if (tvHistory.length === 0) return;
    let cancelled = false;
    Promise.all(
      tvHistory.map(async (item) => {
        try {
          const det = await tmdbApi.getDetails("tv", item.id);
          const last = det?.last_episode_to_air;
          if (!last) return null;
          const watchedS = Number(item.season) || 1;
          const watchedE = Number(item.episode) || 1;
          if (
            last.season_number > watchedS ||
            (last.season_number === watchedS && last.episode_number > watchedE)
          ) {
            return [String(item.id), `🔥 S${last.season_number}E${last.episode_number} dispo`];
          }
        } catch {}
        return null;
      })
    ).then((pairs) => {
      if (cancelled) return;
      const map = {};
      for (const pair of pairs) {
        if (pair) map[pair[0]] = pair[1];
      }
      if (Object.keys(map).length > 0) setNewEpisodesMap(map);
    });
    return () => { cancelled = true; };
  }, [history.length]);

  // Fast O(1) favorite lookup set to prevent expensive array iterations on 175+ cards
  const favoriteSet = React.useMemo(() => {
    return new Set(
      favorites.map((f) => `${f.id}-${f.media_type || (f.title ? "movie" : "tv")}`)
    );
  }, [favorites]);

  const isItemFavorite = React.useCallback(
    (item) => {
      const type = item.media_type || (item.title ? "movie" : "tv");
      return favoriteSet.has(`${item.id}-${type}`);
    },
    [favoriteSet]
  );

  // Initialize TV Mode & Gamepad Navigation (Xbox, PlayStation, TV)
  useEffect(() => {
    deviceAdvisor.applyMode();
    // IndexNow instant search engine ping (Bing / Yandex)
    seoService.pingIndexNow();
  }, []);

  // Masquage automatique du curseur après 2.5s d'inactivité (souris & manette Xbox)
  useEffect(() => {
    let hideTimer = null;
    let lastGamepadSig = "";

    const showCursorAndReset = () => {
      document.body.classList.remove("erodium-hide-cursor");
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        document.body.classList.add("erodium-hide-cursor");
      }, 2500);
    };

    const events = ["mousemove", "mousedown", "pointermove", "wheel", "keydown", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, showCursorAndReset, { passive: true }));
    showCursorAndReset();

    const gpInterval = setInterval(() => {
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        let sig = "";
        for (const pad of pads) {
          if (!pad) continue;
          const btns = pad.buttons.map((b) => (b.pressed ? "1" : "0")).join("");
          const axes = pad.axes.map((a) => (Math.abs(a) > 0.25 ? Math.round(a * 10) : 0)).join(",");
          sig += `${btns}|${axes};`;
        }
        if (sig && lastGamepadSig && sig !== lastGamepadSig) {
          showCursorAndReset();
        }
        lastGamepadSig = sig;
      } catch {}
    }, 250);

    return () => {
      if (hideTimer) clearTimeout(hideTimer);
      clearInterval(gpInterval);
      events.forEach((ev) => window.removeEventListener(ev, showCursorAndReset));
      document.body.classList.remove("erodium-hide-cursor");
    };
  }, []);

  // Automatic Dynamic SEO: Title, Meta Description & Schema.org Rich Snippets
  useEffect(() => {
    if (selectedMedia) {
      seoService.updateMediaSchema(selectedMedia);
    } else if (activePlayer?.media) {
      seoService.updateMediaSchema(activePlayer.media);
    } else {
      seoService.updatePageMeta({ activeTab, searchQuery });
    }
  }, [activeTab, searchQuery, selectedMedia, activePlayer]);


  // Load Initial Data
  useEffect(() => {
    let isMounted = true;
    setLoadingHome(true);

    Promise.all([
      catalogProvider.getHomeFeeds().catch(() => null),
      tmdbApi.getPopularAnime(1),
      tmdbApi.getRecentAnime(1),
      tmdbApi.getAnimeMovies(1),
      tmdbApi.getAnimeActionShonen(1),
      tmdbApi.getAnimeFantasyIsekai(1),
      tmdbApi.getUpcomingMovies(1),
      tmdbApi.getAiringTodayTV(1),
    ])
      .then(
        async ([
          feeds,
          anime,
          recentAnimes,
          animMovies,
          shonen,
          isekai,
          upcoming,
          airingToday,
        ]) => {
          if (!isMounted) return;

          let trendingList = [];
          let nowPlayingList = [];
          let trendingSeriesList = [];

          if (feeds && feeds.success && feeds.trendingMovies?.length > 0) {
            trendingList = feeds.trendingMovies;
            nowPlayingList = feeds.topMovies || [];
            trendingSeriesList = feeds.trendingSeries || [];
          } else {
            const [trending, nowPlaying, trendingSeries] = await Promise.all([
              tmdbApi.getTrendingMovies(1),
              tmdbApi.getNowPlayingMovies(1),
              tmdbApi.getTrendingTV(1),
            ]);
            trendingList = trending.results || [];
            nowPlayingList = nowPlaying.results || [];
            trendingSeriesList = trendingSeries.results || [];
          }

          setTrendingMovies(trendingList);
          setNowPlayingMovies(nowPlayingList);
          setPopularAnime(anime.results || []);
          setRecentAnime(recentAnimes.results || []);
          setTrendingTV(trendingSeriesList);
          setAnimeMovies(animMovies.results || []);
          setAnimeShonen(shonen.results || []);
          setAnimeIsekai(isekai.results || []);
          setUpcomingMovies(upcoming.results || []);
          setAiringTodayTV(airingToday.results || []);

          if (trendingList.length > 0) {
            const bestHero =
              trendingList.find(
                (m) => m && m.backdrop_path && (Number(m.popularity) > 25 || Number(m.vote_count) > 30)
              ) || trendingList[0];
            setHeroItem(bestHero);
          }
          setLoadingHome(false);

          // Load Recent 100% Verified VF Catalog from Oracle
          fetch("/api/recent-vf")
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (isMounted && Array.isArray(d?.results) && d.results.length > 0) {
                setRecentVerifiedVf(d.results);
              }
            })
            .catch(() => {});

          // Load TVmaze schedule
          tvmazeApi.getScheduleToday().then((sched) => {
            if (isMounted) setTvmazeSchedule(sched);
          }).catch(() => {});

          // Load Trakt Mindfuck & Twists collection for home
          traktApi.getListItems("mindfuck").then((items) => {
            if (isMounted) setTraktHomeFeatured(items);
          }).catch(() => {});
        }
      )
      .catch((err) => {
        console.error("Erreur de chargement home:", err);
        if (isMounted) setLoadingHome(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Global Keyboard Shortcuts (Ctrl+K or Cmd+K to focus search, Esc to close modals)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const searchInput = document.getElementById("global-search-input");
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      } else if (e.key === "Escape") {
        if (selectedMedia) setSelectedMedia(null);
        else if (settingsOpen) setSettingsOpen(false);
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [selectedMedia, settingsOpen]);

  // Fetch items when mood changes
  useEffect(() => {
    if (!selectedMood) {
      setMoodResults([]);
      return;
    }
    setMoodLoading(true);
    const fetchMood = async () => {
      try {
        let res;
        if (selectedMood.type === "tv") {
          res = await tmdbApi.discoverTV(1, {
            genre: selectedMood.genre,
            sortBy: selectedMood.sortBy || "popularity.desc",
            minVote: selectedMood.minRating,
          });
        } else {
          res = await tmdbApi.discoverMovies(1, {
            genre: selectedMood.genre,
            sortBy: selectedMood.sortBy || "popularity.desc",
            minVote: selectedMood.minRating,
          });
        }
        const items = (res.results || [])
          .filter((i) => i.poster_path)
          .map((i) => ({ ...i, media_type: selectedMood.type }));
        setMoodResults(items);
      } catch (err) {
        console.error("Mood error:", err);
      } finally {
        setMoodLoading(false);
      }
    };
    fetchMood();
  }, [selectedMood]);

  // Fetch items for Trakt tab
  useEffect(() => {
    if (activeTab === "trakt") {
      let isMounted = true;
      setTraktLoading(true);
      traktApi.getListItems(selectedTraktList)
        .then((items) => {
          if (isMounted) {
            setTraktItems(items);
            setTraktLoading(false);
          }
        })
        .catch(() => {
          if (isMounted) setTraktLoading(false);
        });

      return () => {
        isMounted = false;
      };
    }
  }, [activeTab, selectedTraktList]);

  // Live Search with Debounce and Category Filtering
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      setSearchPage(1);
      setSearchTotalPages(1);
      return;
    }

    setIsSearching(true);
    const timeout = setTimeout(() => {
      setSearchPage(1);
      fetchSearchResults(searchQuery, searchCategory, 1, false);
    }, 350);

    return () => clearTimeout(timeout);
  }, [searchQuery, searchCategory]);

  const fetchSearchResults = async (query, category, page = 1, isAppend = false) => {
    if (!query.trim()) return;
    if (isAppend) {
      setLoadingMoreSearch(true);
    } else {
      setIsSearching(true);
    }

    try {
      const cleanQ = query.trim().toLowerCase();
      const [catalogData, tmdbRes] = await Promise.all([
        catalogProvider.search({ query, category, page }).catch(() => ({ results: [], total_pages: 1 })),
        tmdbApi.searchMulti(cleanQ, page).catch(() => ({ results: [], total_pages: 1 })),
      ]);

      const rawCatalog = catalogData.results || [];
      const rawTmdb = (tmdbRes.results || []).filter((m) => {
        if (!m.poster_path && !m.backdrop_path) return false;
        if (category === "movie") return m.media_type === "movie";
        if (category === "tv") return m.media_type === "tv";
        if (category === "anime") {
          return (
            m.original_language === "ja" &&
            (m.genre_ids?.includes(16) || m.genres?.some((g) => g.id === 16))
          );
        }
        return m.media_type === "movie" || m.media_type === "tv";
      });

      const seenSearch = new Set();
      const valid = [];
      for (const item of [...rawCatalog, ...rawTmdb]) {
        const mType = item.media_type || (item.first_air_date ? "tv" : "movie");
        const key = `${item.id}-${mType}`;
        if (seenSearch.has(key)) continue;
        seenSearch.add(key);
        valid.push({ ...item, media_type: mType });
      }

      setSearchTotalPages(Math.max(catalogData.total_pages || 1, tmdbRes.total_pages || 1));

      // Smart ranking: Exact title matches and franchise prefixes first
      valid.sort((a, b) => {
        const aTitle = (a.title || a.name || "").toLowerCase();
        const bTitle = (b.title || b.name || "").toLowerCase();

        const aExact = aTitle === cleanQ;
        const bExact = bTitle === cleanQ;
        if (aExact && !bExact) return -1;
        if (!aExact && bExact) return 1;

        const aStarts = aTitle.startsWith(cleanQ);
        const bStarts = bTitle.startsWith(cleanQ);
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;

        return (b.popularity || 0) - (a.popularity || 0);
      });

      if (isAppend) {
        setSearchResults((prev) => {
          const existingIds = new Set(prev.map((p) => `${p.id}-${p.media_type}`));
          const newUnique = valid.filter((p) => !existingIds.has(`${p.id}-${p.media_type}`));
          return [...prev, ...newUnique];
        });
        setLoadingMoreSearch(false);
      } else {
        setSearchResults(valid);
        setIsSearching(false);
      }
    } catch (err) {
      console.error(err);
      setIsSearching(false);
      setLoadingMoreSearch(false);
    }
  };

  const handleLoadMoreSearch = () => {
    const nextPage = searchPage + 1;
    setSearchPage(nextPage);
    fetchSearchResults(searchQuery, searchCategory, nextPage, true);
  };

  // Fetch tab items for a specific page
  const fetchTabItems = (page, isAppend = false) => {
    if (activeTab === "home" || activeTab === "favorites") return;

    if (isAppend) {
      setLoadingMore(true);
    } else {
      setTabLoading(true);
    }

    let promise;

    const platformObj = PLATFORMS.find((p) => p.id === selectedPlatform);
    const hasCustomFilter = Boolean(
      selectedPlatform ||
      selectedYear ||
      selectedMinRating ||
      (selectedSort && selectedSort !== "popularity.desc")
    );

    if (activeTab === "movies") {
      if (selectedLetter) {
        promise = tmdbApi.searchMulti(selectedLetter === "#" ? "1" : selectedLetter, page).then((data) => ({
          ...data,
          results: (data.results || []).filter(
            (r) => r.media_type === "movie" && (r.poster_path || r.backdrop_path)
          ),
        }));
      } else if (hasCustomFilter) {
        promise = tmdbApi.discoverMovies(page, {
          genre: selectedGenre,
          platform: platformObj?.providerId,
          year: selectedYear,
          sortBy: selectedSort,
          minRating: selectedMinRating,
        });
      } else {
        promise = Promise.all([
          catalogProvider.getMovies({ page, genre: selectedGenre }).catch(() => ({ results: [], total_pages: 1 })),
          tmdbApi.discoverMovies(page, { genre: selectedGenre }).catch(() => ({ results: [], total_pages: 1 })),
        ]).then(([catRes, tmdbRes]) => {
          const seen = new Set();
          const merged = [];
          for (const item of [...(tmdbRes?.results || []), ...(catRes?.results || [])]) {
            const key = String(item.id || item.imdb_id || item.title);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            merged.push({ ...item, media_type: "movie" });
          }
          return {
            results: merged,
            total_pages: Math.max(catRes?.total_pages || 1, tmdbRes?.total_pages ? Math.min(tmdbRes.total_pages, 500) : 500),
          };
        });
      }
    } else if (activeTab === "series") {
      if (selectedLetter) {
        promise = tmdbApi.searchMulti(selectedLetter === "#" ? "1" : selectedLetter, page).then((data) => ({
          ...data,
          results: (data.results || []).filter(
            (r) => r.media_type === "tv" && (r.poster_path || r.backdrop_path)
          ),
        }));
      } else if (hasCustomFilter) {
        promise = tmdbApi.discoverTV(page, {
          genre: selectedGenre,
          platform: platformObj?.providerId,
          year: selectedYear,
          sortBy: selectedSort,
          minRating: selectedMinRating,
        });
      } else {
        promise = Promise.all([
          catalogProvider.getSeries({ page, genre: selectedGenre }).catch(() => ({ results: [], total_pages: 1 })),
          tmdbApi.discoverTV(page, { genre: selectedGenre }).catch(() => ({ results: [], total_pages: 1 })),
        ]).then(([catRes, tmdbRes]) => {
          const seen = new Set();
          const merged = [];
          for (const item of [...(tmdbRes?.results || []), ...(catRes?.results || [])]) {
            const key = String(item.id || item.imdb_id || item.name || item.title);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            merged.push({ ...item, media_type: "tv" });
          }
          return {
            results: merged,
            total_pages: Math.max(catRes?.total_pages || 1, tmdbRes?.total_pages ? Math.min(tmdbRes.total_pages, 500) : 500),
          };
        });
      }
    } else if (activeTab === "anime") {
      if (selectedLetter) {
        promise = tmdbApi.searchMulti(selectedLetter === "#" ? "0" : selectedLetter, page).then((data) => ({
          ...data,
          results: (data.results || []).filter(
            (r) =>
              (r.media_type === "tv" || r.media_type === "movie") &&
              r.original_language === "ja" &&
              (r.genre_ids?.includes(16) || r.genres?.some((g) => g.id === 16)) &&
              (r.poster_path || r.backdrop_path)
          ),
        }));
      } else if (animeSource === "anilist_trending") {
        promise = anilistApi.getTrending(page).then((items) => ({
          results: items.map((m) => ({
            id: m.id,
            title: m.title?.romaji || m.title?.english || "Anime",
            customPoster: m.coverImage?.extraLarge || m.coverImage?.large,
            backdrop_path: m.bannerImage,
            vote_average: m.averageScore ? m.averageScore / 10 : 8.0,
            overview: m.description,
            media_type: "tv",
            source: "anilist",
          })),
        }));
      } else if (animeSource === "anilist_season") {
        promise = anilistApi.getThisSeason(page).then((items) => ({
          results: items.map((m) => ({
            id: m.id,
            title: m.title?.romaji || m.title?.english || "Anime",
            customPoster: m.coverImage?.large,
            backdrop_path: m.bannerImage,
            vote_average: m.averageScore ? m.averageScore / 10 : 8.0,
            overview: m.description,
            media_type: "tv",
            source: "anilist",
          })),
        }));
      } else if (animeSource === "mal_top") {
        promise = jikanApi.getTopAnime(page).then((items) => ({ results: items }));
      } else if (animeSource === "studio" && selectedStudio) {
        promise = anilistApi.getByStudio(selectedStudio, page).then((items) => ({
          results: items.map((m) => ({
            id: m.id,
            title: m.title?.romaji || m.title?.english || "Anime",
            customPoster: m.coverImage?.large,
            vote_average: m.averageScore ? m.averageScore / 10 : 8.0,
            overview: m.description,
            media_type: "tv",
            source: "anilist",
          })),
        }));
      } else {
        promise = tmdbApi.getPopularAnime(page);
      }
    }

    if (promise) {
      promise
        .then((data) => {
          let results = (data.results || []).map((item) => ({
            ...item,
            media_type:
              activeTab === "movies"
                ? "movie"
                : activeTab === "series"
                ? "tv"
                : item.media_type || "tv",
          }));
          if (activeTab === "anime" && !animeSource.startsWith("anilist") && animeSource !== "mal_top") {
            results = results.map((item) => ({
              ...item,
              media_type: "tv",
              original_language: "ja",
              genre_ids: [16],
            }));
          }
          if (isAppend) {
            setTabItems((prev) => [...prev, ...results]);
            setLoadingMore(false);
          } else {
            setTabItems(results);
            setTabLoading(false);
          }
        })
        .catch(() => {
          setTabLoading(false);
          setLoadingMore(false);
        });
    }
  };

  // Reset and fetch page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
    fetchTabItems(1, false);
  }, [
    activeTab,
    selectedGenre,
    selectedPlatform,
    selectedLetter,
    selectedYear,
    selectedSort,
    selectedMinRating,
    animeSource,
    selectedStudio,
  ]);

  // Reset filters helper
  const handleResetFilters = () => {
    setSelectedGenre(null);
    setSelectedPlatform(null);
    setSelectedYear(null);
    setSelectedMinRating(null);
    setSelectedSort("popularity.desc");
  };

  const isFilterActive = Boolean(
    selectedGenre !== null ||
    selectedPlatform !== null ||
    selectedYear !== null ||
    selectedMinRating !== null ||
    (selectedSort && selectedSort !== "popularity.desc")
  );

  // Load next page
  const handleLoadMore = () => {
    const nextPage = currentPage + 1;
    setCurrentPage(nextPage);
    fetchTabItems(nextPage, true);
  };

  const toggleFavorite = (item) => {
    const type = item.media_type || (item.title ? "movie" : "tv");
    const updated = storage.toggleWatchlist({ ...item, media_type: type });
    setFavorites(updated);
  };

  const handleStartPlay = (media, season = 1, episode = 1, language) => {
    const isKnownTV =
      media.id === 1399 ||
      media.id === 94997 ||
      (media.title && media.title.toLowerCase().includes("game of thrones")) ||
      (media.name && media.name.toLowerCase().includes("game of thrones"));

    const isExplicitMovie =
      !isKnownTV &&
      (media.media_type === "movie" ||
        Boolean(media.release_date && !media.first_air_date && !media.number_of_seasons && !media.seasons?.length && !media.season && !media.episode));

    const isSeries =
      isKnownTV ||
      (!isExplicitMovie &&
        (media.media_type === "tv" ||
          Boolean(media.first_air_date && !media.release_date) ||
          Boolean(media.name && !media.title) ||
          Boolean(media.number_of_seasons) ||
          Boolean(media.seasons?.length) ||
          Boolean(Number(season) > 1 || Number(episode) > 1) ||
          media.source === "anime-sama" ||
          media.source === "anilist" ||
          media.source === "mal" ||
          String(media.id).startsWith("as_")));
    const type = isExplicitMovie ? "movie" : (isSeries ? "tv" : (media.media_type || "movie"));
    const finalSeason = type === "movie" ? 1 : (Number(season) || Number(media.season) || 1);
    const finalEpisode = type === "movie" ? 1 : (Number(episode) || Number(media.episode) || 1);
    setActivePlayer({
      media: { ...media, media_type: type },
      season: finalSeason,
      episode: finalEpisode,
      language: language || languageAdvisor.getRecommendedLanguage(media),
    });
    setHistory(storage.getHistory());
  };

  // Surprise Me Handler
  const handleRandomSurprise = async () => {
    try {
      const surprise = await tmdbApi.getRandomSurprise();
      if (surprise) {
        setSelectedMedia(surprise);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const movieGenres = [
    { id: 28, name: "Action" },
    { id: 12, name: "Aventure" },
    { id: 35, name: "Comédie" },
    { id: 878, name: "Sci-Fi" },
    { id: 27, name: "Horreur" },
    { id: 53, name: "Thriller" },
    { id: 16, name: "Animation" },
  ];

  const tvGenres = [
    { id: 10759, name: "Action & Aventure" },
    { id: 35, name: "Comédie" },
    { id: 18, name: "Drame" },
    { id: 10765, name: "Sci-Fi & Fantasy" },
    { id: 9648, name: "Mystère" },
    { id: 16, name: "Animation" },
  ];

  return (
    <div className="min-h-screen bg-black text-[#f4f4f5] flex flex-col relative overflow-x-hidden">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          setSelectedGenre(null);
          setSelectedPlatform(null);
          setSelectedLetter(null);
          setSelectedYear(null);
          setSelectedMinRating(null);
          setSelectedSort("popularity.desc");
        }}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenDonate={() => setDonateOpen(true)}
        onRandomSurprise={handleRandomSurprise}
        onOpenSearch={() => setSearchOverlayOpen(true)}
        user={currentUser}
        onOpenAuth={() => setAuthOpen(true)}
      />

      {/* Mobile Search Overlay — completely isolated from Navbar re-renders */}
      <SearchOverlay
        isOpen={searchOverlayOpen}
        onClose={() => setSearchOverlayOpen(false)}
        onSearch={(q) => {
          setSearchQuery(q);
        }}
        initialQuery={searchQuery}
      />

      {/* Main Page Area */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-28 md:pb-12">
        {/* VIEW 1: SEARCH ACTIVE */}
        {searchQuery.trim() ? (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                  <span>Résultats pour "{searchQuery}"</span>
                  {isSearching && (
                    <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
                  )}
                </h2>
                <span className="text-xs text-zinc-400">
                  {searchResults.length} titres affichés {searchTotalPages > 1 && `(Page ${searchPage}/${searchTotalPages})`}
                </span>
              </div>

              {/* Search Category Filter Pills */}
              <div className="flex items-center gap-1.5 bg-zinc-900/90 p-1.5 rounded-full border border-white/10 self-start sm:self-auto overflow-x-auto">
                {[
                  { id: "all", label: "Tout" },
                  { id: "movie", label: "Films" },
                  { id: "tv", label: "Séries" },
                  { id: "anime", label: "Animes" },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSearchCategory(cat.id)}
                    className={`text-xs font-bold px-3.5 py-1.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
                      searchCategory === cat.id
                        ? "bg-erodium-gradient glow-erodium text-white shadow-md"
                        : "text-zinc-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {searchResults.length > 0 ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                  {searchResults.map((item, idx) => (
                    <MediaCard
                      key={`${item.id}-${item.media_type}-${idx}`}
                      item={item}
                      onSelect={() => setSelectedMedia(item)}
                      isFavorite={isItemFavorite(item)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>

                {/* Load More Search Results */}
                {searchPage < searchTotalPages && (
                  <div className="mt-10 flex justify-center">
                    <button
                      onClick={handleLoadMoreSearch}
                      disabled={loadingMoreSearch}
                      className="flex items-center gap-2 px-8 py-3 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs border border-white/10 hover:border-orange-500/50 shadow-lg transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {loadingMoreSearch ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
                          <span>Chargement de la page {searchPage + 1}...</span>
                        </>
                      ) : (
                        <span>Charger plus de résultats (+20)</span>
                      )}
                    </button>
                  </div>
                )}
              </>
            ) : !isSearching ? (
              <div className="py-20 text-center text-zinc-500">
                Aucun résultat pour cette recherche. Essayez un autre titre ou changez de filtre.
              </div>
            ) : null}
          </div>
        ) : (
          <>
            {/* VIEW 2: ACCUEIL */}
            {activeTab === "home" && (
              <>
                {/* Hero Featured Banner (Rotating Carousel) */}
                {(trendingMovies.length > 0 || heroItem) && (
                  <HeroBanner
                    items={(trendingMovies.length > 0 ? trendingMovies.slice(0, 8) : [heroItem])
                      .filter(Boolean)
                      .map((item) => ({ ...item, media_type: item.media_type || "movie" }))}
                    onPlay={(item) =>
                      handleStartPlay(
                        { ...item, media_type: item.media_type || "movie" },
                        1,
                        1
                      )
                    }
                    onMoreInfo={(item) =>
                      setSelectedMedia({ ...item, media_type: item.media_type || "movie" })
                    }
                    isItemFavorite={isItemFavorite}
                    onToggleFavorite={toggleFavorite}
                  />
                )}

                {/* Plateformes / Univers (Style Disney+ 0 lag) */}
                <PlatformFilter
                  selectedPlatform={selectedPlatform}
                  onSelectPlatform={(platformId) => {
                    setSelectedPlatform(platformId);
                    if (platformId) setActiveTab("series");
                  }}
                />

                {/* History / Continuer la lecture en grandes cartes 16:9 */}
                {history.length > 0 && (
                  <MediaRow
                    variant="landscape"
                    title="Reprendre la lecture"
                    subtitle="Vos derniers films, séries et animes visionnés"
                    items={history.map((h) =>
                      newEpisodesMap[String(h.id)]
                        ? { ...h, hasNewEpisode: true, newEpisodeLabel: newEpisodesMap[String(h.id)] }
                        : h
                    )}
                    onSelect={(item) =>
                      handleStartPlay(
                        item,
                        item.media_type === "tv" ? item.season || 1 : 1,
                        item.media_type === "tv" ? item.episode || 1 : 1
                      )
                    }
                    favorites={favorites}
                    onToggleFavorite={toggleFavorite}
                  />
                )}

                {/* Static Skeleton Loader (0 GPU lag on Xbox/Mobile) */}
                {loadingHome ? (
                  <div className="space-y-8 pb-12">
                    <div className="w-full h-[44vh] min-h-[320px] max-h-[480px] rounded-3xl bg-zinc-900/90 border border-white/5" />
                    {[0, 1].map((row) => (
                      <div key={row} className="space-y-3">
                        <div className="w-48 h-6 rounded-lg bg-zinc-900" />
                        <div className="flex gap-3.5 overflow-hidden">
                          {[0, 1, 2, 3, 4, 5, 6].map((c) => (
                            <div
                              key={c}
                              className="w-[140px] sm:w-[165px] md:w-[180px] aspect-[2/3] rounded-xl bg-zinc-900/90 border border-white/5 flex-shrink-0"
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    {/* TOP 10 DE LA SEMAINE (SkyStream 3 + 7 Layout) */}
                    <Top10Row
                      title="Top 10 de la semaine"
                      subtitle="Les films et séries les plus regardés sur Erodium"
                      items={[
                        ...trendingTV.slice(0, 5).map((i) => ({ ...i, media_type: "tv" })),
                        ...trendingMovies.slice(0, 5).map((i) => ({ ...i, media_type: "movie" })),
                      ]
                        .sort((a, b) => (Number(b.popularity) || 0) - (Number(a.popularity) || 0))
                        .slice(0, 10)}
                      onSelect={(item) => setSelectedMedia(item)}
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                    />

                    {/* CATALOGUE 100% DISPONIBLE EN VF 1080P (VÉRIFIÉ ORACLE) */}
                    {recentVerifiedVf.length > 0 && (
                      <MediaRow
                        title="⚡ Disponibles en VF 1080p (Vérifiés)"
                        subtitle="Films et séries confirmés 100% fonctionnels en VF sans pub"
                        items={recentVerifiedVf}
                        onSelect={(item) => setSelectedMedia(item)}
                        favorites={favorites}
                        onToggleFavorite={toggleFavorite}
                        badge="100% VF"
                      />
                    )}

                    {/* AJOUTS RÉCENTS / SORTIES DU MOMENT */}
                    {nowPlayingMovies.length > 0 && (
                      <MediaRow
                        title="Ajouts récents"
                        subtitle="Ajoutés au catalogue récemment"
                        items={nowPlayingMovies.map((m) => ({ ...m, media_type: "movie" }))}
                        onSelect={(item) => setSelectedMedia({ ...item, media_type: "movie" })}
                        favorites={favorites}
                        onToggleFavorite={toggleFavorite}
                      />
                    )}

                    {/* SÉRIES DIFFUSÉES AUJOURD'HUI */}
                    {airingTodayTV.length > 0 && (
                      <MediaRow
                        title="Épisodes diffusés aujourd'hui"
                        subtitle="Les nouveaux épisodes disponibles"
                        items={airingTodayTV}
                        onSelect={(item) =>
                          setSelectedMedia({ ...item, media_type: "tv" })
                        }
                        favorites={favorites}
                        onToggleFavorite={toggleFavorite}
                      />
                    )}

                    {upcomingMovies.length > 0 && (
                      <MediaRow
                        title="📅 Sorties Cinéma & Streaming de la Semaine"
                        subtitle="Les films très attendus qui sortent cette semaine"
                        items={upcomingMovies}
                        onSelect={(item) =>
                          setSelectedMedia({ ...item, media_type: "movie" })
                        }
                        favorites={favorites}
                        onToggleFavorite={toggleFavorite}
                        badge="Bientôt"
                      />
                    )}

                    {/* CALENDRIER SERIES DU JOUR (TVMAZE) */}
                    {tvmazeSchedule.length > 0 && (
                      <MediaRow
                        title="📅 Sorties Séries & Épisodes du Jour (TVmaze)"
                        subtitle="Diffusions en direct aujourd'hui sur les chaînes et plateformes de streaming"
                        items={tvmazeSchedule}
                        onSelect={(item) => setSelectedMedia(item)}
                        favorites={favorites}
                        onToggleFavorite={toggleFavorite}
                        badge="TVmaze Live"
                      />
                    )}

                    {/* ANIMES DU MOMENT */}
                    <MediaRow
                      title="⚡ Animes Populaires"
                      subtitle="Les séries d'animation japonaises les plus suivies"
                      items={popularAnime}
                      onSelect={(item) =>
                        setSelectedMedia({ ...item, media_type: "tv" })
                      }
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                    />

                    {/* TOP 10 ANIMES */}
                    <Top10Row
                      title="Top 10 Animes les plus vus"
                      subtitle="Le classement des animes incontournables"
                      items={popularAnime}
                      onSelect={(item) =>
                        setSelectedMedia({ ...item, media_type: "tv" })
                      }
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                    />

                    {/* Nouveaux Films */}
                    <MediaRow
                      title="🍿 Nouveautés Films & Cinéma"
                      subtitle="Les derniers films sortis et disponibles"
                      items={nowPlayingMovies}
                      onSelect={(item) =>
                        setSelectedMedia({ ...item, media_type: "movie" })
                      }
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                      badge="Nouveau"
                    />

                    {/* Shonen & Action */}
                    <MediaRow
                      title="⚔️ Shonen & Action"
                      subtitle="Combats épiques et aventures palpitantes"
                      items={animeShonen}
                      onSelect={(item) =>
                        setSelectedMedia({ ...item, media_type: "tv" })
                      }
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                    />

                    {/* Séries TV en vedette */}
                    <MediaRow
                      title="📺 Séries TV Populaires"
                      subtitle="Les saisons et séries les plus regardées"
                      items={trendingTV}
                      onSelect={(item) =>
                        setSelectedMedia({ ...item, media_type: "tv" })
                      }
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                    />

                    {/* Isekai & Fantasy */}
                    <MediaRow
                      title="✨ Isekai & Mondes Fantastiques"
                      subtitle="Réincarnation, magie et mondes parallèles"
                      items={animeIsekai}
                      onSelect={(item) =>
                        setSelectedMedia({ ...item, media_type: "tv" })
                      }
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                    />

                    {/* Films d'animation japonais */}
                    <MediaRow
                      title="🌸 Films d'Animation Japonais"
                      subtitle="Longs-métrages d'anime et chefs-d'œuvre"
                      items={animeMovies}
                      onSelect={(item) =>
                        setSelectedMedia({ ...item, media_type: "movie" })
                      }
                      favorites={favorites}
                      onToggleFavorite={toggleFavorite}
                    />
                  </>
                )}
              </>
            )}

            {/* VIEW 3: FILMS TAB */}
            {activeTab === "movies" && (
              <div>
                <div className="flex flex-col gap-4 mb-6">
                  <div className="flex items-stretch gap-3.5">
                    <span className="erodium-section-bar flex-shrink-0 my-0.5" />
                    <div className="flex items-center gap-3">
                      <ErodiumIconBadge type="movies" variant="badge" size="md" active />
                      <div>
                        <h2 className="text-2xl sm:text-3xl font-black text-erodium-gradient tracking-tight leading-tight">
                          Catalogue Films
                        </h2>
                        <p className="text-xs sm:text-[13px] text-purple-200/70 font-medium mt-0.5">
                          Parcourez l'intégralité du box-office, nouveautés et classiques
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Platforms filter */}
                  <PlatformFilter
                    selectedPlatform={selectedPlatform}
                    onSelectPlatform={(p) => setSelectedPlatform(p)}
                  />

                  {/* Genre Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                    <button
                      onClick={() => setSelectedGenre(null)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${
                        selectedGenre === null
                          ? "bg-erodium-gradient glow-erodium text-white shadow-md"
                          : "bg-zinc-850 text-zinc-400 hover:text-white"
                      }`}
                    >
                      Tous les genres
                    </button>
                    {movieGenres.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => setSelectedGenre(selectedGenre === g.id ? null : g.id)}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${
                          selectedGenre === g.id
                            ? "bg-erodium-gradient glow-erodium text-white shadow-md"
                            : "bg-zinc-850 text-zinc-400 hover:text-white"
                        }`}
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>

                  {/* Year & Sort Filters */}
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {/* Sort Selector */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-400">Tri :</span>
                      <select
                        value={selectedSort}
                        onChange={(e) => setSelectedSort(e.target.value)}
                        className="bg-zinc-800 text-white text-xs font-medium px-3 py-1.5 rounded-xl border border-white/10 focus:outline-none"
                      >
                        <option value="popularity.desc">🔥 Les plus populaires</option>
                        <option value="vote_average.desc">⭐ Les mieux notés (+100 votes)</option>
                        <option value="primary_release_date.desc">📅 Dernières sorties</option>
                      </select>
                    </div>

                    {/* Year Selector */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-400">Année :</span>
                      <select
                        value={selectedYear || ""}
                        onChange={(e) => setSelectedYear(e.target.value ? Number(e.target.value) : null)}
                        className="bg-zinc-800 text-white text-xs font-medium px-3 py-1.5 rounded-xl border border-white/10 focus:outline-none"
                      >
                        <option value="">Toutes les années</option>
                        <option value="2026">2026</option>
                        <option value="2025">2025</option>
                        <option value="2024">2024</option>
                        <option value="2023">2023</option>
                        <option value="2022">2022</option>
                        <option value="2020">2020</option>
                        <option value="2015">2015</option>
                        <option value="2010">2010</option>
                        <option value="2000">Années 2000</option>
                        <option value="1990">Années 90</option>
                      </select>
                    </div>

                    {/* Minimum Rating Selector */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-400">Note min :</span>
                      <select
                        value={selectedMinRating || ""}
                        onChange={(e) => setSelectedMinRating(e.target.value ? Number(e.target.value) : null)}
                        className="bg-zinc-800 text-white text-xs font-medium px-3 py-1.5 rounded-xl border border-white/10 focus:outline-none"
                      >
                        <option value="">Toutes les notes</option>
                        <option value="8.0">⭐ +8.0 (Chef-d'œuvre)</option>
                        <option value="7.5">⭐ +7.5 (Très bon)</option>
                        <option value="7.0">⭐ +7.0 (Bon)</option>
                        <option value="6.0">⭐ +6.0 (Correct)</option>
                      </select>
                    </div>

                    {/* Reset button if any filter active */}
                    {isFilterActive && (
                      <button
                        onClick={handleResetFilters}
                        className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 transition-all cursor-pointer"
                        title="Effacer tous les filtres et critères de tri"
                      >
                        <span>✕ Réinitialiser</span>
                      </button>
                    )}
                  </div>

                  {/* Alphabet Bar A-Z (Image 3 Neon Dock) */}
                  <AlphabetBar
                    activeLetter={selectedLetter}
                    onSelectLetter={(letter) => setSelectedLetter(letter)}
                  />
                </div>

                {tabLoading ? (
                  <div className="py-20 flex justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                      {tabItems.map((item, idx) => (
                        <MediaCard
                          key={`${item.id}-${item.media_type || "movie"}-${idx}`}
                          item={{ ...item, media_type: "movie" }}
                          onSelect={() =>
                            setSelectedMedia({ ...item, media_type: "movie" })
                          }
                          isFavorite={isItemFavorite({ ...item, media_type: "movie" })}
                          onToggleFavorite={toggleFavorite}
                        />
                      ))}
                    </div>

                    {/* Load More Button */}
                    <div className="mt-10 flex justify-center">
                      <button
                        onClick={handleLoadMore}
                        disabled={loadingMore}
                        className="erodium-btn-info flex items-center gap-2 px-8 py-3 text-white font-extrabold text-sm disabled:opacity-50 cursor-pointer"
                      >
                        {loadingMore ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
                            <span>Chargement de la page {currentPage + 1}...</span>
                          </>
                        ) : (
                          <span>⚡ Charger plus de films (+20 titres)</span>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* VIEW 4: SÉRIES TAB */}
            {activeTab === "series" && (
              <div>
                <div className="flex flex-col gap-4 mb-6">
                  <div className="flex items-stretch gap-3.5">
                    <span className="erodium-section-bar flex-shrink-0 my-0.5" />
                    <div className="flex items-center gap-3">
                      <ErodiumIconBadge type="series" variant="badge" size="md" active />
                      <div>
                        <h2 className="text-2xl sm:text-3xl font-black text-erodium-gradient tracking-tight leading-tight">
                          Catalogue Séries TV
                        </h2>
                        <p className="text-xs sm:text-[13px] text-purple-200/70 font-medium mt-0.5">
                          Toutes les séries avec sélection des saisons et épisodes
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Platforms filter */}
                  <PlatformFilter
                    selectedPlatform={selectedPlatform}
                    onSelectPlatform={(p) => setSelectedPlatform(p)}
                  />

                  {/* Genre Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                    <button
                      onClick={() => setSelectedGenre(null)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${
                        selectedGenre === null
                          ? "bg-erodium-gradient glow-erodium text-white shadow"
                          : "bg-zinc-800 text-zinc-400 hover:text-white"
                      }`}
                    >
                      Toutes
                    </button>
                    {tvGenres.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => setSelectedGenre(selectedGenre === g.id ? null : g.id)}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${
                          selectedGenre === g.id
                            ? "bg-erodium-gradient glow-erodium text-white shadow"
                            : "bg-zinc-800 text-zinc-400 hover:text-white"
                        }`}
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>

                  {/* Year & Sort Filters for Series */}
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-400">Tri :</span>
                      <select
                        value={selectedSort}
                        onChange={(e) => setSelectedSort(e.target.value)}
                        className="bg-zinc-800 text-white text-xs font-medium px-3 py-1.5 rounded-xl border border-white/10 focus:outline-none"
                      >
                        <option value="popularity.desc">🔥 Séries Populaires</option>
                        <option value="vote_average.desc">⭐ Mieux Notées (+50 votes)</option>
                        <option value="primary_release_date.desc">📅 Nouveautés</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-400">Année :</span>
                      <select
                        value={selectedYear || ""}
                        onChange={(e) => setSelectedYear(e.target.value ? Number(e.target.value) : null)}
                        className="bg-zinc-800 text-white text-xs font-medium px-3 py-1.5 rounded-xl border border-white/10 focus:outline-none"
                      >
                        <option value="">Toutes les années</option>
                        <option value="2026">2026</option>
                        <option value="2025">2025</option>
                        <option value="2024">2024</option>
                        <option value="2023">2023</option>
                        <option value="2022">2022</option>
                        <option value="2020">2020</option>
                        <option value="2015">2015</option>
                        <option value="2010">2010</option>
                        <option value="2000">Années 2000</option>
                        <option value="1990">Années 90</option>
                      </select>
                    </div>

                    {/* Minimum Rating Selector for Series */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-400">Note min :</span>
                      <select
                        value={selectedMinRating || ""}
                        onChange={(e) => setSelectedMinRating(e.target.value ? Number(e.target.value) : null)}
                        className="bg-zinc-800 text-white text-xs font-medium px-3 py-1.5 rounded-xl border border-white/10 focus:outline-none"
                      >
                        <option value="">Toutes les notes</option>
                        <option value="8.0">⭐ +8.0 (Chef-d'œuvre)</option>
                        <option value="7.5">⭐ +7.5 (Très bon)</option>
                        <option value="7.0">⭐ +7.0 (Bon)</option>
                        <option value="6.0">⭐ +6.0 (Correct)</option>
                      </select>
                    </div>

                    {/* Reset button if any filter active */}
                    {isFilterActive && (
                      <button
                        onClick={handleResetFilters}
                        className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 transition-all cursor-pointer"
                        title="Effacer tous les filtres et critères de tri"
                      >
                        <span>✕ Réinitialiser</span>
                      </button>
                    )}
                  </div>

                  {/* Alphabet Bar A-Z (Image 3 Neon Dock) */}
                  <AlphabetBar
                    activeLetter={selectedLetter}
                    onSelectLetter={(letter) => setSelectedLetter(letter)}
                  />
                </div>

                {tabLoading ? (
                  <div className="py-20 flex justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-purple-400" />
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                      {tabItems.map((item, idx) => (
                        <MediaCard
                          key={`${item.id}-${item.media_type || "tv"}-${idx}`}
                          item={{ ...item, media_type: "tv" }}
                          onSelect={() =>
                            setSelectedMedia({ ...item, media_type: "tv" })
                          }
                          isFavorite={isItemFavorite({ ...item, media_type: "tv" })}
                          onToggleFavorite={toggleFavorite}
                        />
                      ))}
                    </div>

                    {/* Load More Button */}
                    <div className="mt-10 flex justify-center">
                      <button
                        onClick={handleLoadMore}
                        disabled={loadingMore}
                        className="erodium-btn-info flex items-center gap-2 px-8 py-3 text-white font-extrabold text-sm disabled:opacity-50 cursor-pointer"
                      >
                        {loadingMore ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                            <span>Chargement de la page {currentPage + 1}...</span>
                          </>
                        ) : (
                          <span>⚡ Charger plus de séries (+20 titres)</span>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* VIEW 5: ANIMES TAB (Anime-Sama Style) */}
            {activeTab === "anime" && (
              <div>
                <div className="flex flex-col gap-4 mb-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-stretch gap-3.5">
                      <span className="erodium-section-bar flex-shrink-0 my-0.5" />
                      <div className="flex items-center gap-3">
                        <ErodiumIconBadge type="anime" variant="badge" size="md" active />
                        <div>
                          <h2 className="text-2xl sm:text-3xl font-black text-erodium-gradient tracking-tight leading-tight">
                            Espace Animes
                          </h2>
                          <p className="text-xs sm:text-[13px] text-purple-200/70 font-medium mt-0.5">
                            AniList • MyAnimeList • TMDB
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold px-3.5 py-1.5 rounded-full bg-purple-500/20 text-orange-300 border border-purple-500/40 shadow-sm">
                        🌸 Multi-Sources Otaku
                      </span>
                    </div>
                  </div>

                  {/* Otaku Source & Studio Pills */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 pb-1">
                    <button
                      onClick={() => {
                        setAnimeSource("anilist_trending");
                        setSelectedStudio(null);
                        setSelectedLetter(null);
                      }}
                      className={`text-xs font-bold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                        animeSource === "anilist_trending"
                          ? "bg-erodium-gradient glow-erodium text-white shadow-md"
                          : "bg-zinc-800/90 text-zinc-400 hover:text-white hover:bg-zinc-800"
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5 text-orange-300" />
                      <span>Tendances (AniList)</span>
                    </button>

                    <button
                      onClick={() => {
                        setAnimeSource("anilist_season");
                        setSelectedStudio(null);
                        setSelectedLetter(null);
                      }}
                      className={`text-xs font-bold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                        animeSource === "anilist_season"
                          ? "bg-erodium-gradient glow-erodium text-white shadow-md"
                          : "bg-zinc-800/90 text-zinc-400 hover:text-white hover:bg-zinc-800"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-pink-200" />
                      <span>Simulcast / Saison en cours (AniList)</span>
                    </button>

                    <button
                      onClick={() => {
                        setAnimeSource("mal_top");
                        setSelectedStudio(null);
                        setSelectedLetter(null);
                      }}
                      className={`text-xs font-bold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                        animeSource === "mal_top"
                          ? "bg-erodium-gradient glow-erodium text-white shadow-md"
                          : "bg-zinc-800/90 text-zinc-400 hover:text-white hover:bg-zinc-800"
                      }`}
                    >
                      <span>🏆 Top All-Time (MyAnimeList)</span>
                    </button>

                    {/* Studio Buttons */}
                    <div className="flex items-center gap-1 bg-zinc-800/60 p-1 rounded-xl border border-white/5 overflow-x-auto">
                      <span className="text-[11px] font-semibold text-zinc-400 px-2">🎨 Studios :</span>
                      {["MAPPA", "ufotable", "WIT STUDIO", "Madhouse", "Bones"].map((studio) => {
                        const isStudioActive = animeSource === "studio" && selectedStudio === studio;
                        return (
                          <button
                            key={studio}
                            onClick={() => {
                              setAnimeSource("studio");
                              setSelectedStudio(studio);
                              setSelectedLetter(null);
                            }}
                            className={`text-xs font-medium px-2.5 py-1 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                              isStudioActive
                                ? "bg-erodium-gradient text-white font-bold shadow"
                                : "text-zinc-400 hover:text-white hover:bg-white/5"
                            }`}
                          >
                            {studio}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      onClick={() => {
                        setAnimeSource("tmdb_all");
                        setSelectedStudio(null);
                      }}
                      className={`text-xs font-bold px-3 py-2 rounded-xl transition-all cursor-pointer ${
                        animeSource === "tmdb_all"
                          ? "bg-erodium-gradient glow-erodium text-white"
                          : "bg-zinc-800/50 text-zinc-400 hover:text-white"
                      }`}
                    >
                      🌐 Tout le catalogue (TMDB)
                    </button>
                  </div>

                  {/* Alphabet Bar A-Z (Image 3 Neon Dock) */}
                  <AlphabetBar
                    activeLetter={selectedLetter}
                    onSelectLetter={(letter) => {
                      setSelectedLetter(letter);
                      if (letter) {
                        setAnimeSource("tmdb_all");
                        setSelectedStudio(null);
                      }
                    }}
                  />
                </div>

                {tabLoading ? (
                  <div className="py-20 flex justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-pink-400" />
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                    {tabItems.map((item, idx) => (
                      <MediaCard
                        key={`${item.id}-${item.media_type || "tv"}-${idx}`}
                        item={{
                          ...item,
                          media_type: "tv",
                          original_language: "ja",
                          genre_ids: [16],
                        }}
                        onSelect={() =>
                          setSelectedMedia({
                            ...item,
                            media_type: "tv",
                            original_language: "ja",
                            genre_ids: [16],
                          })
                        }
                        isFavorite={isItemFavorite({ ...item, media_type: "tv" })}
                        onToggleFavorite={toggleFavorite}
                      />
                    ))}
                  </div>

                  {/* Load More Anime Button */}
                  <div className="mt-10 flex justify-center">
                    <button
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="erodium-btn-info flex items-center gap-2 px-8 py-3 text-white font-extrabold text-sm disabled:opacity-50 cursor-pointer"
                    >
                      {loadingMore ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-pink-400" />
                          <span>Chargement de la page {currentPage + 1}...</span>
                        </>
                      ) : (
                        <span>⚡ Charger plus d'animes (+20 titres)</span>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

            {/* VIEW: FAVORIS / WATCHLIST */}
            {activeTab === "favorites" && (
              <div>
                <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
                  <div className="flex items-stretch gap-3.5">
                    <span className="erodium-section-bar flex-shrink-0 my-0.5" />
                    <div className="flex items-center gap-3">
                      <ErodiumIconBadge type="favorites" variant="badge" size="md" active />
                      <div>
                        <h2 className="text-2xl sm:text-3xl font-black text-erodium-gradient tracking-tight leading-tight">
                          Mes Favoris (Watchlist)
                        </h2>
                        <p className="text-xs sm:text-[13px] text-purple-200/70 font-medium mt-0.5">
                          Vos films, séries et animes enregistrés
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-zinc-400 font-medium">
                      {favorites.length} enregistrés
                    </span>
                    {favorites.length > 0 && (
                      <button
                        onClick={() => {
                          const data = JSON.stringify(favorites, null, 2);
                          const blob = new Blob([data], { type: "application/json" });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `erodium-favoris-${new Date().toISOString().slice(0, 10)}.json`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-semibold border border-white/10 transition-all cursor-pointer"
                      >
                        📥 Exporter
                      </button>
                    )}
                    <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-semibold border border-white/10 transition-all cursor-pointer">
                      📤 Importer
                      <input
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            try {
                              const imported = JSON.parse(ev.target.result);
                              if (Array.isArray(imported)) {
                                const merged = [...imported];
                                favorites.forEach((f) => {
                                  if (!merged.find((m) => m.id === f.id && m.media_type === f.media_type)) merged.push(f);
                                });
                                localStorage.setItem("erodium_watchlist", JSON.stringify(merged));
                                localStorage.setItem("novastream_watchlist", JSON.stringify(merged));
                                setFavorites(merged);
                              }
                            } catch { alert("Fichier JSON invalide."); }
                          };
                          reader.readAsText(file);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Watchlist Subcategory Tabs */}
                {favorites.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-4 scrollbar-none border-b border-white/5">
                    {[
                      { id: "all", label: "Tous", count: favorites.length },
                      {
                        id: "plan_to_watch",
                        label: "À voir",
                        count: favorites.filter((f) => !f.status || f.status === "plan_to_watch").length,
                      },
                      {
                        id: "watching",
                        label: "En cours",
                        count: favorites.filter((f) => f.status === "watching").length,
                      },
                      {
                        id: "completed",
                        label: "Terminé",
                        count: favorites.filter((f) => f.status === "completed").length,
                      },
                    ].map((tab) => {
                      const isSelected = watchlistCategory === tab.id;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => setWatchlistCategory(tab.id)}
                          className={`text-xs font-bold px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer ${
                            isSelected
                              ? "bg-gradient-to-r from-orange-600 to-amber-600 text-white shadow-md shadow-orange-600/30 border border-orange-400/40"
                              : "bg-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-700"
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(() => {
                  const filteredFavs = favorites.filter((f) => {
                    if (watchlistCategory === "all") return true;
                    if (watchlistCategory === "plan_to_watch") return !f.status || f.status === "plan_to_watch";
                    return f.status === watchlistCategory;
                  });

                  if (filteredFavs.length > 0) {
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                        {filteredFavs.map((item, idx) => (
                          <div key={`${item.id}-${item.media_type}-${idx}`} className="flex flex-col gap-1.5">
                            <MediaCard
                              item={item}
                              onSelect={() => setSelectedMedia(item)}
                              isFavorite={true}
                              onToggleFavorite={toggleFavorite}
                            />
                            {/* Quick Status Selector */}
                            <div className="px-1 flex items-center justify-between text-[10px]">
                              <select
                                value={item.status || "plan_to_watch"}
                                onChange={(e) => {
                                  const newStatus = e.target.value;
                                  const updated = storage.updateWatchlistStatus(
                                    item.id,
                                    item.media_type,
                                    newStatus
                                  );
                                  setFavorites(updated);
                                }}
                                className="w-full bg-zinc-900 text-zinc-300 hover:text-white border border-white/10 rounded-lg px-2 py-1 text-[10px] focus:outline-none focus:border-indigo-500"
                              >
                                <option value="plan_to_watch">📌 À voir</option>
                                <option value="watching">▶️ En cours</option>
                                <option value="completed">✅ Terminé</option>
                              </select>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  }

                  if (favorites.length > 0) {
                    return (
                      <div className="py-16 text-center text-zinc-500 text-xs">
                        Aucun favori dans la catégorie « {watchlistCategory === "watching" ? "En cours" : watchlistCategory === "completed" ? "Terminé" : "À voir"} ».
                      </div>
                    );
                  }

                  return (
                    <div className="py-24 text-center space-y-3">
                      <Bookmark className="w-12 h-12 text-zinc-600 mx-auto" />
                      <p className="text-sm text-zinc-400">
                        Vous n'avez pas encore de favoris.
                      </p>
                      <p className="text-xs text-zinc-500">
                        Cliquez sur l'icône de marque-page d'un film ou d'un anime
                        pour le sauvegarder ici.
                      </p>
                    </div>
                  );
                })()}
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-white/5 py-8 text-center text-xs text-zinc-500 glass">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© {new Date().getFullYear()} Erodium • Films, Séries & Animes en Streaming HD</p>
          <div className="flex flex-wrap items-center justify-center gap-5 text-zinc-400">
            <button
              onClick={() => setDonateOpen(true)}
              className="text-rose-400 hover:text-rose-300 font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Heart className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
              <span>Soutenir les serveurs</span>
            </button>
            <a
              href={MONETIZATION_CONFIG.vpn.affiliateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-indigo-400 transition-colors font-medium"
              title={`${MONETIZATION_CONFIG.vpn.name} : ${MONETIZATION_CONFIG.vpn.badge}`}
            >
              {MONETIZATION_CONFIG.vpn.name} ({MONETIZATION_CONFIG.vpn.badge.replace("Offre Spéciale : ", "")})
            </a>
            <button
              onClick={() => setDmcaOpen(true)}
              className="hover:text-orange-400 transition-colors cursor-pointer text-xs"
            >
              Mentions Légales & DMCA
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="hover:text-orange-400 transition-colors cursor-pointer"
            >
              Paramètres
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (iOS & Android) */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          setSelectedGenre(null);
          setSelectedPlatform(null);
          setSelectedLetter(null);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onOpenSearch={() => {
          window.scrollTo({ top: 0, behavior: "smooth" });
          setTimeout(() => {
            const input = document.querySelector('input[type="text"]');
            if (input) input.focus();
          }, 100);
        }}
      />

      <Suspense fallback={null}>
      {/* MODAL: DETAIL FICHE */}
      {selectedMedia && (
        <ErrorBoundary
          modal
          onReset={() => setSelectedMedia(null)}
          resetLabel="Fermer la fiche"
        >
            <DetailModal
              media={selectedMedia}
              onClose={() => setSelectedMedia(null)}
              onPlay={handleStartPlay}
              isFavorite={isItemFavorite(selectedMedia)}
              onToggleFavorite={toggleFavorite}
            />
        </ErrorBoundary>
      )}

      {/* MODAL / MINI-PLAYER: LECTEUR VIDEO */}
      {activePlayer && (
        <ErrorBoundary
          modal
          onReset={() => {
            setActivePlayer(null);
            setHistory(storage.getHistory());
          }}
          resetLabel="Fermer le lecteur"
        >
          <PlayerModal
            media={activePlayer.media}
            initialSeason={activePlayer.season}
            initialEpisode={activePlayer.episode}
            initialLanguage={activePlayer.language || "vf"}
            onClose={() => {
              setActivePlayer(null);
              setHistory(storage.getHistory());
            }}
          />
        </ErrorBoundary>
      )}

      {/* MODAL: PARAMÈTRES */}
      {settingsOpen && (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          onOpenDmca={() => {
            setSettingsOpen(false);
            setDmcaOpen(true);
          }}
          onDataCleared={() => {
            setFavorites(storage.getWatchlist());
            setHistory(storage.getHistory());
          }}
        />
      )}

      {/* MODAL: DONS & SOUTIEN */}
      {donateOpen && (
        <DonateModal onClose={() => setDonateOpen(false)} />
      )}

      {/* MODAL: MENTIONS LÉGALES & DMCA */}
      {dmcaOpen && (
        <DmcaModal onClose={() => setDmcaOpen(false)} />
      )}

      {/* MODAL: CONNEXION GOOGLE & CLOUD ORACLE */}
      {authOpen && (
        <AuthModal
          isOpen={authOpen}
          onClose={() => setAuthOpen(false)}
          onAuthSuccess={(u) => {
            setCurrentUser(u);
            setFavorites(storage.getWatchlist());
            setHistory(storage.getHistory());
          }}
        />
      )}
      </Suspense>
    </div>
  );
}
