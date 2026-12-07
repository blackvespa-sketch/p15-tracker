// js/calc-eu.js - 歐洲獨立試算 (A-2) V7.1 含獨立保底牌號與 115/4Q 檢核

const EU_FALLBACK_GRADES = [
  { code: "DC01", name: "EN 10130 DC01", cat: "CQ", UE: 10, GP: 20 },
  { code: "DC03", name: "EN 10130 DC03", cat: "DQ", UE: 20, GP: 30 },
  { code: "DC04", name: "EN 10130 DC04", cat: "DDQ_TI", UE: 35, GP: 45 },
  { code: "DC05", name: "EN 10130 DC05", cat: "DDQ_TI", UE: 45, GP: 55 },
  { code: "DC06", name: "EN 10130 DC06 (SEDDQ)", cat: "SEDDQ", UE: 55, GP: 65 },
  { code: "SPP", name: "JIS G3133 SPP (搪瓷鋼)", cat: "SPP", UE: 25, GP: 35 },
  { code: "HC260LA", name: "EN 10268 HC260LA", cat: "HC260LA", UE: 30, GP: 40 },
  { code: "HC300LA", name: "EN 10268 HC300LA", cat: "HC300LA", UE: 35, GP: 45 },
  { code: "HC340LA", name: "EN 10268 HC340LA", cat: "HC340LA", UE: 40, GP: 50 },
  { code: "HC420LA", name: "EN 10268 HC420LA", cat: "HC420LA", UE: 50, GP: 60 },
  { code: "SL250Y", name: "CSC SL250Y", cat: "SL250", UE: 25, GP: 35 },
  { code: "SL330Y", name: "CSC SL330Y", cat: "SL330", UE: 35, GP: 45 }
];

function getEuAvailableGrades() {
  const pData = window.PRICING_DATA;
  if (pData && Array.isArray(pData.parsedGrades) && pData.parsedGrades.length > 0) {
    return pData.parsedGrades;
  }
  return EU_FALLBACK_GRADES;
}

function initEuPricing() {
  const select = document.getElementById("eu-calc-grade");
  if (!select) return;

  const grades = getEuAvailableGrades();
  select.innerHTML = grades.map((g, idx) => {
    const extraVal = Number(g.UE || 0);
    const sign = extraVal > 0 ? `+$${extraVal}` : (extraVal < 0 ? `-$${Math.abs(extraVal)}` : "$0");
    return `<option value="${idx}">${g.name} (${sign})</option>`;
  }).join("");
  recalculateEuPrice(true);
}

function runEuCapabilityCheck(thickMm, widthMm, gradeCode, cat, gradeName, surfCode) {
  if (typeof window.renderCapabilityAndCoilRules === "function") {
    window.renderCapabilityAndCoilRules("euCapabilityAlert", "euCoilRuleBox", thickMm, widthMm, gradeCode, cat, "歐洲冷軋", gradeName, surfCode, null);
    return;
  }
  const alertEl = document.getElementById("euCapabilityAlert");
  if (alertEl) {
    alertEl.className = "p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold leading-relaxed";
    alertEl.innerText = "⚠️ 正在載入 115/4Q 接單檢核規則，請重新整理頁面。";
  }
}

function recalculateEuPrice(autoLookup) {
  const grades = getEuAvailableGrades();
  const gradeIdx = parseInt(document.getElementById("eu-calc-grade")?.value, 10) || 0;
  const gradeObj = grades[gradeIdx] || grades[0];

  const surfCode = document.getElementById("eu-calc-surface")?.value || "UE";
  const thickMm = parseFloat(document.getElementById("eu-calc-thick-mm")?.value) || 1.0;
  const widthMm = parseFloat(document.getElementById("eu-calc-width-mm")?.value) || 1219.2;

  runEuCapabilityCheck(thickMm, widthMm, gradeObj.code, gradeObj.cat, gradeObj.name, surfCode);

  if (autoLookup) {
    let sizeExtra = 0;
    if (thickMm < 0.45) sizeExtra = 55;
    else if (thickMm < 0.60) sizeExtra = 35;
    else if (thickMm < 0.80) sizeExtra = 20;
    else if (thickMm < 1.20) sizeExtra = 10;
    if (widthMm > 1524) sizeExtra += 15;

    document.getElementById("eu-p-size").value = sizeExtra;
    const thickLabelEl = document.getElementById("eu-tier-thick-label");
    if (thickLabelEl) thickLabelEl.innerText = `歐洲尺寸加價表 ${thickMm.toFixed(2)}mm` + (widthMm > 1524 ? ' +超寬(+$15)' : '');

    const gradeExtra = Number(surfCode === "GP" || surfCode === "GE" ? gradeObj.GP : gradeObj.UE);
    document.getElementById("eu-p-grade").value = gradeExtra;
    const gradeLabelEl = document.getElementById("eu-tier-grade-label");
    if (gradeLabelEl) gradeLabelEl.innerText = `${gradeObj.name} (${surfCode})`;
  }

  const base = parseFloat(document.getElementById("eu-p-base")?.value) || 0;
  const size = parseFloat(document.getElementById("eu-p-size")?.value) || 0;
  const grade = parseFloat(document.getElementById("eu-p-grade")?.value) || 0;
  const freight = parseFloat(document.getElementById("eu-p-freight")?.value) || 0;

  const fob = base + size + grade;
  const cfr = fob + freight;

  document.getElementById("eu-total-fob").innerText = `$${fob.toFixed(0)}`;
  document.getElementById("eu-total-cfr").innerText = `$${cfr.toFixed(0)}`;
}

function resetEuCalculator() {
  const select = document.getElementById("eu-calc-grade");
  if (select) select.selectedIndex = 0;
  document.getElementById("eu-calc-surface").value = "UE";
  document.getElementById("eu-calc-thick-mm").value = "1.00";
  document.getElementById("eu-calc-width-mm").value = "1219.2";
  document.getElementById("eu-p-base").value = 760;
  document.getElementById("eu-p-size").value = 0;
  document.getElementById("eu-p-grade").value = 0;
  document.getElementById("eu-p-freight").value = 80;
  recalculateEuPrice(true);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initEuPricing);
} else {
  initEuPricing();
}
