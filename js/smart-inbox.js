/*!
 * P15 單一智慧收件夾「萬能投遞箱」獨立模組 (V6.53-A updated)
 * - Gemini 模型統一為 gemini-3.8-flash（備援 gemini-3.5-flash-lite），3.x/lite 不帶採樣參數
 * - 完整保留兩階段暫存預覽、交易式回滾、Canvas 紅框標註／馬賽克遮罩、擷取螢幕、單筆重試、警示欄
 * - 新增「公開基準 / 本機私有」雙軌標籤、defaultTarget 預設歸戶、底部折疊手動貼上 JSON 備用區
 */
(function () {
  "use strict";

  const SMART_INBOX_MODAL_ID = "smartInboxModal";
  const DROP_OVERLAY_ID = "smartInboxDropOverlay";
  const ANNOTATOR_MODAL_ID = "smartInboxAnnotatorModal";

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
    isCommitting: false,
    dragDepth: 0,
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

  function extractAsOfDateFromText(text) {
    const m = String(text || "").match(/\b(202\d[-/.]\d{1,2}[-/.]\d{1,2})\b/);
    return m ? m[1].replace(/[/.]/g, "-") : "";
  }

  function fmtSize(bytes) {
    const n = Number(bytes || 0);
    if (!n) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1048576).toFixed(2)} MB`;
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
      if (!parsed.lastUpdated) warnings.push("缺少 lastUpdated / as_of 基準日期。");
      return { detectedType: "JSON_MASTER_DB", countSummary: cnt, warnings, dataScope: "private_local", extracted: { parsed, sourceLabel } };
    }
    const reportKeys = ["macroPolicy", "steelDynamics", "marketPrices", "customers", "tradeBarriers", "tradePolicies", "competitors", "summary", "items"];
    const hasReportKey = Array.isArray(parsed) ? parsed.length > 0 : reportKeys.some(k => Object.prototype.hasOwnProperty.call(parsed, k));
    if (hasReportKey) {
      const warnings = [];
      if (!Array.isArray(parsed) && !parsed.date && !parsed.as_of && !parsed.assessmentDate) warnings.push("缺少 as_of / date 評估日期，寫入時請留意時效性。");
      const countText = Array.isArray(parsed) ? `陣列共 ${parsed.length} 筆` : Object.keys(parsed).slice(0, 6).join("、");
      return { detectedType: "JSON_REPORT_PACK", countSummary: `欄位／筆數：${countText}`, warnings, dataScope: state.defaultTarget === "B1_C2_VISIT" ? "private_local" : "public_benchmark", extracted: { parsed, sourceLabel } };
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

    if (hasC54Sheet || (isBarrierByName && isCountryBarrierSheet)) {
      warnings.push("唯讀保護：已鎖定不覆寫 muse_indicators.json 之 EU Cat.2 配額唯讀指標。");
      if (!hasC54Sheet) warnings.push("未偵測到 YYYY.MM.DD 日期工作表，請確認 as_of 基準日。");
      return { detectedType: "C1_BARRIER_EXCEL", countSummary: `工作表 ${sheets.length} 張（偵測到貿易障礙格式）`, warnings, dataScope: "public_benchmark", extracted: { sheetNames: sheets, totalSheets: sheets.length } };
    }
    if (isOrderByName || hasQ1Sheet || /region|subregion|27q1|26q4|planned|confirmed/.test(headerBlob)) {
      const approxRows = Math.max(0, (XLSX.utils.sheet_to_json(wb.Sheets[sheets[0]], { header: 1, defval: "" }).length || 1) - 1);
      return { detectedType: "B2_ORDER_EXCEL", countSummary: `工作表 ${sheets.length} 張，約 ${approxRows} 列接單資料（寫入後自動過濾 PRICE/單價欄位）`, warnings, dataScope: "private_local", extracted: { sheetNames: sheets, approxRows } };
    }
    warnings.push("純本地規則無法明確判定此 Excel 屬 B-2 或 C-1，請於右側下拉選單手動指定。");
    return { detectedType: "UNKNOWN", countSummary: `工作表：${sheets.slice(0, 5).join("、")}${sheets.length > 5 ? "…" : ""}`, warnings, dataScope: "private_local", extracted: { sheetNames: sheets } };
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
      if (!res.assessmentDate && !extractAsOfDateFromText(file.name)) warnings.push("未偵測到明確 as_of 簡報日期，請核對後再寫入。");
      return { detectedType: "PPTX_BRIEFING", countSummary: `投影片 ${res.slideCount || 0} 頁（報價 ${res.priceItems?.length || 0}／壁壘 ${res.barrierBullets?.length || 0}／摘要 ${res.digestBullets?.length || 0}）`, warnings, dataScope: "public_benchmark", extracted: { pptxResult: res } };
    }
    return { detectedType: "PPTX_BRIEFING", countSummary: "已偵測 .pptx 簡報（將於確認後呼叫既有解析器）", warnings: ["尚未偵測到 parsePptxBriefingFile，僅先保留預覽。"], dataScope: "public_benchmark", extracted: {} };
  }

  async function callAiClassifyUnstructured(kind, name, textSnippet, imageObj) {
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
        asOf: { type: "STRING" },
        summary: { type: "STRING" },
        customers: { type: "ARRAY", items: { type: "STRING" } },
        todos: { type: "ARRAY", items: { type: "STRING" } }
      },
      required: ["type", "summary"]
    };

    let lastErr = null;
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      try {
        // 3.x / lite 模型一律不帶 temperature / topK / topP / penalty 採樣參數；maxOutputTokens 下限 8192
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
          { retries: 1, baseDelayMs: 1500, timeoutMs: 25000 }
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
    renderModal();
    try {
      if (item.sourceKind === "raw_json") {
        let parsed;
        try { parsed = JSON.parse(item.rawText || ""); } catch (e) {
          Object.assign(item, { detectedType: "JSON_INVALID", countSummary: "JSON 解析失敗", warnings: [`格式錯誤：${e.message}`], blocked: true, status: "blocked" });
          return;
        }
        const blob = new Blob([item.rawText || ""], { type: "application/json" });
        item.file = new File([blob], item.name || "pasted_report.json", { type: "application/json" });
        const res = validateParsedJsonObject(parsed, item.name);
        Object.assign(item, res, { status: res.blocked ? "blocked" : "ready" });
        return;
      }

      if (item.sourceKind === "text") {
        const txt = String(item.rawText || "").trim();
        const isSteel = /fastmarkets|platts|sbb|hrc|crc|hdg|usd\/mt|eur\/mt/i.test(txt);
        const fallbackType = state.defaultTarget || (isSteel ? "B3_STEEL_PDF" : "B1_C2_VISIT");
        item.detectedType = fallbackType;
        item.dataScope = item.dataScope || getTargetMeta(fallbackType).defaultScope;
        const asOf = extractAsOfDateFromText(txt);
        if (!asOf) item.warnings.push("未偵測到 as_of 評估／拜訪日期。");
        item.countSummary = `純文字共 ${txt.length} 字`;
        const aiRes = await callAiClassifyUnstructured("text", item.name, txt, null);
        if (aiRes.ok && aiRes.data) {
          if (!state.defaultTarget && aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
            item.dataScope = getTargetMeta(item.detectedType).defaultScope;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (aiRes.model) item.modelUsed = aiRes.model;
          const suspects = detectSuspectedNewCustomers(aiRes.data.customers);
          if (suspects.length > 0 && item.detectedType === "B1_C2_VISIT") item.warnings.push(`疑似新客戶（未自動建立）：${suspects.join("、")}`);
          item.extracted = { ai: aiRes.data, asOf: aiRes.data.asOf || asOf };
        } else {
          item.extracted = { asOf };
          if (aiRes.skipped) item.warnings.push(aiRes.reason);
        }
        item.status = "ready";
        return;
      }

      const file = item.file;
      const fname = String(file?.name || "").toLowerCase();
      if (fname.endsWith(".xlsx") || fname.endsWith(".xls")) { Object.assign(item, await classifyExcelFile(file), { status: "ready" }); return; }
      if (fname.endsWith(".json")) { const res = await classifyJsonFile(file); Object.assign(item, res, { status: res.blocked ? "blocked" : "ready" }); return; }
      if (fname.endsWith(".pptx")) { Object.assign(item, await classifyPptxFile(file), { status: "ready" }); return; }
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
          return;
        }
        const aiRes = await callAiClassifyUnstructured("image", file.name, "", imgObj);
        if (aiRes.ok && aiRes.data) {
          if (aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
            item.dataScope = getTargetMeta(item.detectedType).defaultScope;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (aiRes.model) item.modelUsed = aiRes.model;
          item.extracted = { ai: aiRes.data, imgObj };
        } else if (aiRes.skipped) {
          item.warnings.push(aiRes.reason);
        }
        item.status = "ready";
        return;
      }
      if (fname.endsWith(".pdf")) {
        const isVisitByName = /拜訪|出差|會議|訪談|visit|trip|meeting|minutes/i.test(fname);
        item.detectedType = state.defaultTarget || (isVisitByName ? "B1_C2_VISIT" : "B3_STEEL_PDF");
        item.dataScope = getTargetMeta(item.detectedType).defaultScope;
        const snippet = await extractPdfSnippet(file);
        const asOf = extractAsOfDateFromText(file.name) || extractAsOfDateFromText(snippet);
        if (!asOf) item.warnings.push("未偵測到 as_of 評估／拜訪日期。");
        item.countSummary = `PDF（${fmtSize(file.size)}）`;
        const aiRes = await callAiClassifyUnstructured("pdf", file.name, snippet, null);
        if (aiRes.ok && aiRes.data) {
          if (!state.defaultTarget && aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
            item.dataScope = getTargetMeta(item.detectedType).defaultScope;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (aiRes.model) item.modelUsed = aiRes.model;
          item.extracted = { ai: aiRes.data, asOf: aiRes.data.asOf || asOf };
        } else if (aiRes.skipped) {
          item.warnings.push(aiRes.reason);
        }
        item.status = "ready";
        return;
      }
      item.detectedType = "UNKNOWN";
      item.dataScope = "private_local";
      item.countSummary = `未支援的副檔名（${fmtSize(file?.size)}）`;
      item.warnings.push("未支援自動解析此副檔名，請於右側下拉選單指定或移除。");
      item.status = "ready";
    } catch (err) {
      item.status = "error";
      item.error = err.message || String(err);
    } finally {
      renderModal();
    }
  }

  function retryItem(itemId) {
    const item = state.items.find(x => x.id === itemId);
    if (!item) return;
    analyzeItem(item);
  }

  function removeItem(itemId) {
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
          date: item.extracted?.asOf || nowIso,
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
    const readyItems = state.items.filter(it => it.status === "ready" && !it.blocked && !["IGNORE", "UNKNOWN", "JSON_INVALID"].includes(it.detectedType));
    if (readyItems.length === 0) { alert("目前沒有可寫入的項目，請先新增檔案／文字並確認分類。"); return; }
    const touchedLsKeys = Array.from(new Set(readyItems.flatMap(it => (getTargetMeta(it.detectedType).lsKeys || []))));
    const snap = takeSnapshot(touchedLsKeys);
    state.isCommitting = true;
    const statusEl = document.getElementById("smartInboxFooterStatus");
    if (statusEl) statusEl.textContent = "⏳ 正在建立快照並安全寫入中...";
    const refreshedTargets = new Set();
    try {
      for (const item of readyItems) {
        const tgts = await commitSingleItem(item);
        tgts.forEach(t => refreshedTargets.add(t));
      }
      state.undoSnapshot = snap;
      state.items = state.items.filter(it => !readyItems.includes(it));
      refreshDownstream(Array.from(refreshedTargets));
      if (statusEl) statusEl.textContent = `✅ 已安全寫入 ${readyItems.length} 筆（可點擊上方「↩ 復原剛才匯入」退回快照）。`;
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
      refreshDownstream(["ALL"]);
      renderModal();
    }
  }

  function ensureDropOverlay() {
    let ov = document.getElementById(DROP_OVERLAY_ID);
    if (ov) return ov;
    ov = document.createElement("div");
    ov.id = DROP_OVERLAY_ID;
    ov.className = "fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[2100] hidden items-center justify-center p-6 pointer-events-none";
    ov.innerHTML = `<div class="border-4 border-dashed border-amber-400 bg-blue-950/90 rounded-3xl max-w-xl w-full p-10 text-center text-white shadow-2xl space-y-3"><div class="text-5xl">⚡📥</div><div class="text-xl font-extrabold tracking-wide text-amber-300">放開即可自動辨識分類（先預覽、不直接寫入）</div></div>`;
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
            <button type="button" id="smartInboxCommitBtn" class="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-sm">✅ 確認寫入</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.querySelector("#smartInboxCloseBtn")?.addEventListener("click", closeInbox);
    modal.querySelector("#smartInboxCaptureBtn")?.addEventListener("click", captureScreen);
    modal.querySelector("#smartInboxUndoBtn")?.addEventListener("click", undoLastCommit);
    modal.querySelector("#smartInboxCommitBtn")?.addEventListener("click", commitAllReady);
    modal.querySelector("#smartInboxClearBtn")?.addEventListener("click", () => { state.items = []; renderModal(); });
    modal.querySelector("#smartInboxFileInput")?.addEventListener("change", (e) => {
      const files = Array.from(e.target?.files || []);
      if (files.length > 0) addFiles(files);
      if (e.target) e.target.value = "";
    });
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
        ? `<div class="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-300 text-[11px] text-rose-900 font-semibold">❌ 解析失敗：${esc(item.error)}</div>`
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
              <div class="text-[11px] text-slate-600">${item.status === "analyzing" ? "⏳ 自動辨識分類中..." : esc(item.countSummary || "")}</div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              <select class="smart-inbox-type-sel text-[11px] font-bold border border-slate-300 rounded-lg px-2 py-1 bg-white" data-item-id="${esc(item.id)}">${optsHtml}</select>
              <button type="button" class="smart-inbox-retry-btn px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-bold" data-item-id="${esc(item.id)}" title="單筆重試解析">🔄 重試</button>
              <button type="button" class="smart-inbox-remove-btn px-2 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-700 text-[11px] font-bold" data-item-id="${esc(item.id)}" title="移除此筆">✕</button>
            </div>
          </div>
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
    window.addEventListener("dragenter", (e) => { if (!Array.from(e?.dataTransfer?.types || []).includes("Files")) return; state.dragDepth++; ov.classList.remove("hidden"); ov.classList.add("flex"); });
    window.addEventListener("dragover", (e) => { if (!Array.from(e?.dataTransfer?.types || []).includes("Files")) return; e.preventDefault(); });
    window.addEventListener("dragleave", () => { state.dragDepth = Math.max(0, state.dragDepth - 1); if (state.dragDepth === 0) { ov.classList.add("hidden"); ov.classList.remove("flex"); } });
    window.addEventListener("drop", (e) => { e.preventDefault(); state.dragDepth = 0; ov.classList.add("hidden"); ov.classList.remove("flex"); const files = Array.from(e.dataTransfer?.files || []); if (files.length > 0) addFiles(files); });
  }

  window.P15SmartInbox = {
    open: openInbox,
    close: closeInbox,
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
