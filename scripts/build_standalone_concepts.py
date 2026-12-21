#!/usr/bin/env python3
"""Distill all truly unlinked standalone questions (not linked to any Drug, Core Chemical, or NP Compound)
into structured exam Concept Cards with directly linked questions."""

import json
import re

UNIFIED_PATH = "/Users/munjongmin/.gemini/antigravity/scratch/pharma-all-in-one/public/data/unified.json"

CONCEPT_DEFS = [
    # ==================== 생약학 총론 ====================
    {
        "id": "concept_pharm_color_tests",
        "subject": "pharmacognosy",
        "subject_label": "생약학 총론",
        "title": "성분군별 대표 정색반응 · 확인시험 총정리",
        "summary_rows": [
            ["알칼로이드", "Dragendorff 시액 (황적색 침전) / Mayer 시액 (백색~황백색 침전) / Vitali 반응 (트로판 알칼로이드 → 적자색)"],
            ["사포닌 · 스테로이드", "기포시험 (지속성 미세 거품) · 용혈시험 · 어독성 / Liebermann-Burchard 반응 (무수초산+진한황산 → 트리테르펜 적자색, 스테로이드 청녹색)"],
            ["페놀 · 탄닌", "FeCl₃ 시액 (염화철 → 암청색·남색·녹갈색 착염) / 젤라틴 침전 반응 (수렴성)"],
            ["플라보노이드", "Mg + HCl 반응 (Shinoda 반응 → 홍적색·적자색) / Zn + HCl"],
            ["안트라퀴논", "Bornträger 반응 (알칼리 수층 적색·홍색)"],
            ["아미노산 · 단백질", "Ninhydrin 시액 (가열 → 남자색/보라색)"],
            ["환원당 · 탄수화물", "Fehling 시액 (적갈색 Cu₂O 침전) / Molisch 반응 (보라색 고리) / 요오드 시액 (전분 청남색)"],
        ],
        "keywords": [
            "dragendorff", "mayer", "마이어", "fecl3", "염화철", "기포", "용혈", "hemolysis",
            "liebermann", "liberman", "ninhydrin", "닌히드린", "bornträger", "borntrager",
            "vitali", "mg-hcl", "mg+hcl", "정색", "확인시험", "시약", "시액", "fehling", "keller", "legal",
        ],
    },
    {
        "id": "concept_pharm_general",
        "subject": "pharmacognosy",
        "subject_label": "생약학 총론",
        "title": "생약학 일반이론 · 특수 생약 · 기타 문항",
        "summary_rows": [
            ["곤충 변태 호르몬", "Ecdysterone(엑디스테론) 계열 — 쇠무릎(우슬) 등 함유, 곤충 유충→성충 탈피 촉진"],
            ["특수 생약 포인트", "헛개나무(지구자: 비대·꼬인 열매자루, hovenoside, 알코올 대사), 초피/산초(산쇼올 acid amide), 하늘타리(박과 소염·거담)"],
            ["생약 품질 · 수치", "건조·저장(수분·회분·산불용성회분·엑스함량), 법제(독성 감소·효능 변화)"],
        ],
        "keywords": [],  # fallback for pharmacognosy
    },

    # ==================== 약용식물학 총론 ====================
    {
        "id": "concept_botany_taxonomy",
        "subject": "botany",
        "subject_label": "약용식물학 총론",
        "title": "학명 표기법 · 식물 분류 체계 (겉씨/속씨 · 단자엽/쌍자엽)",
        "summary_rows": [
            ["이명법(학명)", "속명(대문자, 이탤릭) + 종소명(소문자, 이탤릭) + 명명자(정자) / 아종(subsp.), 변종(var.), 품종(f.)"],
            ["겉씨식물(나자식물)", "씨방 없음, 배주(밑씨) 노출, 주로 가도관(도관 없음), 자웅이주(은행·주목 등) — 은행나무·측백나무·비자나무·주목·마황"],
            ["단자엽 vs 쌍자엽", "단자엽: 평행맥, 수염뿌리, 불규칙 산재 유관속, 형성층 없음(비대생장 X) / 쌍자엽: 그물맥, 원뿌리, 환상 배열, 형성층 있음"],
            ["하등식물 · 균류", "균류(엽록소 없음, 자낭균·담자균: 맥각·복령·저령), 양치식물(포자 번식: 해금사·구척), 지의류(균류+조류 공생)"],
        ],
        "keywords": [
            "학명", "변종", "아종", "품종", "이명법", "subsp", "var.", "겉씨", "나자식물", "속씨", "피자식물",
            "단자엽", "쌍자엽", "양치", "담자균", "자낭균", "균류", "지의", "조류", "배주", "분류", "계통", "이판화", "합판화",
        ],
    },
    {
        "id": "concept_botany_cell",
        "subject": "botany",
        "subject_label": "약용식물학 총론",
        "title": "식물 세포 · 2차 세포벽 변질 · 세포 내용물",
        "summary_rows": [
            ["세포벽 변질", "목화(Lignification: 리그닌 침착, 단단·비후) / 코르크화(Suberization: 수베린, 불투수·방수) / 각피화(Cutinization: 큐틴, 표피 수분 증발 방지) / 점액화"],
            ["1차벽 vs 2차벽", "1차벽: 셀룰로오스+헤미셀룰로오스+펙틴(신장 가능) / 2차벽: 리그닌 침착으로 경화, 후벽세포(석세포·섬유세포)·물관"],
            ["세포 내용물", "전분립(요오드 청남색, 배꼽·층문), 이눌린(국화과 저장다당류, 과당 중합체), 호분립(단백질 저장), 옥살산칼슘 결정(속침정·집정·단정·결정사)"],
            ["유세포 · 색소체", "엽록체(광합성), 유색체(카로티노이드), 백색체(전분 저장), 액포(안토시아닌·탄닌·알칼로이드 저장, 팽압 유지)"],
        ],
        "keywords": [
            "세포벽", "목화", "코르크", "각피", "점액", "리그닌", "lignin", "수베린", "suberin", "큐틴", "셀룰로오스", "cellulose",
            "전분", "이눌린", "호분립", "옥살산", "결정", "속침정", "집정", "단정", "액포", "엽록체", "색소체", "원형질", "세포",
        ],
    },
    {
        "id": "concept_botany_tissue",
        "subject": "botany",
        "subject_label": "약용식물학 총론",
        "title": "식물 조직계 · 유관속 구조 (목부 · 사부 · 형성층)",
        "summary_rows": [
            ["조직계 분류", "분열조직(생장점·형성층) / 표피조직(표피·기공·모용·큐티클) / 기본조직(동화·저장·통기·기계조직: 후각·후벽세포) / 통도조직(유관속)"],
            ["목부 (Xylem)", "수분·무기염류 수송 — 도관(물관, 속씨식물), 가도관(겉씨·양치식물, 도관상가도관), 목부섬유, 목부유조직"],
            ["사부 (Phloem)", "유기양분 수송 — 사관(체관), 반세포(동반세포, 핵 있음), 사부섬유, 사부유조직"],
            ["유관속 유형", "외사병립(일반 쌍자엽), 복병립(박과·가지과·협죽도과), 동심유관속(외목/외사), 방사유관속(뿌리의 1차 구조)"],
        ],
        "keywords": [
            "조직", "유관속", "목부", "사부", "도관", "가도관", "사관", "체관", "반세포", "형성층",
            "표피", "기공", "모용", "석세포", "후벽", "후각", "동화조직", "통도조직", "통기조직", "피목", "주피", "내피", "카스파리",
        ],
    },
    {
        "id": "concept_botany_vegetative",
        "subject": "botany",
        "subject_label": "약용식물학 총론",
        "title": "영양기관 형태 (뿌리 · 줄기 · 지하경 · 잎)",
        "summary_rows": [
            ["지하경(땅속줄기) 구분", "근경(Rhizoma: 마디·비늘잎, 천궁·황련·대황) / 괴경(Tuber: 비대 덩이줄기, 반하·천마·현호색) / 인경(Bulb: 원반상 줄기+다육 인편엽, 패모·마늘) / 구경(Corm)"],
            ["뿌리 변형", "괴근(덩이뿌리: 맥문동·천문동·하수오·울금), 원뿌리(쌍자엽), 수염뿌리(단자엽), 기생근(토사자)"],
            ["잎의 형태", "단엽 vs 복엽(우상·장상·삼출복엽), 잎차례(호생·대생·윤생), 잎맥(망상맥·평행맥), 턱잎(탁엽)"],
        ],
        "keywords": [
            "지하경", "근경", "괴경", "인경", "구경", "괴근", "rhizoma", "tuber", "bulb", "corm",
            "뿌리", "줄기", "잎", "잎차례", "호생", "대생", "윤생", "복엽", "단엽", "탁엽", "포복경", "덩굴", "감기",
        ],
    },
    {
        "id": "concept_botany_reproductive",
        "subject": "botany",
        "subject_label": "약용식물학 총론",
        "title": "생식기관 (꽃 · 화서 · 열매 · 종자)",
        "summary_rows": [
            ["화서(꽃차례)", "두상화서(국화과), 산형화서(미나리과·두릅나무과), 총상화서, 수상화서, 원추화서, 취산화서"],
            ["꽃 구조", "꽃받침·꽃잎·수술(꽃밥·수술대)·암술(암술머리·암술대·씨방), 자방상위 vs 자방하위, 단성화/양성화, 자웅동주/자웅이주"],
            ["열매 분류", "건과(삭과·협과·골돌과·수과·영과·시과·분과) / 다육과(장과·핵과·이과·감과)"],
            ["종자 구조", "종피 + 배유(배젖, 유배유/무배유 종자) + 배(자엽·유아·유근)"],
        ],
        "keywords": [
            "화서", "두상", "산형", "총상", "수상", "꽃", "수술", "암술", "씨방", "자방", "꽃받침", "화관",
            "열매", "삭과", "장과", "핵과", "협과", "수과", "분과", "시과", "종자", "배유", "종피", "자웅", "수분",
        ],
    },
    {
        "id": "concept_botany_general",
        "subject": "botany",
        "subject_label": "약용식물학 총론",
        "title": "약용식물학 기타 총론 · 성분 일반",
        "summary_rows": [
            ["식물 생리 · 성분 일반", "광합성, 삼투·증산, 식물호르몬(옥신·지베렐린·시토키닌·앱시스산·에틸렌), 2차 대사산물 일반 특성"],
        ],
        "keywords": [],  # fallback for botany
    },

    # ==================== 천연물화학 총론 ====================
    {
        "id": "concept_np_lead_compounds",
        "subject": "natprod",
        "subject_label": "천연물화학 총론",
        "title": "선도화합물 (Leading Compound) → 합성의약품 총정리",
        "summary_rows": [
            ["선도화합물 정의", "우수한 의약품 개발을 위해 구조상·약리작용의 출발점이 되는 기본 천연 생리활성 화합물"],
            ["Khellin (Ammi visnaga)", "→ Carbocromene, Efloxate (관상혈관 확장제)"],
            ["Dicoumarol", "→ Warfarin (경구용 항응고제)"],
            ["Cocaine", "→ Procaine, Lidocaine (국소마취제)"],
            ["Morphine", "→ Pethidine(Meperidine), Dextromethorphan, Methadone (진통·진해제)"],
            ["Salicin", "→ Aspirin (Acetylsalicylic acid, 해열진통소염제)"],
            ["Atropine / Physostigmine", "Atropine → Homatropine / Physostigmine → Neostigmine, Pyridostigmine"],
            ["Quinine / Ephedrine", "Quinine → Chloroquine(항말라리아) / Ephedrine → Amphetamine, Salbutamol"],
        ],
        "keywords": [
            "선도화합물", "선도물질", "leading compound", "carbocromene", "efloxate", "khellin",
            "warfarin", "dicoumarol", "procaine", "dextromethorphan", "neostigmine", "aspirin", "chloroquine", "합성의약품",
        ],
    },
    {
        "id": "concept_np_biosynthesis",
        "subject": "natprod",
        "subject_label": "천연물화학 총론",
        "title": "천연물 3대 생합성 경로 (MVA · Acetate-Malonate · Shikimate)",
        "summary_rows": [
            ["Mevalonate (MVA / Isoprenoid) 경로", "Acetyl-CoA → HMG-CoA → Mevalonic acid → IPP ⇄ DMAPP(DAPP, isomerase) → GPP(C10 모노) → FPP(C15 세스퀴) → GGPP(C20 디) → Squalene(C30 트리테르펜/스테로이드) / Carotenoid(C40)"],
            ["Acetate-Malonate (Polyketide) 경로", "Acetyl-CoA + Malonyl-CoA 반복 축합 → (환원 O) 지방산·프로스타노이드 / (β-ketone 환원 X) 방향족 Polyketide·안트라퀴논·퀴논류"],
            ["Shikimic acid 경로", "PEP + Erythrose-4-P → Shikimic acid → Chorismic acid → 방향족 아미노산(Phe·Tyr·Trp) → C6-C3 페닐프로파노이드·쿠마린·리그난·탄닌"],
            ["복합 경로 (Shikimate + Acetate)", "플라보노이드(C6-C3-C6: A환 Acetate-Malonate + B/C환 Shikimate), 스틸벤"],
            ["아미노산 경로 (알칼로이드)", "Ornithine(트로판·피롤리딘), Lysine(피페리딘·퀴놀리지딘), Phe/Tyr(이소퀴놀린·벤질이소퀴놀린), Trp(인돌·퀴놀린)"],
        ],
        "keywords": [
            "생합성", "mevalonate", "mevalonic", "mva", "ipp", "dmapp", "dapp", "gpp", "fpp", "ggpp", "isomerase",
            "acetate-malonate", "malonyl", "acetyl-coa", "polyketide", "폴리케타이드", "shikimate", "shikimic", "시키메이트",
            "전구체", "생합성 경로", "경로", "이소프렌", "isoprene", "ornithine", "lysine", "tryptophan", "phenylalanine",
        ],
    },
    {
        "id": "concept_np_extraction",
        "subject": "natprod",
        "subject_label": "천연물화학 총론",
        "title": "천연물 추출 · 용매 극성 · 분리·정제 (크로마토그래피)",
        "summary_rows": [
            ["용매 극성 순서 (낮음 → 높음)", "석유에테르 / Hexane < Benzene < CHCl₃ / CH₂Cl₂ < Ether < Ethyl acetate < Acetone < n-BuOH < EtOH < MeOH < H₂O"],
            ["추출 원리", "비이온화 중성물질 → 비극성 용매로 추출 용이 / 당·배당체·염 형태 → 극성 용매(물·메탄올)에 용해 / 알칼로이드: 염기성에서 유리형(유기용매 추출), 산성에서 염(수층 이동)"],
            ["크로마토그래피 비교", "순상(실리카겔, 극성 고정상 → 비극성 먼저 용출) vs 역상(ODS/C18, 비극성 고정상 → 극성 먼저 용출) / HPLC(비휘발성·열불안정 가능) vs GC(휘발성·유도체화 필요) / 겔여과(분자량 큰 것 먼저 용출)"],
            ["화학분류학", "형태학 분류의 한계를 보완해 화학성분 분포로 식물 유연관계·진화계통 규명"],
        ],
        "keywords": [
            "추출", "용매", "극성", "hexane", "chloroform", "ether", "methanol", "크로마토그래피",
            "hplc", "tlc", "gc", "실리카", "역상", "순상", "분리", "정제", "화학분류학", "분배", "용출",
        ],
    },
    {
        "id": "concept_np_spectroscopy",
        "subject": "natprod",
        "subject_label": "천연물화학 총론",
        "title": "천연물 구조 결정 분광법 (IR · UV · NMR · MS)",
        "summary_rows": [
            ["IR (적외선 분광법)", "분자 내 신축진동·변각진동 이용 → 관능기(-OH, C=O, -NH, 벤젠고리) 존재 확인 + 지문영역(1500 cm⁻¹ 이하) 비교"],
            ["UV-Vis (자외가시부)", "π→π*, n→π* 전자 전이 → 공액 이중결합(발색단)·방향족 고리·플라보노이드 구조 판별"],
            ["NMR (핵자기공명)", "¹H-NMR(화학적 이동 δ, 적분비, 스핀-스핀 갈라짐 J값으로 인접 수소·입체배치 결정) / ¹³C-NMR(탄소 골격·개수 확인)"],
            ["MS (질량분석법)", "분자량(M⁺), 고분해능 MS(분자식 결정), 조각이온(fragmentation) 패턴 분석"],
        ],
        "keywords": [
            "스펙트럼", "분광", "적외선", "자외선", "진동", "신축", "변각", "관능기", "지문",
            "nmr", "ir", "uv", "ms", "질량", "화학적 이동", "커플링", "공액", "흡광도", "선광도", "원소 분석",
        ],
    },
    {
        "id": "concept_np_structure_classes",
        "subject": "natprod",
        "subject_label": "천연물화학 총론",
        "title": "당류 · 지질 · 테르펜 · 스테로이드 · 알칼로이드 구조 총론",
        "summary_rows": [
            ["당류 입체화학", "D-계열 Pyranose ⁴C₁ 의자형에서 anomer OH가 equatorial이면 β-anomer, axial이면 α-anomer / 환원당(유리 헤미아세탈 OH 존재)"],
            ["테르펜 탄소수", "Hemiterpene(C5), Monoterpene(C10), Sesquiterpene(C15), Diterpene(C20), Sesterterpene(C25), Triterpene(C30), Tetraterpene/Carotenoid(C40)"],
            ["강심배당체 구조", "C23 Cardenolide(5원 불포화 락톤: 디기탈리스) vs C24 Bufadienolide(6원 불포화 락톤: 섬수), A/B cis · B/C trans · C/D cis, 14β-OH, 3β-당결합"],
            ["지방산 · 프로스타노이드", "필수지방산(Linoleic C18:2, Linolenic C18:3, Arachidonic C20:4 → COX→PG/TX, LOX→LT)"],
            ["알칼로이드 정의", "질소(N) 원자 함유 염기성 함질소 유기화합물 (진정/원시/위 알칼로이드 구분)"],
        ],
        "keywords": [
            "anomer", "pyranose", "단당", "이당", "다당", "환원당", "배당체", "glycoside", "지방산", "포화", "불포화",
            "arachidonic", "prostaglandin", "테르펜", "terpene", "스테로이드", "steroid", "사포닌", "saponin",
            "강심", "락톤", "lactone", "알칼로이드", "alkaloid", "플라보노이드", "flavonoid", "쿠마린", "coumarin", "리그난", "탄닌", "퀴논",
        ],
    },
    {
        "id": "concept_np_general",
        "subject": "natprod",
        "subject_label": "천연물화학 총론",
        "title": "천연물화학 기타 일반이론 문항",
        "summary_rows": [
            ["기타 출제 포인트", "특수 천연물 유래 항생제·비타민·해양천연물·효소·기타 구조식 기출 문항 모음"],
        ],
        "keywords": [],  # fallback for natprod
    },
]


def main():
    data = json.load(open(UNIFIED_PATH, encoding="utf-8"))
    qs = data["questions"]

    # Collect every question linked to ANY Drug (215), Core Chemical (59), OR NP Compound (267)
    np_linked = set()
    for np in data.get("np_compounds", []):
        for qids in np.get("related_questions", {}).values():
            np_linked.update(qids)

    true_unlinked = {"pharmacognosy": [], "botany": [], "natprod": []}
    for qid, q in qs.items():
        if not q["is_linked"] and qid not in np_linked:
            true_unlinked[q["subject"]].append(qid)

    # Update standalone.unlinked_questions strictly to truly unlinked questions!
    data["standalone"]["unlinked_questions"] = true_unlinked
    data["stats"]["linked_questions"] = len(qs) - sum(len(v) for v in true_unlinked.values())
    data["stats"]["unlinked_questions"] = {k: len(v) for k, v in true_unlinked.items()}

    # Build concept cards & assign every truly unlinked question to its best matching concept card
    cards = []
    by_subj = {"pharmacognosy": [], "botany": [], "natprod": []}
    for cdef in CONCEPT_DEFS:
        card = {
            "id": cdef["id"],
            "subject": cdef["subject"],
            "subject_label": cdef["subject_label"],
            "title": cdef["title"],
            "summary_rows": cdef["summary_rows"],
            "question_ids": [],
        }
        cards.append((card, cdef["keywords"]))
        by_subj[cdef["subject"]].append((card, cdef["keywords"]))

    for subj, qids in true_unlinked.items():
        subj_cards = by_subj[subj]
        specific_cards = [(c, kw) for c, kw in subj_cards if kw]
        fallback_card = next((c for c, kw in subj_cards if not kw), subj_cards[-1][0])

        for qid in qids:
            q = qs[qid]
            txt = f"{q['front']}\n{q['back']}".lower()
            best_card = None
            best_score = 0
            for c, kws in specific_cards:
                score = sum(1 for kw in kws if kw in txt)
                if score > best_score:
                    best_score = score
                    best_card = c
            target = best_card if best_card else fallback_card
            target["question_ids"].append(qid)

    # Keep only non-empty concept cards
    final_cards = [c for c, _ in cards if c["question_ids"]]
    data["standalone"]["concept_cards"] = final_cards
    data["stats"]["standalone_concept_cards"] = len(final_cards)

    with open(UNIFIED_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print("=== STANDALONE CONCEPT CARDS BUILT ===")
    print("Total linked (Drug+Chem+NP):", data["stats"]["linked_questions"], "/", len(qs))
    print("Total truly unlinked:", sum(len(v) for v in true_unlinked.values()), data["stats"]["unlinked_questions"])
    for c in final_cards:
        print(f"  [{c['subject_label']}] {c['title']} -> {len(c['question_ids'])}문항")


if __name__ == "__main__":
    main()
