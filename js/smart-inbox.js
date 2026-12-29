/*!
 * P15 單一智慧收件夾「萬能投遞箱」獨立模組 (V6.53-A updated)
 * - 修正 Gemini 模型為 gemini-3.8-flash（備援 gemini-3.5-flash-lite）
 * - 維持兩階段暫存預覽、交易式回滾、圖片標註遮罩與 .json 本地直吃
 */
(function () {
  "use strict";

  const SMART_INBOX_MODAL_ID = "smartInboxModal";
  const DROP_OVERLAY_ID = "smartInboxDropOverlay";
  const ANNOTATOR_MODAL_ID = "smartInboxAnnotatorModal";

  const TARGET_OPTIONS = [
    { id: "B3_STEEL_PDF", label: "B-3 鋼市日報 (FM / SBB PDF)", tabs: ["B-3"], lsKeys: ["p15_db_draft", "p15_market_prices_extra", "p15_market_summaries_extra", "p15_price_history_extra"] },
    { id: "B1_C2_VISIT", label: "B-1 客戶動態 ＋ C-2 待辦 (拜訪／文字)", tabs: ["B-1", "C-2"], lsKeys: ["p15_db_draft"] },
    { id: "C1_BARRIER_EXCEL", label: "C-1 貿易障礙雙 Excel (保護 EU Cat.2)", tabs: ["C-1"], lsKeys: ["p15_db_draft", "p15_trade_barriers"] },
    { id: "B2_ORDER_EXCEL", label: "B-2 遠國接單 Excel (連動 C-1 SWOT)", tabs: ["B-2", "C-1", "B-4", "B-5"], lsKeys: ["p15_db_draft"] },
    { id: "B1_BIZCARD", label: "B-1 名片／情報圖片", tabs: ["B-1"], lsKeys: ["p15_db_draft"] },
    { id: "PPTX_BRIEFING", label: "PPTX 簡報 (B-3 / C-1 預覽分流)", tabs: ["B-3", "C-1"], lsKeys: ["p15_db_draft", "p15_market_prices_extra", "p15_market_summaries_extra"] },
    { id: "JSON_REPORT_PACK", label: "JSON 單筆／情報資料包", tabs: ["B-1", "B-3", "B-4", "C-1"], lsKeys: ["p15_db_draft", "p15_market_prices_extra", "p15_market_summaries_extra", "p15_trade_barriers"] },
    { id: "JSON_MASTER_DB", label: "JSON 主資料庫備份 (僅檢視確認)", tabs: ["ALL"], lsKeys: ["p15_db_draft"] },
    { id: "JSON_INVALID", label: "⛔ 格式不合規（已攔截）", tabs: [], lsKeys: [] },
    { id: "UNKNOWN", label: "待人工指定類型", tabs: [], lsKeys: [] },
    { id: "IGNORE", label: "略過不寫入", tabs: [], lsKeys: [] }
  ];

  const DOWNSTREAM_REGISTRY = {
    "B-1": [
      () => { if (typeof window.renderCustomers === "function") window.renderCustomers(); },
      () => { if (typeof window.renderB1SearchDropdown === "function") window.renderB1SearchDropdown(""); }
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
      () => { if (typeof window.renderTrackers === "function") window.renderTrackers(); }
    ],
    "B-5": [
      () => { if (typeof window.renderMapMarkers === "function") window.renderMapMarkers(); },
      () => { if (typeof window.renderB5SidebarList === "function") window.renderB5SidebarList(); }
    ],
    "ALL": [
      () => { if (typeof window.renderAllViews === "function") window.renderAllViews(); }
    ]
  };

  const DOWNSTREAM_LABELS = {
    "B-1": "B-1 客戶列表與搜尋索引",
    "B-2": "B-2 接單檢視、C-1 SWOT 噸數、B-4 追蹤總表、B-5 地圖",
    "B-3": "B-3 報價圖表與每日摘要",
    "C-1": "C-1 SWOT 與貿易壁壘矩陣",
    "C-2": "C-2 出差拜訪時間軸與待辦"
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
    dragDepth: 0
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
      return { detectedType: "C1_BARRIER_EXCEL", countSummary: `工作表 ${sheets.length} 張（偵測到貿易障礙格式）`, warnings, extracted: { sheetNames: sheets, totalSheets: sheets.length } };
    }
    if (isOrderByName || hasQ1Sheet || /region|subregion|27q1|26q4|planned|confirmed/.test(headerBlob)) {
      const approxRows = Math.max(0, (XLSX.utils.sheet_to_json(wb.Sheets[sheets[0]], { header: 1, defval: "" }).length || 1) - 1);
      return { detectedType: "B2_ORDER_EXCEL", countSummary: `工作表 ${sheets.length} 張，約 ${approxRows} 列接單資料（寫入後自動過濾 PRICE/單價欄位）`, warnings, extracted: { sheetNames: sheets, approxRows } };
    }
    warnings.push("純本地規則無法明確判定此 Excel 屬 B-2 或 C-1，請於右側下拉選單手動指定。");
    return { detectedType: "UNKNOWN", countSummary: `工作表：${sheets.slice(0, 5).join("、")}${sheets.length > 5 ? "…" : ""}`, warnings, extracted: { sheetNames: sheets } };
  }

  async function classifyJsonFile(file) {
    const raw = await file.text();
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) {
      return { detectedType: "JSON_INVALID", countSummary: "JSON 解析失敗", warnings: [`格式錯誤：${e.message}`], blocked: true, extracted: null };
    }
    if (!parsed || typeof parsed !== "object") {
      return { detectedType: "JSON_INVALID", countSummary: "JSON 根節點非物件或陣列", warnings: ["不合規：僅接受主資料庫備份或 P15 情報 JSON 結構。"], blocked: true, extracted: null };
    }
    if (!Array.isArray(parsed) && parsed.crOrders && (parsed.customers || parsed.competitors || parsed.tariffMatrix)) {
      const cnt = `客戶 ${Array.isArray(parsed.customers) ? parsed.customers.length : 0}／CR接單 ${Array.isArray(parsed.crOrders) ? parsed.crOrders.length : 0}／關稅矩陣 ${Array.isArray(parsed.tariffMatrix) ? parsed.tariffMatrix.length : 0}`;
      const warnings = ["此為主資料庫備份格式，建議確認版本與日期後再決定是否匯入。"];
      if (!parsed.lastUpdated) warnings.push("缺少 lastUpdated / as_of 基準日期。");
      return { detectedType: "JSON_MASTER_DB", countSummary: cnt, warnings, extracted: { parsed } };
    }
    const reportKeys = ["macroPolicy", "steelDynamics", "marketPrices", "customers", "tradeBarriers", "competitors", "summary", "items"];
    const hasReportKey = Array.isArray(parsed) ? parsed.length > 0 : reportKeys.some(k => Object.prototype.hasOwnProperty.call(parsed, k));
    if (hasReportKey) {
      const warnings = [];
      if (!Array.isArray(parsed) && !parsed.date && !parsed.as_of && !parsed.assessmentDate) warnings.push("缺少 as_of / date 評估日期，寫入時請留意時效性。");
      const countText = Array.isArray(parsed) ? `陣列共 ${parsed.length} 筆` : Object.keys(parsed).slice(0, 6).join("、");
      return { detectedType: "JSON_REPORT_PACK", countSummary: `欄位／筆數：${countText}`, warnings, extracted: { parsed } };
    }
    return { detectedType: "JSON_INVALID", countSummary: "未符合任何 P15 JSON Schema", warnings: ["不合規 JSON：未偵測到 crOrders/customers/marketPrices/tradeBarriers 等已知欄位，已擋下寫入。"], blocked: true, extracted: null };
  }

  async function classifyPptxFile(file) {
    if (typeof window.parsePptxBriefingFile === "function") {
      const res = await window.parsePptxBriefingFile(file);
      const warnings = [];
      if (!res.assessmentDate && !extractAsOfDateFromText(file.name)) warnings.push("未偵測到明確 as_of 簡報日期，請核對後再寫入。");
      return { detectedType: "PPTX_BRIEFING", countSummary: `投影片 ${res.slideCount || 0} 頁（報價 ${res.priceItems?.length || 0}／壁壘 ${res.barrierBullets?.length || 0}／摘要 ${res.digestBullets?.length || 0}）`, warnings, extracted: { pptxResult: res } };
    }
    return { detectedType: "PPTX_BRIEFING", countSummary: "已偵測 .pptx 簡報（將於確認後呼叫既有解析器）", warnings: ["尚未偵測到 parsePptxBriefingFile，僅先保留預覽。"], extracted: {} };
  }

  async function callAiClassifyUnstructured(kind, name, textSnippet, imageObj) {
    const apiKey = typeof window.getLocalGeminiApiKey === "function" ? window.getLocalGeminiApiKey() : "";
    if (!apiKey || typeof window.fetchGeminiWithRetry !== "function") {
      return { ok: false, skipped: true, reason: "未設定 Gemini API Key（僅使用本地粗分）" };
    }
    const models = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
    const prompt = [
      "你是 P15 外銷戰情平台的檔案分類助手。請判斷此內容屬於以下哪一類並回傳純 JSON：",
      "- B3_STEEL_PDF（Fastmarkets/SBB 鋼市日報、報價、產能利用率新聞）",
      "- B1_C2_VISIT（客戶拜訪／出差報告／會議紀錄／待辦事項）",
      "- B1_BIZCARD（名片或聯絡人資訊）",
      "- UNKNOWN",
      `檔案名稱：${name}`,
      "回傳 JSON 格式：{\"type\":\"...\",\"asOf\":\"YYYY-MM-DD或空字串\",\"summary\":\"一句繁體中文重點\",\"customers\":[\"提到的客戶公司名\"],\"todos\":[\"若為拜訪報告則列待辦\"]}",
      textSnippet ? `\n內容摘錄：\n${textSnippet.slice(0, 3500)}` : ""
    ].join("\n");

    const parts = [{ text: prompt }];
    if (imageObj && imageObj.base64) {
      parts.push({ inlineData: { mimeType: imageObj.mimeType || "image/png", data: imageObj.base64 } });
    }

    let lastErr = null;
    for (const model of models) {
      try {
        const genCfg = model.includes("lite")
          ? { responseMimeType: "application/json", maxOutputTokens: 1024 }
          : { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 1024 };
        const resp = await window.fetchGeminiWithRetry(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ parts }], generationConfig: genCfg })
          },
          { retries: 1, baseDelayMs: 1500, timeoutMs: 25000 }
        );
        if (!resp.ok) {
          const err = new Error(`HTTP ${resp.status}`);
          err.status = resp.status;
          throw err;
        }
        const data = await resp.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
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
      if (item.sourceKind === "text") {
        const txt = String(item.rawText || "").trim();
        const isSteel = /fastmarkets|platts|sbb|hrc|crc|hdg|usd\/mt|eur\/mt/i.test(txt);
        item.detectedType = isSteel ? "B3_STEEL_PDF" : "B1_C2_VISIT";
        const asOf = extractAsOfDateFromText(txt);
        if (!asOf) item.warnings.push("未偵測到 as_of 評估／拜訪日期。");
        item.countSummary = `純文字共 ${txt.length} 字`;
        const aiRes = await callAiClassifyUnstructured("text", item.name, txt, null);
        if (aiRes.ok && aiRes.data) {
          if (aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) item.detectedType = aiRes.data.type;
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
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
        item.detectedType = item.detectedType && item.detectedType !== "UNKNOWN" ? item.detectedType : "B1_BIZCARD";
        item.countSummary = `圖片（${fmtSize(file.size)}）${item.isAnnotated ? " [已標註／遮罩]" : ""}`;
        item.extracted = Object.assign({}, item.extracted || {}, { imgObj });
        if (item.skipInitialAi) { item.skipInitialAi = false; item.warnings.push("已擷取螢幕，請先標註或遮蔽機密數值；套用後將以新圖片進行 AI 辨識。"); item.status = "ready"; return; }
        const aiRes = await callAiClassifyUnstructured("image", file.name, "", imgObj);
        if (aiRes.ok && aiRes.data) {
          if (aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) item.detectedType = aiRes.data.type;
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          item.extracted = { ai: aiRes.data, imgObj };
        }
        item.status = "ready";
        return;
      }
      if (fname.endsWith(".pdf")) {
        const isVisitByName = /拜訪|出差|會議|訪談|visit|trip|meeting|minutes/i.test(fname);
        item.detectedType = isVisitByName ? "B1_C2_VISIT" : "B3_STEEL_PDF";
        const snippet = await extractPdfSnippet(file);
        const asOf = extractAsOfDateFromText(file.name) || extractAsOfDateFromText(snippet);
        if (!asOf) item.warnings.push("未偵測到 as_of 評估／拜訪日期。");
        item.countSummary = `PDF（${fmtSize(file.size)}）`;
        const aiRes = await callAiClassifyUnstructured("pdf", file.name, snippet, null);
        if (aiRes.ok && aiRes.data) {
          if (aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) item.detectedType = aiRes.data.type;
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          item.extracted = { ai: aiRes.data, asOf: aiRes.data.asOf || asOf };
        }
        item.status = "ready";
        return;
      }
      item.detectedType = "UNKNOWN";
      item.countSummary = `未支援的副檔名（${fmtSize(file?.size)}）`;
      item.status = "ready";
    } catch (err) {
      item.status = "error";
      item.error = err.message || String(err);
    } finally {
      renderModal();
    }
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
      return ["B-2", "C-1", "B-4", "B-5"];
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
      return type === "JSON_MASTER_DB" ? ["ALL"] : ["B-1", "B-3", "B-4", "C-1"];
    }
    if (type === "B1_C2_VISIT") {
      const nowIso = new Date().toISOString().slice(0, 10);
      const todos = Array.isArray(item.extracted?.ai?.todos) ? item.extracted.ai.todos : [];
      const summary = item.extracted?.ai?.summary || (item.rawText || item.name).slice(0, 160);
      if (window.DB && typeof window.DB === "object") {
        if (!Array.isArray(window.DB.inboxVisitNotes)) window.DB.inboxVisitNotes = [];
        window.DB.inboxVisitNotes.unshift({ id: makeId(), date: item.extracted?.asOf || nowIso, source: item.name, summary, todos, suspectedNewCustomers: detectSuspectedNewCustomers(item.extracted?.ai?.customers) });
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
    modal.innerHTML = `<div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"><div class="px-5 py-3.5 bg-blue-950 text-white flex items-center justify-between"><h3 class="text-sm md:text-base font-extrabold">⚡ 萬能投遞箱（先預覽分類、確認才寫入）</h3><div class="flex items-center gap-2"><button type="button" id="smartInboxUndoBtn" class="hidden px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-xs font-extrabold">↩ 復原剛才匯入</button><button type="button" id="smartInboxCloseBtn" class="px-2.5 py-1 rounded-lg bg-white/10 text-white text-xs font-bold">✕ 關閉</button></div></div><div class="p-4 overflow-y-auto flex-1 space-y-3 bg-slate-50/70"><div class="grid grid-cols-1 md:grid-cols-2 gap-3"><label id="smartInboxDropZone" class="border-2 border-dashed border-blue-300 bg-white rounded-xl p-4 text-center cursor-pointer flex flex-col items-center justify-center gap-1.5"><input id="smartInboxFileInput" type="file" multiple accept=".pdf,.xlsx,.xls,.pptx,.json,image/*" class="hidden" /><div class="text-2xl">📂</div><div class="text-xs font-extrabold text-blue-950">點選或拖曳檔案至此（可多檔）</div></label><div class="bg-white border border-slate-200 rounded-xl p-3 flex flex-col gap-2"><textarea id="smartInboxTextInput" rows="4" placeholder="或直接貼上拜訪紀錄、會議紀要、日報文字..." class="w-full flex-1 text-xs border border-slate-300 rounded-lg p-2"></textarea><div class="flex justify-end"><button type="button" id="smartInboxAddTextBtn" class="px-3 py-1 rounded-lg bg-indigo-700 text-white text-[11px] font-bold">➕ 加入文字待預覽</button></div></div></div><div id="smartInboxItemsWrap" class="space-y-2.5"></div></div><div class="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2"><div id="smartInboxFooterStatus" class="text-[11px] font-semibold text-slate-600">未按確認前絕不改動資料。</div><div class="flex items-center gap-2"><button type="button" id="smartInboxClearBtn" class="px-3 py-1.5 rounded-lg border text-xs font-semibold">清空佇列</button><button type="button" id="smartInboxCommitBtn" class="px-4 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-extrabold">✅ 確認寫入</button></div></div></div>`;
    document.body.appendChild(modal);
    modal.querySelector("#smartInboxCloseBtn")?.addEventListener("click", closeInbox);
    modal.querySelector("#smartInboxUndoBtn")?.addEventListener("click", undoLastCommit);
    modal.querySelector("#smartInboxCommitBtn")?.addEventListener("click", commitAllReady);
    modal.querySelector("#smartInboxClearBtn")?.addEventListener("click", () => { state.items = []; renderModal(); });
    modal.querySelector("#smartInboxFileInput")?.addEventListener("change", (e) => { const files = Array.from(e.target?.files || []); if (files.length > 0) addFiles(files); if (e.target) e.target.value = ""; });
    modal.querySelector("#smartInboxAddTextBtn")?.addEventListener("click", () => { const ta = modal.querySelector("#smartInboxTextInput"); const txt = String(ta?.value || "").trim(); if (!txt) return; addTextItem(txt); if (ta) ta.value = ""; });
    return modal;
  }

  function renderModal() {
    const modal = ensureModal();
    modal.querySelector("#smartInboxUndoBtn")?.classList.toggle("hidden", !state.undoSnapshot);
    const wrap = modal.querySelector("#smartInboxItemsWrap");
    if (!wrap) return;
    if (state.items.length === 0) { wrap.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-xl border border-dashed">目前暫存預覽區為空</div>`; return; }
    wrap.innerHTML = state.items.map(item => {
      const meta = getTargetMeta(item.detectedType);
      const optsHtml = TARGET_OPTIONS.map(opt => `<option value="${opt.id}" ${opt.id === item.detectedType ? "selected" : ""}>${esc(opt.label)}</option>`).join("");
      return `<div class="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"><div class="flex items-center justify-between gap-2"><div class="min-w-0"><div class="text-xs font-extrabold text-slate-900 truncate">${esc(item.name)}</div><div class="text-[11px] text-slate-600">${item.status === "analyzing" ? "⏳ 自動辨識分類中..." : esc(item.countSummary || "")}</div></div><select class="smart-inbox-type-sel text-[11px] font-bold border rounded-lg px-2 py-1" data-item-id="${esc(item.id)}">${optsHtml}</select></div><div class="text-[10px] text-slate-500">異動分頁：<b>${esc(meta.tabs.join(" / ") || "不異動")}</b></div></div>`;
    }).join("");
    wrap.querySelectorAll(".smart-inbox-type-sel").forEach(sel => {
      sel.addEventListener("change", (e) => { const it = state.items.find(x => x.id === e.target.dataset.itemId); if (it) { it.detectedType = e.target.value; it.blocked = it.detectedType === "JSON_INVALID"; renderModal(); } });
    });
  }

  function openInbox() { const modal = ensureModal(); modal.classList.remove("hidden"); modal.classList.add("flex"); renderModal(); }
  function closeInbox() { const modal = document.getElementById(SMART_INBOX_MODAL_ID); if (modal) { modal.classList.add("hidden"); modal.classList.remove("flex"); } }
  function addFiles(files) { openInbox(); Array.from(files || []).forEach(file => { const item = { id: makeId(), sourceKind: "file", file, name: file.name || "未命名檔案", detectedType: "UNKNOWN", status: "analyzing" }; state.items.push(item); analyzeItem(item); }); renderModal(); }
  function addTextItem(text) { openInbox(); const item = { id: makeId(), sourceKind: "text", rawText: text, name: `文字：${String(text).slice(0, 30)}`, detectedType: "B1_C2_VISIT", status: "analyzing" }; state.items.push(item); renderModal(); analyzeItem(item); }

  function bindGlobalDragListeners() {
    const ov = ensureDropOverlay();
    window.addEventListener("dragenter", (e) => { if (!Array.from(e?.dataTransfer?.types || []).includes("Files")) return; state.dragDepth++; ov.classList.remove("hidden"); ov.classList.add("flex"); });
    window.addEventListener("dragover", (e) => { if (!Array.from(e?.dataTransfer?.types || []).includes("Files")) return; e.preventDefault(); });
    window.addEventListener("dragleave", () => { state.dragDepth = Math.max(0, state.dragDepth - 1); if (state.dragDepth === 0) { ov.classList.add("hidden"); ov.classList.remove("flex"); } });
    window.addEventListener("drop", (e) => { e.preventDefault(); state.dragDepth = 0; ov.classList.add("hidden"); ov.classList.remove("flex"); const files = Array.from(e.dataTransfer?.files || []); if (files.length > 0) addFiles(files); });
  }

  window.P15SmartInbox = { open: openInbox, close: closeInbox, addFiles, addTextItem, commitAllReady, undoLastCommit, refreshDownstream, getState: () => state };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindGlobalDragListeners);
  else bindGlobalDragListeners();
})();
