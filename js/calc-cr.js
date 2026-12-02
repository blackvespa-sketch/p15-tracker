// =========================================================
// A-1 美、加、墨冷軋鋼捲詢單檢核與自動查表試算引擎 (V4.0)
// =========================================================
let PRICING_DB = null;

async function initCrCalculator() {
  try {
    const res = await fetch(`./data/pricing.json?t=${Date.now()}`);
    if (res.ok) {
      PRICING_DB = await res.json();
      populateGradeDropdown();
      onThickMmInput();
    }
  } catch (err) {
    console.warn("讀取 data/pricing.json 失敗，改用內建預設結構", err);
  }
}

function populateGradeDropdown() {
  if (!PRICING_DB || !PRICING_DB.grades) return;
  const select = document.getElementById("calc-grade");
  const groups = {};
  Object.entries(PRICING_DB.grades).forEach(([key, info]) => {
    if (!groups[info.group]) groups[info.group] = [];
    groups[info.group].push({ key, name: info.name });
  });

  select.innerHTML = Object.entries(groups).map(([grpName, items]) => `
    <optgroup label="${grpName}">
      ${items.map(it => `<option value="${it.key}">${it.name}</option>`).join("")}
    </optgroup>
  `).join("");
}

function onGaugeChange() {
  const mmVal = parseFloat(document.getElementById("calc-gauge").value);
  if (!isNaN(mmVal)) {
    document.getElementById("calc-thick-mm").value = mmVal.toFixed(3);
    document.getElementById("calc-thick-in").value = (mmVal / 25.4).toFixed(4);
    recalculatePrice(true);
  }
}

function onThickInchInput() {
  document.getElementById("calc-gauge").value = "";
  const inVal = parseFloat(document.getElementById("calc-thick-in").value);
  if (!isNaN(inVal)) document.getElementById("calc-thick-mm").value = (inVal * 25.4).toFixed(3);
  recalculatePrice(true);
}

function onThickMmInput() {
  document.getElementById("calc-gauge").value = "";
  const mmVal = parseFloat(document.getElementById("calc-thick-mm").value);
  if (!isNaN(mmVal)) document.getElementById("calc-thick-in").value = (mmVal / 25.4).toFixed(4);
  recalculatePrice(true);
}

function onWidthPresetChange() {
  const mmVal = parseFloat(document.getElementById("calc-width-preset").value);
  if (!isNaN(mmVal)) {
    document.getElementById("calc-width-mm").value = mmVal.toFixed(1);
    document.getElementById("calc-width-in").value = (mmVal / 25.4).toFixed(2);
    recalculatePrice(true);
  }
}

function onWidthInchInput() {
  document.getElementById("calc-width-preset").value = "";
  const inVal = parseFloat(document.getElementById("calc-width-in").value);
  if (!isNaN(inVal)) document.getElementById("calc-width-mm").value = (inVal * 25.4).toFixed(1);
  recalculatePrice(true);
}

function onWidthMmInput() {
  document.getElementById("calc-width-preset").value = "";
  const mmVal = parseFloat(document.getElementById("calc-width-mm").value);
  if (!isNaN(mmVal)) document.getElementById("calc-width-in").value = (mmVal / 25.4).toFixed(2);
  recalculatePrice(true);
}

// 115/4Q CR 產製範圍紅綠燈檢核
function evaluateProductionCapability(cat, gradeKey, surface, rough, t, w) {
  if (t <= 0 || w <= 0) {
    return { status: "GRAY", title: "請輸入有效尺寸", msg: "請輸入大於 0 的厚度與寬度數值。", process: "-" };
  }

  // 亮面板 (Code 25 / Code 20)
  if (rough === "25" || rough === "20") {
    if (cat === "SL250" || cat === "SL330" || cat === "SL380" || cat === "SL420") {
      if (rough === "20") return { status: "RED", title: "滑軌料不提供 Code 20 超亮面", msg: "115/4Q 接單表中滑軌料亮面板僅列於 Code 25。", process: "不可接" };
      if (cat === "SL250") {
        if (t >= 0.60 && t <= 2.00 && w >= 914 && w <= 1219) return { status: "GREEN", title: "CSC SL250Y CAL 亮面板可供", msg: "符合 CAL 亮面板 0.60~2.00mm × 914~1219mm。", process: "CR-CAL" };
        if (t >= 2.01 && t <= 3.00 && w >= 850 && w <= 1260) {
          const limit = t > 2.70 ? 950 : t > 2.50 ? 1070 : t > 2.30 ? 1160 : 1260;
          return w <= limit
            ? { status: "WARN", title: "CSC SL250Y BA 厚規亮面板可供", msg: `BA 製程 ${t.toFixed(2)}mm 寬度上限 ${limit}mm。`, process: "CR-BA" }
            : { status: "RED", title: "超出 SL250Y 厚規寬度上限", msg: `厚度 ${t.toFixed(2)}mm 寬度上限 ${limit}mm（目前 ${w}mm）。`, process: "不可接" };
        }
      }
      if (cat === "SL330") {
        if (t >= 0.90 && t <= 2.20 && w >= 914 && w <= 1219) return { status: "GREEN", title: "CSC SL330Y CAL 亮面板可供", msg: "符合 CAL 亮面板 0.90~2.20mm × 914~1219mm。", process: "CR-CAL" };
        if (t >= 2.01 && t <= 3.00 && w >= 850 && w <= 1260) {
          const limit = t > 2.70 ? 950 : t > 2.50 ? 1070 : t > 2.30 ? 1160 : 1260;
          return w <= limit
            ? { status: "WARN", title: "CSC SL330Y BA 厚規亮面板可供", msg: `BA 製程 ${t.toFixed(2)}mm 寬度上限 ${limit}mm。`, process: "CR-BA" }
            : { status: "RED", title: "超出 SL330Y 厚規寬度上限", msg: `厚度 ${t.toFixed(2)}mm 寬度上限 ${limit}mm（目前 ${w}mm）。`, process: "不可接" };
        }
      }
      if (cat === "SL380") {
        if (t >= 0.90 && t <= 2.00 && w >= 914 && w <= 1260) return { status: "GREEN", title: "CSC SL380Y CAL 亮面板可供", msg: "符合 SL370Y/380Y 亮面板 0.90~2.00mm × 914~1260mm。", process: "CR-CAL" };
      }
      if (cat === "SL420") {
        if (t >= 1.00 && t <= 2.00 && w >= 914 && w <= 1219) return { status: "GREEN", title: "CSC SL420Y CAL 亮面板可供", msg: "符合 SL420Y 亮面板 1.00~2.00mm × 914~1219mm。", process: "CR-CAL" };
      }
      return { status: "RED", title: `超出 ${gradeKey} 亮面板接單範圍`, msg: `目前 ${t.toFixed(2)}×${w.toFixed(0)}mm 超出該級滑軌料亮面板規範。`, process: "不可接" };
    }

    if (cat === "S45CM" || cat === "S50CM" || cat === "S60CM") {
      if (t >= 0.40 && t <= 0.49 && w >= 890 && w <= 914) return { status: "GREEN", title: `${gradeKey} BA 亮面板可供`, msg: "890~914mm。", process: "CR-BA" };
      if (t >= 0.50 && t <= 0.99 && w >= 890 && w <= 1000) return { status: "GREEN", title: `${gradeKey} BA 亮面板可供`, msg: "890~1000mm。", process: "CR-BA" };
      if (t >= 1.00 && t <= 2.50 && w >= 850 && w <= 1219) {
        if (cat !== "S50CM" && w > 1000) return { status: "RED", title: `${gradeKey} 寬度上限 1,000mm`, msg: "1000~1219mm 僅限 S50CM Mod.。", process: "不可接" };
        if (t > 2.00 && w > 1000) return { status: "RED", title: ">2.0mm 寬度上限 1,000mm", msg: "S50CM Mod. 超過 2.0mm 寬度上限 1,000mm。", process: "不可接" };
        return { status: "WARN", title: `${gradeKey} BA 亮面板條件可供`, msg: "寬度 1000~1219mm 限 S50CM Mod. 且硬度 ≤85HRB 或 ≥95HRB。", process: "CR-BA" };
      }
      return { status: "RED", title: `超出 ${gradeKey} 亮面板範圍`, msg: `目前 ${t}×${w}mm 超出中高碳亮面板規範。`, process: "不可接" };
    }

    const maxT = rough === "20" ? 1.60 : 2.00;
    const minW = t >= 0.41 ? 780 : 850;
    const maxW = t === 0.40 ? 1219 : 1250;
    if (t >= 0.30 && t <= maxT && w >= minW && w <= maxW) {
      return { status: "GREEN", title: `亮面板 (Code ${rough}) 可供`, msg: `厚度 0.30~${maxT}mm，寬度 ${minW}~${maxW}mm。${t > 1.6 ? "T>1.6mm 不保證清潔度。" : ""}`, process: "CR-BA / CAL" };
    }
    return { status: "RED", title: `超出亮面板 (Code ${rough}) 範圍`, msg: `厚度上限 ${maxT}mm、寬度上限 1,250mm。`, process: "不可接" };
  }

  // 鈍面板 (Code 35)
  if (cat === "CQ") {
    if (surface === "UE") {
      if (t >= 0.20 && t < 0.25 && w >= 850 && w <= 1000) return { status: "WARN", title: "BA 超薄規可供（每季限 500 噸）", msg: "0.20~0.25(不含)mm × 850~1000mm。", process: "CR-BA" };
      if (t >= 0.25 && t <= 0.39 && w >= 850 && w <= (t < 0.30 ? 1075 : t <= 0.34 ? 1100 : 1219)) return { status: "GREEN", title: "BA 薄規可供", msg: "符合 BA 薄規範圍。", process: "CR-BA" };
      if (t >= 0.40 && t <= 2.00) {
        const maxW = t <= 0.49 ? 1250 : t <= 0.59 ? 1410 : t <= 0.69 ? 1630 : t <= 0.79 ? 1776 : t <= 1.60 ? 1830 : 1676;
        if (w >= 760 && w <= maxW) return { status: w >= 1700 ? "WARN" : "GREEN", title: `CAL / BA 商用級可供`, msg: `寬度上限 ${maxW}mm（${w >= 1700 ? "≥1700mm 需集中排程 ≥10 捲" : "760~849mm 限走 BA"}）。`, process: w < 850 ? "CR-BA" : "CR-CAL" };
      }
      if (t > 2.00 && t <= 3.20 && w >= 760 && w <= 1300) {
        if (t <= 2.30 && w >= 945 && w <= 1300) return { status: "GREEN", title: "CAL 厚規可供", msg: "2.01~2.30mm × 945~1300mm。", process: "CR-CAL" };
        if (w <= 1250) return { status: "WARN", title: "僅限 BA 厚規可供", msg: "2.01~3.20mm × 760~1250mm 走 BA 製程。", process: "CR-BA" };
      }
      return { status: "RED", title: "超出 5600(UE) 商用級接單範圍", msg: `目前 ${t.toFixed(2)}×${w.toFixed(0)}mm 超出規範。`, process: "不可接" };
    }
    if (surface === "GP") {
      const maxCalW = gradeKey === "JIS_SPCC_CQS" ? 1250 : 1350;
      if (t >= 0.30 && t <= 0.50 && w >= (t >= 0.41 ? 780 : 850) && w <= (t < 0.40 ? 1000 : 1250)) return { status: "GREEN", title: "BA 4600(GP) 可供", msg: "符合 BA 4600(GP) 範圍。", process: "CR-BA" };
      if (t >= 0.50 && t <= 1.60 && w >= 850 && w <= maxCalW) return { status: "WARN", title: "CAL 4600(GP) 可供", msg: `寬度上限 ${maxCalW}mm（T≥1.2 或 W≥1250 轉為 4620）。`, process: "CR-CAL" };
      if (t > 1.60 && t <= 3.20 && w >= 780 && w <= 1260) return { status: "GREEN", title: "BA 4600(GP) 厚規可供", msg: "BA 0.51~3.20mm × 780~1260mm。", process: "CR-BA" };
      return { status: "RED", title: "超出 4600(GP) 接單範圍", msg: `CAL 4600(GP) 厚度限 0.50~1.60mm，寬度上限 ${maxCalW}mm。`, process: "不可接" };
    }
    return { status: "RED", title: "商用級不接 3600(GE)", msg: "3600(GE) 僅開放 DQ 以上深沖鋼種。", process: "不可接" };
  }

  if (cat === "DQ") {
    if (t >= 0.40 && t <= 2.00) {
      const maxW = t === 0.40 ? 1219 : t <= 0.49 ? 1250 : t <= 0.59 ? (surface === "GE" ? 1525 : 1410) : t <= 0.69 ? (surface === "UE" ? 1630 : surface === "GE" ? 1575 : 1524) : (surface === "UE" ? 1830 : 1676);
      if (w >= 780 && w <= maxW) return { status: "GREEN", title: "DQ 級可供", msg: `檢驗等級 ${surface} 寬度上限 ${maxW}mm。`, process: "CR-CAL / BA" };
    }
    if (t > 2.00 && t <= 3.20 && surface !== "GE" && w >= 780 && w <= 1250) return { status: "WARN", title: "僅限 BA DQ 厚規可供", msg: "2.01~3.20mm × 780~1250mm 走 BA。", process: "CR-BA" };
    return { status: "RED", title: "超出 DQ 級接單範圍", msg: `目前 ${t.toFixed(2)}×${w.toFixed(0)}mm (${surface}) 超出限制。`, process: "不可接" };
  }

  if (cat === "DDQ_TI" || cat === "DDQ_B") {
    const isBoron = cat === "DDQ_B";
    if (t >= 0.40 && t <= 2.00) {
      const maxW = t === 0.40 ? 1219 : t <= 0.50 ? 1250 : t <= 0.59 ? (surface === "GE" ? 1325 : 1350) : t <= 0.69 ? (surface === "UE" ? 1500 : 1400) : (surface !== "UE" ? 1676 : (isBoron ? 1676 : (t >= 0.80 && t <= 1.60 ? 1830 : 1776)));
      if (w >= 850 && w <= maxW) return { status: "GREEN", title: `${isBoron ? "含硼" : "含鈦"}深沖級可供`, msg: `寬度上限 ${maxW}mm。`, process: "CR-CAL" };
    }
    if (t > 2.00 && t <= 3.20 && surface !== "GE" && w >= 780 && w <= 1250) return { status: "WARN", title: "BA 深沖厚規可供", msg: "2.00~3.20mm 走 BA（切邊上限 1245mm）。", process: "CR-BA" };
    return { status: "RED", title: "超出深沖級接單範圍", msg: `目前 ${t.toFixed(2)}×${w.toFixed(0)}mm (${surface}) 超出限制。`, process: "不可接" };
  }

  if (cat.startsWith("HSLAS") || cat.startsWith("SPFC") || cat.startsWith("SS")) {
    const minW = cat.startsWith("SPFC") ? 914 : 850;
    let maxW = 1505;
    if (cat === "HSLAS55") maxW = 1420;
    if (cat === "HSLAS60") maxW = 1350;
    if (cat === "SPFC340") maxW = t <= 1.60 ? 1676 : 1524;
    if (cat === "SPFC370" || cat === "SPFC390" || cat === "SPFC440") maxW = 1400;
    if (t >= 0.70 && t <= 2.00 && w >= minW && w <= maxW) return { status: "GREEN", title: "高強度鋼 CAL 可供", msg: `0.70~2.00mm × ${minW}~${maxW}mm（0.7~0.8mm 走 3CAL）。`, process: "CR-CAL (3CAL)" };
    return { status: "RED", title: "超出高強度鋼接單範圍", msg: `厚度限 0.70~2.00mm，寬度 ${minW}~${maxW}mm。`, process: "不可接" };
  }

  if (cat.startsWith("SL")) {
    const maxW = (cat === "SL250" || cat === "SL330") ? 1350 : 1250;
    if (t >= 0.60 && t <= 2.50 && w >= 850 && w <= maxW) return { status: "GREEN", title: `${gradeKey} 滑軌料鈍面板可供`, msg: `0.60~2.50mm × 850~${maxW}mm。`, process: "CR-CAL / BA" };
    return { status: "RED", title: `超出 ${gradeKey} 鈍面板範圍`, msg: `厚度 0.60~2.50mm，寬度上限 ${maxW}mm。`, process: "不可接" };
  }

  if (cat === "S45CM" || cat === "S50CM" || cat === "S60CM") {
    if (t >= 0.30 && t <= 2.50 && w >= 850 && w <= 1250) return { status: "GREEN", title: `${gradeKey} 中高碳鋼可供`, msg: "適用 D-4 第 1.2 節細分厚度附價。", process: "CR-BA" };
    return { status: "RED", title: `超出 ${gradeKey} 範圍`, msg: "厚度 0.30~2.50mm，寬度 850~1250mm。", process: "不可接" };
  }

  if (cat === "SPP") {
    if (t >= 0.40 && t <= 2.00 && w >= 850 && w <= 1500) return { status: "GREEN", title: "SPP 搪瓷鋼可供", msg: "建議訂 ID 610mm 且 Min. WT ≥ 10t。", process: "CR-CAL" };
    return { status: "RED", title: "超出 SPP 範圍", msg: "厚度 0.40~2.00mm，寬度 850~1500mm。", process: "不可接" };
  }

  return { status: "WARN", title: "需人工核對", msg: "請對照 115/4Q 接單表確認。", process: "待確認" };
}

// 核心計算與自動帶入 D-4 附價金額 (autoFill = true 時自動更新金額欄位)
function recalculatePrice(autoFill = true) {
  const thickMm = parseFloat(document.getElementById("calc-thick-mm").value) || 0;
  const widthMm = parseFloat(document.getElementById("calc-width-mm").value) || 0;
  const gradeKey = document.getElementById("calc-grade").value;
  const surface = document.getElementById("calc-surface").value;
  const rough = document.getElementById("calc-roughness").value;
  const qty = parseFloat(document.getElementById("calc-qty").value) || 0;

  const gradeObj = (PRICING_DB && PRICING_DB.grades && PRICING_DB.grades[gradeKey])
    ? PRICING_DB.grades[gradeKey]
    : { name: gradeKey, cat: "CQ", UE: 0, GP: 0, GE: 0 };

  const cat = gradeObj.cat;
  const isHighCarbon = (cat === "S45CM" || cat === "S50CM" || cat === "S60CM");

  // 1. 自動查詢尺寸加價 (1.1 一般 vs 1.2 中高碳)
  let sizeLabel = "1.1 一般尺寸級距：0.5 ≤ T";
  let autoSizeExtra = 0;
  if (PRICING_DB) {
    const table = isHighCarbon ? PRICING_DB.sizeHighCarbon : PRICING_DB.sizeGeneral;
    const found = table.find(r => thickMm >= r.minT && thickMm <= r.maxT);
    if (found) {
      sizeLabel = found.label;
      autoSizeExtra = found.extra;
    } else if (thickMm > 0 && thickMm < 0.30) {
      sizeLabel = "低於 0.30 mm（專案詢價）";
    }
  }

  // 2. 自動查詢材質與表面附價
  const autoGradeExtra = gradeObj[surface] !== undefined ? gradeObj[surface] : 0;

  // 3. 自動查詢數量減價
  let qtyLabel = "250 ≤ WT ≤ 1,000 MT";
  let autoQtyDisc = 0;
  if (PRICING_DB && PRICING_DB.qtyDiscounts) {
    const qFound = PRICING_DB.qtyDiscounts.find(q => qty >= q.minQty && qty <= q.maxQty);
    if (qFound) {
      qtyLabel = qFound.label;
      autoQtyDisc = qFound.discount;
    }
  }

  // 4. 自動計算製程 / 粗糙度 / 切邊 / 包裝加價
  const checkedProcs = Array.from(document.querySelectorAll(".proc-chk:checked")).map(c => c.value);
  let autoProcExtra = 0;
  const procItems = [];
  if (PRICING_DB && PRICING_DB.processExtras) {
    if (rough === "25" && PRICING_DB.processExtras["R25"]) {
      autoProcExtra += PRICING_DB.processExtras["R25"];
      procItems.push("R25");
    }
    if (rough === "20" && PRICING_DB.processExtras["R20"]) {
      autoProcExtra += PRICING_DB.processExtras["R20"];
      procItems.push("R20");
    }
    checkedProcs.forEach(p => {
      if (PRICING_DB.processExtras[p] !== undefined) {
        autoProcExtra += PRICING_DB.processExtras[p];
      }
      procItems.push(p);
    });
  }

  // 若為自動觸發（切換牌號/尺寸/數量/勾選），自動寫入右側金額框
  if (autoFill) {
    document.getElementById("p-size").value = autoSizeExtra;
    document.getElementById("p-grade").value = autoGradeExtra;
    document.getElementById("p-qty-disc").value = autoQtyDisc;
    document.getElementById("p-proc").value = autoProcExtra;
  }

  // 更新紅綠燈與捲重/內徑規範
  const cap = evaluateProductionCapability(cat, gradeKey, surface, rough, thickMm, widthMm);
  const alertBox = document.getElementById("capabilityAlert");
  const styleMap = {
    GREEN: "p-4 rounded-xl border bg-emerald-50 border-emerald-300 text-emerald-950 text-xs leading-relaxed",
    WARN: "p-4 rounded-xl border bg-amber-50 border-amber-300 text-amber-950 text-xs leading-relaxed",
    RED: "p-4 rounded-xl border bg-red-50 border-red-300 text-red-900 text-xs leading-relaxed",
    GRAY: "p-4 rounded-xl border bg-slate-100 border-slate-300 text-slate-700 text-xs"
  };
  const iconMap = { GREEN: "🟢", WARN: "🟡", RED: "🔴", GRAY: "⚪" };
  alertBox.className = styleMap[cap.status];
  alertBox.innerHTML = `<div class="font-bold text-sm mb-1">${iconMap[cap.status]} ${cap.title}（路徑：${cap.process}）</div><div>換算公制：<b>${thickMm.toFixed(3)} mm × ${widthMm.toFixed(1)} mm</b> ｜ ${cap.msg}</div>`;

  let wtRule = widthMm < 914 ? "上限之最小值 ≥ 10t；下限之最大值 ≤ 5t"
    : widthMm < 1219 ? "上限之最小值 ≥ 11t；下限之最大值 ≤ 6t"
    : widthMm < 1350 ? "上限之最小值 ≥ 12t；下限之最大值 ≤ 7t"
    : "上限之最小值 ≥ 13t；下限之最大值 ≤ 8t";
  const isHighStrength = cat.startsWith("HSLAS") || cat.startsWith("SPFC") || cat === "SL380" || cat === "SL420";
  const idRule = (rough === "35" && thickMm >= 0.60 && !isHighStrength)
    ? "可接內徑 610 mm（大片料建議 ID 610mm 且 Min. WT ≥ 10t）"
    : "採鋼捲內徑 508 mm";
  document.getElementById("coilRuleBox").innerHTML = `
    <div><b>📦 鋼捲單重 (Label WT)：</b>${wtRule}（上限減下限 ≥ 3t）</div>
    <div><b>⭕ 建議鋼捲內徑 (ID)：</b>${idRule}</div>
  `;

  // 更新右側說明標籤
  document.getElementById("qtyTierHint").innerText = `自動判定：${qtyLabel}`;
  document.getElementById("tier-thick-label").innerText = sizeLabel;
  document.getElementById("tier-grade-label").innerText = `${gradeObj.name} (${surface})`;
  document.getElementById("tier-qty-label").innerText = qtyLabel;
  document.getElementById("tier-proc-label").innerText = procItems.length ? procItems.join("、") : "無特殊勾選";

  // 讀取右側實際欄位數字並加總（支援手動微調覆蓋）
  const base = parseFloat(document.getElementById("p-base").value) || 0;
  const sizeExtra = parseFloat(document.getElementById("p-size").value) || 0;
  const gradeExtra = parseFloat(document.getElementById("p-grade").value) || 0;
  const qtyDisc = parseFloat(document.getElementById("p-qty-disc").value) || 0;
  const procExtra = parseFloat(document.getElementById("p-proc").value) || 0;
  const freight = parseFloat(document.getElementById("p-freight").value) || 0;

  const fobTotal = base + sizeExtra + gradeExtra + qtyDisc + procExtra;
  const cfrTotal = fobTotal + freight;

  document.getElementById("total-fob").innerText = `$${fobTotal.toLocaleString()}`;
  document.getElementById("total-cfr").innerText = `$${cfrTotal.toLocaleString()}`;
  document.getElementById("total-tons-summary").innerText = `總試算量：${qty.toLocaleString()} MT`;
  document.getElementById("total-amount-summary").innerText = `預估總金額：$${(cfrTotal * qty).toLocaleString()}`;
}

function resetCalculator() {
  document.getElementById("calc-gauge").value = "";
  document.getElementById("calc-thick-mm").value = "1.50";
  document.getElementById("calc-width-preset").value = "1219.2";
  document.getElementById("calc-qty").value = "300";
  document.getElementById("p-base").value = "0";
  document.getElementById("p-freight").value = "0";
  document.querySelectorAll(".proc-chk").forEach(c => c.checked = false);
  onThickMmInput();
  onWidthPresetChange();
}

function copyQuoteSummary() {
  const thickMm = document.getElementById("calc-thick-mm").value;
  const thickIn = document.getElementById("calc-thick-in").value;
  const widthMm = document.getElementById("calc-width-mm").value;
  const widthIn = document.getElementById("calc-width-in").value;
  const gradeKey = document.getElementById("calc-grade").value;
  const gradeName = (PRICING_DB && PRICING_DB.grades[gradeKey]) ? PRICING_DB.grades[gradeKey].name : gradeKey;
  const surface = document.getElementById("calc-surface").value;
  const rough = document.getElementById("calc-roughness").value;
  const qty = document.getElementById("calc-qty").value;
  const fob = document.getElementById("total-fob").innerText;
  const cfr = document.getElementById("total-cfr").innerText;

  const text = `【美加冷軋詢單試算與產製檢核】
材質規格：${gradeName} (${surface} / Code ${rough})
尺寸規格：${thickMm} mm (${thickIn}") × ${widthMm} mm (${widthIn}")
詢單數量：${qty} MT
預估 FOB 報價：${fob} / MT
預估 CFR 報價：${cfr} / MT`;
  navigator.clipboard.writeText(text).then(() => alert("已複製報價與產製檢核摘要至剪貼簿！"));
}
