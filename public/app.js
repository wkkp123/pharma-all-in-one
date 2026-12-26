// 약학 4과목 + 천연물 구조식 올인원 통합 노트

const STORAGE_KEY = "pharma_all_in_one_user_v1";
const NAV_STORAGE_KEY = "pharma_all_in_one_nav_v1";

let scrollSaveTimer = null;

function loadNavState() {
  try {
    const raw = localStorage.getItem(NAV_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return {};
}

function getCurrentScrollKey() {
  if (state.currentView === "drugs") return `drugs:${state.selectedFamilyId || ""}`;
  if (state.currentView === "chemicals") return `chemicals:${state.chemHubMode}:${state.chemHubMode === "np" ? state.selectedNpId : state.selectedChemId}`;
  if (state.currentView === "standalone") return `standalone:${state.standaloneSubtab}`;
  return state.currentView;
}

function getCurrentListScrollKey() {
  if (state.currentView === "chemicals") return `chemicals:${state.chemHubMode}`;
  return state.currentView;
}

function captureCurrentScroll() {
  const key = getCurrentScrollKey();
  const listKey = getCurrentListScrollKey();
  const detail = document.getElementById("family-stream-pane") || document.querySelector(".detail-pane") || document.querySelector(".page-scroll");
  const list = document.querySelector(".list-scroll");
  if (!state.scrollByKey) state.scrollByKey = {};
  if (!state.listScrollByView) state.listScrollByView = {};
  if (detail) {
    state.scrollByKey[key] = { detail: detail.scrollTop };
  }
  if (list) {
    state.listScrollByView[listKey] = list.scrollTop;
  }
}

function saveNavState() {
  try {
    const payload = {
      currentView: state.currentView,
      standaloneSubtab: state.standaloneSubtab,
      selectedFamilyId: state.selectedFamilyId,
      selectedChemId: state.selectedChemId,
      selectedNpId: state.selectedNpId,
      chemHubMode: state.chemHubMode,
      drugFilter: state.drugFilter,
      chkFilter: state.chkFilter,
      chemFilterGroup: state.chemFilterGroup,
      npFilterCat: state.npFilterCat,
      qbankTab: state.qbankTab,
      hideMnemonics: state.hideMnemonics,
      hideAnswers: state.hideAnswers,
      cardScale: state.cardScale,
      scrollByKey: state.scrollByKey || {},
      listScrollByView: state.listScrollByView || {},
    };
    localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(payload));
  } catch (_) {}
}

function attachScrollPersistence() {
  const onScroll = () => {
    captureCurrentScroll();
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(saveNavState, 180);
  };
  const detail = document.getElementById("family-stream-pane") || document.querySelector(".detail-pane") || document.querySelector(".page-scroll");
  const list = document.querySelector(".list-scroll");
  if (detail) detail.addEventListener("scroll", onScroll, { passive: true });
  if (list) list.addEventListener("scroll", onScroll, { passive: true });
}

function restoreListScrollSync(ensureActiveVisible = false) {
  const list = document.querySelector(".list-scroll");
  if (!list) return;
  const listKey = getCurrentListScrollKey();
  const savedList = state.listScrollByView?.[listKey];
  if (typeof savedList === "number") {
    list.scrollTop = savedList;
  }
  if (ensureActiveVisible) {
    const activeBtn = list.querySelector(".family-list-btn.active");
    if (activeBtn) activeBtn.scrollIntoView({ block: "nearest" });
  }
}

function restoreCurrentScroll(ensureActiveVisible = false) {
  restoreListScrollSync(ensureActiveVisible);
  const key = getCurrentScrollKey();
  const saved = state.scrollByKey?.[key];
  const detail = document.getElementById("family-stream-pane") || document.querySelector(".detail-pane") || document.querySelector(".page-scroll");
  if (detail && saved && typeof saved.detail === "number") {
    detail.scrollTop = saved.detail;
  }
}

const state = {
  data: null,
  drugsById: {},
  familiesById: {},
  chemsById: {},
  npById: {},

  currentView: "drugs", // drugs | chemicals | np-quiz | standalone
  standaloneSubtab: "family-only", // family-only | spec-general | qbank
  selectedFamilyId: null,
  selectedChemId: null,
  selectedNpId: null,
  chemHubMode: "core", // core (59) | np (267)

  drugFilter: "main", // main | all | extra
  chkFilter: "all", // all | 1 | 2 | 3 | hl
  drugSearch: "",
  chemFilterGroup: "all",
  npFilterCat: "all",
  chemSearch: "",

  openQuestionPanels: new Set(),
  questionTabByPanel: {},
  expandedSpecCards: new Set(),

  famOnlyFilter: "all",
  famOnlySearch: "",
  famOnlyMask: false,
  specGenSearch: "",
  specGenMask: false,
  qbankTab: "natprod",
  qbankSearch: "",

  hideMnemonics: false,
  hideAnswers: true,
  cardScale: 1,
  activeQuickPeek: null, // { kind: 'drug' | 'chem' | 'np', id }

  user: loadUserState(),
};

let pendingSelection = null; // { cardId, text }

function loadUserState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        checks: parsed.checks || {},
        highlights: parsed.highlights || {},
      };
    }
  } catch (_) {}
  return { checks: {}, highlights: {} };
}

function saveUserState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.user));
  } catch (_) {}
  updateUserCounts();
}

function applyCardScale() {
  const clamped = Math.round(Math.max(0.85, Math.min(1.45, state.cardScale)) * 100) / 100;
  state.cardScale = clamped;
  document.documentElement.style.setProperty("--card-scale", String(clamped));
  const lbl = document.getElementById("btn-font-reset");
  if (lbl) lbl.textContent = `${Math.round(clamped * 100)}%`;
}

function setCardScale(next) {
  state.cardScale = next;
  applyCardScale();
  saveNavState();
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add("hidden"), 2200);
}

function bindKoreanSafeSearch(el, onCommit) {
  if (!el) return;
  let composing = false;
  el.addEventListener("compositionstart", () => { composing = true; });
  el.addEventListener("compositionend", () => {
    composing = false;
    onCommit(el.value);
  });
  el.addEventListener("input", (e) => {
    if (composing || e.isComposing) return;
    onCommit(el.value);
  });
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* Apply saved highlights for a given cardId onto already-escaped plain text */
function renderTextWithHL(cardId, rawText) {
  let html = esc(rawText);
  const list = state.user.highlights[cardId];
  if (!list || !list.length || !html) return html;

  // Sort longer phrases first to avoid partial overlap
  const sorted = [...list].sort((a, b) => b.text.length - a.text.length);
  for (const item of sorted) {
    const target = esc(item.text);
    if (!target || target.length < 1) continue;
    const cls = item.color === "green" ? "hl-green" : item.color === "pink" ? "hl-pink" : "hl-yellow";
    // Replace only outside existing <mark> tags
    html = html.replace(/(<mark[^>]*>[\s\S]*?<\/mark>)|([^<]+)/g, (m, markTag, plain) => {
      if (markTag) return markTag;
      if (!plain || !plain.includes(target)) return plain;
      return plain.split(target).join(`<mark class="user-hl ${cls}" data-hl-text="${target}" title="클릭하면 형광펜 삭제">${target}</mark>`);
    });
  }
  return html;
}

function updateUserCounts() {
  let c1 = 0, c2 = 0, c3 = 0;
  for (const arr of Object.values(state.user.checks)) {
    if (arr.includes(1)) c1++;
    if (arr.includes(2)) c2++;
    if (arr.includes(3)) c3++;
  }
  const hlCount = Object.values(state.user.highlights).filter((arr) => arr && arr.length > 0).length;
  const e1 = document.getElementById("cnt-chk-1");
  const e2 = document.getElementById("cnt-chk-2");
  const e3 = document.getElementById("cnt-chk-3");
  const ehl = document.getElementById("cnt-hl");
  if (e1) e1.textContent = c1;
  if (e2) e2.textContent = c2;
  if (e3) e3.textContent = c3;
  if (ehl) ehl.textContent = hlCount;
}

/* Deduplicate chemical_ids + np_compound_ids for a drug so no duplicate chips appear */
function getUnifiedDrugComponents(drug) {
  const items = [];
  const coveredNpIds = new Set();

  for (const cid of drug.chemical_ids || []) {
    const c = state.chemsById[cid];
    if (!c) continue;
    const npIds = c.np_compound_ids || [];
    for (const nid of npIds) coveredNpIds.add(nid);
    items.push({
      kind: "chem",
      id: c.id,
      label: c.name,
      hasStructure: Boolean((c.structure_images && c.structure_images.length) || npIds.length),
    });
  }

  for (const nid of drug.np_compound_ids || []) {
    if (coveredNpIds.has(nid)) continue;
    const np = state.npById[nid];
    if (!np) continue;
    items.push({
      kind: "np",
      id: np.id,
      label: np.name_ko ? `${np.name} (${np.name_ko})` : np.name,
      hasStructure: Boolean(np.structure_image),
    });
  }
  return items;
}

async function init() {
  const res = await fetch("./data/unified.json");
  const data = await res.json();
  state.data = data;

  for (const f of data.families) state.familiesById[f.id] = f;
  for (const d of data.drugs) state.drugsById[d.id] = d;
  for (const c of data.chemicals) state.chemsById[c.id] = c;
  for (const np of data.np_compounds || []) state.npById[np.id] = np;

  if (data.families.length > 0) state.selectedFamilyId = data.families[0].id;
  if (data.chemicals.length > 0) state.selectedChemId = data.chemicals[0].id;
  if (data.np_compounds && data.np_compounds.length > 0) state.selectedNpId = data.np_compounds[0].id;

  // Restore last viewed tab, card, filters, and scroll position from localStorage
  const nav = loadNavState();
  if (nav.currentView && ["drugs", "chemicals", "np-quiz", "standalone"].includes(nav.currentView)) {
    state.currentView = nav.currentView;
  }
  if (nav.standaloneSubtab && ["family-only", "spec-general", "qbank"].includes(nav.standaloneSubtab)) {
    state.standaloneSubtab = nav.standaloneSubtab;
  }
  if (nav.selectedFamilyId && state.familiesById[nav.selectedFamilyId]) state.selectedFamilyId = nav.selectedFamilyId;
  if (nav.selectedChemId && state.chemsById[nav.selectedChemId]) state.selectedChemId = nav.selectedChemId;
  if (nav.selectedNpId && state.npById[nav.selectedNpId]) state.selectedNpId = nav.selectedNpId;
  if (nav.chemHubMode && ["core", "np"].includes(nav.chemHubMode)) state.chemHubMode = nav.chemHubMode;
  if (nav.drugFilter && ["main", "all", "extra"].includes(nav.drugFilter)) state.drugFilter = nav.drugFilter;
  if (nav.chkFilter) state.chkFilter = nav.chkFilter;
  if (nav.chemFilterGroup) state.chemFilterGroup = nav.chemFilterGroup;
  if (nav.npFilterCat) state.npFilterCat = nav.npFilterCat;
  if (nav.qbankTab) state.qbankTab = nav.qbankTab;
  if (typeof nav.hideMnemonics === "boolean") state.hideMnemonics = nav.hideMnemonics;
  if (typeof nav.hideAnswers === "boolean") state.hideAnswers = nav.hideAnswers;
  if (typeof nav.cardScale === "number" && nav.cardScale >= 0.85 && nav.cardScale <= 1.5) {
    state.cardScale = nav.cardScale;
  }
  state.scrollByKey = nav.scrollByKey || {};
  state.listScrollByView = nav.listScrollByView || {};
  applyCardScale();

  // Sync top controls UI with restored state
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === state.currentView));
  document.querySelectorAll("[data-chk-filter]").forEach((b) => b.classList.toggle("active", b.dataset.chkFilter === state.chkFilter));
  document.getElementById("toggle-hide-mnemonics").checked = state.hideMnemonics;
  document.getElementById("toggle-hide-answers").checked = state.hideAnswers;

  window.addEventListener("beforeunload", () => {
    captureCurrentScroll();
    saveNavState();
  });

  const s = data.stats;
  document.getElementById("badge-drugs").textContent = s.total_drugs;
  document.getElementById("badge-chems").textContent = `${s.total_chemicals}+${s.total_np_compounds || 0}`;

  updateUserCounts();
  bindGlobalControls();
  render();
  requestAnimationFrame(() => restoreCurrentScroll(true));
}

function bindGlobalControls() {
  // Top 4-tab nav
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  // Check & Highlighter filters (works on BOTH 'drugs' AND 'chemicals' views!)
  document.querySelectorAll("[data-chk-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.chkFilter = btn.dataset.chkFilter;
      document.querySelectorAll("[data-chk-filter]").forEach((b) =>
        b.classList.toggle("active", b.dataset.chkFilter === state.chkFilter)
      );
      if (state.currentView !== "drugs" && state.currentView !== "chemicals" && state.currentView !== "standalone") {
        switchView("drugs");
      } else {
        render();
      }
    });
  });

  // Card-only font scale controls (leaves topbar slim!)
  document.getElementById("btn-font-dec").addEventListener("click", () => setCardScale(state.cardScale - 0.1));
  document.getElementById("btn-font-inc").addEventListener("click", () => setCardScale(state.cardScale + 0.1));
  document.getElementById("btn-font-reset").addEventListener("click", () => setCardScale(1));

  // Study toggles
  document.getElementById("toggle-hide-mnemonics").addEventListener("change", (e) => {
    state.hideMnemonics = e.target.checked;
    render();
  });

  document.getElementById("toggle-hide-answers").addEventListener("change", (e) => {
    state.hideAnswers = e.target.checked;
    render();
  });

  // Backup & Restore JSON
  document.getElementById("btn-export-user").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state.user, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pharma-note-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast("체크·형광펜 데이터를 백업했습니다.");
  });

  const importInput = document.getElementById("input-import-user");
  document.getElementById("btn-import-user").addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      state.user = {
        checks: parsed.checks || {},
        highlights: parsed.highlights || {},
      };
      saveUserState();
      render();
      showToast("백업 파일을 복원했습니다!");
    } catch {
      showToast("올바른 JSON 백업 파일이 아닙니다.");
    }
    importInput.value = "";
  });

  // Global search
  const searchInput = document.getElementById("global-search");
  const clearBtn = document.getElementById("clear-search");
  const dropdown = document.getElementById("search-results");

  searchInput.addEventListener("input", () => {
    const q = searchInput.value.trim();
    clearBtn.classList.toggle("hidden", !q);
    state.activeSearchQuery = q;
    if (!q) {
      dropdown.classList.add("hidden");
      applySearchHighlights(document.getElementById("view-container"), getActiveSearchQuery());
      return;
    }
    renderGlobalSearch(q, dropdown);
    applySearchHighlights(document.getElementById("view-container"), getActiveSearchQuery());
  });

  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    state.activeSearchQuery = "";
    clearBtn.classList.add("hidden");
    dropdown.classList.add("hidden");
    applySearchHighlights(document.getElementById("view-container"), getActiveSearchQuery());
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-box")) dropdown.classList.add("hidden");
    // Click on saved highlight mark to remove directly (same as kp-pharm-master-note)
    const mark = e.target.closest("mark.user-hl");
    if (mark) {
      const cardEl = mark.closest("[data-hl-card]");
      const sel = window.getSelection();
      if (cardEl && (!sel || sel.isCollapsed)) {
        const cardId = cardEl.dataset.hlCard;
        const hlText = mark.dataset.hlText || mark.textContent;
        const arr = state.user.highlights[cardId] || [];
        state.user.highlights[cardId] = arr.filter((x) => x.text !== hlText);
        if (state.user.highlights[cardId].length === 0) delete state.user.highlights[cardId];
        saveUserState();
        rerenderKeepingScroll();
        showToast("형광펜을 삭제했습니다.");
      }
    }
  });

  // Hide highlighter toolbar on mousedown outside (NOT on click, which fires right after drag mouseup!)
  document.addEventListener("mousedown", (e) => {
    if (!e.target.closest("#hl-toolbar")) hideHighlightToolbar();
  });

  // Floating highlighter toolbar (triggers right after drag finishes)
  document.addEventListener("mouseup", (e) => {
    if (e.target.closest("#hl-toolbar")) return;
    setTimeout(handleTextSelectionForHighlighter, 10);
  });
  document.addEventListener("touchend", () => {
    setTimeout(handleTextSelectionForHighlighter, 40);
  });
  document.querySelectorAll("[data-hl-color]").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    btn.addEventListener("click", () => applyHighlight(btn.dataset.hlColor));
  });
  const eraseBtn = document.getElementById("btn-hl-erase");
  eraseBtn.addEventListener("mousedown", (e) => e.preventDefault());
  eraseBtn.addEventListener("click", eraseHighlight);

  // Modal & Quick-Peek close + Highlighter keyboard shortcuts (1: 노랑, 2: 초록, 3: 분홍)
  const modal = document.getElementById("image-modal");
  document.getElementById("modal-close").addEventListener("click", () => modal.classList.add("hidden"));
  modal.querySelector(".modal-backdrop").addEventListener("click", () => modal.classList.add("hidden"));
  document.getElementById("qp-close-btn").addEventListener("click", closeQuickPeek);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeQuickPeek();
      modal.classList.add("hidden");
      hideHighlightToolbar();
      return;
    }
    const tb = document.getElementById("hl-toolbar");
    if (pendingSelection && !tb.classList.contains("hidden")) {
      if (e.key === "1") { e.preventDefault(); applyHighlight("yellow"); }
      else if (e.key === "2") { e.preventDefault(); applyHighlight("green"); }
      else if (e.key === "3") { e.preventDefault(); applyHighlight("pink"); }
    }
  });
}

/* ===========================
   TEXT HIGHLIGHTER ENGINE
   =========================== */
function handleTextSelectionForHighlighter() {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) {
    hideHighlightToolbar();
    return;
  }
  const text = sel.toString().trim();
  if (!text || text.length > 160) {
    hideHighlightToolbar();
    return;
  }
  const anchorNode = sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
  const focusNode = sel.focusNode?.nodeType === 3 ? sel.focusNode.parentElement : sel.focusNode;
  const cardEl = anchorNode?.closest("[data-hl-card]") || focusNode?.closest("[data-hl-card]");
  if (!cardEl) {
    hideHighlightToolbar();
    return;
  }
  const range = sel.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) {
    hideHighlightToolbar();
    return;
  }
  pendingSelection = { cardId: cardEl.dataset.hlCard, text };

  const tb = document.getElementById("hl-toolbar");
  tb.style.left = `${Math.max(12, Math.min(window.innerWidth - 240, rect.left + rect.width / 2 - 110))}px`;
  tb.style.top = `${Math.max(10, rect.top - 44)}px`;
  tb.classList.remove("hidden");
}

function hideHighlightToolbar() {
  document.getElementById("hl-toolbar").classList.add("hidden");
  pendingSelection = null;
}

function applyHighlight(color) {
  if (!pendingSelection) return;
  const { cardId, text } = pendingSelection;
  const arr = state.user.highlights[cardId] || [];
  // Split multi-line drags into clean per-line segments so highlights always match even across DOM elements
  const segments = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 1);
  let next = [...arr];
  for (const seg of segments) {
    next = next.filter((x) => x.text !== seg);
    next.push({ text: seg, color });
  }
  state.user.highlights[cardId] = next;
  saveUserState();
  window.getSelection()?.removeAllRanges();
  hideHighlightToolbar();
  rerenderKeepingScroll();
  showToast("형광펜 저장됨");
}

function eraseHighlight() {
  if (!pendingSelection) return;
  const { cardId, text } = pendingSelection;
  const segments = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const arr = state.user.highlights[cardId] || [];
  state.user.highlights[cardId] = arr.filter(
    (x) => !segments.some((seg) => x.text.includes(seg) || seg.includes(x.text))
  );
  if (state.user.highlights[cardId].length === 0) delete state.user.highlights[cardId];
  saveUserState();
  window.getSelection()?.removeAllRanges();
  hideHighlightToolbar();
  rerenderKeepingScroll();
  showToast("형광펜 지움");
}

function rerenderKeepingScroll() {
  const pane = document.getElementById("family-stream-pane") || document.querySelector(".detail-pane");
  const saved = pane ? pane.scrollTop : 0;
  const qpBody = document.getElementById("qp-body");
  const savedQpScroll = qpBody ? qpBody.scrollTop : 0;

  render();

  const newPane = document.getElementById("family-stream-pane") || document.querySelector(".detail-pane");
  if (newPane) newPane.scrollTop = saved;

  // Also refresh open Quick-Peek popup so highlights & checks update live inside popup!
  if (state.activeQuickPeek && !document.getElementById("quick-peek").classList.contains("hidden")) {
    const { kind, id } = state.activeQuickPeek;
    if (kind === "chem") openQuickPeekChem(id);
    else if (kind === "np") openQuickPeekNP(id);
    else if (kind === "drug") openQuickPeekDrug(id);
    const newQpBody = document.getElementById("qp-body");
    if (newQpBody) newQpBody.scrollTop = savedQpScroll;
  }
}

function openImageModal(src) {
  document.getElementById("modal-img").src = src;
  document.getElementById("image-modal").classList.remove("hidden");
}

function closeQuickPeek() {
  state.activeQuickPeek = null;
  document.getElementById("quick-peek").classList.add("hidden");
}

function switchView(viewName) {
  captureCurrentScroll();
  state.currentView = viewName;
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === viewName));
  saveNavState();
  render();
  requestAnimationFrame(restoreCurrentScroll);
}

function jumpToFamily(familyId, scrollToDrugId = null) {
  const fam = state.familiesById[familyId];
  if (!fam) return;
  state.selectedFamilyId = familyId;
  if (!fam.in_main && state.drugFilter === "main") state.drugFilter = "all";
  if (state.chkFilter !== "all") {
    state.chkFilter = "all";
    document.querySelectorAll("[data-chk-filter]").forEach((b) =>
      b.classList.toggle("active", b.dataset.chkFilter === "all")
    );
  }
  switchView("drugs");
  if (scrollToDrugId) requestAnimationFrame(() => scrollToDrugCard(scrollToDrugId));
}

function jumpToDrug(drugId) {
  const d = state.drugsById[drugId];
  if (!d) return;
  if (!d.in_main && state.drugFilter === "main") state.drugFilter = "all";
  jumpToFamily(d.family_id, d.id);
}

function scrollToDrugCard(drugId) {
  const el = document.getElementById(`card-${drugId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  el.classList.add("highlight-pulse");
  setTimeout(() => el.classList.remove("highlight-pulse"), 1300);
}

function jumpToChemical(chemId) {
  state.chemHubMode = "core";
  state.selectedChemId = chemId;
  state.chemFilterGroup = "all";
  switchView("chemicals");
}

function jumpToNP(npId) {
  state.chemHubMode = "np";
  state.selectedNpId = npId;
  state.npFilterCat = "all";
  switchView("chemicals");
}

/* ===========================
   UNIFIED QUICK-PEEK POPUP
   =========================== */
function openQuickPeekChem(chemId) {
  const chem = state.chemsById[chemId];
  if (!chem) return;
  state.activeQuickPeek = { kind: "chem", id: chem.id };
  const linkedNp = (chem.np_compound_ids || []).map((id) => state.npById[id]).find(Boolean) || null;
  const structImg = (chem.structure_images && chem.structure_images[0]) || (linkedNp && linkedNp.structure_image) || "";
  const hl = (txt) => renderTextWithHL(chem.id, txt);
  const checks = state.user.checks[chem.id] || [];

  const qp = document.getElementById("quick-peek");
  const badge = document.getElementById("qp-badge");
  const title = document.getElementById("qp-title");
  const sub = document.getElementById("qp-sub");
  const jumpBtn = document.getElementById("qp-jump-btn");
  const body = document.getElementById("qp-body");

  badge.textContent = "⚗️ 성분 · 구조식 팝업";
  badge.className = "qp-badge";
  title.textContent = linkedNp && linkedNp.name_ko ? `${chem.name} (${linkedNp.name_ko})` : chem.name;
  sub.textContent = [chem.class_raw || chem.class_group, linkedNp?.skeleton].filter(Boolean).join(" · ");
  jumpBtn.onclick = () => {
    closeQuickPeek();
    jumpToChemical(chem.id);
  };

  body.dataset.hlCard = chem.id;
  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <span style="font-size:11px;color:#64748b;">드래그해서 형광펜 표시 가능</span>
      <div class="card-check-group">
        <button class="card-chk-btn ${checks.includes(1) ? "on-1" : ""}" data-chk-item="${esc(chem.id)}" data-chk-slot="1">1</button>
        <button class="card-chk-btn ${checks.includes(2) ? "on-2" : ""}" data-chk-item="${esc(chem.id)}" data-chk-slot="2">2</button>
        <button class="card-chk-btn ${checks.includes(3) ? "on-3" : ""}" data-chk-item="${esc(chem.id)}" data-chk-slot="3">3</button>
      </div>
    </div>
    ${
      structImg
        ? `<div class="np-struct-box">
            <button type="button" class="np-rotate-btn" data-rotate-img>🔄 180°</button>
            <img src="${esc(structImg)}" alt="${esc(chem.name)} 구조식" data-zoom-img="${esc(structImg)}" />
          </div>`
        : ""
    }

    <div class="qp-section">
      <div class="qp-section-title">🌿 함유 생약 (${chem.drug_ids.length})</div>
      <div class="chip-list">
        ${chem.drug_ids
          .map((did) => {
            const d = state.drugsById[did];
            return d ? `<button class="link-chip drug-chip" data-peek-drug="${esc(d.id)}">🌿 ${esc(d.name_ko)} (${esc(d.family_name_ko)})</button>` : "";
          })
          .join("")}
      </div>
    </div>

    <div class="qp-section">
      <table class="spec-table">
        ${linkedNp?.pathway ? `<tr><td class="spec-cat-cell">생합성</td><td class="spec-val-cell">${hl(linkedNp.pathway)}</td></tr>` : ""}
        ${chem.test_method ? `<tr><td class="spec-cat-cell">확인시험</td><td class="spec-val-cell">${hl(chem.test_method)}</td></tr>` : ""}
        ${chem.action ? `<tr><td class="spec-cat-cell">약리작용</td><td class="spec-val-cell">${hl(chem.action)}</td></tr>` : ""}
        ${linkedNp?.activity && linkedNp.activity !== chem.action ? `<tr><td class="spec-cat-cell">천연물특징</td><td class="spec-val-cell">${hl(linkedNp.activity)}</td></tr>` : ""}
      </table>
    </div>

    ${
      linkedNp && linkedNp.pdf_images && linkedNp.pdf_images.length
        ? `<div class="qp-section">
            <div class="qp-section-title">📄 강의자료 PDF 원본 구조식</div>
            <div class="np-pdf-thumbs">
              ${linkedNp.pdf_images
                .map(
                  (pi) => `
                <div class="np-pdf-thumb" data-zoom-img="${esc(pi.image)}">
                  <img src="${esc(pi.image)}" alt="PDF 구조식" loading="lazy" />
                  <div class="np-pdf-cap">${esc(pi.chapter_title)} p.${esc(pi.page)}</div>
                </div>`
                )
                .join("")}
            </div>
          </div>`
        : ""
    }
  `;

  qp.classList.remove("hidden");
  bindQuickPeekBody(body);
}

function openQuickPeekNP(npId) {
  const np = state.npById[npId];
  if (!np) return;
  state.activeQuickPeek = { kind: "np", id: np.id };
  const hl = (txt) => renderTextWithHL(np.id, txt);
  const checks = state.user.checks[np.id] || [];

  const qp = document.getElementById("quick-peek");
  const badge = document.getElementById("qp-badge");
  const title = document.getElementById("qp-title");
  const sub = document.getElementById("qp-sub");
  const jumpBtn = document.getElementById("qp-jump-btn");
  const body = document.getElementById("qp-body");

  badge.textContent = `🖼️ 천연물 구조식 · ${np.category}`;
  badge.className = "qp-badge";
  title.textContent = np.name_ko ? `${np.name} (${np.name_ko})` : np.name;
  sub.textContent = [np.subcategory, np.skeleton].filter(Boolean).join(" · ");
  jumpBtn.onclick = () => {
    closeQuickPeek();
    jumpToNP(np.id);
  };

  body.dataset.hlCard = np.id;
  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <span style="font-size:11px;color:#64748b;">드래그해서 형광펜 표시 가능</span>
      <div class="card-check-group">
        <button class="card-chk-btn ${checks.includes(1) ? "on-1" : ""}" data-chk-item="${esc(np.id)}" data-chk-slot="1">1</button>
        <button class="card-chk-btn ${checks.includes(2) ? "on-2" : ""}" data-chk-item="${esc(np.id)}" data-chk-slot="2">2</button>
        <button class="card-chk-btn ${checks.includes(3) ? "on-3" : ""}" data-chk-item="${esc(np.id)}" data-chk-slot="3">3</button>
      </div>
    </div>
    ${
      np.structure_image
        ? `<div class="np-struct-box">
            <button type="button" class="np-rotate-btn" data-rotate-img>🔄 180°</button>
            <img src="${esc(np.structure_image)}" alt="${esc(np.name)} 구조식" data-zoom-img="${esc(np.structure_image)}" />
          </div>`
        : ""
    }

    ${
      np.linked_drug_ids.length
        ? `<div class="qp-section">
            <div class="qp-section-title">🌿 연결된 생약 (${np.linked_drug_ids.length})</div>
            <div class="chip-list">
              ${np.linked_drug_ids
                .map((did) => {
                  const d = state.drugsById[did];
                  return d ? `<button class="link-chip drug-chip" data-peek-drug="${esc(d.id)}">🌿 ${esc(d.name_ko)} (${esc(d.family_name_ko)})</button>` : "";
                })
                .join("")}
            </div>
          </div>`
        : ""
    }

    <div class="qp-section">
      <table class="spec-table">
        ${np.pathway ? `<tr><td class="spec-cat-cell">생합성</td><td class="spec-val-cell">${hl(np.pathway)}</td></tr>` : ""}
        ${np.source ? `<tr><td class="spec-cat-cell">기원생약</td><td class="spec-val-cell">${hl(np.source)}</td></tr>` : ""}
        ${np.activity ? `<tr><td class="spec-cat-cell">약리작용</td><td class="spec-val-cell">${hl(np.activity)}</td></tr>` : ""}
        ${np.test ? `<tr><td class="spec-cat-cell">확인시험</td><td class="spec-val-cell">${hl(np.test)}</td></tr>` : ""}
      </table>
    </div>

    ${
      np.pdf_images && np.pdf_images.length
        ? `<div class="qp-section">
            <div class="qp-section-title">📄 강의자료 PDF 원본 구조식</div>
            <div class="np-pdf-thumbs">
              ${np.pdf_images
                .map(
                  (pi) => `
                <div class="np-pdf-thumb" data-zoom-img="${esc(pi.image)}">
                  <img src="${esc(pi.image)}" alt="PDF 구조식" loading="lazy" />
                  <div class="np-pdf-cap">${esc(pi.chapter_title)} p.${esc(pi.page)}</div>
                </div>`
                )
                .join("")}
            </div>
          </div>`
        : ""
    }
  `;

  qp.classList.remove("hidden");
  bindQuickPeekBody(body);
}

function openQuickPeekDrug(drugId) {
  const drug = state.drugsById[drugId];
  if (!drug) return;
  state.activeQuickPeek = { kind: "drug", id: drug.id };
  const hl = (txt) => renderTextWithHL(drug.id, txt);
  const checks = state.user.checks[drug.id] || [];

  const qp = document.getElementById("quick-peek");
  const badge = document.getElementById("qp-badge");
  const title = document.getElementById("qp-title");
  const sub = document.getElementById("qp-sub");
  const jumpBtn = document.getElementById("qp-jump-btn");
  const body = document.getElementById("qp-body");
  const blurCls = state.hideMnemonics ? "blurred" : "";
  const comps = getUnifiedDrugComponents(drug);

  badge.textContent = `🌿 생약 · ${drug.family_name_ko}`;
  badge.className = "qp-badge drug";
  title.textContent = drug.name_ko;
  sub.textContent = drug.latin_name || "";
  jumpBtn.onclick = () => {
    closeQuickPeek();
    jumpToDrug(drug.id);
  };

  body.dataset.hlCard = drug.id;
  const qpBotanyMeta = [drug.origin_plant_ko, drug.medicinal_part_ko].filter(Boolean);
  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:6px;flex-wrap:wrap;">
      ${qpBotanyMeta.length ? `<span class="botany-origin-pill">🌱 ${hl(drug.origin_plant_ko || "")}${drug.medicinal_part_ko ? ` <span class="botany-part-sep">·</span> <span class="botany-part-text">${hl(drug.medicinal_part_ko)}</span>` : ""}</span>` : `<span style="font-size:11px;color:#64748b;">드래그해서 형광펜 표시 가능</span>`}
      <div class="card-check-group">
        <button class="card-chk-btn ${checks.includes(1) ? "on-1" : ""}" data-chk-item="${esc(drug.id)}" data-chk-slot="1">1</button>
        <button class="card-chk-btn ${checks.includes(2) ? "on-2" : ""}" data-chk-item="${esc(drug.id)}" data-chk-slot="2">2</button>
        <button class="card-chk-btn ${checks.includes(3) ? "on-3" : ""}" data-chk-item="${esc(drug.id)}" data-chk-slot="3">3</button>
      </div>
    </div>
    <div class="mnemonic-hero">
      <div class="mnemonic-grid" style="grid-template-columns:1fr;">
        <div class="mnemonic-box">
          <div class="mnemonic-target">🌿 식물학 · <strong>${hl(drug.family_name_ko)}</strong> ${drug.family_name_latin ? `<span class="mnemonic-target-en">(${hl(drug.family_name_latin)})</span>` : ""}</div>
          <div class="mnemonic-text ${blurCls}" data-reveal>${hl(drug.main_mnemonics.botany || "—")}</div>
        </div>
        <div class="mnemonic-box">
          <div class="mnemonic-target">💊 생약학 · <strong>${hl(drug.name_ko)}</strong> ${drug.latin_name ? `<span class="mnemonic-target-en">(${hl(drug.latin_name)})</span>` : ""}</div>
          <div class="mnemonic-text ${blurCls}" data-reveal>${hl(drug.main_mnemonics.pharmacognosy || "—")}</div>
        </div>
      </div>
    </div>

    ${
      drug.origin_plants.length
        ? `<div class="qp-section">
            <div class="qp-section-title">🌱 기원식물</div>
            ${drug.origin_plants.map((o) => `<div class="origin-inline">${hl(o.plant_name)}<span>${hl(o.detail)}</span></div>`).join("")}
          </div>`
        : ""
    }

    ${
      comps.length
        ? `<div class="qp-section">
            <div class="qp-section-title">⚗️ 성분 · 구조식 (${comps.length})</div>
            <div class="chip-list">
              ${comps
                .map((c) =>
                  c.kind === "chem"
                    ? `<button class="link-chip" data-peek-chem="${esc(c.id)}">⚗️ ${esc(c.label)}${c.hasStructure ? `<span class="chip-tag">구조식</span>` : ""}</button>`
                    : `<button class="link-chip" data-peek-np="${esc(c.id)}">🖼️ ${esc(c.label)}</button>`
                )
                .join("")}
            </div>
          </div>`
        : ""
    }

    ${renderSpecTableHTML(drug, drug.id, true)}
  `;

  qp.classList.remove("hidden");
  bindQuickPeekBody(body);
}

function bindQuickPeekBody(body) {
  body.querySelectorAll("[data-chk-item]").forEach((btn) => {
    btn.addEventListener("click", () => toggleItemCheck(btn.dataset.chkItem, Number(btn.dataset.chkSlot)));
  });
  body.querySelectorAll("[data-peek-drug]").forEach((btn) => {
    btn.addEventListener("click", () => openQuickPeekDrug(btn.dataset.peekDrug));
  });
  body.querySelectorAll("[data-peek-chem]").forEach((btn) => {
    btn.addEventListener("click", () => openQuickPeekChem(btn.dataset.peekChem));
  });
  body.querySelectorAll("[data-peek-np]").forEach((btn) => {
    btn.addEventListener("click", () => openQuickPeekNP(btn.dataset.peekNp));
  });
  body.querySelectorAll("[data-rotate-img]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const img = btn.closest(".np-struct-box")?.querySelector("img");
      if (img) img.classList.toggle("rotated");
    });
  });
  body.querySelectorAll("[data-zoom-img]").forEach((el) => {
    el.addEventListener("click", () => openImageModal(el.dataset.zoomImg));
  });
  body.querySelectorAll("[data-reveal]").forEach((el) => {
    el.addEventListener("click", () => el.classList.toggle("revealed"));
  });
}

function toggleItemCheck(itemId, slot) {
  const arr = state.user.checks[itemId] || [];
  if (arr.includes(slot)) {
    state.user.checks[itemId] = arr.filter((x) => x !== slot);
    if (state.user.checks[itemId].length === 0) delete state.user.checks[itemId];
  } else {
    state.user.checks[itemId] = [...arr, slot];
  }
  saveUserState();
  rerenderKeepingScroll();
}

function itemMatchesUserFilter(itemId) {
  if (state.chkFilter === "all") return true;
  if (state.chkFilter === "hl") {
    const hls = state.user.highlights[itemId];
    return Boolean(hls && hls.length > 0);
  }
  const slot = Number(state.chkFilter);
  const arr = state.user.checks[itemId] || [];
  return arr.includes(slot);
}

/* ===========================
   GLOBAL SEARCH
   =========================== */
function renderGlobalSearch(query, dropdown) {
  const ql = query.toLowerCase();
  const matchedDrugs = state.data.drugs
    .filter((d) =>
      [d.name_ko, ...d.aliases, d.latin_name, d.family_name_ko, d.origin_plant_ko, d.medicinal_part_ko, d.main_mnemonics.botany, d.main_mnemonics.pharmacognosy, ...d.origin_plants.map((o) => o.plant_name)]
        .join(" ")
        .toLowerCase()
        .includes(ql)
    )
    .slice(0, 7);

  const matchedNPs = (state.data.np_compounds || [])
    .filter((np) => `${np.name} ${np.name_ko} ${np.category} ${np.skeleton} ${np.source}`.toLowerCase().includes(ql))
    .slice(0, 6);

  const matchedChems = state.data.chemicals
    .filter((c) => `${c.name} ${c.class_raw} ${c.drugs_raw}`.toLowerCase().includes(ql))
    .slice(0, 4);

  if (!matchedDrugs.length && !matchedNPs.length && !matchedChems.length) {
    dropdown.innerHTML = `<div class="search-result-item"><div class="search-result-sub">검색 결과가 없습니다.</div></div>`;
    dropdown.classList.remove("hidden");
    return;
  }

  let html = "";
  if (matchedDrugs.length) {
    html += `<div class="search-group-title">🌿 생약 (${matchedDrugs.length})</div>`;
    for (const d of matchedDrugs) {
      html += `<div class="search-result-item" data-search-drug="${esc(d.id)}"><div class="search-result-title">${esc(d.name_ko)} <span style="color:#64748b;font-weight:400">${esc(d.latin_name)}</span></div><div class="search-result-sub">${esc(d.family_name_ko)} · ${esc(d.main_mnemonics.pharmacognosy || d.main_mnemonics.botany || "")}</div></div>`;
    }
  }
  if (matchedNPs.length) {
    html += `<div class="search-group-title">🖼️ 천연물 구조식 (${matchedNPs.length})</div>`;
    for (const np of matchedNPs) {
      html += `<div class="search-result-item" data-search-np="${esc(np.id)}"><div class="search-result-title">${esc(np.name)} ${np.name_ko ? `(${esc(np.name_ko)})` : ""}</div><div class="search-result-sub">${esc(np.category)} · ${esc(np.skeleton)}</div></div>`;
    }
  }
  if (matchedChems.length) {
    html += `<div class="search-group-title">⚗️ 핵심 화학성분 (${matchedChems.length})</div>`;
    for (const c of matchedChems) {
      html += `<div class="search-result-item" data-search-chem="${esc(c.id)}"><div class="search-result-title">${esc(c.name)}</div><div class="search-result-sub">${esc(c.class_group)} · ${esc(c.drugs_raw)}</div></div>`;
    }
  }

  dropdown.innerHTML = html;
  dropdown.classList.remove("hidden");

  dropdown.querySelectorAll("[data-search-drug]").forEach((el) => {
    el.addEventListener("click", () => {
      state.activeSearchQuery = query;
      dropdown.classList.add("hidden");
      jumpToDrug(el.dataset.searchDrug);
    });
  });
  dropdown.querySelectorAll("[data-search-np]").forEach((el) => {
    el.addEventListener("click", () => {
      state.activeSearchQuery = query;
      dropdown.classList.add("hidden");
      openQuickPeekNP(el.dataset.searchNp);
      const modal = document.getElementById("quick-peek-modal") || document.getElementById("peek-modal");
      if (modal) applySearchHighlights(modal, query);
    });
  });
  dropdown.querySelectorAll("[data-search-chem]").forEach((el) => {
    el.addEventListener("click", () => {
      state.activeSearchQuery = query;
      dropdown.classList.add("hidden");
      openQuickPeekChem(el.dataset.searchChem);
      const modal = document.getElementById("quick-peek-modal") || document.getElementById("peek-modal");
      if (modal) applySearchHighlights(modal, query);
    });
  });
}

function getActiveSearchQuery() {
  const parts = [];
  if (state.activeSearchQuery) parts.push(state.activeSearchQuery);
  if (state.currentView === "drugs" && state.drugSearch) parts.push(state.drugSearch);
  if (state.currentView === "chemicals" && state.chemSearch) parts.push(state.chemSearch);
  if (state.currentView === "standalone") {
    if (state.famOnlySearch) parts.push(state.famOnlySearch);
    if (state.specGenSearch) parts.push(state.specGenSearch);
    if (state.qbankSearch) parts.push(state.qbankSearch);
  }
  return parts.join(" ").trim();
}

function applySearchHighlights(rootEl, query) {
  if (!rootEl) return;
  rootEl.querySelectorAll("mark.search-hit").forEach((m) => {
    const parent = m.parentNode;
    if (!parent) return;
    while (m.firstChild) parent.insertBefore(m.firstChild, m);
    parent.removeChild(m);
    parent.normalize();
  });

  const q = (query || "").trim();
  if (!q) return;

  const tokens = Array.from(new Set(q.split(/\s+/).filter(Boolean)))
    .sort((a, b) => b.length - a.length);
  if (!tokens.length) return;

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");

  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const p = node.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (p.closest("script, style, textarea, input, select, option, button, svg, mark.search-hit, .list-pane")) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const textNodes = [];
  let n;
  while ((n = walker.nextNode())) textNodes.push(n);

  for (const node of textNodes) {
    const val = node.nodeValue;
    regex.lastIndex = 0;
    if (!regex.test(val)) continue;
    regex.lastIndex = 0;

    const frag = document.createDocumentFragment();
    let lastIdx = 0;
    let match;
    while ((match = regex.exec(val)) !== null) {
      if (match.index > lastIdx) {
        frag.appendChild(document.createTextNode(val.slice(lastIdx, match.index)));
      }
      const mark = document.createElement("mark");
      mark.className = "search-hit";
      mark.textContent = match[0];
      frag.appendChild(mark);
      lastIdx = match.index + match[0].length;
      if (match[0].length === 0) break;
    }
    if (lastIdx < val.length) {
      frag.appendChild(document.createTextNode(val.slice(lastIdx)));
    }
    if (node.parentNode) {
      node.parentNode.replaceChild(frag, node);
    }
  }
}

function render() {
  const container = document.getElementById("view-container");
  if (!state.data) return;

  // Preserve left list scroll position before DOM replacement so it NEVER jumps back to #1!
  const prevList = document.querySelector(".list-scroll");
  if (prevList) {
    if (!state.listScrollByView) state.listScrollByView = {};
    state.listScrollByView[getCurrentListScrollKey()] = prevList.scrollTop;
  }

  if (state.currentView === "drugs") {
    renderDrugsView(container);
  } else if (state.currentView === "chemicals") {
    renderChemicalsView(container);
  } else if (state.currentView === "np-quiz") {
    container.innerHTML = `<div class="np-iframe-wrap"><iframe class="np-iframe" src="./np-app/index.html" title="천연물 구조식 퀴즈"></iframe></div>`;
  } else if (state.currentView === "standalone") {
    renderStandaloneView(container);
  }

  applySearchHighlights(container, getActiveSearchQuery());

  // Restore left list scroll synchronously right after DOM update (zero flicker!)
  restoreListScrollSync(false);
  attachScrollPersistence();
  saveNavState();
}

/* ===========================
   VIEW 1: 과 · 생약 통합 도감
   =========================== */
function drugMatchesUserFilter(drug) {
  if (state.chkFilter === "all") return true;
  if (state.chkFilter === "hl") {
    const hls = state.user.highlights[drug.id];
    return Boolean(hls && hls.length > 0);
  }
  const slot = Number(state.chkFilter);
  const arr = state.user.checks[drug.id] || [];
  return arr.includes(slot);
}

function renderDrugsView(container) {
  const fSearch = state.drugSearch.trim().toLowerCase();

  const filteredFamilies = state.data.families
    .map((fam) => {
      const famDrugs = fam.drug_ids
        .map((id) => state.drugsById[id])
        .filter((d) => {
          if (!d) return false;
          if (state.drugFilter === "main" && !d.in_main) return false;
          if (state.drugFilter === "extra" && d.in_main) return false;
          if (!drugMatchesUserFilter(d)) return false;
          if (fSearch) {
            const hay = [
              fam.name_ko, fam.name_latin, fam.family_mnemonic,
              d.name_ko, ...d.aliases, d.latin_name, d.origin_plant_ko, d.medicinal_part_ko,
              d.main_mnemonics.botany, d.main_mnemonics.pharmacognosy,
              ...d.origin_plants.map((o) => o.plant_name),
            ].join(" ").toLowerCase();
            return hay.includes(fSearch);
          }
          return true;
        });
      return { fam, famDrugs };
    })
    .filter(({ famDrugs }) => famDrugs.length > 0);

  let activeEntry = filteredFamilies.find((x) => x.fam.id === state.selectedFamilyId);
  if (!activeEntry && filteredFamilies.length > 0) {
    activeEntry = filteredFamilies[0];
    state.selectedFamilyId = activeEntry.fam.id;
  }

  container.innerHTML = `
    <div class="split-view">
      <div class="list-pane">
        <div class="list-controls">
          <input type="text" id="drug-list-search" class="list-filter-input" placeholder="과명 · 생약명 필터..." value="${esc(state.drugSearch)}" />
          <div class="pill-tabs">
            <button class="pill-btn ${state.drugFilter === "main" ? "active" : ""}" data-df="main">메인 기준표</button>
            <button class="pill-btn ${state.drugFilter === "all" ? "active" : ""}" data-df="all">전체</button>
            <button class="pill-btn ${state.drugFilter === "extra" ? "active" : ""}" data-df="extra">추가</button>
          </div>
        </div>
        <div class="list-scroll">
          ${filteredFamilies
            .map(({ fam, famDrugs }) => {
              const isActive = activeEntry && fam.id === activeEntry.fam.id;
              return `
                <button class="family-list-btn ${isActive ? "active" : ""}" data-select-fam="${esc(fam.id)}">
                  <div class="family-title-wrap">
                    <div class="family-title">${fam.in_main && fam.order < 58 ? `${Math.floor(fam.order)}. ` : ""}${esc(fam.name_ko)}</div>
                    ${fam.name_latin ? `<div class="family-latin">${esc(fam.name_latin)}</div>` : ""}
                  </div>
                  <span class="family-count">${famDrugs.length}</span>
                </button>`;
            })
            .join("")}
        </div>
      </div>

      <div class="detail-pane" id="family-stream-pane">
        <div class="stream-inner">
          ${activeEntry ? renderFamilyStreamHTML(activeEntry.fam, activeEntry.famDrugs) : `<div class="empty-hint">조건에 맞는 생약이 없습니다.</div>`}
        </div>
      </div>
    </div>
  `;

  const searchEl = document.getElementById("drug-list-search");
  bindKoreanSafeSearch(searchEl, (val) => {
    state.drugSearch = val;
    render();
    const el = document.getElementById("drug-list-search");
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  });

  container.querySelectorAll("[data-df]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.drugFilter = btn.dataset.df;
      render();
    });
  });

  container.querySelectorAll("[data-select-fam]").forEach((btn) => {
    btn.addEventListener("click", () => {
      captureCurrentScroll();
      state.selectedFamilyId = btn.dataset.selectFam;
      render();
      requestAnimationFrame(restoreCurrentScroll);
    });
  });

  container.querySelectorAll("[data-scroll-drug]").forEach((btn) => {
    btn.addEventListener("click", () => scrollToDrugCard(btn.dataset.scrollDrug));
  });

  bindDetailInteractions(container);
}

function renderFamilyStreamHTML(fam, famDrugs) {
  const blurCls = state.hideMnemonics ? "blurred" : "";
  return `
    <div class="family-hero-banner">
      <h2 class="family-hero-title">
        ${fam.in_main && fam.order < 58 ? `${Math.floor(fam.order)}. ` : ""}${esc(fam.name_ko)}
        ${fam.name_latin ? `<span class="family-hero-latin">(${esc(fam.name_latin)})</span>` : ""}
      </h2>
      ${fam.family_mnemonic ? `<div class="family-hero-mn">🏷️ 과명 암기법: <span class="mnemonic-text ${blurCls}" data-reveal>${esc(fam.family_mnemonic)}</span></div>` : ""}
      <div class="drug-anchor-bar">
        ${famDrugs.map((d) => `<button class="anchor-pill" data-scroll-drug="${esc(d.id)}">${esc(d.name_ko)}</button>`).join("")}
      </div>
    </div>
    ${famDrugs.map((drug) => renderDrugCardHTML(drug)).join("")}
  `;
}

function renderSpecTableHTML(drug, cardIdForHL = null, showAll = false) {
  const rows = [];
  for (const t of drug.spec_id_tests || []) {
    rows.push({ cat: "확인시험", body: t.method, mn: t.mnemonic });
  }
  for (const s of drug.spec_details || []) {
    rows.push({ cat: s.category, body: s.content, mn: s.extra_mnemonic });
  }
  if (!rows.length) return "";

  const isExpanded = showAll || state.expandedSpecCards.has(drug.id) || rows.length <= 3;
  const visible = isExpanded ? rows : rows.slice(0, 3);
  const blurCls = state.hideMnemonics ? "blurred" : "";

  const textFn = (txt) => (cardIdForHL ? renderTextWithHL(cardIdForHL, txt) : esc(txt));

  return `
    <table class="spec-table">
      ${visible
        .map(
          (r) => `
        <tr>
          <td class="spec-cat-cell">${esc(r.cat)}</td>
          <td class="spec-val-cell">
            ${textFn(r.body)}
            ${r.mn ? `<div class="spec-mn-inline">💡 <span class="${blurCls}" data-reveal>${textFn(r.mn)}</span></div>` : ""}
          </td>
        </tr>`
        )
        .join("")}
    </table>
    ${
      !showAll && rows.length > 3
        ? `<button class="spec-more-btn" data-toggle-spec="${esc(drug.id)}">${isExpanded ? "생규 접기 ▴" : `+ 생규 항목 ${rows.length - 3}개 더보기 ▾`}</button>`
        : ""
    }
  `;
}

function renderDrugCardHTML(drug) {
  const blurCls = state.hideMnemonics ? "blurred" : "";
  const aliasesExtra = drug.aliases.filter((a) => a !== drug.canonical_name);
  const comps = getUnifiedDrugComponents(drug);
  const checks = state.user.checks[drug.id] || [];
  const hl = (txt) => renderTextWithHL(drug.id, txt);

  const qPharm = drug.related_questions.pharmacognosy;
  const qBot = drug.related_questions.botany;
  const qNat = drug.related_questions.natprod;
  const qAll = [...qPharm, ...qBot, ...qNat];

  const panelKey = `drug_${drug.id}`;
  const isQOpen = state.openQuestionPanels.has(panelKey);
  const activeQTab = state.questionTabByPanel[panelKey] || "all";

  let activeQIds = qAll;
  if (activeQTab === "pharmacognosy") activeQIds = qPharm;
  if (activeQTab === "botany") activeQIds = qBot;
  if (activeQTab === "natprod") activeQIds = qNat;

  const hasSpec = (drug.spec_id_tests && drug.spec_id_tests.length) || (drug.spec_details && drug.spec_details.length);

  return `
    <article class="drug-stream-card" id="card-${esc(drug.id)}" data-hl-card="${esc(drug.id)}">
      <div class="drug-card-header">
        <div class="detail-title-row">
          <h3 class="drug-card-title">${hl(drug.name_ko)}</h3>
          ${drug.latin_name ? `<span class="detail-latin">${hl(drug.latin_name)}</span>` : ""}
          ${
            drug.origin_plant_ko || drug.medicinal_part_ko
              ? `<span class="botany-origin-pill" title="기원식물 · 약용부위">🌱 ${hl(drug.origin_plant_ko || "")}${drug.medicinal_part_ko ? ` <span class="botany-part-sep">·</span> <span class="botany-part-text">${hl(drug.medicinal_part_ko)}</span>` : ""}</span>`
              : ""
          }
          ${aliasesExtra.length ? `<span class="alias-inline">· ${hl(aliasesExtra.join(", "))}</span>` : ""}
        </div>

        <div class="card-check-group" title="체크 1(중요) · 2(헷갈림) · 3(직전암기)">
          <button class="card-chk-btn ${checks.includes(1) ? "on-1" : ""}" data-chk-drug="${esc(drug.id)}" data-chk-slot="1">1</button>
          <button class="card-chk-btn ${checks.includes(2) ? "on-2" : ""}" data-chk-drug="${esc(drug.id)}" data-chk-slot="2">2</button>
          <button class="card-chk-btn ${checks.includes(3) ? "on-3" : ""}" data-chk-drug="${esc(drug.id)}" data-chk-slot="3">3</button>
        </div>
      </div>

      <!-- 1층: 최우선 메인 암기법 -->
      <div class="mnemonic-hero">
        <div class="mnemonic-grid">
          <div class="mnemonic-box">
            <div class="mnemonic-target">
              🌿 식물학 · <strong>${hl(drug.family_name_ko)}</strong>
              ${drug.family_name_latin ? `<span class="mnemonic-target-en">(${hl(drug.family_name_latin)})</span>` : ""}
            </div>
            <div class="mnemonic-text ${blurCls}" data-reveal>${hl(drug.main_mnemonics.botany || "—")}</div>
          </div>
          <div class="mnemonic-box">
            <div class="mnemonic-target">
              💊 생약학 · <strong>${hl(drug.name_ko)}</strong>
              ${drug.latin_name ? `<span class="mnemonic-target-en">(${hl(drug.latin_name)})</span>` : ""}
            </div>
            <div class="mnemonic-text ${blurCls}" data-reveal>${hl(drug.main_mnemonics.pharmacognosy || "—")}</div>
          </div>
        </div>
      </div>

      <!-- 2층: 기원식물 -->
      ${
        drug.origin_plants.length
          ? `<div class="compact-row">
              <div class="compact-row-label">기원식물</div>
              <div class="compact-row-body">
                ${drug.origin_plants.map((o) => `<div class="origin-inline">🌱 ${hl(o.plant_name)}<span>${hl(o.detail)}</span></div>`).join("")}
              </div>
            </div>`
          : ""
      }

      <!-- 3층: 중복 제거된 통합 성분·구조식 칩 (클릭 시 우측 팝업) -->
      ${
        comps.length
          ? `<div class="compact-row">
              <div class="compact-row-label">성분·구조식</div>
              <div class="compact-row-body">
                <div class="chip-list">
                  ${comps
                    .map((c) =>
                      c.kind === "chem"
                        ? `<button class="link-chip" data-jump-chem="${esc(c.id)}">⚗️ ${esc(c.label)}${c.hasStructure ? `<span class="chip-tag">구조식</span>` : ""}</button>`
                        : `<button class="link-chip" data-jump-np="${esc(c.id)}">🖼️ ${esc(c.label)}</button>`
                    )
                    .join("")}
                </div>
              </div>
            </div>`
          : ""
      }

      <!-- 4층: 생약규격학 1개 요약 표 -->
      ${
        hasSpec
          ? `<div class="compact-row">
              <div class="compact-row-label">생약규격학</div>
              <div class="compact-row-body">${renderSpecTableHTML(drug, drug.id, false)}</div>
            </div>`
          : ""
      }

      <!-- 5층: 조용한 접이식 기출 바 -->
      ${
        qAll.length > 0
          ? `<div class="q-collapse-wrap">
              <button class="q-collapse-trigger" data-toggle-qpanel="${esc(panelKey)}">
                <span>📝 연관 기출문제 ${qAll.length}문항 ${isQOpen ? "접기 ▴" : "꺼내보기 ▾"}</span>
                <span class="q-collapse-counts">생약 ${qPharm.length} · 식물 ${qBot.length} · 천연물 ${qNat.length}</span>
              </button>
              ${
                isQOpen
                  ? `<div class="q-collapse-body">
                      <div class="q-tabs">
                        <button class="q-tab-btn ${activeQTab === "all" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="all">전체 (${qAll.length})</button>
                        <button class="q-tab-btn ${activeQTab === "pharmacognosy" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="pharmacognosy">생약학 (${qPharm.length})</button>
                        <button class="q-tab-btn ${activeQTab === "botany" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="botany">약용식물학 (${qBot.length})</button>
                        <button class="q-tab-btn ${activeQTab === "natprod" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="natprod">천연물화학 (${qNat.length})</button>
                      </div>
                      ${activeQIds.map((qid) => renderQuestionCardHTML(state.data.questions[qid])).join("")}
                    </div>`
                  : ""
              }
            </div>`
          : ""
      }
    </article>
  `;
}

/* ===========================
   VIEW 2: 성분 · 구조식 허브
   =========================== */
function renderChemicalsView(container) {
  const cSearch = state.chemSearch.trim().toLowerCase();
  const isNP = state.chemHubMode === "np";

  if (isNP) {
    const allNPs = state.data.np_compounds || [];
    const cats = ["all", ...Array.from(new Set(allNPs.map((x) => x.category).filter(Boolean)))];
    const filtered = allNPs.filter((np) => {
      if (state.npFilterCat !== "all" && np.category !== state.npFilterCat) return false;
      if (!itemMatchesUserFilter(np.id)) return false;
      if (cSearch) return `${np.name} ${np.name_ko} ${np.category} ${np.skeleton} ${np.source} ${np.activity}`.toLowerCase().includes(cSearch);
      return true;
    });
    const selected = filtered.find((x) => x.id === state.selectedNpId) || filtered[0];

    container.innerHTML = `
      <div class="split-view">
        <div class="list-pane">
          <div class="list-controls">
            <div class="pill-tabs">
              <button class="pill-btn" data-chmode="core">생약 핵심 (${state.data.chemicals.length})</button>
              <button class="pill-btn active" data-chmode="np">구조식 전체 (${allNPs.length})</button>
            </div>
            <input type="text" id="chem-list-search" class="list-filter-input" placeholder="성분 · 골격 · 기원 검색..." value="${esc(state.chemSearch)}" />
            <div class="pill-tabs">
              ${cats.map((g) => `<button class="pill-btn ${state.npFilterCat === g ? "active" : ""}" data-npcat="${esc(g)}">${g === "all" ? "전체" : esc(g)}</button>`).join("")}
            </div>
          </div>
          <div class="list-scroll">
            ${filtered
              .map(
                (np) => `
              <button class="family-list-btn ${selected && np.id === selected.id ? "active" : ""}" data-np-id="${esc(np.id)}">
                <div class="family-title-wrap">
                  <div class="family-title">${esc(np.name)}</div>
                  <div class="family-latin">${esc(np.name_ko || np.category)}</div>
                </div>
                ${np.linked_drug_ids.length ? `<span class="family-count">${np.linked_drug_ids.length}</span>` : ""}
              </button>`
              )
              .join("")}
          </div>
        </div>
        <div class="detail-pane">
          ${selected ? renderNPDetailHTML(selected) : `<div class="empty-hint">성분을 선택해 주세요.</div>`}
        </div>
      </div>
    `;

    bindChemHubCommon(container);
    container.querySelectorAll("[data-npcat]").forEach((btn) => btn.addEventListener("click", () => { state.npFilterCat = btn.dataset.npcat; render(); }));
    container.querySelectorAll("[data-np-id]").forEach((btn) => btn.addEventListener("click", () => { state.selectedNpId = btn.dataset.npId; render(); }));
    bindDetailInteractions(container);
    return;
  }

  const groups = ["all", ...Array.from(new Set(state.data.chemicals.map((c) => c.class_group)))];
  const filtered = state.data.chemicals.filter((c) => {
    if (state.chemFilterGroup !== "all" && c.class_group !== state.chemFilterGroup) return false;
    if (!itemMatchesUserFilter(c.id)) return false;
    if (cSearch) return `${c.name} ${c.class_raw} ${c.drugs_raw} ${c.action}`.toLowerCase().includes(cSearch);
    return true;
  });
  const selected = filtered.find((x) => x.id === state.selectedChemId) || filtered[0];

  container.innerHTML = `
    <div class="split-view">
      <div class="list-pane">
        <div class="list-controls">
          <div class="pill-tabs">
            <button class="pill-btn active" data-chmode="core">생약 핵심 (${state.data.chemicals.length})</button>
            <button class="pill-btn" data-chmode="np">구조식 전체 (${(state.data.np_compounds || []).length})</button>
          </div>
          <input type="text" id="chem-list-search" class="list-filter-input" placeholder="성분 · 계열 · 생약 검색..." value="${esc(state.chemSearch)}" />
          <div class="pill-tabs">
            ${groups.map((g) => `<button class="pill-btn ${state.chemFilterGroup === g ? "active" : ""}" data-cg="${esc(g)}">${g === "all" ? "전체" : esc(g)}</button>`).join("")}
          </div>
        </div>
        <div class="list-scroll">
          ${filtered
            .map(
              (c) => `
            <button class="family-list-btn ${selected && c.id === selected.id ? "active" : ""}" data-chem-id="${esc(c.id)}">
              <div class="family-title-wrap">
                <div class="family-title">${esc(c.name)}</div>
                <div class="family-latin">${esc(c.class_group)}</div>
              </div>
              <span class="family-count">${c.drug_ids.length}</span>
            </button>`
            )
            .join("")}
        </div>
      </div>
      <div class="detail-pane">
        ${selected ? renderChemicalDetailHTML(selected) : `<div class="empty-hint">성분을 선택해 주세요.</div>`}
      </div>
    </div>
  `;

  bindChemHubCommon(container);
  container.querySelectorAll("[data-cg]").forEach((btn) => btn.addEventListener("click", () => { state.chemFilterGroup = btn.dataset.cg; render(); }));
  container.querySelectorAll("[data-chem-id]").forEach((btn) => btn.addEventListener("click", () => { state.selectedChemId = btn.dataset.chemId; render(); }));
  bindDetailInteractions(container);
}

function bindChemHubCommon(container) {
  container.querySelectorAll("[data-chmode]").forEach((btn) => {
    btn.addEventListener("click", () => { state.chemHubMode = btn.dataset.chmode; render(); });
  });
  const searchEl = document.getElementById("chem-list-search");
  bindKoreanSafeSearch(searchEl, (val) => {
    state.chemSearch = val;
    render();
    const el = document.getElementById("chem-list-search");
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  });
}

function renderChemicalDetailHTML(chem) {
  const linkedNp = (chem.np_compound_ids || []).map((id) => state.npById[id]).find(Boolean) || null;
  const structImg = (chem.structure_images && chem.structure_images[0]) || (linkedNp && linkedNp.structure_image) || "";
  const checks = state.user.checks[chem.id] || [];
  const hl = (txt) => renderTextWithHL(chem.id, txt);
  const qPharm = chem.related_questions.pharmacognosy;
  const qBot = chem.related_questions.botany;
  const qNat = chem.related_questions.natprod;
  const qAll = [...qNat, ...qPharm, ...qBot];
  const panelKey = `chem_${chem.id}`;
  const isQOpen = state.openQuestionPanels.has(panelKey);
  const activeQTab = state.questionTabByPanel[panelKey] || "all";
  const activeQIds = activeQTab === "pharmacognosy" ? qPharm : activeQTab === "botany" ? qBot : activeQTab === "natprod" ? qNat : qAll;

  return `
    <div class="section-card" data-hl-card="${esc(chem.id)}">
      <div class="drug-card-header" style="margin-bottom:6px;">
        <h2 class="family-hero-title">${hl(chem.name)}</h2>
        <div class="card-check-group" title="체크 1(중요) · 2(헷갈림) · 3(직전암기)">
          <button class="card-chk-btn ${checks.includes(1) ? "on-1" : ""}" data-chk-drug="${esc(chem.id)}" data-chk-slot="1">1</button>
          <button class="card-chk-btn ${checks.includes(2) ? "on-2" : ""}" data-chk-drug="${esc(chem.id)}" data-chk-slot="2">2</button>
          <button class="card-chk-btn ${checks.includes(3) ? "on-3" : ""}" data-chk-drug="${esc(chem.id)}" data-chk-slot="3">3</button>
        </div>
      </div>
      <div style="font-size:12.5px;color:#64748b;margin-bottom:12px;">${hl(chem.class_raw || chem.class_group)}${linkedNp?.skeleton ? ` · 골격: ${hl(linkedNp.skeleton)}` : ""}</div>

      ${structImg ? `<div class="np-struct-box"><button type="button" class="np-rotate-btn" data-rotate-img>🔄 180°</button><img src="${esc(structImg)}" alt="${esc(chem.name)}" data-zoom-img="${esc(structImg)}" /></div>` : ""}

      <div class="compact-row">
        <div class="compact-row-label">함유 생약</div>
        <div class="compact-row-body">
          <div class="chip-list">
            ${chem.drug_ids.map((did) => { const d = state.drugsById[did]; return d ? `<button class="link-chip drug-chip" data-jump-drug="${esc(d.id)}">🌿 ${esc(d.name_ko)} (${esc(d.family_name_ko)})</button>` : ""; }).join("")}
          </div>
        </div>
      </div>

      <div class="compact-row">
        <div class="compact-row-label">핵심 정리</div>
        <div class="compact-row-body">
          <table class="spec-table">
            ${linkedNp?.pathway ? `<tr><td class="spec-cat-cell">생합성</td><td class="spec-val-cell">${renderTextWithHL(chem.id, linkedNp.pathway)}</td></tr>` : ""}
            ${chem.test_method ? `<tr><td class="spec-cat-cell">확인시험</td><td class="spec-val-cell">${renderTextWithHL(chem.id, chem.test_method)}</td></tr>` : ""}
            ${chem.action ? `<tr><td class="spec-cat-cell">약리작용</td><td class="spec-val-cell">${renderTextWithHL(chem.id, chem.action)}</td></tr>` : ""}
          </table>
        </div>
      </div>

      ${
        linkedNp && linkedNp.pdf_images && linkedNp.pdf_images.length
          ? `<div class="compact-row"><div class="compact-row-label">PDF 원본</div><div class="compact-row-body"><div class="np-pdf-thumbs">${linkedNp.pdf_images.map((pi) => `<div class="np-pdf-thumb" data-zoom-img="${esc(pi.image)}"><img src="${esc(pi.image)}" loading="lazy" /><div class="np-pdf-cap">${esc(pi.chapter_title)} p.${esc(pi.page)}</div></div>`).join("")}</div></div></div>`
          : ""
      }

      ${
        qAll.length > 0
          ? `<div class="q-collapse-wrap">
              <button class="q-collapse-trigger" data-toggle-qpanel="${esc(panelKey)}">
                <span>📝 연관 기출문제 ${qAll.length}문항 ${isQOpen ? "접기 ▴" : "꺼내보기 ▾"}</span>
                <span class="q-collapse-counts">천연물 ${qNat.length} · 생약 ${qPharm.length} · 식물 ${qBot.length}</span>
              </button>
              ${isQOpen ? `<div class="q-collapse-body"><div class="q-tabs"><button class="q-tab-btn ${activeQTab === "all" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="all">전체 (${qAll.length})</button><button class="q-tab-btn ${activeQTab === "natprod" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="natprod">천연물 (${qNat.length})</button><button class="q-tab-btn ${activeQTab === "pharmacognosy" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="pharmacognosy">생약 (${qPharm.length})</button><button class="q-tab-btn ${activeQTab === "botany" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="botany">식물 (${qBot.length})</button></div>${activeQIds.map((qid) => renderQuestionCardHTML(state.data.questions[qid])).join("")}</div>` : ""}
            </div>`
          : ""
      }
    </div>
  `;
}

function renderNPDetailHTML(np) {
  const checks = state.user.checks[np.id] || [];
  const hl = (txt) => renderTextWithHL(np.id, txt);
  const qPharm = np.related_questions.pharmacognosy || [];
  const qBot = np.related_questions.botany || [];
  const qNat = np.related_questions.natprod || [];
  const qAll = [...qNat, ...qPharm, ...qBot];
  const panelKey = `np_${np.id}`;
  const isQOpen = state.openQuestionPanels.has(panelKey);
  const activeQTab = state.questionTabByPanel[panelKey] || "all";
  const activeQIds = activeQTab === "pharmacognosy" ? qPharm : activeQTab === "botany" ? qBot : activeQTab === "natprod" ? qNat : qAll;

  return `
    <div class="section-card" data-hl-card="${esc(np.id)}">
      <div class="drug-card-header" style="margin-bottom:6px;">
        <h2 class="family-hero-title">${hl(np.name)} ${np.name_ko ? `<span class="family-hero-latin">(${hl(np.name_ko)})</span>` : ""}</h2>
        <div class="card-check-group" title="체크 1(중요) · 2(헷갈림) · 3(직전암기)">
          <button class="card-chk-btn ${checks.includes(1) ? "on-1" : ""}" data-chk-drug="${esc(np.id)}" data-chk-slot="1">1</button>
          <button class="card-chk-btn ${checks.includes(2) ? "on-2" : ""}" data-chk-drug="${esc(np.id)}" data-chk-slot="2">2</button>
          <button class="card-chk-btn ${checks.includes(3) ? "on-3" : ""}" data-chk-drug="${esc(np.id)}" data-chk-slot="3">3</button>
        </div>
      </div>
      <div style="font-size:12.5px;color:#64748b;margin-bottom:12px;">${[np.category, np.subcategory, np.skeleton].filter(Boolean).map(hl).join(" · ")}</div>

      ${np.structure_image ? `<div class="np-struct-box"><button type="button" class="np-rotate-btn" data-rotate-img>🔄 180°</button><img src="${esc(np.structure_image)}" alt="${esc(np.name)}" data-zoom-img="${esc(np.structure_image)}" /></div>` : ""}

      ${
        np.linked_drug_ids.length
          ? `<div class="compact-row"><div class="compact-row-label">연결 생약</div><div class="compact-row-body"><div class="chip-list">${np.linked_drug_ids.map((did) => { const d = state.drugsById[did]; return d ? `<button class="link-chip drug-chip" data-jump-drug="${esc(d.id)}">🌿 ${esc(d.name_ko)} (${esc(d.family_name_ko)})</button>` : ""; }).join("")}</div></div></div>`
          : ""
      }

      <div class="compact-row">
        <div class="compact-row-label">핵심 정리</div>
        <div class="compact-row-body">
          <table class="spec-table">
            ${np.pathway ? `<tr><td class="spec-cat-cell">생합성</td><td class="spec-val-cell">${renderTextWithHL(np.id, np.pathway)}</td></tr>` : ""}
            ${np.source ? `<tr><td class="spec-cat-cell">기원생약</td><td class="spec-val-cell">${renderTextWithHL(np.id, np.source)}</td></tr>` : ""}
            ${np.activity ? `<tr><td class="spec-cat-cell">약리작용</td><td class="spec-val-cell">${renderTextWithHL(np.id, np.activity)}</td></tr>` : ""}
            ${np.test ? `<tr><td class="spec-cat-cell">확인시험</td><td class="spec-val-cell">${renderTextWithHL(np.id, np.test)}</td></tr>` : ""}
          </table>
        </div>
      </div>

      ${
        np.pdf_images && np.pdf_images.length
          ? `<div class="compact-row"><div class="compact-row-label">PDF 원본</div><div class="compact-row-body"><div class="np-pdf-thumbs">${np.pdf_images.map((pi) => `<div class="np-pdf-thumb" data-zoom-img="${esc(pi.image)}"><img src="${esc(pi.image)}" loading="lazy" /><div class="np-pdf-cap">${esc(pi.chapter_title)} p.${esc(pi.page)}</div></div>`).join("")}</div></div></div>`
          : ""
      }

      ${
        qAll.length > 0
          ? `<div class="q-collapse-wrap">
              <button class="q-collapse-trigger" data-toggle-qpanel="${esc(panelKey)}">
                <span>📝 연관 기출문제 ${qAll.length}문항 ${isQOpen ? "접기 ▴" : "꺼내보기 ▾"}</span>
                <span class="q-collapse-counts">천연물 ${qNat.length} · 생약 ${qPharm.length} · 식물 ${qBot.length}</span>
              </button>
              ${isQOpen ? `<div class="q-collapse-body"><div class="q-tabs"><button class="q-tab-btn ${activeQTab === "all" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="all">전체 (${qAll.length})</button><button class="q-tab-btn ${activeQTab === "natprod" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="natprod">천연물 (${qNat.length})</button><button class="q-tab-btn ${activeQTab === "pharmacognosy" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="pharmacognosy">생약 (${qPharm.length})</button><button class="q-tab-btn ${activeQTab === "botany" ? "active" : ""}" data-qpanel="${esc(panelKey)}" data-qtab="botany">식물 (${qBot.length})</button></div>${activeQIds.map((qid) => renderQuestionCardHTML(state.data.questions[qid])).join("")}</div>` : ""}
            </div>`
          : ""
      }
    </div>
  `;
}

/* ===========================
   VIEW 4: 독립 암기 · 이론 (3개 서브탭 통합)
   =========================== */
function renderStandaloneView(container) {
  const s = state.data.stats;
  const totalUnlinked = (s.unlinked_questions.pharmacognosy || 0) + (s.unlinked_questions.botany || 0) + (s.unlinked_questions.natprod || 0);

  container.innerHTML = `
    <div class="page-scroll">
      <div class="standalone-subtabs">
        <button class="subtab-btn ${state.standaloneSubtab === "qbank" ? "active" : ""}" data-subtab="qbank">📝 독립 개념 · 문제은행 (${totalUnlinked})</button>
        <button class="subtab-btn ${state.standaloneSubtab === "family-only" ? "active" : ""}" data-subtab="family-only">🏷️ 과명만 암기 (${s.family_only_count})</button>
        <button class="subtab-btn ${state.standaloneSubtab === "spec-general" ? "active" : ""}" data-subtab="spec-general">🧫 생규 일반 · 시액 (${s.spec_general_count})</button>
      </div>
      <div id="standalone-body"></div>
    </div>
  `;

  container.querySelectorAll("[data-subtab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      captureCurrentScroll();
      state.standaloneSubtab = btn.dataset.subtab;
      render();
      requestAnimationFrame(restoreCurrentScroll);
    });
  });

  const body = document.getElementById("standalone-body");
  if (state.standaloneSubtab === "family-only") renderFamilyOnlySub(body);
  else if (state.standaloneSubtab === "spec-general") renderSpecGeneralSub(body);
  else renderQbankSub(body);
}

function renderFamilyOnlySub(body) {
  const s = state.famOnlySearch.trim().toLowerCase();
  const items = state.data.standalone.family_only.filter((x) => {
    if (state.famOnlyFilter === "main" && !x.main_family_id) return false;
    if (s) return `${x.latin} ${x.ko}`.toLowerCase().includes(s);
    return true;
  });

  body.innerHTML = `
    <div class="page-header">
      <h2 class="page-title">과명만 암기 (${items.length})</h2>
      <div class="pill-tabs">
        <input type="text" id="fam-only-search" class="list-filter-input" style="width:200px;" placeholder="과명 검색..." value="${esc(state.famOnlySearch)}" />
        <button class="pill-btn ${state.famOnlyFilter === "all" ? "active" : ""}" data-fof="all">전체</button>
        <button class="pill-btn ${state.famOnlyFilter === "main" ? "active" : ""}" data-fof="main">메인 과만</button>
        <button class="pill-btn ${state.famOnlyMask ? "active" : ""}" id="toggle-fam-mask">한글 가리기</button>
      </div>
    </div>
    <div class="grid-cards">
      ${items
        .map((item) => {
          const fam = item.main_family_id ? state.familiesById[item.main_family_id] : null;
          return `
            <div class="flash-card" data-flash-card>
              <div class="flash-front" style="font-family: ui-monospace, monospace;">${esc(item.latin)}</div>
              <div class="flash-back ${state.famOnlyMask ? "masked" : ""}">
                <strong>${esc(item.ko)}</strong>
                ${fam && fam.family_mnemonic ? `<div style="margin-top:4px;font-size:11.5px;color:#92400e;">⭐ ${esc(fam.family_mnemonic)}</div>` : ""}
              </div>
              ${fam && fam.drug_ids.length ? `<div style="margin-top:8px;"><button class="q-answer-toggle" data-open-fam="${esc(fam.id)}">도감 열기 →</button></div>` : ""}
            </div>`;
        })
        .join("")}
    </div>
  `;

  const searchEl = document.getElementById("fam-only-search");
  bindKoreanSafeSearch(searchEl, (val) => {
    state.famOnlySearch = val;
    render();
    const el = document.getElementById("fam-only-search");
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  });
  body.querySelectorAll("[data-fof]").forEach((btn) => btn.addEventListener("click", () => { state.famOnlyFilter = btn.dataset.fof; render(); }));
  document.getElementById("toggle-fam-mask").addEventListener("click", () => { state.famOnlyMask = !state.famOnlyMask; render(); });
  body.querySelectorAll("[data-flash-card]").forEach((c) => c.addEventListener("click", (e) => { if (!e.target.closest("button")) c.querySelector(".flash-back")?.classList.toggle("masked"); }));
  body.querySelectorAll("[data-open-fam]").forEach((b) => b.addEventListener("click", () => jumpToFamily(b.dataset.openFam)));
}

function renderSpecGeneralSub(body) {
  const s = state.specGenSearch.trim().toLowerCase();
  const items = state.data.standalone.spec_general.filter((x) => !s || `${x.front} ${x.back}`.toLowerCase().includes(s));

  body.innerHTML = `
    <div class="page-header">
      <h2 class="page-title">생규 일반 · 시액 (${items.length})</h2>
      <div class="pill-tabs">
        <input type="text" id="spec-gen-search" class="list-filter-input" style="width:220px;" placeholder="시액 · 개념 검색..." value="${esc(state.specGenSearch)}" />
        <button class="pill-btn ${state.specGenMask ? "active" : ""}" id="toggle-spec-mask">뒷면 가리기</button>
      </div>
    </div>
    <div class="grid-cards">
      ${items
        .map(
          (item) => `
        <div class="flash-card" data-flash-card>
          <div style="margin-bottom:5px;"><span class="badge badge-spec">${esc(item.source)}</span></div>
          <div class="flash-front">${esc(item.front)}</div>
          <div class="flash-back ${state.specGenMask ? "masked" : ""}">${esc(item.back)}</div>
        </div>`
        )
        .join("")}
    </div>
  `;

  const searchEl = document.getElementById("spec-gen-search");
  bindKoreanSafeSearch(searchEl, (val) => {
    state.specGenSearch = val;
    render();
    const el = document.getElementById("spec-gen-search");
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  });
  document.getElementById("toggle-spec-mask").addEventListener("click", () => { state.specGenMask = !state.specGenMask; render(); });
  body.querySelectorAll("[data-flash-card]").forEach((c) => c.addEventListener("click", () => c.querySelector(".flash-back")?.classList.toggle("masked")));
}

function renderQbankSub(body) {
  const unlinked = state.data.standalone.unlinked_questions;
  const conceptCards = state.data.standalone.concept_cards || [];
  const s = state.qbankSearch.trim().toLowerCase();
  const totalUnlinked = (unlinked.natprod?.length || 0) + (unlinked.botany?.length || 0) + (unlinked.pharmacognosy?.length || 0);

  if (state.qbankTab === "all_questions") {
    const filtered = Object.values(state.data.questions).filter((q) => !s || `${q.front} ${q.back}`.toLowerCase().includes(s));
    const displayed = filtered.slice(0, 120);
    body.innerHTML = `
      <div class="page-header">
        <h2 class="page-title">전체 3과목 문제 검색 (${filtered.length}문항)</h2>
        <input type="text" id="qbank-search" class="list-filter-input" style="width:240px;" placeholder="문제 · 해설 검색..." value="${esc(state.qbankSearch)}" />
      </div>
      <div class="q-tabs">
        <button class="q-tab-btn" data-qbt="all_concepts">독립 개념 전체 (${totalUnlinked})</button>
        <button class="q-tab-btn" data-qbt="natprod">천연물 총론 (${unlinked.natprod.length})</button>
        <button class="q-tab-btn" data-qbt="botany">식물학 총론 (${unlinked.botany.length})</button>
        <button class="q-tab-btn" data-qbt="pharmacognosy">생약학 총론 (${unlinked.pharmacognosy.length})</button>
        <button class="q-tab-btn active" data-qbt="all_questions">전체 3과목 검색 (${state.data.stats.total_questions})</button>
      </div>
      ${displayed.map((q) => renderQuestionCardHTML(q, true)).join("")}
    `;
    bindQbankControls(body);
    return;
  }

  const activeSubj = ["natprod", "botany", "pharmacognosy"].includes(state.qbankTab) ? state.qbankTab : "all_concepts";
  const filteredCards = conceptCards.filter((c) => {
    if (activeSubj !== "all_concepts" && c.subject !== activeSubj) return false;
    if (state.chkFilter !== "all" && !itemMatchesUserFilter(c.id)) return false;
    if (s) {
      const hay = [
        c.title,
        c.subject_label,
        ...c.summary_rows.flat(),
        ...c.question_ids.map((qid) => `${state.data.questions[qid]?.front || ""} ${state.data.questions[qid]?.back || ""}`),
      ].join(" ").toLowerCase();
      return hay.includes(s);
    }
    return true;
  });

  body.innerHTML = `
    <div class="page-header">
      <h2 class="page-title">독립 개념 정리 · 연관 기출 (${filteredCards.length}개 개념 · ${filteredCards.reduce((a, c) => a + c.question_ids.length, 0)}문항)</h2>
      <input type="text" id="qbank-search" class="list-filter-input" style="width:240px;" placeholder="개념 · 키워드 · 문제 검색..." value="${esc(state.qbankSearch)}" />
    </div>
    <div class="q-tabs">
      <button class="q-tab-btn ${activeSubj === "all_concepts" ? "active" : ""}" data-qbt="all_concepts">독립 개념 전체 (${totalUnlinked})</button>
      <button class="q-tab-btn ${activeSubj === "natprod" ? "active" : ""}" data-qbt="natprod">천연물 총론 (${unlinked.natprod.length})</button>
      <button class="q-tab-btn ${activeSubj === "botany" ? "active" : ""}" data-qbt="botany">식물학 총론 (${unlinked.botany.length})</button>
      <button class="q-tab-btn ${activeSubj === "pharmacognosy" ? "active" : ""}" data-qbt="pharmacognosy">생약학 총론 (${unlinked.pharmacognosy.length})</button>
      <button class="q-tab-btn" data-qbt="all_questions">전체 3과목 검색 (${state.data.stats.total_questions})</button>
    </div>

    <div class="stream-inner" style="max-width:920px;margin:0;">
      ${
        filteredCards.length === 0
          ? `<div class="empty-hint">조건에 맞는 독립 개념 카드가 없습니다.</div>`
          : filteredCards
              .map((c) => {
                const subjCls = c.subject === "botany" ? "badge-botany" : c.subject === "natprod" ? "badge-natprod" : "badge-pharm";
                const checks = state.user.checks[c.id] || [];
                const hl = (txt) => renderTextWithHL(c.id, txt);
                const panelKey = `concept_${c.id}`;
                const isQOpen = state.openQuestionPanels.has(panelKey);
                return `
                  <article class="drug-stream-card" data-hl-card="${esc(c.id)}">
                    <div class="drug-card-header">
                      <div class="detail-title-row">
                        <span class="badge ${subjCls}">${esc(c.subject_label)}</span>
                        <h3 class="drug-card-title">${hl(c.title)}</h3>
                      </div>
                      <div class="card-check-group" title="체크 1(중요) · 2(헷갈림) · 3(직전암기)">
                        <button class="card-chk-btn ${checks.includes(1) ? "on-1" : ""}" data-chk-drug="${esc(c.id)}" data-chk-slot="1">1</button>
                        <button class="card-chk-btn ${checks.includes(2) ? "on-2" : ""}" data-chk-drug="${esc(c.id)}" data-chk-slot="2">2</button>
                        <button class="card-chk-btn ${checks.includes(3) ? "on-3" : ""}" data-chk-drug="${esc(c.id)}" data-chk-slot="3">3</button>
                      </div>
                    </div>

                    <table class="spec-table">
                      ${c.summary_rows
                        .map(
                          ([k, v]) => `
                        <tr>
                          <td class="spec-cat-cell" style="width:130px;color:var(--text);">${hl(k)}</td>
                          <td class="spec-val-cell">${hl(v)}</td>
                        </tr>`
                        )
                        .join("")}
                    </table>

                    <div class="q-collapse-wrap">
                      <button class="q-collapse-trigger" data-toggle-qpanel="${esc(panelKey)}">
                        <span>📝 이 개념 연관 기출문제 ${c.question_ids.length}문항 ${isQOpen ? "접기 ▴" : "꺼내보기 ▾"}</span>
                        <span class="q-collapse-counts">${esc(c.subject_label)}</span>
                      </button>
                      ${
                        isQOpen
                          ? `<div class="q-collapse-body">
                              ${c.question_ids.map((qid) => renderQuestionCardHTML(state.data.questions[qid], false)).join("")}
                            </div>`
                          : ""
                      }
                    </div>
                  </article>`;
              })
              .join("")
      }
    </div>
  `;

  bindQbankControls(body);
}

function bindQbankControls(body) {
  const searchEl = document.getElementById("qbank-search");
  bindKoreanSafeSearch(searchEl, (val) => {
    state.qbankSearch = val;
    render();
    const el = document.getElementById("qbank-search");
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  });
  body.querySelectorAll("[data-qbt]").forEach((b) => b.addEventListener("click", () => { state.qbankTab = b.dataset.qbt; render(); }));
  bindDetailInteractions(body);
}

/* ===========================
   SHARED QUESTION CARD + BINDERS
   =========================== */
function renderQuestionCardHTML(q, showLinkedChips = false) {
  if (!q) return "";
  const subjClass = q.subject === "botany" ? "badge-botany" : q.subject === "natprod" ? "badge-natprod" : "badge-pharm";
  const imgsHTML = q.images && q.images.length
    ? `<div class="q-images">${q.images.map((fn) => `<img src="./media/${encodeURIComponent(fn)}" loading="lazy" data-zoom-img="./media/${encodeURIComponent(fn)}" />`).join("")}</div>`
    : "";
  const linkedHTML = showLinkedChips && (q.linked_drug_ids.length || q.linked_chem_ids.length)
    ? `<div class="chip-list" style="margin-top:8px;">
        ${q.linked_drug_ids.slice(0, 4).map((did) => { const d = state.drugsById[did]; return d ? `<button class="link-chip drug-chip" data-jump-drug="${esc(d.id)}">🌿 ${esc(d.name_ko)}</button>` : ""; }).join("")}
        ${q.linked_chem_ids.slice(0, 3).map((cid) => { const c = state.chemsById[cid]; return c ? `<button class="link-chip" data-jump-chem="${esc(c.id)}">⚗️ ${esc(c.name)}</button>` : ""; }).join("")}
      </div>`
    : "";

  return `
    <div class="q-card" data-hl-card="${esc(q.id)}">
      <span class="badge ${subjClass}">${esc(q.subject_label)}</span>
      <div class="q-front">${renderTextWithHL(q.id, q.front)}</div>
      ${imgsHTML}
      <button class="q-answer-toggle" data-toggle-ans>${state.hideAnswers ? "정답 · 해설 보기" : "정답 · 해설 접기"}</button>
      <div class="q-back ${state.hideAnswers ? "hidden" : ""}">${renderTextWithHL(q.id, q.back)}</div>
      ${linkedHTML}
    </div>
  `;
}

function bindDetailInteractions(container) {
  container.querySelectorAll("[data-reveal]").forEach((el) => {
    el.addEventListener("click", () => el.classList.toggle("revealed"));
  });

  container.querySelectorAll("[data-chk-drug]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const did = btn.dataset.chkDrug;
      const slot = Number(btn.dataset.chkSlot);
      const arr = state.user.checks[did] || [];
      if (arr.includes(slot)) {
        state.user.checks[did] = arr.filter((x) => x !== slot);
        if (state.user.checks[did].length === 0) delete state.user.checks[did];
      } else {
        state.user.checks[did] = [...arr, slot];
      }
      saveUserState();
      rerenderKeepingScroll();
    });
  });

  container.querySelectorAll("[data-toggle-spec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const did = btn.dataset.toggleSpec;
      if (state.expandedSpecCards.has(did)) state.expandedSpecCards.delete(did);
      else state.expandedSpecCards.add(did);
      rerenderKeepingScroll();
    });
  });

  container.querySelectorAll("[data-jump-drug]").forEach((btn) => {
    btn.addEventListener("click", () => openQuickPeekDrug(btn.dataset.jumpDrug));
  });

  container.querySelectorAll("[data-jump-chem]").forEach((btn) => {
    btn.addEventListener("click", () => openQuickPeekChem(btn.dataset.jumpChem));
  });

  container.querySelectorAll("[data-jump-np]").forEach((btn) => {
    btn.addEventListener("click", () => openQuickPeekNP(btn.dataset.jumpNp));
  });

  container.querySelectorAll("[data-rotate-img]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const img = btn.closest(".np-struct-box")?.querySelector("img");
      if (img) img.classList.toggle("rotated");
    });
  });

  container.querySelectorAll("[data-toggle-qpanel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.toggleQpanel;
      if (state.openQuestionPanels.has(key)) state.openQuestionPanels.delete(key);
      else state.openQuestionPanels.add(key);
      rerenderKeepingScroll();
    });
  });

  container.querySelectorAll("[data-qpanel][data-qtab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.questionTabByPanel[btn.dataset.qpanel] = btn.dataset.qtab;
      rerenderKeepingScroll();
    });
  });

  container.querySelectorAll("[data-toggle-ans]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const back = btn.nextElementSibling;
      const isHidden = back.classList.toggle("hidden");
      btn.textContent = isHidden ? "정답 · 해설 보기" : "정답 · 해설 접기";
    });
  });

  container.querySelectorAll("[data-zoom-img]").forEach((img) => {
    img.addEventListener("click", () => openImageModal(img.dataset.zoomImg));
  });
}

init().catch((err) => {
  console.error(err);
  document.getElementById("view-container").innerHTML = `<div class="loading-state">데이터 로딩 실패: ${esc(err.message)}</div>`;
});
