// js/calc-cr.js - V7.2 完整修復版（含單位換算、産製BA/CAL檢核、摘要複製與雙軌附價）
let crEngineInitialized = false;

function normalizeCode(str) {
  return String(str).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// 共用産製可行性與 BA/CAL 路由檢核函式（直接指定目標容器 ID，絕不與其他分頁衝突）
function renderCapabilityAndCoilRules(alertId, coilId, thickMm, widthMm, gradeCode, cat, marketLabel) {
  const alertEl = document.getElementById(alertId);
  const coilEl = document.getElementById(coilId);
  if (!alertEl) return;

  let statusType = "ok";
  let messages = [];
  const gCode = String(gradeCode || "").toUpperCase();
  const gCat = String(cat || "").toUpperCase();
  const regionTag = marketLabel || "外銷冷軋";

  if (thickMm < 0.20 || thickMm > 3.20) {
    statusType = "err";
    messages.push(`❌ 厚度 ${thickMm.toFixed(3)} mm 超出${regionTag}常規接單範圍（0.20 ~ 3.20 mm）。`);
  } else if (widthMm < 760 || widthMm > 1830) {
    statusType = "err";
    messages.push(`❌ 寬度 ${widthMm.toFixed(1)} mm 超出${regionTag}常規接單範圍（760 ~ 1,830 mm）。`);
  } else {
    let isCAL = false;
    let isBA = false;

    if (gCode.includes("HSLAS") || gCode.includes("SL250") || gCode.includes("SL275") || gCode.includes("SL330") || gCode.includes("SL380") || gCode.includes("SL420") || gCode.includes("HC2") || gCode.includes("HC3") || gCode.includes("HC4") || gCode.includes("SPFC") || gCat.includes("HSLAS") || gCat.includes("SL")) {
      isCAL = true;
      if (thickMm < 0.60) {
        statusType = "err";
        messages.push(`❌ 高強度鋼種（${gradeCode}）厚度 < 0.60 mm 不在接單範圍內。`);
      } else if (widthMm > 1524) {
        statusType = "warn";
        messages.push(`⚠️ 高強度鋼種寬度大於 60"（> 1,524 mm）受限於 3CAL 產線能力，報價前請先與產銷確認。`);
      }
    } else if (gCode.includes("EDDS") || gCode.includes("DC06") || gCode.includes("DC07") || gCat.includes("IF")) {
      isCAL = true;
      if (widthMm > 1676) {
        statusType = "warn";
        messages.push(`⚠️ IF 鋼種寬度大於 1,676 mm 需特別確認排程與含硼/含鈦鋼種限制。`);
      }
    } else if (thickMm >= 2.0) {
      isBA = true;
      if (widthMm > 1250) {
        statusType = "warn";
        messages.push(`⚠️ 厚度 ≥ 2.0 mm 且寬度 > 1,250 mm，已超出一般 BA 產線常規接單寬度，須個案評估。`);
      }
    } else {
      if (widthMm > 1524 && thickMm < 0.70) {
        statusType = "warn";
        messages.push(`⚠️ 超寬薄板（寬 > 60" 且厚 < 0.70 mm）：板形控制較嚴格，報價前請先洽技術部門確認。`);
      }
    }

    if (statusType !== "err") {
      messages.push(`✅ 符合 115/4Q ${regionTag}接單範圍（${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm），可直接報價。`);
      if (isBA) {
        messages.push(`💡 產製路由：此厚度（≥ 2.0 mm）常態將安排 <b>BA（箱型退火）</b> 產線接單生產。`);
      }
      if (isCAL) {
        messages.push(`💡 產製路由：高強度 / 特殊深衝鋼種將安排 <b>CAL（連續退火）</b> 產線生產，請留意排程批量與交期。`);
      }
    }
  }

  if (statusType === "err") {
    alertEl.className = "p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-xs font-semibold leading-relaxed";
  } else if (statusType === "warn") {
    alertEl.className = "p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold leading-relaxed";
  } else {
    alertEl.className = "p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold leading-relaxed";
  }
  alertEl.innerHTML = messages.join("<br/>");

  if (coilEl) {
    const piw = (12.0 * 55.99).toFixed(0);
    const maxCoilWt = widthMm >= 1200 ? "18 ~ 22 MT（常限 Max 20 MT / 44,000 lbs）" : "12 ~ 18 MT";
    coilEl.innerHTML = `
      <div class="font-bold text-slate-800">📦 海運與單捲重量檢核參考：</div>
      <div>• 建議單捲重量上限：${maxCoilWt}（單重約 ${piw} PIW 基準）；內徑 (ID) 標準為 508 mm (20") 或 610 mm (24")。</div>
      <div>• 最小大項次訂購量建議：一般商業級 ≥ 100 MT，特殊鋼種 ≥ 200 MT。</div>
    `;
  }
}

window.renderCapabilityAndCoilRules = renderCapabilityAndCoilRules;

async function initPricingEngine() {
  const statusEl = document.getElementById("pricingTableStatus");
  const gradeSelect = document.getElementById("calc-grade");
  if (!gradeSelect) return;

  const DEFAULT_CR_PRICING = {
    version: "115/4Q 接單範圍 + D-4 美加冷軋附價基準（內建完整版）",
    defaultBaseFob: 760,
    defaultFreight: 110,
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
      { code: "SPCC_CQ1", name: "JIS SPCC (CQ1)", cat: "CQ", UE: 0, GP: 10 },
      { code: "DC01", name: "EN 10130 DC01", cat: "CQ", UE: 10, GP: 20 },
      { code: "DC03", name: "EN 10130 DC03", cat: "DQ", UE: 20, GP: 30 },
      { code: "DC04", name: "EN 10130 DC04", cat: "DDQ_TI", UE: 35, GP: 45 },
      { code: "DC05", name: "EN 10130 DC05", cat: "DDQ_TI", UE: 45, GP: 55 },
      { code: "DC06", name: "EN 10130 DC06 (IF)", cat: "DDQ_TI", UE: 55, GP: 65 },
      { code: "DC07", name: "EN 10130 DC07 (IF)", cat: "DDQ_TI", UE: 65, GP: 75 }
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
      "R20": 25,
      "R25": 15,
      "R29": 10,
      "Cut Edge": 10,
      "ID (Full Hard)": -15,
      "2D/4D Hardness": 10,
      "SD Hardness": 5,
      "1/4 JIS Table A": 15,
      "ASCF": 10,
      "表面品級 GE": 20,
      "包裝碼 5PB68": 5,
      "包裝碼 5PB37": 5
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
          code: k,
          name: v.name || k,
          cat: v.cat || "",
          UE: v.UE !== undefined ? v.UE : 0,
          GP: v.GP !== undefined ? v.GP : 10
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

  if (statusEl) statusEl.innerText = `✅ 已載入：${loadedSource}（共 ${pData.grades.length} 項牌號）`;
  crEngineInitialized = true;
  syncInitialUnits();
  recalculatePrice(true);
  if (typeof initEuPricing === 'function') initEuPricing();
}

function syncInitialUnits() {
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.5;
  const thickInEl = document.getElementById("calc-thick-in");
  if (thickInEl && !thickInEl.value) {
    thickInEl.value = (thickMm / 25.4).toFixed(4);
  }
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
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.50;
  const widthMm = parseFloat(document.getElementById("calc-width-mm")?.value) || 1219.2;
  const qtyMt = parseFloat(document.getElementById("calc-qty")?.value) || 100;

  renderCapabilityAndCoilRules("capabilityAlert", "coilRuleBox", thickMm, widthMm, gradeObj.code, gradeObj.cat, "美加冷軋");

  if (autoLookup) {
    const isHighCarbon = gradeObj.cat === "S45CM" || gradeObj.cat === "S50CM" || gradeObj.cat === "S60CM";
    const sizeTiers = isHighCarbon && pData.sizeHighCarbon ? pData.sizeHighCarbon : pData.sizeGeneral;
    const sizeMatch = sizeTiers.find(r => thickMm >= r.minT && thickMm < r.maxT) || { extra: 0, label: "標準基準" };
    let sizeExtra = Number(sizeMatch.extra || 0);
    document.getElementById("p-size").value = sizeExtra + (widthMm > 1524 ? 15 : 0);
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

  navigator.clipboard.writeText(text).then(() => {
    alert("已複製試算摘要，可直接貼入信件或 Line！");
  }).catch(() => {
    alert(text);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPricingEngine);
} else {
  initPricingEngine();
}
