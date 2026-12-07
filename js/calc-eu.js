// js/calc-eu.js - 歐洲獨立試算 (A-2) V6.2 修復即時接單判斷版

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

function runEuCapabilityCheck(thickMm, widthMm, gradeCode, cat) {
  // 優先呼叫共用函式，直接指定 A-2 的容器 euCapabilityAlert 與 euCoilRuleBox
  if (typeof window.renderCapabilityAndCoilRules === "function") {
    window.renderCapabilityAndCoilRules("euCapabilityAlert", "euCoilRuleBox", thickMm, widthMm, gradeCode, cat, "歐洲冷軋");
    return;
  }

  // 獨立保底邏輯（即使 calc-cr.js 尚未載入完成也能獨立運作）
  const alertEl = document.getElementById("euCapabilityAlert");
  const coilEl = document.getElementById("euCoilRuleBox");
  if (!alertEl) return;

  let statusType = "ok";
  let messages = [];
  const gCode = String(gradeCode || "").toUpperCase();
  const gCat = String(cat || "").toUpperCase();

  if (thickMm < 0.20 || thickMm > 3.20) {
    statusType = "err";
    messages.push(`❌ 厚度 ${thickMm.toFixed(3)} mm 超出歐洲冷軋常規接單範圍（0.20 ~ 3.20 mm）。`);
  } else if (widthMm < 760 || widthMm > 1830) {
    statusType = "err";
    messages.push(`❌ 寬度 ${widthMm.toFixed(1)} mm 超出歐洲冷軋常規接單範圍（760 ~ 1,830 mm）。`);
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
        messages.push(`⚠️ IF 鋼種寬度大於 1,676 mm 需特別確認排程限制。`);
      }
    } else if (thickMm >= 2.0) {
      isBA = true;
      if (widthMm > 1250) {
        statusType = "warn";
        messages.push(`⚠️ 厚度 ≥ 2.0 mm 且寬度 > 1,250 mm，已超出一般 BA 產線常規接單寬度，須個案評估。`);
      }
    } else if (widthMm > 1524 && thickMm < 0.70) {
      statusType = "warn";
      messages.push(`⚠️ 超寬薄板（寬 > 60" 且厚 < 0.70 mm）：板形控制較嚴格，報價前請先洽技術部門確認。`);
    }

    if (statusType !== "err") {
      messages.push(`✅ 符合 115/4Q 歐洲冷軋接單範圍（${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm），可直接報價。`);
      if (isBA) messages.push(`💡 產製路由：此厚度（≥ 2.0 mm）常態將安排 <b>BA（箱型退火）</b> 產線接單生產。`);
      if (isCAL) messages.push(`💡 產製路由：高強度 / 特殊深衝鋼種將安排 <b>CAL（連續退火）</b> 產線生產，請留意排程批量與交期。`);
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
      <div class="font-bold text-slate-800">📦 歐洲海運與單捲重量檢核參考：</div>
      <div>• 建議單捲重量上限：${maxCoilWt}（單重約 ${piw} PIW 基準）；內徑 (ID) 標準為 508 mm (20") 或 610 mm (24")。</div>
      <div>• 最小大項次訂購量建議：一般商業級 ≥ 100 MT，特殊鋼種 ≥ 200 MT。</div>
    `;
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

  // 即時執行接單可行性與產線檢核
  runEuCapabilityCheck(thickMm, widthMm, gradeObj.code, gradeObj.cat);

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
