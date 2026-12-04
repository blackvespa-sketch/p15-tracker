// js/calc-eu.js - 歐洲獨立試算 (A-2)

const EU_GRADES = [
  { code: "DC01", name: "EN 10130 DC01", UE: 0, GP: 13 },
  { code: "DC03", name: "EN 10130 DC03", UE: 11, GP: 24 },
  { code: "DC04", name: "EN 10130 DC04", UE: 16, GP: 29 },
  { code: "DC04ED", name: "EN 10130 DC04ED / EK", UE: 50, GP: 63 },
  { code: "DC05", name: "EN 10130 DC05", UE: 35, GP: 48 },
  { code: "DC06", name: "EN 10130 DC06 (IF)", UE: 50, GP: 63 },
  { code: "DC07", name: "EN 10130 DC07 (IF)", UE: 60, GP: 73 },
  { code: "HC220Y", name: "EN HC220Y / HC220P", UE: 25, GP: 38 },
  { code: "HC260Y", name: "EN HC260Y", UE: 40, GP: 53 },
  { code: "HC260LA", name: "EN HC260LA", UE: 25, GP: 38 },
  { code: "HC300LA", name: "EN HC300LA", UE: 35, GP: 48 },
  { code: "HC340LA", name: "EN HC340LA", UE: 45, GP: 58 },
  { code: "HC380LA", name: "EN HC380LA", UE: 60, GP: 73 },
  { code: "HC420LA", name: "EN HC420LA", UE: 85, GP: 98 }
];
window.EU_GRADES = EU_GRADES;

function initEuPricing() {
  const select = document.getElementById("eu-calc-grade");
  if (!select) return;
  select.innerHTML = EU_GRADES.map((g, idx) => `<option value="${idx}">${g.name} (+${g.UE > 0 ? '$'+g.UE : '$0'})</option>`).join("");
  recalculateEuPrice(true);
}

function recalculateEuPrice(autoLookup) {
  const gradeIdx = parseInt(document.getElementById("eu-calc-grade")?.value, 10) || 0;
  const gradeObj = EU_GRADES[gradeIdx] || EU_GRADES[0];
  const surfCode = document.getElementById("eu-calc-surface")?.value || "UE";
  const thickMm = parseFloat(document.getElementById("eu-calc-thick-mm")?.value) || 1.0;
  const widthMm = parseFloat(document.getElementById("eu-calc-width-mm")?.value) || 1219.2;

  if (autoLookup) {
    let sizeExtra = 0;
    if (thickMm < 0.45) sizeExtra = 55;
    else if (thickMm < 0.60) sizeExtra = 35;
    else if (thickMm < 0.80) sizeExtra = 20;
    else if (thickMm < 1.20) sizeExtra = 10;
    
    if (widthMm > 1524) sizeExtra += 15;
    
    document.getElementById("eu-p-size").value = sizeExtra;
    document.getElementById("eu-tier-thick-label").innerText = `尺寸查表 ${thickMm.toFixed(2)}mm` + (widthMm > 1524 ? ' +超寬(+$15)' : '');
    
    const gradeExtra = surfCode === "GP" ? gradeObj.GP : gradeObj.UE;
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
  document.getElementById("eu-calc-qty").value = "100";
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
