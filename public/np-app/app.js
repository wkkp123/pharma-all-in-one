(function () {
  const COMPOUNDS = window.COMPOUNDS_DATA || [];
  const PDF_GALLERY = window.PDF_GALLERY_DATA || [];

  const CATEGORY_ORDER = [
    "당류",
    "지방산",
    "Terpenoid",
    "Steroid",
    "Phenylpropanoid",
    "Quinone",
    "Pyrone",
    "Flavonoid",
    "Tannin",
    "기타 방향족",
    "Alkaloid",
    "기타 함질소·함유황",
  ];

  // State
  const state = {
    selectedCategories: new Set(CATEGORY_ORDER),
    quizType: "structure_to_name",
    quizMode: "mc",
    wrongIds: new Set(JSON.parse(localStorage.getItem("np_wrong_ids") || "[]")),
    bookmarkedIds: new Set(JSON.parse(localStorage.getItem("np_bookmarked_ids") || "[]")),
    notes: JSON.parse(localStorage.getItem("np_notes") || "{}"),
    session: null,
    refCategory: "ALL",
    refView: "table",
    refSearch: "",
    refOnlyBookmarked: false,
    refOrderedList: [],
    galChapter: "ALL",
    galSearch: "",
    galLimit: 48,
    galOrderedList: [],
    modalContext: null,
    rotate180: localStorage.getItem("np_rotate_180") !== "false",
  };

  function applyGlobalRotateClass() {
    const btn = document.getElementById("btn-global-rotate");
    if (btn) {
      btn.classList.toggle("active", state.rotate180);
      btn.textContent = state.rotate180 ? "🔄 구조식 180° 회전 ON" : "🔄 구조식 180° 회전 OFF";
    }
    const qImg = document.getElementById("q-structure-img");
    const qBtn = document.getElementById("btn-q-rotate");
    if (qImg) qImg.classList.toggle("rot-180", state.rotate180);
    if (qBtn) qBtn.classList.toggle("active", state.rotate180);
  }

  function saveWrongIds() {
    localStorage.setItem("np_wrong_ids", JSON.stringify([...state.wrongIds]));
    updateWrongBadge();
  }

  function updateWrongBadge() {
    const cnt = state.wrongIds.size;
    document.getElementById("wrong-count").textContent = cnt;
    document.getElementById("btn-start-wrong").disabled = cnt === 0;
  }

  function saveBookmarkedIds() {
    localStorage.setItem("np_bookmarked_ids", JSON.stringify([...state.bookmarkedIds]));
    updateBookmarkBadges();
  }

  function updateBookmarkBadges() {
    const cnt = state.bookmarkedIds.size;
    const b1 = document.getElementById("bookmark-count");
    const b2 = document.getElementById("ref-bookmark-count");
    const btn = document.getElementById("btn-view-bookmarks");
    if (b1) b1.textContent = cnt;
    if (b2) b2.textContent = cnt;
    if (btn) btn.disabled = cnt === 0;
  }

  function openBookmarkedConcepts() {
    // Switch to Reference tab and enable "Bookmarked only" filter so user reviews concepts directly
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    document.querySelector('.nav-tab[data-tab="reference"]').classList.add("active");
    document.getElementById("tab-reference").classList.add("active");

    state.refOnlyBookmarked = true;
    state.refCategory = "ALL";
    state.refSearch = "";
    document.getElementById("ref-search").value = "";
    document.getElementById("btn-ref-bookmark-only").classList.add("active");
    renderRefPills();
    renderReference();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function exportBookmarks() {
    const ids = [...state.bookmarkedIds];
    const noteKeys = Object.keys(state.notes);
    if (!ids.length && !noteKeys.length) {
      alert("체크한 성분이나 작성된 메모가 아직 없습니다!");
      return;
    }
    const validMap = new Map(COMPOUNDS.map((c) => [c.id, c.name]));
    const payload = {
      app: "natural-products-quiz",
      version: 2,
      exportedAt: new Date().toISOString(),
      count: ids.length,
      bookmarkedIds: ids,
      names: ids.map((id) => validMap.get(id) || id),
      notes: state.notes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `천연물화학_체크메모_${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleImportBookmarksFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const rawIds = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.bookmarkedIds)
          ? parsed.bookmarkedIds
          : [];
        const rawNotes = parsed && typeof parsed.notes === "object" && !Array.isArray(parsed.notes) && parsed.notes !== null
          ? parsed.notes
          : {};

        const validSet = new Set(COMPOUNDS.map((c) => c.id));
        const validImported = rawIds.filter((id) => validSet.has(id));
        const validNotes = {};
        Object.keys(rawNotes).forEach((k) => {
          if (validSet.has(k) && String(rawNotes[k] || "").trim()) {
            validNotes[k] = String(rawNotes[k]);
          }
        });
        const importedNoteCnt = Object.keys(validNotes).length;

        if (!validImported.length && !importedNoteCnt) {
          alert("파일 안에 일치하는 체크/메모 데이터가 없습니다.");
          return;
        }

        let replace = true;
        const hasExisting = state.bookmarkedIds.size > 0 || Object.keys(state.notes).length > 0;
        if (hasExisting) {
          replace = confirm(
            `불러온 체크 ${validImported.length}개 · 메모 ${importedNoteCnt}개를 적용합니다.\n\n[확인] 기존 내 체크·메모를 지우고 파일 내용으로 교체\n[취소] 기존 내 체크·메모에 합치기`
          );
        }
        if (replace) {
          state.bookmarkedIds = new Set(validImported);
          state.notes = validNotes;
        } else {
          validImported.forEach((id) => state.bookmarkedIds.add(id));
          Object.assign(state.notes, validNotes);
        }
        saveBookmarkedIds();
        localStorage.setItem("np_notes", JSON.stringify(state.notes));
        if (state.session && state.session.questions[state.session.index]) {
          updateQuestionBookmarkBtn(state.session.questions[state.session.index]);
        }
        if (state.bookmarkedIds.size > 0) {
          openBookmarkedConcepts();
        } else {
          renderReference();
        }
        alert(`✅ 체크 ${state.bookmarkedIds.size}개, 메모 ${Object.keys(state.notes).length}개가 적용되었습니다!`);
      } catch (err) {
        alert("파일을 읽는 중 오류가 발생했습니다. JSON 파일인지 확인해 주세요.");
      }
    };
    reader.readAsText(file, "utf-8");
  }

  function toggleBookmark(id) {
    if (state.bookmarkedIds.has(id)) state.bookmarkedIds.delete(id);
    else state.bookmarkedIds.add(id);
    saveBookmarkedIds();
    return state.bookmarkedIds.has(id);
  }

  function getNote(id) {
    return state.notes[id] || "";
  }

  function setNote(id, text) {
    const trimmed = String(text || "");
    if (trimmed.trim()) {
      state.notes[id] = trimmed;
    } else {
      delete state.notes[id];
    }
    localStorage.setItem("np_notes", JSON.stringify(state.notes));
  }

  function updateQuestionBookmarkBtn(item) {
    const btn = document.getElementById("btn-q-bookmark");
    const isChecked = state.bookmarkedIds.has(item.id);
    btn.classList.toggle("active", isChecked);
    btn.textContent = isChecked ? "⭐ 체크됨" : "☆ 체크";
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function escHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ==================== NAVIGATION ====================
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
    });
  });

  // ==================== QUIZ SETUP ====================
  function getQuizPool(filterMode = "normal") {
    return COMPOUNDS.filter((c) => {
      if (!c.structure_image) return false;
      if (filterMode === "wrong") return state.wrongIds.has(c.id);
      if (filterMode === "bookmark") return state.bookmarkedIds.has(c.id);
      return state.selectedCategories.has(c.category);
    });
  }

  function renderCategoryChips() {
    const wrap = document.getElementById("quiz-category-chips");
    wrap.innerHTML = "";
    CATEGORY_ORDER.forEach((cat) => {
      const cnt = COMPOUNDS.filter((c) => c.category === cat && c.structure_image).length;
      if (!cnt) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-chip" + (state.selectedCategories.has(cat) ? " active" : "");
      btn.innerHTML = `${escHtml(cat)} <span class="cnt">${cnt}</span>`;
      btn.addEventListener("click", () => {
        if (state.selectedCategories.has(cat)) state.selectedCategories.delete(cat);
        else state.selectedCategories.add(cat);
        renderCategoryChips();
        updatePoolCount();
      });
      wrap.appendChild(btn);
    });
    updatePoolCount();
  }

  function updatePoolCount() {
    const cnt = getQuizPool("normal").length;
    document.getElementById("pool-count").textContent = cnt;
    document.getElementById("btn-start-quiz").disabled = cnt === 0;
  }

  document.getElementById("btn-cat-all").addEventListener("click", () => {
    CATEGORY_ORDER.forEach((c) => state.selectedCategories.add(c));
    renderCategoryChips();
  });
  document.getElementById("btn-cat-none").addEventListener("click", () => {
    state.selectedCategories.clear();
    renderCategoryChips();
  });

  document.querySelectorAll("#quiz-type-group .radio-card").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll("#quiz-type-group .radio-card").forEach((c) => c.classList.remove("selected"));
      card.classList.add("selected");
      const input = card.querySelector("input");
      input.checked = true;
      state.quizType = input.value;
    });
  });

  document.querySelectorAll("#quiz-mode-group .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#quiz-mode-group .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.quizMode = btn.dataset.mode;
    });
  });

  // ==================== QUIZ ENGINE ====================
  function startQuiz(filterMode = "normal") {
    const pool = getQuizPool(filterMode);
    if (!pool.length) return;
    const countVal = parseInt(document.getElementById("quiz-count").value, 10) || 20;
    const questions = shuffle(pool).slice(0, filterMode !== "normal" ? pool.length : Math.min(countVal, pool.length));

    state.session = {
      questions,
      index: 0,
      score: 0,
      results: [],
      answered: false,
      onlyWrong: filterMode === "wrong",
      filterMode,
    };

    document.getElementById("quiz-setup").classList.add("hidden");
    document.getElementById("quiz-result").classList.add("hidden");
    document.getElementById("quiz-stage").classList.remove("hidden");
    renderQuestion();
  }

  function buildOptions(target) {
    const type = state.quizType;
    if (type === "structure_to_category") {
      const others = shuffle(CATEGORY_ORDER.filter((cat) => cat !== target.category)).slice(0, 3);
      return shuffle([
        { label: target.category, sub: "", isCorrect: true },
        ...others.map((cat) => ({ label: cat, sub: "", isCorrect: false })),
      ]);
    }
    if (type === "structure_to_skeleton") {
      const correctVal = `${target.subcategory} · ${target.skeleton}`;
      const seen = new Set([correctVal]);
      const distractors = [];
      for (const c of shuffle(COMPOUNDS)) {
        const val = `${c.subcategory} · ${c.skeleton}`;
        if (!seen.has(val)) {
          seen.add(val);
          distractors.push({ label: c.subcategory, sub: c.skeleton, isCorrect: false });
          if (distractors.length === 3) break;
        }
      }
      return shuffle([{ label: target.subcategory, sub: target.skeleton, isCorrect: true }, ...distractors]);
    }
    if (type === "name_to_activity") {
      const distractors = shuffle(COMPOUNDS.filter((c) => c.id !== target.id && c.activity !== target.activity))
        .slice(0, 3)
        .map((c) => ({ label: c.activity, sub: c.source ? `기원: ${c.source}` : "", isCorrect: false }));
      return shuffle([
        { label: target.activity, sub: target.source ? `기원: ${target.source}` : "", isCorrect: true },
        ...distractors,
      ]);
    }
    // Default: structure_to_name (prefer same category distractors for real exam difficulty!)
    const sameCat = shuffle(COMPOUNDS.filter((c) => c.id !== target.id && c.category === target.category));
    const otherCat = shuffle(COMPOUNDS.filter((c) => c.id !== target.id && c.category !== target.category));
    const picked = [...sameCat.slice(0, 2), ...otherCat].slice(0, 3);
    return shuffle([
      { label: target.name, sub: target.name_ko || target.subcategory, isCorrect: true },
      ...picked.map((c) => ({ label: c.name, sub: c.name_ko || c.subcategory, isCorrect: false })),
    ]);
  }

  function renderQuestion() {
    const s = state.session;
    const item = s.questions[s.index];
    s.answered = false;

    document.getElementById("q-progress-label").textContent = `${s.index + 1} / ${s.questions.length}`;
    document.getElementById("q-score-label").textContent = `정답 ${s.score}`;
    document.getElementById("q-progress-fill").style.width = `${(s.index / s.questions.length) * 100}%`;
    updateQuestionBookmarkBtn(item);

    const metaEl = document.getElementById("q-meta");
    const promptEl = document.getElementById("q-prompt");
    const type = state.quizType;

    if (type === "structure_to_name") {
      metaEl.innerHTML = `<span class="tag tag-primary">${escHtml(item.category)}</span><span class="tag">${escHtml(item.subcategory)}</span>`;
      promptEl.textContent = "다음 화학 구조식에 해당하는 성분은?";
    } else if (type === "structure_to_skeleton") {
      metaEl.innerHTML = `<span class="tag tag-primary">${escHtml(item.category)}</span>`;
      promptEl.textContent = "다음 화학 구조식의 중분류 및 기본 골격은?";
    } else if (type === "structure_to_category") {
      metaEl.innerHTML = `<span class="tag">대분류 판별</span>`;
      promptEl.textContent = "다음 화학 구조식이 속하는 대분류는?";
    } else {
      metaEl.innerHTML = `<span class="tag tag-primary">${escHtml(item.category)}</span><span class="tag">${escHtml(item.skeleton)}</span>`;
      promptEl.textContent = `${item.name}${item.name_ko ? ` (${item.name_ko})` : ""}의 주요 약리작용 및 특징은?`;
    }

    const imgEl = document.getElementById("q-structure-img");
    imgEl.src = item.structure_image;
    imgEl.classList.toggle("rot-180", state.rotate180 && item.structure_source === "pubchem");
    const qRotBtn = document.getElementById("btn-q-rotate");
    if (qRotBtn) qRotBtn.classList.toggle("active", imgEl.classList.contains("rot-180"));
    document.getElementById("q-structure-badge").textContent =
      item.structure_source === "pubchem" ? "NIH PubChem 검증 구조식" : "원본 PDF 구조식";

    const optWrap = document.getElementById("q-options");
    const fcWrap = document.getElementById("flashcard-controls");
    const expBox = document.getElementById("q-explanation");
    expBox.classList.add("hidden");

    if (state.quizMode === "mc") {
      optWrap.classList.remove("hidden");
      fcWrap.classList.add("hidden");
      optWrap.innerHTML = "";
      const options = buildOptions(item);
      options.forEach((opt, i) => {
        const btn = document.createElement("button");
        btn.className = "opt-btn";
        btn.innerHTML = `<span>${i + 1}. ${escHtml(opt.label)}</span>${opt.sub ? `<span class="opt-sub">${escHtml(opt.sub)}</span>` : ""}`;
        btn.addEventListener("click", () => handleMcAnswer(btn, opt, options, item));
        optWrap.appendChild(btn);
      });
    } else {
      optWrap.classList.add("hidden");
      fcWrap.classList.remove("hidden");
      document.getElementById("btn-fc-reveal").classList.remove("hidden");
      document.getElementById("fc-grade-btns").classList.add("hidden");
    }
  }

  function handleMcAnswer(clickedBtn, opt, options, item) {
    const s = state.session;
    if (s.answered) return;
    s.answered = true;

    const btns = document.querySelectorAll("#q-options .opt-btn");
    btns.forEach((b, i) => {
      b.disabled = true;
      if (options[i].isCorrect) b.classList.add("correct");
    });

    const isCorrect = opt.isCorrect;
    if (!isCorrect) {
      clickedBtn.classList.add("wrong");
      state.wrongIds.add(item.id);
    } else {
      s.score += 1;
      if (s.onlyWrong) state.wrongIds.delete(item.id);
    }
    saveWrongIds();
    s.results.push({ item, isCorrect });
    document.getElementById("q-score-label").textContent = `정답 ${s.score}`;
    showExplanation(item, isCorrect, true);
  }

  function showExplanation(item, isCorrect, showNextBtn) {
    const expBox = document.getElementById("q-explanation");
    expBox.classList.remove("hidden");
    const verdict = document.getElementById("exp-verdict");
    if (isCorrect === true) {
      verdict.className = "exp-verdict ok";
      verdict.textContent = `✅ 정답! ${item.name}${item.name_ko ? ` (${item.name_ko})` : ""}`;
    } else if (isCorrect === false) {
      verdict.className = "exp-verdict no";
      verdict.textContent = `❌ 오답 — 정답: ${item.name}${item.name_ko ? ` (${item.name_ko})` : ""}`;
    } else {
      verdict.className = "exp-verdict";
      verdict.textContent = `💡 정답: ${item.name}${item.name_ko ? ` (${item.name_ko})` : ""}`;
    }

    document.getElementById("btn-next-q").classList.toggle("hidden", !showNextBtn);
    document.getElementById("btn-next-q").textContent =
      state.session.index + 1 >= state.session.questions.length ? "결과 보기 →" : "다음 문제 →";

    document.getElementById("exp-details").innerHTML = `
      <div class="exp-item"><strong>분류</strong><span>${escHtml(item.category)} &gt; ${escHtml(item.subcategory)}</span></div>
      <div class="exp-item"><strong>기본 골격</strong><span>${escHtml(item.skeleton)}</span></div>
      <div class="exp-item"><strong>생합성 경로</strong><span>${escHtml(item.pathway || "-")}</span></div>
      <div class="exp-item"><strong>기원생약 / 분포</strong><span>${escHtml(item.source || "-")}</span></div>
      <div class="exp-item"><strong>약리작용 / 특징</strong><span>${escHtml(item.activity || "-")}</span></div>
      ${item.test ? `<div class="exp-item"><strong>확인시험 / 정색반응</strong><span>${escHtml(item.test)}</span></div>` : ""}
    `;

    const noteInput = document.getElementById("exp-note-input");
    if (noteInput) {
      noteInput.value = getNote(item.id);
      noteInput.oninput = (e) => {
        setNote(item.id, e.target.value);
        renderReference();
      };
    }

    const pdfWrap = document.getElementById("exp-pdf-wrap");
    const thumbs = document.getElementById("exp-pdf-thumbs");
    if (item.pdf_images && item.pdf_images.length) {
      pdfWrap.classList.remove("hidden");
      thumbs.innerHTML = "";
      item.pdf_images.forEach((p) => {
        const div = document.createElement("div");
        div.className = "pdf-thumb";
        div.innerHTML = `<img src="${p.image}" alt="PDF 원본" /><small>${escHtml(p.chapter_title)} p.${p.page}</small>`;
        div.addEventListener("click", () => openImageModal(p.image, `${p.chapter_title} (p.${p.page})`, p.page_title));
        thumbs.appendChild(div);
      });
    } else {
      pdfWrap.classList.add("hidden");
    }
  }

  function advanceQuestion() {
    const s = state.session;
    s.index += 1;
    if (s.index >= s.questions.length) {
      finishQuiz();
    } else {
      renderQuestion();
    }
  }

  function finishQuiz() {
    const s = state.session;
    document.getElementById("quiz-stage").classList.add("hidden");
    document.getElementById("quiz-result").classList.remove("hidden");

    const pct = Math.round((s.score / s.questions.length) * 100);
    document.getElementById("res-percent").textContent = `${pct}%`;
    document.getElementById("res-title").textContent = pct >= 80 ? "훌륭합니다! 🎉" : "고생하셨습니다! 💪";
    document.getElementById("res-subtitle").textContent = `총 ${s.questions.length}문제 중 ${s.score}문제 정답`;

    const wrongInSession = s.results.filter((r) => !r.isCorrect);
    document.getElementById("btn-retry-wrong").classList.toggle("hidden", wrongInSession.length === 0);

    const listEl = document.getElementById("res-review-list");
    listEl.innerHTML = "";
    s.results.forEach((r) => {
      const row = document.createElement("div");
      const isMarked = state.bookmarkedIds.has(r.item.id);
      row.className = "rev-row " + (r.isCorrect ? "ok" : "no");
      row.innerHTML = `
        <div class="rev-row-left">
          <img src="${r.item.structure_image}" alt="" />
          <div>
            <strong>${r.isCorrect ? "✅" : "❌"} ${escHtml(r.item.name)} ${r.item.name_ko ? `(${escHtml(r.item.name_ko)})` : ""}</strong>
            <div class="muted">${escHtml(r.item.category)} · ${escHtml(r.item.subcategory)} · ${escHtml(r.item.skeleton)}</div>
          </div>
        </div>
        <button type="button" class="mini-star-btn ${isMarked ? "active" : ""}" title="체크 토글">${isMarked ? "★" : "☆"}</button>
      `;
      row.style.cursor = "pointer";
      row.querySelector(".mini-star-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        const now = toggleBookmark(r.item.id);
        e.currentTarget.classList.toggle("active", now);
        e.currentTarget.textContent = now ? "★" : "☆";
        renderReference();
      });
      row.addEventListener("click", () => openCompoundModal(r.item));
      listEl.appendChild(row);
    });
  }

  // Flashcard handlers
  document.getElementById("btn-fc-reveal").addEventListener("click", () => {
    const s = state.session;
    if (!s) return;
    document.getElementById("btn-fc-reveal").classList.add("hidden");
    document.getElementById("fc-grade-btns").classList.remove("hidden");
    showExplanation(s.questions[s.index], null, false);
  });
  document.getElementById("btn-fc-right").addEventListener("click", () => {
    const s = state.session;
    const item = s.questions[s.index];
    s.score += 1;
    if (s.onlyWrong) state.wrongIds.delete(item.id);
    saveWrongIds();
    s.results.push({ item, isCorrect: true });
    advanceQuestion();
  });
  document.getElementById("btn-fc-wrong").addEventListener("click", () => {
    const s = state.session;
    const item = s.questions[s.index];
    state.wrongIds.add(item.id);
    saveWrongIds();
    s.results.push({ item, isCorrect: false });
    advanceQuestion();
  });

  const btnStartQuiz = document.getElementById("btn-start-quiz");
  if (btnStartQuiz) btnStartQuiz.addEventListener("click", () => startQuiz("normal"));
  const btnStartWrong = document.getElementById("btn-start-wrong");
  if (btnStartWrong) btnStartWrong.addEventListener("click", () => startQuiz("wrong"));
  const btnViewBookmarks = document.getElementById("btn-view-bookmarks");
  if (btnViewBookmarks) btnViewBookmarks.addEventListener("click", openBookmarkedConcepts);
  const btnExport = document.getElementById("btn-export-bookmarks");
  if (btnExport) btnExport.addEventListener("click", exportBookmarks);
  const btnImport = document.getElementById("btn-import-bookmarks");
  if (btnImport) {
    btnImport.addEventListener("click", () => {
      const inp = document.getElementById("input-import-bookmarks");
      if (inp) {
        inp.value = "";
        inp.click();
      }
    });
  }
  const inpImport = document.getElementById("input-import-bookmarks");
  if (inpImport) {
    inpImport.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      handleImportBookmarksFile(file);
    });
  }
  const btnGlobalRotate = document.getElementById("btn-global-rotate");
  if (btnGlobalRotate) {
    btnGlobalRotate.addEventListener("click", () => {
      state.rotate180 = !state.rotate180;
      localStorage.setItem("np_rotate_180", String(state.rotate180));
      applyGlobalRotateClass();
      renderReference();
    });
  }
  const btnQRotate = document.getElementById("btn-q-rotate");
  if (btnQRotate) {
    btnQRotate.addEventListener("click", () => {
      const qImg = document.getElementById("q-structure-img");
      if (!qImg) return;
      const now = qImg.classList.toggle("rot-180");
      btnQRotate.classList.toggle("active", now);
    });
  }
  document.getElementById("btn-q-bookmark").addEventListener("click", () => {
    if (!state.session) return;
    const item = state.session.questions[state.session.index];
    toggleBookmark(item.id);
    updateQuestionBookmarkBtn(item);
    renderReference();
  });
  document.getElementById("btn-next-q").addEventListener("click", advanceQuestion);
  document.getElementById("btn-quit-quiz").addEventListener("click", () => {
    document.getElementById("quiz-stage").classList.add("hidden");
    document.getElementById("quiz-setup").classList.remove("hidden");
  });
  document.getElementById("btn-back-setup").addEventListener("click", () => {
    document.getElementById("quiz-result").classList.add("hidden");
    document.getElementById("quiz-setup").classList.remove("hidden");
  });
  document.getElementById("btn-retry-wrong").addEventListener("click", () => startQuiz("wrong"));

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT")) return;

    // Modal arrow navigation (left/right/up/down) & Escape
    if (!modalOverlay.classList.contains("hidden")) {
      if (e.key === "Escape") {
        closeModal();
        return;
      }
      if (state.modalContext && (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowUp")) {
        e.preventDefault();
        const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
        stepModal(delta);
        return;
      }
      return;
    }

    if (!state.session || document.getElementById("quiz-stage").classList.contains("hidden")) return;
    if (e.key === "b" || e.key === "B") {
      document.getElementById("btn-q-bookmark").click();
    } else if (e.key === " " && state.quizMode === "flashcard" && !document.getElementById("btn-fc-reveal").classList.contains("hidden")) {
      e.preventDefault();
      document.getElementById("btn-fc-reveal").click();
    } else if (e.key === "Enter" && state.session.answered && state.quizMode === "mc") {
      advanceQuestion();
    }
  });

  // ==================== REFERENCE TAB ====================
  function renderRefPills() {
    const wrap = document.getElementById("ref-category-pills");
    wrap.innerHTML = "";
    const cats = ["ALL", ...CATEGORY_ORDER];
    cats.forEach((cat) => {
      const btn = document.createElement("button");
      btn.className = "pill-btn" + (state.refCategory === cat ? " active" : "");
      const cnt = cat === "ALL" ? COMPOUNDS.length : COMPOUNDS.filter((c) => c.category === cat).length;
      btn.textContent = cat === "ALL" ? `전체 (${cnt})` : `${cat} (${cnt})`;
      btn.addEventListener("click", () => {
        state.refCategory = cat;
        renderRefPills();
        renderReference();
      });
      wrap.appendChild(btn);
    });
  }

  function renderReference() {
    const q = state.refSearch.trim().toLowerCase();
    const filtered = COMPOUNDS.filter((c) => {
      if (state.refOnlyBookmarked && !state.bookmarkedIds.has(c.id)) return false;
      if (state.refCategory !== "ALL" && c.category !== state.refCategory) return false;
      if (!q) return true;
      const hay = `${c.name} ${c.name_ko} ${c.category} ${c.subcategory} ${c.skeleton} ${c.pathway} ${c.source} ${c.activity} ${c.test} ${getNote(c.id)}`.toLowerCase();
      return hay.includes(q);
    });

    document.getElementById("ref-stats").textContent = `표시 중: ${filtered.length}개 성분 (전체 ${COMPOUNDS.length}개)`;
    const container = document.getElementById("ref-content");
    container.innerHTML = "";

    if (!filtered.length) {
      container.innerHTML = `<div class="ov-card"><p class="muted">검색 결과가 없습니다.</p></div>`;
      return;
    }

    // Group by category -> subcategory
    const grouped = new Map();
    filtered.forEach((c) => {
      if (!grouped.has(c.category)) grouped.set(c.category, new Map());
      const subMap = grouped.get(c.category);
      if (!subMap.has(c.subcategory)) subMap.set(c.subcategory, []);
      subMap.get(c.subcategory).push(c);
    });

    // Save exact visual display order for arrow-key stepping
    const ordered = [];
    grouped.forEach((subMap) => {
      subMap.forEach((items) => {
        items.forEach((it) => ordered.push(it));
      });
    });
    state.refOrderedList = ordered;

    grouped.forEach((subMap, cat) => {
      const sec = document.createElement("div");
      sec.className = "cat-section";
      let totalCat = 0;
      subMap.forEach((arr) => (totalCat += arr.length));
      sec.innerHTML = `<h3 class="cat-section-title">${escHtml(cat)} (${totalCat}개)</h3>`;

      subMap.forEach((items, sub) => {
        const subH = document.createElement("h4");
        subH.className = "subcat-title";
        subH.textContent = `${sub} (${items.length})`;
        sec.appendChild(subH);

        if (state.refView === "table") {
          const scroll = document.createElement("div");
          scroll.className = "table-scroll";
          const tbl = document.createElement("table");
          tbl.className = "clean-table";
          tbl.innerHTML = `
            <thead>
              <tr>
                <th>체크</th>
                <th>구조식</th>
                <th>성분명</th>
                <th>기본 골격</th>
                <th>생합성 경로</th>
                <th>기원생약 / 분포</th>
                <th>약리작용 · 특징</th>
                <th>확인시험</th>
              </tr>
            </thead>
            <tbody></tbody>
          `;
          const tbody = tbl.querySelector("tbody");
          items.forEach((c) => {
            const tr = document.createElement("tr");
            const isMarked = state.bookmarkedIds.has(c.id);
            const note = getNote(c.id);
            const rotCls = state.rotate180 && c.structure_source === "pubchem" ? "rot-180" : "";
            tr.innerHTML = `
              <td style="text-align:center;"><button type="button" class="mini-star-btn ${isMarked ? "active" : ""}" title="체크">${isMarked ? "★" : "☆"}</button></td>
              <td>${c.structure_image ? `<img class="tbl-struct-img ${rotCls}" src="${c.structure_image}" loading="lazy" alt="${escHtml(c.name)}" />` : "-"}</td>
              <td><strong>${escHtml(c.name)}</strong>${c.name_ko ? `<br/><span class="muted">${escHtml(c.name_ko)}</span>` : ""}${note ? `<div class="note-preview">📝 ${escHtml(note)}</div>` : ""}</td>
              <td>${escHtml(c.skeleton)}</td>
              <td>${escHtml(c.pathway || "-")}</td>
              <td>${escHtml(c.source || "-")}</td>
              <td>${escHtml(c.activity || "-")}</td>
              <td>${escHtml(c.test || "-")}</td>
            `;
            tr.style.cursor = "pointer";
            tr.querySelector(".mini-star-btn").addEventListener("click", (e) => {
              e.stopPropagation();
              toggleBookmark(c.id);
              renderReference();
            });
            tr.addEventListener("click", () => {
              const idx = state.refOrderedList.findIndex((x) => x.id === c.id);
              openCompoundModal(c, { type: "compound", list: state.refOrderedList, index: idx });
            });
            tbody.appendChild(tr);
          });
          scroll.appendChild(tbl);
          sec.appendChild(scroll);
        } else {
          const grid = document.createElement("div");
          grid.className = "cards-grid";
          items.forEach((c) => {
            const card = document.createElement("div");
            const isMarked = state.bookmarkedIds.has(c.id);
            const note = getNote(c.id);
            card.className = "comp-card";
            const rotCls = state.rotate180 && c.structure_source === "pubchem" ? "rot-180" : "";
            card.innerHTML = `
              <div class="comp-card-img">${c.structure_image ? `<img class="${rotCls}" src="${c.structure_image}" loading="lazy" alt="${escHtml(c.name)}" />` : "이미지 없음"}</div>
              <div class="card-top-row">
                <div>
                  <h4>${escHtml(c.name)}</h4>
                  ${c.name_ko ? `<div class="ko">${escHtml(c.name_ko)}</div>` : ""}
                </div>
                <button type="button" class="mini-star-btn ${isMarked ? "active" : ""}" title="체크">${isMarked ? "★" : "☆"}</button>
              </div>
              <div class="skel">${escHtml(c.skeleton)}</div>
              <div class="act">${escHtml(c.activity)}</div>
              ${note ? `<div class="note-preview">📝 ${escHtml(note)}</div>` : ""}
            `;
            card.querySelector(".mini-star-btn").addEventListener("click", (e) => {
              e.stopPropagation();
              toggleBookmark(c.id);
              renderReference();
            });
            card.addEventListener("click", () => {
              const idx = state.refOrderedList.findIndex((x) => x.id === c.id);
              openCompoundModal(c, { type: "compound", list: state.refOrderedList, index: idx });
            });
            grid.appendChild(card);
          });
          sec.appendChild(grid);
        }
      });
      container.appendChild(sec);
    });
    applySearchHighlights(container, state.refSearch);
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
        if (p.closest("script, style, textarea, input, select, option, button, svg, mark.search-hit")) {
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

  document.getElementById("ref-search").addEventListener("input", (e) => {
    state.refSearch = e.target.value;
    renderReference();
  });
  document.getElementById("btn-ref-bookmark-only").addEventListener("click", (e) => {
    state.refOnlyBookmarked = !state.refOnlyBookmarked;
    e.currentTarget.classList.toggle("active", state.refOnlyBookmarked);
    renderReference();
  });
  document.querySelectorAll("#ref-view-group .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#ref-view-group .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.refView = btn.dataset.view;
      renderReference();
    });
  });

  // ==================== PDF GALLERY TAB ====================
  function initGallery() {
    const sel = document.getElementById("gal-chapter-select");
    const chapters = new Map();
    PDF_GALLERY.forEach((g) => {
      chapters.set(g.chapter_id, (chapters.get(g.chapter_id) || { title: g.chapter_title, count: 0 }));
      chapters.get(g.chapter_id).count += 1;
    });
    chapters.forEach((v, k) => {
      const opt = document.createElement("option");
      opt.value = k;
      opt.textContent = `${v.title} (${v.count}장)`;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", () => {
      state.galChapter = sel.value;
      state.galLimit = 48;
      renderGallery();
    });
    document.getElementById("gal-search").addEventListener("input", (e) => {
      state.galSearch = e.target.value;
      state.galLimit = 48;
      renderGallery();
    });
    document.getElementById("btn-gal-more").addEventListener("click", () => {
      state.galLimit += 48;
      renderGallery();
    });
    renderGallery();
  }

  function renderGallery() {
    const q = state.galSearch.trim().toLowerCase();
    const filtered = PDF_GALLERY.filter((g) => {
      if (state.galChapter !== "ALL" && g.chapter_id !== state.galChapter) return false;
      if (!q) return true;
      return `${g.chapter_title} ${g.category} ${g.page_title} p.${g.page}`.toLowerCase().includes(q);
    });

    state.galOrderedList = filtered;
    document.getElementById("gal-stats").textContent =
      `원본 강의 PDF에서 추출한 구조식 이미지: ${filtered.length}장 (전체 ${PDF_GALLERY.length}장)`;

    const grid = document.getElementById("gal-grid");
    grid.innerHTML = "";
    filtered.slice(0, state.galLimit).forEach((g, idx) => {
      const card = document.createElement("div");
      card.className = "gal-card";
      card.innerHTML = `
        <img src="${g.image}" loading="lazy" alt="${escHtml(g.page_title)}" />
        <div class="gal-meta">
          <strong>${escHtml(g.chapter_title)} · p.${g.page}</strong>
          <span>${escHtml(g.page_title || "강의 슬라이드 구조식")}</span>
        </div>
      `;
      card.addEventListener("click", () =>
        openImageModal(g.image, `${g.chapter_title} (p.${g.page})`, g.page_title, {
          type: "gallery",
          list: state.galOrderedList,
          index: idx,
        })
      );
      grid.appendChild(card);
    });

    const moreBtn = document.getElementById("btn-gal-more");
    moreBtn.classList.toggle("hidden", filtered.length <= state.galLimit);
    moreBtn.textContent = `더 보기 (${Math.min(state.galLimit, filtered.length)} / ${filtered.length})`;
  }

  // ==================== MODAL ====================
  const modalOverlay = document.getElementById("modal-overlay");
  const modalBody = document.getElementById("modal-body");

  function closeModal() {
    modalOverlay.classList.add("hidden");
    state.modalContext = null;
  }

  function stepModal(delta) {
    const ctx = state.modalContext;
    if (!ctx || !ctx.list || !ctx.list.length) return;
    const nextIdx = ctx.index + delta;
    if (nextIdx < 0 || nextIdx >= ctx.list.length) return;
    const nextCtx = { type: ctx.type, list: ctx.list, index: nextIdx };
    if (ctx.type === "compound") {
      openCompoundModal(ctx.list[nextIdx], nextCtx);
    } else if (ctx.type === "gallery") {
      const g = ctx.list[nextIdx];
      openImageModal(g.image, `${g.chapter_title} (p.${g.page})`, g.page_title, nextCtx);
    }
  }

  function buildModalNavHtml(ctx) {
    if (!ctx || !ctx.list || ctx.list.length <= 1 || ctx.index < 0) return "";
    const hasPrev = ctx.index > 0;
    const hasNext = ctx.index < ctx.list.length - 1;
    return `
      <div class="modal-nav-bar">
        <button type="button" id="modal-prev-btn" class="btn btn-ghost" ${hasPrev ? "" : "disabled"}>← 이전 (↑/←)</button>
        <span class="modal-nav-pos">${ctx.index + 1} / ${ctx.list.length}</span>
        <button type="button" id="modal-next-btn" class="btn btn-primary" ${hasNext ? "" : "disabled"}>다음 (↓/→) →</button>
      </div>
    `;
  }

  function bindModalNavButtons() {
    const prevBtn = modalBody.querySelector("#modal-prev-btn");
    const nextBtn = modalBody.querySelector("#modal-next-btn");
    if (prevBtn) prevBtn.addEventListener("click", () => stepModal(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => stepModal(1));
  }

  function openCompoundModal(c, ctx = null) {
    state.modalContext = ctx && ctx.index >= 0 ? ctx : null;
    let pdfHtml = "";
    if (c.pdf_images && c.pdf_images.length) {
      pdfHtml = `
        <h4 style="margin:16px 0 8px;color:#64748b;">📄 강의자료 원본 PDF 구조식</h4>
        <div class="exp-pdf-thumbs">
          ${c.pdf_images
            .map(
              (p) =>
                `<div class="pdf-thumb" onclick="window._openImg('${p.image}','${escHtml(p.chapter_title)} p.${p.page}','${escHtml(p.page_title)}')"><img src="${p.image}" /><small>${escHtml(p.chapter_title)} p.${p.page}</small></div>`
            )
            .join("")}
        </div>
      `;
    }
    const isMarked = state.bookmarkedIds.has(c.id);
    const isRot = state.rotate180 && c.structure_source === "pubchem";
    modalBody.innerHTML = `
      <div class="q-header-row" style="padding-right:42px;">
        <div class="q-meta">
          <span class="tag tag-primary">${escHtml(c.category)}</span>
          <span class="tag">${escHtml(c.subcategory)}</span>
          <span class="tag">${escHtml(c.skeleton)}</span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" id="modal-rotate-btn" class="btn-rotate-mini ${isRot ? "active" : ""}" title="180° 회전 토글">🔄 180°</button>
          <button type="button" id="modal-star-btn" class="btn-bookmark ${isMarked ? "active" : ""}">${isMarked ? "⭐ 체크됨" : "☆ 체크"}</button>
        </div>
      </div>
      <h2 style="margin:6px 0 2px;">${escHtml(c.name)} ${c.name_ko ? `<span class="muted" style="font-size:1rem;">(${escHtml(c.name_ko)})</span>` : ""}</h2>
      ${c.structure_image ? `<img id="modal-struct-img" class="modal-main-img ${isRot ? "rot-180" : ""}" src="${c.structure_image}" alt="${escHtml(c.name)}" />` : ""}
      <div class="exp-grid">
        <div class="exp-item"><strong>생합성 경로</strong><span>${escHtml(c.pathway || "-")}</span></div>
        <div class="exp-item"><strong>기원생약 / 분포</strong><span>${escHtml(c.source || "-")}</span></div>
        <div class="exp-item"><strong>약리작용 · 특징</strong><span>${escHtml(c.activity || "-")}</span></div>
        ${c.test ? `<div class="exp-item"><strong>확인시험 · 정색반응</strong><span>${escHtml(c.test)}</span></div>` : ""}
      </div>
      <div class="note-box">
        <label for="modal-note-input">📝 내 메모 (자동 저장)</label>
        <textarea id="modal-note-input" rows="3" placeholder="이 성분의 암기 팁, 기출 포인트, 헷갈리는 구조 특징 등을 적어두세요...">${escHtml(getNote(c.id))}</textarea>
      </div>
      ${pdfHtml}
      ${buildModalNavHtml(state.modalContext)}
    `;
    const modalRotBtn = modalBody.querySelector("#modal-rotate-btn");
    if (modalRotBtn) {
      modalRotBtn.addEventListener("click", () => {
        const mImg = modalBody.querySelector("#modal-struct-img");
        if (!mImg) return;
        const now = mImg.classList.toggle("rot-180");
        modalRotBtn.classList.toggle("active", now);
      });
    }
    modalBody.querySelector("#modal-star-btn").addEventListener("click", (e) => {
      const now = toggleBookmark(c.id);
      e.currentTarget.classList.toggle("active", now);
      e.currentTarget.textContent = now ? "⭐ 체크됨" : "☆ 체크";
      renderReference();
    });
    modalBody.querySelector("#modal-note-input").addEventListener("input", (e) => {
      setNote(c.id, e.target.value);
      renderReference();
    });
    bindModalNavButtons();
    modalOverlay.classList.remove("hidden");
  }

  function openImageModal(src, title, subtitle, ctx = null) {
    state.modalContext = ctx && ctx.index >= 0 ? ctx : null;
    modalBody.innerHTML = `
      <h3 style="margin:0 0 4px;">${escHtml(title)}</h3>
      <p class="muted" style="margin:0 0 10px;">${escHtml(subtitle || "")}</p>
      <img class="modal-main-img" style="max-height:66vh;" src="${src}" alt="${escHtml(title)}" />
      ${buildModalNavHtml(state.modalContext)}
    `;
    bindModalNavButtons();
    modalOverlay.classList.remove("hidden");
  }
  window._openImg = openImageModal;

  document.getElementById("modal-close").addEventListener("click", closeModal);
  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  // ==================== VIEW & SCROLL PERSISTENCE ====================
  const VIEW_STORAGE_KEY = "np_quiz_view_v1";
  let viewSaveTimer = null;

  function getActiveTabName() {
    const activeTab = document.querySelector(".nav-tab.active");
    return activeTab ? activeTab.dataset.tab : "quiz";
  }

  function saveViewState() {
    try {
      const galSel = document.getElementById("gal-chapter-select");
      localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify({
        activeTab: getActiveTabName(),
        refCategory: state.refCategory,
        refSearch: state.refSearch,
        refView: state.refView,
        refOnlyBookmarked: state.refOnlyBookmarked,
        galChapter: galSel ? galSel.value : "",
        winScroll: window.scrollY || 0
      }));
    } catch (e) {}
  }

  function scheduleSaveViewState() {
    clearTimeout(viewSaveTimer);
    viewSaveTimer = setTimeout(saveViewState, 150);
  }

  function restoreViewState() {
    try {
      const raw = localStorage.getItem(VIEW_STORAGE_KEY);
      if (!raw) return null;
      const sv = JSON.parse(raw);
      if (typeof sv.refCategory === "string") state.refCategory = sv.refCategory;
      if (typeof sv.refSearch === "string") state.refSearch = sv.refSearch;
      if (typeof sv.refView === "string") state.refView = sv.refView;
      if (typeof sv.refOnlyBookmarked === "boolean") state.refOnlyBookmarked = sv.refOnlyBookmarked;

      const refSearchEl = document.getElementById("ref-search");
      if (refSearchEl) refSearchEl.value = state.refSearch || "";
      const refBmBtn = document.getElementById("btn-ref-bookmark-only");
      if (refBmBtn) refBmBtn.classList.toggle("active", !!state.refOnlyBookmarked);
      document.querySelectorAll("#ref-view-group .seg-btn").forEach((b) =>
        b.classList.toggle("active", b.dataset.view === state.refView)
      );

      if (sv.activeTab) {
        const targetTabBtn = document.querySelector(`.nav-tab[data-tab="${sv.activeTab}"]`);
        const targetPanel = document.getElementById(`tab-${sv.activeTab}`);
        if (targetTabBtn && targetPanel) {
          document.querySelectorAll(".nav-tab").forEach((b) => b.classList.remove("active"));
          document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
          targetTabBtn.classList.add("active");
          targetPanel.classList.add("active");
        }
      }
      return sv;
    } catch (e) {
      return null;
    }
  }

  // ==================== INIT ====================
  const restoredView = restoreViewState();
  applyGlobalRotateClass();
  updateWrongBadge();
  updateBookmarkBadges();
  renderCategoryChips();
  renderRefPills();
  renderReference();
  initGallery();

  if (restoredView) {
    const galSel = document.getElementById("gal-chapter-select");
    if (galSel && restoredView.galChapter) {
      galSel.value = restoredView.galChapter;
      galSel.dispatchEvent(new Event("change"));
    }
    const applySavedScroll = () => {
      if (typeof restoredView.winScroll === "number" && restoredView.winScroll > 0) {
        window.scrollTo(0, restoredView.winScroll);
      }
    };
    requestAnimationFrame(() => {
      applySavedScroll();
      setTimeout(applySavedScroll, 100);
    });
  }

  window.addEventListener("scroll", scheduleSaveViewState, { passive: true });
  document.addEventListener("click", scheduleSaveViewState, { passive: true });
  document.addEventListener("input", scheduleSaveViewState, { passive: true });
  document.addEventListener("change", scheduleSaveViewState, { passive: true });
  window.addEventListener("beforeunload", saveViewState);
  window.addEventListener("pagehide", saveViewState);
})();
