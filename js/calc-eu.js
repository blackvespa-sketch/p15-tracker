// js/calc-eu.js (V6.36 IIFE-isolated module)
(function() {
const D2_EU_PRICING = {
  "meta": {
    "title": "D-2 日、美/加、港陸以外地區 外銷冷軋鋼捲加價表",
    "effectiveDate": "2026-12-04",
    "currency": "USD/MT"
  },
  "widthBrackets": [
    {
      "minW": 780,
      "maxW": 843,
      "incMax": false,
      "label": "780 ≤ W < 843 mm"
    },
    {
      "minW": 843,
      "maxW": 1050,
      "incMax": false,
      "label": "843 ≤ W < 1050 mm"
    },
    {
      "minW": 1050,
      "maxW": 1250,
      "incMax": false,
      "label": "1050 ≤ W < 1250 mm"
    },
    {
      "minW": 1250,
      "maxW": 1550,
      "incMax": false,
      "label": "1250 ≤ W < 1550 mm"
    },
    {
      "minW": 1550,
      "maxW": 1880,
      "incMax": true,
      "label": "1550 ≤ W ≤ 1880 mm"
    }
  ],
  "sizeMatrix": [
    {
      "minT": 0.2,
      "maxT": 0.22,
      "incMax": false,
      "label": "0.20 ≤ T < 0.22 mm",
      "extras": [
        null,
        94,
        87,
        null,
        null
      ]
    },
    {
      "minT": 0.22,
      "maxT": 0.24,
      "incMax": false,
      "label": "0.22 ≤ T < 0.24 mm",
      "extras": [
        null,
        87,
        81,
        null,
        null
      ]
    },
    {
      "minT": 0.24,
      "maxT": 0.26,
      "incMax": false,
      "label": "0.24 ≤ T < 0.26 mm",
      "extras": [
        null,
        82,
        77,
        null,
        null
      ]
    },
    {
      "minT": 0.26,
      "maxT": 0.28,
      "incMax": false,
      "label": "0.26 ≤ T < 0.28 mm",
      "extras": [
        null,
        77,
        73,
        null,
        null
      ]
    },
    {
      "minT": 0.28,
      "maxT": 0.3,
      "incMax": false,
      "label": "0.28 ≤ T < 0.30 mm",
      "extras": [
        null,
        73,
        69,
        null,
        null
      ]
    },
    {
      "minT": 0.3,
      "maxT": 0.32,
      "incMax": false,
      "label": "0.30 ≤ T < 0.32 mm",
      "extras": [
        null,
        69,
        65,
        71,
        null
      ]
    },
    {
      "minT": 0.32,
      "maxT": 0.35,
      "incMax": false,
      "label": "0.32 ≤ T < 0.35 mm",
      "extras": [
        null,
        61,
        56,
        62,
        null
      ]
    },
    {
      "minT": 0.35,
      "maxT": 0.4,
      "incMax": false,
      "label": "0.35 ≤ T < 0.40 mm",
      "extras": [
        null,
        58,
        53,
        59,
        null
      ]
    },
    {
      "minT": 0.4,
      "maxT": 0.45,
      "incMax": false,
      "label": "0.40 ≤ T < 0.45 mm",
      "extras": [
        61,
        55,
        50,
        56,
        null
      ]
    },
    {
      "minT": 0.45,
      "maxT": 0.5,
      "incMax": false,
      "label": "0.45 ≤ T < 0.50 mm",
      "extras": [
        58,
        52,
        47,
        53,
        null
      ]
    },
    {
      "minT": 0.5,
      "maxT": 0.55,
      "incMax": false,
      "label": "0.50 ≤ T < 0.55 mm",
      "extras": [
        55,
        49,
        44,
        50,
        62
      ]
    },
    {
      "minT": 0.55,
      "maxT": 0.6,
      "incMax": false,
      "label": "0.55 ≤ T < 0.60 mm",
      "extras": [
        50,
        44,
        40,
        46,
        55
      ]
    },
    {
      "minT": 0.6,
      "maxT": 0.7,
      "incMax": false,
      "label": "0.60 ≤ T < 0.70 mm",
      "extras": [
        41,
        35,
        30,
        36,
        44
      ]
    },
    {
      "minT": 0.7,
      "maxT": 0.8,
      "incMax": false,
      "label": "0.70 ≤ T < 0.80 mm",
      "extras": [
        35,
        29,
        25,
        30,
        38
      ]
    },
    {
      "minT": 0.8,
      "maxT": 0.9,
      "incMax": false,
      "label": "0.80 ≤ T < 0.90 mm",
      "extras": [
        24,
        18,
        15,
        19,
        27
      ]
    },
    {
      "minT": 0.9,
      "maxT": 1.0,
      "incMax": false,
      "label": "0.90 ≤ T < 1.00 mm",
      "extras": [
        16,
        10,
        8,
        12,
        19
      ]
    },
    {
      "minT": 1.0,
      "maxT": 1.75,
      "incMax": true,
      "label": "1.00 ≤ T ≤ 1.75 mm",
      "extras": [
        15,
        9,
        0,
        5,
        10
      ]
    },
    {
      "minT": 1.75,
      "maxT": 2.5,
      "incMax": true,
      "label": "1.75 < T ≤ 2.50 mm",
      "extras": [
        19,
        13,
        3,
        8,
        13
      ]
    },
    {
      "minT": 2.5,
      "maxT": 2.99,
      "incMax": true,
      "label": "2.50 < T ≤ 2.99 mm",
      "extras": [
        21,
        15,
        5,
        10,
        null
      ]
    },
    {
      "minT": 2.99,
      "maxT": 3.25,
      "incMax": true,
      "label": "2.99 < T ≤ 3.25 mm",
      "extras": [
        26,
        20,
        9,
        16,
        null
      ]
    },
    {
      "minT": 3.25,
      "maxT": 3.53,
      "incMax": true,
      "label": "3.25 < T ≤ 3.53 mm",
      "extras": [
        null,
        30,
        null,
        null,
        null
      ]
    }
  ],
  "grades": [
    {
      "code": "DC01",
      "name": "EN 10130 DC01",
      "cat": "CQ",
      "UE": 0,
      "GP": 13
    },
    {
      "code": "DC01EK",
      "name": "EN 10209 DC01EK",
      "cat": "SPP",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "DC03",
      "name": "EN 10130 DC03",
      "cat": "DQ",
      "UE": 10,
      "GP": 23
    },
    {
      "code": "DC04",
      "name": "EN 10130 DC04",
      "cat": "DDQ_TI",
      "UE": 16,
      "GP": 29
    },
    {
      "code": "DC04ED",
      "name": "EN 10209 DC04ED",
      "cat": "SPP",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "DC04EK",
      "name": "EN 10209 DC04EK",
      "cat": "SPP",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "DC05",
      "name": "EN 10130 DC05",
      "cat": "DDQ_TI",
      "UE": 35,
      "GP": 48
    },
    {
      "code": "DC06",
      "name": "EN 10130 DC06 (IF)",
      "cat": "SEDDQ",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "DC07",
      "name": "EN 10130 DC07 (IF)",
      "cat": "SEDDQ",
      "UE": 60,
      "GP": 73
    },
    {
      "code": "DC04_C490M",
      "name": "EN DC04 C490M",
      "cat": "DDQ_TI",
      "UE": 105,
      "GP": 118
    },
    {
      "code": "HC180B",
      "name": "EN 10268 HC180B",
      "cat": "HSLAS50",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "HC220B",
      "name": "EN 10268 HC220B",
      "cat": "HSLAS50",
      "UE": 65,
      "GP": 78
    },
    {
      "code": "HC220Y",
      "name": "EN 10268 HC220Y",
      "cat": "HSLAS50",
      "UE": 25,
      "GP": 38
    },
    {
      "code": "HC260Y",
      "name": "EN 10268 HC260Y",
      "cat": "HSLAS50",
      "UE": 40,
      "GP": 53
    },
    {
      "code": "HC220P",
      "name": "EN 10268 HC220P",
      "cat": "HSLAS50",
      "UE": 25,
      "GP": 38
    },
    {
      "code": "HC240LA",
      "name": "EN 10268 HC240LA",
      "cat": "HSLAS50",
      "UE": 25,
      "GP": 38
    },
    {
      "code": "HC260LA",
      "name": "EN 10268 HC260LA",
      "cat": "HSLAS50",
      "UE": 25,
      "GP": 38
    },
    {
      "code": "H280LA",
      "name": "EN 10268 H280LA",
      "cat": "HSLAS50",
      "UE": 35,
      "GP": 48
    },
    {
      "code": "HC300LA",
      "name": "EN 10268 HC300LA",
      "cat": "HSLAS50",
      "UE": 35,
      "GP": 48
    },
    {
      "code": "H320LA",
      "name": "EN 10268 H320LA",
      "cat": "HSLAS50",
      "UE": 45,
      "GP": 58
    },
    {
      "code": "HC340LA",
      "name": "EN 10268 HC340LA",
      "cat": "HSLAS50",
      "UE": 55,
      "GP": 68
    },
    {
      "code": "H360LA",
      "name": "EN 10268 H360LA",
      "cat": "HSLAS55",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "HC380LA",
      "name": "EN 10268 HC380LA",
      "cat": "HSLAS55",
      "UE": 60,
      "GP": 73
    },
    {
      "code": "H400LA",
      "name": "EN 10268 H400LA",
      "cat": "HSLAS60",
      "UE": 65,
      "GP": 78
    },
    {
      "code": "HC420LA",
      "name": "EN 10268 HC420LA",
      "cat": "HSLAS60",
      "UE": 85,
      "GP": 98
    },
    {
      "code": "HCT980X",
      "name": "EN 10338 HCT980X",
      "cat": "HSLAS60",
      "UE": 240,
      "GP": 253
    },
    {
      "code": "SPCC_CQ1",
      "name": "JIS SPCC (CQ1)",
      "cat": "CQ",
      "UE": -10,
      "GP": 3
    },
    {
      "code": "SPCC_CQS",
      "name": "JIS SPCC (CQS)",
      "cat": "CQ",
      "UE": -5,
      "GP": 8
    },
    {
      "code": "SPCC_CQ2",
      "name": "JIS SPCC (CQ2)",
      "cat": "CQ",
      "UE": 0,
      "GP": 13
    },
    {
      "code": "SPCCT_CQ1",
      "name": "JIS SPCCT (CQ1)",
      "cat": "CQ",
      "UE": 0,
      "GP": 13
    },
    {
      "code": "SPCCT_CQS",
      "name": "JIS SPCCT (CQS)",
      "cat": "CQ",
      "UE": 5,
      "GP": 18
    },
    {
      "code": "SPCCT_CQ2",
      "name": "JIS SPCCT (CQ2)",
      "cat": "CQ",
      "UE": 10,
      "GP": 23
    },
    {
      "code": "SPCD",
      "name": "JIS SPCD",
      "cat": "DQ",
      "UE": 12,
      "GP": 25
    },
    {
      "code": "SPCE_SD",
      "name": "JIS SPCE-SD / CUST SPCE-SD",
      "cat": "DDQ_TI",
      "UE": 18,
      "GP": 31
    },
    {
      "code": "SPCEN",
      "name": "JIS SPCEN / SPCF",
      "cat": "DDQ_TI",
      "UE": 28,
      "GP": 41
    },
    {
      "code": "SPCG",
      "name": "JIS SPCG",
      "cat": "SEDDQ",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "SPCG_MR",
      "name": "JIS SPCG MR",
      "cat": "SEDDQ",
      "UE": 57,
      "GP": 70
    },
    {
      "code": "SPFC340",
      "name": "JIS SPFC340",
      "cat": "SPFC340",
      "UE": 20,
      "GP": 33
    },
    {
      "code": "SPFC370",
      "name": "JIS SPFC370",
      "cat": "SPFC370",
      "UE": 30,
      "GP": 43
    },
    {
      "code": "SPFC390",
      "name": "JIS SPFC390",
      "cat": "SPFC390",
      "UE": 40,
      "GP": 53
    },
    {
      "code": "SPFC440",
      "name": "JIS SPFC440",
      "cat": "SPFC440",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "SPFC490",
      "name": "JIS SPFC490",
      "cat": "HSLAS50",
      "UE": 70,
      "GP": 83
    },
    {
      "code": "SPFC540",
      "name": "JIS SPFC540",
      "cat": "HSLAS55",
      "UE": 80,
      "GP": 93
    },
    {
      "code": "SPFC590",
      "name": "JIS SPFC590",
      "cat": "HSLAS60",
      "UE": 85,
      "GP": 98
    },
    {
      "code": "S35CM",
      "name": "JIS S35CM",
      "cat": "S45CM",
      "UE": 80,
      "GP": 93
    },
    {
      "code": "S45CM",
      "name": "JIS S45CM",
      "cat": "S45CM",
      "UE": 110,
      "GP": 123
    },
    {
      "code": "S50CM",
      "name": "JIS S50CM",
      "cat": "S50CM",
      "UE": 150,
      "GP": 163
    },
    {
      "code": "S55CM",
      "name": "JIS S55CM",
      "cat": "S50CM",
      "UE": 165,
      "GP": null
    },
    {
      "code": "S60CM",
      "name": "JIS S60CM",
      "cat": "S60CM",
      "UE": 189,
      "GP": 202
    },
    {
      "code": "S65CM",
      "name": "JIS S65CM",
      "cat": "S60CM",
      "UE": 189,
      "GP": 202
    },
    {
      "code": "SPP",
      "name": "JIS SPP (搪瓷鋼片)",
      "cat": "SPP",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "SPPD",
      "name": "JIS SPPD (深衝搪瓷鋼片)",
      "cat": "SPP",
      "UE": 42,
      "GP": 55
    },
    {
      "code": "SPA_C",
      "name": "JIS SPA-C (耐候鋼)",
      "cat": "HSLAS50",
      "UE": 108,
      "GP": 121
    },
    {
      "code": "CM1",
      "name": "CSC CM1",
      "cat": "CQ",
      "UE": 0,
      "GP": 13
    },
    {
      "code": "HS840",
      "name": "CSC HS840",
      "cat": "HSLAS50",
      "UE": 33,
      "GP": 46
    },
    {
      "code": "SL250Y",
      "name": "CSC SL 250Y",
      "cat": "SL250",
      "UE": 40,
      "GP": 53
    },
    {
      "code": "SL330Y",
      "name": "CSC SL 330Y",
      "cat": "SL330",
      "UE": 42,
      "GP": 55
    },
    {
      "code": "CB270TE",
      "name": "CSC CB270TE",
      "cat": "DQ",
      "UE": 12,
      "GP": 25
    },
    {
      "code": "CW205YE",
      "name": "CSC CW205YE",
      "cat": "DQ",
      "UE": 25,
      "GP": 38
    },
    {
      "code": "CF340R",
      "name": "CSC CF340R",
      "cat": "SPFC340",
      "UE": 20,
      "GP": 33
    },
    {
      "code": "CF370R",
      "name": "CSC CF370R",
      "cat": "SPFC370",
      "UE": 30,
      "GP": 43
    },
    {
      "code": "CF390R",
      "name": "CSC CF390R",
      "cat": "SPFC390",
      "UE": 40,
      "GP": 53
    },
    {
      "code": "CR500LA",
      "name": "CSC CR500LA",
      "cat": "HSLAS60",
      "UE": 150,
      "GP": 163
    },
    {
      "code": "ASTM_CS",
      "name": "ASTM A1008 CS TYPE A/B/C",
      "cat": "CQ",
      "UE": 0,
      "GP": 6
    },
    {
      "code": "ASTM_DS",
      "name": "ASTM A1008 DS-A/B",
      "cat": "DQ",
      "UE": 12,
      "GP": 25
    },
    {
      "code": "ASTM_DDS",
      "name": "ASTM A1008 DDS",
      "cat": "DDQ_TI",
      "UE": 28,
      "GP": 41
    },
    {
      "code": "ASTM_EDDS",
      "name": "ASTM A1008 EDDS",
      "cat": "DDQ_TI",
      "UE": 50,
      "GP": 63
    },
    {
      "code": "HSLAS50",
      "name": "ASTM A1008 HSLAS Gr.50",
      "cat": "HSLAS50",
      "UE": 55,
      "GP": null
    },
    {
      "code": "HSLAS55",
      "name": "ASTM A1008 HSLAS Gr.55",
      "cat": "HSLAS55",
      "UE": 60,
      "GP": null
    },
    {
      "code": "HSLAS60",
      "name": "ASTM A1008 HSLAS Gr.60",
      "cat": "HSLAS60",
      "UE": 85,
      "GP": null
    },
    {
      "code": "SAE1008",
      "name": "SAE 1008",
      "cat": "CQ",
      "UE": 0,
      "GP": null
    },
    {
      "code": "SAE1010",
      "name": "SAE 1010",
      "cat": "CQ",
      "UE": 2,
      "GP": 15
    },
    {
      "code": "SAE1012",
      "name": "SAE 1012",
      "cat": "CQ",
      "UE": 3,
      "GP": 16
    },
    {
      "code": "SAE1017",
      "name": "SAE 1017",
      "cat": "CQ",
      "UE": 10,
      "GP": 23
    },
    {
      "code": "SAE1022",
      "name": "SAE 1022",
      "cat": "CQ",
      "UE": 20,
      "GP": null
    },
    {
      "code": "SAE1030",
      "name": "SAE 1030",
      "cat": "S45CM",
      "UE": 54,
      "GP": null
    },
    {
      "code": "SAE1050",
      "name": "SAE 1050",
      "cat": "S50CM",
      "UE": 150,
      "GP": 163
    }
  ],
  "roughnessExtras": {
    "35": {
      "label": "Code 38/35",
      "extra": 0
    },
    "25": {
      "label": "Code 25",
      "extra": 4
    },
    "2C": {
      "label": "Code 2C(R2C)",
      "extra": 4
    },
    "29": {
      "label": "Code 29",
      "extra": 6
    },
    "20": {
      "label": "Code 20",
      "extra": 8
    }
  },
  "processExtras": {
    "Thickness 1/4 JIS Table A*": 7,
    "Width B Table": 5,
    "Flatness B Table": 7,
    "2D/4D Hardness": 20,
    "8D Hardness": 10,
    "1D (Full Hard)": -10,
    "ASCF (含尺寸6折)": -30,
    "包裝碼 5PB16 (內徑全寬紙套筒)": 4,
    "包裝碼 5PB68": 5,
    "包裝碼 5PB35": 1
  }
};
window.D2_EU_PRICING = D2_EU_PRICING;
function lookupD2SizeExtra(thickMm, widthMm, isAscf) {
  const wIdx = D2_EU_PRICING.widthBrackets.findIndex(w => widthMm >= w.minW - 0.1 && (w.incMax ? widthMm <= w.maxW + 0.1 : widthMm < w.maxW - 0.05));
  const tRow = D2_EU_PRICING.sizeMatrix.find(t => thickMm >= t.minT - 0.0005 && (t.incMax ? thickMm <= t.maxT + 0.0005 : thickMm < t.maxT - 0.0005));
  if (wIdx === -1 || !tRow || tRow.extras[wIdx] == null) return { extra: 0, label: "超出 D-2 矩陣" };
  const raw = tRow.extras[wIdx];
  return { extra: isAscf ? Math.round(raw * 0.6) : raw, label: `${tRow.label} × ${D2_EU_PRICING.widthBrackets[wIdx].label}` };
}
window.lookupD2SizeExtra = lookupD2SizeExtra;

function initEuPricing() {
  const sel = document.getElementById("eu-calc-grade");
  if (!sel) return;
  sel.innerHTML = D2_EU_PRICING.grades.map((g, i) => `<option value="${i}">${g.name} (UE ${g.UE >= 0 ? "+$" + g.UE : "-$" + Math.abs(g.UE)})</option>`).join("");
  const box = document.getElementById("euProcessCheckboxList");
  if (box) {
    box.innerHTML = Object.entries(D2_EU_PRICING.processExtras).map(([k, v]) => `<label class="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer"><input type="checkbox" class="eu-proc-checkbox rounded text-blue-900" data-label="${k}" data-extra="${v}" onchange="recalculateEuPrice(true)" /><span>${k} (${v >= 0 ? "+$" + v : "-$" + Math.abs(v)})</span></label>`).join("");
  }
  recalculateEuPrice(true);
}
function recalculateEuPrice(autoLookup) {
  const g = D2_EU_PRICING.grades[parseInt(document.getElementById("eu-calc-grade")?.value, 10) || 0] || D2_EU_PRICING.grades[0];
  const surf = document.getElementById("eu-calc-surface")?.value || "UE";
  const rough = document.getElementById("eu-calc-roughness")?.value || "35";
  const t = parseFloat(document.getElementById("eu-calc-thick-mm")?.value) || 1.0;
  const w = parseFloat(document.getElementById("eu-calc-width-mm")?.value) || 1219.2;
  const qty = parseFloat(document.getElementById("eu-calc-qty")?.value) || 100;
  if (typeof window.renderCapabilityAndCoilRules === "function") {
    window.renderCapabilityAndCoilRules("euCapabilityAlert", "euCoilRuleBox", t, w, g.code, g.cat, "歐洲冷軋", g.name, surf, (rough === "20" || rough === "25") ? rough : "35");
  }
  if (autoLookup) {
    let proc = 0, isAscf = false;
    document.querySelectorAll(".eu-proc-checkbox:checked").forEach(cb => { proc += Number(cb.dataset.extra || 0); if ((cb.dataset.label || "").includes("ASCF")) isAscf = true; });
    const sz = lookupD2SizeExtra(t, w, isAscf);
    document.getElementById("eu-p-size").value = sz.extra;
    document.getElementById("eu-tier-thick-label").innerText = sz.label;
    document.getElementById("eu-p-grade").value = surf === "GE" ? g.UE + 30 : (surf === "GP" && g.GP !== null ? g.GP : g.UE);
    document.getElementById("eu-tier-grade-label").innerText = `${g.name} (${surf})`;
    document.getElementById("eu-p-lot").value = qty < 15 ? 10 : 0;
    document.getElementById("eu-p-proc").value = (D2_EU_PRICING.roughnessExtras[rough]?.extra || 0) + proc;
  }
  const fob = (parseFloat(document.getElementById("eu-p-base")?.value) || 0) + (parseFloat(document.getElementById("eu-p-size")?.value) || 0) + (parseFloat(document.getElementById("eu-p-grade")?.value) || 0) + (parseFloat(document.getElementById("eu-p-lot")?.value) || 0) + (parseFloat(document.getElementById("eu-p-proc")?.value) || 0);
  const cfr = fob + (parseFloat(document.getElementById("eu-p-freight")?.value) || 0);
  document.getElementById("eu-total-fob").innerText = `$${fob.toFixed(0)}`;
  document.getElementById("eu-total-cfr").innerText = `$${cfr.toFixed(0)}`;
  document.getElementById("eu-total-tons-summary").innerText = `總試算量：${qty.toLocaleString()} MT`;
  document.getElementById("eu-total-amount-summary").innerText = `預估 CFR 總金額：$${Math.round(cfr * qty).toLocaleString()}`;
}
function resetEuCalculator() { document.getElementById("eu-calc-grade").selectedIndex = 0; document.getElementById("eu-calc-thick-mm").value = "1.00"; document.getElementById("eu-calc-width-mm").value = "1219.2"; recalculateEuPrice(true); }
function copyEuQuoteSummary() { const txt = `【中貿國際 P15 | 歐洲冷軋試算】FOB ${document.getElementById("eu-total-fob").innerText} ｜ CFR ${document.getElementById("eu-total-cfr").innerText}`; navigator.clipboard.writeText(txt).then(() => alert("已複製歐洲試算摘要！")).catch(() => alert(txt)); }
window.recalculateEuPrice = recalculateEuPrice;
window.resetEuCalculator = resetEuCalculator;
window.copyEuQuoteSummary = copyEuQuoteSummary;
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initEuPricing);
else initEuPricing();
})();
