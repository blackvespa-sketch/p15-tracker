// js/calc-eu.js - V6.0 歐洲專用 EN 規格獨立試算與 DDP 模組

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

function initEuPricing() {
  const select = document.getElementById("eu-calc-grade");
  if (select) {
    select.innerHTML = EU_GRADES.map((g, idx) => `<option value="${idx}">${g.name} (+${g.UE > 0 ? '$'+g.UE : '$0'})</option>`).join("");
  }
  recalcEuFob();
}

function recalcEuFob() {
  const gradeIdx = parseInt(document.getElementById("eu-calc-grade")?.value, 10) || 0;
  const gradeObj = EU_GRADES[gradeIdx] || EU_GRADES[0];
  const surfCode = document.getElementById("eu-calc-surface")?.value || "UE";
  const thickMm = parseFloat(document.getElementById("eu-calc-thick")?.value) || 1.0;
  const widthMm = parseFloat(document.getElementById("eu-calc-width")?.value) || 1219.2;

  // 歐洲尺寸加價預設以 1.2mm 為基準 (若要連動 pData 請再通知)
  let sizeExtra = 0;
  if (thickMm < 0.45) sizeExtra = 55;
  else if (thickMm < 0.60) sizeExtra = 35;
  else if (thickMm < 0.80) sizeExtra = 20;
  else if (thickMm < 1.20) sizeExtra = 10;
  
  if (widthMm > 1524) sizeExtra += 15;
  
  const gradeExtra = surfCode === "GP" ? gradeObj.GP : gradeObj.UE;
  const baseFob = parseFloat(document.getElementById("eu-base-fob")?.value) || 760;
  
  const finalFob = baseFob + sizeExtra + gradeExtra;
  document.getElementById("eu-fob-usd").value = finalFob.toFixed(1);
  
  document.getElementById("eu-fob-detail").innerText = `(材質 +$${gradeExtra} / 尺寸 +$${sizeExtra})`;
}

function executeEuDdp() {
  const fobUsd = parseFloat(document.getElementById("eu-fob-usd")?.value) || 0;
  const freightUsd = parseFloat(document.getElementById("eu-freight-usd")?.value) || 80;
  const fx = parseFloat(document.getElementById("eu-fx")?.value) || 1.05;
  
  // DDP 參數
  const adPct = parseFloat(document.getElementById("eu-ad-pct")?.value) || 0;
  const cbam = parseFloat(document.getElementById("eu-cbam")?.value) || 0;
  const inland = parseFloat(document.getElementById("eu-inland")?.value) || 0;

  const cifUsd = fobUsd + freightUsd;
  const cifEur = cifUsd / fx;
  const adCost = cifEur * (adPct / 100);
  const finalDdp = cifEur + adCost + cbam + inland + 15; // 15 抓清關與雜費預估

  document.getElementById("res-cif").innerText = `€${cifEur.toFixed(2)}`;
  document.getElementById("res-ad").innerText = `€${adCost.toFixed(2)}`;
  document.getElementById("res-ddp").innerText = `€${finalDdp.toFixed(2)}`;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initEuPricing);
} else {
  initEuPricing();
}