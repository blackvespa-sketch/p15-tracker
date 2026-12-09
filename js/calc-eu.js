// js/calc-eu.js - V8.0 D-2 日、美/加、港陸以外地區外銷冷軋鋼捲加價表 (2026/12/4 更新) + 115/4Q 接單範圍完整檢核

const D2_EU_PRICING = {
  meta: {
    title: "D-2 日、美/加、港陸以外地區 外銷冷軋鋼捲加價表",
    effectiveDate: "2026/12/4",
    currency: "USD/MT"
  },
  // 1. 尺寸加價二維矩陣 UNIT: US$/MT
  // widths: [780<=W<843, 843<=W<1050, 1050<=W<1250, 1250<=W<1550, 1550<=W<=1880]
  widthBrackets: [
    { minW: 780,  maxW: 843,  incMax: false, label: "780 ≤ W < 843 mm (窄幅限BA且T>0.4)" },
    { minW: 843,  maxW: 1050, incMax: false, label: "843 ≤ W < 1050 mm" },
    { minW: 1050, maxW: 1250, incMax: false, label: "1050 ≤ W < 1250 mm" },
    { minW: 1250, maxW: 1550, incMax: false, label: "1250 ≤ W < 1550 mm" },
    { minW: 1550, maxW: 1880, incMax: true,  label: "1550 ≤ W ≤ 1880 mm" }
  ],
  sizeMatrix: [
    { minT: 0.20, maxT: 0.22, incMax: false, label: "0.20 ≤ T < 0.22 mm", extras: [null, 94, 87, null, null] },
    { minT: 0.22, maxT: 0.24, incMax: false, label: "0.22 ≤ T < 0.24 mm", extras: [null, 87, 81, null, null] },
    { minT: 0.24, maxT: 0.26, incMax: false, label: "0.24 ≤ T < 0.26 mm", extras: [null, 82, 77, null, null] },
    { minT: 0.26, maxT: 0.28, incMax: false, label: "0.26 ≤ T < 0.28 mm", extras: [null, 77, 73, null, null] },
    { minT: 0.28, maxT: 0.30, incMax: false, label: "0.28 ≤ T < 0.30 mm", extras: [null, 73, 69, null, null] },
    { minT: 0.30, maxT: 0.32, incMax: false, label: "0.30 ≤ T < 0.32 mm", extras: [null, 69, 65, 71,   null] },
    { minT: 0.32, maxT: 0.35, incMax: false, label: "0.32 ≤ T < 0.35 mm", extras: [null, 61, 56, 62,   null] },
    { minT: 0.35, maxT: 0.40, incMax: false, label: "0.35 ≤ T < 0.40 mm", extras: [null, 58, 53, 59,   null] },
    { minT: 0.40, maxT: 0.45, incMax: false, label: "0.40 ≤ T < 0.45 mm", extras: [61,   55, 50, 56,   null] },
    { minT: 0.45, maxT: 0.50, incMax: false, label: "0.45 ≤ T < 0.50 mm", extras: [58,   52, 47, 53,   null] },
    { minT: 0.50, maxT: 0.55, incMax: false, label: "0.50 ≤ T < 0.55 mm", extras: [55,   49, 44, 50,   62]   },
    { minT: 0.55, maxT: 0.60, incMax: false, label: "0.55 ≤ T < 0.60 mm", extras: [50,   44, 40, 46,   55]   },
    { minT: 0.60, maxT: 0.70, incMax: false, label: "0.60 ≤ T < 0.70 mm", extras: [41,   35, 30, 36,   44]   },
    { minT: 0.70, maxT: 0.80, incMax: false, label: "0.70 ≤ T < 0.80 mm", extras: [35,   29, 25, 30,   38]   },
    { minT: 0.80, maxT: 0.90, incMax: false, label: "0.80 ≤ T < 0.90 mm", extras: [24,   18, 15, 19,   27]   },
    { minT: 0.90, maxT: 1.00, incMax: false, label: "0.90 ≤ T < 1.00 mm", extras: [16,   10, 8,  12,   19]   },
    { minT: 1.00, maxT: 1.75, incMax: true,  label: "1.00 ≤ T ≤ 1.75 mm", extras: [15,   9,  0,  5,    10]   },
    { minT: 1.75, maxT: 2.50, incMax: true,  label: "1.75 < T ≤ 2.50 mm", extras: [19,   13, 3,  8,    13]   },
    { minT: 2.50, maxT: 2.99, incMax: true,  label: "2.50 < T ≤ 2.99 mm", extras: [21,   15, 5,  10,   null] },
    { minT: 2.99, maxT: 3.25, incMax: true,  label: "2.99 < T ≤ 3.25 mm", extras: [26,   20, 9,  16,   null] },
    { minT: 3.25, maxT: 3.53, incMax: true,  label: "3.25 < T ≤ 3.53 mm", extras: [null, 30, null, null, null] }
  ],
  // 2. D-2 完整材質加價表 (EN 歐洲標準置頂，其餘依 JIS / CSC / JFS / ASTM / ISO / OEM 完整收錄)
  grades: [
    // <2.4 EN>
    { code: "DC01", name: "EN 10130 DC01", cat: "CQ", UE: 0, GP: 13 },
    { code: "DC01EK", name: "EN 10130 DC01EK (搪瓷)", cat: "SPP", UE: 50, GP: 63 },
    { code: "DC03", name: "EN 10130 DC03", cat: "DQ", UE: 10, GP: 23 },
    { code: "DC04", name: "EN 10130 DC04", cat: "DDQ", UE: 16, GP: 29 },
    { code: "DC04ED", name: "EN 10130 DC04ED (雙面搪瓷)", cat: "SPP", UE: 50, GP: 63 },
    { code: "DC04EK", name: "EN 10130 DC04EK (搪瓷)", cat: "SPP", UE: 50, GP: 63 },
    { code: "DC05", name: "EN 10130 DC05", cat: "EDDQ", UE: 35, GP: 48 },
    { code: "DC06", name: "EN 10130 DC06 (IF)", cat: "SEDDQ", UE: 50, GP: 63 },
    { code: "DC07", name: "EN 10130 DC07 (IF)", cat: "SEDDQ", UE: 60, GP: 73 },
    { code: "DC04_C490M", name: "EN DC04 C490M", cat: "DDQ", UE: 105, GP: 118 },
    { code: "HC180B", name: "EN 10268 HC180B", cat: "HSLAS", UE: 50, GP: 63 },
    { code: "HC220B", name: "EN 10268 HC220B", cat: "HSLAS", UE: 65, GP: 78 },
    { code: "HC220Y", name: "EN 10268 HC220Y", cat: "HSLAS", UE: 25, GP: 38 },
    { code: "HC260Y", name: "EN 10268 HC260Y", cat: "HSLAS", UE: 40, GP: 53 },
    { code: "HC220P", name: "EN 10268 HC220P", cat: "HSLAS", UE: 25, GP: 38 },
    { code: "HC240LA", name: "EN 10268 HC240LA", cat: "HSLAS", UE: 25, GP: 38 },
    { code: "HC260LA", name: "EN 10268 HC260LA", cat: "HSLAS", UE: 25, GP: 38 },
    { code: "H280LA", name: "EN 10268 H280LA", cat: "HSLAS", UE: 35, GP: 48 },
    { code: "HC300LA", name: "EN 10268 HC300LA", cat: "HSLAS", UE: 35, GP: 48 },
    { code: "H320LA", name: "EN 10268 H320LA", cat: "HSLAS", UE: 45, GP: 58 },
    { code: "HC340LA", name: "EN 10268 HC340LA", cat: "HSLAS", UE: 55, GP: 68 },
    { code: "H360LA", name: "EN 10268 H360LA", cat: "HSLAS", UE: 50, GP: 63 },
    { code: "HC380LA", name: "EN 10268 HC380LA", cat: "HSLAS", UE: 60, GP: 73 },
    { code: "H400LA", name: "EN 10268 H400LA", cat: "HSLAS", UE: 65, GP: 78 },
    { code: "HC420LA", name: "EN 10268 HC420LA", cat: "HSLAS", UE: 85, GP: 98 },
    { code: "HCT980X", name: "EN 10338 HCT980X", cat: "HSLAS", UE: 240, GP: 253 },
    // <2.1 JIS>
    { code: "SPCC_CQ1", name: "JIS SPCC (CQ1)", cat: "CQ", UE: -10, GP: 3 },
    { code: "SPCC_CQS", name: "JIS SPCC (CQS)", cat: "CQ", UE: -5, GP: 8 },
    { code: "SPCC_CQ2", name: "JIS SPCC (CQ2)", cat: "CQ", UE: 0, GP: 13 },
    { code: "SPCCT_CQ1", name: "JIS SPCCT (CQ1)", cat: "CQ", UE: 0, GP: 13 },
    { code: "SPCCT_CQS", name: "JIS SPCCT (CQS)", cat: "CQ", UE: 5, GP: 18 },
    { code: "SPCCT_CQ2", name: "JIS SPCCT (CQ2)", cat: "CQ", UE: 10, GP: 23 },
    { code: "SPCD", name: "JIS SPCD", cat: "DQ", UE: 12, GP: 25 },
    { code: "SPCE_SD", name: "JIS SPCE-SD / CUST SPCE-SD", cat: "SPCE", UE: 18, GP: 31 },
    { code: "SPCEN_SPCF", name: "JIS SPCEN / SPCF", cat: "SPCE", UE: 28, GP: 41 },
    { code: "SPCG", name: "JIS SPCG", cat: "DDQ", UE: 50, GP: 63 },
    { code: "SPCG_MR", name: "JIS SPCG MR", cat: "SEDDQ", UE: 57, GP: 70 },
    { code: "SPFC340", name: "JIS SPFC340", cat: "SPFC", UE: 20, GP: 33 },
    { code: "SPFC370", name: "JIS SPFC370", cat: "SPFC", UE: 30, GP: 43 },
    { code: "SPFC390", name: "JIS SPFC390", cat: "SPFC", UE: 40, GP: 53 },
    { code: "SPFC440", name: "JIS SPFC440", cat: "SPFC", UE: 50, GP: 63 },
    { code: "SPFC490", name: "JIS SPFC490", cat: "SPFC", UE: 70, GP: 83 },
    { code: "SPFC540", name: "JIS SPFC540", cat: "SPFC", UE: 80, GP: 93 },
    { code: "SPFC590", name: "JIS SPFC590", cat: "SPFC", UE: 85, GP: 98 },
    { code: "SPFC780Y", name: "JIS SPFC780Y", cat: "SPFC", UE: 213, GP: 226 },
    { code: "SPFC980Y", name: "JIS SPFC980Y", cat: "SPFC", UE: 240, GP: 253 },
    { code: "S35CM", name: "JIS S35CM (中高碳)", cat: "S35CM", highCarbon: true, UE: 80, GP: 93 },
    { code: "S45CM", name: "JIS S45CM (中高碳)", cat: "S45CM", highCarbon: true, UE: 110, GP: 123 },
    { code: "S50CM", name: "JIS S50CM (中高碳)", cat: "S50CM", highCarbon: true, UE: 150, GP: 163 },
    { code: "S55CM", name: "JIS S55CM (中高碳)", cat: "S50CM", highCarbon: true, UE: 165, GP: 178 },
    { code: "S60CM", name: "JIS S60CM (中高碳)", cat: "S60CM", highCarbon: true, UE: 189, GP: 202 },
    { code: "S65CM", name: "JIS S65CM (中高碳)", cat: "S60CM", highCarbon: true, UE: 189, GP: 202 },
    { code: "SPP", name: "JIS SPP (搪瓷鋼片)", cat: "SPP", UE: 50, GP: 63 },
    { code: "SPPD", name: "JIS SPPD (深衝搪瓷)", cat: "SPP", UE: 42, GP: 55 },
    { code: "SPA_C", name: "JIS SPA-C (耐候鋼)", cat: "HSLAS", UE: 108, GP: 121 },
    { code: "SCM415M", name: "JIS SCM415M (合金鋼)", cat: "S45CM", highCarbon: true, UE: 200, GP: 213 },
    { code: "SCM435M", name: "JIS SCM435M (合金鋼)", cat: "S45CM", highCarbon: true, UE: 280, GP: 293 },
    { code: "SK85M", name: "JIS SK85 / SK85M (工具鋼)", cat: "S60CM", highCarbon: true, UE: 222, GP: 235 },
    // <2.5 CSC>
    { code: "CM1", name: "CSC CM1", cat: "CQ", UE: 0, GP: 13 },
    { code: "HS840", name: "CSC HS840", cat: "HSLAS", UE: 33, GP: 46 },
    { code: "SL250Y", name: "CSC SL250Y", cat: "SL250", UE: 40, GP: 53 },
    { code: "SL330Y", name: "CSC SL330Y", cat: "SL330", UE: 42, GP: 55 },
    { code: "CB270TE", name: "CSC CB270TE", cat: "DQ", UE: 12, GP: 25 },
    { code: "CW205YE", name: "CSC CW205YE", cat: "DDQ", UE: 25, GP: 38 },
    { code: "CF340R", name: "CSC CF340R", cat: "CF370", UE: 20, GP: 33 },
    { code: "CF370R", name: "CSC CF370R", cat: "CF370", UE: 30, GP: 43 },
    { code: "CF390R", name: "CSC CF390R", cat: "CF390", UE: 40, GP: 53 },
    { code: "CR500LA", name: "CSC CR500LA", cat: "HSLAS", UE: 150, GP: 163 },
    { code: "10B18", name: "CSC 10B18 (硼鋼)", cat: "S45CM", highCarbon: true, UE: 18, GP: 31 },
    { code: "15B22", name: "CSC 15B22 / 15B22-H", cat: "S45CM", highCarbon: true, UE: 86, GP: 99 },
    { code: "CC1513", name: "CSC CC1513", cat: "CQ", UE: 35, GP: 48 },
    { code: "DC01_C350", name: "CSC DC01-C350 (FVB355301)", cat: "CQ", UE: 10, GP: 23 },
    { code: "HC380LA_FVB", name: "CSC HC380LA (FVBBK5301)", cat: "HSLAS", UE: 70, GP: 83 },
    // <2.3 JFS>
    { code: "JSC270C", name: "JFS JSC270C", cat: "CQ", UE: 0, GP: 13 },
    { code: "JSC270D", name: "JFS JSC270D", cat: "DQ", UE: 12, GP: 25 },
    { code: "JSC270E", name: "JFS JSC270E", cat: "DDQ", UE: 28, GP: 41 },
    { code: "JSC270F", name: "JFS JSC270F", cat: "DDQ", UE: 50, GP: 63 },
    { code: "JSC340W", name: "JFS JSC340W", cat: "JSC340", UE: 20, GP: 33 },
    { code: "JSC370W", name: "JFS JSC370W", cat: "JSC370", UE: 30, GP: 43 },
    { code: "JSC390W", name: "JFS JSC390W", cat: "JSC390", UE: 40, GP: 53 },
    { code: "JSC440W", name: "JFS JSC440W", cat: "JSC440", UE: 50, GP: 63 },
    { code: "JSC440R", name: "JFS JSC440R", cat: "JSC440", UE: 60, GP: 73 },
    { code: "JSC590R", name: "JFS JSC590R", cat: "JSC490", UE: 115, GP: 128 },
    { code: "JSC340P", name: "JFS JSC340P", cat: "JSC340", UE: 25, GP: 38 },
    { code: "JSC370P", name: "JFS JSC370P", cat: "JSC370", UE: 35, GP: 48 },
    { code: "JSC390P", name: "JFS JSC390P", cat: "JSC390", UE: 45, GP: 58 },
    { code: "JSC440P", name: "JFS JSC440P", cat: "JSC440", UE: 55, GP: 68 },
    { code: "JSC590Y", name: "JFS JSC590Y", cat: "JSC490", UE: 145, GP: 158 },
    { code: "JSC780Y", name: "JFS JSC780Y", cat: "JSC490", UE: 165, GP: 178 },
    { code: "JSC980Y", name: "JFS JSC980Y", cat: "JSC490", UE: 240, GP: 253 },
    { code: "JSC980YH", name: "JFS JSC980YH", cat: "JSC490", UE: 260, GP: 273 },
    { code: "JSC1180Y", name: "JFS JSC1180Y", cat: "JSC490", UE: 350, GP: 363 },
    // <2.2 ASTM/SAE>
    { code: "SAE1008", name: "SAE 1008", cat: "CQ", UE: 0, GP: 13 },
    { code: "SAE1010", name: "SAE 1010", cat: "CQ", UE: 2, GP: 15 },
    { code: "SAE1012", name: "SAE 1012", cat: "CQ", UE: 3, GP: 16 },
    { code: "SAE1017", name: "SAE 1017", cat: "CQ", UE: 10, GP: 23 },
    { code: "SAE1021_MOD", name: "SAE 1021 MOD (FV0214201)", cat: "CQ", UE: 0, GP: 13 },
    { code: "SAE1022", name: "SAE 1022", cat: "CQ", UE: 20, GP: 33 },
    { code: "SAE1030", name: "SAE 1030", cat: "S35CM", highCarbon: true, UE: 54, GP: 67 },
    { code: "SAE1050", name: "SAE 1050", cat: "S50CM", highCarbon: true, UE: 150, GP: 163 },
    { code: "SAE1055", name: "SAE 1055", cat: "S50CM", highCarbon: true, UE: 165, GP: 178 },
    { code: "SAE4130", name: "SAE 4130", cat: "S45CM", highCarbon: true, UE: 227, GP: 240 },
    { code: "SAE4135", name: "SAE 4135", cat: "S45CM", highCarbon: true, UE: 280, GP: 293 },
    { code: "A684_1065M", name: "ASTM A684 1065M", cat: "A684", highCarbon: true, UE: 170, GP: 183 },
    { code: "A684_1070M", name: "ASTM A684 1070M", cat: "A684", highCarbon: true, UE: 265, GP: 278 },
    { code: "A1008_CS", name: "ASTM A1008 CS TYPE A/B/C", cat: "CQ", UE: 0, GP: 6 },
    { code: "A1008_DS", name: "ASTM A1008 DS-A/B", cat: "DQ", UE: 12, GP: 25 },
    { code: "A1008_DDS", name: "ASTM A1008 DDS", cat: "DDQ", UE: 28, GP: 41 },
    { code: "A1008_EDDS", name: "ASTM A1008 EDDS", cat: "EDDQ", UE: 50, GP: 63 },
    { code: "A1008_HSLAS50", name: "ASTM A1008 HSLAS / HSLAS-F Gr.50", cat: "HSLAS", UE: 55, GP: 68 },
    { code: "A1008_HSLAS55", name: "ASTM A1008 HSLAS Gr.55", cat: "HSLAS", UE: 60, GP: 73 },
    { code: "A1008_HSLAS60", name: "ASTM A1008 HSLAS / HSLAS-F Gr.60", cat: "HSLAS", UE: 85, GP: 98 },
    // <2.6 ISO / 2.12~2.15 OEM>
    { code: "ISO_CR1_CQ1", name: "ISO CR1 (CQ1) 對照 SPCC(CQ1)", cat: "CQ", UE: -10, GP: 3 },
    { code: "ISO_CR1_CQS", name: "ISO CR1 (CQS) 對照 SPCC(CQS)", cat: "CQ", UE: -5, GP: 8 },
    { code: "ISO_CR1_CQ2", name: "ISO CR1 (CQ2) 對照 SPCC(CQ2)", cat: "CQ", UE: 0, GP: 13 },
    { code: "ISO_CR2", name: "ISO CR2 對照 SPCD", cat: "DQ", UE: 12, GP: 25 },
    { code: "ISO_CR3", name: "ISO CR3 對照 SPCE", cat: "SPCE", UE: 18, GP: 31 },
    { code: "ISO_CR4", name: "ISO CR4 對照 SPCF", cat: "SPCE", UE: 28, GP: 41 },
    { code: "ISO_CR5", name: "ISO CR5 對照 SPCG", cat: "DDQ", UE: 50, GP: 63 },
    { code: "FIAT_FEP01", name: "FIAT FG 52806 FEP01", cat: "CQ", UE: 0, GP: 13 },
    { code: "FIAT_FEP02", name: "FIAT FG 52806 FEP02", cat: "DQ", UE: 12, GP: 25 },
    { code: "FIAT_FEP04", name: "FIAT FG 52806 FEP04", cat: "DDQ", UE: 28, GP: 41 },
    { code: "FIAT_FEP05", name: "FIAT FG 52806 FEP05", cat: "EDDQ", UE: 35, GP: 63 },
    { code: "FIAT_FEP06", name: "FIAT FG 52806 FEP06", cat: "SEDDQ", UE: 60, GP: 73 },
    { code: "VW_CR210LA", name: "VW 50065 CR210LA-UC-U-O0", cat: "HSLAS", UE: 30, GP: 43 },
    { code: "VW_CR240LA", name: "VW 50065 CR240LA / VDA CR240LA", cat: "HSLAS", UE: 30, GP: 43 },
    { code: "VW_CR300LA", name: "VW 50065 CR300LA", cat: "HSLAS", UE: 55, GP: 68 },
    { code: "VW_CR340LA", name: "VW 50065 CR340LA", cat: "HSLAS", UE: 60, GP: 73 },
    { code: "VW_CR380LA", name: "VW 50065 CR380LA", cat: "HSLAS", UE: 90, GP: 103 },
    { code: "VW_CR4", name: "VW 50065 CR4-UC-U-O", cat: "DDQ", UE: 35, GP: 48 },
    { code: "VW_HC450X", name: "VW 50060-1 HC450X", cat: "HSLAS", UE: 255, GP: 268 }
  ],
  roughnessExtras: {
    "35": { label: "Code 38 / 35 (鈍面板)", extra: 0 },
    "25": { label: "Code 25 (亮面板)", extra: 4 },
    "2C": { label: "Code 2C / R2C", extra: 4 },
    "29": { label: "Code 29", extra: 6 },
    "20": { label: "Code 20 (超亮面)", extra: 8 }
  },
  processExtras: {
    "1/4 JIS Table A*": 7,
    "Width B Table": 5,
    "Flatness B Table": 7,
    "2D/4D Hardness": 20,
    "8D Hardness": 10,
    "1D (Full Hard)": -10,
    "ASCF (含尺寸6折)": -30,
    "包裝碼 5PB16 (紙套筒)": 4,
    "包裝碼 5PB68": 5,
    "包裝碼 5PB35": 1
  }
};

window.D2_EU_PRICING = D2_EU_PRICING;

function lookupD2SizeExtra(thickMm, widthMm, isAscf) {
  const wIdx = D2_EU_PRICING.widthBrackets.findIndex(w =>
    widthMm >= w.minW - 0.1 && (w.incMax ? widthMm <= w.maxW + 0.1 : widthMm < w.maxW - 0.05)
  );
  const tRow = D2_EU_PRICING.sizeMatrix.find(t =>
    thickMm >= t.minT - 0.0005 && (t.incMax ? thickMm <= t.maxT + 0.0005 : thickMm < t.maxT - 0.0005)
  );

  if (wIdx === -1 || !tRow) {
    return { extra: 0, label: `超出 D-2 尺寸矩陣 (${thickMm.toFixed(2)}×${widthMm.toFixed(0)}mm)`, outOfMatrix: true };
  }

  const rawExtra = tRow.extras[wIdx];
  const wLabel = D2_EU_PRICING.widthBrackets[wIdx].label.split(" (")[0];
  if (rawExtra === null || rawExtra === undefined) {
    return { extra: 0, label: `${tRow.label} × ${wLabel} (D-2表無此組合)`, outOfMatrix: true };
  }

  const finalExtra = isAscf ? Math.round(rawExtra * 0.6) : rawExtra;
  const ascfTag = isAscf ? " [中馬ASCF 6折]" : "";
  return {
    extra: finalExtra,
    label: `${tRow.label} × ${wLabel}${ascfTag}`,
    outOfMatrix: false
  };
}

window.lookupD2SizeExtra = lookupD2SizeExtra;

function initEuPricing() {
  const select = document.getElementById("eu-calc-grade");
  if (!select) return;

  const grades = D2_EU_PRICING.grades;
  select.innerHTML = grades.map((g, idx) => {
    const extraVal = Number(g.UE || 0);
    const sign = extraVal > 0 ? `+$${extraVal}` : (extraVal < 0 ? `-$${Math.abs(extraVal)}` : "$0");
    return `<option value="${idx}">${g.name} (UE ${sign} / GP +$${g.GP})</option>`;
  }).join("");

  const procContainer = document.getElementById("euProcessCheckboxList");
  if (procContainer) {
    procContainer.innerHTML = Object.entries(D2_EU_PRICING.processExtras).map(([pName, pVal]) => {
      const valText = pVal >= 0 ? `+$${pVal}` : `-$${Math.abs(pVal)}`;
      return `
        <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
          <input type="checkbox" class="eu-proc-checkbox rounded text-blue-900" data-label="${pName}" data-extra="${pVal}" onchange="recalculateEuPrice(true)" />
          <span>${pName} (${valText})</span>
        </label>`;
    }).join("");
  }

  recalculateEuPrice(true);
}

function runEuCapabilityCheck(thickMm, widthMm, gradeCode, cat, gradeName, surfCode, roughCode) {
  // 對應 115/4Q 粗糙度代碼（2C/29/38 在 115/4Q 接單範圍中對應一般鈍面 Code 35）
  const normalizedRough = (roughCode === "20" || roughCode === "25") ? roughCode : "35";
  if (typeof window.renderCapabilityAndCoilRules === "function") {
    window.renderCapabilityAndCoilRules("euCapabilityAlert", "euCoilRuleBox", thickMm, widthMm, gradeCode, cat, "歐洲冷軋", gradeName, surfCode, normalizedRough);
    return;
  }
  const alertEl = document.getElementById("euCapabilityAlert");
  if (alertEl) {
    alertEl.className = "p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold leading-relaxed";
    alertEl.innerText = "⚠️ 正在載入 115/4Q 接單檢核規則，請重新整理頁面。";
  }
}

function recalculateEuPrice(autoLookup) {
  const grades = D2_EU_PRICING.grades;
  const gradeIdx = parseInt(document.getElementById("eu-calc-grade")?.value, 10) || 0;
  const gradeObj = grades[gradeIdx] || grades[0];

  const surfCode = document.getElementById("eu-calc-surface")?.value || "UE";
  const roughCode = document.getElementById("eu-calc-roughness")?.value || "35";
  const thickMm = parseFloat(document.getElementById("eu-calc-thick-mm")?.value) || 1.0;
  const widthMm = parseFloat(document.getElementById("eu-calc-width-mm")?.value) || 1219.2;
  const lotQty = parseFloat(document.getElementById("eu-calc-qty")?.value) || 100;

  // 115/4Q 接單可行性與鋼捲單重檢核（永遠保留顯示）
  runEuCapabilityCheck(thickMm, widthMm, gradeObj.code, gradeObj.cat, gradeObj.name, surfCode, roughCode);

  if (autoLookup) {
    // 檢查是否有勾選 ASCF（中馬 ASCF 尺寸加價為一般之六折）
    let procExtra = 0;
    let isAscf = false;
    const checkedLabels = [];
    document.querySelectorAll(".eu-proc-checkbox:checked").forEach(cb => {
      const lbl = cb.dataset.label || "";
      procExtra += Number(cb.dataset.extra || 0);
      checkedLabels.push(lbl);
      if (lbl.includes("ASCF")) isAscf = true;
    });

    // 1. D-2 二維尺寸加價 (厚度 × 寬度)
    const sizeRes = lookupD2SizeExtra(thickMm, widthMm, isAscf);
    const sizeEl = document.getElementById("eu-p-size");
    if (sizeEl) sizeEl.value = sizeRes.extra;
    const thickLabelEl = document.getElementById("eu-tier-thick-label");
    if (thickLabelEl) thickLabelEl.innerText = sizeRes.label;

    // 2. D-2 材質與檢驗等級附價 (GE = UE + $30)
    const ueVal = Number(gradeObj.UE || 0);
    const gpVal = gradeObj.GP !== undefined ? Number(gradeObj.GP) : ueVal + 13;
    const gradeExtra = surfCode === "GE" ? (ueVal + 30) : (surfCode === "GP" ? gpVal : ueVal);
    const gradeEl = document.getElementById("eu-p-grade");
    if (gradeEl) gradeEl.value = gradeExtra;
    const gradeLabelEl = document.getElementById("eu-tier-grade-label");
    if (gradeLabelEl) gradeLabelEl.innerText = `${gradeObj.name} (${surfCode}${surfCode === "GE" ? " = UE+$30" : ""})`;

    // 3. D-2 小項次加價 (中高碳/工具鋼以外 <15MT +$10；中高碳/工具鋼 <10MT +$10)
    const minLotThreshold = gradeObj.highCarbon ? 10 : 15;
    const lotExtra = lotQty < minLotThreshold ? 10 : 0;
    const lotEl = document.getElementById("eu-p-lot");
    if (lotEl) lotEl.value = lotExtra;
    const lotLabelEl = document.getElementById("eu-tier-lot-label");
    if (lotLabelEl) {
      lotLabelEl.innerText = lotExtra > 0
        ? `小項次加價 (<${minLotThreshold}MT +$10)`
        : `達標免收 (≥${minLotThreshold}MT)`;
    }
    const lotHintEl = document.getElementById("euLotTierHint");
    if (lotHintEl) {
      lotHintEl.innerText = gradeObj.highCarbon
        ? `中高碳/工具鋼門檻：PER LOT < 10 MT 加收 $10/MT`
        : `一般鋼種門檻：PER LOT < 15 MT 加收 $10/MT`;
    }

    // 4. D-2 粗糙度 + 公差/硬度/包裝加價
    const roughObj = D2_EU_PRICING.roughnessExtras[roughCode] || { label: "Code 38/35", extra: 0 };
    const totalProcExtra = roughObj.extra + procExtra;
    const procEl = document.getElementById("eu-p-proc");
    if (procEl) procEl.value = totalProcExtra;
    const procLabelEl = document.getElementById("eu-tier-proc-label");
    if (procLabelEl) {
      const descParts = [roughObj.label + (roughObj.extra ? ` (+$${roughObj.extra})` : "")];
      if (checkedLabels.length > 0) descParts.push(...checkedLabels);
      procLabelEl.innerText = descParts.join("、");
    }
  }

  const base = parseFloat(document.getElementById("eu-p-base")?.value) || 0;
  const size = parseFloat(document.getElementById("eu-p-size")?.value) || 0;
  const grade = parseFloat(document.getElementById("eu-p-grade")?.value) || 0;
  const lot = parseFloat(document.getElementById("eu-p-lot")?.value) || 0;
  const proc = parseFloat(document.getElementById("eu-p-proc")?.value) || 0;
  const freight = parseFloat(document.getElementById("eu-p-freight")?.value) || 0;

  const fob = base + size + grade + lot + proc;
  const cfr = fob + freight;

  document.getElementById("eu-total-fob").innerText = `$${fob.toFixed(0)}`;
  document.getElementById("eu-total-cfr").innerText = `$${cfr.toFixed(0)}`;
  const tonsEl = document.getElementById("eu-total-tons-summary");
  const amtEl = document.getElementById("eu-total-amount-summary");
  if (tonsEl) tonsEl.innerText = `總試算量：${lotQty.toLocaleString()} MT`;
  if (amtEl) amtEl.innerText = `預估 CFR 總金額：$${Math.round(cfr * lotQty).toLocaleString()}`;
}

function resetEuCalculator() {
  const select = document.getElementById("eu-calc-grade");
  if (select) select.selectedIndex = 0;
  document.getElementById("eu-calc-surface").value = "UE";
  const roughEl = document.getElementById("eu-calc-roughness");
  if (roughEl) roughEl.value = "35";
  document.getElementById("eu-calc-thick-mm").value = "1.00";
  document.getElementById("eu-calc-width-mm").value = "1219.2";
  const qtyEl = document.getElementById("eu-calc-qty");
  if (qtyEl) qtyEl.value = "100";
  document.getElementById("eu-p-base").value = 760;
  document.getElementById("eu-p-size").value = 0;
  document.getElementById("eu-p-grade").value = 0;
  const lotEl = document.getElementById("eu-p-lot");
  if (lotEl) lotEl.value = 0;
  const procEl = document.getElementById("eu-p-proc");
  if (procEl) procEl.value = 0;
  document.getElementById("eu-p-freight").value = 80;
  document.querySelectorAll(".eu-proc-checkbox").forEach(cb => { cb.checked = false; });
  recalculateEuPrice(true);
}

function copyEuQuoteSummary() {
  const grades = D2_EU_PRICING.grades;
  const gradeIdx = parseInt(document.getElementById("eu-calc-grade")?.value, 10) || 0;
  const gradeObj = grades[gradeIdx] || grades[0];
  const thickMm = document.getElementById("eu-calc-thick-mm").value;
  const widthMm = document.getElementById("eu-calc-width-mm").value;
  const qty = document.getElementById("eu-calc-qty")?.value || "100";
  const fob = document.getElementById("eu-total-fob").innerText;
  const cfr = document.getElementById("eu-total-cfr").innerText;
  const capability = document.getElementById("euCapabilityAlert")?.innerText || "";

  const text = [
    "【中貿國際 P15 | 歐洲/非美加冷軋鋼捲詢單試算摘要 (D-2 基準)】",
    `• 材質牌號：${gradeObj.name}`,
    `• 規格尺寸：${thickMm} mm × ${widthMm} mm`,
    `• 詢單數量：${qty} MT`,
    `• 產製檢核：${capability}`,
    `• 試算價格：FOB ${fob}/MT ｜ CFR ${cfr}/MT`
  ].join("\n");

  navigator.clipboard.writeText(text).then(() => alert("已複製歐洲試算摘要，可直接貼入信件或 Line！")).catch(() => alert(text));
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initEuPricing);
} else {
  initEuPricing();
}
