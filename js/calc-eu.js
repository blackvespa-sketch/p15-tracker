// js/calc-eu.js - 歐洲獨立試算 (A-2) V5.5 升級版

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

function recalculateEuPrice(autoLookup) {
  if (!window.PRICING_DATA || !window.PRICING_DATA.parsedGrades) return;
  const pData = window.PRICING_DATA;
  const gradeIdx = parseInt(document.getElementById("eu-calc-grade")?.value, 10) || 0;
  const gradeObj = pData.parsedGrades[gradeIdx] || pData.parsedGrades[0];
  const surfCode = document.getElementById("eu-calc-surface")?.value || "UE";
  const thickMm = parseFloat(document.getElementById("eu-calc-thick-mm")?.value) || 1.0;
  const widthMm = parseFloat(document.getElementById("eu-calc-width-mm")?.value) || 1219.2;

  // 1. 產製檢核 (共用 A-1 的邏輯)
  if (typeof checkCapabilityAndCoilRules === "function") {
      const alertEl = document.getElementById("euCapabilityAlert");
      const coilEl = document.getElementById("euCoilRuleBox");
      if (alertEl) alertEl.id = "capabilityAlert"; // 暫時借用 A-1 的 ID 讓共用 function 抓得到
      if (coilEl) coilEl.id = "coilRuleBox";
      
      checkCapabilityAndCoilRules(thickMm, widthMm, gradeObj.code, gradeObj.cat);
      
      if (alertEl) alertEl.id = "euCapabilityAlert"; // 算完還原
      if (coilEl) coilEl.id = "euCoilRuleBox";
  }

  // 2. 自動查表與加總
  if (autoLookup) {
    let sizeExtra = 0;
    if (thickMm < 0.45) sizeExtra = 55;
    else if (thickMm < 0.60) sizeExtra = 35;
    else if (thickMm < 0.80) sizeExtra = 20;
    else if (thickMm < 1.20) sizeExtra = 10;
    
    if (widthMm > 1524) sizeExtra += 15;
    
    document.getElementById("eu-p-size").value = sizeExtra;
    document.getElementById("eu-tier-thick-label").innerText = `歐洲尺寸加價表 ${thickMm.toFixed(2)}mm` + (widthMm > 1524 ? ' +超寬(+$15)' : '');
    
    const gradeExtra = surfCode === "GP" || surfCode === "GE" ? gradeObj.GP : gradeObj.UE;
    document.getElementById("eu-p-grade").value = gradeExtra;
    document.getElementById("eu-tier-grade-label").innerText = `${gradeObj.name} (${surfCode})`;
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
  document.getElementById("eu-calc-grade").selectedIndex = 0;
  document.getElementById("eu-calc-surface").value = "UE";
  document.getElementById("eu-calc-thick-mm").value = "1.00";
  document.getElementById("eu-calc-width-mm").value = "1219.2";
  document.getElementById("eu-p-base").value = 760;
  document.getElementById("eu-p-size").value = 0;
  document.getElementById("eu-p-grade").value = 0;
  document.getElementById("eu-p-freight").value = 80;
  recalculateEuPrice(true);
}
