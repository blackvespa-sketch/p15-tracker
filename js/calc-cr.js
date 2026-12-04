// js/calc-cr.js - V7.0 外銷冷軋附價引擎（專為 P15 真實 pricing.json 與 115/4Q 接單規範設計）

let crEngineInitialized = false;

// 將文字轉為純字母數字（消除大小寫與空白差異，方便比對）
function normalizeCode(str) {
  return String(str).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function initPricingEngine() {
  const statusEl = document.getElementById("pricingTableStatus");
  const gradeSelect = document.getElementById("calc-grade");
  if (!gradeSelect) return;

  // 1. 直接讀取使用者的真實 pricing.json (D-4 美加冷軋附價基準表)
  let pData = null;
  let loadedSource = "預設附價表";

  try {
    const res = await fetch(`./data/pricing.json?t=${Date.now()}`);
    if (res.ok) {
      pData = await res.json();
      loadedSource = pData.meta?.title || "data/pricing.json";
    } else {
        throw new Error("HTTP " + res.status);
    }
  } catch (err) {
    console.error("無法讀取 pricing.json，請確認檔案存在:", err);
    if (statusEl) statusEl.innerHTML = `<span class="text-rose-600 font-bold">❌ 讀取 pricing.json 失敗，請確認 data/ 目錄下有該檔案。</span>`;
    return;
  }

  // 2. 解析真實的 grades 結構 (物件結構：{ "ASTM_CS": { name: "...", UE: 0, GP: 10 }, ... })
  let parsedGrades = [];
  if (pData.grades && typeof pData.grades === 'object') {
    Object.entries(pData.grades).forEach(([key, val]) => {
      parsedGrades.push({
        code: key,
        name: val.name || key,
        cat: val.cat || "",
        UE: val.UE !== undefined ? val.UE : 0,
        GP: val.GP !== undefined ? val.GP : 10
      });
    });
  }

  // 依名稱字母自然排序
  parsedGrades.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

  // 存入全域變數供重新計算時使用
  window.PRICING_DATA = pData;
  window.PRICING_DATA.parsedGrades = parsedGrades;

  // 3. 填入下拉選單 (這裡我們標示 UE 的基礎附價供參考，實際會依表面等級自動切換)
  gradeSelect.innerHTML = parsedGrades.map((g, idx) => {
    const extraVal = Number(g.UE || 0);
    const sign = extraVal > 0 ? `+$${extraVal}` : (extraVal < 0 ? `-$${Math.abs(extraVal)}` : "$0");
    return `<option value="${idx}">${g.name} (${sign})</option>`;
  }).join("");

  // 4. 填入製程/包裝加價 (解析真實的 processExtras 物件)
  const procContainer = document.getElementById("processCheckboxList");
  if (procContainer && pData.processExtras) {
    let procHtml = "";
    Object.entries(pData.processExtras).forEach(([pName, pVal]) => {
      procHtml += `
        <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
          <input type="checkbox" class="proc-checkbox rounded text-blue-900" data-label="${pName}" data-extra="${pVal}" onchange="recalculatePrice(true)" />
          <span>${pName} (+$${pVal})</span>
        </label>`;
    });
    procContainer.innerHTML = procHtml;
  }

  const baseEl = document.getElementById("p-base");
  const freightEl = document.getElementById("p-freight");
  if (baseEl && !parseFloat(baseEl.value)) baseEl.value = 760;
  if (freightEl && !parseFloat(freightEl.value)) freightEl.value = 110;

  if (statusEl) {
    statusEl.innerText = `✅ 已載入：${loadedSource}（共 ${parsedGrades.length} 項牌號，支援 UE/GP 雙軌附價與 BA/CAL 產線判定）`;
  }

  crEngineInitialized = true;
  syncInitialUnits();
  recalculatePrice(true);
}

function syncInitialUnits() {
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.5;
  const thickInEl = document.getElementById("calc-thick-in");
  if (thickInEl && !thickInEl.value) {
    thickInEl.value = (thickMm / 25.4).toFixed(4);
  }
}

function onGaugeChange() {
  const val = parseFloat(document.getElementById("calc-gauge").value);
  if (!val) return;
  document.getElementById("calc-thick-mm").value = val.toFixed(3);
  document.getElementById("calc-thick-in").value = (val / 25.4).toFixed(4);
  recalculatePrice(true);
}

function onThickInchInput() {
  const inch = parseFloat(document.getElementById("calc-thick-in").value);
  if (inch > 0) {
    document.getElementById("calc-thick-mm").value = (inch * 25.4).toFixed(3);
    document.getElementById("calc-gauge").value = "";
    recalculatePrice(true);
  }
}

function onThickMmInput() {
  const mm = parseFloat(document.getElementById("calc-thick-mm").value);
  if (mm > 0) {
    document.getElementById("calc-thick-in").value = (mm / 25.4).toFixed(4);
    document.getElementById("calc-gauge").value = "";
    recalculatePrice(true);
  }
}

function onWidthPresetChange() {
  const val = parseFloat(document.getElementById("calc-width-preset").value);
  if (!val) return;
  document.getElementById("calc-width-mm").value = val.toFixed(1);
  document.getElementById("calc-width-in").value = (val / 25.4).toFixed(2);
  recalculatePrice(true);
}

function onWidthInchInput() {
  const inch = parseFloat(document.getElementById("calc-width-in").value);
  if (inch > 0) {
    document.getElementById("calc-width-mm").value = (inch * 25.4).toFixed(1);
    document.getElementById("calc-width-preset").value = "";
    recalculatePrice(true);
  }
}

function onWidthMmInput() {
  const mm = parseFloat(document.getElementById("calc-width-mm").value);
  if (mm > 0) {
    document.getElementById("calc-width-in").value = (mm / 25.4).toFixed(2);
    document.getElementById("calc-width-preset").value = "";
    recalculatePrice(true);
  }
}

// 根據 115/4Q 接單規範 (size_1_4.pdf) 進行產製檢核
function checkCapabilityAndCoilRules(thickMm, widthMm, gradeCode, cat) {
  const alertEl = document.getElementById("capabilityAlert");
  const coilEl = document.getElementById("coilRuleBox");
  if (!alertEl || !coilEl) return;

  let statusType = "ok";
  let messages = [];
  const gCode = String(gradeCode).toUpperCase();

  // 1. 基礎極限尺寸檢核
  if (thickMm < 0.20 || thickMm > 3.20) {
    statusType = "err";
    messages.push(`❌ 厚度 ${thickMm.toFixed(3)} mm 超出外銷冷軋常規接單範圍 (0.20 ~ 3.20 mm)。`);
  } else if (widthMm < 760 || widthMm > 1830) {
    statusType = "err";
    messages.push(`❌ 寬度 ${widthMm.toFixed(1)} mm 超出外銷冷軋常規接單範圍 (760 ~ 1,830 mm)。`);
  } else {
    // 2. BA / CAL 產線路由與接單限制
    let isCAL = false;
    let isBA = false;

    // 依據 size_1_4.pdf 邏輯判斷
    // 高強度鋼 (HSLAS, SL330Y 以上, SPFC340 以上) 大多走 CAL
    if (gCode.includes("HSLAS") || gCode.includes("SL275") || gCode.includes("SL330") || gCode.includes("SL380") || gCode.includes("SL420") || cat.includes("HC") || cat.includes("HSLAS")) {
        isCAL = true;
        if (thickMm < 0.60) {
             statusType = "err";
             messages.push(`❌ 高強度鋼種 (${gradeCode}) 厚度 < 0.6mm 不在接單範圍內。`);
        } else if (widthMm > 1524) {
             statusType = "warn";
             messages.push(`⚠️ 高強度鋼種寬度大於 60" (>1524mm) 受限於 3CAL 產線能力，請與產銷確認。`);
        }
    } 
    // IF 鋼 (EDDS, DC06, DC07) 走 CAL
    else if (gCode.includes("EDDS") || gCode.includes("DC06") || gCode.includes("DC07") || cat.includes("IF")) {
        isCAL = true;
        if (widthMm > 1676) {
             statusType = "warn";
             messages.push(`⚠️ IF 鋼種寬度大於 1676mm 需特別確認排程限制。`);
        }
    }
    // 厚板 (T >= 2.0) 一般商規 CQ/DQ 走 BA 以確保延展性與沖壓性能
    else if (thickMm >= 2.0) {
        isBA = true;
        if (widthMm > 1250) {
             statusType = "warn";
             messages.push(`⚠️ 厚度 ≥ 2.0mm 且寬度 > 1250mm，已超出一般 BA 產線常規接單寬度，需個案評估。`);
        }
    } else {
        // 一般薄板 (0.4 ~ 2.0) 視情況，預設皆可接
        if (widthMm > 1524 && thickMm < 0.70) {
            statusType = "warn";
            messages.push(`⚠️ 超寬薄板 (寬 > 60" 且厚 < 0.70mm)：板形控制較嚴格，報價前請先洽技術部門確認。`);
        }
    }

    if (statusType !== "err") {
        messages.push(`✅ 符合 115/4Q 外銷接單範圍 (${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm)。`);
        if (isBA) messages.push(`💡 產製路由：此厚度 (≥ 2.0mm) 常態將安排 <b>BA (箱型退火)</b> 產線接單生產。`);
        if (isCAL) messages.push(`💡 產製路由：高強度 / 特殊鋼種將安排 <b>CAL (連續退火)</b> 產線生產，請留意排程批量與交期。`);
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

  const piw = (12.0 * 55.99).toFixed(0);
  const maxCoilWt = widthMm >= 1200 ? "18 ~ 22 MT (美規常限 Max 20 MT / 44,000 lbs)" : "12 ~ 18 MT";
  coilEl.innerHTML = `
    <div class="font-bold text-slate-800">📦 美加海運與單捲重量檢核參考：</div>
    <div>• 建議單捲重量上限：${maxCoilWt} (單重約 ${piw} PIW 基準)；內徑 (ID) 標準為 508 mm (20") 或 610 mm (24")。</div>
    <div>• 最小大項次訂購量建議：一般商業級 ≥ 100 MT，特殊鋼種 ≥ 200 MT。</div>
  `;
}

function recalculatePrice(autoLookup) {
  if (!window.PRICING_DATA || !window.PRICING_DATA.parsedGrades) return;
  const pData = window.PRICING_DATA;
  
  const gradeIdx = parseInt(document.getElementById("calc-grade")?.value, 10) || 0;
  const gradeObj = pData.parsedGrades[gradeIdx] || pData.parsedGrades[0];
  const surfCode = document.getElementById("calc-surface")?.value || "UE";
  // const roughCode = document.getElementById("calc-roughness")?.value || "35"; 
  // P15 pricing.json 並無 roughnessExtras，表面品級 GE 會在製程加價中勾選
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.50;
  const widthMm = parseFloat(document.getElementById("calc-width-mm")?.value) || 1219.2;
  const qtyMt = parseFloat(document.getElementById("calc-qty")?.value) || 100;

  checkCapabilityAndCoilRules(thickMm, widthMm, gradeObj.code, gradeObj.cat);

  if (autoLookup) {
    // 1. 尺寸加價 (判斷是一般鋼種還是高碳鋼)
    const isHighCarbon = gradeObj.cat === "S45CM" || gradeObj.cat === "S50CM" || gradeObj.cat === "S60CM";
    const sizeTiers = isHighCarbon && pData.sizeHighCarbon ? pData.sizeHighCarbon : pData.sizeGeneral;
    
    const sizeMatch = sizeTiers.find(r => thickMm >= r.minT && thickMm < r.maxT);
    let sizeExtra = sizeMatch ? Number(sizeMatch.extra || 0) : 0;
    let sizeLabel = sizeMatch ? sizeMatch.label : "一般尺寸";
    
    // 超寬加價 (若超過 60 吋)
    if (widthMm > 1524) {
      sizeExtra += 15;
      sizeLabel += ' + 超寬(>60") +$15';
    }
    document.getElementById("p-size").value = sizeExtra;
    document.getElementById("tier-thick-label").innerText = sizeLabel;

    // 2. 材質與表面附價 (讀取真實 JSON 中 UE / GP 欄位)
    // 若畫面選 4600 (GP) 或 3600 (GE)，則抓取 GP 的價格；若選 5600 (UE)，抓取 UE 價格
    let gExtra = 0;
    let surfLabel = "";
    if (surfCode === "GP" || surfCode === "GE") {
        gExtra = Number(gradeObj.GP || 0);
        surfLabel = "GP (一般用)";
    } else {
        gExtra = Number(gradeObj.UE || 0);
        surfLabel = "UE (非外露)";
    }
    document.getElementById("p-grade").value = gExtra;
    document.getElementById("tier-grade-label").innerText = `${gradeObj.name} + 檢驗等級 ${surfLabel}`;

    // 3. 大項次數量減價
    const qtyMatch = (pData.qtyDiscount || []).find(r => {
        if (r.minQty === 0 && qtyMt < 250) return true;
        if (r.minQty === 250 && qtyMt >= 250 && qtyMt <= 1000) return true;
        if (r.minQty === 1001 && qtyMt > 1000) return true;
        return false;
    });
    const qtyDisc = qtyMatch ? Number(qtyMatch.discount || 0) : 0;
    const qtyLabel = qtyMatch ? qtyMatch.label : "標準批量";
    document.getElementById("p-qty-disc").value = qtyDisc;
    document.getElementById("tier-qty-label").innerText = qtyLabel;
    const qtyHintEl = document.getElementById("qtyTierHint");
    if (qtyHintEl) qtyHintEl.innerText = `數量級距：${qtyLabel}`;

    // 4. 製程 / 邊緣 / 包裝加價
    let procExtra = 0;
    const checkedLabels = [];
    document.querySelectorAll(".proc-checkbox:checked").forEach(cb => {
      procExtra += Number(cb.dataset.extra || 0);
      checkedLabels.push(cb.dataset.label);
    });
    document.getElementById("p-proc").value = procExtra;
    document.getElementById("tier-proc-label").innerText = checkedLabels.length ? checkedLabels.join("、") : "無特殊勾選";
  }

  // 加總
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
  document.getElementById("calc-grade").selectedIndex = 0;
  document.getElementById("calc-surface").value = "UE";
  document.getElementById("calc-gauge").value = "";
  document.getElementById("calc-thick-mm").value = "1.50";
  document.getElementById("calc-thick-in").value = (1.50 / 25.4).toFixed(4);
  document.getElementById("calc-width-preset").value = "1219.2";
  document.getElementById("calc-width-mm").value = "1219.2";
  document.getElementById("calc-width-in").value = "48.00";
  document.getElementById("calc-qty").value = "300";
  document.getElementById("p-base").value = 760;
  document.getElementById("p-freight").value = 110;
  document.querySelectorAll(".proc-checkbox").forEach(cb => { cb.checked = false; });
  recalculatePrice(true);
}

function copyQuoteSummary() {
  if (!window.PRICING_DATA) return;
  const pData = window.PRICING_DATA;
  const gradeIdx = parseInt(document.getElementById("calc-grade")?.value, 10) || 0;
  const gradeObj = pData.parsedGrades[gradeIdx] || pData.parsedGrades[0];
  const thickMm = document.getElementById("calc-thick-mm").value;
  const thickIn = document.getElementById("calc-thick-in").value;
  const widthMm = document.getElementById("calc-width-mm").value;
  const widthIn = document.getElementById("calc-width-in").value;
  const qty = document.getElementById("calc-qty").value;
  const fob = document.getElementById("total-fob").innerText;
  const cfr = document.getElementById("total-cfr").innerText;
  const capability = document.getElementById("capabilityAlert").innerText;

  const text = [
    "【中貿國際 P15 | 美加冷軋鋼捲詢單試算摘要】",
    `• 材質牌號：${gradeObj.name}`,
    `• 規格尺寸：${thickMm} mm (${thickIn}") × ${widthMm} mm (${widthIn}")`,
    `• 詢單數量：${qty} MT`,
    `• 產製檢核：\n  ${capability.replace(/\n/g, '\n  ')}`,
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
