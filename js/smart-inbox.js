/*!
 * P15 單一智慧收件夾「萬能投遞箱」獨立模組 (Stage 1 Step 1)
 * --------------------------------------------------------------
 * 兩階段流程：第一階段（自動辨識＋暫存預覽 Staging）→ 第二階段（人工確認寫入＋交易式回滾 Commit & Undo）
 * 設計原則：
 *  - 結構化檔案（Excel / .json）一律走純本地規則辨識，不經 AI 猜測
 *  - 非結構化檔案（PDF / 圖片 / 純文字）先粗分再走既有 window.fetchGeminiWithRetry()
 *  - 嚴禁自動覆寫 EU Cat.2 唯讀指標（muse_indicators.json）、嚴禁修改 data/*.json
 *  - 嚴禁自動建立未知客戶（比對不到既有名單一律標記「疑似新客戶」待人工確認）
 *  - 單檔失敗不卡死整批；寫入失敗或 QuotaExceededError 立即整批回滾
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

  // ==================== 單一連動註冊表 (Downstream Refresh Registry) ====================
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

  // ==================== 模組狀態 ====================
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
    return list
      .map(c => String(c?.company || c?.name || "").trim())
      .filter(Boolean);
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

  // ==================== 快照與交易式回滾 ====================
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
    try {
      dbClone = window.DB ? JSON.parse(JSON.stringify(window.DB)) : null;
    } catch (_) {
      dbClone = null;
    }
    return { createdAt: new Date().toISOString(), lsKeys: uniqueKeys, lsBackup, dbClone };
  }

  function restoreSnapshot(snap) {
    if (!snap) return false;
    try {
      Object.entries(snap.lsBackup || {}).forEach(([k, entry]) => {
        if (entry && entry.exists && entry.value !== null) {
          localStorage.setItem(k, entry.value);
        } else {
          localStorage.removeItem(k);
        }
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

  // ==================== 第一階段：分類與萃取（Structured 本地規則 / Unstructured AI 輔助） ====================
  async function classifyExcelFile(file) {
    if (typeof XLSX === "undefined") {
      throw new Error("SheetJS (XLSX) 尚未載入，無法解析 Excel。");
    }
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

    // 取第一張工作表前幾列做欄位驗證
    const sampleRows = sheets.length > 0
      ? XLSX.utils.sheet_to_json(wb.Sheets[sheets[0]], { header: 1, defval: "" }).slice(0, 12)
      : [];
    const headerBlob = sampleRows.map(r => (Array.isArray(r) ? r.join(" ") : "")).join(" ").toLowerCase();

    if (hasC54Sheet || (isBarrierByName && isCountryBarrierSheet)) {
      warnings.push("唯讀保護：已鎖定不覆寫 muse_indicators.json 之 EU Cat.2 配額唯讀指標。");
      if (!hasC54Sheet) warnings.push("未偵測到 YYYY.MM.DD 日期工作表，請確認 as_of 基準日。");
      return {
        detectedType: "C1_BARRIER_EXCEL",
        countSummary: `工作表 ${sheets.length} 張（偵測到貿易障礙格式）`,
        warnings,
        extracted: { sheetNames: sheets, totalSheets: sheets.length }
      };
    }

    if (isOrderByName || hasQ1Sheet || /region|subregion|27q1|26q4|planned|confirmed/.test(headerBlob)) {
      const approxRows = Math.max(0, (XLSX.utils.sheet_to_json(wb.Sheets[sheets[0]], { header: 1, defval: "" }).length || 1) - 1);
      return {
        detectedType: "B2_ORDER_EXCEL",
        countSummary: `工作表 ${sheets.length} 張，約 ${approxRows} 列接單資料（寫入後自動過濾 PRICE/單價欄位）`,
        warnings,
        extracted: { sheetNames: sheets, approxRows }
      };
    }

    warnings.push("純本地規則無法明確判定此 Excel 屬 B-2 或 C-1，請於右側下拉選單手動指定。");
    return {
      detectedType: "UNKNOWN",
      countSummary: `工作表：${sheets.slice(0, 5).join("、")}${sheets.length > 5 ? "…" : ""}`,
      warnings,
      extracted: { sheetNames: sheets }
    };
  }

  async function classifyJsonFile(file) {
    const raw = await file.text();
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return {
        detectedType: "JSON_INVALID",
        countSummary: "JSON 解析失敗",
        warnings: [`格式錯誤：${e.message}`],
        blocked: true,
        extracted: null
      };
    }

    if (!parsed || typeof parsed !== "object") {
      return {
        detectedType: "JSON_INVALID",
        countSummary: "JSON 根節點非物件或陣列",
        warnings: ["不合規：僅接受主資料庫備份或 P15 情報 JSON 結構。"],
        blocked: true,
        extracted: null
      };
    }

    if (!Array.isArray(parsed) && parsed.crOrders && (parsed.customers || parsed.competitors || parsed.tariffMatrix)) {
      const cnt = [
        `客戶 ${Array.isArray(parsed.customers) ? parsed.customers.length : 0}`,
        `CR接單 ${Array.isArray(parsed.crOrders) ? parsed.crOrders.length : 0}`,
        `關稅矩陣 ${Array.isArray(parsed.tariffMatrix) ? parsed.tariffMatrix.length : 0}`
      ].join("／");
      const warnings = ["此為主資料庫備份格式，建議確認版本與日期後再決定是否匯入。"];
      if (!parsed.lastUpdated) warnings.push("缺少 lastUpdated / as_of 基準日期。");
      return {
        detectedType: "JSON_MASTER_DB",
        countSummary: cnt,
        warnings,
        extracted: { parsed }
      };
    }

    const reportKeys = ["macroPolicy", "steelDynamics", "marketPrices", "customers", "tradeBarriers", "competitors", "summary", "items"];
    const hasReportKey = Array.isArray(parsed)
      ? parsed.length > 0
      : reportKeys.some(k => Object.prototype.hasOwnProperty.call(parsed, k));

    if (hasReportKey) {
      const warnings = [];
      if (!Array.isArray(parsed) && !parsed.date && !parsed.as_of && !parsed.assessmentDate) {
        warnings.push("缺少 as_of / date 評估日期，寫入時請留意時效性。");
      }
      const countText = Array.isArray(parsed)
        ? `陣列共 ${parsed.length} 筆`
        : Object.keys(parsed).slice(0, 6).join("、");
      return {
        detectedType: "JSON_REPORT_PACK",
        countSummary: `欄位／筆數：${countText}`,
        warnings,
        extracted: { parsed }
      };
    }

    return {
      detectedType: "JSON_INVALID",
      countSummary: "未符合任何 P15 JSON Schema",
      warnings: ["不合規 JSON：未偵測到 crOrders/customers/marketPrices/tradeBarriers 等已知欄位，已擋下寫入。"],
      blocked: true,
      extracted: null
    };
  }

  async function classifyPptxFile(file) {
    if (typeof window.parsePptxBriefingFile === "function") {
      const res = await window.parsePptxBriefingFile(file);
      const warnings = [];
      if (!res.assessmentDate && !extractAsOfDateFromText(file.name)) {
        warnings.push("未偵測到明確 as_of 簡報日期，請核對後再寫入。");
      }
      return {
        detectedType: "PPTX_BRIEFING",
        countSummary: `投影片 ${res.slideCount || 0} 頁（報價 ${res.priceItems?.length || 0}／壁壘 ${res.barrierBullets?.length || 0}／摘要 ${res.digestBullets?.length || 0}）`,
        warnings,
        extracted: { pptxResult: res }
      };
    }
    return {
      detectedType: "PPTX_BRIEFING",
      countSummary: "已偵測 .pptx 簡報（將於確認後呼叫既有解析器）",
      warnings: ["尚未偵測到 parsePptxBriefingFile，僅先保留預覽。"],
      extracted: {}
    };
  }

  async function callAiClassifyUnstructured(kind, name, textSnippet, imageObj) {
    const apiKey = typeof window.getLocalGeminiApiKey === "function" ? window.getLocalGeminiApiKey() : "";
    if (!apiKey || typeof window.fetchGeminiWithRetry !== "function") {
      return { ok: false, skipped: true, reason: "未設定 Gemini API Key（僅使用本地粗分）" };
    }
    const model = "gemini-2.5-flash";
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

    const resp = await window.fetchGeminiWithRetry(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
        })
      },
      { retries: 2, baseDelayMs: 2000, timeoutMs: 25000 }
    );
    if (!resp.ok) {
      const err = new Error(`HTTP ${resp.status}`);
      err.status = resp.status;
      throw err;
    }
    const data = await resp.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = raw.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
    return { ok: true, data: JSON.parse(cleaned) };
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
    } catch (_) {
      return "";
    }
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
      // 純文字貼上
      if (item.sourceKind === "text") {
        const txt = String(item.rawText || "").trim();
        const isSteel = /fastmarkets|platts|sbb|hrc|crc|hdg|usd\/mt|eur\/mt/i.test(txt);
        item.detectedType = isSteel ? "B3_STEEL_PDF" : "B1_C2_VISIT";
        const asOf = extractAsOfDateFromText(txt);
        if (!asOf) item.warnings.push("未偵測到 as_of 評估／拜訪日期。");
        item.countSummary = `純文字共 ${txt.length} 字`;

        const aiRes = await callAiClassifyUnstructured("text", item.name, txt, null);
        if (aiRes.ok && aiRes.data) {
          if (aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (aiRes.data.asOf && !asOf) item.warnings = item.warnings.filter(w => !w.includes("as_of"));
          const suspects = detectSuspectedNewCustomers(aiRes.data.customers);
          if (suspects.length > 0 && item.detectedType === "B1_C2_VISIT") {
            item.warnings.push(`疑似新客戶（未自動建立）：${suspects.join("、")}`);
          }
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

      // 結構化 Excel（純本地規則）
      if (fname.endsWith(".xlsx") || fname.endsWith(".xls")) {
        const res = await classifyExcelFile(file);
        Object.assign(item, res, { status: "ready" });
        return;
      }

      // 結構化 JSON（純本地 Schema 檢查）
      if (fname.endsWith(".json")) {
        const res = await classifyJsonFile(file);
        Object.assign(item, res, { status: res.blocked ? "blocked" : "ready" });
        return;
      }

      // PPTX（本地 JSZip 拆解預覽）
      if (fname.endsWith(".pptx")) {
        const res = await classifyPptxFile(file);
        Object.assign(item, res, { status: "ready" });
        return;
      }

      // 圖片（名片 / 情報截圖）
      if (file?.type?.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(fname)) {
        const imgObj = await fileToImageObj(file);
        if (!item.originalImgUrl) item.originalImgUrl = imgObj.dataUrl;
        item.previewImgUrl = imgObj.dataUrl;
        item.isImage = true;
        const isCardByName = /名片|card|biz|contact/i.test(fname);
        item.detectedType = item.detectedType && item.detectedType !== "UNKNOWN" ? item.detectedType : (isCardByName ? "B1_BIZCARD" : "B1_BIZCARD");
        item.countSummary = `圖片（${fmtSize(file.size)}）${item.isAnnotated ? " [已標註／遮罩]" : ""}`;
        item.extracted = Object.assign({}, item.extracted || {}, { imgObj });
        if (item.skipInitialAi) {
          item.skipInitialAi = false;
          item.warnings.push("已擷取螢幕，請先標註或遮蔽機密數值；套用後將以新圖片進行 AI 辨識。");
          item.status = "ready";
          return;
        }
        const aiRes = await callAiClassifyUnstructured("image", file.name, "", imgObj);
        if (aiRes.ok && aiRes.data) {
          if (aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (!aiRes.data.asOf) item.warnings.push("圖片未辨識出明確 as_of 日期。");
          item.extracted = { ai: aiRes.data, imgObj };
        } else {
          item.extracted = { imgObj };
          if (aiRes.skipped) item.warnings.push(aiRes.reason);
        }
        item.status = "ready";
        return;
      }

      // PDF（粗分 ＋ Gemini 退避重試萃取）
      if (fname.endsWith(".pdf")) {
        const isVisitByName = /拜訪|出差|會議|訪談|visit|trip|meeting|minutes/i.test(fname);
        item.detectedType = isVisitByName ? "B1_C2_VISIT" : "B3_STEEL_PDF";
        const snippet = await extractPdfSnippet(file);
        const asOf = extractAsOfDateFromText(file.name) || extractAsOfDateFromText(snippet);
        if (!asOf) item.warnings.push("未偵測到 as_of 評估／拜訪日期。");
        item.countSummary = `PDF（${fmtSize(file.size)}）`;

        const aiRes = await callAiClassifyUnstructured("pdf", file.name, snippet, null);
        if (aiRes.ok && aiRes.data) {
          if (aiRes.data.type && TARGET_OPTIONS.some(t => t.id === aiRes.data.type)) {
            item.detectedType = aiRes.data.type;
          }
          if (aiRes.data.summary) item.countSummary += `｜${aiRes.data.summary}`;
          if (aiRes.data.asOf && !asOf) item.warnings = item.warnings.filter(w => !w.includes("as_of"));
          const suspects = detectSuspectedNewCustomers(aiRes.data.customers);
          if (suspects.length > 0 && item.detectedType === "B1_C2_VISIT") {
            item.warnings.push(`疑似新客戶（未自動建立）：${suspects.join("、")}`);
          }
          item.extracted = { ai: aiRes.data, asOf: aiRes.data.asOf || asOf };
        } else {
          item.extracted = { asOf };
          if (aiRes.skipped) item.warnings.push(aiRes.reason);
        }
        item.status = "ready";
        return;
      }

      item.detectedType = "UNKNOWN";
      item.countSummary = `未支援的副檔名（${fmtSize(file?.size)}）`;
      item.warnings.push("僅支援 PDF / Excel / PPTX / JSON / 圖片 / 純文字。");
      item.status = "ready";
    } catch (err) {
      const code = typeof window.formatGeminiShortError === "function"
        ? window.formatGeminiShortError(err)
        : "";
      item.status = "error";
      item.error = code ? `失敗 (${code})：${err.message || err}` : (err.message || String(err));
      if (typeof window.setB3GeminiStatus === "function" && code) {
        window.setB3GeminiStatus("error", code);
      }
    } finally {
      renderModal();
    }
  }

  // ==================== 第二階段：人工確認寫入＋交易式回滾 ====================
  async function commitSingleItem(item) {
    const type = item.detectedType;
    if (type === "IGNORE" || type === "UNKNOWN" || type === "JSON_INVALID" || item.blocked) {
      return [];
    }

    if (type === "B3_STEEL_PDF") {
      if (item.file && typeof window.handleFastmarketsPdfUpload === "function") {
        await window.handleFastmarketsPdfUpload({ target: { files: [item.file], value: "" } });
        return ["B-3"];
      }
      if (item.sourceKind === "text" && item.rawText) {
        window.__B3_LAST_PENDING_AI__ = {
          compactNewsText: item.rawText,
          reportDate: item.extracted?.asOf || new Date().toISOString().slice(0, 10),
          fileName: item.name,
          sourceTag: "FM"
        };
        return ["B-3"];
      }
      return [];
    }

    if (type === "C1_BARRIER_EXCEL") {
      if (item.file && typeof window.processC1TradeExcelFiles === "function") {
        await window.processC1TradeExcelFiles([item.file]);
        return ["C-1"];
      }
      return [];
    }

    if (type === "B2_ORDER_EXCEL") {
      if (item.file && typeof window.processB2OrdersExcelFile === "function") {
        await window.processB2OrdersExcelFile(item.file);
        return ["B-2", "C-1", "B-4", "B-5"];
      }
      return [];
    }

    if (type === "B1_BIZCARD") {
      if (item.file && typeof window.processBizCardImages === "function") {
        await window.processBizCardImages([item.file]);
        return ["B-1"];
      }
      return [];
    }

    if (type === "PPTX_BRIEFING") {
      if (item.extracted?.pptxResult && typeof window.applyPptxBriefingResult === "function") {
        window.applyPptxBriefingResult(item.extracted.pptxResult, item.name);
        return ["B-3", "C-1"];
      }
      if (item.file && typeof window.handleFastmarketsPdfUpload === "function") {
        await window.handleFastmarketsPdfUpload({ target: { files: [item.file], value: "" } });
        return ["B-3", "C-1"];
      }
      return [];
    }

    if (type === "JSON_REPORT_PACK" || type === "JSON_MASTER_DB") {
      if (item.file && typeof window.processReportJsonFiles === "function") {
        await window.processReportJsonFiles([item.file]);
        return type === "JSON_MASTER_DB" ? ["ALL"] : ["B-1", "B-3", "B-4", "C-1"];
      }
      return [];
    }

    if (type === "B1_C2_VISIT") {
      // 嚴禁自動硬建新客戶：僅在既有名單相符或純紀錄時寫入草稿備註／C-2 待辦
      const nowIso = new Date().toISOString().slice(0, 10);
      const todos = Array.isArray(item.extracted?.ai?.todos) ? item.extracted.ai.todos : [];
      const summary = item.extracted?.ai?.summary || (item.rawText || item.name).slice(0, 160);
      if (window.DB && typeof window.DB === "object") {
        if (!Array.isArray(window.DB.inboxVisitNotes)) window.DB.inboxVisitNotes = [];
        window.DB.inboxVisitNotes.unshift({
          id: makeId(),
          date: item.extracted?.asOf || nowIso,
          source: item.name,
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
    if (readyItems.length === 0) {
      alert("目前沒有可寫入的項目，請先新增檔案／文字並確認分類。");
      return;
    }

    const touchedLsKeys = Array.from(new Set(
      readyItems.flatMap(it => (getTargetMeta(it.detectedType).lsKeys || []))
    ));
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
      // 交易式回滾：不留半殘資料
      restoreSnapshot(snap);
      refreshDownstream(["ALL"]);
      const isQuota = err?.name === "QuotaExceededError" || /quota/i.test(String(err?.message || ""));
      const msg = isQuota
        ? "❌ 本機儲存空間已滿 (QuotaExceededError)，已整批回滾至寫入前狀態，不留半殘資料！"
        : `❌ 寫入中途發生錯誤（${err?.message || err}），已整批回滾至寫入前狀態！`;
      if (statusEl) statusEl.textContent = msg;
      alert(msg);
    } finally {
      state.isCommitting = false;
      renderModal();
    }
  }

  function undoLastCommit() {
    if (!state.undoSnapshot) return;
    const ok = restoreSnapshot(state.undoSnapshot);
    if (ok) {
      state.undoSnapshot = null;
      refreshDownstream(["ALL"]);
      const statusEl = document.getElementById("smartInboxFooterStatus");
      if (statusEl) statusEl.textContent = "↩ 已成功復原剛才匯入，回到寫入前快照。";
      renderModal();
    } else {
      alert("復原失敗，請重新整理頁面檢查本機草稿。");
    }
  }

  // ==================== UI 建置與渲染 ====================
  function ensureDropOverlay() {
    let ov = document.getElementById(DROP_OVERLAY_ID);
    if (ov) return ov;
    ov = document.createElement("div");
    ov.id = DROP_OVERLAY_ID;
    ov.className = "fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[2100] hidden items-center justify-center p-6 pointer-events-none";
    ov.innerHTML = `
      <div class="border-4 border-dashed border-amber-400 bg-blue-950/90 rounded-3xl max-w-xl w-full p-10 text-center text-white shadow-2xl space-y-3">
        <div class="text-5xl">⚡📥</div>
        <div class="text-xl font-extrabold tracking-wide text-amber-300">放開即可自動辨識分類（先預覽、不直接寫入）</div>
        <p class="text-xs text-blue-100 leading-relaxed">支援 PDF、Excel (.xlsx/.xls)、.pptx、.json、圖片；放開後將自動開啟「萬能投遞箱」進行兩階段核對。</p>
      </div>`;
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
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 bg-blue-950 text-white flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-lg">⚡</span>
            <div>
              <h3 class="text-sm md:text-base font-extrabold tracking-wide">萬能投遞箱（先預覽分類、確認才寫入）</h3>
              <p class="text-[10px] text-blue-200">PDF / Excel / .pptx / .json / 圖片（支援 Ctrl+V 貼圖）/ 純文字｜單檔失敗不卡死整批</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" id="smartInboxUndoBtn" class="hidden px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap transition cursor-pointer">↩ 復原剛才匯入</button>
            <button type="button" id="smartInboxCloseBtn" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer">✕ 關閉</button>
          </div>
        </div>

        <div class="p-4 overflow-y-auto flex-1 space-y-3 bg-slate-50/70">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div class="flex flex-col gap-2">
              <label id="smartInboxDropZone" class="border-2 border-dashed border-blue-300 hover:border-blue-600 bg-white rounded-xl p-4 text-center cursor-pointer transition flex flex-col items-center justify-center gap-1.5 flex-1">
                <input id="smartInboxFileInput" type="file" multiple accept=".pdf,.xlsx,.xls,.pptx,.json,image/*" class="hidden" />
                <div class="text-2xl">📂</div>
                <div class="text-xs font-extrabold text-blue-950">點選或拖曳檔案至此（可多檔）</div>
                <div class="text-[10px] text-slate-500">亦支援直接在此視窗按 <kbd class="px-1 py-0.5 rounded bg-slate-100 border">Ctrl+V</kbd> 貼上截圖</div>
              </label>
              <button type="button" id="smartInboxCaptureBtn" class="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-extrabold shadow-sm transition flex items-center justify-center gap-1.5 cursor-pointer">📸 擷取螢幕</button>
            </div>
            <div class="bg-white border border-slate-200 rounded-xl p-3 flex flex-col gap-2">
              <textarea id="smartInboxTextInput" rows="4" placeholder="或直接貼上拜訪紀錄、會議紀要、日報文字..." class="w-full flex-1 text-xs border border-slate-300 rounded-lg p-2 focus:outline-none focus:ring-2 focus:ring-blue-500"></textarea>
              <div class="flex justify-end">
                <button type="button" id="smartInboxAddTextBtn" class="px-3 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-[11px] font-bold cursor-pointer">➕ 加入文字待預覽</button>
              </div>
            </div>
          </div>

          <div id="smartInboxItemsWrap" class="space-y-2.5"></div>
        </div>

        <div class="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div id="smartInboxFooterStatus" class="text-[11px] font-semibold text-slate-600">請拖曳檔案或貼上文字開始預覽（未按確認前絕不改動資料）。</div>
          <div class="flex items-center gap-2">
            <button type="button" id="smartInboxClearBtn" class="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer">清空佇列</button>
            <button type="button" id="smartInboxCommitBtn" class="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-sm cursor-pointer">✅ 確認寫入</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.querySelector("#smartInboxCloseBtn")?.addEventListener("click", closeInbox);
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
    modal.querySelector("#smartInboxCaptureBtn")?.addEventListener("click", captureScreenToStaging);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeInbox();
    });
    modal.addEventListener("paste", (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imgFiles = items
        .filter(it => it.type && it.type.startsWith("image/"))
        .map(it => it.getAsFile())
        .filter(Boolean);
      if (imgFiles.length > 0) {
        e.preventDefault();
        addFiles(imgFiles);
      }
    });
    return modal;
  }

  function renderModal() {
    const modal = ensureModal();
    const undoBtn = modal.querySelector("#smartInboxUndoBtn");
    if (undoBtn) undoBtn.classList.toggle("hidden", !state.undoSnapshot);

    const wrap = modal.querySelector("#smartInboxItemsWrap");
    if (!wrap) return;

    if (state.items.length === 0) {
      wrap.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 bg-white rounded-xl border border-dashed border-slate-200">目前暫存預覽區為空</div>`;
      return;
    }

    wrap.innerHTML = state.items.map(item => {
      const meta = getTargetMeta(item.detectedType);
      const downstreamText = meta.tabs.map(t => DOWNSTREAM_LABELS[t] || t).join("、") || "無";
      const isErr = item.status === "error";
      const isAnalyzing = item.status === "analyzing";
      const isBlocked = item.blocked || item.detectedType === "JSON_INVALID";
      const cardBorder = isErr || isBlocked ? "border-rose-300 bg-rose-50/40" : "border-slate-200 bg-white";

      const optsHtml = TARGET_OPTIONS.map(opt =>
        `<option value="${opt.id}" ${opt.id === item.detectedType ? "selected" : ""}>${esc(opt.label)}</option>`
      ).join("");

      const warnHtml = (item.warnings || []).map(w =>
        `<div class="text-[11px] text-rose-700 font-bold">⚠ ${esc(w)}</div>`
      ).join("");

      return `
        <div class="rounded-xl border ${cardBorder} p-3.5 shadow-sm space-y-2" data-item-id="${esc(item.id)}">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0 flex items-center gap-2">
              ${item.previewImgUrl ? `<img src="${item.previewImgUrl}" alt="preview" class="w-10 h-10 object-cover rounded border border-slate-200 shrink-0" />` : `<span class="text-base shrink-0">${item.sourceKind === "text" ? "📝" : "📄"}</span>`}
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-slate-900 truncate">${esc(item.name)}</div>
                <div class="text-[11px] text-slate-600">${isAnalyzing ? "⏳ 自動辨識分類中..." : esc(item.countSummary || "")}</div>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
              ${item.previewImgUrl ? `<button type="button" class="smart-inbox-annotate-btn px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer" data-item-id="${esc(item.id)}">✏️ 標註／遮罩</button>` : ""}
              <select class="smart-inbox-type-sel text-[11px] font-bold border border-slate-300 rounded-lg px-2 py-1 bg-white text-slate-800" data-item-id="${esc(item.id)}">${optsHtml}</select>
              ${isErr ? `<button type="button" class="smart-inbox-retry-btn px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer" data-item-id="${esc(item.id)}">↻ 重試</button>` : ""}
              <button type="button" class="smart-inbox-remove-btn px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer" data-item-id="${esc(item.id)}">移除</button>
            </div>
          </div>
          ${isErr ? `<div class="text-[11px] font-bold text-rose-700 bg-rose-100/70 border border-rose-200 rounded-lg px-2.5 py-1">🔴 ${esc(item.error)}</div>` : ""}
          ${warnHtml}
          <div class="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 border-t border-slate-100 pt-1.5">
            <span>異動分頁：<b class="text-blue-900">${esc(meta.tabs.join(" / ") || "不異動")}</b></span>
            <span class="text-slate-300">｜</span>
            <span>同步刷新：<b class="text-slate-700">${esc(downstreamText)}</b></span>
          </div>
        </div>`;
    }).join("");

    wrap.querySelectorAll(".smart-inbox-type-sel").forEach(sel => {
      sel.addEventListener("change", (e) => {
        const id = e.target.dataset.itemId;
        const it = state.items.find(x => x.id === id);
        if (it) {
          it.detectedType = e.target.value;
          it.blocked = it.detectedType === "JSON_INVALID";
          renderModal();
        }
      });
    });
    wrap.querySelectorAll(".smart-inbox-remove-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const id = e.target.dataset.itemId;
        state.items = state.items.filter(x => x.id !== id);
        renderModal();
      });
    });
    wrap.querySelectorAll(".smart-inbox-annotate-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const id = e.target.dataset.itemId;
        const it = state.items.find(x => x.id === id);
        if (it) openImageAnnotator(it);
      });
    });
    wrap.querySelectorAll(".smart-inbox-retry-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        const id = e.target.dataset.itemId;
        const it = state.items.find(x => x.id === id);
        if (it) analyzeItem(it);
      });
    });
  }

  function openInbox() {
    const modal = ensureModal();
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    renderModal();
  }

  function closeInbox() {
    const modal = document.getElementById(SMART_INBOX_MODAL_ID);
    if (!modal) return;
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }

  function addFiles(files) {
    openInbox();
    Array.from(files || []).forEach(file => {
      const item = {
        id: makeId(),
        sourceKind: "file",
        file,
        name: file.name || "未命名檔案",
        detectedType: "UNKNOWN",
        countSummary: "",
        warnings: [],
        blocked: false,
        status: "analyzing",
        error: "",
        extracted: null
      };
      state.items.push(item);
      analyzeItem(item);
    });
    renderModal();
  }

  function addTextItem(text) {
    openInbox();
    const firstLine = String(text || "").split(/\r?\n/)[0].trim().slice(0, 36);
    const item = {
      id: makeId(),
      sourceKind: "text",
      rawText: text,
      name: firstLine ? `文字：${firstLine}` : "貼上純文字情報",
      detectedType: "B1_C2_VISIT",
      countSummary: "",
      warnings: [],
      blocked: false,
      status: "analyzing",
      error: "",
      extracted: null
    };
    state.items.push(item);
    renderModal();
    analyzeItem(item);
  }

  // ==================== 內建 Canvas 圖片標註與馬賽克遮罩編輯器 (Step 2) ====================
  const annotatorState = {
    item: null,
    tool: "rect", // "rect" | "mosaic" | "crop"
    history: [],
    drawing: false,
    startX: 0,
    startY: 0,
    snapshotBeforeDrag: null
  };

  function applyMosaicRect(ctx, x, y, w, h) {
    const rx = Math.max(0, Math.round(x));
    const ry = Math.max(0, Math.round(y));
    const rw = Math.min(ctx.canvas.width - rx, Math.round(w));
    const rh = Math.min(ctx.canvas.height - ry, Math.round(h));
    if (rw <= 2 || rh <= 2) return;
    const blockSize = Math.max(10, Math.round(Math.max(ctx.canvas.width, ctx.canvas.height) / 90));
    const imgData = ctx.getImageData(rx, ry, rw, rh);
    const data = imgData.data;
    for (let by = 0; by < rh; by += blockSize) {
      for (let bx = 0; bx < rw; bx += blockSize) {
        const bw = Math.min(blockSize, rw - bx);
        const bh = Math.min(blockSize, rh - by);
        let r = 0, g = 0, b = 0, cnt = 0;
        for (let py = by; py < by + bh; py++) {
          for (let px = bx; px < bx + bw; px++) {
            const idx = (py * rw + px) * 4;
            r += data[idx];
            g += data[idx + 1];
            b += data[idx + 2];
            cnt++;
          }
        }
        if (cnt === 0) continue;
        r = Math.round(r / cnt);
        g = Math.round(g / cnt);
        b = Math.round(b / cnt);
        for (let py = by; py < by + bh; py++) {
          for (let px = bx; px < bx + bw; px++) {
            const idx = (py * rw + px) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(imgData, rx, ry);
  }

  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || "").split(",");
    const mimeMatch = (parts[0] || "").match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/png";
    const bstr = atob(parts[1] || "");
    const u8 = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) u8[i] = bstr.charCodeAt(i);
    return new Blob([u8], { type: mime });
  }

  function ensureAnnotatorModal() {
    let modal = document.getElementById(ANNOTATOR_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = ANNOTATOR_MODAL_ID;
    modal.className = "fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[2200] hidden items-center justify-center p-3 md:p-6";
    modal.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm font-extrabold">✏️ 圖片標註／馬賽克遮罩編輯器</span>
            <span class="text-[10px] text-slate-300">送交 Gemini AI 前先遮蔽機密單價／客戶名，或用紅框引導辨識重點</span>
          </div>
          <button type="button" id="siAnnotCloseBtn" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer">✕ 取消</button>
        </div>

        <div class="px-4 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-tool="rect" class="si-annot-tool-btn px-2.5 py-1 rounded-lg font-bold border border-rose-500 bg-rose-600 text-white cursor-pointer">🟥 紅框標註</button>
            <button type="button" data-tool="mosaic" class="si-annot-tool-btn px-2.5 py-1 rounded-lg font-bold border border-slate-300 bg-white text-slate-700 cursor-pointer">🧩 馬賽克遮罩</button>
            <button type="button" data-tool="crop" class="si-annot-tool-btn px-2.5 py-1 rounded-lg font-bold border border-slate-300 bg-white text-slate-700 cursor-pointer">✂️ 簡易裁切</button>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="siAnnotUndoBtn" class="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-200 text-slate-700 font-bold cursor-pointer">↩ 上一步</button>
            <button type="button" id="siAnnotResetBtn" class="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-200 text-slate-700 font-bold cursor-pointer">↺ 重設原圖</button>
          </div>
        </div>

        <div class="flex-1 overflow-auto bg-slate-800 p-4 flex items-center justify-center">
          <canvas id="siAnnotCanvas" class="max-w-full max-h-[62vh] bg-white shadow-xl rounded cursor-crosshair touch-none"></canvas>
        </div>

        <div class="px-4 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div id="siAnnotStatus" class="text-[11px] font-semibold text-slate-600">於畫布上拖曳即可繪製；套用後將以新圖片取代待送出版本。</div>
          <div class="flex items-center gap-2">
            <button type="button" id="siAnnotApplyReanalyzeBtn" class="px-3.5 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-sm cursor-pointer">套用並重跑 AI 辨識</button>
            <button type="button" id="siAnnotApplyBtn" class="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-sm cursor-pointer">✅ 套用標註</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const canvas = modal.querySelector("#siAnnotCanvas");
    const ctx = canvas.getContext("2d");

    const updateToolButtons = () => {
      modal.querySelectorAll(".si-annot-tool-btn").forEach(btn => {
        const active = btn.dataset.tool === annotatorState.tool;
        btn.className = `si-annot-tool-btn px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${active ? "border-rose-500 bg-rose-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`;
      });
    };

    const getCanvasPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: (clientX - rect.left) * (canvas.width / (rect.width || 1)),
        y: (clientY - rect.top) * (canvas.height / (rect.height || 1))
      };
    };

    const pushHistory = () => {
      annotatorState.history.push(canvas.toDataURL("image/png"));
      if (annotatorState.history.length > 20) annotatorState.history.shift();
    };

    const loadDataUrlToCanvas = (dataUrl) => {
      const img = new Image();
      img.onload = () => {
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
      };
      img.src = dataUrl;
    };

    const onDown = (e) => {
      if (!annotatorState.item) return;
      e.preventDefault();
      const pos = getCanvasPos(e);
      annotatorState.drawing = true;
      annotatorState.startX = pos.x;
      annotatorState.startY = pos.y;
      annotatorState.snapshotBeforeDrag = ctx.getImageData(0, 0, canvas.width, canvas.height);
    };

    const onMove = (e) => {
      if (!annotatorState.drawing || !annotatorState.snapshotBeforeDrag) return;
      e.preventDefault();
      const pos = getCanvasPos(e);
      const x = Math.min(annotatorState.startX, pos.x);
      const y = Math.min(annotatorState.startY, pos.y);
      const w = Math.abs(pos.x - annotatorState.startX);
      const h = Math.abs(pos.y - annotatorState.startY);
      ctx.putImageData(annotatorState.snapshotBeforeDrag, 0, 0);
      const lw = Math.max(2, Math.round(Math.max(canvas.width, canvas.height) / 280));
      ctx.save();
      if (annotatorState.tool === "rect") {
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = lw;
        ctx.strokeRect(x, y, w, h);
      } else if (annotatorState.tool === "mosaic") {
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = Math.max(2, Math.round(lw * 0.7));
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(x, y, w, h);
      } else if (annotatorState.tool === "crop") {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = Math.max(2, Math.round(lw * 0.7));
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(x, y, w, h);
      }
      ctx.restore();
    };

    const onUp = (e) => {
      if (!annotatorState.drawing || !annotatorState.snapshotBeforeDrag) return;
      annotatorState.drawing = false;
      const clientX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
      const clientY = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;
      const rect = canvas.getBoundingClientRect();
      const endX = (clientX - rect.left) * (canvas.width / (rect.width || 1));
      const endY = (clientY - rect.top) * (canvas.height / (rect.height || 1));
      const x = Math.min(annotatorState.startX, endX);
      const y = Math.min(annotatorState.startY, endY);
      const w = Math.abs(endX - annotatorState.startX);
      const h = Math.abs(endY - annotatorState.startY);
      ctx.putImageData(annotatorState.snapshotBeforeDrag, 0, 0);
      annotatorState.snapshotBeforeDrag = null;
      if (w < 6 || h < 6) return;

      pushHistory();
      const lw = Math.max(3, Math.round(Math.max(canvas.width, canvas.height) / 260));
      if (annotatorState.tool === "rect") {
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = lw;
        ctx.strokeRect(x, y, w, h);
      } else if (annotatorState.tool === "mosaic") {
        applyMosaicRect(ctx, x, y, w, h);
      } else if (annotatorState.tool === "crop") {
        const cx = Math.max(0, Math.round(x));
        const cy = Math.max(0, Math.round(y));
        const cw = Math.min(canvas.width - cx, Math.round(w));
        const ch = Math.min(canvas.height - cy, Math.round(h));
        if (cw > 10 && ch > 10) {
          const cropped = ctx.getImageData(cx, cy, cw, ch);
          canvas.width = cw;
          canvas.height = ch;
          ctx.putImageData(cropped, 0, 0);
        }
      }
    };

    canvas.addEventListener("mousedown", onDown);
    canvas.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    canvas.addEventListener("touchstart", onDown, { passive: false });
    canvas.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onUp);

    modal.querySelectorAll(".si-annot-tool-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        annotatorState.tool = btn.dataset.tool || "rect";
        updateToolButtons();
      });
    });
    modal.querySelector("#siAnnotUndoBtn")?.addEventListener("click", () => {
      if (annotatorState.history.length === 0) return;
      const prev = annotatorState.history.pop();
      loadDataUrlToCanvas(prev);
    });
    modal.querySelector("#siAnnotResetBtn")?.addEventListener("click", () => {
      if (!annotatorState.item?.originalImgUrl) return;
      pushHistory();
      loadDataUrlToCanvas(annotatorState.item.originalImgUrl);
    });
    modal.querySelector("#siAnnotCloseBtn")?.addEventListener("click", () => {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
      annotatorState.item = null;
    });

    const commitAnnotatedImage = (reanalyze) => {
      const item = annotatorState.item;
      if (!item) return;
      const newDataUrl = canvas.toDataURL("image/png");
      const newBlob = dataUrlToBlob(newDataUrl);
      const safeName = String(item.name || "annotated.png").replace(/\.[^.]+$/, "") + ".png";
      const newFile = new File([newBlob], safeName, { type: "image/png" });
      item.file = newFile;
      item.name = safeName;
      item.previewImgUrl = newDataUrl;
      item.isAnnotated = true;
      const parts = newDataUrl.split(",");
      item.extracted = Object.assign({}, item.extracted || {}, {
        imgObj: { mimeType: "image/png", base64: parts[1] || "", dataUrl: newDataUrl, name: safeName }
      });
      item.countSummary = `圖片（${fmtSize(newFile.size)}） [已標註／遮罩]`;
      item.warnings = (item.warnings || []).filter(w => !w.includes("已擷取螢幕"));
      modal.classList.add("hidden");
      modal.classList.remove("flex");
      annotatorState.item = null;
      renderModal();
      if (reanalyze) analyzeItem(item);
    };

    modal.querySelector("#siAnnotApplyBtn")?.addEventListener("click", () => commitAnnotatedImage(false));
    modal.querySelector("#siAnnotApplyReanalyzeBtn")?.addEventListener("click", () => commitAnnotatedImage(true));
    modal._loadDataUrlToCanvas = loadDataUrlToCanvas;
    modal._updateToolButtons = updateToolButtons;
    return modal;
  }

  function openImageAnnotator(item) {
    if (!item || !item.previewImgUrl) return;
    if (!item.originalImgUrl) item.originalImgUrl = item.previewImgUrl;
    const modal = ensureAnnotatorModal();
    annotatorState.item = item;
    annotatorState.tool = "rect";
    annotatorState.history = [];
    modal._updateToolButtons();
    modal._loadDataUrlToCanvas(item.previewImgUrl);
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }

  // ==================== 內建「擷取螢幕」按鈕 (Step 2B) ====================
  async function captureScreenToStaging() {
    const statusEl = document.getElementById("smartInboxFooterStatus");
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
      const msg = "此瀏覽器環境不支援螢幕擷取 (getDisplayMedia)，請改用截圖後 Ctrl+V 貼上。";
      if (statusEl) statusEl.textContent = `⚠ ${msg}`;
      alert(msg);
      return;
    }

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error("螢幕串流讀取失敗"));
      });
      await video.play();
      await new Promise(r => setTimeout(r, 150));

      const w = video.videoWidth || 1280;
      const h = video.videoHeight || 720;
      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      off.getContext("2d").drawImage(video, 0, 0, w, h);

      const blob = await new Promise((resolve, reject) => {
        off.toBlob(b => (b ? resolve(b) : reject(new Error("無法轉存螢幕截圖"))), "image/png");
      });
      const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const file = new File([blob], `screen_capture_${ts}.png`, { type: "image/png" });

      const item = {
        id: makeId(),
        sourceKind: "file",
        file,
        name: file.name,
        detectedType: "B1_BIZCARD",
        countSummary: "",
        warnings: [],
        blocked: false,
        status: "analyzing",
        error: "",
        extracted: null,
        skipInitialAi: true
      };
      state.items.push(item);
      openInbox();
      await analyzeItem(item);
      openImageAnnotator(item);
      if (statusEl) statusEl.textContent = "📸 已擷取螢幕單幀畫面（已自動停止串流），請先遮罩／標註後再送交辨識。";
    } catch (err) {
      const cancelled = err?.name === "NotAllowedError" || err?.name === "AbortError";
      const msg = cancelled
        ? "已取消螢幕擷取授權。"
        : `螢幕擷取未完成：${err?.message || "瀏覽器未允許存取"}`;
      if (statusEl) statusEl.textContent = `ℹ️ ${msg}`;
    } finally {
      if (stream) {
        try { stream.getTracks().forEach(t => t.stop()); } catch (_) {}
      }
    }
  }

  // ==================== 全視窗拖曳監聽 ====================
  function hasDraggedFiles(e) {
    const types = e?.dataTransfer?.types;
    if (!types) return false;
    return Array.from(types).includes("Files");
  }

  function bindGlobalDragListeners() {
    const ov = ensureDropOverlay();
    window.addEventListener("dragenter", (e) => {
      if (!hasDraggedFiles(e)) return;
      state.dragDepth++;
      ov.classList.remove("hidden");
      ov.classList.add("flex");
    });
    window.addEventListener("dragover", (e) => {
      if (!hasDraggedFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    });
    window.addEventListener("dragleave", (e) => {
      if (!hasDraggedFiles(e)) return;
      state.dragDepth = Math.max(0, state.dragDepth - 1);
      if (state.dragDepth === 0) {
        ov.classList.add("hidden");
        ov.classList.remove("flex");
      }
    });
    window.addEventListener("drop", (e) => {
      if (!hasDraggedFiles(e)) return;
      e.preventDefault();
      state.dragDepth = 0;
      ov.classList.add("hidden");
      ov.classList.remove("flex");
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length > 0) addFiles(files);
    });
  }

  // ==================== 初始化與公開 API ====================
  window.P15SmartInbox = {
    open: openInbox,
    close: closeInbox,
    addFiles,
    addTextItem,
    commitAllReady,
    undoLastCommit,
    refreshDownstream,
    openImageAnnotator,
    captureScreenToStaging,
    getState: () => state
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindGlobalDragListeners);
  } else {
    bindGlobalDragListeners();
  }
})();
