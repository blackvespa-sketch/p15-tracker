/**
 * E-1 談判匯報：這一單的談判桌（Negotiation Desk & Executive Brief）
 * 版本：V6.63.1-A (?v=20270101-e1v3)
 * 原則：
 *  1. 唯讀讀取公開資料（./data/muse_indicators.json、./data/muse_daily.json，cache: "no-store"）
 *     與既有本機紀錄（p15_winloss_records_v1 / fallback p15_winloss_v1、p15_b2_funnel_cards_v1）。
 *  2. 本機私有資料僅存 localStorage（try/catch，絕不寫入公開檔）：
 *     - p15_e1_deal_v1       : 「這一單」草稿、底線價（walk-away）、選定讓步檔次與交換條件
 *     - p15_e1_objections_v1 : 異議紀錄回流（支援同客戶頂部「上次異議提醒」）
 *  3. 空值誠實原則：未填數字一律顯示「—」、話術內明確標示「[待填]」，絕不硬轉 0 或編造數字。
 *  4. 嚴格分離 EU CBAM 與 UK CBAM；不假設 EU 配額前季餘額已結轉；韓國案註明「提案參考價，非最終核定價；2027/01/11 終判」。
 */
(function () {
  "use strict";

  const MOUNT_ID = "view-e1-playbook";
  const DEAL_KEY = "p15_e1_deal_v1";
  const OBJECTIONS_KEY = "p15_e1_objections_v1";
  const WINLOSS_KEY = "p15_winloss_records_v1";
  const WINLOSS_FALLBACK_KEY = "p15_winloss_v1";
  const FUNNEL_CARDS_KEY = "p15_b2_funnel_cards_v1";

  const PRODUCTS = ["CR", "GI", "EG", "ES"];
  const SCENARIOS = [
    { key: "low_cost_asia", label: "印度／越南低價競爭" },
    { key: "eur_fx", label: "歐元貶值壓價" },
    { key: "include_lsd", label: "要求含 LSD 拆櫃費" },
    { key: "eu_quota_cbam", label: "歐盟配額／CBAM 疑慮" }
  ];
  const GIVE_GET_OPTIONS = [
    { key: "qty_up", zh: "數量增加", en: "increased order volume" },
    { key: "ship_flex", zh: "交期彈性", en: "flexible shipment window" },
    { key: "pay_terms", zh: "付款條件優化", en: "improved payment terms" },
    { key: "spec_tol", zh: "規格／公差放寬", en: "relaxed specification/tolerance scope" }
  ];
  const OBJECTION_OUTCOMES = ["守住", "讓步成交", "議價中", "丟單"];
  const FUNNEL_STAGE_LABELS = [
    { key: "rfq", label: "詢單" },
    { key: "quoted", label: "已報價" },
    { key: "psr", label: "等 PSR" },
    { key: "lc", label: "待開 L/C" },
    { key: "prod", label: "排產" },
    { key: "ship", label: "裝船倒數" }
  ];

  function defaultDeal() {
    return {
      customer: "",
      product: "CR",
      ourOffer: "",
      targetPrice: "",
      walkAway: "",
      qtyMt: "",
      destPort: "",
      spec: "",
      scenario: "low_cost_asia",
      tone: "firm", // "firm" | "flex"
      selectedTier: 0, // 0=未帶入, 1=讓1/3, 2=讓2/3, 3=底線全讓
      giveGets: [],
      draftLang: "en" // "en" | "zh"
    };
  }

  function readJsonLs(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function writeJsonLs(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (_) {
      toast("⚠️ 無法寫入本機 localStorage（可能已滿或受限）");
      return false;
    }
  }

  function loadDeal() {
    const raw = readJsonLs(DEAL_KEY, null);
    if (!raw || typeof raw !== "object") return defaultDeal();
    const base = defaultDeal();
    Object.keys(base).forEach(k => {
      if (raw[k] !== undefined && raw[k] !== null) base[k] = raw[k];
    });
    if (!Array.isArray(base.giveGets)) base.giveGets = [];
    if (!PRODUCTS.includes(base.product)) base.product = "CR";
    return base;
  }

  function saveDeal() {
    writeJsonLs(DEAL_KEY, state.deal);
  }

  function loadObjections() {
    const raw = readJsonLs(OBJECTIONS_KEY, []);
    return Array.isArray(raw) ? raw.filter(r => r && typeof r === "object" && r.id) : [];
  }

  function saveObjections(list) {
    return writeJsonLs(OBJECTIONS_KEY, Array.isArray(list) ? list : []);
  }

  const todayIso = () => new Date().toISOString().slice(0, 10);

  const state = {
    deal: loadDeal(),
    scriptDraft: "",
    briefMode: "weekly", // "weekly" | "monthly"
    briefDraft: "",
    objDate: todayIso(),
    objCategory: "印度／越南低價競爭",
    objResponse: "",
    objOutcome: "議價中",
    loading: false,
    loaded: false,
    indicators: null,
    daily: null,
    failedFiles: []
  };

  function esc(v) {
    if (typeof window.escapeHtml === "function") return window.escapeHtml(String(v == null ? "" : v));
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg) {
    if (typeof window.showP15Toast === "function") {
      window.showP15Toast(msg);
      return;
    }
    let el = document.getElementById("e1Toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "e1Toast";
      el.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:8px 16px;border-radius:999px;font-size:12px;font-weight:700;z-index:9999;box-shadow:0 8px 24px rgba(15,23,42,.35);transition:opacity .2s;";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2200);
  }

  function copyPlainText(text, label) {
    const done = () => toast(`✅ 已複製${label || "內容"}`);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
      return;
    }
    fallbackCopy(text, done);
  }

  function fallbackCopy(text, onDone) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      if (typeof onDone === "function") onDone();
    } catch (_) {
      toast("⚠️ 瀏覽器未允許自動複製，請手動選取");
    }
  }

  // 嚴格空值解析：空白/null/NaN 一律回傳 null（絕不轉 0）
  function parseOptNum(raw) {
    const s = String(raw == null ? "" : raw).trim().replace(/,/g, "");
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function parseOptPosNum(raw) {
    const n = parseOptNum(raw);
    return n != null && n > 0 ? n : null;
  }

  function fmtUsd(n, digits) {
    if (n == null || !Number.isFinite(n)) return "—";
    const d = digits != null ? digits : (Number.isInteger(n) ? 0 : 2);
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function normCust(name) {
    return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function getCustomerSuggestions() {
    const out = [];
    const seen = new Set();
    const pushList = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(c => {
        const n = String(c?.name || c?.company || "").trim();
        const k = normCust(n);
        if (n && !seen.has(k)) { seen.add(k); out.push(n); }
      });
    };
    pushList(window.DB?.customers);
    pushList(window.__EMBEDDED_DB__?.customers);
    loadObjections().forEach(o => {
      const n = String(o?.customer || "").trim();
      const k = normCust(n);
      if (n && !seen.has(k)) { seen.add(k); out.push(n); }
    });
    return out.sort((a, b) => a.localeCompare(b, "zh-Hant"));
  }

  function deriveEuPeriodLabel(periodRaw) {
    const m = String(periodRaw || "").trim().match(/^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/);
    if (!m) return { range: "依 EU TARIC 最新季別", qLabel: "", start: "", end: "" };
    const start = m[1];
    const end = m[2];
    const sy = Number(start.slice(0, 4));
    const sm = Number(start.slice(5, 7));
    let qLabel = "";
    if (sm >= 7 && sm <= 9) qLabel = `${sy}/${String((sy + 1) % 100).padStart(2, "0")} Q1`;
    else if (sm >= 10 && sm <= 12) qLabel = `${sy}/${String((sy + 1) % 100).padStart(2, "0")} Q2`;
    else if (sm >= 1 && sm <= 3) qLabel = `${sy - 1}/${String(sy % 100).padStart(2, "0")} Q3`;
    else if (sm >= 4 && sm <= 6) qLabel = `${sy - 1}/${String(sy % 100).padStart(2, "0")} Q4`;
    return { range: `${start}–${end}`, qLabel, start, end };
  }

  function getEuQuotaSnapshot() {
    const eu = state.indicators?.indicators?.eu_taric_cat2 || null;
    if (!eu || eu.remaining_mt == null) {
      return { loaded: false, orderNo: "09.9817", qText: "依 EU TARIC 最新季別", remMtText: "—", remPctText: "—", asOf: "—" };
    }
    const p = deriveEuPeriodLabel(eu.period);
    const remMt = Number(eu.remaining_mt);
    const remPct = eu.remaining_pct != null ? Number(eu.remaining_pct) : null;
    return {
      loaded: true,
      orderNo: String(eu.order_number || "09.9817"),
      qText: p.qLabel ? `${p.qLabel}（${p.range}）` : p.range,
      remMtText: Number.isFinite(remMt) ? `${remMt.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT` : "—",
      remPctText: remPct != null && Number.isFinite(remPct) ? `${remPct.toFixed(2)}%` : "—",
      asOf: String(eu.as_of || "").slice(0, 10) || "—"
    };
  }

  function getBenchmarkSnapshot() {
    const prices = Array.isArray(state.daily?.steel_prices) ? state.daily.steel_prices : [];
    const pick = (sym) => prices.find(p => String(p?.symbol || "") === sym) || null;
    const fmtPrice = (p) => {
      if (!p) return null;
      const val = p.price != null
        ? `${p.currency || "USD"} ${p.price}`
        : (p.price_min != null && p.price_max != null ? `${p.currency || "USD"} ${p.price_min}–${p.price_max}` : null);
      if (!val) return null;
      const asOf = String(p.as_of || state.daily?.date || "").slice(0, 10);
      return {
        symbol: p.symbol,
        label: `${p.region || ""}${p.product || ""}`,
        text: `${val}/${p.unit || "t"} ${p.basis || ""}`.trim(),
        asOf: asOf || "—"
      };
    };

    const prod = state.deal.product || "CR";
    const wants = prod === "GI" || prod === "EG"
      ? ["CN-EXP-GI", "VN-HDG-EXP-ES", "IN-HDG-EXP", "EU-N-HDG"]
      : ["CN-EXP-CRC", "JP-EXP-CRC", "EU-N-CRC", "US-CRC"];
    return wants.map(s => fmtPrice(pick(s))).filter(Boolean);
  }

  function computeDealMath() {
    const our = parseOptPosNum(state.deal.ourOffer);
    const tgt = parseOptPosNum(state.deal.targetPrice);
    const floor = parseOptPosNum(state.deal.walkAway);
    const qty = parseOptPosNum(state.deal.qtyMt);

    const gap = (our != null && tgt != null) ? (our - tgt) : null;
    const totalGap = (gap != null && qty != null) ? (gap * qty) : null;
    const floorInvalid = (our != null && floor != null && floor > our);
    const room = (our != null && floor != null && !floorInvalid) ? (our - floor) : null;

    const tiers = room != null ? [
      { idx: 1, label: "第 1 檔（讓步 1/3）", drop: room / 3, price: our - room / 3, isFloor: false },
      { idx: 2, label: "第 2 檔（讓步 2/3）", drop: (room * 2) / 3, price: our - (room * 2) / 3, isFloor: false },
      { idx: 3, label: "第 3 檔（底線全讓）", drop: room, price: floor, isFloor: true }
    ] : [];

    return { our, tgt, floor, qty, gap, totalGap, floorInvalid, room, tiers };
  }

  function getSelectedGiveGets() {
    const set = new Set(Array.isArray(state.deal.giveGets) ? state.deal.giveGets : []);
    return GIVE_GET_OPTIONS.filter(g => set.has(g.key));
  }

  function buildConcessionLine(lang) {
    const math = computeDealMath();
    const tierIdx = Number(state.deal.selectedTier) || 0;
    const tier = math.tiers.find(t => t.idx === tierIdx);
    const ggs = getSelectedGiveGets();
    if (!tier && ggs.length === 0) return "";
    if (lang === "zh") {
      const ggTxt = ggs.length ? ggs.map(g => g.zh).join("、") : "[待填交換條件]";
      if (tier) {
        return `【讓步交換方案】若貴司可配合「${ggTxt}」，我方評估可將報價調整至 USD ${tier.price.toFixed(2)}/MT FOB${tier.isFloor ? "（此為底線參考價，不可再降）" : ""}。`;
      }
      return `【交換條件】若貴司可配合「${ggTxt}」，我方再評估專案彈性。`;
    }
    const ggEn = ggs.length ? ggs.map(g => g.en).join(", ") : "[to be agreed: exchange condition]";
    if (tier) {
      return `Conditional option: Subject to mutually confirmed ${ggEn}, we may review a revised level of USD ${tier.price.toFixed(2)}/MT FOB${tier.isFloor ? " (final floor basis, no further reduction possible)" : ""}.`;
    }
    return `Conditional option: If you can support ${ggEn}, we would be pleased to review potential commercial flexibility.`;
  }

  function buildScriptDraft() {
    const d = state.deal;
    const math = computeDealMath();
    const eu = getEuQuotaSnapshot();
    const benches = getBenchmarkSnapshot();
    const topBenchTxt = benches.length > 0
      ? benches.slice(0, 2).map(b => `${b.symbol}: ${b.text} (${b.asOf})`).join("; ")
      : "[待填競品基準價]";

    const cust = d.customer.trim() || "[待填]";
    const prod = d.product || "[待填]";
    const port = d.destPort.trim() || "[待填]";
    const qtyTxt = math.qty != null ? `${math.qty.toLocaleString("en-US")} MT` : "[待填]";
    const ourTxt = math.our != null ? `USD ${math.our.toLocaleString("en-US")}/MT FOB` : "[待填]";
    const tgtTxt = math.tgt != null ? `USD ${math.tgt.toLocaleString("en-US")}/MT` : "[待填]";
    const gapTxt = math.gap != null ? `USD ${math.gap.toFixed(2)}/MT` : "[待填]";
    const specPart = d.spec.trim() ? ` (${d.spec.trim()})` : "";
    const isFirm = d.tone === "firm";
    const concessionEn = buildConcessionLine("en");
    const concessionZh = buildConcessionLine("zh");

    if (d.draftLang === "zh") {
      const header = `您好 ${cust}，\n\n感謝貴司就本筆 ${prod}${specPart}（目的港：${port}、數量：${qtyTxt}）回饋目標價 ${tgtTxt}。\n我方目前報價為 ${ourTxt}，雙方價差約 ${gapTxt}。\n公開行情參考：${topBenchTxt}。`;
      let body = "";
      if (d.scenario === "low_cost_asia") {
        body = [
          "面對印度／越南等低價來源報盤，單看名目價格難以反映總持有成本與交期風險：",
          "• 一貫高爐低殘餘元素製程，有助穩定沖壓成形與鍍層附著（實際保證值依廠規／MTC 為準）。",
          "• 穩定船期與低客訴率，降低產線停機與重工索賠成本。",
          "• 完整台灣產地 Melt & Pour 溯源，符合歐盟 CBAM 申報要求（EU CBAM 與 UK CBAM 獨立運作；UK CBAM 已於 2027-01-01 生效，2027 Q1 法定參考 £10.33/tCO2e 買方自理）。"
        ].join("\n");
      } else if (d.scenario === "eur_fx") {
        body = [
          "理解近期歐元走勢對貴司當地貨幣成本造成壓力；惟我方原料與出口報價均以美元計價，現行成本基準已無單方面吸收匯差空間。",
          "建議以合理風險分擔維持跨季穩定供貨，而非採短期難以持續之降價。"
        ].join("\n");
      } else if (d.scenario === "include_lsd") {
        body = [
          "關於要求將目的港拆櫃費／LSD 納入鋼材報價，依我方標準 FOB／CIF 貿易條款，目的港卸貨、LSD、清關與內陸運費均由買方自理，以維持價格透明、避免當地費用變動造成混淆。"
        ].join("\n");
      } else {
        body = [
          `• 最新 EU TARIC（${eu.orderNo}｜${eu.qText}）：剩餘 ${eu.remMtText}（${eu.remPctText}，as_of ${eu.asOf}；未假設前季餘額已結轉）。`,
          "• EU CBAM 與 UK CBAM 為兩套獨立制度：UK CBAM 已於 2027-01-01 生效（2027 Q1 法定參考 £10.33/tCO2e，買方自理），不與 EU CBAM 混用。",
          "• 配額外關稅與任何適用 CBAM 費用除另有書面約定外，均由買方自理。"
        ].join("\n");
      }
      const close = concessionZh
        ? `${concessionZh}\n\n${isFirm ? "若未能配合交換條件，我方將維持原報價。" : "請確認貴司可配合之條件與船期，我方再向主管報核。"}`
        : (isFirm ? "因此本單仍建議維持現行報價，敬請協助確認預計裝船檔期。" : "若貴司可調整數量、交期或付款條件，我方樂意進一步評估彈性空間。");
      const krNote = "\n\n補充備註：若參考韓國對中國鍍鋅／彩塗案，CIF US$730 起僅屬「提案參考價，非最終核定價；2027/01/11 終判」。\n所有數值僅供商務討論參考，實際條件以雙方確認之訂單與 MTC 為準。";
      return `${header}\n\n${body}\n\n${close}${krNote}`;
    }

    // English draft
    const opening = `Dear ${cust},\n\nThank you for your feedback on our ${prod}${specPart} offer for ${qtyTxt} to ${port}.\nOur current offer is ${ourTxt} against your target of ${tgtTxt} (current gap: ${gapTxt}).\nPublic market reference: ${topBenchTxt}.`;
    let body = "";
    if (d.scenario === "low_cost_asia") {
      body = [
        "While we respect lower nominal offers from India or Vietnam, headline price alone does not reflect total landed risk and manufacturing yield:",
        "- Integrated blast-furnace steelmaking: Lower residual-element variation supports consistent stamping, forming, and coating adhesion (guaranteed values subject to confirmed specs and MTC).",
        "- Delivery and quality reliability: Predictable scheduling and lower claim/rework risk protect your line uptime.",
        "- Traceability & carbon regimes: Clear Taiwan-origin Melt & Pour documentation supports compliance. Note: EU CBAM and UK CBAM are separate regimes; UK CBAM entered into force on 2027-01-01 (Q1 2027 statutory rate £10.33/tCO2e, buyer's account)."
      ].join("\n");
    } else if (d.scenario === "eur_fx") {
      body = [
        "We understand EUR movements have added pressure on your local-currency landed cost. However, our export offers and core raw materials are USD-denominated, leaving limited room to absorb FX swings unilaterally.",
        "Balanced risk sharing helps ensure stable supply continuity rather than relying on short-term unsustainable discounts."
      ].join("\n");
    } else if (d.scenario === "include_lsd") {
      body = [
        "Regarding the request to include destination discharging / LSD charges within our steel offer, our standard FOB / CIF terms strictly separate mill price and ocean freight from destination port handling.",
        "All unloading, LSD, customs clearance, and local inland charges remain for buyer's account to maintain full pricing transparency and avoid exposure to local port tariff changes."
      ].join("\n");
    } else {
      body = [
        `Here is the latest factual EU quota and carbon-border distinction for your ${port} shipment:`,
        `- EU TARIC Category 2 (${eu.orderNo}｜${eu.qText}): ${eu.remMtText} remaining (${eu.remPctText}, as of ${eu.asOf}). Note: prior-quarter carryover is NOT assumed until officially published.`,
        "- EU CBAM vs. UK CBAM (separate regimes): UK CBAM has taken effect on 2027-01-01 (Q1 2027 statutory rate £10.33/tCO2e, buyer's account), independent of EU CBAM rules.",
        "- Out-of-quota duties and any applicable CBAM charges remain for buyer's account unless expressly agreed otherwise."
      ].join("\n");
    }
    const closing = concessionEn
      ? `${concessionEn}\n\n${isFirm ? "Absent these adjustments, we need to hold our quoted offer level." : "Please confirm which terms you can support so we can review internally."}`
      : (isFirm
        ? "Accordingly, we would like to maintain our current offer level and welcome your preferred shipment window."
        : "Rather than an outright base-price cut, we are open to discussing volume, shipment flexibility, or payment-term adjustments to narrow the gap.");
    const footer = "\n\nNote: For Korea vs. China GI/PPGI reference, CIF US$730/MT is a proposed reference price only (not final; final ruling expected 2027/01/11). All figures are for commercial discussion only; final terms are subject to mutually confirmed order sheets and MTC.\n\nBest regards,\nCSC International Sales Team (P15)";
    return `${opening}\n\n${body}\n\n${closing}${footer}`;
  }

  function buildExecutiveBrief() {
    const modeLabel = state.briefMode === "monthly" ? "月報重點" : "週報重點";
    const dailyDate = String(state.daily?.date || state.daily?.as_of || "").slice(0, 10) || "—";
    const dataThrough = String(state.daily?.data_through || "").slice(0, 10) || "—";
    const eu = getEuQuotaSnapshot();

    // 市場重點
    const highlights = Array.isArray(state.daily?.highlights) ? state.daily.highlights.slice(0, 3) : [];
    const hlLines = highlights.length > 0
      ? highlights.map((h, i) => `  ${i + 1}. ${String(h?.title || "").trim()}${h?.impact ? `｜影響：${String(h.impact).trim()}` : ""}`).join("\n")
      : "  • 尚無可用焦點資料（請確認 data/muse_daily.json 讀取狀態）";

    // 本機復盤 p15_winloss_records_v1（唯讀 fallback p15_winloss_v1）
    let wlRaw = readJsonLs(WINLOSS_KEY, null);
    let wlKeyUsed = WINLOSS_KEY;
    if (!Array.isArray(wlRaw) || wlRaw.length === 0) {
      const fb = readJsonLs(WINLOSS_FALLBACK_KEY, []);
      if (Array.isArray(fb) && fb.length > 0) { wlRaw = fb; wlKeyUsed = WINLOSS_FALLBACK_KEY; }
      else wlRaw = Array.isArray(wlRaw) ? wlRaw : [];
    }
    const wlList = wlRaw.filter(r => r && typeof r === "object");
    const wlWins = wlList.filter(r => r.status === "贏單").length;
    const wlLosses = wlList.filter(r => r.status === "丟單").length;
    const wlPending = wlList.filter(r => r.status === "議價中").length;
    const wlClosed = wlWins + wlLosses;
    const wlWinRate = wlClosed > 0 ? `${Math.round((wlWins / wlClosed) * 1000) / 10}%` : "—";
    const reasonCounts = {};
    wlList.filter(r => r.status === "丟單").forEach(r => {
      (Array.isArray(r.lossReasons) ? r.lossReasons : []).forEach(rs => {
        if (rs) reasonCounts[rs] = (reasonCounts[rs] || 0) + 1;
      });
    });
    const topReasons = Object.entries(reasonCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const reasonTxt = topReasons.length ? topReasons.map(([k, v]) => `${k}(${v})`).join("、") : "尚無紀錄";

    // 本機漏斗 p15_b2_funnel_cards_v1 各階段統計
    const fnRaw = readJsonLs(FUNNEL_CARDS_KEY, { cards: [] });
    const fnCards = fnRaw && typeof fnRaw === "object" && Array.isArray(fnRaw.cards) ? fnRaw.cards : [];
    const fnTotalMt = fnCards.reduce((s, c) => s + (c?.mt != null && Number.isFinite(Number(c.mt)) ? Number(c.mt) : 0), 0);
    const stageBreakdown = FUNNEL_STAGE_LABELS.map(st => {
      const sc = fnCards.filter(c => c.stage === st.key);
      const mt = sc.reduce((s, c) => s + (c?.mt != null && Number.isFinite(Number(c.mt)) ? Number(c.mt) : 0), 0);
      return `${st.label} ${sc.length}張/${Math.round(mt).toLocaleString("en-US")}MT`;
    }).join("｜");

    // 異議紀錄統計
    const objs = loadObjections();
    const objSummary = objs.length > 0
      ? `本機異議紀錄 ${objs.length} 筆（最近：${objs[0].date || "—"} ${objs[0].category || ""} → ${objs[0].outcome || ""}）`
      : "尚無紀錄";

    const focusHint = state.briefMode === "monthly"
      ? "本月聚焦：EU 新季配額結轉公告、UK CBAM 上路後買方文件口徑，以及韓中案 2027/01/11 終判後續走勢。"
      : "本週聚焦：Q1 配額內接單節奏、重點議價價差收斂與卡關大單（等 PSR／待 L/C）推進。";

    return [
      `【P15 主管 30 秒${modeLabel}｜基準日 ${dailyDate}】`,
      `資料截至：${dataThrough}`,
      "",
      "一、結論先行",
      `• ${focusHint}`,
      "",
      "二、配額與政策（EU / UK 嚴格分離）",
      `• EU Cat.2（${eu.orderNo}｜${eu.qText}）：剩餘 ${eu.remMtText}（${eu.remPctText}，as_of ${eu.asOf}；未假設前季餘額已結轉）`,
      "• UK CBAM：2027-01-01 已生效，2027 Q1 法定參考 £10.33/tCO2e（買方自理；與 EU CBAM 獨立）",
      "• 韓國對中國鍍鋅／彩塗案：具結提案參考價 CIF US$730 起（GI t≥1.0、≤Z120；非最終核定價，2027/01/11 終判）",
      "",
      `三、市場關鍵動態（data/muse_daily.json｜${dailyDate}）`,
      hlLines,
      "",
      "四、本機業務記憶與漏斗（唯讀彙整，無紀錄誠實顯示）",
      wlList.length > 0
        ? `• 復盤（${wlKeyUsed}）：總計 ${wlList.length} 筆（贏 ${wlWins}／丟 ${wlLosses}／議 ${wlPending}），贏單率 ${wlWinRate}；主要丟單原因：${reasonTxt}`
        : "• 復盤（p15_winloss_records_v1）：尚無紀錄（贏單率 —）",
      fnCards.length > 0
        ? `• 漏斗（${FUNNEL_CARDS_KEY}）：共 ${fnCards.length} 張／合計 ${Math.round(fnTotalMt).toLocaleString("en-US")} MT（${stageBreakdown}）`
        : "• 漏斗（p15_b2_funnel_cards_v1）：尚無紀錄（0 張｜0 MT）",
      `• 異議紀錄（${OBJECTIONS_KEY}）：${objSummary}`,
      "",
      "（註：本簡報稿不含底線價或未確認報價，對外寄送前請再依實況微調。）"
    ].join("\n");
  }

  async function loadPublicSources() {
    if (state.loading) return;
    state.loading = true;
    state.failedFiles = [];
    const t = Date.now();
    const fetchOne = async (url, label) => {
      try {
        const r = await fetch(`${url}?t=${t}`, { cache: "no-store" });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
      } catch (_) {
        state.failedFiles.push(label);
        return null;
      }
    };
    const [inds, daily] = await Promise.all([
      fetchOne("./data/muse_indicators.json", "muse_indicators.json"),
      fetchOne("./data/muse_daily.json", "muse_daily.json")
    ]);
    state.indicators = inds;
    state.daily = daily;
    state.loaded = true;
    state.loading = false;
    state.scriptDraft = buildScriptDraft();
    state.briefDraft = buildExecutiveBrief();
    render();
  }

  function renderLastObjectionReminderHtml() {
    const ck = normCust(state.deal.customer);
    if (!ck) return "";
    const hits = loadObjections().filter(o => normCust(o.customer) === ck);
    if (!hits.length) return "";
    const last = hits[0];
    return `
      <div class="rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex flex-wrap items-start justify-between gap-2">
        <div class="space-y-0.5 min-w-0">
          <div class="font-extrabold">🔔 上次異議提醒｜${esc(last.customer)}（${esc(last.date || "—")}｜結果：${esc(last.outcome || "—")}）</div>
          <div class="text-[11px] text-amber-900">理由分類：<b>${esc(last.category || "—")}</b>｜我方回應：${esc(last.response || "—")}</div>
        </div>
        <span class="px-2 py-0.5 rounded-full bg-white border border-amber-300 text-[10px] font-bold shrink-0">共 ${hits.length} 筆紀錄</span>
      </div>`;
  }

  function renderKpiStripHtml(math, eu) {
    return `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
        <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
          <div class="text-[10.5px] text-slate-500">目前價差（我 − 目）</div>
          <div class="text-base font-black font-mono ${math.gap != null && math.gap > 0 ? "text-rose-700" : (math.gap != null ? "text-emerald-700" : "text-slate-400")}">${math.gap != null ? `${math.gap > 0 ? "+" : ""}${fmtUsd(math.gap)}` : "—"}</div>
          <div class="text-[10px] text-slate-500">整單差額：${math.totalGap != null ? `${math.totalGap > 0 ? "+" : ""}${fmtUsd(math.totalGap, 0)}` : "—"}</div>
        </div>
        <div class="p-2.5 rounded-xl border ${math.floorInvalid ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-slate-50"}">
          <div class="text-[10.5px] text-slate-500">可讓價空間（僅本機）</div>
          <div class="text-base font-black font-mono ${math.floorInvalid ? "text-amber-900" : (math.room != null ? "text-blue-950" : "text-slate-400")}">${math.floorInvalid ? "⚠️ 異常" : (math.room != null ? fmtUsd(math.room) : "—")}</div>
          <div class="text-[10px] text-slate-500">${math.floorInvalid ? "底線高於報價" : (math.floor != null ? `底線 ${fmtUsd(math.floor)}（不可再降）` : "底線價未填")}</div>
        </div>
        <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
          <div class="text-[10.5px] text-slate-500">EU Cat.2 配額（${esc(eu.orderNo)}）</div>
          <div class="text-sm font-black font-mono text-emerald-900 truncate">${esc(eu.remMtText)}</div>
          <div class="text-[10px] text-slate-500 truncate">${esc(eu.qText)}｜${esc(eu.asOf)}</div>
        </div>
        <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
          <div class="text-[10.5px] text-slate-500">UK CBAM（與 EU 獨立）</div>
          <div class="text-sm font-black text-slate-900">2027-01-01 已生效</div>
          <div class="text-[10px] text-slate-600">Q1 £10.33/tCO2e 買方自理</div>
        </div>
      </div>`;
  }

  function renderConcessionMenuHtml(math) {
    if (math.floorInvalid) {
      return `<div class="rounded-xl border border-amber-400 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 font-bold">⚠️ 防呆提醒：我方底線價高於報價，請重新核對上方數值（已暫停計算三檔交換方案）。</div>`;
    }
    if (math.room == null) {
      return `<div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">請於上方輸入「我方 FOB 報價」與「我方底線價（僅存本機）」，系統即自動算出三檔讓步交換方案。</div>`;
    }
    const ggSet = new Set(Array.isArray(state.deal.giveGets) ? state.deal.giveGets : []);
    const tiersHtml = math.tiers.map(t => {
      const selected = Number(state.deal.selectedTier) === t.idx;
      return `
        <button type="button" data-e1-tier="${t.idx}" class="text-left p-3 rounded-xl border transition space-y-1 ${selected ? "border-blue-900 bg-blue-50 ring-1 ring-blue-900" : (t.isFloor ? "border-rose-300 bg-rose-50/40 hover:bg-rose-50" : "border-slate-200 bg-white hover:bg-slate-50")}">
          <div class="flex items-center justify-between gap-1">
            <span class="font-extrabold text-[11.5px] text-slate-900">${esc(t.label)}</span>
            ${t.isFloor ? `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9.5px] font-bold shrink-0">不可再降</span>` : ""}
          </div>
          <div class="text-base font-black font-mono text-blue-950">USD ${t.price.toFixed(2)}<span class="text-[10.5px] font-normal text-slate-500"> /MT</span></div>
          <div class="text-[10.5px] text-slate-600">較原報價讓步 −${fmtUsd(t.drop, 2)}/MT</div>
        </button>`;
    }).join("");

    const ggHtml = GIVE_GET_OPTIONS.map(g => {
      const active = ggSet.has(g.key);
      return `<button type="button" data-e1-gg="${esc(g.key)}" class="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${active ? "bg-indigo-700 text-white border-indigo-700" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}">${active ? "✓ " : ""}${esc(g.zh)}</button>`;
    }).join("");

    return `
      <div class="space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">${tiersHtml}</div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-bold text-slate-700 text-[11px]">要求客戶交換條件：</span>
            ${ggHtml}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="e1ApplyTierBtn" class="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold">帶入話術草稿</button>
            <button type="button" id="e1CopyTierBtn" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-[11px] font-bold">📋 複製交換方案</button>
          </div>
        </div>
      </div>`;
  }

  function render() {
    const mount = document.getElementById(MOUNT_ID);
    if (!mount) return;
    if (!state.scriptDraft) state.scriptDraft = buildScriptDraft();
    if (!state.briefDraft) state.briefDraft = buildExecutiveBrief();

    const d = state.deal;
    const math = computeDealMath();
    const eu = getEuQuotaSnapshot();
    const benches = getBenchmarkSnapshot();
    const objections = loadObjections();
    const custSuggestions = getCustomerSuggestions();

    const failBanner = state.failedFiles.length > 0
      ? `<div class="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-950 font-semibold">⚠️ 暫無法讀取公開檔：${esc(state.failedFiles.join("、"))}（非阻塞提示；缺少欄位以「—」誠實顯示）</div>`
      : "";

    const benchChips = benches.length > 0
      ? benches.map(b => `<span class="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[10.5px] font-mono text-slate-800 whitespace-nowrap">${esc(b.symbol)}: ${esc(b.text)} (${esc(b.asOf)})</span>`).join("")
      : `<span class="text-[11px] text-slate-500">暫無對應公開競品基準價</span>`;

    const scenarioBtns = SCENARIOS.map(sc => {
      const active = d.scenario === sc.key;
      return `<button type="button" data-e1-scenario="${esc(sc.key)}" class="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition ${active ? "bg-blue-900 text-white border-blue-900 shadow-sm" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}">${esc(sc.label)}</button>`;
    }).join("");

    const objRowsHtml = objections.length === 0
      ? `<div class="p-3 text-center text-[11px] text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-300">尚無本機異議紀錄</div>`
      : objections.slice(0, 12).map(o => `
          <div class="p-2.5 rounded-lg border border-slate-200 bg-white flex flex-wrap items-start justify-between gap-2 text-[11px]">
            <div class="space-y-0.5 min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-extrabold text-slate-900">${esc(o.customer || "未填客戶")}</span>
                <span class="font-mono text-[10px] text-slate-500">${esc(o.date || "—")}</span>
                <span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200 text-[10px] font-bold">${esc(o.category || "—")}</span>
                <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-300 text-[10px] font-bold">${esc(o.outcome || "—")}</span>
              </div>
              <div class="text-slate-700">${esc(o.response || "—")}</div>
            </div>
            <button type="button" data-e1-obj-del="${esc(o.id)}" class="text-slate-400 hover:text-rose-600 font-bold text-sm px-1">&times;</button>
          </div>`).join("");

    mount.innerHTML = `
      <!-- 頂部：這一單輸入區 + 上次異議提醒 -->
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3.5 max-w-full overflow-hidden">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded-full bg-indigo-900 text-amber-300 text-[10px] font-extrabold shrink-0">E-1 談判桌</span>
              <h2 class="text-base font-black text-slate-900">這一單的談判桌（Deal Desk & Executive Brief）</h2>
            </div>
            <p class="text-xs text-slate-500 mt-0.5">全部欄位選填，留空顯示 <code>—</code>／話術標記 <code>[待填]</code>；底線價與異議紀錄僅存本機 <code>localStorage</code>。</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[10px] font-bold text-slate-700 whitespace-nowrap">EU CBAM ≠ UK CBAM</span>
            <button type="button" id="e1ClearDealBtn" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[11px] font-bold">清空這一單</button>
          </div>
        </div>
        ${failBanner}
        <div id="e1LastObjectionBanner">${renderLastObjectionReminderHtml()}</div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">客戶（搜尋選取或手動輸入）</span>
            <input id="e1DealCustomer" type="text" list="e1CustomerDatalist" value="${esc(d.customer)}" placeholder="留空則話術標記 [待填]" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
            <datalist id="e1CustomerDatalist">${custSuggestions.map(n => `<option value="${esc(n)}"></option>`).join("")}</datalist>
          </label>
          <div class="space-y-0.5">
            <span class="block font-semibold text-slate-700">產品別</span>
            <div class="flex gap-1 pt-0.5">
              ${PRODUCTS.map(p => `<button type="button" data-e1-prod="${p}" class="flex-1 px-2 py-1.5 rounded-lg font-bold border ${d.product === p ? "bg-blue-900 text-white border-blue-900" : "bg-white text-slate-700 border-slate-300"}">${p}</button>`).join("")}
            </div>
          </div>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">我方 FOB 報價 (USD/MT)</span>
            <input id="e1DealOffer" type="number" min="0" step="0.5" value="${esc(d.ourOffer)}" placeholder="留空顯示 —" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">客戶目標價 (USD/MT)</span>
            <input id="e1DealTarget" type="number" min="0" step="0.5" value="${esc(d.targetPrice)}" placeholder="留空顯示 —" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">🔒 我方底線價 walk-away (USD/MT)</span>
            <input id="e1DealFloor" type="number" min="0" step="0.5" value="${esc(d.walkAway)}" placeholder="僅存本機 localStorage" class="w-full border border-amber-300 rounded-lg px-2.5 py-1.5 bg-amber-50/40 font-mono" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">數量 (MT)</span>
            <input id="e1DealQty" type="number" min="0" step="1" value="${esc(d.qtyMt)}" placeholder="選填" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">目的港</span>
            <input id="e1DealPort" type="text" value="${esc(d.destPort)}" placeholder="例：Antwerp / Hamburg" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">規格備註（選填）</span>
            <input id="e1DealSpec" type="text" value="${esc(d.spec)}" placeholder="例：DC01 1.0x1250mm" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
          </label>
        </div>

        <div id="e1KpiStripBox">${renderKpiStripHtml(math, eu)}</div>

        <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
          <span class="text-[10.5px] font-bold text-slate-600">公開競品基準價（唯讀）：</span>
          <div class="flex flex-nowrap overflow-x-auto gap-1.5 pb-0.5 max-w-full">${benchChips}</div>
        </div>
      </div>

      <!-- 區塊 ①：讓步交換菜單 -->
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3 text-xs max-w-full overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">🎛 區塊 ①｜讓步交換菜單（三檔交換方案・僅存本機）</h3>
            <p class="text-[11px] text-slate-500">底線價存於 <code>p15_e1_deal_v1</code>，絕不寫入公開 JSON；每降一檔需搭配要求客戶交換條件。</p>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-900 text-[10px] font-bold">不可再降底線防護</span>
        </div>
        <div id="e1ConcessionMenuBox">${renderConcessionMenuHtml(math)}</div>
      </div>

      <!-- 區塊 ②：四情境中英文話術生成器 -->
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3 text-xs max-w-full overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">💬 區塊 ②｜四情境話術生成器（自動帶入這一單數字）</h3>
            <p class="text-[11px] text-slate-500">缺欄明確標示 <code>[待填]</code>，絕不編造數字；韓國案保留「提案參考價，非最終核定價；2027/01/11 終判」。</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-e1-lang="en" class="px-2.5 py-1.5 rounded-lg font-bold border ${d.draftLang === "en" ? "bg-blue-900 text-white border-blue-900" : "bg-white text-slate-700 border-slate-300"}">英文信 (EN)</button>
            <button type="button" data-e1-lang="zh" class="px-2.5 py-1.5 rounded-lg font-bold border ${d.draftLang === "zh" ? "bg-blue-900 text-white border-blue-900" : "bg-white text-slate-700 border-slate-300"}">中文稿 (ZH)</button>
            <button type="button" id="e1CopyScriptBtn" class="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold shadow-sm whitespace-nowrap">📋 一鍵複製話術</button>
          </div>
        </div>
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex flex-nowrap overflow-x-auto sm:flex-wrap gap-1.5 pb-0.5">${scenarioBtns}</div>
          <div class="flex gap-1.5 shrink-0">
            <button type="button" data-e1-tone="firm" class="px-2.5 py-1 rounded-lg font-bold border ${d.tone === "firm" ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300"}">堅定守價</button>
            <button type="button" data-e1-tone="flex" class="px-2.5 py-1 rounded-lg font-bold border ${d.tone === "flex" ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300"}">有彈性交換條件</button>
          </div>
        </div>
        <textarea id="e1ScriptTextarea" rows="13" class="w-full border border-slate-300 rounded-xl p-3 bg-slate-50 font-mono text-[11.5px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500">${esc(state.scriptDraft)}</textarea>
      </div>

      <!-- 區塊 ③：異議紀錄回流 -->
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3 text-xs max-w-full overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">🧾 區塊 ③｜記一筆異議（回流提醒・僅存本機）</h3>
            <p class="text-[11px] text-slate-500">存於 <code>p15_e1_objections_v1</code>；下次在「這一單」選到同一客戶時，頂部自動顯示上次異議提醒。</p>
          </div>
          <button type="button" id="e1ClearObjectionsBtn" class="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-800 hover:bg-rose-50 font-bold text-[11px]">清空測試紀錄</button>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-end bg-slate-50 p-3 rounded-xl border border-slate-200">
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">客戶</span>
            <input id="e1ObjCustomer" type="text" value="${esc(d.customer)}" placeholder="預設帶入這一單" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">日期</span>
            <input id="e1ObjDate" type="date" value="${esc(state.objDate)}" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-mono" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">殺價理由（四情境）</span>
            <select id="e1ObjCat" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-semibold">
              ${SCENARIOS.map(sc => `<option value="${esc(sc.label)}" ${state.objCategory === sc.label ? "selected" : ""}>${esc(sc.label)}</option>`).join("")}
            </select>
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">結果</span>
            <select id="e1ObjOutcome" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-semibold">
              ${OBJECTION_OUTCOMES.map(oc => `<option value="${esc(oc)}" ${state.objOutcome === oc ? "selected" : ""}>${esc(oc)}</option>`).join("")}
            </select>
          </label>
          <button type="button" id="e1SaveObjBtn" class="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-bold shadow-sm">＋ 記一筆異議</button>
          <label class="block space-y-0.5 sm:col-span-2 lg:col-span-5">
            <span class="font-semibold text-slate-700">我方回應摘要</span>
            <input id="e1ObjResp" type="text" value="${esc(state.objResponse)}" placeholder="例：守住原報價並強調台灣產地溯源與交期穩定" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
          </label>
        </div>
        <div class="space-y-1.5 max-h-60 overflow-y-auto">${objRowsHtml}</div>
      </div>

      <!-- 區塊 ④：主管簡報吃真實事件 -->
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3 text-xs max-w-full overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">📑 區塊 ④｜30 秒主管週報／月報簡報稿（真實資料彙整）</h3>
            <p class="text-[11px] text-slate-500">彙整 <code>p15_winloss_records_v1</code>、<code>p15_b2_funnel_cards_v1</code>、<code>eu_taric_cat2</code> 與 <code>muse_daily.json</code>。</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-e1-brief-mode="weekly" class="px-2.5 py-1.5 rounded-lg font-bold border ${state.briefMode === "weekly" ? "bg-indigo-900 text-white border-indigo-900" : "bg-white text-slate-700 border-slate-300"}">週報重點</button>
            <button type="button" data-e1-brief-mode="monthly" class="px-2.5 py-1.5 rounded-lg font-bold border ${state.briefMode === "monthly" ? "bg-indigo-900 text-white border-indigo-900" : "bg-white text-slate-700 border-slate-300"}">月報重點</button>
            <button type="button" id="e1RegenBriefBtn" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold">🔄 重新彙整產生草稿</button>
            <button type="button" id="e1CopyBriefBtn" class="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold shadow-sm">📋 一鍵複製簡報稿</button>
          </div>
        </div>
        <textarea id="e1BriefTextarea" rows="15" class="w-full border border-slate-300 rounded-xl p-3 bg-slate-50 text-[12px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500">${esc(state.briefDraft)}</textarea>
      </div>
    `;

    bindEvents(mount);
    if (!state.loaded && !state.loading) {
      loadPublicSources();
    }
  }

  function bindEvents(mount) {
    const syncDealLive = () => {
      saveDeal();
      const math = computeDealMath();
      const eu = getEuQuotaSnapshot();
      const kpi = document.getElementById("e1KpiStripBox");
      if (kpi) kpi.innerHTML = renderKpiStripHtml(math, eu);
      const menu = document.getElementById("e1ConcessionMenuBox");
      if (menu) {
        menu.innerHTML = renderConcessionMenuHtml(math);
        bindConcessionEvents(menu);
      }
      const rem = document.getElementById("e1LastObjectionBanner");
      if (rem) rem.innerHTML = renderLastObjectionReminderHtml();
      const objCust = document.getElementById("e1ObjCustomer");
      if (objCust && document.activeElement !== objCust) objCust.value = state.deal.customer;
      state.scriptDraft = buildScriptDraft();
      const ta = document.getElementById("e1ScriptTextarea");
      if (ta) ta.value = state.scriptDraft;
    };

    const bindConcessionEvents = (container) => {
      container.querySelectorAll("[data-e1-tier]").forEach(btn => {
        btn.addEventListener("click", () => {
          const t = Number(btn.dataset.e1Tier) || 0;
          state.deal.selectedTier = state.deal.selectedTier === t ? 0 : t;
          saveDeal();
          syncDealLive();
        });
      });
      container.querySelectorAll("[data-e1-gg]").forEach(btn => {
        btn.addEventListener("click", () => {
          const k = btn.dataset.e1Gg;
          if (!k) return;
          const set = new Set(Array.isArray(state.deal.giveGets) ? state.deal.giveGets : []);
          if (set.has(k)) set.delete(k); else set.add(k);
          state.deal.giveGets = Array.from(set);
          saveDeal();
          syncDealLive();
        });
      });
      container.querySelector("#e1ApplyTierBtn")?.addEventListener("click", () => {
        state.scriptDraft = buildScriptDraft();
        const ta = document.getElementById("e1ScriptTextarea");
        if (ta) {
          ta.value = state.scriptDraft;
          ta.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        toast("✅ 已將選定交換方案帶入話術草稿");
      });
      container.querySelector("#e1CopyTierBtn")?.addEventListener("click", () => {
        const line = buildConcessionLine(state.deal.draftLang);
        if (!line) { toast("⚠️ 請先點選讓步檔次或勾選交換條件"); return; }
        copyPlainText(line, "讓步交換方案");
      });
    };

    bindConcessionEvents(mount);

    const bindField = (id, key) => {
      mount.querySelector(`#${id}`)?.addEventListener("input", (e) => {
        state.deal[key] = e.target.value;
        syncDealLive();
      });
    };
    bindField("e1DealCustomer", "customer");
    bindField("e1DealOffer", "ourOffer");
    bindField("e1DealTarget", "targetPrice");
    bindField("e1DealFloor", "walkAway");
    bindField("e1DealQty", "qtyMt");
    bindField("e1DealPort", "destPort");
    bindField("e1DealSpec", "spec");

    mount.querySelectorAll("[data-e1-prod]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.deal.product = btn.dataset.e1Prod || "CR";
        saveDeal();
        state.scriptDraft = buildScriptDraft();
        render();
      });
    });

    mount.querySelectorAll("[data-e1-scenario]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.deal.scenario = btn.dataset.e1Scenario || "low_cost_asia";
        saveDeal();
        state.scriptDraft = buildScriptDraft();
        render();
      });
    });

    mount.querySelectorAll("[data-e1-tone]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.deal.tone = btn.dataset.e1Tone === "flex" ? "flex" : "firm";
        saveDeal();
        state.scriptDraft = buildScriptDraft();
        render();
      });
    });

    mount.querySelectorAll("[data-e1-lang]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.deal.draftLang = btn.dataset.e1Lang === "zh" ? "zh" : "en";
        saveDeal();
        state.scriptDraft = buildScriptDraft();
        render();
      });
    });

    mount.querySelector("#e1ClearDealBtn")?.addEventListener("click", () => {
      state.deal = defaultDeal();
      saveDeal();
      state.scriptDraft = buildScriptDraft();
      render();
      toast("🧹 已清空這一單草稿");
    });

    mount.querySelector("#e1ScriptTextarea")?.addEventListener("input", (e) => {
      state.scriptDraft = e.target.value;
    });
    mount.querySelector("#e1BriefTextarea")?.addEventListener("input", (e) => {
      state.briefDraft = e.target.value;
    });

    mount.querySelector("#e1CopyScriptBtn")?.addEventListener("click", () => {
      const ta = mount.querySelector("#e1ScriptTextarea");
      copyPlainText(ta ? ta.value : state.scriptDraft, state.deal.draftLang === "zh" ? "中文話術稿" : "英文回覆信");
    });

    // 異議紀錄表單
    mount.querySelector("#e1SaveObjBtn")?.addEventListener("click", () => {
      const customer = String(document.getElementById("e1ObjCustomer")?.value || "").trim();
      const date = String(document.getElementById("e1ObjDate")?.value || todayIso()).trim();
      const category = String(document.getElementById("e1ObjCat")?.value || SCENARIOS[0].label);
      const outcome = String(document.getElementById("e1ObjOutcome")?.value || "議價中");
      const response = String(document.getElementById("e1ObjResp")?.value || "").trim();
      if (!customer) { toast("⚠️ 請填寫客戶名稱"); return; }
      const list = loadObjections();
      list.unshift({
        id: `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        customer, date, category, response, outcome,
        createdAt: new Date().toISOString()
      });
      if (saveObjections(list)) {
        state.objResponse = "";
        state.briefDraft = buildExecutiveBrief();
        toast("✅ 已記錄異議（僅存本機）");
        render();
      }
    });

    mount.querySelectorAll("[data-e1-obj-del]").forEach(btn => {
      btn.addEventListener("click", () => {
        const list = loadObjections().filter(o => o.id !== btn.dataset.e1ObjDel);
        if (saveObjections(list)) {
          state.briefDraft = buildExecutiveBrief();
          toast("🗑️ 已刪除該筆異議紀錄");
          render();
        }
      });
    });

    const clearObjBtn = mount.querySelector("#e1ClearObjectionsBtn");
    if (clearObjBtn) {
      let armed = false;
      let resetTimer = null;
      const disarm = () => {
        armed = false;
        if (resetTimer) { clearTimeout(resetTimer); resetTimer = null; }
        clearObjBtn.textContent = "清空測試紀錄";
        clearObjBtn.className = "px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-800 hover:bg-rose-50 font-bold text-[11px]";
      };
      clearObjBtn.addEventListener("click", () => {
        if (!armed) {
          armed = true;
          clearObjBtn.textContent = "確認清空？（再點一次）";
          clearObjBtn.className = "px-2.5 py-1 rounded-lg bg-rose-600 border border-rose-700 text-white hover:bg-rose-700 font-bold text-[11px] shadow-sm";
          resetTimer = setTimeout(disarm, 3000);
          return;
        }
        disarm();
        if (saveObjections([])) {
          state.briefDraft = buildExecutiveBrief();
          toast("已清空所有異議紀錄");
          render();
        }
      });
    }

    // 主管簡報
    mount.querySelectorAll("[data-e1-brief-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.briefMode = btn.dataset.e1BriefMode === "monthly" ? "monthly" : "weekly";
        state.briefDraft = buildExecutiveBrief();
        render();
      });
    });

    mount.querySelector("#e1RegenBriefBtn")?.addEventListener("click", () => {
      state.loaded = false;
      state.briefDraft = buildExecutiveBrief();
      loadPublicSources();
      toast("🔄 正在重新彙整最新公開與本機資料");
    });

    mount.querySelector("#e1CopyBriefBtn")?.addEventListener("click", () => {
      const ta = mount.querySelector("#e1BriefTextarea");
      copyPlainText(ta ? ta.value : state.briefDraft, "主管簡報稿");
    });
  }

  window.E1PlaybookBrief = {
    render,
    refresh: () => {
      state.loaded = false;
      return loadPublicSources();
    },
    buildScriptDraft,
    buildExecutiveBrief,
    getKeys: () => ({ deal: DEAL_KEY, objections: OBJECTIONS_KEY })
  };
})();
