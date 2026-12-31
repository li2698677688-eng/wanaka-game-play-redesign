import { AUTHOR_GAMES, GAME_DATA, I18N, PLAYLIST, RELATED_TABS } from "./data.js";

const root = document.getElementById("player-shell-root");
const gameArea = document.getElementById("gameArea");
const gameViewport = document.getElementById("gameViewport");
const gameCoverFallback = document.getElementById("gameCoverFallback");
const gameIframe = document.getElementById("gameIframe");
const gameLoadingVeil = document.getElementById("gameLoadingVeil");
const gamePauseVeil = document.getElementById("gamePauseVeil");
const rdPlayPauseBtn = document.getElementById("rdPlayPauseBtn");
const rdPlayPauseIcon = document.getElementById("rdPlayPauseIcon");
const captureFlash = document.getElementById("captureFlash");
const recordingIndicator = document.getElementById("recordingIndicator");
const recordingTimer = document.getElementById("recordingTimer");

const wpCardsGrid = document.getElementById("wpCardsGrid");
const rdGamesGrid = document.getElementById("rdGamesGrid");
const dialogGamesGrid = document.getElementById("dialogGamesGrid");

const rdAppArtworkImg = document.getElementById("rdAppArtworkImg");
const rdGameTitle = document.getElementById("rdGameTitle");
const rdCreatorName = document.getElementById("rdCreatorName");
const railAuthorName = document.getElementById("railAuthorName");
const rdGenreTag = document.getElementById("rdGenreTag");
const rdScoreNum = document.getElementById("rdScoreNum");
const rdDescLead = document.getElementById("rdDescLead");
const rdDescBodyText = document.getElementById("rdDescBodyText");
const rdDescMoreBtn = document.getElementById("rdDescMoreBtn");
const rdExpandHandle = document.getElementById("rdExpandHandle");

const overlayScrim = document.getElementById("overlayScrim");
const volumePopover = document.getElementById("volumePopover");
const volumeMuteBtn = document.getElementById("volumeMuteBtn");
const volumePopoverIcon = document.getElementById("volumePopoverIcon");
const volumeSlider = document.getElementById("volumeSlider");
const volumePct = document.getElementById("volumePct");

const sharePopover = document.getElementById("sharePopover");
const shareLinkText = document.getElementById("shareLinkText");
const moreMenu = document.getElementById("moreMenu");
const langMenuTrigger = document.getElementById("langMenuTrigger");
const langSubmenu = document.getElementById("langSubmenu");

const drawerBackdrop = document.getElementById("drawerBackdrop");
const playDrawer = document.getElementById("playDrawer");
const drawerTitle = document.getElementById("drawerTitle");
const drawerBody = document.getElementById("drawerBody");
const drawerCloseBtn = document.getElementById("drawerCloseBtn");

const moreGamesDialog = document.getElementById("moreGamesDialog");
const downloadDialog = document.getElementById("downloadDialog");
const historyDialog = document.getElementById("historyDialog");
const reportDialog = document.getElementById("reportDialog");
const reportForm = document.getElementById("reportForm");
const reportTextarea = document.getElementById("reportTextarea");

const wkToast = document.getElementById("wkToast");
const wkToastIcon = document.getElementById("wkToastIcon");
const wkToastText = document.getElementById("wkToastText");

const params = new URLSearchParams(window.location.search);
const initialLayout = params.get("mode") === "current" ? "current" : "redesign";
const initialLang = params.get("lang") === "zh" ? "zh" : "en";

const state = {
  layout: initialLayout, // "redesign" | "current"
  lang: initialLang, // "en" | "zh"
  gameIndex: 0,
  sidebarCollapsed: false,
  likedByGame: {},
  likeCountByGame: Object.fromEntries(PLAYLIST.map((g) => [g.id, g.likeCount])),
  shareCountByGame: Object.fromEntries(PLAYLIST.map((g) => [g.id, g.shareCount])),
  descExpanded: false,
  wpTab: "recommended",
  rdTab: "popular",
  dialogTab: "recommended",
  tabOffsets: { popular: 0, recommended: 0, similar: 0 },
  volume: 80,
  muted: false,
  paused: false,
  recording: false,
  recordSeconds: 0,
  recordInterval: null,
  activePopover: null, // "volume" | "share" | "more" | null
  activeTrigger: null,
  activeDrawer: null, // "author" | "details" | "versions" | null
  toastTimer: null,
  veilTimer: null,
};

function currentGame() {
  return PLAYLIST[state.gameIndex] || PLAYLIST[0];
}

function t(key) {
  return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
}

/* =====================================================================
   TOAST ANNOUNCEMENTS
   ===================================================================== */
function showToast(message, kind = "success", duration = 2000) {
  wkToastText.textContent = message;
  wkToastIcon.textContent = kind === "info" ? "P" : "✓";
  wkToast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    wkToast.hidden = true;
  }, duration);
}

/* =====================================================================
   PERSISTENT LIVE GAME IFRAME + POSTMESSAGE BRIDGE
   ===================================================================== */
let bridgeInitialized = false;

function hideGameLoadingVeil() {
  gameLoadingVeil.classList.add("is-hidden");
  clearTimeout(state.veilTimer);
  state.veilTimer = setTimeout(() => {
    gameLoadingVeil.hidden = true;
  }, 360);
}

function showGameLoadingVeil() {
  clearTimeout(state.veilTimer);
  gameLoadingVeil.hidden = false;
  gameLoadingVeil.classList.remove("is-hidden");
}

function loadGameIntoIframe(game) {
  const iframeUrl = new URL(
    `${GAME_DATA.sandboxOrigin}/games/${game.id}/${game.exportId}/index.html`
  );
  iframeUrl.searchParams.set("parentOrigin", window.location.origin);
  iframeUrl.searchParams.set("gameId", game.id);
  if (game.versionId) {
    iframeUrl.searchParams.set("gameVersionId", game.versionId);
  }
  showGameLoadingVeil();
  gameCoverFallback.src = game.cover;
  gameCoverFallback.alt = `${game.title[state.lang]} cover`;
  gameIframe.title = game.title[state.lang];
  gameIframe.src = iframeUrl.toString();
  state.veilTimer = setTimeout(hideGameLoadingVeil, 4500);
}

function mountLiveGame() {
  if (!bridgeInitialized) {
    bridgeInitialized = true;
    gameIframe.addEventListener("load", () => {
      try {
        gameIframe.contentWindow?.postMessage(
          { command: "wanakaPreviewReadyRequest" },
          GAME_DATA.sandboxOrigin
        );
        syncIframeVolume();
      } catch {
        // Ignore cross-origin postMessage restrictions if any
      }
      setTimeout(hideGameLoadingVeil, 900);
    });

    window.addEventListener("message", (event) => {
      if (event.origin !== GAME_DATA.sandboxOrigin) return;
      const data = event.data;
      if (!data || typeof data !== "object") return;

      // Complete Wanaka native platform bridge handshake so the live game boots cleanly
      if (
        data.type === "WANAKA_BRIDGE_HELLO" &&
        typeof data.version === "number" &&
        typeof data.sessionId === "string"
      ) {
        const accepted = data.version >= 0 && data.version <= 9;
        const ack = {
          type: "WANAKA_BRIDGE_ACK",
          version: data.version,
          sessionId: data.sessionId,
          minVersion: 0,
          maxVersion: Math.max(0, Math.min(9, Math.max(2, data.version))),
          accepted,
        };
        try {
          gameIframe.contentWindow?.postMessage(ack, GAME_DATA.sandboxOrigin);
          syncIframeVolume();
        } catch {
          // No-op
        }
        return;
      }

      if (data.command === "wanakaExportWatermarkHost" && event.ports?.[0]) {
        event.ports[0].postMessage("mounted");
        event.ports[0].close();
      }
      if (
        data.type === "wanaka-runtime-performance-ready" ||
        data.command === "wanakaPreviewReady"
      ) {
        hideGameLoadingVeil();
      }
    });
  }

  loadGameIntoIframe(currentGame());
}

function syncCurrentGameMeta() {
  const game = currentGame();
  const titleText = game.title[state.lang];
  document.title = `${titleText} | Wanaka`;
  rdAppArtworkImg.src = game.cover;
  rdAppArtworkImg.alt = `${titleText} artwork`;
  rdGameTitle.textContent = titleText;
  rdCreatorName.textContent = game.author;
  if (railAuthorName) railAuthorName.textContent = game.author;
  rdGenreTag.textContent = game.genre[state.lang];
  rdScoreNum.textContent = game.score;
  shareLinkText.textContent = game.shareUrl;
  renderDescription();
  syncStatsUI();
}

function switchGame(delta) {
  state.gameIndex = (state.gameIndex + delta + PLAYLIST.length) % PLAYLIST.length;
  state.descExpanded = false;
  setPaused(false);
  closeAllPopovers();
  const game = currentGame();
  syncCurrentGameMeta();
  loadGameIntoIframe(game);
  showToast(`${t("switchedTo")}: ${game.title[state.lang]}`, "success", 1800);
}

function syncIframeVolume() {
  const effective = state.muted || state.paused ? 0 : state.volume / 100;
  try {
    gameIframe.contentWindow?.postMessage(
      { command: "volume", value: effective },
      GAME_DATA.sandboxOrigin
    );
  } catch {
    // No-op
  }
}

function setPaused(paused) {
  state.paused = paused;
  gamePauseVeil.hidden = !paused;
  if (rdPlayPauseBtn && rdPlayPauseIcon) {
    const label = paused ? t("playGame") : t("pauseGame");
    rdPlayPauseBtn.setAttribute("aria-pressed", String(paused));
    rdPlayPauseBtn.setAttribute("aria-label", label);
    rdPlayPauseBtn.setAttribute("title", label);
    rdPlayPauseIcon.src = paused ? "./assets/figma/icon-play.svg" : "./assets/figma/icon-pause.svg";
    rdPlayPauseIcon.width = paused ? 19 : 24;
    rdPlayPauseIcon.height = paused ? 22 : 24;
  }
  syncIframeVolume();
}

/* =====================================================================
   GAME VIEWPORT SIZING (Strict 1920x1080 / 16:9 ratio in ALL modes)
   ===================================================================== */
const GAME_ASPECT_RATIO = 1920 / 1080;

function updateViewportGeometry() {
  const rect = gameArea.getBoundingClientRect();
  const cs = getComputedStyle(gameArea);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const isRedesignOpen = state.layout === "redesign" && !root.classList.contains("fullscreen-mode");
  const reserveNavY = isRedesignOpen ? (rect.width <= 740 ? 136 : 168) : 0;
  const availW = Math.max(0, rect.width - padX);
  const availH = Math.max(0, rect.height - padY - reserveNavY);

  let targetW = availW;
  let targetH = targetW / GAME_ASPECT_RATIO;
  if (targetH > availH) {
    targetH = availH;
    targetW = targetH * GAME_ASPECT_RATIO;
  }

  gameViewport.style.width = `${Math.round(targetW)}px`;
  gameViewport.style.height = `${Math.round(targetH)}px`;
}

const resizeObserver = new ResizeObserver(updateViewportGeometry);
resizeObserver.observe(gameArea);
window.addEventListener("resize", updateViewportGeometry);

/* =====================================================================
   MODE TOGGLE (P KEY) — ZERO GAME RELOAD
   ===================================================================== */
function applyLayout(layout, announce = false) {
  state.layout = layout;
  root.dataset.layout = layout;
  closeAllPopovers();
  closeDrawer();
  updateSidebarCollapsedUI();
  updateViewportGeometry();

  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set("mode", layout);
  window.history.replaceState(null, "", nextUrl);

  if (announce) {
    showToast(
      layout === "redesign" ? t("modeSwitchedRedesign") : t("modeSwitchedCurrent"),
      "info",
      1800
    );
  }
}

function toggleLayoutMode() {
  applyLayout(state.layout === "redesign" ? "current" : "redesign", true);
}

window.addEventListener(
  "keydown",
  (event) => {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || event.target?.isContentEditable) return;

    if (event.code === "KeyP" || event.key === "p" || event.key === "P") {
      event.preventDefault();
      toggleLayoutMode();
      return;
    }

    if (event.key === "Escape") {
      if (!langSubmenu.hidden) {
        event.preventDefault();
        closeLangSubmenu();
        langMenuTrigger.focus();
      } else if (state.activePopover) {
        event.preventDefault();
        const trigger = state.activeTrigger;
        closeAllPopovers();
        trigger?.focus();
      } else if (state.activeDrawer) {
        event.preventDefault();
        closeDrawer();
      } else if (root.classList.contains("fullscreen-mode") && !document.fullscreenElement) {
        event.preventDefault();
        setFullscreen(false);
      }
    }
  },
  true
);

/* =====================================================================
   RENDERING: RELATED GAMES, DESCRIPTION, STATS, LOCALIZATION
   ===================================================================== */
function getOrderedTabItems(tabName) {
  const list = RELATED_TABS[tabName] || RELATED_TABS.popular;
  const offset = state.tabOffsets[tabName] % list.length;
  return [...list.slice(offset), ...list.slice(0, offset)];
}

function renderWpCards() {
  const items = getOrderedTabItems(state.wpTab);
  wpCardsGrid.innerHTML = items
    .map(
      (game) => `
      <a class="wp-card-btn" href="${game.url}" target="_blank" rel="noopener noreferrer">
        <span class="wp-card-thumb">
          <img src="${game.cover}" alt="${game.title[state.lang]}" loading="lazy" />
        </span>
        <b>${game.title[state.lang]}</b>
        <small>${game.category[state.lang]}</small>
      </a>
    `
    )
    .join("");
}

function renderRdCards() {
  const items = getOrderedTabItems(state.rdTab);
  rdGamesGrid.innerHTML = items
    .map(
      (game) => `
      <a class="rd-game-card" href="${game.url}" target="_blank" rel="noopener noreferrer">
        <div class="rd-game-thumb">
          <img src="${game.cover}" alt="${game.title[state.lang]}" loading="lazy" />
        </div>
        <div class="rd-game-info">
          <span class="rd-game-name">${game.title[state.lang]}</span>
          <span class="rd-game-rating">
            <span class="rd-icon-16">
              <img src="./assets/figma/icon-rating-gray.svg" width="15.43" height="15.41" alt="" />
            </span>
            <span>${game.rating} ${t("ratingSuffix")}</span>
          </span>
        </div>
      </a>
    `
    )
    .join("");
}

function renderDialogCards() {
  const items = getOrderedTabItems(state.dialogTab);
  dialogGamesGrid.innerHTML = items
    .map(
      (game) => `
      <a class="wp-card-btn" href="${game.url}" target="_blank" rel="noopener noreferrer">
        <span class="wp-card-thumb">
          <img src="${game.cover}" alt="${game.title[state.lang]}" loading="lazy" />
        </span>
        <b>${game.title[state.lang]}</b>
        <small>${game.category[state.lang]}</small>
      </a>
    `
    )
    .join("");
}

function renderDescription() {
  const desc = currentGame().description[state.lang];
  if (state.descExpanded) {
    rdDescLead.textContent = "";
    rdDescBodyText.textContent = desc.full;
    rdDescMoreBtn.textContent = t("less");
    rdDescMoreBtn.setAttribute("aria-expanded", "true");
  } else {
    rdDescLead.textContent = desc.lead;
    rdDescBodyText.textContent = desc.truncated;
    rdDescMoreBtn.textContent = t("more");
    rdDescMoreBtn.setAttribute("aria-expanded", "false");
  }
}

function syncStatsUI() {
  const game = currentGame();
  const isLiked = Boolean(state.likedByGame[game.id]);
  const likeCount = state.likeCountByGame[game.id] ?? game.likeCount;
  const shareCount = state.shareCountByGame[game.id] ?? game.shareCount;

  document.querySelectorAll("[data-like-count]").forEach((el) => {
    el.textContent = String(likeCount);
  });
  document.querySelectorAll("[data-visits-count]").forEach((el) => {
    el.textContent = game.visitsCompact[state.lang];
  });
  document.querySelectorAll("[data-share-count]").forEach((el) => {
    el.textContent = String(shareCount);
  });
  document.querySelectorAll('[data-action="toggle-like"]').forEach((btn) => {
    btn.setAttribute("aria-pressed", String(isLiked));
  });
  const railLikeIcon = document.querySelector('[data-like-icon="rail"]');
  if (railLikeIcon) {
    railLikeIcon.classList.toggle("play-rail-icon--liked", isLiked);
    railLikeIcon.classList.toggle("play-rail-icon--like", !isLiked);
  }
  const rdLikeIcon = document.getElementById("rdLikeIcon");
  if (rdLikeIcon) {
    rdLikeIcon.src = isLiked
      ? "./assets/figma/icon-like-liked.svg"
      : "./assets/figma/icon-like.svg";
  }
}

function applyLocale(lang) {
  state.lang = lang;
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-action="exit-game"]').forEach((btn) => {
    btn.setAttribute("aria-label", t("exit"));
    if (btn.hasAttribute("title")) btn.setAttribute("title", t("exit"));
  });
  document.querySelectorAll('[data-action="prev-game"]').forEach((btn) => {
    btn.setAttribute("aria-label", t("previousGame"));
    btn.setAttribute("title", t("previousGame"));
  });
  document.querySelectorAll('[data-action="next-game"]').forEach((btn) => {
    btn.setAttribute("aria-label", t("nextGame"));
    btn.setAttribute("title", t("nextGame"));
  });
  document.querySelectorAll('[data-action="restart-game"]').forEach((btn) => {
    btn.setAttribute("aria-label", t("restartGame"));
    btn.setAttribute("title", t("restartGame"));
  });
  if (rdPlayPauseBtn) {
    const label = state.paused ? t("playGame") : t("pauseGame");
    rdPlayPauseBtn.setAttribute("aria-label", label);
    rdPlayPauseBtn.setAttribute("title", label);
  }
  reportTextarea.placeholder = t("reportPlaceholder");
  document.querySelectorAll("#langSubmenu [data-lang]").forEach((btn) => {
    btn.setAttribute("aria-checked", String(btn.dataset.lang === lang));
  });
  syncCurrentGameMeta();
  renderWpCards();
  renderRdCards();
  renderDialogCards();
  if (state.activeDrawer) {
    openDrawer(state.activeDrawer);
  }
}

/* =====================================================================
   SIDEBAR COLLAPSE, VOLUME, FULLSCREEN, RECORDING, SCREENSHOT
   ===================================================================== */
function updateSidebarCollapsedUI() {
  root.dataset.sidebarCollapsed = String(state.sidebarCollapsed);
  rdExpandHandle.hidden = !(state.layout === "redesign" && state.sidebarCollapsed);
  document.querySelectorAll('[data-action="toggle-sidebar"]').forEach((btn) => {
    btn.setAttribute("aria-expanded", String(!state.sidebarCollapsed));
  });
  updateViewportGeometry();
}

function updateVolumeUI() {
  const effective = state.muted ? 0 : state.volume;
  volumeSlider.value = String(effective);
  volumePct.textContent = `${effective}%`;
  volumeMuteBtn.setAttribute("aria-pressed", String(state.muted || effective === 0));
  volumePopoverIcon.classList.toggle("play-rail-icon--muted", state.muted || effective === 0);
  volumePopoverIcon.classList.toggle("play-rail-icon--sound", !(state.muted || effective === 0));
  syncIframeVolume();
}

function setFullscreen(enabled) {
  if (enabled) {
    root.classList.add("fullscreen-mode");
    if (!document.fullscreenElement && root.requestFullscreen) {
      root.requestFullscreen().catch(() => {});
    }
  } else {
    root.classList.remove("fullscreen-mode");
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }
  document.querySelectorAll('[data-action="toggle-fullscreen"]').forEach((btn) => {
    btn.setAttribute("aria-pressed", String(enabled));
  });
  updateViewportGeometry();
}

document.addEventListener("fullscreenchange", () => {
  const active = Boolean(document.fullscreenElement);
  root.classList.toggle("fullscreen-mode", active);
  document.querySelectorAll('[data-action="toggle-fullscreen"]').forEach((btn) => {
    btn.setAttribute("aria-pressed", String(active));
  });
  updateViewportGeometry();
});

function triggerScreenshot() {
  captureFlash.classList.remove("is-flashing");
  void captureFlash.offsetWidth;
  captureFlash.classList.add("is-flashing");
  showToast(t("screenshotToast"));
}

function toggleRecording() {
  state.recording = !state.recording;
  document.querySelectorAll('[data-action="toggle-record"]').forEach((btn) => {
    btn.setAttribute("aria-pressed", String(state.recording));
  });
  if (state.recording) {
    state.recordSeconds = 0;
    recordingTimer.textContent = "00:00";
    recordingIndicator.hidden = false;
    showToast(t("recordingStarted"));
    state.recordInterval = setInterval(() => {
      state.recordSeconds += 1;
      const mins = String(Math.floor(state.recordSeconds / 60)).padStart(2, "0");
      const secs = String(state.recordSeconds % 60).padStart(2, "0");
      recordingTimer.textContent = `${mins}:${secs}`;
      if (state.recordSeconds >= 30) {
        toggleRecording();
      }
    }, 1000);
  } else {
    clearInterval(state.recordInterval);
    state.recordInterval = null;
    recordingIndicator.hidden = true;
    showToast(t("recordingStopped"));
  }
}

/* =====================================================================
   POPOVERS & MENUS (WITH IFRAME-SAFE DISMISS SCRIM + VIEWPORT CLAMP)
   ===================================================================== */
function closeLangSubmenu() {
  langSubmenu.hidden = true;
  langMenuTrigger.setAttribute("aria-expanded", "false");
}

function closeAllPopovers() {
  volumePopover.hidden = true;
  sharePopover.hidden = true;
  moreMenu.hidden = true;
  closeLangSubmenu();
  overlayScrim.hidden = true;
  if (state.activeTrigger) {
    state.activeTrigger.setAttribute("aria-expanded", "false");
  }
  state.activePopover = null;
  state.activeTrigger = null;
}

function positionPopoverNear(popoverEl, triggerEl, preferAbove = false) {
  const tr = triggerEl.getBoundingClientRect();
  popoverEl.style.visibility = "hidden";
  popoverEl.hidden = false;
  const pr = popoverEl.getBoundingClientRect();
  const margin = 10;

  let top = preferAbove ? tr.top - pr.height - margin : tr.bottom + margin;
  if (top + pr.height > window.innerHeight - margin) {
    top = tr.top - pr.height - margin;
  }
  if (top < margin) {
    top = margin;
  }

  let left =
    tr.left < window.innerWidth * 0.5 ? tr.left - 12 : tr.right - pr.width;
  left = Math.max(margin, Math.min(left, window.innerWidth - pr.width - margin));

  popoverEl.style.left = `${Math.round(left)}px`;
  popoverEl.style.top = `${Math.round(top)}px`;
  popoverEl.style.visibility = "";
}

function togglePopover(kind, triggerEl) {
  const alreadyOpen = state.activePopover === kind && state.activeTrigger === triggerEl;
  closeAllPopovers();
  if (alreadyOpen) return;

  state.activePopover = kind;
  state.activeTrigger = triggerEl;
  triggerEl.setAttribute("aria-expanded", "true");
  overlayScrim.hidden = false;

  const preferAbove = triggerEl.getBoundingClientRect().top > window.innerHeight * 0.5;
  if (kind === "volume") {
    positionPopoverNear(volumePopover, triggerEl, preferAbove);
  } else if (kind === "share") {
    positionPopoverNear(sharePopover, triggerEl, preferAbove);
  } else if (kind === "more") {
    positionPopoverNear(moreMenu, triggerEl, preferAbove);
  }
}

function openLangSubmenu() {
  const tr = langMenuTrigger.getBoundingClientRect();
  const mr = moreMenu.getBoundingClientRect();
  langSubmenu.style.visibility = "hidden";
  langSubmenu.hidden = false;
  const sr = langSubmenu.getBoundingClientRect();

  // Align submenu to left of More menu, bottom-aligned per Wanaka spec
  let left = mr.left - sr.width - 8;
  if (left < 10) {
    left = mr.right + 8;
  }
  let top = mr.bottom - sr.height;
  top = Math.max(10, Math.min(top, window.innerHeight - sr.height - 10));

  langSubmenu.style.left = `${Math.round(left)}px`;
  langSubmenu.style.top = `${Math.round(top)}px`;
  langSubmenu.style.visibility = "";
  langMenuTrigger.setAttribute("aria-expanded", "true");
}

/* =====================================================================
   SLIDE-IN DRAWERS (AUTHOR / DETAILS / VERSIONS)
   ===================================================================== */
function closeDrawer() {
  playDrawer.hidden = true;
  drawerBackdrop.hidden = true;
  state.activeDrawer = null;
}

function openDrawer(kind) {
  closeAllPopovers();
  state.activeDrawer = kind;

  if (kind === "author") {
    drawerTitle.textContent = t("authorInfo");
    drawerBody.innerHTML = `
      <div class="drawer-author-head">
        <img src="${GAME_DATA.authorAvatar}" alt="${GAME_DATA.author}" />
        <div>
          <strong>${GAME_DATA.authorHandle}</strong>
        </div>
      </div>
      <div class="drawer-author-list">
        ${AUTHOR_GAMES.map(
          (g) => `
          <a class="drawer-game-row" href="${g.url}" target="_blank" rel="noopener noreferrer">
            <img src="${g.cover}" alt="${g.title[state.lang]}" loading="lazy" />
            <div class="drawer-game-row-meta">
              <b>${g.title[state.lang]}</b>
              <span>${g.category[state.lang]} · ♥ ${g.likes}</span>
            </div>
          </a>
        `
        ).join("")}
      </div>
    `;
  } else if (kind === "details") {
    drawerTitle.textContent = t("gameDetails");
    drawerBody.innerHTML = `
      <div class="drawer-author-head">
        <img src="${GAME_DATA.cover}" alt="${GAME_DATA.title}" style="border-radius:12px" />
        <div>
          <strong>${GAME_DATA.title}</strong>
          <div style="font-size:12px;color:rgba(255,255,255,0.65);margin-top:2px;">
            ${t("maturityLabel")} ${GAME_DATA.maturity[state.lang]}
          </div>
        </div>
      </div>
      <img class="drawer-details-cover" src="${GAME_DATA.cover}" alt="${GAME_DATA.title}" />
      <div class="drawer-details-card">
        <h4>${t("trailer")}</h4>
        <video class="drawer-details-video" src="${GAME_DATA.trailerUrl}" poster="${GAME_DATA.cover}" controls playsinline preload="none"></video>
      </div>
      <div class="drawer-details-card">
        <h4>${t("description")}</h4>
        <p>${GAME_DATA.description[state.lang].full}</p>
      </div>
      <div class="drawer-stats-grid">
        <div class="drawer-stat-box"><b>${GAME_DATA.visitsCompact[state.lang]}</b><span>${t("visits")}</span></div>
        <div class="drawer-stat-box"><b>${GAME_DATA.genre[state.lang]}</b><span>${t("genreLabel")}</span></div>
        <div class="drawer-stat-box"><b>${GAME_DATA.maturity[state.lang]}</b><span>${t("contentMaturity")}</span></div>
        <div class="drawer-stat-box"><b>${GAME_DATA.author}</b><span>${t("developer")}</span></div>
        <div class="drawer-stat-box"><b>${GAME_DATA.createdAt[state.lang]}</b><span>${t("createdLabel")}</span></div>
        <div class="drawer-stat-box"><b>${GAME_DATA.updatedAt[state.lang]}</b><span>${t("updatedLabel")}</span></div>
      </div>
    `;
  } else if (kind === "versions") {
    drawerTitle.textContent = t("versions");
    drawerBody.innerHTML = `
      ${GAME_DATA.versions
        .map(
          (v) => `
        <a class="drawer-version-link" href="${v.url}" target="_blank" rel="noopener noreferrer" ${
            v.current ? 'aria-current="page"' : ""
          }>
          <span>${t("versionPrefix")} ${v.number}</span>
          ${v.current ? '<span style="font-size:12px;color:#c0f000;">Current</span>' : ""}
        </a>
      `
        )
        .join("")}
      <button type="button" class="drawer-version-copy" id="drawerCopyVersionBtn">${t("copyVersionLink")}</button>
    `;
    document.getElementById("drawerCopyVersionBtn")?.addEventListener("click", () => {
      copyText(GAME_DATA.shareUrl);
    });
  }

  drawerBackdrop.hidden = false;
  playDrawer.hidden = false;
  drawerCloseBtn.focus();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(t("copied"));
  } catch {
    showToast(t("copied"));
  }
}

/* =====================================================================
   FALLBACK KEYBOARD NAVIGATION FOR FOCUSGROUP (TOOLBARS + MENUS)
   ===================================================================== */
function installFocusgroupFallbacks() {
  if ("focusGroup" in HTMLElement.prototype) return;

  document.querySelectorAll('[role="toolbar"][focusgroup]').forEach((bar) => {
    const items = [...bar.querySelectorAll("button")];
    if (!items.length) return;
    items.forEach((b, i) => {
      b.tabIndex = i === 0 ? 0 : -1;
    });
    bar.addEventListener("focusin", ({ target }) => {
      if (items.includes(target)) {
        items.forEach((b) => {
          b.tabIndex = b === target ? 0 : -1;
        });
      }
    });
    bar.addEventListener("keydown", (event) => {
      const steps = { ArrowRight: 1, ArrowLeft: -1 };
      const idx = items.indexOf(document.activeElement);
      if (idx < 0) return;
      if (event.key in steps) {
        event.preventDefault();
        items[(idx + steps[event.key] + items.length) % items.length].focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        items[0].focus();
      } else if (event.key === "End") {
        event.preventDefault();
        items[items.length - 1].focus();
      }
    });
  });

  document.querySelectorAll('[focusgroup~="menu"]').forEach((group) => {
    group.setAttribute("role", "menu");
    group.querySelectorAll("button:not([role])").forEach((item) => {
      item.setAttribute("role", "menuitem");
    });
    group.addEventListener("keydown", (event) => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const items = [...group.querySelectorAll("button")];
      const current = items.indexOf(document.activeElement);
      if (current < 0) return;
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
          ? items.length - 1
          : (current + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      items[next].focus();
    });
  });
}

/* =====================================================================
   EVENT BINDINGS
   ===================================================================== */
document.addEventListener("click", (event) => {
  const actionEl = event.target.closest("[data-action]");
  if (actionEl) {
    const action = actionEl.dataset.action;
    switch (action) {
      case "restart-game":
        setPaused(false);
        loadGameIntoIframe(currentGame());
        showToast(t("gameRestarted"), "success", 1600);
        break;
      case "toggle-play-pause":
        setPaused(!state.paused);
        break;
      case "play-game":
        setPaused(false);
        break;
      case "prev-game":
        switchGame(-1);
        break;
      case "next-game":
        switchGame(1);
        break;
      case "toggle-like": {
        const game = currentGame();
        const nextLiked = !state.likedByGame[game.id];
        state.likedByGame[game.id] = nextLiked;
        state.likeCountByGame[game.id] =
          (state.likeCountByGame[game.id] ?? game.likeCount) + (nextLiked ? 1 : -1);
        syncStatsUI();
        break;
      }
      case "toggle-volume":
        togglePopover("volume", actionEl);
        break;
      case "toggle-share":
        togglePopover("share", actionEl);
        break;
      case "toggle-more":
        togglePopover("more", actionEl);
        break;
      case "toggle-fullscreen":
        setFullscreen(!root.classList.contains("fullscreen-mode"));
        break;
      case "toggle-record":
        toggleRecording();
        break;
      case "screenshot":
        triggerScreenshot();
        break;
      case "toggle-sidebar":
        state.sidebarCollapsed = !state.sidebarCollapsed;
        updateSidebarCollapsedUI();
        break;
      case "open-author":
        openDrawer("author");
        break;
      case "open-more-games":
        closeAllPopovers();
        renderDialogCards();
        moreGamesDialog.showModal();
        break;
      case "open-download":
        closeAllPopovers();
        downloadDialog.showModal();
        break;
      case "copy-share-link": {
        const game = currentGame();
        state.shareCountByGame[game.id] = (state.shareCountByGame[game.id] ?? game.shareCount) + 1;
        syncStatsUI();
        copyText(game.shareUrl);
        break;
      }
      case "shuffle-related": {
        const key = state.layout === "redesign" ? state.rdTab : state.wpTab;
        state.tabOffsets[key] = (state.tabOffsets[key] + 2) % (RELATED_TABS[key]?.length || 10);
        actionEl.classList.remove("is-spinning");
        void actionEl.offsetWidth;
        actionEl.classList.add("is-spinning");
        renderWpCards();
        renderRdCards();
        break;
      }
      case "exit-game":
        window.open("https://wanaka.games/", "_blank", "noopener,noreferrer");
        break;
    }
    return;
  }

  const wpTabBtn = event.target.closest("[data-wp-tab]");
  if (wpTabBtn) {
    state.wpTab = wpTabBtn.dataset.wpTab;
    document.querySelectorAll("[data-wp-tab]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.wpTab === state.wpTab));
    });
    renderWpCards();
    return;
  }

  const rdTabBtn = event.target.closest("[data-rd-tab]");
  if (rdTabBtn) {
    state.rdTab = rdTabBtn.dataset.rdTab;
    document.querySelectorAll("[data-rd-tab]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.dataset.rdTab === state.rdTab));
    });
    renderRdCards();
    return;
  }

  const dialogTabBtn = event.target.closest("[data-dialog-tab]");
  if (dialogTabBtn) {
    state.dialogTab = dialogTabBtn.dataset.dialogTab;
    document.querySelectorAll("[data-dialog-tab]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.dialogTab === state.dialogTab));
    });
    renderDialogCards();
    return;
  }

  const shareBtn = event.target.closest("[data-share-channel]");
  if (shareBtn) {
    const game = currentGame();
    state.shareCountByGame[game.id] = (state.shareCountByGame[game.id] ?? game.shareCount) + 1;
    syncStatsUI();
    copyText(game.shareUrl);
    closeAllPopovers();
    return;
  }

  const menuActionBtn = event.target.closest("[data-menu-action]");
  if (menuActionBtn) {
    const act = menuActionBtn.dataset.menuAction;
    closeAllPopovers();
    if (act === "versions") openDrawer("versions");
    else if (act === "details") openDrawer("details");
    else if (act === "history") historyDialog.showModal();
    else if (act === "report") reportDialog.showModal();
    else if (act === "back") window.open("https://wanaka.games/", "_blank", "noopener,noreferrer");
    return;
  }

  const langBtn = event.target.closest("#langSubmenu [data-lang]");
  if (langBtn) {
    applyLocale(langBtn.dataset.lang);
    closeAllPopovers();
    return;
  }

  const closeDlgBtn = event.target.closest("[data-close-dialog]");
  if (closeDlgBtn) {
    closeDlgBtn.closest("dialog")?.close();
  }
});

// Close native dialogs on backdrop click
[moreGamesDialog, downloadDialog, historyDialog, reportDialog].forEach((dlg) => {
  dlg.addEventListener("click", (event) => {
    if (event.target === dlg) dlg.close();
  });
});

reportForm.addEventListener("submit", (event) => {
  event.preventDefault();
  reportTextarea.value = "";
  reportDialog.close();
  showToast(t("reportSent"));
});

rdDescMoreBtn.addEventListener("click", () => {
  state.descExpanded = !state.descExpanded;
  renderDescription();
});

overlayScrim.addEventListener("mousedown", () => {
  closeAllPopovers();
});

drawerBackdrop.addEventListener("click", closeDrawer);
drawerCloseBtn.addEventListener("click", closeDrawer);

let langCloseTimer = null;
function scheduleCloseLangSubmenu() {
  clearTimeout(langCloseTimer);
  langCloseTimer = setTimeout(closeLangSubmenu, 220);
}
function cancelCloseLangSubmenu() {
  clearTimeout(langCloseTimer);
}
langMenuTrigger.addEventListener("pointerenter", () => {
  cancelCloseLangSubmenu();
  openLangSubmenu();
});
langMenuTrigger.addEventListener("mouseenter", () => {
  cancelCloseLangSubmenu();
  openLangSubmenu();
});
langMenuTrigger.addEventListener("pointerleave", scheduleCloseLangSubmenu);
langSubmenu.addEventListener("pointerenter", cancelCloseLangSubmenu);
langSubmenu.addEventListener("pointerleave", scheduleCloseLangSubmenu);
langMenuTrigger.addEventListener("click", (e) => {
  e.stopPropagation();
  cancelCloseLangSubmenu();
  if (langSubmenu.hidden) openLangSubmenu();
  else closeLangSubmenu();
});

volumeSlider.addEventListener("input", () => {
  state.volume = Number(volumeSlider.value);
  state.muted = state.volume === 0;
  updateVolumeUI();
});

volumeMuteBtn.addEventListener("click", () => {
  state.muted = !state.muted;
  if (!state.muted && state.volume === 0) state.volume = 80;
  updateVolumeUI();
});

// Initialize everything cleanly
shareLinkText.textContent = GAME_DATA.shareUrl;
installFocusgroupFallbacks();
applyLocale(state.lang);
updateVolumeUI();
applyLayout(state.layout, false);
mountLiveGame();
setTimeout(() => showToast(t("initialHint"), "info", 2800), 400);
