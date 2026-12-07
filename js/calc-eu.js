// js/calc-eu.js - 歐洲獨立試算 (A-2) V7.0 對齊 115/4Q 全鋼種檢核矩陣版

function initEuPricing() {
  const select = document.getElementById("eu-calc-grade");
  if (!select) return;

  const pData = window.PRICING_DATA;
  if (pData && pData.parsedGrades) {
    select.innerHTML = pData.parsedGrades.map((g, idx) => {
      const extraVal = Number(g.UE || 0);
      const sign = extraVal > 0 ? `+$${extraVal}` : (extraVal < 0 ? `-$${Math.abs(extraVal)}` : "$0");
      return `<option value="${idx}">${g.name} (${sign})</option>`;
    }).join("");
  }
  recalculateEuPrice(true);
}

function runEuCapabilityCheck(thickMm, widthMm, gradeCode, cat, gradeName, surfCode) {
  // 直接呼叫 calc-cr.js 內的 115/4Q 完整檢核矩陣（歐洲頁面無獨立粗糙度選單，傳入 null 自動比對該鋼種可用粗糙度）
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
  const pData = window.PRICING_DATA;
  const hasGrades = pData && Array.isArray(pData.parsedGrades) && pData.parsedGrades.length > 0;
  const gradeIdx = parseInt(document.getElementById("eu-calc-grade")?.value, 10) || 0;
  const gradeObj = hasGrades ? (pData.parsedGrades[gradeIdx] || pData.parsedGrades[0]) : { code: "DC01", name: "EN 10130 DC01", cat: "CQ", UE: 10, GP: 20 };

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