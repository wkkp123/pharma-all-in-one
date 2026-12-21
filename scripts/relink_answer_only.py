#!/usr/bin/env python3
"""Re-link exam questions strictly using stem + winning choice + answer explanation (excluding wrong distractor choices)."""

import json
import re

UNIFIED_PATHS = [
    "/Users/munjongmin/.gemini/antigravity/scratch/pharma-all-in-one/public/data/unified.json",
    "/Users/munjongmin/.gemini/antigravity/scratch/pharma-unified/public/data/unified.json",
]

CIRCLED = {"①": 1, "②": 2, "③": 3, "④": 4, "⑤": 5}

AMBIGUOUS_KO_TERMS = {
    "건강": ["건강(zingiberis", "건강 ", "건강,", "건강·", "건강의", "건강은", "건강에", "생강"],
    "부자": ["부자(", "부자 ", "부자,", "부자·", "부자의", "부자는", "정제부자", "포부자", "가공부자", "aconit"],
    "은행": ["은행엽", "은행나무", "은행(", "백과", "ginkgo"],
    "승마": ["승마(", "승마 ", "승마,", "승마·", "승마의", "cimicifug"],
    "고목": ["고목(", "고목 ", "고목,", "고목·", "고목의", "picrasm"],
    "박하": ["박하", "mentha"],
    "마": [],
    "대계": ["대계", "cirsii"],
    "소계": ["소계(", "소계 ", "소계,", "소계·", "소계의"],
    "신이": ["신이(", "신이 ", "신이,", "신이·", "신이의", "magnolia"],
    "주사": ["주사(", "주사 ", "주사,", "주사·", "주사의", "황화수은", "hgs"],
    "개자": ["개자(", "개자 ", "개자,", "개자·", "개자의", "이소치오시안"],
    "석고": ["석고(", "석고 ", "석고,", "석고·", "석고의", "황산칼슘"],
    "교이": ["교이(", "교이 ", "교이,", "교이·", "교이의", "맥아당"],
    "오약": ["오약(", "오약 ", "오약,", "오약·", "오약의", "lindera"],
    "상지": ["상지(", "상지 ", "상지,", "상지·", "상지의", "mori ramulus"],
    "원지": ["원지(", "원지 ", "원지,", "원지·", "원지의", "polygala"],
    "백지": ["백지(", "백지 ", "백지,", "백지·", "백지의", "dahurica"],
    "고삼": ["고삼", "sophora"],
}

MANUAL_ALIASES = {
    "섬수": ["섬소"],
    "디기탈리스": ["디기탈리스엽", "디기탈리스 엽"],
    "인삼": ["백삼", "홍삼", "인삼엽"],
    "괄루인": ["괄루근", "과루인", "과루근"],
    "부자": ["정제부자", "포부자", "가공부자"],
    "초오": ["천오", "오두", "제천오"],
    "지황": ["숙지황", "생지황", "건지황"],
    "곽향": ["광곽향"],
    "방기": ["한방기", "목방기"],
    "노회": ["알로에"],
    "산초": ["촉초", "천초", "화초"],
    "귤피": ["진피"],
    "진피": ["우박피"],
    "산사": ["산사자"],
    "용아초": ["선학초"],
    "견우자": ["흑축", "백축"],
    "계피": ["육계", "계수피"],
    "은행": ["백과", "은행엽"],
    "코카": ["코카엽"],
    "대마": ["대마초", "대마인", "마자인"],
    "빈카": ["일일초"],
    "주목": ["비자나무류", "주목엽", "비자"],
    "질려자": ["백질려"],
    "잔대": ["사삼"],
    "당삼": ["만삼"],
    "목향": ["광목향", "운목향"],
    "감국": ["국화"],
    "작약": ["백작약", "적작약"],
    "카스카라사가라다": ["카스카라사그라다", "카스카라"],
    "카라발두": ["칼라바르두", "칼라바두"],
    "참기름": ["호마유", "흑지마", "호마인"],
    "오미자": ["남오미자", "북오미자"],
    "패모": ["절패모", "천패모"],
    "아편": ["앵속각"],
    "황련": ["호황련"],
    "우황": ["인공우황"],
    "대황": ["장엽대황"],
}


def extract_answer_focus_text(front: str, back: str) -> str:
    """Return stem (before ①) + ONLY the winning choice(s) + back answer/explanation."""
    # Parse choices ①..⑤ from front
    markers = list(re.finditer(r"[①②③④⑤]", front))
    if not markers:
        return f"{front}\n{back}"

    stem = front[: markers[0].start()].strip()
    choices = {}
    for i, m in enumerate(markers):
        num = CIRCLED[m.group(0)]
        start = m.end()
        end = markers[i + 1].start() if i + 1 < len(markers) else len(front)
        choices[num] = front[start:end].strip()

    # Parse winning choice number(s) from start of back
    b_head = back.strip()[:45]
    ans_nums = set()
    # e.g. "정답: 1번", "정답은 ⑤", "1 [해설]", "2, 3", "1번"
    m_num = re.search(r"(?:정답\s*[:은는]?\s*)?([1-5])(?:\s*번|\s*[,·/]\s*([1-5])|\s|$|\[)", b_head)
    if m_num:
        ans_nums.add(int(m_num.group(1)))
        if m_num.group(2):
            ans_nums.add(int(m_num.group(2)))
    for sym, num in CIRCLED.items():
        if sym in b_head:
            ans_nums.add(num)

    winning_texts = [choices[n] for n in sorted(ans_nums) if n in choices]
    # Note: if back has no explanation (just "2"), winning_texts is critical!
    # If ans_nums couldn't be parsed at all, fall back to stem + back (still excluding distractors)
    parts = [stem] + winning_texts + [back]
    return "\n".join(p for p in parts if p)


def compile_drug_matchers(drugs):
    matchers = {}
    generic_latin = {"oleum", "radix", "cortex", "folium", "fructus", "semen", "herba", "rhizoma"}
    for d in drugs:
        names = set(d["aliases"]) | {d["canonical_name"]}
        for a in list(names):
            for extra in MANUAL_ALIASES.get(a, []):
                names.add(extra)

        latin_subs = []
        latin_res = []
        if d["latin_name"]:
            for part in d["latin_name"].split("/"):
                p = part.strip().lower()
                if len(p) >= 5:
                    latin_subs.append(p)
                tokens = p.split()
                if tokens and len(tokens[0]) >= 6 and tokens[0] not in generic_latin:
                    latin_res.append(re.compile(rf"\b{re.escape(tokens[0])}"))

        ko_cues = []
        ko_res = []
        for name in names:
            if len(name) < 2:
                continue
            if name in AMBIGUOUS_KO_TERMS:
                ko_cues.extend(AMBIGUOUS_KO_TERMS[name])
            else:
                ko_res.append(re.compile(rf"(?<![가-힣]){re.escape(name)}(?=[은는이가의를에와과도만서로\s,\.\(\)\-·/①②③④⑤]|$)"))
        matchers[d["id"]] = (latin_subs, latin_res, ko_cues, ko_res)
    return matchers


def matches_drug(text: str, text_lower: str, matcher) -> bool:
    latin_subs, latin_res, ko_cues, ko_res = matcher
    for s in latin_subs:
        if s in text_lower:
            return True
    for r in latin_res:
        if r.search(text_lower):
            return True
    for c in ko_cues:
        if c in text_lower:
            return True
    for r in ko_res:
        if r.search(text):
            return True
    return False


def build_chem_matchers(chemicals):
    out = {}
    for c in chemicals:
        parts = re.split(r"[/()·,]", c["name"])
        terms = []
        seen = set()
        for p in parts:
            p = re.sub(r"\s+[A-Z]~[A-Z]$", "", p.strip())
            p = re.sub(r"\s+등$", "", p).strip().lower()
            if len(p) >= 4 and p not in seen:
                seen.add(p)
                terms.append((True, re.compile(rf"\b{re.escape(p)}")) if p.isascii() else (False, p))
        out[c["id"]] = terms
    return out


def relink_file(path: str):
    data = json.load(open(path, encoding="utf-8"))
    drugs = data["drugs"]
    chems = data["chemicals"]
    nps = data.get("np_compounds", [])
    questions = data["questions"]

    # Reset existing question links
    for d in drugs:
        d["related_questions"] = {"pharmacognosy": [], "botany": [], "natprod": []}
    for c in chems:
        c["related_questions"] = {"pharmacognosy": [], "botany": [], "natprod": []}
    for np in nps:
        np["related_questions"] = {"natprod": [], "pharmacognosy": [], "botany": []}

    drug_matchers = compile_drug_matchers(drugs)
    chem_matchers = build_chem_matchers(chems)
    np_matchers = {}
    for np in nps:
        pats = []
        clean_en = re.sub(r"\([^)]*\)", "", (np.get("name") or "").lower()).strip()
        if len(clean_en) >= 4:
            pats.append((True, re.compile(rf"\b{re.escape(clean_en)}\b")))
        ko = (np.get("name_ko") or "").strip()
        if len(ko) >= 2 and ko not in {"당", "산", "유", "염", "포도당", "과당"}:
            pats.append((False, ko))
        np_matchers[np["id"]] = pats

    unlinked = {"pharmacognosy": [], "botany": [], "natprod": []}
    linked_q_count = 0
    total_drug_links = 0

    for qid, q in questions.items():
        subj = q["subject"]
        focus_txt = extract_answer_focus_text(q["front"], q["back"])
        focus_lower = focus_txt.lower()

        ld = []
        for d in drugs:
            if matches_drug(focus_txt, focus_lower, drug_matchers[d["id"]]):
                ld.append(d["id"])
                d["related_questions"][subj].append(qid)
                total_drug_links += 1

        lc = []
        for c in chems:
            if any((pat.search(focus_lower) if is_re else (pat in focus_lower)) for is_re, pat in chem_matchers[c["id"]]):
                lc.append(c["id"])
                c["related_questions"][subj].append(qid)

        for np in nps:
            if any((pat.search(focus_lower) if is_re else (pat in focus_txt)) for is_re, pat in np_matchers[np["id"]]):
                np["related_questions"][subj].append(qid)

        q["linked_drug_ids"] = ld
        q["linked_chem_ids"] = lc
        q["is_linked"] = bool(ld or lc)
        if q["is_linked"]:
            linked_q_count += 1
        else:
            unlinked[subj].append(qid)

    data["standalone"]["unlinked_questions"] = unlinked
    data["stats"]["linked_questions"] = linked_q_count
    data["stats"]["unlinked_questions"] = {k: len(v) for k, v in unlinked.items()}

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"=== RELINKED (ANSWER-FOCUSED): {path} ===")
    print(f"  linked_questions: {linked_q_count}/{len(questions)} | total_drug_links: {total_drug_links}")
    print(f"  unlinked: {data['stats']['unlinked_questions']}")
    for target in ["갈근", "감초", "대황", "부자", "반하"]:
        m = next((d for d in drugs if d["canonical_name"] == target), None)
        if m:
            print(f"  Sample {target}: { {k: len(v) for k, v in m['related_questions'].items()} }")


if __name__ == "__main__":
    for p in UNIFIED_PATHS:
        relink_file(p)
