// js/calc-cr.js (V6.36 IIFE-isolated module)
(function() {
// js/calc-cr.js - A-1 美加冷軋單筆試算引擎（D-4 附價表 + 115/4Q 全鋼種產製檢核）

const SPEC_MATRIX_115Q4 = [
  { label: "SPP (搪瓷鋼片)", patterns: ["SPP"], rules: [
    ["CAL", "UE", "35", 0.40, 0.59, 850, 1219, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
    ["CAL", "UE", "35", 0.60, 0.90, 850, 1500, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
    ["CAL", "UE", "35", 0.91, 1.00, 850, 1380, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
    ["CAL", "UE", "35", 1.01, 1.20, 850, 1350, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
    ["CAL", "UE", "35", 1.21, 1.40, 850, 1280, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"],
    ["CAL", "UE", "35", 1.41, 2.00, 850, 1350, "大片料請訂內徑 610 mm、Min. Label Weight ≥ 10 MT"]
  ]},
  { label: "SEDDQ (DC06 / DC07)", patterns: ["DC06", "DC07", "SEDDQ"], rules: [
    ["CAL", "UE", "35", 0.60, 0.69, 850, 1676, "含硼鋼寬至 1676 mm（一般 1500 mm）"],
    ["CAL", "UE", "35", 0.70, 0.79, 850, 1776, "含鈦鋼寬至 1776 mm"],
    ["CAL", "UE", "35", 0.80, 1.00, 850, 1830, "含鈦鋼至 1830 mm（含硼鋼限 1676 mm）"],
    ["CAL", "GP", "35", 0.60, 0.69, 850, 1400, ""],
    ["CAL", "GP", "35", 0.70, 1.00, 850, 1676, ""]
  ]},
  { label: "EDDQ / DDQ (DDS / EDDS / DC04 / DC05)", patterns: ["EDDS", "DC05", "DDS", "DC04", "DDQ"], rules: [
    ["CAL", "UE", "35", 0.41, 0.50, 850, 1250, ""],
    ["CAL", "UE", "35", 0.51, 0.59, 850, 1350, ""],
    ["CAL", "UE", "35", 0.60, 0.69, 850, 1500, ""],
    ["CAL", "UE", "35", 0.70, 0.79, 850, 1776, ""],
    ["CAL", "UE", "35", 0.80, 1.60, 850, 1830, ""],
    ["CAL", "UE", "35", 1.61, 2.00, 850, 1676, ""],
    ["CAL", "GP", "35", 0.40, 0.69, 850, 1400, ""],
    ["CAL", "GP", "35", 0.70, 2.00, 850, 1676, ""],
    ["CAL", "GE", "35", 0.40, 0.69, 850, 1400, ""],
    ["CAL", "GE", "35", 0.70, 2.00, 850, 1676, ""]
  ]},
  { label: "DQ (ASTM DS / EN DC03 / SPCD)", patterns: ["SPCD", "ASTM_DS", "DS TYPE", "A1008 DS", "DC03", "DQ"], rules: [
    ["CAL", "UE", "35", 0.40, 0.49, 850, 1250, ""],
    ["CAL", "UE", "35", 0.50, 0.59, 850, 1410, ""],
    ["CAL", "UE", "35", 0.60, 0.69, 850, 1630, ""],
    ["CAL", "UE", "35", 0.70, 0.79, 850, 1750, ""],
    ["CAL", "UE", "35", 0.80, 1.60, 850, 1830, ""],
    ["CAL", "UE", "35", 1.61, 2.00, 850, 1676, ""],
    ["BA", "UE", "35", 0.40, 3.20, 780, 1250, ""],
    ["CAL", "GP", "35", 0.40, 2.00, 850, 1676, ""],
    ["CAL", "GE", "35", 0.40, 2.00, 850, 1676, ""]
  ]},
  { label: "高強度結構鋼 (SL250Y ~ SL420Y)", patterns: ["SL250", "SL330", "SL380", "SL420"], rules: [
    ["CAL", "UE", "25", 0.60, 2.20, 914, 1260, ""],
    ["CAL", "GP", "25", 0.60, 2.20, 914, 1260, ""],
    ["BA", "UE", "25", 2.01, 3.00, 850, 1260, ""]
  ]},
  { label: "高強度低合金 (HSLAS / HC-LA / SPFC)", patterns: ["HSLAS", "HC260", "HC300", "HC340", "HC380", "HC420", "SPFC", "J2340", "050XLF"], rules: [
    ["CAL", "UE", "35", 0.50, 2.00, 850, 1676, ""],
    ["CAL", "GP", "35", 0.70, 2.00, 850, 1510, ""],
    ["CAL", "GE", "35", 0.60, 1.20, 850, 1500, ""]
  ]},
  { label: "結構級 / 中高碳鋼 (SS33 / S45CM~S60CM)", patterns: ["SS33", "S45CM", "S50CM", "S60CM", "SAE1035", "SAE1045", "SAE1055"], rules: [
    ["BA", "UE", "35", 0.40, 2.50, 850, 1260, ""],
    ["BA", "UE", "25", 0.40, 2.50, 850, 1219, ""],
    ["BA", "UE", "20", 0.40, 2.50, 850, 1219, ""]
  ]},
  { label: "一般商業級 CQ (ASTM CS / SPCC / EN DC01 / SAE1006~1020)", patterns: ["ASTM_CS", "CS TYPE", "SPCC", "DC01", "SAE1006", "SAE1008", "SAE1010", "SAE1012", "SAE1017", "SAE1020", "CQ"], rules: [
    ["CAL", "UE", "35", 0.40, 2.30, 850, 1830, ""],
    ["BA", "UE", "35", 0.20, 3.20, 760, 1250, ""],
    ["CAL", "GP", "35", 0.50, 1.60, 850, 1350, ""],
    ["BA", "GP", "35", 0.30, 3.20, 780, 1260, ""],
    ["BA", "UE", "25", 0.30, 2.00, 780, 1250, ""],
    ["CAL", "UE", "25", 0.50, 1.59, 850, 1250, ""],
    ["BA", "UE", "20", 0.40, 1.60, 780, 1250, ""]
  ]}
];

function evaluateCrSpec115Q4(thickMm, widthMm, gradeCode, gradeName, cat, surfCode, roughCode) {
  const token = `${String(gradeCode || "")} ${String(gradeName || "")} ${String(cat || "")}`.toUpperCase();
  const matchedSpec = SPEC_MATRIX_115Q4.find(s => s.patterns.some(p => token.includes(p.toUpperCase())));
  if (!matchedSpec) {
    if (thickMm < 0.20 || thickMm > 3.20 || widthMm < 760 || widthMm > 1830) {
      return { status: "err", shortBadge: "❌ 超出接單範圍", messages: [`❌ 規格 ${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm 超出中鋼冷軋接單基本範圍（0.20~3.20 mm × 760~1830 mm）。`] };
    }
    return { status: "warn", shortBadge: "⚠️ 需核對規範", messages: [`⚠️ 牌號「${gradeName || gradeCode}」基本尺寸在 0.20~3.20 mm 內，報價前請核對 115/4Q 接單範圍表。`] };
  }
  const candidateRules = matchedSpec.rules.filter(r => (!surfCode || r[1] === surfCode) && (!roughCode || r[2] === roughCode));
  if (candidateRules.length === 0) {
    const avail = Array.from(new Set(matchedSpec.rules.map(r => `${r[1]} / Code ${r[2]}`))).join("、");
    return { status: "err", shortBadge: "❌ 無此等級/表面", messages: [`❌ 【${matchedSpec.label}】在 115/4Q 規範中未開放此表面組合，可接單組合為：<b>${avail}</b>。`] };
  }
  const hitRules = candidateRules.filter(r => thickMm >= r[3] - 0.002 && thickMm <= r[4] + 0.002 && widthMm >= r[5] - 0.2 && widthMm <= r[6] + 0.2);
  if (hitRules.length > 0) {
    const routes = Array.from(new Set(hitRules.map(r => r[0])));
    const routeNames = routes.map(rt => rt === "CAL" ? "CR-CAL（連續退火）" : "CR-BA（罩式退火）").join(" 或 ");
    const notes = Array.from(new Set(hitRules.map(r => r[7]).filter(Boolean)));
    const msgs = [
      `✅ 符合 115/4Q 接單範圍：【${matchedSpec.label}】${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm。`,
      `💡 產製路由：可安排 <b>${routeNames}</b> 生產。`
    ];
    if (notes.length > 0) msgs.push(`📌 特別規範：${notes.join("；")}`);
    return { status: "ok", shortBadge: `✅ ${routes.join("/")} 可製`, messages: msgs };
  }
  return { status: "err", shortBadge: "❌ 超出可製範圍", messages: [`❌ 【${matchedSpec.label}】目前尺寸 ${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm 超出 115/4Q 可製範圍。`] };
}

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
    coilEl.innerHTML = `<div class="font-bold text-slate-800">📦 115/4Q 鋼捲單重與內徑規範參考：</div><div>• 寬度 914~1219 mm：訂單重量上限最小值 ≥ 11 MT，下限最大值 ≤ 6 MT（上限減下限需 ≥ 3 MT）。</div>`;
  }
}

// 修正 D-4 製程／切邊／粗糙度／硬度／包裝加價基準（依據 2026/12/2 官方 D-4 附價表）
const D4_CORRECTED_PROCESS_EXTRAS = {
  "R20": 8,
  "R25": 4,
  "R29": 6,
  "Cut Edge": 5,
  "1D (Full Hard)": -10,
  "2D/4D Hardness": 20,
  "8D Hardness": 10,
  "Thickness 1/4 JIS Table A": 7,
  "ASCF": -30,
  "表面品級 GE": 30,
  "包裝碼 5PB68": 5,
  "包裝碼 5PB37": 0
};

async function initPricingEngine() {
  const statusEl = document.getElementById("pricingTableStatus");
  const gradeSelect = document.getElementById("calc-grade");
  if (!gradeSelect) return;

  let extData = window.__EMBEDDED_PRICING__;
  try {
    const res = await fetch(`./data/pricing.json?t=${Date.now()}`);
    if (res.ok) extData = await res.json();
  } catch (e) {}

  const pData = JSON.parse(JSON.stringify(extData || {}));
  // 確保 D-4 製程與其他加價數值與 2026/12/2 官方表 100% 一致
  pData.processExtras = Object.assign({}, D4_CORRECTED_PROCESS_EXTRAS, pData.processExtras || {}, D4_CORRECTED_PROCESS_EXTRAS);

  pData.parsedGrades = Object.entries(pData.grades || {}).map(([k, v]) => ({
    code: k,
    name: v.name || k,
    cat: v.cat || "",
    UE: Number(v.UE ?? 0),
    GP: (v.GP === null || v.GP === undefined || v.GP === "-") ? null : Number(v.GP)
  })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));

  window.PRICING_DATA = pData;

  gradeSelect.innerHTML = pData.parsedGrades.map((g, idx) =>
    `<option value="${idx}">${g.name} (+${g.UE > 0 ? "$" + g.UE : "$0"})</option>`
  ).join("");

  const procContainer = document.getElementById("processCheckboxList");
  if (procContainer && pData.processExtras) {
    procContainer.innerHTML = Object.entries(pData.processExtras).map(([pName, pVal]) => {
      const num = Number(pVal || 0);
      const signStr = num >= 0 ? `+$${num}` : `-$${Math.abs(num)}`;
      return `
        <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
          <input type="checkbox" class="proc-checkbox rounded text-blue-900" data-label="${pName}" data-extra="${num}" onchange="recalculatePrice(true)" />
          <span>${pName} (${signStr})</span>
        </label>
      `;
    }).join("");
  }

  if (statusEl) {
    statusEl.innerText = `✅ 已載入：${pData.meta?.title || "D-4 附價表"}（共 ${pData.parsedGrades.length} 項牌號｜2026/12/2 官方 D-4 全鋼種與製程附價已校準）`;
  }
  onThickMmInput();
  onWidthMmInput();
  recalculatePrice(true);
  if (typeof initEuPricing === "function") initEuPricing();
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
    recalculatePrice(true);
  }
}
function onThickMmInput() {
  const mm = parseFloat(document.getElementById("calc-thick-mm")?.value);
  if (mm > 0) {
    document.getElementById("calc-thick-in").value = (mm / 25.4).toFixed(4);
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
    recalculatePrice(true);
  }
}
function onWidthMmInput() {
  const mm = parseFloat(document.getElementById("calc-width-mm")?.value);
  if (mm > 0) {
    document.getElementById("calc-width-in").value = (mm / 25.4).toFixed(2);
    recalculatePrice(true);
  }
}

function recalculatePrice(autoLookup) {
  if (!window.PRICING_DATA?.parsedGrades) return;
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
    const isHighCarbon = ["S45CM", "S50CM", "S60CM"].includes(gradeObj.cat);
    const sizeTiers = isHighCarbon && pData.sizeHighCarbon ? pData.sizeHighCarbon : pData.sizeGeneral;
    const sizeMatch = sizeTiers.find(r => thickMm >= r.minT && thickMm < r.maxT) || { extra: 0, label: "標準基準" };
    document.getElementById("p-size").value = Number(sizeMatch.extra || 0) + (widthMm > 1524 ? 15 : 0);
    document.getElementById("tier-thick-label").innerText = sizeMatch.label + (widthMm > 1524 ? " +超寬(+$15)" : "");

    let resolvedGradeExtra = gradeObj.UE;
    let gradeNote = `${gradeObj.name} (${surfCode})`;
    if (surfCode === "GP") {
      if (gradeObj.GP === null) {
        resolvedGradeExtra = gradeObj.UE;
        gradeNote = `${gradeObj.name} (⚠️ D-4無GP附價，暫帶UE $${gradeObj.UE})`;
      } else {
        resolvedGradeExtra = gradeObj.GP;
      }
    } else if (surfCode === "GE") {
      resolvedGradeExtra = gradeObj.UE + 30;
      gradeNote = `${gradeObj.name} (GE = UE $${gradeObj.UE} + $30)`;
    }
    document.getElementById("p-grade").value = Number(resolvedGradeExtra);
    document.getElementById("tier-grade-label").innerText = gradeNote;

    const qtyMatch = pData.qtyDiscount.find(r =>
      (r.minQty === 0 && qtyMt < 250) ||
      (r.minQty === 250 && qtyMt >= 250 && qtyMt <= 1000) ||
      (r.minQty === 1001 && qtyMt > 1000)
    ) || { discount: 0, label: "無" };
    document.getElementById("p-qty-disc").value = Number(qtyMatch.discount || 0);
    document.getElementById("tier-qty-label").innerText = qtyMatch.label;

    // 粗糙度下拉若選 Code 20 (+$8) 或 Code 25 (+$5) 且未重複勾選，自動納入
    let roughExtra = 0;
    const checked = [];
    let hasR20Checked = false;
    let hasR25Checked = false;
    let procExtra = 0;

    document.querySelectorAll(".proc-checkbox:checked").forEach(cb => {
      const lbl = cb.dataset.label || "";
      if (lbl === "R20") hasR20Checked = true;
      if (lbl === "R25") hasR25Checked = true;
      procExtra += Number(cb.dataset.extra || 0);
      checked.push(lbl);
    });

    if (roughCode === "20" && !hasR20Checked) {
      roughExtra = Number(pData.processExtras?.["R20"] ?? 8);
      checked.unshift("Code 20 粗糙度");
    } else if (roughCode === "25" && !hasR25Checked) {
      roughExtra = Number(pData.processExtras?.["R25"] ?? 5);
      checked.unshift("Code 25 粗糙度");
    }

    document.getElementById("p-proc").value = procExtra + roughExtra;
    document.getElementById("tier-proc-label").innerText = checked.length ? checked.join("、") : "無特殊勾選";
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
  document.getElementById("total-tons-summary").innerText = `總試算量：${qtyMt.toLocaleString()} MT`;
  document.getElementById("total-amount-summary").innerText = `預估 CFR 總金額：$${Math.round(cfr * qtyMt).toLocaleString()}`;
}

function resetCalculator() {
  if (document.getElementById("calc-grade")) document.getElementById("calc-grade").selectedIndex = 0;
  if (document.getElementById("calc-surface")) document.getElementById("calc-surface").value = "UE";
  if (document.getElementById("calc-roughness")) document.getElementById("calc-roughness").value = "35";
  if (document.getElementById("calc-gauge")) document.getElementById("calc-gauge").value = "";
  if (document.getElementById("calc-thick-mm")) document.getElementById("calc-thick-mm").value = "1.50";
  if (document.getElementById("calc-width-preset")) document.getElementById("calc-width-preset").value = "1219.2";
  if (document.getElementById("calc-width-mm")) document.getElementById("calc-width-mm").value = "1219.2";
  if (document.getElementById("calc-qty")) document.getElementById("calc-qty").value = "100";
  if (document.getElementById("p-base")) document.getElementById("p-base").value = 760;
  if (document.getElementById("p-freight")) document.getElementById("p-freight").value = 110;
  document.querySelectorAll(".proc-checkbox").forEach(cb => { cb.checked = false; });
  onThickMmInput();
  onWidthMmInput();
  recalculatePrice(true);
}

function copyQuoteSummary() {
  const gradeObj = window.PRICING_DATA?.parsedGrades?.[parseInt(document.getElementById("calc-grade")?.value, 10) || 0];
  const text = `【中貿國際 P15 | 美加冷軋試算】\n• 材質：${gradeObj?.name || "-"}\n• 尺寸：${document.getElementById("calc-thick-mm").value} mm × ${document.getElementById("calc-width-mm").value} mm\n• 數量：${document.getElementById("calc-qty").value} MT\n• FOB：${document.getElementById("total-fob").innerText} ｜ CFR：${document.getElementById("total-cfr").innerText}`;
  navigator.clipboard.writeText(text).then(() => alert("已複製試算摘要！")).catch(() => alert(text));
}

window.evaluateCrSpec115Q4 = evaluateCrSpec115Q4;
window.renderCapabilityAndCoilRules = renderCapabilityAndCoilRules;
window.onGaugeChange = onGaugeChange;
window.onThickInchInput = onThickInchInput;
window.onThickMmInput = onThickMmInput;
window.onWidthPresetChange = onWidthPresetChange;
window.onWidthInchInput = onWidthInchInput;
window.onWidthMmInput = onWidthMmInput;
window.recalculatePrice = recalculatePrice;
window.resetCalculator = resetCalculator;
window.copyQuoteSummary = copyQuoteSummary;

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPricingEngine);
else initPricingEngine();
})();
