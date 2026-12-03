// js/calc-cr.js - V6.2 外銷冷軋接單檢核與附價試算引擎（終極防重覆＋強效容錯）

let isFetchingPricing = false; // 防連點與重複執行鎖

const DEFAULT_CR_PRICING = {
  version: "115/4Q 接單範圍 + D-4 美加冷軋附價基準（內建完整版）",
  defaultBaseFob: 760,
  defaultFreight: 110,
  grades: [
    { code: "CS Type B", name: "ASTM A1008 CS Type B (一般商業級)", extra: 0 },
    { code: "CS Type A", name: "ASTM A1008 CS Type A (低碳商業級)", extra: 5 },
    { code: "CS Type C", name: "ASTM A1008 CS Type C (高碳商業級)", extra: 5 },
    { code: "DS Type B", name: "ASTM A1008 DS Type B (深衝級)", extra: 15 },
    { code: "DS Type A", name: "ASTM A1008 DS Type A (深衝級)", extra: 20 },
    { code: "DDS", name: "ASTM A1008 DDS (超深衝級)", extra: 35 },
    { code: "EDDS", name: "ASTM A1008 EDDS (極超深衝 IF 鋼)", extra: 55 },
    { code: "SS Gr.33", name: "ASTM A1008 SS Grade 33 (結構級 33 ksi)", extra: 10 },
    { code: "SS Gr.40", name: "ASTM A1008 SS Grade 40 (結構級 40 ksi)", extra: 15 },
    { code: "SS Gr.50", name: "ASTM A1008 SS Grade 50 (結構級 50 ksi)", extra: 25 },
    { code: "SS Gr.80", name: "ASTM A1008 SS Grade 80 (全硬結構級 80 ksi)", extra: 15 },
    { code: "HSLAS Gr.45", name: "ASTM A1008 HSLAS Grade 45 (高強度低合金)", extra: 30 },
    { code: "HSLAS Gr.50", name: "ASTM A1008 HSLAS Grade 50 (高強度低合金)", extra: 35 },
    { code: "SL275Y", name: "CSC SL275Y (中鋼結構級冷軋)", extra: 10 },
    { code: "SL330Y", name: "CSC SL330Y (中鋼高強度冷軋)", extra: 15 },
    { code: "SL340Y", name: "CSC SL340Y (中鋼高強度冷軋)", extra: 20 },
    { code: "SL380Y", name: "CSC SL380Y (中鋼高強度冷軋)", extra: 25 },
    { code: "SL420Y", name: "CSC SL420Y (中鋼高強度冷軋)", extra: 30 },
    { code: "CR1", name: "CSC CR1 (一般商業級冷軋)", extra: 0 },
    { code: "CR2", name: "CSC CR2 (沖壓級冷軋)", extra: 15 },
    { code: "CR3", name: "CSC CR3 (深衝級冷軋)", extra: 25 },
    { code: "CR4", name: "CSC CR4 (超深衝級冷軋)", extra: 35 },
    { code: "CR5", name: "CSC CR5 (極超深衝級冷軋)", extra: 55 },
    { code: "SPCC", name: "JIS G3141 SPCC (一般用冷軋)", extra: 0 },
    { code: "SPCD", name: "JIS G3141 SPCD (沖壓用冷軋)", extra: 15 },
    { code: "SPCE", name: "JIS G3141 SPCE (深衝用冷軋)", extra: 30 }
  ],
  surfaceExtras: {
    "UE": { label: "5600 (UE 非外露)", extra: 0 },
    "GP": { label: "4600 (GP 一般用)", extra: 10 },
    "GE": { label: "3600 (GE 外露用)", extra: 25 }
  },
  roughnessExtras: {
    "35": { label: "Code 35 (鈍面板 Matte)", extra: 0 },
    "25": { label: "Code 25 (亮面板 Bright)", extra: 10 },
    "20": { label: "Code 20 (超亮面 Super Bright)", extra: 20 }
  },
  sizeExtras: [
    { minThick: 0.35, maxThick: 0.449, minWidth: 750, maxWidth: 1250, extra: 55, label: "極薄板 (<0.45mm)" },
    { minThick: 0.45, maxThick: 0.599, minWidth: 750, maxWidth: 1524, extra: 35, label: "薄板 (0.45~0.59mm)" },
    { minThick: 0.60, maxThick: 0.799, minWidth: 750, maxWidth: 1676, extra: 20, label: "中薄板 (0.60~0.79mm)" },
    { minThick: 0.80, maxThick: 1.199, minWidth: 750, maxWidth: 1830, extra: 10, label: "標準薄板 (0.80~1.19mm)" },
    { minThick: 1.20, maxThick: 2.300, minWidth: 750, maxWidth: 1830, extra: 0,  label: "基準厚度 (1.20~2.30mm)" },
    { minThick: 2.301, maxThick: 3.20, minWidth: 750, maxWidth: 1600, extra: 15, label: "厚規冷軋 (>2.30mm)" }
  ],
  qtyDiscounts: [
    { minQty: 1, maxQty: 49, discount: 25, label: "< 50 MT 小量加價 (+$25)" },
    { minQty: 50, maxQty: 99, discount: 10, label: "50~99 MT 散單加價 (+$10)" },
    { minQty: 100, maxQty: 299, discount: 0, label: "100~299 MT 標準批量 ($0)" },
    { minQty: 300, maxQty: 499, discount: -5, label: "300~499 MT 大項次減價 (-$5)" },
    { minQty: 500, maxQty: 999, discount: -10, label: "500~999 MT 大項次減價 (-$10)" },
    { minQty: 1000, maxQty: 999999, discount: -15, label: ">= 1,000 MT 專案大單減價 (-$15)" }
  ],
  processOptions: [
    { id: "proc-trim", label: "切邊 (Trimmed Edge)", extra: 10 },
    { id: "proc-dry", label: "無塗油 / 低塗油 (Dry / Low Oil)", extra: 10 },
    { id: "proc-dos", label: "DOS 靜電塗油", extra: 5 },
    { id: "proc-paper", label: "襯紙包裝 (Paper Interleaved)", extra: 25 },
    { id: "proc-vci", label: "VCI 氣相防鏽紙精包", extra: 15 },
    { id: "proc-restricted", label: "嚴格厚度公差 (1/2 ASTM)", extra: 15 }
  ]
};

// 容錯提取數字
function parseAmountSafely(val, defaultVal) {
  if (val === undefined || val === null || val === "") return defaultVal;
  if (typeof val === 'number') return isNaN(val) ? defaultVal : val;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return defaultVal;
  const num = parseFloat(cleaned);
  return isNaN(num) ? defaultVal : num;
}

// 移除雜訊供精準比對
function normalizeCode(str) {
  return String(str).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// 無敵抓價器：搜尋各種可能的價格欄位名稱
function extractExtra(obj) {
  if (typeof obj === 'number' || typeof obj === 'string') return parseAmountSafely(obj, null);
  if (typeof obj !== 'object' || !obj) return null;
  const keys = Object.keys(obj);
  for (let k of keys) {
      if (/(extra|price|val|加價|附價|差|addon|surcharge)/i.test(k)) {
          let v = parseAmountSafely(obj[k], null);
          if (v !== null) return v;
      }
  }
  return null;
}

// 取出代碼與名稱
function extractCodeName(obj, defaultCode) {
  if (typeof obj === 'string') return { code: obj.trim(), name: obj.trim() };
  if (typeof obj !== 'object' || !obj) return { code: String(defaultCode).trim(), name: String(defaultCode).trim() };
  let code = obj.code || obj.Code || obj.CODE || obj.grade || obj.Grade || obj.id || obj.材質 || obj.牌號 || defaultCode || "";
  let name = obj.name || obj.Name || obj.desc || obj.description || obj.名稱 || obj.說明 || code;
  return { code: String(code).trim(), name: String(name).trim() };
}

async function initPricingEngine() {
  const statusEl = document.getElementById("pricingTableStatus");
  const gradeSelect = document.getElementById("calc-grade");
  if (!gradeSelect) return;

  // 1. 防重複鎖：如果正在載入中，直接擋掉，避免生出兩三份一樣的資料
  if (isFetchingPricing) return;
  isFetchingPricing = true;

  // 2. 每次執行都從乾淨的「內建表」開始複製，絕不無限疊加
  let localData = JSON.parse(JSON.stringify(DEFAULT_CR_PRICING));
  let loadedSource = "內建中鋼 SL / CR / ASTM 附價基準表";

  try {
    const res = await fetch(`./data/pricing.json?t=${Date.now()}`);
    if (res.ok) {
      const json = await res.json();
      
      if (json && (json.grades || json.gradeExtras || json.materials || Array.isArray(json))) {
         let rawGrades = json.grades || json.gradeExtras || json.materials || json;
         let incomingGrades = [];

         if (Array.isArray(rawGrades)) {
             rawGrades.forEach(item => {
                 let cn = extractCodeName(item, "");
                 if (cn.code) incomingGrades.push({ code: cn.code, name: cn.name, extra: extractExtra(item) });
             });
         } else if (typeof rawGrades === 'object') {
             Object.entries(rawGrades).forEach(([k, v]) => {
                 let cn = extractCodeName(v, k);
                 if (cn.code) incomingGrades.push({ code: cn.code, name: cn.name, extra: extractExtra(v) });
             });
         }

         // 3. 智慧比對與合併
         incomingGrades.forEach(inc => {
             const normInc = normalizeCode(inc.code);
             if (!normInc) return;
             
             // 模糊比對：看內建牌號是否包含外部牌號 (例如 "ASTMA1008DDS" 包含 "DDS")
             let existing = localData.grades.find(g => {
                 const normG = normalizeCode(g.code);
                 return normG === normInc || (normInc.includes(normG) && normG.length > 2);
             });

             if (existing) {
                 // 有效數字才覆蓋，如果是 0 或是抓不到，絕對保留內建的正確附價（如 35）
                 if (inc.extra !== null && inc.extra !== 0) {
                     existing.extra = inc.extra;
                 }
             } else {
                 // 真正全新的鋼種（例如 EN DC、SAE 系列）才加進去
                 localData.grades.push({
                     code: inc.code,
                     name: inc.name,
                     extra: inc.extra !== null ? inc.extra : 0
                 });
             }
         });
         loadedSource = json.version || json.title || "data/pricing.json (整合內建與外部)";
      }
      
      if (Array.isArray(json.sizeExtras) && json.sizeExtras.length > 0) localData.sizeExtras = json.sizeExtras;
      if (Array.isArray(json.qtyDiscounts) && json.qtyDiscounts.length > 0) localData.qtyDiscounts = json.qtyDiscounts;
      if (Array.isArray(json.processOptions) && json.processOptions.length > 0) localData.processOptions = json.processOptions;
    }
  } catch (err) {
    console.warn("讀取外部附價檔失敗:", err);
  }

  // 4. 強制排序
  localData.grades.sort((a, b) => {
    const codeA = String(a.code || "").toUpperCase();
    const codeB = String(b.code || "").toUpperCase();
    return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
  });

  // 更新到全域變數供其他程式使用
  window.PRICING_DATA = localData;

  gradeSelect.innerHTML = localData.grades.map((g, idx) => {
    const extraVal = Number(g.extra || 0);
    const sign = extraVal > 0 ? `+$${extraVal}` : (extraVal < 0 ? `-$${Math.abs(extraVal)}` : "$0");
    const labelText = g.name && g.name !== g.code ? `${g.code} — ${g.name} (${sign})` : `${g.code} (${sign})`;
    return `<option value="${idx}">${labelText}</option>`;
  }).join("");

  const procContainer = document.getElementById("processCheckboxList");
  if (procContainer) {
    procContainer.innerHTML = localData.processOptions.map(opt => `
      <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
        <input type="checkbox" class="proc-checkbox rounded text-blue-900" data-label="${opt.label}" data-extra="${opt.extra}" onchange="recalculatePrice(true)" />
        <span>${opt.label} (+$${opt.extra})</span>
      </label>
    `).join("");
  }

  const baseEl = document.getElementById("p-base");
  const freightEl = document.getElementById("p-freight");
  if (baseEl && (!parseFloat(baseEl.value))) {
    baseEl.value = localData.defaultBaseFob || 760;
  }
  if (freightEl && (!parseFloat(freightEl.value))) {
    freightEl.value = localData.defaultFreight || 110;
  }

  if (statusEl) {
    statusEl.innerText = `✅ 已載入：${loadedSource}（共 ${localData.grades.length} 項牌號，已攔截重複與歸零錯誤）`;
  }

  syncInitialUnits();
  recalculatePrice(true);

  // 執行完畢後解鎖
  isFetchingPricing = false;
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

function checkCapabilityAndCoilRules(thickMm, widthMm, gradeCode) {
  const alertEl = document.getElementById("capabilityAlert");
  const coilEl = document.getElementById("coilRuleBox");
  if (!alertEl || !coilEl) return;

  let statusType = "ok";
  let messages = [];

  if (thickMm < 0.35 || thickMm > 3.20) {
    statusType = "err";
    messages.push(`❌ 厚度 ${thickMm.toFixed(3)} mm 超出外銷冷軋常規接單範圍（0.35 ~ 3.20 mm）。`);
  }
  if (widthMm < 750 || widthMm > 1830) {
    statusType = "err";
    messages.push(`❌ 寬度 ${widthMm.toFixed(1)} mm 超出外銷冷軋常規接單範圍（750 ~ 1,830 mm）。`);
  }
  if (statusType === "ok") {
    if (widthMm > 1524 && thickMm < 0.70) {
      statusType = "warn";
      messages.push(`⚠️ 超寬薄板（寬 > 60" 且厚 < 0.70 mm）：板形控制較嚴格，報價前請先洽技術部門確認。`);
    } else if (thickMm > 2.30 && widthMm > 1524) {
      statusType = "warn";
      messages.push(`⚠️ 厚規超寬材（厚 > 2.30 mm 且寬 > 60"）：受退火與軋延負荷限制，須個案確認。`);
    } else if (gradeCode.includes("EDDS") || gradeCode.includes("HSLAS") || gradeCode.includes("SL380") || gradeCode.includes("SL420")) {
      statusType = "warn";
      messages.push(`⚠️ 高品級 / 高強度鋼種（${gradeCode}）：請留意產線排程批量與交期限制。`);
    } else {
      if (thickMm >= 2.0) {
        messages.push(`✅ 符合 115/4Q 外銷常規範圍（${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm）。`);
        messages.push(`💡 產製評估：此厚度 (≥ 2.0mm) 常態將安排 BA（箱型退火）產線接單生產，延展性更佳。`);
      } else {
        messages.push(`✅ 符合 115/4Q 外銷常規範圍（${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm），可直接報價。`);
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

  const piw = (12.0 * 55.99).toFixed(0);
  const maxCoilWt = widthMm >= 1200 ? "18 ~ 22 MT（美規常限 Max 20 MT / 44,000 lbs）" : "12 ~ 18 MT";
  coilEl.innerHTML = `
    <div class="font-bold text-slate-800">📦 美加海運與單捲重量檢核參考：</div>
    <div>• 建議單捲重量上限：${maxCoilWt}（單重約 ${piw} PIW 基準）；內徑 (ID) 標準為 508 mm (20") 或 610 mm (24")。</div>
    <div>• 最小大項次訂購量建議：一般商業級 ≥ 100 MT，特殊鋼種 ≥ 200 MT。</div>
  `;
}

function recalculatePrice(autoLookup) {
  const data = window.PRICING_DATA || DEFAULT_CR_PRICING;
  const gradeIdx = parseInt(document.getElementById("calc-grade")?.value, 10) || 0;
  const gradeObj = data.grades[gradeIdx] || data.grades[0];
  const surfCode = document.getElementById("calc-surface")?.value || "UE";
  const roughCode = document.getElementById("calc-roughness")?.value || "35";
  const thickMm = parseFloat(document.getElementById("calc-thick-mm")?.value) || 1.50;
  const widthMm = parseFloat(document.getElementById("calc-width-mm")?.value) || 1219.2;
  const qtyMt = parseFloat(document.getElementById("calc-qty")?.value) || 100;

  checkCapabilityAndCoilRules(thickMm, widthMm, gradeObj.code);

  if (autoLookup) {
    const sizeMatch = data.sizeExtras.find(r =>
      thickMm >= r.minThick && thickMm <= r.maxThick && widthMm >= r.minWidth && widthMm <= r.maxWidth
    ) || data.sizeExtras.find(r => thickMm >= r.minThick && thickMm <= r.maxThick);
    let sizeExtra = sizeMatch ? Number(sizeMatch.extra || 0) : 0;
    let sizeLabel = sizeMatch ? sizeMatch.label : "一般尺寸";
    if (widthMm > 1524) {
      sizeExtra += 15;
      sizeLabel += ' + 超寬(>60") +$15';
    }
    document.getElementById("p-size").value = sizeExtra;
    document.getElementById("tier-thick-label").innerText = sizeLabel;

    const gExtra = Number(gradeObj.extra || 0);
    const sExtra = Number(data.surfaceExtras[surfCode]?.extra || 0);
    const rExtra = Number(data.roughnessExtras[roughCode]?.extra || 0);
    const totalGradeExtra = gExtra + sExtra + rExtra;
    document.getElementById("p-grade").value = totalGradeExtra;
    document.getElementById("tier-grade-label").innerText = `${gradeObj.code} ($${gExtra}) + ${surfCode} ($${sExtra}) + Code ${roughCode} ($${rExtra})`;

    const qtyMatch = data.qtyDiscounts.find(r => qtyMt >= r.minQty && qtyMt <= r.maxQty);
    const qtyDisc = qtyMatch ? Number(qtyMatch.discount || 0) : 0;
    const qtyLabel = qtyMatch ? qtyMatch.label : "標準批量";
    document.getElementById("p-qty-disc").value = qtyDisc;
    document.getElementById("tier-qty-label").innerText = qtyLabel;
    const qtyHintEl = document.getElementById("qtyTierHint");
    if (qtyHintEl) qtyHintEl.innerText = `目前數量級距：${qtyLabel}`;

    let procExtra = 0;
    const checkedLabels = [];
    document.querySelectorAll(".proc-checkbox:checked").forEach(cb => {
      procExtra += Number(cb.dataset.extra || 0);
      checkedLabels.push(cb.dataset.label.split(" ")[0]);
    });
    document.getElementById("p-proc").value = procExtra;
    document.getElementById("tier-proc-label").innerText = checkedLabels.length ? checkedLabels.join("、") : "無特殊勾選";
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
  const data = window.PRICING_DATA || DEFAULT_CR_PRICING;
  document.getElementById("calc-grade").selectedIndex = 0;
  document.getElementById("calc-surface").value = "UE";
  document.getElementById("calc-roughness").value = "35";
  document.getElementById("calc-gauge").value = "";
  document.getElementById("calc-thick-mm").value = "1.50";
  document.getElementById("calc-thick-in").value = (1.50 / 25.4).toFixed(4);
  document.getElementById("calc-width-preset").value = "1219.2";
  document.getElementById("calc-width-mm").value = "1219.2";
  document.getElementById("calc-width-in").value = "48.00";
  document.getElementById("calc-qty").value = "300";
  document.getElementById("p-base").value = data.defaultBaseFob || 760;
  document.getElementById("p-freight").value = data.defaultFreight || 110;
  document.querySelectorAll(".proc-checkbox").forEach(cb => { cb.checked = false; });
  recalculatePrice(true);
}

function copyQuoteSummary() {
  const data = window.PRICING_DATA || DEFAULT_CR_PRICING;
  const gradeIdx = parseInt(document.getElementById("calc-grade")?.value, 10) || 0;
  const gradeObj = data.grades[gradeIdx] || data.grades[0];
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
    `• 材質牌號：${gradeObj.code} (${gradeObj.name})`,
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