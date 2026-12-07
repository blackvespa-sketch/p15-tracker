// js/calc-cr.js - V8.1 115/4Q 全鋼種接單範圍完整檢核版（精簡無截斷）
let crEngineInitialized = false;

// 規則格式: [製程, 檢驗等級, 粗糙度, 最小厚, 最大厚, 最小寬, 最大寬, 備註]
const SPEC_MATRIX_115Q4 = [
  {
    label: "SPP (搪瓷鋼片)",
    patterns: ["SPP"],
    rules: [
      ["CAL", "UE", "35", 0.40, 0.59, 850, 1219, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
      ["CAL", "UE", "35", 0.60, 0.90, 850, 1500, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
      ["CAL", "UE", "35", 0.91, 1.00, 850, 1380, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
      ["CAL", "UE", "35", 1.01, 1.20, 850, 1350, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
      ["CAL", "UE", "35", 1.21, 1.40, 850, 1280, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
      ["CAL", "UE", "35", 1.41, 2.00, 850, 1350, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"]
    ]
  },
  {
    label: "SEDDQ (DC06 / DC07 / JSC260G / SPCG-SD MR)",
    patterns: ["DC06", "DC07", "JSC260G", "SPCG-SD MR", "SEDDQ"],
    rules: [
      ["CAL", "UE", "35", 0.60, 0.69, 850, 1676, "含硼鋼寬至 1676 mm（一般 1500 mm）"],
      ["CAL", "UE", "35", 0.70, 0.79, 850, 1776, "含鈦鋼寬至 1776 mm"],
      ["CAL", "UE", "35", 0.80, 1.00, 850, 1830, "含鈦鋼至 1830 mm（含硼鋼限 1676 mm）"],
      ["CAL", "GP", "35", 0.60, 0.69, 850, 1400, ""],
      ["CAL", "GP", "35", 0.70, 1.00, 850, 1676, ""]
    ]
  },
  {
    label: "JIS 深衝鋼 (SPCE-SD / SPCF-SD)",
    patterns: ["SPCE", "SPCF"],
    rules: [
      ["CAL", "UE", "35", 0.41, 0.50, 850, 1250, ""],
      ["CAL", "UE", "35", 0.51, 0.59, 850, 1350, ""],
      ["CAL", "UE", "35", 0.60, 0.69, 850, 1500, ""],
      ["CAL", "UE", "35", 0.70, 0.79, 850, 1776, "含鈦鋼至 1776 mm（含硼鋼限 1676 mm）"],
      ["CAL", "UE", "35", 0.80, 1.60, 850, 1830, "0.80~1.00 含硼鋼限 1676 mm"],
      ["CAL", "UE", "35", 1.61, 2.00, 850, 1676, ""],
      ["BA",  "UE", "35", 0.40, 0.40, 850, 1219, ""],
      ["BA",  "UE", "35", 0.41, 3.20, 780, 1250, "D3BF 2.00~3.20 mm 成品切邊寬度上限 1245 mm"],
      ["CAL", "GP", "35", 0.40, 0.69, 850, 1400, "0.40 限 1219；0.41~0.50 限 1250；0.51~0.59 限 1350"],
      ["CAL", "GP", "35", 0.70, 2.00, 850, 1676, ""],
      ["BA",  "GP", "35", 0.40, 3.20, 780, 1250, "0.40 mm 寬度 850~1219 mm"],
      ["CAL", "GE", "35", 0.40, 0.69, 850, 1400, "0.40 限 1219；0.41~0.50 限 1250；0.51~0.59 限 1325"],
      ["CAL", "GE", "35", 0.70, 2.00, 850, 1676, ""]
    ]
  },
  {
    label: "EDDQ / DDQ (DDS / EDDS / DC04 / DC05 / SPCG / JSC270E~F)",
    patterns: ["EDDS", "DC05", "SPCG", "JSC270F", "DDS", "DC04", "DDD", "JSC270E", "DDQ"],
    rules: [
      ["CAL", "UE", "35", 0.41, 0.50, 850, 1250, ""],
      ["CAL", "UE", "35", 0.51, 0.59, 850, 1350, ""],
      ["CAL", "UE", "35", 0.60, 0.69, 850, 1500, ""],
      ["CAL", "UE", "35", 0.70, 0.79, 850, 1776, "含鈦鋼至 1776 mm（含硼鋼限 1676 mm）"],
      ["CAL", "UE", "35", 0.80, 1.60, 850, 1830, "0.80~1.00 含硼鋼限 1676 mm"],
      ["CAL", "UE", "35", 1.61, 2.00, 850, 1676, ""],
      ["CAL", "GP", "35", 0.40, 0.69, 850, 1400, "0.40 限 1219；0.41~0.50 限 1250；0.51~0.59 限 1350"],
      ["CAL", "GP", "35", 0.70, 2.00, 850, 1676, ""],
      ["CAL", "GE", "35", 0.40, 0.69, 850, 1400, "0.40 限 1219；0.41~0.50 限 1250；0.51~0.59 限 1325"],
      ["CAL", "GE", "35", 0.70, 2.00, 850, 1676, "EDDS/DC05 在 GE 3600 厚度上限為 1.00 mm"]
    ]
  },
  {
    label: "DQ (ASTM DS / A620 / EN DC03 / SPCD / JSC270D)",
    patterns: ["SPCD", "ASTM_DS", "DS TYPE", "A1008 DS", "A620", "DC03", "JSC270D", "DQ"],
    rules: [
      ["CAL", "UE", "35", 0.40, 0.49, 850, 1250, "0.40 mm 寬度上限 1219 mm"],
      ["CAL", "UE", "35", 0.50, 0.59, 850, 1410, ""],
      ["CAL", "UE", "35", 0.60, 0.69, 850, 1630, ""],
      ["CAL", "UE", "35", 0.70, 0.79, 850, 1750, "1751~1825 mm 須個別詢單"],
      ["CAL", "UE", "35", 0.80, 1.60, 850, 1830, ""],
      ["CAL", "UE", "35", 1.61, 2.00, 850, 1676, ""],
      ["BA",  "UE", "35", 0.40, 3.20, 780, 1250, "僅限 JIS SPCD-SD (D2-F) BA 製程（0.40 mm 寬 850~1219 mm）"],
      ["CAL", "GP", "35", 0.40, 0.69, 850, 1524, "0.40 限 1219；0.41~0.59 限 1410"],
      ["CAL", "GP", "35", 0.70, 2.00, 850, 1676, ""],
      ["BA",  "GP", "35", 0.40, 3.20, 780, 1250, "僅限 JIS SPCD-SD (D2-F) BA 製程"],
      ["CAL", "GE", "35", 0.40, 0.69, 850, 1575, "0.40 限 1219；0.41~0.50 限 1250；0.50~0.59 限 1525"],
      ["CAL", "GE", "35", 0.70, 2.00, 850, 1676, ""]
    ]
  },
  {
    label: "高強度結構鋼 (SL250Y ~ SL420Y 亮面板 Code 25)",
    patterns: ["SL250", "SL290", "SL330", "SL370", "SL380", "SL420"],
    rules: [
      ["CAL", "UE", "25", 0.60, 2.20, 914, 1260, "SL250/290/420 上限 2.00 mm（寬 1219）；SL330 至 2.20 mm；SL370/380 寬至 1260"],
      ["CAL", "GP", "25", 0.60, 2.20, 914, 1260, ""],
      ["BA",  "UE", "25", 2.01, 2.30, 850, 1260, "僅限 SL250Y / SL330Y BA 亮面"],
      ["BA",  "UE", "25", 2.31, 2.50, 850, 1160, "僅限 SL250Y / SL330Y BA 亮面"],
      ["BA",  "UE", "25", 2.51, 2.70, 850, 1070, "僅限 SL250Y / SL330Y BA 亮面"],
      ["BA",  "UE", "25", 2.71, 3.00, 850, 950,  "僅限 SL250Y / SL330Y BA 亮面"]
    ]
  },
  {
    label: "高強度低合金 / 汽車高強鋼 (HSLAS / HC-LA / YP / SPFC / JSC-W)",
    patterns: ["HSLAS", "HC260", "HC300", "HC340", "HC380", "HC420", "CR340", "CR380", "CR420", "CR170", "CR210", "JSC340", "JSC370", "JSC390", "JSC440", "JSC490", "HC220", "SPFC"],
    rules: [
      ["CAL", "UE", "35", 0.50, 2.00, 850, 1676, "HC260LA 可至 0.50 mm；SPFC/JSC-W 寬度 ≥ 914 mm；HC420LA 寬上限 1350 mm"],
      ["CAL", "GP", "35", 0.70, 2.00, 850, 1510, "HC420LA 寬上限 1350 mm"],
      ["CAL", "GE", "35", 0.60, 1.20, 850, 1500, "僅限 CR170/210YP、JSC340P、HC220P 及指定 SPFC/JSC 規格"]
    ]
  },
  {
    label: "結構級 / 中高碳鋼 (SS33 / CF / S35CM~S50CM / A684)",
    patterns: ["SS33", "SS GRADE 33", "CF370", "CF390", "S35CM", "S45CM", "S50CM", "S60CM", "A684"],
    rules: [
      ["BA", "UE", "35", 0.40, 2.50, 850, 1260, "SS33/CF370/390 為 0.55~2.50 mm；中高碳鋼寬 850~1000 mm 且硬度 > 85 HRB 不接 Code 35"],
      ["BA", "UE", "25", 0.40, 2.50, 850, 1219, "中高碳鋼亮面 Code 25"],
      ["BA", "UE", "20", 0.40, 2.50, 850, 1219, "中高碳鋼超亮面 Code 20"]
    ]
  },
  {
    label: "一般商業級 CQ (ASTM CS / SPCC / EN DC01 / A366 / JSC270C)",
    patterns: ["ASTM_CS", "CS TYPE", "A1008 CS", "SPCC", "DC01", "A366", "JSC270C", "CQ1", "CQ2", "CQS", "CQ"],
    rules: [
      ["CAL", "UE", "35", 0.40, 0.49, 850, 1250, ""],
      ["CAL", "UE", "35", 0.50, 0.59, 850, 1410, ""],
      ["CAL", "UE", "35", 0.60, 0.69, 850, 1630, ""],
      ["CAL", "UE", "35", 0.70, 0.79, 850, 1776, ""],
      ["CAL", "UE", "35", 0.80, 1.60, 850, 1830, ""],
      ["CAL", "UE", "35", 1.61, 2.00, 850, 1676, ""],
      ["CAL", "UE", "35", 2.01, 2.30, 945, 1300, ""],
      ["BA",  "UE", "35", 0.20, 0.34, 850, 1100, "0.20~0.249 限寬 1000（SPCC 每季限 500 噸）；0.25~0.299 限 1075；CQS 僅走 CAL"],
      ["BA",  "UE", "35", 0.35, 3.20, 760, 1250, "0.35~0.40 寬 850~1219 mm；CQS 僅走 CAL（上限 2.30 mm）"],
      ["CAL", "GP", "35", 0.50, 1.60, 850, 1350, "CQS 寬上限 1250 mm；T≥1.2 或 W≥1250 檢驗等級為 4620"],
      ["BA",  "GP", "35", 0.30, 3.20, 780, 1260, "0.30~0.39 寬 850~1000；0.40 寬 850~1219；0.41~0.50 寬 780~1250"],
      ["BA",  "UE", "25", 0.30, 2.00, 780, 1250, "0.30~0.40 寬 850~1219 mm；T > 1.6 mm 不保證清潔度"],
      ["CAL", "UE", "25", 0.50, 1.59, 850, 1250, ""],
      ["BA",  "GP", "25", 0.30, 2.00, 780, 1250, "T > 1.6 mm 不保證清潔度"],
      ["BA",  "UE", "20", 0.40, 1.60, 780, 1250, "0.40 mm 寬 850~1219 mm"],
      ["BA",  "GP", "20", 0.40, 1.60, 780, 1250, "0.40 mm 寬 850~1219 mm"]
    ]
  }
];

function evaluateCrSpec115Q4(thickMm, widthMm, gradeCode, gradeName, cat, surfCode, roughCode) {
  const token = `${String(gradeCode || "")} ${String(gradeName || "")} ${String(cat || "")}`.toUpperCase();
  const matchedSpec = SPEC_MATRIX_115Q4.find(s => s.patterns.some(p => token.includes(p.toUpperCase())));

  if (!matchedSpec) {
    if (thickMm < 0.20 || thickMm > 3.20 || widthMm < 760 || widthMm > 1830) {
      return { status: "err", shortBadge: "❌ 超出接單範圍", messages: [`❌ 規格 ${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm 超出中鋼冷軋接單基本範圍（0.20~3.20 mm × 760~1830 mm）。`] };
    }
    return { status: "warn", shortBadge: "⚠️ 需核對專屬規範", messages: [`⚠️ 牌號「${gradeName || gradeCode}」未在自動對照表內，基本尺寸在 0.20~3.20 mm 內，報價前請核對 115/4Q 接單範圍表。`] };
  }

  const candidateRules = matchedSpec.rules.filter(r => (!surfCode || r[1] === surfCode) && (!roughCode || r[2] === roughCode));
  const surfText = surfCode === "GE" ? "3600 (GE)" : (surfCode === "GP" ? "4600 (GP)" : "5600 (UE)");
  const roughText = roughCode ? `Code ${roughCode}` : "對應粗糙度";

  if (candidateRules.length === 0) {
    const avail = Array.from(new Set(matchedSpec.rules.map(r => `${r[1]} / Code ${r[2]}`))).join("、");
    return { status: "err", shortBadge: "❌ 無此等級/表面", messages: [`❌ 【${matchedSpec.label}】在 115/4Q 規範中未開放「${surfText} / ${roughText}」接單。`, `💡 可接單組合為：<b>${avail}</b>。`] };
  }

  const hitRules = candidateRules.filter(r => thickMm >= r[3] - 0.002 && thickMm <= r[4] + 0.002 && widthMm >= r[5] - 0.2 && widthMm <= r[6] + 0.2);

  if (hitRules.length > 0) {
    const routes = Array.from(new Set(hitRules.map(r => r[0])));
    const routeNames = routes.map(rt => rt === "CAL" ? "CR-CAL（連續退火）" : "CR-BA（罩式退火）").join(" 或 ");
    const notes = Array.from(new Set(hitRules.map(r => r[7]).filter(Boolean)));
    const messages = [
      `✅ 符合 115/4Q 接單範圍：【${matchedSpec.label}】${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm（${surfText}${roughCode ? " / Code " + roughCode : ""}）。`,
      `💡 產製路由：可安排 <b>${routeNames}</b> 生產。`
    ];
    if (notes.length > 0) messages.push(`📌 規範備註：${notes.join("；")}`);
    if (widthMm >= 1700) messages.push(`⚠️ 超寬板排程提示：寬度 ≥ 1,700 mm 需一併安排 ≥ 1,650 mm 搭接訂單，且每次排程需 ≥ 10 捲。`);
    return { status: (notes.length > 0 || widthMm >= 1700) ? "warn" : "ok", shortBadge: `✅ ${routes.join("/")} 可製`, messages };
  }

  const thickMatched = candidateRules.filter(r => thickMm >= r[3] - 0.002 && thickMm <= r[4] + 0.002);
  const minT = Math.min(...candidateRules.map(r => r[3]));
  const maxT = Math.max(...candidateRules.map(r => r[4]));
  const allowedRoutes = Array.from(new Set(candidateRules.map(r => r[0] === "CAL" ? "CR-CAL" : "CR-BA"))).join(" / ");

  const errMsg = thickMatched.length > 0
    ? `❌ 【${matchedSpec.label}】在厚度 ${thickMm.toFixed(3)} mm 下，允許接單寬度為 <b>${thickMatched.map(r => `${r[0]}: ${r[5]}~${r[6]} mm`).join("；")}</b>，目前 ${widthMm.toFixed(1)} mm 超出可製範圍。`
    : `❌ 【${matchedSpec.label}】（僅限 ${allowedRoutes}，${surfText}${roughCode ? " / Code " + roughCode : ""}）可接單厚度為 <b>${minT.toFixed(2)} ~ ${maxT.toFixed(2)} mm</b>，目前 ${thickMm.toFixed(3)} mm 超出可製範圍。`;

  return { status: "err", shortBadge: "❌ 超出可製範圍", messages: [errMsg] };
}

window.evaluateCrSpec115Q4 = evaluateCrSpec115Q4;

function renderCapabilityAndCoilRules(alertId, coilId, thickMm, widthMm, gradeCode, cat, marketLabel, gradeName, surfCode, roughCode) {
  const alertEl = document.getElementById(alertId);
  const coilEl = document.getElementById(coilId);
  if (!alertEl) return;

  const res = evaluateCrSpec115Q4(thickMm, widthMm, gradeCode, gradeName, cat, surfCode, roughCode);
  alertEl.className = res.status === "err"
    ? "p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-xs font-semibold leading-relaxed"
    : (res.status === "warn"
      ? "p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold leading-relaxed"
      : "p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold leading-relaxed");
  alertEl.innerHTML = res.messages.join("<br/>");

  if (coilEl) {
    let wtRule = "寬度 914~1219 mm：訂單重量上限最小值 ≥ 11 MT，下限最大值 ≤ 6 MT";
    if (widthMm < 914) wtRule = "寬度 < 914 mm：訂單重量上限最小值 ≥ 10 MT，下限最大值 ≤ 5 MT";
    else if (widthMm >= 1219 && widthMm < 1350) wtRule = "寬度 1219~1350 mm：訂單重量上限最小值 ≥ 12 MT，下限最大值 ≤ 7 MT";
    else if (widthMm >= 1350) wtRule = "寬度 ≥ 1350 mm：訂單重量上限最小值 ≥ 13 MT，下限最大值 ≤ 8 MT";

    coilEl.innerHTML = `
      <div class="font-bold text-slate-800">📦 115/4Q 鋼捲單重與內徑規範參考：</div>
      <div>• ${wtRule}（訂單上限減下限需 ≥ 3 MT）。</div>
      <div>• 內徑 (ID)：#1CAL 皆採 508 mm；#2/#3CAL 雙相鋼及 ≥ 0.6 mm 鈍面板可選 610 mm（SPP 大片料建議訂 610 mm 且單重 ≥ 10 MT）。</div>
    `;
  }
}

window.renderCapabilityAndCoilRules = renderCapabilityAndCoilRules;

async function initPricingEngine() {
  const statusEl = document.getElementById("pricingTableStatus");
  const gradeSelect = document.getElementById("calc-grade");
  if (!gradeSelect) return;

  const DEFAULT_CR_PRICING = {
    version: "115/4Q 接單範圍 + D-4 美加冷軋附價基準（完整版）",
    grades: [
      { code: "ASTM_CS", name: "ASTM A1008 CS TYPE A/B/C", cat: "CQ", UE: 0, GP: 10 },
      { code: "ASTM_DS", name: "ASTM A1008 DS TYPE A/B", cat: "DQ", UE: 15, GP: 25 },
      { code: "ASTM_DDS", name: "ASTM A1008 DDS", cat: "DDQ_TI", UE: 30, GP: 40 },
      { code: "ASTM_DDS_MOD", name: "ASTM A1008 DDS MOD.", cat: "DDQ_TI", UE: 35, GP: 45 },
      { code: "ASTM_EDDS", name: "ASTM A1008 EDDS", cat: "DDQ_TI", UE: 45, GP: 55 },
      { code: "HSLAS50", name: "ASTM A1008 HSLAS Gr. 50", cat: "HSLAS50", UE: 30, GP: 40 },
      { code: "HSLAS55", name: "ASTM A1008 HSLAS Gr. 55", cat: "HSLAS55", UE: 35, GP: 45 },
      { code: "HSLAS60", name: "ASTM A1008 HSLAS Gr. 60", cat: "HSLAS60", UE: 45, GP: 55 },
      { code: "SS33", name: "ASTM A1008 SS GRADE 33", cat: "SS33", UE: 10, GP: 20 },
      { code: "SL250Y", name: "CSC SL250Y", cat: "SL250", UE: 25, GP: 35 },
      { code: "SL330Y", name: "CSC SL330Y", cat: "SL330", UE: 35, GP: 45 },
      { code: "SL380Y", name: "CSC SL380Y", cat: "SL380", UE: 45, GP: 55 },
      { code: "SL420Y", name: "CSC SL420Y", cat: "SL420", UE: 55, GP: 65 },
      { code: "SPCC_CQ1", name: "JIS SPCC-SD (CQ1)", cat: "CQ", UE: 0, GP: 10 },
      { code: "SPCD_SD", name: "JIS SPCD-SD (D2-F)", cat: "DQ", UE: 15, GP: 25 },
      { code: "SPCE_SD", name: "JIS SPCE-SD (D3-F)", cat: "DDQ", UE: 30, GP: 40 },
      { code: "SPP", name: "JIS G3133 SPP (搪瓷鋼)", cat: "SPP", UE: 25, GP: 35 },
      { code: "DC01", name: "EN 10130 DC01", cat: "CQ", UE: 10, GP: 20 },
      { code: "DC03", name: "EN 10130 DC03", cat: "DQ", UE: 20, GP: 30 },
      { code: "DC04", name: "EN 10130 DC04", cat: "DDQ_TI", UE: 35, GP: 45 },
      { code: "DC05", name: "EN 10130 DC05", cat: "DDQ_TI", UE: 45, GP: 55 },
      { code: "DC06", name: "EN 10130 DC06 (SEDDQ)", cat: "SEDDQ", UE: 55, GP: 65 },
      { code: "HC260LA", name: "EN 10268 HC260LA", cat: "HC260LA", UE: 30, GP: 40 },
      { code: "HC300LA", name: "EN 10268 HC300LA", cat: "HC300LA", UE: 35, GP: 45 },
      { code: "HC340LA", name: "EN 10268 HC340LA", cat: "HC340LA", UE: 40, GP: 50 },
      { code: "HC420LA", name: "EN 10268 HC420LA", cat: "HC420LA", UE: 50, GP: 60 }
    ],
    sizeGeneral: [
      { minT: 0.3, maxT: 0.4, label: "0.3 ≤ T < 0.4 mm", extra: 37 },
      { minT: 0.4, maxT: 0.5, label: "0.4 ≤ T < 0.5 mm", extra: 20 },
      { minT: 0.5, maxT: 99.0, label: "0.5 ≤ T (標準基準)", extra: 0 }
    ],
    qtyDiscount: [
      { minQty: 1001, label: "WT ≥ 1,001 MT", discount: -3 },
      { minQty: 250, label: "250 ≤ WT ≤ 1,000 MT", discount: -2 },
      { minQty: 0, label: "WT < 250 MT", discount: 0 }
    ],
    processExtras: {
      "R20": 25, "R25": 15, "R29": 10, "Cut Edge": 10, "ID (Full Hard)": -15,
      "2D/4D Hardness": 10, "SD Hardness": 5, "1/4 JIS Table A": 15, "ASCF": 10,
      "表面品級 GE": 20, "包裝碼 5PB68": 5, "包裝碼 5PB37": 5
    }
  };

  let pData = JSON.parse(JSON.stringify(DEFAULT_CR_PRICING));
  let loadedSource = "內建附價基準表";

  try {
    const res = await fetch(`./data/pricing.json?t=${Date.now()}`);
    if (res.ok) {
      const extData = await res.json();
      if (extData.grades) {
        pData.grades = Object.entries(extData.grades).map(([k, v]) => ({
          code: k, name: v.name || k, cat: v.cat || "",
          UE: v.UE !== undefined ? v.UE : 0, GP: v.GP !== undefined ? v.GP : 10
        }));
      }
      if (extData.sizeGeneral) pData.sizeGeneral = extData.sizeGeneral;
      if (extData.sizeHighCarbon) pData.sizeHighCarbon = extData.sizeHighCarbon;
      if (extData.qtyDiscount) pData.qtyDiscount = extData.qtyDiscount;
      if (extData.processExtras) pData.processExtras = extData.processExtras;
      loadedSource = extData.meta?.title || "data/pricing.json";
    }
  } catch (err) {}

  pData.grades.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  window.PRICING_DATA = pData;
  window.PRICING_DATA.parsedGrades = pData.grades;

  gradeSelect.innerHTML = pData.grades.map((g, idx) => `<option value="${idx}">${g.name} (+${g.UE > 0 ? '$' + g.UE : '$0'})</option>`).join("");

  const procContainer = document.getElementById("processCheckboxList");
  if (procContainer && pData.processExtras) {
    procContainer.innerHTML = Object.entries(pData.processExtras).map(([pName, pVal]) => `
      <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
        <input type="checkbox" class="proc-checkbox rounded text-blue-900" data-label="${pName}" data-extra="${pVal}" onchange="recalculatePrice(true)" />
        <span>${pName} (+$${pVal})</span>
      </label>`).join("");
  }

  const baseEl = document.getElementById("p-base");
  const freightEl = document.getElementById("p-freight");
  if (baseEl && !parseFloat(baseEl.value)) baseEl.value = 760;
  if (freightEl && !parseFloat(freightEl.value)) freightEl.value = 110;

  if (statusEl) statusEl.innerText = `✅ 已載入：${loadedSource}（共 ${pData.grades.length} 項牌號｜115/4Q 全鋼種檢核已啟用）`;
  crEngineInitialized = true;
  syncInitialUnits();
  recalculatePrice(true);
  if (typeof initEuPricing === 'function') initEuPricing();
}

function syncInitialUnits() {
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.5;
  const thickInEl = document.getElementById("calc-thick-in");
  if (thickInEl && !thickInEl.value) thickInEl.value = (thickMm / 25.4).toFixed(4);
}

function onGaugeChange() {
  const val = parseFloat(document.getElementById("calc-gauge")?.value);
  if (!val) return;
  document.getElementById("calc-thick-mm").value = val.toFixed(3);
  document.getElementById("calc-thick-in").value = (val / 25.4).toFixed(4);
  recalculatePrice(true);
}

function onThickInchInput() {
  const inch = parseFloat(document.getElementById("calc-thick-in")?.value);
  if (inch > 0) {
    document.getElementById("calc-thick-mm").value = (inch * 25.4).toFixed(3);
    const gEl = document.getElementById("calc-gauge");
    if (gEl) gEl.value = "";
    recalculatePrice(true);
  }
}

function onThickMmInput() {
  const mm = parseFloat(document.getElementById("calc-thick-mm")?.value);
  if (mm > 0) {
    document.getElementById("calc-thick-in").value = (mm / 25.4).toFixed(4);
    const gEl = document.getElementById("calc-gauge");
    if (gEl) gEl.value = "";
    recalculatePrice(true);
  }
}

function onWidthPresetChange() {
  const val = parseFloat(document.getElementById("calc-width-preset")?.value);
  if (!val) return;
  document.getElementById("calc-width-mm").value = val.toFixed(1);
  document.getElementById("calc-width-in").value = (val / 25.4).toFixed(2);
  recalculatePrice(true);
}

function onWidthInchInput() {
  const inch = parseFloat(document.getElementById("calc-width-in")?.value);
  if (inch > 0) {
    document.getElementById("calc-width-mm").value = (inch * 25.4).toFixed(1);
    const pEl = document.getElementById("calc-width-preset");
    if (pEl) pEl.value = "";
    recalculatePrice(true);
  }
}

function onWidthMmInput() {
  const mm = parseFloat(document.getElementById("calc-width-mm")?.value);
  if (mm > 0) {
    document.getElementById("calc-width-in").value = (mm / 25.4).toFixed(2);
    const pEl = document.getElementById("calc-width-preset");
    if (pEl) pEl.value = "";
    recalculatePrice(true);
  }
}

function recalculatePrice(autoLookup) {
  if (!window.PRICING_DATA || !window.PRICING_DATA.parsedGrades) return;
  const pData = window.PRICING_DATA;
  const gradeIdx = parseInt(document.getElementById("calc-grade")?.value, 10) || 0;
  const gradeObj = pData.parsedGrades[gradeIdx] || pData.parsedGrades[0];
  const surfCode = document.getElementById("calc-surface")?.value || "UE";
  const roughCode = document.getElementById("calc-roughness")?.value || "35";
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.50;
  const widthMm = parseFloat(document.getElementById("calc-width-mm")?.value) || 1219.2;
  const qtyMt = parseFloat(document.getElementById("calc-qty")?.value) || 100;

  renderCapabilityAndCoilRules("capabilityAlert", "coilRuleBox", thickMm, widthMm, gradeObj.code, gradeObj.cat, "美加冷軋", gradeObj.name, surfCode, roughCode);

  if (autoLookup) {
    const isHighCarbon = gradeObj.cat === "S45CM" || gradeObj.cat === "S50CM" || gradeObj.cat === "S60CM";
    const sizeTiers = isHighCarbon && pData.sizeHighCarbon ? pData.sizeHighCarbon : pData.sizeGeneral;
    const sizeMatch = sizeTiers.find(r => thickMm >= r.minT && thickMm < r.maxT) || { extra: 0, label: "標準基準" };
    document.getElementById("p-size").value = Number(sizeMatch.extra || 0) + (widthMm > 1524 ? 15 : 0);
    const thickLabelEl = document.getElementById("tier-thick-label");
    if (thickLabelEl) thickLabelEl.innerText = sizeMatch.label + (widthMm > 1524 ? ' +超寬(+$15)' : '');

    const gExtra = Number(surfCode === "GP" || surfCode === "GE" ? gradeObj.GP : gradeObj.UE);
    document.getElementById("p-grade").value = gExtra;
    const gradeLabelEl = document.getElementById("tier-grade-label");
    if (gradeLabelEl) gradeLabelEl.innerText = `${gradeObj.name} (${surfCode})`;

    const qtyMatch = pData.qtyDiscount.find(r => (r.minQty === 0 && qtyMt < 250) || (r.minQty === 250 && qtyMt >= 250 && qtyMt <= 1000) || (r.minQty === 1001 && qtyMt > 1000)) || { discount: 0, label: "無" };
    document.getElementById("p-qty-disc").value = Number(qtyMatch.discount || 0);
    const qtyLabelEl = document.getElementById("tier-qty-label");
    if (qtyLabelEl) qtyLabelEl.innerText = qtyMatch.label;
    const qtyHintEl = document.getElementById("qtyTierHint");
    if (qtyHintEl) qtyHintEl.innerText = `目前數量級距：${qtyMatch.label}`;

    let procExtra = 0;
    const checkedLabels = [];
    document.querySelectorAll(".proc-checkbox:checked").forEach(cb => {
      procExtra += Number(cb.dataset.extra || 0);
      checkedLabels.push(cb.dataset.label);
    });
    document.getElementById("p-proc").value = procExtra;
    const procLabelEl = document.getElementById("tier-proc-label");
    if (procLabelEl) procLabelEl.innerText = checkedLabels.length ? checkedLabels.join("、") : "無特殊勾選";
  }

  const base = parseFloat(document.getElementById("p-base")?.value) || 0;
  const size = parseFloat(document.getElementById("p-size")?.value) || 0;
  const grade = parseFloat(document.getElementById("p-grade")?.value) || 0;
  const qtyDisc = parseFloat(document.getElementById("p-qty-disc")?.value) || 0;
  const proc = parseFloat(document.getElementById("p-proc")?.value) || 0;
  const freight = parseFloat(document.getElementById("p-freight")?.value) || 0;

  const fob = base + size + grade + qtyDisc + proc;
  const cfr = fob + freight;
  document.getElementById("total-fob").innerText = `$${fob.toFixed(0)}`;
  document.getElementById("total-cfr").innerText = `$${cfr.toFixed(0)}`;
  const tonsEl = document.getElementById("total-tons-summary");
  const amtEl = document.getElementById("total-amount-summary");
  if (tonsEl) tonsEl.innerText = `總試算量：${qtyMt.toLocaleString()} MT`;
  if (amtEl) amtEl.innerText = `預估 CFR 總金額：$${Math.round(cfr * qtyMt).toLocaleString()}`;
}

function resetCalculator() {
  document.getElementById("calc-grade").selectedIndex = 0;
  document.getElementById("calc-surface").value = "UE";
  document.getElementById("calc-roughness").value = "35";
  document.getElementById("calc-thick-mm").value = "1.50";
  document.getElementById("calc-thick-in").value = (1.50 / 25.4).toFixed(4);
  document.getElementById("calc-width-mm").value = "1219.2";
  document.getElementById("calc-width-in").value = "48.00";
  document.getElementById("calc-qty").value = "100";
  document.getElementById("p-base").value = 760;
  document.getElementById("p-freight").value = 110;
  document.querySelectorAll(".proc-checkbox").forEach(cb => { cb.checked = false; });
  recalculatePrice(true);
  if (typeof initEuPricing === 'function') initEuPricing();
}

function copyQuoteSummary() {
  if (!window.PRICING_DATA || !window.PRICING_DATA.parsedGrades) return;
  const gradeIdx = parseInt(document.getElementById("calc-grade")?.value, 10) || 0;
  const gradeObj = window.PRICING_DATA.parsedGrades[gradeIdx] || window.PRICING_DATA.parsedGrades[0];
  const thickMm = document.getElementById("calc-thick-mm").value;
  const thickIn = document.getElementById("calc-thick-in").value;
  const widthMm = document.getElementById("calc-width-mm").value;
  const widthIn = document.getElementById("calc-width-in").value;
  const qty = document.getElementById("calc-qty").value;
  const fob = document.getElementById("total-fob").innerText;
  const cfr = document.getElementById("total-cfr").innerText;
  const capability = document.getElementById("capabilityAlert")?.innerText || "";

  const text = [
    "【中貿國際 P15 | 美加冷軋鋼捲詢單試算摘要】",
    `• 材質牌號：${gradeObj.name}`,
    `• 規格尺寸：${thickMm} mm (${thickIn}") × ${widthMm} mm (${widthIn}")`,
    `• 詢單數量：${qty} MT`,
    `• 產製檢核：${capability}`,
    `• 試算價格：FOB ${fob}/MT ｜ CFR ${cfr}/MT`
  ].join("\n");

  navigator.clipboard.writeText(text).then(() => alert("已複製試算摘要，可直接貼入信件或 Line！")).catch(() => alert(text));
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPricingEngine);
} else {
  initPricingEngine();
}
