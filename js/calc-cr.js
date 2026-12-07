// js/calc-cr.js - V7.1
let crEngineInitialized = false;

function normalizeCode(str) {
  return String(str).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function initPricingEngine() {
  const statusEl = document.getElementById("pricingTableStatus");
  const gradeSelect = document.getElementById("calc-grade");
  if (!gradeSelect) return;

  const DEFAULT_CR_PRICING = {
    version: "115/4Q 接單範圍 + D-4 美加冷軋附價基準（內建完整版）",
    defaultBaseFob: 760,
    defaultFreight: 110,
    grades: [
      { code: "CS Type B", name: "ASTM A1008 CS Type B (一般商業級)", UE: 0, GP: 10 },
      { code: "CS Type A", name: "ASTM A1008 CS Type A (低碳商業級)", UE: 5, GP: 15 },
      { code: "CS Type C", name: "ASTM A1008 CS Type C (高碳商業級)", UE: 5, GP: 15 },
      { code: "DS Type B", name: "ASTM A1008 DS Type B (深衝級)", UE: 15, GP: 25 },
      { code: "DS Type A", name: "ASTM A1008 DS Type A (深衝級)", UE: 20, GP: 30 },
      { code: "DDS", name: "ASTM A1008 DDS (超深衝級)", UE: 30, GP: 40 },
      { code: "EDDS", name: "ASTM A1008 EDDS (極超深衝 IF 鋼)", UE: 45, GP: 55 },
      { code: "SS Gr.33", name: "ASTM A1008 SS Grade 33 (結構級 33 ksi)", UE: 10, GP: 20 },
      { code: "SS Gr.40", name: "ASTM A1008 SS Grade 40 (結構級 40 ksi)", UE: 15, GP: 25 },
      { code: "HSLAS Gr.45", name: "ASTM A1008 HSLAS Grade 45 (高強度低合金)", UE: 30, GP: 40 },
      { code: "SL275Y", name: "CSC SL275Y (中鋼結構級冷軋)", UE: 10, GP: 20 },
      { code: "SL330Y", name: "CSC SL330Y (中鋼高強度冷軋)", UE: 15, GP: 25 },
      { code: "CR1", name: "CSC CR1 (一般商業級冷軋)", UE: 0, GP: 10 },
      { code: "SPCC", name: "JIS G3141 SPCC (一般用冷軋)", UE: 0, GP: 10 },
    ],
    sizeGeneral: [
      { minT: 0.35, maxT: 0.45, label: "0.35 ≤ T < 0.45 mm", extra: 55 },
      { minT: 0.45, maxT: 0.60, label: "0.45 ≤ T < 0.60 mm", extra: 35 },
      { minT: 0.60, maxT: 0.80, label: "0.60 ≤ T < 0.80 mm", extra: 20 },
      { minT: 0.80, maxT: 1.20, label: "0.80 ≤ T < 1.20 mm", extra: 10 },
      { minT: 1.20, maxT: 99.0, label: "1.20 ≤ T", extra: 0 }
    ],
    qtyDiscount: [
      { minQty: 1001, label: "WT ≥ 1,001 MT", discount: -3 },
      { minQty: 250, label: "250 ≤ WT ≤ 1,000 MT", discount: -2 },
      { minQty: 0, label: "WT < 250 MT", discount: 0 }
    ],
    processExtras: {
      "R20": 25,
      "R25": 15,
      "Cut Edge": 10,
      "ASCF": 10,
      "包裝碼 5PB68": 5
    }
  };

  let pData = JSON.parse(JSON.stringify(DEFAULT_CR_PRICING));
  let loadedSource = "預設附價表";

  try {
    const res = await fetch(`./data/pricing.json?t=${Date.now()}`);
    if (res.ok) {
      const extData = await res.json();
      if (extData.grades) pData.grades = Object.entries(extData.grades).map(([k, v]) => ({ code: k, name: v.name || k, cat: v.cat || "", UE: v.UE || 0, GP: v.GP || 10 }));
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

  gradeSelect.innerHTML = pData.grades.map((g, idx) => `<option value="${idx}">${g.name} (+${g.UE > 0 ? '$'+g.UE : '$0'})</option>`).join("");

  const procContainer = document.getElementById("processCheckboxList");
  if (procContainer && pData.processExtras) {
    procContainer.innerHTML = Object.entries(pData.processExtras).map(([pName, pVal]) => `
      <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
        <input type="checkbox" class="proc-checkbox rounded text-blue-900" data-label="${pName}" data-extra="${pVal}" onchange="recalculatePrice(true)" />
        <span>${pName} (+$${pVal})</span>
      </label>`).join("");
  }

  const baseEl = document.getElementById("p-base");
  if (baseEl && !parseFloat(baseEl.value)) baseEl.value = 760;

  if (statusEl) statusEl.innerText = `✅ 已載入：${loadedSource}`;
  crEngineInitialized = true;
  recalculatePrice(true);
  if (typeof initEuPricing === 'function') initEuPricing();
}

function recalculatePrice(autoLookup) {
  if (!window.PRICING_DATA || !window.PRICING_DATA.parsedGrades) return;
  const pData = window.PRICING_DATA;
  const gradeIdx = parseInt(document.getElementById("calc-grade")?.value, 10) || 0;
  const gradeObj = pData.parsedGrades[gradeIdx] || pData.parsedGrades[0];
  const surfCode = document.getElementById("calc-surface")?.value || "UE";
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.50;
  const widthMm = parseFloat(document.getElementById("calc-width-mm")?.value) || 1219.2;
  const qtyMt = parseFloat(document.getElementById("calc-qty")?.value) || 100;

  if (autoLookup) {
    const isHighCarbon = gradeObj.cat === "S45CM" || gradeObj.cat === "S50CM" || gradeObj.cat === "S60CM";
    const sizeTiers = isHighCarbon && pData.sizeHighCarbon ? pData.sizeHighCarbon : pData.sizeGeneral;
    const sizeMatch = sizeTiers.find(r => thickMm >= r.minT && thickMm < r.maxT) || {extra:0, label:"超出範圍"};
    let sizeExtra = Number(sizeMatch.extra || 0);
    document.getElementById("p-size").value = sizeExtra + (widthMm > 1524 ? 15 : 0);
    document.getElementById("tier-thick-label").innerText = sizeMatch.label + (widthMm > 1524 ? ' +超寬(+$15)' : '');

    const gExtra = Number(surfCode === "GP" || surfCode === "GE" ? gradeObj.GP : gradeObj.UE);
    document.getElementById("p-grade").value = gExtra;
    document.getElementById("tier-grade-label").innerText = `${gradeObj.name} (${surfCode})`;

    const qtyMatch = pData.qtyDiscount.find(r => (r.minQty === 0 && qtyMt < 250) || (r.minQty === 250 && qtyMt >= 250 && qtyMt <= 1000) || (r.minQty === 1001 && qtyMt > 1000)) || {discount:0, label:"無"};
    document.getElementById("p-qty-disc").value = Number(qtyMatch.discount || 0);
    document.getElementById("tier-qty-label").innerText = qtyMatch.label;

    let procExtra = 0;
    document.querySelectorAll(".proc-checkbox:checked").forEach(cb => procExtra += Number(cb.dataset.extra || 0));
    document.getElementById("p-proc").value = procExtra;
  }

  const base = parseFloat(document.getElementById("p-base")?.value) || 0;
  const size = parseFloat(document.getElementById("p-size")?.value) || 0;
  const grade = parseFloat(document.getElementById("p-grade")?.value) || 0;
  const qtyDisc = parseFloat(document.getElementById("p-qty-disc")?.value) || 0;
  const proc = parseFloat(document.getElementById("p-proc")?.value) || 0;
  const freight = parseFloat(document.getElementById("p-freight")?.value) || 0;

  const fob = base + size + grade + qtyDisc + proc;
  document.getElementById("total-fob").innerText = `$${fob.toFixed(0)}`;
  document.getElementById("total-cfr").innerText = `$${(fob + freight).toFixed(0)}`;
}

function resetCalculator() {
  document.getElementById("calc-grade").selectedIndex = 0;
  document.getElementById("calc-surface").value = "UE";
  document.getElementById("calc-thick-mm").value = "1.50";
  document.getElementById("calc-thick-in").value = (1.50 / 25.4).toFixed(4);
  document.getElementById("calc-width-mm").value = "1219.2";
  document.getElementById("calc-qty").value = "100"; // 預設降為 100 MT
  document.getElementById("p-base").value = 760;
  document.getElementById("p-freight").value = 110;
  document.querySelectorAll(".proc-checkbox").forEach(cb => { cb.checked = false; });
  recalculatePrice(true);
  if (typeof initEuPricing === 'function') initEuPricing();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPricingEngine);
} else {
  initPricingEngine();
}
