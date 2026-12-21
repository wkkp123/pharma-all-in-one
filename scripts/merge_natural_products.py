#!/usr/bin/env python3
"""Merge natural-products-quiz (267 compounds + PubChem/PDF structures) into unified.json."""

import json
import os
import re

UNIFIED_PATH = "/Users/munjongmin/.gemini/antigravity/scratch/pharma-all-in-one/public/data/unified.json"
NP_COMPOUNDS_PATH = "/Users/munjongmin/.gemini/antigravity/scratch/natural-products-quiz/data/compounds.json"

AMBIGUOUS_DRUG_NAMES = {
    "건강", "부자", "은행", "승마", "고목", "마", "대계", "소계",
    "신이", "주사", "개자", "석고", "교이", "오약", "상지", "원지", "백지",
}


def norm_chem_tokens(name: str) -> list:
    parts = re.split(r"[/()·,]", name or "")
    out = []
    for p in parts:
        p = re.sub(r"\s+[A-Z]~[A-Z]$", "", p.strip())
        p = re.sub(r"\s+등$", "", p).strip()
        pl = p.lower()
        if len(pl) >= 4:
            out.append(pl)
    return list(dict.fromkeys(out))


def main():
    data = json.load(open(UNIFIED_PATH, encoding="utf-8"))
    raw_np = json.load(open(NP_COMPOUNDS_PATH, encoding="utf-8"))

    drugs = data["drugs"]
    chems = data["chemicals"]
    questions = data["questions"]

    # Init new fields on drugs & chemicals
    for d in drugs:
        d["np_compound_ids"] = []
    for c in chems:
        c["np_compound_ids"] = []
        c["structure_images"] = []

    # Prepare drug name matchers for compound.source
    drug_matchers = []
    for d in drugs:
        names = set(d["aliases"]) | {d["canonical_name"]}
        ko_pats = []
        for n in names:
            if len(n) < 2:
                continue
            if n in AMBIGUOUS_DRUG_NAMES:
                ko_pats.append(re.compile(rf"(?<![가-힣]){re.escape(n)}(?=[\s,\.\(\)·/]|$)"))
            else:
                ko_pats.append(re.compile(rf"(?<![가-힣]){re.escape(n)}(?=[은는이가의를에와과도만서로\s,\.\(\)\-·/]|$)"))
        lat_subs = []
        if d["latin_name"]:
            for part in d["latin_name"].split("/"):
                p = part.strip().lower()
                if len(p) >= 5:
                    lat_subs.append(p)
                tok = p.split()[0] if p.split() else ""
                if len(tok) >= 6 and tok not in {"oleum", "radix", "cortex", "folium", "fructus", "semen", "herba", "rhizoma"}:
                    lat_subs.append(tok)
        drug_matchers.append((d, ko_pats, lat_subs))

    # Prepare chem matchers
    chem_tokens = [(c, norm_chem_tokens(c["name"])) for c in chems]

    # Precompute lowercase question text
    q_texts = [(qid, f"{q['front']}\n{q['back']}", f"{q['front']}\n{q['back']}".lower(), q["subject"]) for qid, q in questions.items()]

    np_compounds = []
    drug_link_count = 0
    chem_link_count = 0
    q_link_count = 0

    for item in raw_np:
        cid = f"np_{item['id']}"
        struct_img = f"./np-app/{item['structure_image']}" if item.get("structure_image") else ""
        pdf_imgs = []
        for pi in item.get("pdf_images", []):
            if pi.get("image"):
                pdf_imgs.append({
                    "image": f"./np-app/{pi['image']}",
                    "page": pi.get("page"),
                    "chapter_title": pi.get("chapter_title", ""),
                    "page_title": pi.get("page_title", ""),
                })

        np_name_l = (item.get("name") or "").lower().strip()
        np_ko = (item.get("name_ko") or "").strip()
        source_txt = item.get("source") or ""
        source_l = source_txt.lower()

        linked_drug_ids = []
        linked_chem_ids = []

        # 1. Match with 59 chemicals
        for c, tokens in chem_tokens:
            matched = False
            for t in tokens:
                if t == np_name_l or (len(t) >= 5 and (t in np_name_l or np_name_l in t)):
                    matched = True
                    break
            if matched:
                if c["id"] not in linked_chem_ids:
                    linked_chem_ids.append(c["id"])
                if cid not in c["np_compound_ids"]:
                    c["np_compound_ids"].append(cid)
                    chem_link_count += 1
                if struct_img and struct_img not in c["structure_images"]:
                    c["structure_images"].append(struct_img)
                # Transitive drug link from chemical
                for did in c["drug_ids"]:
                    if did not in linked_drug_ids:
                        linked_drug_ids.append(did)

        # 2. Match compound.source against drugs
        for d, ko_pats, lat_subs in drug_matchers:
            if d["id"] in linked_drug_ids:
                continue
            hit = False
            for pat in ko_pats:
                if pat.search(source_txt):
                    hit = True
                    break
            if not hit:
                for ls in lat_subs:
                    if ls in source_l:
                        hit = True
                        break
            if hit:
                linked_drug_ids.append(d["id"])

        # Attach back to drugs
        drugs_by_id = {d["id"]: d for d in drugs}
        for did in linked_drug_ids:
            d = drugs_by_id.get(did)
            if d and cid not in d["np_compound_ids"]:
                d["np_compound_ids"].append(cid)
                drug_link_count += 1

        # 3. Match compound name against questions
        rel_q = {"natprod": [], "pharmacognosy": [], "botany": []}
        # Build search patterns for this compound
        q_pats = []
        clean_en = re.sub(r"\([^)]*\)", "", np_name_l).strip()
        if len(clean_en) >= 4:
            q_pats.append((True, re.compile(rf"\b{re.escape(clean_en)}\b")))
        if len(np_ko) >= 2 and np_ko not in {"당", "산", "유", "염", "포도당", "과당"}:
            q_pats.append((False, np_ko))

        for qid, qtxt, qtxt_l, subj in q_texts:
            hit = False
            for is_re, pat in q_pats:
                if is_re and pat.search(qtxt_l):
                    hit = True
                    break
                elif not is_re and pat in qtxt:
                    hit = True
                    break
            if hit:
                rel_q[subj].append(qid)
                q_link_count += 1

        np_compounds.append({
            "id": cid,
            "raw_id": item["id"],
            "name": item.get("name", ""),
            "name_ko": np_ko,
            "category": item.get("category", ""),
            "subcategory": item.get("subcategory", ""),
            "skeleton": item.get("skeleton", ""),
            "pathway": item.get("pathway", ""),
            "source": source_txt,
            "activity": item.get("activity", ""),
            "test": item.get("test", ""),
            "structure_image": struct_img,
            "pdf_images": pdf_imgs[:4],
            "linked_drug_ids": linked_drug_ids,
            "linked_chem_ids": linked_chem_ids,
            "related_questions": rel_q,
        })

    data["np_compounds"] = np_compounds
    data["stats"]["total_np_compounds"] = len(np_compounds)
    data["stats"]["np_drug_links"] = drug_link_count
    data["stats"]["np_chem_links"] = chem_link_count
    data["stats"]["np_question_links"] = q_link_count
    data["stats"]["drugs_with_structures"] = sum(1 for d in drugs if d["np_compound_ids"])
    data["stats"]["chems_with_structures"] = sum(1 for c in chems if c["structure_images"])

    with open(UNIFIED_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print("=== MERGED NATURAL PRODUCTS INTO UNIFIED.JSON ===")
    print(json.dumps(data["stats"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
