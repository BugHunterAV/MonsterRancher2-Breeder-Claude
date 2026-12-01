# scripts/build_mr2_data.py
# Gera js/variations_data.js a partir dos CSVs oficiais (MIT) de mikebm94/mr2dx-data
from __future__ import annotations

import csv
import io
import json
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT_DIR / "js" / "variations_data.js"
BASE_URL = "https://raw.githubusercontent.com/mikebm94/mr2dx-data/main/data/csv/"


def fetch_csv(filename: str) -> list[dict[str, str]]:
    url = f"{BASE_URL}{filename}"
    req = urllib.request.Request(url, headers={"User-Agent": "MR2-Breeder-Builder/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        text = resp.read().decode("utf-8")
    return list(csv.DictReader(io.StringIO(text)))


def main() -> None:
    breeds_rows = fetch_csv("Breeds.csv")
    baselines_rows = fetch_csv("Baselines.csv")
    mtypes_rows = fetch_csv("MonsterTypes.csv")
    mt_base_rows = fetch_csv("MonsterTypes_Baselines.csv")

    breeds = {int(r["BreedId"]): r["BreedName"] for r in breeds_rows}
    blood_strength = {r["BreedName"]: int(r["BloodStrength"]) for r in breeds_rows}
    if len(breeds) != 38:
        raise RuntimeError(f"Esperadas 38 raças, encontrado {len(breeds)}")

    baselines = {}
    for r in baselines_rows:
        m_id = int(r["MainBreedId"])
        s_id = int(r["SubBreedId"])
        baselines[(m_id, s_id)] = {
            "lifespan": int(r["Lifespan"]),
            "nature": int(r["Nature"]),
            "growthId": int(r["GrowthTypeId"]),
            "baseline": [
                int(r["Lif"]),
                int(r["Pow"]),
                int(r["IQ"]),
                int(r["Ski"]),
                int(r["Spd"]),
                int(r["Def"]),
            ],
            "gains": [
                int(r["LifGainLvl"]),
                int(r["PowGainLvl"]),
                int(r["IQGainLvl"]),
                int(r["SkiGainLvl"]),
                int(r["SpdGainLvl"]),
                int(r["DefGainLvl"]),
            ],
            "arenaSpeed": int(r["ArenaSpeedLvl"]),
            "framesPerGut": int(r["FramesPerGut"]),
        }

    mt_base_map = {}
    for r in mt_base_rows:
        mt_base_map[int(r["MonsterTypeId"])] = (int(r["MainBreedId"]), int(r["SubBreedId"]))

    variations = []
    pure_breed_stats = {}

    for r in mtypes_rows:
        mt_id = int(r["MonsterTypeId"])
        card = int(r["CardNumber"])
        main_id = int(r["MainBreedId"])
        sub_raw = r["SubBreedId"].strip()
        is_rare = (sub_raw == "")
        main_name = breeds[main_id]

        if is_rare:
            sub_name = "???"
            sub_key = f"???#{mt_id}"
            b_main_id, b_sub_id = mt_base_map[mt_id]
            bl = baselines[(b_main_id, b_sub_id)]
        else:
            sub_id = int(sub_raw)
            sub_name = breeds[sub_id]
            sub_key = sub_name
            bl = baselines[(main_id, sub_id)]

        is_pure = (not is_rare) and (main_name == sub_name)
        key = f"{main_name}|{sub_key}"
        base_arr = bl["baseline"]
        gains_arr = bl["gains"]

        entry = {
            "id": mt_id,
            "card": card,
            "main": main_name,
            "sub": sub_name,
            "subKey": sub_key,
            "key": key,
            "name": r["MonsterTypeName"].strip(),
            "isPure": is_pure,
            "isRare": is_rare,
            "baseline": base_arr,
            "gains": gains_arr,
            "lifespan": bl["lifespan"],
            "nature": bl["nature"],
            "growthId": bl["growthId"],
            "arenaSpeed": bl["arenaSpeed"],
            "framesPerGut": bl["framesPerGut"],
            "bloodStrength": blood_strength[main_name],
            "baseTotal": sum(base_arr),
            "gainTotal": sum(gains_arr),
        }
        variations.append(entry)

        if is_pure:
            pure_breed_stats[main_name] = {
                "baseline": base_arr,
                "gains": gains_arr,
                "lifespan": bl["lifespan"],
                "nature": bl["nature"],
                "growthId": bl["growthId"],
                "arenaSpeed": bl["arenaSpeed"],
                "framesPerGut": bl["framesPerGut"],
                "bloodStrength": blood_strength[main_name],
            }

    if len(variations) != 415:
        raise RuntimeError(f"Esperadas 415 variações, encontrado {len(variations)}")
    if len(pure_breed_stats) != 38:
        raise RuntimeError(f"Esperadas 38 puras, encontrado {len(pure_breed_stats)}")

    variations_json = json.dumps(variations, ensure_ascii=False, separators=(",", ":"))
    pure_json = json.dumps(pure_breed_stats, ensure_ascii=False, separators=(",", ":"))

    js_content = f"""// variations_data.js — Base oficial das 415 variações de Monster Rancher 2 DX (MIT: mikebm94/mr2dx-data)
// Gerado automaticamente por scripts/build_mr2_data.py — não editar manualmente.
(function (root) {{
    'use strict';

    const GROWTH_TYPES = {{
        1: 'Normal',
        2: 'Precoce',
        3: 'Tardio',
        4: 'Sustentado'
    }};

    const VARIATIONS = {variations_json};

    const PURE_BREED_STATS = {pure_json};

    const VARIATIONS_BY_KEY = Object.create(null);
    const VARIATIONS_BY_ID = Object.create(null);
    const VARIATIONS_BY_MAIN = Object.create(null);
    const VALID_SUBS_BY_MAIN = Object.create(null);
    const RARES_BY_MAIN = Object.create(null);

    for (let i = 0; i < VARIATIONS.length; i++) {{
        const v = VARIATIONS[i];
        VARIATIONS_BY_KEY[v.key] = v;
        VARIATIONS_BY_ID[v.id] = v;
        if (!VARIATIONS_BY_MAIN[v.main]) VARIATIONS_BY_MAIN[v.main] = [];
        VARIATIONS_BY_MAIN[v.main].push(v);

        if (v.isRare) {{
            if (!RARES_BY_MAIN[v.main]) RARES_BY_MAIN[v.main] = [];
            RARES_BY_MAIN[v.main].push(v);
        }} else {{
            if (!VALID_SUBS_BY_MAIN[v.main]) VALID_SUBS_BY_MAIN[v.main] = [];
            VALID_SUBS_BY_MAIN[v.main].push(v.sub);
        }}
    }}

    for (const main in VARIATIONS_BY_MAIN) {{
        VARIATIONS_BY_MAIN[main].sort((a, b) => {{
            if (a.isPure !== b.isPure) return a.isPure ? -1 : 1;
            if (a.isRare !== b.isRare) return a.isRare ? 1 : -1;
            if (a.isRare && b.isRare) return a.card - b.card;
            return a.sub.localeCompare(b.sub);
        }});
    }}

    for (const main in VALID_SUBS_BY_MAIN) {{
        VALID_SUBS_BY_MAIN[main].sort((a, b) => {{
            if (a === main) return -1;
            if (b === main) return 1;
            return a.localeCompare(b);
        }});
    }}

    function isRareSubKey(sub) {{
        return typeof sub === 'string' && sub.startsWith('???');
    }}

    function hasValidCombo(main, sub) {{
        if (!main) return false;
        const effSub = sub || main;
        if (isRareSubKey(effSub)) return false;
        return Boolean(VARIATIONS_BY_KEY[`${{main}}|${{effSub}}`]);
    }}

    function getVariation(main, sub) {{
        if (!main) return null;
        if (!sub || sub === main) {{
            return VARIATIONS_BY_KEY[`${{main}}|${{main}}`] || null;
        }}
        if (sub === '???') {{
            const list = RARES_BY_MAIN[main];
            return list && list.length ? list[0] : null;
        }}
        return VARIATIONS_BY_KEY[`${{main}}|${{sub}}`] || null;
    }}

    function formatNatureLabel(n) {{
        const val = Number(n) || 0;
        if (val >= 60) return 'Muito Bom';
        if (val >= 20) return 'Bom';
        if (val <= -60) return 'Muito Mau';
        if (val <= -20) return 'Mau';
        return 'Neutro';
    }}

    function formatGrowthLabel(id) {{
        return GROWTH_TYPES[id] || 'Normal';
    }}

    const VARIATIONS_EXPORTS = {{
        GROWTH_TYPES,
        VARIATIONS,
        PURE_BREED_STATS,
        VARIATIONS_BY_KEY,
        VARIATIONS_BY_ID,
        VARIATIONS_BY_MAIN,
        VALID_SUBS_BY_MAIN,
        RARES_BY_MAIN,
        isRareSubKey,
        hasValidCombo,
        getVariation,
        formatNatureLabel,
        formatGrowthLabel
    }};

    if (typeof module !== 'undefined' && module.exports) {{
        module.exports = VARIATIONS_EXPORTS;
    }}
    if (root) {{
        Object.assign(root, VARIATIONS_EXPORTS);
    }}
}})(typeof window !== 'undefined' ? window : globalThis);
"""
    OUT_PATH.write_text(js_content, encoding="utf-8")
    rare_count = sum(1 for v in variations if v["isRare"])
    hybrid_count = sum(1 for v in variations if not v["isRare"] and not v["isPure"])
    print(f"OK: {len(variations)} variacoes geradas (38 puras, {hybrid_count} hibridos, {rare_count} raros ???) -> {OUT_PATH}")


if __name__ == "__main__":
    main()
