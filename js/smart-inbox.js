/*!
 * P15 單一智慧收件夾「萬能投遞箱」獨立模組 (V6.54 - 20261230-night1)
 * - 修復全螢幕拖曳遮罩卡死：capture 階段 drop/dragend、Esc/blur/visibilitychange/點擊空白/逾時自動收合、子模組上傳區防誤觸發
 * - 分階段動態進度條＋經過秒數計時器（讀取 15% → AI 解析中並顯示耗時 → 備援模型提示 → 100% 綠卡／失敗紅條）
 * - 補強 as_of（YYYY-MM-DD）擷取（支援 YYYYMMDD 檔名推測並標註來源）與卡片內 <input type="date"> 補填
 * - 解析失敗／無有效內容時防誤寫入（停用確認寫入鈕或二次確認）
 * - 寫入完成摘要卡＋「前往對應分頁查看」快捷按鈕（保留復原快照）
 */
(function () {
  "use strict";

  const SMART_INBOX_MODAL_ID = "smartInboxModal";
  const DROP_OVERLAY_ID = "smartInboxDropOverlay";
  const ANNOTATOR_MODAL_ID = "smartInboxAnnotatorModal";

  const TAB_TO_VIEW = {
    "B-1": "customers",
    "B-2": "orders",
    "B-3": "market",
    "B-4": "trackers",
    "B-5": "map",
    "C-1": "policy",
    "C-2": "policy"
  };

  const SUBMODULE_DROPZONE_SELECTORS = [
    "#pdfDropZone",
    "#b2ExcelDropZone",
    "#c1ExcelDropZone",
    "#batchExcelDropZone",
    "#a3-smart-rfq-dropzone",
    "#bizCardDropZone",
    "#reportJsonDropZone",
    "#omniRouterInput",
    "#smartInboxModal",
    "[data-dropzone]"
  ].join(",");

  const TARGET_OPTIONS = [
    { id: "B3_STEEL_PDF", label: "B-3 鋼市日報 (FM / SBB PDF)", tabs: ["B-3"], lsKeys: ["p15_db_draft", "p15_market_prices_extra", "p15_market_summaries_extra", "p15_price_history_extra"], defaultScope: "public_benchmark" },
    { id: "B1_C2_VISIT", label: "B-1 客戶動態 ＋ C-2 待辦 (拜訪／文字)", tabs: ["B-1", "C-2"], lsKeys: ["p15_db_draft"], defaultScope: "private_local" },
    { id: "C1_BARRIER_EXCEL", label: "C-1 貿易障礙雙 Excel (保護 EU Cat.2)", tabs: ["C-1"], lsKeys: ["p15_db_draft", "p15_trade_barriers"], defaultScope: "public_benchmark" },
    { id: "B2_ORDER_EXCEL", label: "B-2 遠國接單 Excel (連動 C-1 SWOT)", tabs: ["B-2", "C-1", "B-5"], lsKeys: ["p15_db_draft"], defaultScope: "private_local" },
    { id: "B1_BIZCARD", label: "B-1 名片／情報圖片", tabs: ["B-1"], lsKeys: ["p15_db_draft"], defaultScope: "private_local" },
    { id: "PPTX_BRIEFING", label: "PPTX 簡報 (B-3 / C-1 預覽分流)", tabs: ["B-3", "C-1"], lsKeys: ["p15_db_draft", "p15_market_prices_extra", "p15_market_summaries_extra"], defaultScope: "public_benchmark" },
    { id: "JSON_REPORT_PACK", label: "JSON 單筆／情報資料包", tabs: ["B-1", "B-3", "C-1"], lsKeys: ["p15_db_draft", "p15_market_prices_extra", "p15_market_summaries_extra", "p15_trade_barriers"], defaultScope: "private_local" },
    { id: "JSON_MASTER_DB", label: "JSON 主資料庫備份 (僅檢視確認)", tabs: ["ALL"], lsKeys: ["p15_db_draft"], defaultScope: "private_local" },
    { id: "JSON_INVALID", label: "⛔ 格式不合規（已攔截）", tabs: [], lsKeys: [], defaultScope: "private_local" },
    { id: "UNKNOWN", label: "待人工指定類型", tabs: [], lsKeys: [], defaultScope: "private_local" },
    { id: "IGNORE", label: "略過不寫入", tabs: [], lsKeys: [], defaultScope: "private_local" }
  ];

  const DOWNSTREAM_REGISTRY = {
    "B-1": [
      () => { if (typeof window.renderCustomers === "function") window.renderCustomers(); },
      () => { if (typeof window.renderB1SearchDropdown === "function") window.renderB1SearchDropdown(""); },
      () => { if (typeof window.renderB1PrivateTrackerPanel === "function") window.renderB1PrivateTrackerPanel(); }
    ],
    "B-2": [
      () => { if (typeof window.renderOrdersView === "function") window.renderOrdersView(); },
      () => { if (typeof window.renderC1DecisionAndSwot === "function") window.renderC1DecisionAndSwot(); },
      () => { if (typeof window.renderTrackers === "function") window.renderTrackers(); },
      () => { if (typeof window.renderMapMarkers === "function") window.renderMapMarkers(); }
    ],
    "B-3": [
      () => { if (typeof window.renderMarketPrices === "function") window.renderMarketPrices(); },
      () => { if (typeof window.renderMarketSummaries === "function") window.renderMarketSummaries(); }
    ],
    "C-1": [
      () => { if (typeof window.renderC1DecisionAndSwot === "function") window.renderC1DecisionAndSwot(); },
      () => { if (typeof window.renderC54WeeklySection === "function") window.renderC54WeeklySection(); },
      () => { if (typeof window.renderC1TariffTable === "function") window.renderC1TariffTable(); }
    ],
    "C-2": [
      () => { if (typeof window.renderC1VisitTimeline === "function") window.renderC1VisitTimeline(); }
    ],
    "B-4": [
      () => { if (typeof window.renderTrackers === "function") window.renderTrackers(); },
      () => { if (typeof window.renderB1PrivateTrackerPanel === "function") window.renderB1PrivateTrackerPanel(); }
    ],
    "B-5": [
      () => { if (typeof window.renderMapMarkers === "function") window.renderMapMarkers(); },
      () => { if (typeof window.renderB5SidebarList === "function") window.renderB5SidebarList(); }
    ],
    "ALL": [
      () => { if (typeof window.renderAllViews === "function") window.renderAllViews(); }
    ]
  };

  function refreshDownstream(targets) {
    const uniqueTargets = Array.from(new Set(Array.isArray(targets) ? targets : []));
    uniqueTargets.forEach(t => {
      const fns = DOWNSTREAM_REGISTRY[t] || [];
      fns.forEach(fn => {
        try { fn(); } catch (err) { console.warn(`[SmartInbox] refreshDownstream(${t}) error:`, err); }
      });
    });
  }

  const state = {
    items: [],
    undoSnapshot: null,
    lastCommitSummary: null,
    isCommitting: false,
    dragDepth: 0,
    dragWatchdogTimer: null,
    defaultTarget: null,
    annotator: {
      itemId: null,
      tool: "redbox",
      drawing: false,
      startX: 0,
      startY: 0,
      history: [],
      baseImage: null
    }
  };

  const itemTimers = new Map();

  function esc(str) {
    if (typeof window.escapeHtml === "function") return window.escapeHtml(str);
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function makeId() {
    return "si_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function getTargetMeta(typeId) {
    return TARGET_OPTIONS.find(t => t.id === typeId) || TARGET_OPTIONS.find(t => t.id === "UNKNOWN");
  }

  function getCustomerNamesIndex() {
    const list = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
    return list.map(c => String(c?.company || c?.name || "").trim()).filter(Boolean);
  }

  function detectSuspectedNewCustomers(candidateNames) {
    const existing = getCustomerNamesIndex().map(n => n.toLowerCase());
    if (!Array.isArray(candidateNames) || candidateNames.length === 0) return [];
    const unmatched = [];
    candidateNames.forEach(raw => {
      const name = String(raw || "").trim();
      if (!name) return;
      const low = name.toLowerCase();
      const hit = existing.some(ex => ex === low || ex.includes(low) || low.includes(ex));
      if (!hit) unmatched.push(name);
    });
    return Array.from(new Set(unmatched));
  }

  function normalizeDateStr(y, m, d) {
    const yr = Number(y), mo = Number(m), da = Number(d);
    if (yr < 2000 || yr > 2099 || mo < 1 || mo > 12 || da < 1 || da > 31) return "";
    return `${String(yr).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(da).padStart(2, "0")}`;
  }

  function extractAsOfDateFromText(text) {
    const s = String(text || "");
    const mSep = s.match(/\b(202\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (mSep) {
      const d = normalizeDateStr(mSep[1], mSep[2], mSep[3]);
      if (d) return d;
    }
    const mCompact = s.match(/(?:^|[^0-9])(202\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:$|[^0-9])/);
    if (mCompact) {
      const d = normalizeDateStr(mCompact[1], mCompact[2], mCompact[3]);
      if (d) return d;
    }
    const monthMap = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    const mEn = s.match(/(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(202\d)/i);
    if (mEn) {
      const d = normalizeDateStr(mEn[3], monthMap[mEn[2].slice(0, 3).toLowerCase()], mEn[1]);
      if (d) return d;
    }
    return "";
  }

  function resolveAsOfWithFallback(item, aiData, fileName, snippetText) {
    const aiDate = extractAsOfDateFromText(aiData?.as_of || aiData?.asOf || "");
    if (aiDate) return { asOf: aiDate, asOfSource: "ai" };
    const fnDate = extractAsOfDateFromText(fileName || "");
    if (fnDate) return { asOf: fnDate, asOfSource: "filename" };
    const sumDate = extractAsOfDateFromText(aiData?.summary || "");
    if (sumDate) return { asOf: sumDate, asOfSource: "text" };
    const snipDate = extractAsOfDateFromText(snippetText || "");
    if (snipDate) return { asOf: snipDate, asOfSource: "text" };
    return { asOf: "", asOfSource: "" };
  }

  function fmtSize(bytes) {
    const n = Number(bytes || 0);
    if (!n) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1048576).toFixed(2)} MB`;
  }

  function translateHttpErrorZh(err) {
    const status = Number(err?.status || 0) || Number((String(err?.message || "").match(/\b(400|401|403|404|429|500|502|503|504)\b/) || [])[1] || 0);
    if (status === 503) return "AI 暫時塞車，非金鑰失效，稍後再試（503）";
    if (status === 429) return "呼叫太頻繁或額度已滿，請稍候再試（429）";
    if (status === 401 || status === 403) return `金鑰無效或權限不足，請檢查 Key（${status}）`;
    if (status === 404) return "找不到指定模型（404）";
    if (status === 400) return "請求或檔案格式有誤（400）";
    if (status === 500) return "Google 伺服器暫時異常（500）";
    if (status === 504 || err?.name === "AbortError") return "等待 AI 回覆逾時（504）";
    return err?.message || String(err || "未知錯誤");
  }

  function clearItemTimer(itemId) {
    const t = itemTimers.get(itemId);
    if (t) {
      clearInterval(t);
      itemTimers.delete(itemId);
    }
  }

  function updateItemProgressDom(item) {
    const bar = document.getElementById(`si-prog-bar-${item.id}`);
    const lbl = document.getElementById(`si-prog-lbl-${item.id}`);
    const pctEl = document.getElementById(`si-prog-pct-${item.id}`);
    if (!item.progress) return;
    const pct = Math.max(0, Math.min(100, Math.round(item.progress.pct || 0)));
    const elapsed = item.progress.startedAt ? Math.max(0, Math.floor((Date.now() - item.progress.startedAt) / 1000)) : (item.progress.elapsedSec || 0);
    item.progress.elapsedSec = elapsed;
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.className = `h-full rounded-full transition-all duration-300 ${
        item.progress.state === "error"
          ? "bg-rose-600"
          : (item.progress.state === "done" ? "bg-emerald-600" : "bg-blue-600")
      }`;
    }
    if (lbl) {
      const base = item.progress.stageText || "";
      lbl.textContent = item.progress.state === "active" ? `${base}（已耗時 ${elapsed}s）` : base;
    }
    if (pctEl) pctEl.textContent = `${pct}%`;
  }

  function setItemProgress(item, pct, stageText, progressState = "active") {
    const prev = item.progress || {};
    item.progress = {
      pct,
      stageText,
      state: progressState,
      startedAt: prev.startedAt || Date.now(),
      elapsedSec: prev.elapsedSec || 0
    };
    updateItemProgressDom(item);
  }

  function startItemTimer(item) {
    clearItemTimer(item.id);
    if (!item.progress) {
      item.progress = { pct: 15, stageText: "讀取檔案中…", state: "active", startedAt: Date.now(), elapsedSec: 0 };
    }
    const timer = setInterval(() => {
      if (item.status !== "analyzing") {
        clearItemTimer(item.id);
        return;
      }
      updateItemProgressDom(item);
    }, 1000);
    itemTimers.set(item.id, timer);
  }

  function takeSnapshot(lsKeys) {
    const uniqueKeys = Array.from(new Set(lsKeys || []));
    const lsBackup = {};
    uniqueKeys.forEach(k => {
      try {
        lsBackup[k] = { exists: localStorage.getItem(k) !== null, value: localStorage.getItem(k) };
      } catch (_) {
        lsBackup[k] = { exists: false, value: null };
      }
    });
    let dbClone = null;
    try { dbClone = window.DB ? JSON.parse(JSON.stringify(window.DB)) : null; } catch (_) { dbClone = null; }
    return { createdAt: new Date().toISOString(), lsKeys: uniqueKeys, lsBackup, dbClone };
  }

  function restoreSnapshot(snap) {
    if (!snap) return false;
    try {
      Object.entries(snap.lsBackup || {}).forEach(([k, entry]) => {
        if (entry && entry.exists && entry.value !== null) localStorage.setItem(k, entry.value);
        else localStorage.removeItem(k);
      });
      if (snap.dbClone && typeof snap.dbClone === "object") {
        window.DB = JSON.parse(JSON.stringify(snap.dbClone));
      }
      return true;
    } catch (err) {
      console.error("[SmartInbox] restoreSnapshot failed:", err);
      return false;
    }
  }

  function validateParsedJsonObject(parsed, sourceLabel) {
    if (!parsed || typeof parsed !== "object") {
      return { detectedType: "JSON_INVALID", countSummary: "JSON 根節點非物件或陣列", warnings: ["不合規：僅接受主資料庫備份或 P15 情報 JSON 結構。"], blocked: true, extracted: null };
    }
    if (!Array.isArray(parsed) && parsed.crOrders && (parsed.customers || parsed.competitors || parsed.tariffMatrix)) {
      const cnt = `客戶 ${Array.isArray(parsed.customers) ? parsed.customers.length : 0}／CR接單 ${Array.isArray(parsed.crOrders) ? parsed.crOrders.length : 0}／關稅矩陣 ${Array.isArray(parsed.tariffMatrix) ? parsed.tariffMatrix.length : 0}`;
      const warnings = ["此為主資料庫備份格式，建議確認版本與日期後再決定是否匯入。"];
      const asOf = extractAsOfDateFromText(parsed.lastUpdated || parsed.as_of || "");
      if (!asOf) warnings.push("未偵測到報告日期（as_of），請手動確認後寫入。");
      return { detectedType: "JSON_MASTER_DB", countSummary: cnt, warnings, asOf, asOfSource: asOf ? "ai" : "", dataScope: "private_local", extracted: { parsed, sourceLabel, asOf } };
    }
    const reportKeys = ["macroPolicy", "steelDynamics", "marketPrices", "customers", "tradeBarriers", "tradePolicies", "competitors", "summary", "items"];
    const hasReportKey = Array.isArray(parsed) ? parsed.length > 0 : reportKeys.some(k => Object.prototype.hasOwnProperty.call(parsed, k));
    if (hasReportKey) {
      const warnings = [];
      const asOf = !Array.isArray(parsed) ? extractAsOfDateFromText(parsed.as_of || parsed.date || parsed.assessmentDate || "") : "";
      const fnDate = !asOf ? extractAsOfDateFromText(sourceLabel || "") : "";
      const finalAsOf = asOf || fnDate;
      if (!finalAsOf) warnings.push("未偵測到報告日期（as_of），請手動確認後寫入。");
      const countText = Array.isArray(parsed) ? `陣列共 ${parsed.length} 筆` : Object.keys(parsed).slice(0, 6).join("、");
      return { detectedType: "JSON_REPORT_PACK", countSummary: `欄位／筆數：${countText}`, warnings, asOf: finalAsOf, asOfSource: asOf ? "ai" : (fnDate ? "filename" : ""), dataScope: state.defaultTarget === "B1_C2_VISIT" ? "private_local" : "public_benchmark", extracted: { parsed, sourceLabel, asOf: finalAsOf } };
    }
    return { detectedType: "JSON_INVALID", countSummary: "未符合任何 P15 JSON Schema", warnings: ["不合規 JSON：未偵測到 crOrders/customers/marketPrices/tradeBarriers 等已知欄位，已擋下寫入。"], blocked: true, extracted: null };
  }

  async function classifyExcelFile(file) {
    if (typeof XLSX === "undefined") throw new Error("SheetJS (XLSX) 尚未載入，無法解析 Excel。");
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array", cellDates: true });
    const sheets = Array.isArray(wb.SheetNames) ? wb.SheetNames : [];
    const fname = String(file.name || "");
    const fnameLow = fname.toLowerCase();
    const warnings = [];
    const hasC54Sheet = sheets.some(n => /^202\d[\.\-\/]\d{1,2}[\.\-\/]\d{1,2}/.test(n.trim()));
    const isBarrierByName = /c54|貿易障礙|壁壘|關稅|tariff|ad/i.test(fname);
    const isCountryBarrierSheet = sheets.some(n => /(美國|歐盟|英國|加拿大|巴西|墨西哥|印度|韓國|澳洲|泰國|US|EU|UK|CA|BR)/i.test(n));
    const isOrderByName = /遠國|報價接單|接單|order/i.test(fnameLow);
    const hasQ1Sheet = sheets.some(n => n.trim().toUpperCase() === "Q1");
    const sampleRows = sheets.length > 0 ? XLSX.utils.sheet_to_json(wb.Sheets[sheets[0]], { header: 1, defval: "" }).slice(0, 12) : [];
    const headerBlob = sampleRows.map(r => (Array.isArray(r) ? r.join(" ") : "")).join(" ").toLowerCase();
    const fnAsOf = extractAsOfDateFromText(fname);
    const sheetAsOf = sheets.map(n => extractAsOfDateFromText(n)).find(Boolean) || "";
    const resolvedAsOf = sheetAsOf || fnAsOf;
    const asOfSource = sheetAsOf ? "text" : (fnAsOf ? "filename" : "");

    if (hasC54Sheet || (isBarrierByName && isCountryBarrierSheet)) {
      warnings.push("唯讀保護：已鎖定不覆寫 muse_indicators.json 之 EU Cat.2 配額唯讀指標。");
      if (!resolvedAsOf) warnings.push("未偵測到報告日期（as_of），請手動確認後寫入。");
      return { detectedType: "C1_BARRIER_EXCEL", countSummary: `工作表 ${sheets.length} 張（偵測到貿易障礙格式）`, warnings, asOf: resolvedAsOf, asOfSource, dataScope: "public_benchmark", extracted: { sheetNames: sheets, totalSheets: sheets.length, asOf: resolvedAsOf } };
    }
    if (isOrderByName || hasQ1Sheet || /region|subregion|27q1|26q4|planned|confirmed/.test(headerBlob)) {
      const approxRows = Math.max(0, (XLSX.utils.sheet_to_json(wb.Sheets[sheets[0]], { header: 1, defval: "" }).length || 1) - 1);
      return { detectedType: "B2_ORDER_EXCEL", countSummary: `工作表 ${sheets.length} 張，約 ${approxRows} 列接單資料（寫入後自動過濾 PRICE/單價欄位）`, warnings, asOf: resolvedAsOf, asOfSource, dataScope: "private_local", extracted: { sheetNames: sheets, approxRows, asOf: resolvedAsOf } };
    }
    warnings.push("純本地規則無法明確判定此 Excel 屬 B-2 或 C-1，請於右側下拉選單手動指定。");
    return { detectedType: "UNKNOWN", countSummary: `工作表：${sheets.slice(0, 5).join("、")}${sheets.length > 5 ? "…" : ""}`, warnings, asOf: resolvedAsOf, asOfSource, dataScope: "private_local", extracted: { sheetNames: sheets, asOf: resolvedAsOf } };
  }

  async function classifyJsonFile(file) {
    const raw = await file.text();
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) {
      return { detectedType: "JSON_INVALID", countSummary: "JSON 解析失敗", warnings: [`格式錯誤：${e.message}`], blocked: true, extracted: null };
    }
    return validateParsedJsonObject(parsed, file.name);
  }

  async function classifyPptxFile(file) {
    if (typeof window.parsePptxBriefingFile === "function") {
      const res = await window.parsePptxBriefingFile(file);
      const warnings = [];
      const resolvedAsOf = extractAsOfDateFromText(res.assessmentDate || res.reportDate || "") || extractAsOfDateFromText(file.name);
      const asOfSource = (res.assessmentDate || res.reportDate) ? "text" : (resolvedAsOf ? "filename" : "");
      if (!resolvedAsOf) warnings.push("未偵測到報告日期（as_of），請手動確認後寫入。");
      return { detectedType: "PPTX_BRIEFING", countSummary: `投影片 ${res.slideCount || 0} 頁（報價 ${res.priceItems?.length || 0}／壁壘 ${res.barrierBullets?.length || 0}／摘要 ${res.digestBullets?.length || 0}）`, warnings, asOf: resolvedAsOf, asOfSource, dataScope: "public_benchmark", extracted: { pptxResult: res, asOf: resolvedAsOf } };
    }
    return { detectedType: "PPTX_BRIEFING", countSummary: "已偵測 .pptx 簡報（將於確認後呼叫既有解析器）", warnings: ["尚未偵測到 parsePptxBriefingFile，僅先保留預覽。"], asOf: extractAsOfDateFromText(file.name), asOfSource: extractAsOfDateFromText(file.name) ? "filename" : "", dataScope: "public_benchmark", extracted: {} };
  }

  async function callAiClassifyUnstructured(kind, name, textSnippet, imageObj, onStage) {
    const apiKey = typeof window.getLocalGeminiApiKey === "function" ? window.getLocalGeminiApiKey() : "";
    if (!apiKey) {
      return { ok: false, skipped: true, reason: "未設定 Gemini API Key（僅使用本地粗分）" };
    }
    const fetchFn = typeof window.fetchGeminiWithRetry === "function"
      ? window.fetchGeminiWithRetry
      : (url, opts) => fetch(url, opts);

    const models = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
    const prompt = [
      "你是 P15 外銷戰情平台的檔案分類助手。請判斷此內容屬於以下哪一類並回傳純 JSON：",
      "- B3_STEEL_PDF（Fastmarkets/SBB 鋼市日報、報價、產能利用率新聞）",
      "- B1_C2_VISIT（客戶拜訪／出差報告／會議紀錄／待辦事項）",
      "- B1_BIZCARD（名片或聯絡人資訊）",
      "- UNKNOWN",
      `檔案名稱：${name}`,
      "重要：請務必從檔名或內文辨識報告／評估／拜訪日期，並以 YYYY-MM-DD 格式填入結構化欄位 `as_of`（若完全無法辨識則填 \"\"）。",
      "請以台灣繁體中文填寫 summary 與 todos。",
      textSnippet ? `\n內容摘錄：\n${textSnippet.slice(0, 3500)}` : ""
    ].join("\n");

    const parts = [{ text: prompt }];
    if (imageObj && imageObj.base64) {
      parts.push({ inlineData: { mimeType: imageObj.mimeType || "image/png", data: imageObj.base64 } });
    }

    const flatSchema = {
      type: "OBJECT",
      properties: {
        type: { type: "STRING" },
        as_of: { type: "STRING" },
        asOf: { type: "STRING" },
        summary: { type: "STRING" },
        customers: { type: "ARRAY", items: { type: "STRING" } },
        todos: { type: "ARRAY", items: { type: "STRING" } }
      },
      required: ["type", "as_of", "summary"]
    };

    let lastErr = null;
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      if (typeof onStage === "function") {
        onStage(i === 0 ? 45 : 72, i === 0 ? `送交 AI 解析中（${model}）…` : `主模型忙碌，切換備援模型 ${model}…`);
      }
      try {
        const baseGenCfg = {
          responseMimeType: "application/json",
          responseSchema: flatSchema,
          maxOutputTokens: 8192
        };
        const genCfg = typeof window.sanitizeGeminiGenerationConfig === "function"
          ? window.sanitizeGeminiGenerationConfig(model, baseGenCfg)
          : baseGenCfg;
        const resp = await fetchFn(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ parts }], generationConfig: genCfg })
          },
          {
            retries: 1,
            baseDelayMs: 1500,
            timeoutMs: 25000,
            onRetry: ({ reason, attempt, maxRetries }) => {
              if (typeof onStage === "function") {
                onStage(68, `模型暫時忙碌（${reason}），重試中（${attempt}/${maxRetries}）…`);
              }
            }
          }
        );
        if (!resp.ok) {
          const err = new Error(`HTTP ${resp.status}（${model}）`);
          err.status = resp.status;
          if ([404, 429, 503].includes(resp.status) && i < models.length - 1) {
            lastErr = err;
            continue;
          }
          throw err;
        }
        const data = await resp.json();
        const cand = data?.candidates?.[0];
        const raw = (cand?.content?.parts || []).map(p => p?.text || "").join("");
        if (cand?.finishReason === "MAX_TOKENS" && !raw.trim() && i < models.length - 1) {
          lastErr = new Error(`輸出達上限且內容為空（${model}, finishReason=MAX_TOKENS）`);
          continue;
        }
        const cleaned = raw.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
        return { ok: true, data: JSON.parse(cleaned), model };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("Gemini 分類失敗");
  }

  async function extractPdfSnippet(file) {
    if (typeof pdfjsLib === "undefined") return "";
    try {
      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      const maxPages = Math.min(pdf.numPages || 1, 3);
      let out = "";
      for (let i = 1; i <= maxPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        out += content.items.map(it => it.str).join(" ") + "\n";
      }
      return out.trim();
    } catch (_) { return ""; }
  }

  async function fileToImageObj(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => {
        const dataUrl = String(e.target?.result || "");
        const parts = dataUrl.split(",");
        if (parts.length < 2) return reject(new Error("圖片讀取失敗"));
        resolve({ mimeType: file.type || "image/png", base64: parts[1], dataUrl, name: file.name || "剪貼簿圖片.png" });
      };
      reader.onerror = () => reject(new Error("圖片讀取失敗"));
      reader.readAsDataURL(file);
    });
  }

  async function analyzeItem(item) {
    item.status = "analyzing";
    item.error = "";
    item.warnings = [];
    item.blocked = false;
    item.progress = { pct: 15, stageText: "讀取檔案中…", state: "active", startedAt: Date.now(), elapsedSec: 0 };
    startItemTimer(item);
    renderModal();

    const onStage = (pct, msg) => setItemProgress(item, pct, msg, "active");

    try {
      if (item.sourceKind === "raw_json") {
        let parsed;
        try { parsed = JSON.parse(item.rawText || ""); } catch (e) {
          Object.assign(item, { detectedType: "JSON_INVALID", countSummary: "JSON 解析失敗", warnings: [`格式錯誤：${e.message}`], blocked: true, status: "blocked" });
          setItemProgress(item, 100, "JSON 格式錯誤", "error");
          return;
        }
        const blob = new Blob([item.rawText || ""], { type: "application/json" });
        item.file = new File([blob], item.name || "pasted_report.json", { type: "application/json" });
        const res = validateParsedJsonObject(parsed, item.name);
        Object.assign(item, res, { status: res.blocked ? "blocked" : "ready" });
        setItemProgress(item, 100, res.blocked ? "格式不合規已攔截" : "本地 JSON 解析完成", res.blocked ? "error" : "done");
        return;
      }

      if (item.sourceKind === "text") {
        const txt = String(item.rawText || "").trim();
        const isSteel = /fastmarkets|platts|sbb|hrc|crc|hdg|usd\/mt|eur\/mt/i.test(txt);
        const fallbackType = state.defaultTarget || (isSteel ? "B3_STEEL_PDF" : "B1_C2_VISIT");
        item.detectedType = fallbackType;
        item.dataScope = item.dataScope || getTargetMeta(fallbackType).defaultScope;
        item.countSummary = `純文字共 ${txt.length} 字`;
        const aiRes = await callAiClassifyUnstructured("text", item.name, txt, null, onStage);
        const dateRes = resolveAsOfWithFallback(item, aiRes.ok ? aiRes.data : null, item.name, txt);
        item.asOf = dateRes.asOf;
        item.asOfSource = dateRes.asOfSource;
        if (aiRes.ok && aiRes.data) {
          if (!state.defaultTarget && aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
            item.dataScope = getTargetMeta(item.detectedType).defaultScope;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (aiRes.model) item.modelUsed = aiRes.model;
          const suspects = detectSuspectedNewCustomers(aiRes.data.customers);
          if (suspects.length > 0 && item.detectedType === "B1_C2_VISIT") item.warnings.push(`疑似新客戶（未自動建立）：${suspects.join("、")}`);
          item.extracted = { ai: aiRes.data, asOf: item.asOf };
        } else {
          item.extracted = { asOf: item.asOf };
          if (aiRes.skipped) item.warnings.push(aiRes.reason);
        }
        if (!item.asOf) item.warnings.push("未偵測到報告日期（as_of），請手動確認後寫入。");
        item.status = "ready";
        setItemProgress(item, 100, `解析完成（共 ${Math.max(0, Math.floor((Date.now() - item.progress.startedAt) / 1000))}s）`, "done");
        return;
      }

      const file = item.file;
      const fname = String(file?.name || "").toLowerCase();
      if (fname.endsWith(".xlsx") || fname.endsWith(".xls")) {
        onStage(45, "解析 Excel 工作表結構中…");
        Object.assign(item, await classifyExcelFile(file), { status: "ready" });
        setItemProgress(item, 100, `Excel 解析完成（共 ${Math.max(0, Math.floor((Date.now() - item.progress.startedAt) / 1000))}s）`, "done");
        return;
      }
      if (fname.endsWith(".json")) {
        onStage(45, "檢查 JSON 結構中…");
        const res = await classifyJsonFile(file);
        Object.assign(item, res, { status: res.blocked ? "blocked" : "ready" });
        setItemProgress(item, 100, res.blocked ? "格式不合規已攔截" : "JSON 驗證完成", res.blocked ? "error" : "done");
        return;
      }
      if (fname.endsWith(".pptx")) {
        onStage(45, "拆解 PPTX 投影片中…");
        Object.assign(item, await classifyPptxFile(file), { status: "ready" });
        setItemProgress(item, 100, "PPTX 解析完成", "done");
        return;
      }
      if (file?.type?.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(fname)) {
        const imgObj = await fileToImageObj(file);
        if (!item.originalImgUrl) item.originalImgUrl = imgObj.dataUrl;
        item.previewImgUrl = imgObj.dataUrl;
        item.isImage = true;
        item.detectedType = item.detectedType && item.detectedType !== "UNKNOWN" ? item.detectedType : (state.defaultTarget || "B1_BIZCARD");
        item.dataScope = item.dataScope || getTargetMeta(item.detectedType).defaultScope;
        item.countSummary = `圖片（${fmtSize(file.size)}）${item.isAnnotated ? " [已標註／遮罩]" : ""}`;
        item.extracted = Object.assign({}, item.extracted || {}, { imgObj });
        if (item.skipInitialAi) {
          item.skipInitialAi = false;
          item.warnings.push("已擷取螢幕，請先點擊「🖍 標註／遮罩」遮蔽機密數值；套用後將以新圖片進行 AI 辨識。");
          item.status = "ready";
          setItemProgress(item, 100, "已擷取圖片，等待標註", "done");
          return;
        }
        const aiRes = await callAiClassifyUnstructured("image", file.name, "", imgObj, onStage);
        const dateRes = resolveAsOfWithFallback(item, aiRes.ok ? aiRes.data : null, file.name, "");
        item.asOf = dateRes.asOf;
        item.asOfSource = dateRes.asOfSource;
        if (aiRes.ok && aiRes.data) {
          if (aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
            item.dataScope = getTargetMeta(item.detectedType).defaultScope;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (aiRes.model) item.modelUsed = aiRes.model;
          item.extracted = { ai: aiRes.data, imgObj, asOf: item.asOf };
        } else if (aiRes.skipped) {
          item.warnings.push(aiRes.reason);
        }
        item.status = "ready";
        setItemProgress(item, 100, `圖片辨識完成（共 ${Math.max(0, Math.floor((Date.now() - item.progress.startedAt) / 1000))}s）`, "done");
        return;
      }
      if (fname.endsWith(".pdf")) {
        const isVisitByName = /拜訪|出差|會議|訪談|visit|trip|meeting|minutes/i.test(fname);
        item.detectedType = state.defaultTarget || (isVisitByName ? "B1_C2_VISIT" : "B3_STEEL_PDF");
        item.dataScope = getTargetMeta(item.detectedType).defaultScope;
        onStage(28, "讀取 PDF 文字層…");
        const snippet = await extractPdfSnippet(file);
        item.countSummary = `PDF（${fmtSize(file.size)}）`;
        const aiRes = await callAiClassifyUnstructured("pdf", file.name, snippet, null, onStage);
        const dateRes = resolveAsOfWithFallback(item, aiRes.ok ? aiRes.data : null, file.name, snippet);
        item.asOf = dateRes.asOf;
        item.asOfSource = dateRes.asOfSource;
        if (aiRes.ok && aiRes.data) {
          if (!state.defaultTarget && aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
            item.dataScope = getTargetMeta(item.detectedType).defaultScope;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (aiRes.model) item.modelUsed = aiRes.model;
          item.extracted = { ai: aiRes.data, asOf: item.asOf };
        } else {
          item.extracted = { asOf: item.asOf };
          if (aiRes.skipped) item.warnings.push(aiRes.reason);
        }
        if (!item.asOf) item.warnings.push("未偵測到報告日期（as_of），請手動確認後寫入。");
        item.status = "ready";
        setItemProgress(item, 100, `PDF 解析完成（共 ${Math.max(0, Math.floor((Date.now() - item.progress.startedAt) / 1000))}s）`, "done");
        return;
      }
      item.detectedType = "UNKNOWN";
      item.dataScope = "private_local";
      item.countSummary = `未支援的副檔名（${fmtSize(file?.size)}）`;
      item.warnings.push("未支援自動解析此副檔名，請於右側下拉選單指定或移除。");
      item.status = "ready";
      setItemProgress(item, 100, "等待人工指定類型", "done");
    } catch (err) {
      item.status = "error";
      item.error = translateHttpErrorZh(err);
      const elapsed = Math.max(0, Math.floor((Date.now() - (item.progress?.startedAt || Date.now())) / 1000));
      setItemProgress(item, item.progress?.pct || 50, `解析失敗（已耗時 ${elapsed}s）`, "error");
    } finally {
      clearItemTimer(item.id);
      renderModal();
    }
  }

  function retryItem(itemId) {
    const item = state.items.find(x => x.id === itemId);
    if (!item) return;
    analyzeItem(item);
  }

  function removeItem(itemId) {
    clearItemTimer(itemId);
    state.items = state.items.filter(x => x.id !== itemId);
    renderModal();
  }

  async function captureScreen() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
      alert("目前瀏覽器不支援螢幕擷取 API（getDisplayMedia），請改用截圖後貼上或上傳圖片。");
      return;
    }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: "always" }, audio: false });
      const video = document.createElement("video");
      video.srcObject = stream;
      await video.play();
      await new Promise(r => setTimeout(r, 180));
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("無法產生截圖檔案");
      const file = new File([blob], `螢幕擷取_${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.png`, { type: "image/png" });
      const item = {
        id: makeId(),
        sourceKind: "file",
        file,
        name: file.name,
        detectedType: state.defaultTarget || "B1_BIZCARD",
        dataScope: "private_local",
        status: "analyzing",
        skipInitialAi: true
      };
      state.items.push(item);
      await analyzeItem(item);
      openAnnotator(item.id);
    } catch (err) {
      if (err?.name !== "NotAllowedError") {
        alert("螢幕擷取失敗：" + (err?.message || err));
      }
    } finally {
      if (stream) stream.getTracks().forEach(t => t.stop());
    }
  }

  function ensureAnnotatorModal() {
    let modal = document.getElementById(ANNOTATOR_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = ANNOTATOR_MODAL_ID;
    modal.className = "fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[2200] hidden items-center justify-center p-3 md:p-6";
    modal.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs md:text-sm font-extrabold">🖍 圖片紅框標註／馬賽克遮罩（送出 AI 前先遮蔽機密單價／客戶電話）</div>
          <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button type="button" id="siAnnToolRedbox" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold">🟥 紅框標註</button>
            <button type="button" id="siAnnToolMosaic" class="px-2.5 py-1 rounded-lg bg-slate-700 text-slate-200 font-bold">🏁 馬賽克遮罩</button>
            <button type="button" id="siAnnUndoBtn" class="px-2.5 py-1 rounded-lg bg-slate-700 text-slate-100 font-bold">↩ 復原一筆</button>
            <button type="button" id="siAnnResetBtn" class="px-2.5 py-1 rounded-lg bg-slate-700 text-slate-100 font-bold">⟲ 還原原圖</button>
            <button type="button" id="siAnnCancelBtn" class="px-2.5 py-1 rounded-lg bg-white/10 text-white font-bold">取消</button>
            <button type="button" id="siAnnApplyBtn" class="px-3 py-1 rounded-lg bg-emerald-600 text-white font-extrabold">✅ 套用並重新辨識</button>
          </div>
        </div>
        <div class="p-3 bg-slate-100 overflow-auto flex-1 flex items-center justify-center">
          <canvas id="siAnnCanvas" class="max-w-full max-h-[70vh] rounded border border-slate-300 bg-white cursor-crosshair shadow"></canvas>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const canvas = modal.querySelector("#siAnnCanvas");
    const ctx = canvas.getContext("2d");

    const setTool = (tool) => {
      state.annotator.tool = tool;
      modal.querySelector("#siAnnToolRedbox").className = tool === "redbox"
        ? "px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold ring-2 ring-white/70"
        : "px-2.5 py-1 rounded-lg bg-slate-700 text-slate-200 font-bold";
      modal.querySelector("#siAnnToolMosaic").className = tool === "mosaic"
        ? "px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold ring-2 ring-white/70"
        : "px-2.5 py-1 rounded-lg bg-slate-700 text-slate-200 font-bold";
    };

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = canvas.width / rect.width;
      const sy = canvas.height / rect.height;
      return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
    };

    const drawMosaicRect = (x, y, w, h, blockSize = 14) => {
      const rx = Math.max(0, Math.floor(Math.min(x, x + w)));
      const ry = Math.max(0, Math.floor(Math.min(y, y + h)));
      const rw = Math.min(canvas.width - rx, Math.ceil(Math.abs(w)));
      const rh = Math.min(canvas.height - ry, Math.ceil(Math.abs(h)));
      if (rw < 4 || rh < 4) return;
      const imgData = ctx.getImageData(rx, ry, rw, rh);
      const data = imgData.data;
      for (let py = 0; py < rh; py += blockSize) {
        for (let px = 0; px < rw; px += blockSize) {
          let r = 0, g = 0, b = 0, cnt = 0;
          for (let dy = 0; dy < blockSize && py + dy < rh; dy++) {
            for (let dx = 0; dx < blockSize && px + dx < rw; dx++) {
              const i = ((py + dy) * rw + (px + dx)) * 4;
              r += data[i]; g += data[i + 1]; b += data[i + 2]; cnt++;
            }
          }
          r = Math.round(r / cnt); g = Math.round(g / cnt); b = Math.round(b / cnt);
          for (let dy = 0; dy < blockSize && py + dy < rh; dy++) {
            for (let dx = 0; dx < blockSize && px + dx < rw; dx++) {
              const i = ((py + dy) * rw + (px + dx)) * 4;
              data[i] = r; data[i + 1] = g; data[i + 2] = b;
            }
          }
        }
      }
      ctx.putImageData(imgData, rx, ry);
    };

    canvas.addEventListener("pointerdown", (e) => {
      const p = getPos(e);
      state.annotator.drawing = true;
      state.annotator.startX = p.x;
      state.annotator.startY = p.y;
      state.annotator.history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (state.annotator.history.length > 20) state.annotator.history.shift();
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!state.annotator.drawing) return;
      const snap = state.annotator.history[state.annotator.history.length - 1];
      if (snap) ctx.putImageData(snap, 0, 0);
      const p = getPos(e);
      const w = p.x - state.annotator.startX;
      const h = p.y - state.annotator.startY;
      if (state.annotator.tool === "redbox") {
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = Math.max(3, Math.round(canvas.width / 260));
        ctx.strokeRect(state.annotator.startX, state.annotator.startY, w, h);
      } else {
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(state.annotator.startX, state.annotator.startY, w, h);
        ctx.setLineDash([]);
      }
    });

    canvas.addEventListener("pointerup", (e) => {
      if (!state.annotator.drawing) return;
      state.annotator.drawing = false;
      const snap = state.annotator.history[state.annotator.history.length - 1];
      if (snap) ctx.putImageData(snap, 0, 0);
      const p = getPos(e);
      const w = p.x - state.annotator.startX;
      const h = p.y - state.annotator.startY;
      if (state.annotator.tool === "redbox") {
        ctx.strokeStyle = "#e11d48";
        ctx.lineWidth = Math.max(3, Math.round(canvas.width / 260));
        ctx.strokeRect(state.annotator.startX, state.annotator.startY, w, h);
      } else {
        drawMosaicRect(state.annotator.startX, state.annotator.startY, w, h, Math.max(10, Math.round(canvas.width / 80)));
      }
    });

    modal.querySelector("#siAnnToolRedbox").addEventListener("click", () => setTool("redbox"));
    modal.querySelector("#siAnnToolMosaic").addEventListener("click", () => setTool("mosaic"));
    modal.querySelector("#siAnnUndoBtn").addEventListener("click", () => {
      const last = state.annotator.history.pop();
      if (last) ctx.putImageData(last, 0, 0);
    });
    modal.querySelector("#siAnnResetBtn").addEventListener("click", () => {
      if (state.annotator.baseImage) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(state.annotator.baseImage, 0, 0, canvas.width, canvas.height);
        state.annotator.history = [];
      }
    });
    modal.querySelector("#siAnnCancelBtn").addEventListener("click", () => {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    });
    modal.querySelector("#siAnnApplyBtn").addEventListener("click", async () => {
      const item = state.items.find(x => x.id === state.annotator.itemId);
      if (!item) return;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (blob) {
        item.file = new File([blob], item.name || "annotated.png", { type: "image/png" });
        item.isAnnotated = true;
      }
      modal.classList.add("hidden");
      modal.classList.remove("flex");
      analyzeItem(item);
    });

    return modal;
  }

  function openAnnotator(itemId) {
    const item = state.items.find(x => x.id === itemId);
    if (!item || (!item.previewImgUrl && !item.originalImgUrl)) return;
    const modal = ensureAnnotatorModal();
    const canvas = modal.querySelector("#siAnnCanvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      ctx.drawImage(img, 0, 0);
      state.annotator.itemId = itemId;
      state.annotator.baseImage = img;
      state.annotator.history = [];
      modal.classList.remove("hidden");
      modal.classList.add("flex");
    };
    img.src = item.originalImgUrl || item.previewImgUrl;
  }

  async function commitSingleItem(item) {
    const type = item.detectedType;
    if (type === "IGNORE" || type === "UNKNOWN" || type === "JSON_INVALID" || item.blocked) return [];
    if (type === "B3_STEEL_PDF" && item.file && typeof window.handleFastmarketsPdfUpload === "function") {
      await window.handleFastmarketsPdfUpload({ target: { files: [item.file], value: "" } });
      return ["B-3"];
    }
    if (type === "C1_BARRIER_EXCEL" && item.file && typeof window.processC1TradeExcelFiles === "function") {
      await window.processC1TradeExcelFiles([item.file]);
      return ["C-1"];
    }
    if (type === "B2_ORDER_EXCEL" && item.file && typeof window.processB2OrdersExcelFile === "function") {
      await window.processB2OrdersExcelFile(item.file);
      return ["B-2", "C-1", "B-5"];
    }
    if (type === "B1_BIZCARD" && item.file && typeof window.processBizCardImages === "function") {
      await window.processBizCardImages([item.file]);
      return ["B-1"];
    }
    if (type === "PPTX_BRIEFING" && item.extracted?.pptxResult && typeof window.applyPptxBriefingResult === "function") {
      window.applyPptxBriefingResult(item.extracted.pptxResult, item.name);
      return ["B-3", "C-1"];
    }
    if ((type === "JSON_REPORT_PACK" || type === "JSON_MASTER_DB") && item.file && typeof window.processReportJsonFiles === "function") {
      await window.processReportJsonFiles([item.file]);
      return type === "JSON_MASTER_DB" ? ["ALL"] : ["B-1", "B-3", "C-1"];
    }
    if (type === "B1_C2_VISIT") {
      const nowIso = new Date().toISOString().slice(0, 10);
      const todos = Array.isArray(item.extracted?.ai?.todos) ? item.extracted.ai.todos : [];
      const summary = item.extracted?.ai?.summary || (item.rawText || item.name).slice(0, 160);
      if (window.DB && typeof window.DB === "object") {
        if (!Array.isArray(window.DB.inboxVisitNotes)) window.DB.inboxVisitNotes = [];
        window.DB.inboxVisitNotes.unshift({
          id: makeId(),
          date: item.asOf || item.extracted?.asOf || nowIso,
          source: item.name,
          dataScope: item.dataScope || "private_local",
          summary,
          todos,
          suspectedNewCustomers: detectSuspectedNewCustomers(item.extracted?.ai?.customers)
        });
      }
      if (typeof window.saveDraftToLocal === "function") window.saveDraftToLocal();
      return ["B-1", "C-2"];
    }
    return [];
  }

  async function commitAllReady() {
    if (state.isCommitting) return;
    const readyItems = state.items.filter(it => it.status === "ready" && !it.blocked && !it.error && !["IGNORE", "UNKNOWN", "JSON_INVALID"].includes(it.detectedType));
    if (readyItems.length === 0) {
      alert("目前沒有可寫入的項目（失敗或已攔截的項目不會被寫入）。請先重試解析或修正分類。");
      return;
    }
    const missingDateItems = readyItems.filter(it => !it.asOf && !["B1_BIZCARD", "B2_ORDER_EXCEL"].includes(it.detectedType));
    if (missingDateItems.length > 0) {
      const ok = confirm(`⚠️ 以下項目尚未填寫報告日期（as_of）：\n- ${missingDateItems.map(i => i.name).join("\n- ")}\n\n確定要繼續寫入嗎？（建議先按取消並補填日期）`);
      if (!ok) return;
    }

    const touchedLsKeys = Array.from(new Set(readyItems.flatMap(it => (getTargetMeta(it.detectedType).lsKeys || []))));
    const snap = takeSnapshot(touchedLsKeys);
    state.isCommitting = true;
    const statusEl = document.getElementById("smartInboxFooterStatus");
    if (statusEl) statusEl.textContent = "⏳ 正在建立快照並安全寫入中...";
    const refreshedTargets = new Set();
    const committedDetails = [];
    try {
      for (const item of readyItems) {
        const tgts = await commitSingleItem(item);
        tgts.forEach(t => refreshedTargets.add(t));
        const meta = getTargetMeta(item.detectedType);
        committedDetails.push({
          title: item.name,
          asOf: item.asOf || "未指定",
          tabs: meta.tabs || [],
          primaryTab: (meta.tabs && meta.tabs[0]) || ""
        });
      }
      state.undoSnapshot = snap;
      state.lastCommitSummary = { count: committedDetails.length, items: committedDetails, committedAt: new Date().toLocaleTimeString("zh-TW", { hour12: false }) };
      state.items = state.items.filter(it => !readyItems.includes(it));
      refreshDownstream(Array.from(refreshedTargets));
      if (statusEl) statusEl.textContent = `✅ 已安全寫入 ${committedDetails.length} 筆（可點擊上方「↩ 復原剛才匯入」退回快照）。`;
    } catch (err) {
      restoreSnapshot(snap);
      refreshDownstream(["ALL"]);
      const msg = `❌ 寫入失敗（${err?.message || err}），已整批回滾至寫入前狀態！`;
      if (statusEl) statusEl.textContent = msg;
      alert(msg);
    } finally {
      state.isCommitting = false;
      renderModal();
    }
  }

  function undoLastCommit() {
    if (!state.undoSnapshot) return;
    if (restoreSnapshot(state.undoSnapshot)) {
      state.undoSnapshot = null;
      state.lastCommitSummary = null;
      refreshDownstream(["ALL"]);
      renderModal();
    }
  }

  function hideDropOverlay() {
    state.dragDepth = 0;
    if (state.dragWatchdogTimer) {
      clearTimeout(state.dragWatchdogTimer);
      state.dragWatchdogTimer = null;
    }
    const ov = document.getElementById(DROP_OVERLAY_ID);
    if (ov) {
      ov.classList.add("hidden");
      ov.classList.remove("flex");
    }
  }
  window.hideSmartInboxDragOverlay = hideDropOverlay;

  function scheduleDragWatchdog() {
    if (state.dragWatchdogTimer) clearTimeout(state.dragWatchdogTimer);
    state.dragWatchdogTimer = setTimeout(() => {
      hideDropOverlay();
    }, 650);
  }

  function isInsideSubmoduleDropZone(target) {
    if (!target || typeof target.closest !== "function") return false;
    return Boolean(target.closest(SUBMODULE_DROPZONE_SELECTORS));
  }

  function ensureDropOverlay() {
    let ov = document.getElementById(DROP_OVERLAY_ID);
    if (ov) return ov;
    ov = document.createElement("div");
    ov.id = DROP_OVERLAY_ID;
    ov.className = "fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[2100] hidden items-center justify-center p-6 pointer-events-none";
    ov.innerHTML = `<div class="border-4 border-dashed border-amber-400 bg-blue-950/90 rounded-3xl max-w-xl w-full p-10 text-center text-white shadow-2xl space-y-3 pointer-events-none"><div class="text-5xl pointer-events-none">⚡📥</div><div class="text-xl font-extrabold tracking-wide text-amber-300 pointer-events-none">放開即可自動辨識分類（先預覽、不直接寫入）</div><div class="text-xs text-slate-300 pointer-events-none">若要解除遮罩，請按 Esc 鍵</div></div>`;
    ov.addEventListener("click", hideDropOverlay);
    document.body.appendChild(ov);
    return ov;
  }

  function ensureModal() {
    let modal = document.getElementById(SMART_INBOX_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = SMART_INBOX_MODAL_ID;
    modal.className = "fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[2050] hidden items-center justify-center p-3 md:p-6";
    modal.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 bg-blue-950 text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm md:text-base font-extrabold">⚡ 萬能投遞箱（先預覽分類、確認才寫入）</h3>
            <div id="smartInboxDefaultHint" class="hidden text-[10px] text-amber-300 font-bold mt-0.5"></div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" id="smartInboxCaptureBtn" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold">📸 擷取螢幕</button>
            <button type="button" id="smartInboxUndoBtn" class="hidden px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold">↩ 復原剛才匯入</button>
            <button type="button" id="smartInboxCloseBtn" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold">✕ 關閉</button>
          </div>
        </div>
        <div class="p-4 overflow-y-auto flex-1 space-y-3 bg-slate-50/70">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label id="smartInboxDropZone" class="border-2 border-dashed border-blue-300 hover:border-blue-500 bg-white rounded-xl p-4 text-center cursor-pointer flex flex-col items-center justify-center gap-1.5 transition">
              <input id="smartInboxFileInput" type="file" multiple accept=".pdf,.xlsx,.xls,.pptx,.json,image/*" class="hidden" />
              <div class="text-2xl">📂</div>
              <div class="text-xs font-extrabold text-blue-950">點選或拖曳檔案至此（可多檔）</div>
              <div class="text-[10px] text-slate-500">支援 .json 本地直吃（不打 API）、.xlsx、.pdf、.pptx、名片／截圖</div>
            </label>
            <div class="bg-white border border-slate-200 rounded-xl p-3 flex flex-col gap-2">
              <textarea id="smartInboxTextInput" rows="4" placeholder="或直接貼上拜訪紀錄、會議紀要、日報文字..." class="w-full flex-1 text-xs border border-slate-300 rounded-lg p-2"></textarea>
              <div class="flex justify-end">
                <button type="button" id="smartInboxAddTextBtn" class="px-3 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-[11px] font-bold">➕ 加入文字待預覽</button>
              </div>
            </div>
          </div>
          <div id="smartInboxCommitSummaryWrap"></div>
          <div id="smartInboxItemsWrap" class="space-y-2.5"></div>
          <details class="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs">
            <summary class="cursor-pointer font-bold text-slate-600 select-none">🧰 備用區：舊版手動貼上 JSON 情報包（本機直吃、不呼叫 AI）</summary>
            <div class="mt-2.5 space-y-2">
              <textarea id="smartInboxRawJsonInput" rows="4" placeholder='貼上合法 JSON（如 {"macroPolicy":[...]} 或 P15_Master_DB.json 結構）...' class="w-full text-[11px] font-mono border border-slate-300 rounded-lg p-2 bg-slate-50"></textarea>
              <div class="flex justify-end">
                <button type="button" id="smartInboxAddRawJsonBtn" class="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold">📥 加入 JSON 預覽</button>
              </div>
            </div>
          </details>
        </div>
        <div class="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div id="smartInboxFooterStatus" class="text-[11px] font-semibold text-slate-600">未按確認前絕不改動資料。</div>
          <div class="flex items-center gap-2">
            <button type="button" id="smartInboxClearBtn" class="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50">清空佇列</button>
            <button type="button" id="smartInboxCommitBtn" class="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-sm disabled:opacity-45 disabled:cursor-not-allowed">✅ 確認寫入</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector("#smartInboxCloseBtn")?.addEventListener("click", closeInbox);
    modal.querySelector("#smartInboxCaptureBtn")?.addEventListener("click", captureScreen);
    modal.querySelector("#smartInboxUndoBtn")?.addEventListener("click", undoLastCommit);
    modal.querySelector("#smartInboxCommitBtn")?.addEventListener("click", commitAllReady);
    modal.querySelector("#smartInboxClearBtn")?.addEventListener("click", () => {
      state.items.forEach(it => clearItemTimer(it.id));
      state.items = [];
      state.lastCommitSummary = null;
      renderModal();
    });
    modal.querySelector("#smartInboxFileInput")?.addEventListener("change", (e) => {
      const files = Array.from(e.target?.files || []);
      if (files.length > 0) addFiles(files);
      if (e.target) e.target.value = "";
    });
    const dz = modal.querySelector("#smartInboxDropZone");
    if (dz) {
      dz.addEventListener("dragover", (e) => { e.preventDefault(); e.stopPropagation(); dz.classList.add("border-blue-600", "bg-blue-50"); });
      dz.addEventListener("dragleave", (e) => { e.preventDefault(); e.stopPropagation(); dz.classList.remove("border-blue-600", "bg-blue-50"); });
      dz.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        hideDropOverlay();
        dz.classList.remove("border-blue-600", "bg-blue-50");
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length > 0) addFiles(files);
      });
    }
    modal.querySelector("#smartInboxAddTextBtn")?.addEventListener("click", () => {
      const ta = modal.querySelector("#smartInboxTextInput");
      const txt = String(ta?.value || "").trim();
      if (!txt) return;
      addTextItem(txt);
      if (ta) ta.value = "";
    });
    modal.querySelector("#smartInboxAddRawJsonBtn")?.addEventListener("click", () => {
      const ta = modal.querySelector("#smartInboxRawJsonInput");
      const txt = String(ta?.value || "").trim();
      if (!txt) return;
      addRawJsonItem(txt);
      if (ta) ta.value = "";
    });
    return modal;
  }

  function renderCommitSummaryCard(modal) {
    const sumWrap = modal.querySelector("#smartInboxCommitSummaryWrap");
    if (!sumWrap) return;
    const cs = state.lastCommitSummary;
    if (!cs || !Array.isArray(cs.items) || cs.items.length === 0) {
      sumWrap.innerHTML = "";
      return;
    }
    sumWrap.innerHTML = `
      <div class="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-emerald-950 space-y-2 shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-extrabold">✅ 已完成寫入 ${cs.count} 筆（${esc(cs.committedAt)}）</div>
          <button type="button" id="siDismissSummaryBtn" class="text-[11px] font-bold text-emerald-800 hover:underline">收合提示 ✕</button>
        </div>
        <div class="space-y-1.5">
          ${cs.items.map(it => {
            const tabLabel = it.tabs.length ? it.tabs.join(" / ") : "—";
            const viewKey = TAB_TO_VIEW[it.primaryTab] || "";
            return `
              <div class="flex flex-wrap items-center justify-between gap-2 bg-white/90 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-[11px]">
                <div class="space-y-0.5">
                  <div><b>目標分頁：</b>${esc(tabLabel)}｜<b>報告日期（as_of）：</b><span class="font-mono">${esc(it.asOf)}</span></div>
                  <div class="text-slate-600 truncate max-w-[420px]"><b>標題／檔名：</b>${esc(it.title)}</div>
                </div>
                ${viewKey ? `<button type="button" class="si-jump-tab-btn px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold whitespace-nowrap" data-view="${esc(viewKey)}">前往 ${esc(it.primaryTab)} 查看 →</button>` : ""}
              </div>`;
          }).join("")}
        </div>
      </div>`;
    sumWrap.querySelector("#siDismissSummaryBtn")?.addEventListener("click", () => {
      state.lastCommitSummary = null;
      renderCommitSummaryCard(modal);
    });
    sumWrap.querySelectorAll(".si-jump-tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const view = btn.dataset.view;
        closeInbox();
        if (view && typeof window.switchView === "function") window.switchView(view);
      });
    });
  }

  function renderModal() {
    const modal = ensureModal();
    modal.querySelector("#smartInboxUndoBtn")?.classList.toggle("hidden", !state.undoSnapshot);
    const hint = modal.querySelector("#smartInboxDefaultHint");
    if (hint) {
      if (state.defaultTarget) {
        const meta = getTargetMeta(state.defaultTarget);
        hint.textContent = `目前預設歸戶：${meta.label}`;
        hint.classList.remove("hidden");
      } else {
        hint.classList.add("hidden");
      }
    }

    renderCommitSummaryCard(modal);

    const readyCount = state.items.filter(it => it.status === "ready" && !it.blocked && !it.error && !["IGNORE", "UNKNOWN", "JSON_INVALID"].includes(it.detectedType)).length;
    const commitBtn = modal.querySelector("#smartInboxCommitBtn");
    if (commitBtn) {
      commitBtn.disabled = state.isCommitting || readyCount === 0;
      commitBtn.textContent = readyCount > 0 ? `✅ 確認寫入（${readyCount} 筆）` : "✅ 確認寫入";
    }

    const wrap = modal.querySelector("#smartInboxItemsWrap");
    if (!wrap) return;
    if (state.items.length === 0) {
      wrap.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-xl border border-dashed">目前暫存預覽區為空</div>`;
      return;
    }
    wrap.innerHTML = state.items.map(item => {
      const meta = getTargetMeta(item.detectedType);
      const scope = item.dataScope || meta.defaultScope || "private_local";
      const isPub = scope === "public_benchmark";
      const optsHtml = TARGET_OPTIONS.map(opt => `<option value="${opt.id}" ${opt.id === item.detectedType ? "selected" : ""}>${esc(opt.label)}</option>`).join("");
      const warningsHtml = Array.isArray(item.warnings) && item.warnings.length > 0
        ? `<div class="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-[11px] text-amber-950 space-y-0.5">${item.warnings.map(w => `<div>⚠️ ${esc(w)}</div>`).join("")}</div>`
        : "";
      const errorHtml = item.error
        ? `<div class="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-300 text-[11px] text-rose-900 font-semibold">❌ 解析失敗：${esc(item.error)}（此筆將不會被寫入，可點右上「🔄 重試」）</div>`
        : "";
      const prog = item.progress || { pct: item.status === "ready" ? 100 : (item.status === "error" ? 60 : 15), stageText: item.status === "ready" ? "完成" : "處理中…", state: item.status === "error" ? "error" : (item.status === "ready" ? "done" : "active"), elapsedSec: 0 };
      const barColor = prog.state === "error" ? "bg-rose-600" : (prog.state === "done" ? "bg-emerald-600" : "bg-blue-600");
      const progLabel = prog.state === "active" ? `${prog.stageText}（已耗時 ${prog.elapsedSec || 0}s）` : prog.stageText;
      const progressHtml = `
        <div class="space-y-1">
          <div class="flex items-center justify-between text-[10px] font-semibold ${prog.state === "error" ? "text-rose-700" : (prog.state === "done" ? "text-emerald-700" : "text-blue-800")}">
            <span id="si-prog-lbl-${esc(item.id)}">${esc(progLabel)}</span>
            <span id="si-prog-pct-${esc(item.id)}" class="font-mono">${Math.round(prog.pct || 0)}%</span>
          </div>
          <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div id="si-prog-bar-${esc(item.id)}" class="h-full rounded-full transition-all duration-300 ${barColor}" style="width:${Math.max(0, Math.min(100, Math.round(prog.pct || 0)))}%"></div>
          </div>
        </div>`;

      const asOfNote = item.asOfSource === "filename"
        ? `<span class="text-[10px] font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">日期來源：檔名推測，請確認</span>`
        : (item.asOfSource === "manual" ? `<span class="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">已手動確認</span>` : "");

      const asOfRowHtml = item.status !== "analyzing"
        ? `<div class="flex flex-wrap items-center gap-2 text-[11px]">
            <label class="font-bold text-slate-700">報告日期（as_of）：</label>
            <input type="date" class="smart-inbox-asof-input border border-slate-300 rounded px-1.5 py-0.5 text-[11px] font-mono bg-white" data-item-id="${esc(item.id)}" value="${esc(item.asOf || "")}" />
            ${asOfNote}
          </div>`
        : "";

      const thumbHtml = item.previewImgUrl
        ? `<div class="flex items-center gap-2">
            <img src="${esc(item.previewImgUrl)}" alt="預覽圖" class="w-16 h-12 object-cover rounded border border-slate-300 bg-slate-100 shrink-0" />
            <button type="button" class="smart-inbox-annotate-btn px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-[11px] font-bold" data-item-id="${esc(item.id)}">🖍 紅框／馬賽克遮罩</button>
          </div>`
        : "";

      return `
        <div class="rounded-xl border ${item.error || item.blocked ? "border-rose-300 bg-rose-50/20" : "border-slate-200 bg-white"} p-3.5 shadow-sm space-y-2">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-xs font-extrabold text-slate-900 truncate max-w-[300px]">${esc(item.name)}</span>
                <button type="button" class="smart-inbox-scope-btn px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${isPub ? "bg-sky-50 border-sky-300 text-sky-900" : "bg-slate-800 border-slate-900 text-amber-300"}" data-item-id="${esc(item.id)}" title="點擊切換「公開基準 / 本機私有」">
                  ${isPub ? "🌐 公開基準" : "🔒 本機私有"}
                </button>
                ${item.modelUsed ? `<span class="text-[10px] font-mono text-slate-400">${esc(item.modelUsed)}</span>` : ""}
              </div>
              <div class="text-[11px] text-slate-600">${esc(item.countSummary || "")}</div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              <select class="smart-inbox-type-sel text-[11px] font-bold border border-slate-300 rounded-lg px-2 py-1 bg-white" data-item-id="${esc(item.id)}">${optsHtml}</select>
              <button type="button" class="smart-inbox-retry-btn px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-bold" data-item-id="${esc(item.id)}" title="單筆重試解析">🔄 重試</button>
              <button type="button" class="smart-inbox-remove-btn px-2 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-700 text-[11px] font-bold" data-item-id="${esc(item.id)}" title="移除此筆">✕</button>
            </div>
          </div>
          ${progressHtml}
          ${asOfRowHtml}
          ${thumbHtml}
          ${warningsHtml}
          ${errorHtml}
          <div class="text-[10px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>異動分頁：<b>${esc(meta.tabs.join(" / ") || "不異動")}</b></span>
            <span>${isPub ? "可納入公開基準發布（發布前自動排除私密欄位）" : "僅存於本機 localStorage / P15_Master_DB.json"}</span>
          </div>
        </div>`;
    }).join("");

    wrap.querySelectorAll(".smart-inbox-type-sel").forEach(sel => {
      sel.addEventListener("change", (e) => {
        const it = state.items.find(x => x.id === e.target.dataset.itemId);
        if (it) {
          it.detectedType = e.target.value;
          it.blocked = it.detectedType === "JSON_INVALID";
          it.dataScope = getTargetMeta(it.detectedType).defaultScope;
          renderModal();
        }
      });
    });
    wrap.querySelectorAll(".smart-inbox-asof-input").forEach(inp => {
      inp.addEventListener("change", (e) => {
        const it = state.items.find(x => x.id === e.target.dataset.itemId);
        if (it) {
          it.asOf = e.target.value || "";
          it.asOfSource = it.asOf ? "manual" : "";
          if (it.extracted) it.extracted.asOf = it.asOf;
          if (it.asOf && Array.isArray(it.warnings)) {
            it.warnings = it.warnings.filter(w => !w.includes("未偵測到報告日期"));
          }
          renderModal();
        }
      });
    });
    wrap.querySelectorAll(".smart-inbox-scope-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const it = state.items.find(x => x.id === e.currentTarget.dataset.itemId);
        if (it) {
          const cur = it.dataScope || getTargetMeta(it.detectedType).defaultScope;
          it.dataScope = cur === "public_benchmark" ? "private_local" : "public_benchmark";
          renderModal();
        }
      });
    });
    wrap.querySelectorAll(".smart-inbox-annotate-btn").forEach(btn => {
      btn.addEventListener("click", (e) => openAnnotator(e.currentTarget.dataset.itemId));
    });
    wrap.querySelectorAll(".smart-inbox-retry-btn").forEach(btn => {
      btn.addEventListener("click", (e) => retryItem(e.currentTarget.dataset.itemId));
    });
    wrap.querySelectorAll(".smart-inbox-remove-btn").forEach(btn => {
      btn.addEventListener("click", (e) => removeItem(e.currentTarget.dataset.itemId));
    });
  }

  function openInbox(options) {
    hideDropOverlay();
    state.defaultTarget = options && options.defaultTarget ? options.defaultTarget : null;
    const modal = ensureModal();
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    renderModal();
  }
  function closeInbox() {
    const modal = document.getElementById(SMART_INBOX_MODAL_ID);
    if (modal) { modal.classList.add("hidden"); modal.classList.remove("flex"); }
  }
  function addFiles(files) {
    openInbox(state.defaultTarget ? { defaultTarget: state.defaultTarget } : undefined);
    Array.from(files || []).forEach(file => {
      const item = { id: makeId(), sourceKind: "file", file, name: file.name || "未命名檔案", detectedType: state.defaultTarget || "UNKNOWN", status: "analyzing" };
      state.items.push(item);
      analyzeItem(item);
    });
    renderModal();
  }
  function addTextItem(text) {
    openInbox(state.defaultTarget ? { defaultTarget: state.defaultTarget } : undefined);
    const item = { id: makeId(), sourceKind: "text", rawText: text, name: `文字：${String(text).slice(0, 30)}`, detectedType: state.defaultTarget || "B1_C2_VISIT", status: "analyzing" };
    state.items.push(item);
    renderModal();
    analyzeItem(item);
  }
  function addRawJsonItem(rawText) {
    openInbox(state.defaultTarget ? { defaultTarget: state.defaultTarget } : undefined);
    const item = { id: makeId(), sourceKind: "raw_json", rawText, name: `手動貼上 JSON（${fmtSize(rawText.length)}）`, detectedType: "JSON_REPORT_PACK", status: "analyzing" };
    state.items.push(item);
    renderModal();
    analyzeItem(item);
  }

  function bindGlobalDragListeners() {
    const ov = ensureDropOverlay();

    // 捕獲階段保險：無論哪個子模組攔截並 stopPropagation()，放開滑鼠或結束拖曳一律強制歸零並隱藏遮罩
    window.addEventListener("drop", () => {
      hideDropOverlay();
    }, true);
    window.addEventListener("dragend", () => {
      hideDropOverlay();
    }, true);

    // 強制退出保險：Esc 鍵、視窗失焦、切換分頁
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        hideDropOverlay();
      }
    });
    window.addEventListener("blur", hideDropOverlay);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) hideDropOverlay();
    });

    window.addEventListener("dragenter", (e) => {
      if (!Array.from(e?.dataTransfer?.types || []).includes("Files")) return;
      if (isInsideSubmoduleDropZone(e.target)) {
        hideDropOverlay();
        return;
      }
      state.dragDepth++;
      ov.classList.remove("hidden");
      ov.classList.add("flex");
      scheduleDragWatchdog();
    });

    window.addEventListener("dragover", (e) => {
      if (!Array.from(e?.dataTransfer?.types || []).includes("Files")) return;
      e.preventDefault();
      if (isInsideSubmoduleDropZone(e.target)) {
        hideDropOverlay();
        return;
      }
      scheduleDragWatchdog();
    });

    window.addEventListener("dragleave", () => {
      state.dragDepth = Math.max(0, state.dragDepth - 1);
      if (state.dragDepth === 0) {
        hideDropOverlay();
      }
    });

    window.addEventListener("drop", (e) => {
      if (isInsideSubmoduleDropZone(e.target)) {
        hideDropOverlay();
        return;
      }
      e.preventDefault();
      hideDropOverlay();
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length > 0) addFiles(files);
    });
  }

  window.P15SmartInbox = {
    open: openInbox,
    close: closeInbox,
    hideDragOverlay: hideDropOverlay,
    addFiles,
    addTextItem,
    addRawJsonItem,
    captureScreen,
    openAnnotator,
    retryItem,
    commitAllReady,
    undoLastCommit,
    refreshDownstream,
    getState: () => state
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindGlobalDragListeners);
  else bindGlobalDragListeners();
})();
