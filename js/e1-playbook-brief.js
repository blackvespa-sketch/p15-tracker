/**
 * E-1 談判匯報（Playbook & Executive Brief）
 * 版本：V6.62-A (?v=20270101-e1v1)
 * 原則：
 *  1. 唯讀讀取公開資料（./data/muse_indicators.json、./data/muse_daily.json，cache: "no-store"）
 *     與本機私有紀錄（p15_winloss_records_v1、p15_b2_funnel_cards_v1，全程 try/catch 唯讀）。
 *  2. 絕不修改任何 data/*.json 或 localStorage 內容；嚴禁寫死未確認報價、碳排係數或真實客戶名。
 *  3. 嚴格分離 EU CBAM 與 UK CBAM；不假設 EU 配額前季餘額已結轉。
 *  4. 韓國對中國案若提及 CIF US$730，強制保留「提案參考價，非最終核定價；2027/01/11 終判」。
 */
(function () {
  "use strict";

  const MOUNT_ID = "view-e1-playbook";
  const WINLOSS_KEY = "p15_winloss_records_v1";
  const FUNNEL_CARDS_KEY = "p15_b2_funnel_cards_v1";

  const SCENARIOS = [
    { key: "low_cost_asia", label: "印度／越南低價競爭" },
    { key: "eur_fx", label: "歐元貶值壓價" },
    { key: "include_lsd", label: "要求含 LSD 拆櫃費" },
    { key: "eu_quota_cbam", label: "歐盟配額／CBAM 疑慮" }
  ];

  const state = {
    scenario: "low_cost_asia",
    tone: "firm", // "firm" | "flex"
    customerName: "",
    spec: "",
    priceGap: "",
    emailDraft: "",
    briefMode: "weekly", // "weekly" | "monthly"
    briefDraft: "",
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

  function parseOptionalGap(raw) {
    const s = String(raw == null ? "" : raw).trim().replace(/,/g, "");
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function buildEmailDraft() {
    const greeting = state.customerName.trim() || "Valued Partner";
    const specTxt = state.spec.trim();
    const specClause = specTxt ? ` for ${specTxt}` : "";
    const gapVal = parseOptionalGap(state.priceGap);
    const gapClause = gapVal != null
      ? ` We acknowledge the indicated target gap of approximately USD ${gapVal.toLocaleString("en-US")}/MT.`
      : "";
    const isFirm = state.tone === "firm";
    const eu = getEuQuotaSnapshot();

    const opening = `Dear ${greeting},\n\nThank you for your candid feedback regarding our latest offer${specClause}.${gapClause}`;
    let body = "";
    let closing = "";

    if (state.scenario === "low_cost_asia") {
      body = [
        "While we respect alternative offers from lower-cost origins such as India or Vietnam, comparing nominal FOB/CFR price alone does not reflect total landed risk and manufacturing cost:",
        "- Integrated blast-furnace steelmaking: Lower residual-element variation supports more consistent stamping, forming, and coating adhesion compared with higher-impurity routes (final guaranteed values remain subject to confirmed specifications and MTC).",
        "- Delivery and quality reliability: Consistent scheduling and lower claim/rework exposure help protect your downstream press-line uptime.",
        "- CBAM and origin compliance: Clear Taiwan-origin Melt & Pour traceability supports EU CBAM reporting requirements (note: EU CBAM and UK CBAM are separate regimes; UK CBAM has taken effect on 2027-01-01)."
      ].join("\n");
      closing = isFirm
        ? "Accordingly, we would like to maintain our current offer level, reflecting full origin traceability, quality consistency, and reliable shipment execution. Please let us know your preferred shipment window so we can secure allocation."
        : "Rather than reducing base pricing outright, we are open to discussing order consolidation, shipment flexibility, or payment-term adjustments to narrow the effective gap. Please share your committed tonnage and target delivery schedule for review.";
    } else if (state.scenario === "eur_fx") {
      body = [
        "We fully understand that recent EUR weakness has added pressure on your local-currency landed cost. However, our export offers and core raw-material inputs are denominated in USD, and current market cost floors leave limited room to absorb currency swings on a unilateral basis.",
        "For reference, fair risk sharing helps keep supply continuity stable across quarters rather than relying on short-term unsustainable discounts."
      ].join("\n");
      closing = isFirm
        ? "Therefore, we need to hold our USD-denominated offer basis as quoted. If helpful, we can shorten quote validity to allow swift confirmation upon your internal FX hedging review."
        : "To support your budget planning under current FX conditions, we can review structured options—such as volume commitment across consecutive shipments, specification harmonization, or mutually agreed payment terms—subject to final management confirmation.";
    } else if (state.scenario === "include_lsd") {
      body = [
        "Regarding the request to include destination discharging / LSD (Landing, Storage, and Delivery) charges within our offer, our standard commercial policy maintains strict pricing transparency by separating ocean freight from destination port handling.",
        "Under standard FOB / CIF terms, all destination-side unloading, LSD, customs clearance, and local inland charges remain for buyer's account. Bundling variable port charges into mill offers creates unnecessary pricing ambiguity and exposure to local tariff changes."
      ].join("\n");
      closing = isFirm
        ? "Please confirm acceptance of our standard FOB / CIF boundary so we can finalize the quotation cleanly without embedded destination surcharges."
        : "While we cannot include LSD within the base steel price, our logistics team can share non-binding reference information from forwarders where available, or coordinate shipment documentation closely with your nominated broker to streamline clearance.";
    } else {
      const quotaLine = eu.loaded
        ? `- Latest EU TARIC reference (${eu.orderNo}｜${eu.qText}): ${eu.remMtText} remaining (${eu.remPctText}), as of ${eu.asOf}. Note: prior-quarter carryover is NOT assumed until officially published by EU TARIC.`
        : "- Latest EU TARIC Category 2 quota balance is temporarily unavailable in this view; please verify directly on EU TARIC before booking. Prior-quarter carryover is NOT assumed.";
      body = [
        "We understand your focus on quota certainty and carbon-border compliance for upcoming arrivals. Here is the current factual regulatory distinction:",
        quotaLine,
        "- EU CBAM vs. UK CBAM (separate regimes): EU CBAM applies to imports into the EU under EU rules, while UK CBAM operates independently under UK legislation (effective 2027-01-01; Q1 2027 statutory rate £10.33/tCO2e, buyer's account). Exact carbon liabilities depend on verified documentation and applicable legislation—no unverified emission factor is assumed in this offer.",
        "- Out-of-quota duties and any applicable CBAM charges remain for buyer's account unless expressly agreed otherwise."
      ].join("\n");
      closing = isFirm
        ? "To stay well ahead of quota depletion risk, we recommend confirming tonnage and shipment timing promptly so our team can align vessel scheduling with your customs clearance plan."
        : "We can coordinate flexible shipment splits or prioritize high-value grades within your planned arrival quarter, subject to quota availability and confirmed documentation schedules.";
    }

    const signOff = "\n\nNote: All figures and regulatory notes are for commercial discussion only; actual terms and specifications remain subject to mutually confirmed order sheets and MTC.\n\nBest regards,\nCSC International Sales Team (P15)";
    return `${opening}\n\n${body}\n\n${closing}${signOff}`;
  }

  function readLocalJsonSafe(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function buildExecutiveBrief() {
    const modeLabel = state.briefMode === "monthly" ? "月報重點" : "週報重點";
    const dailyDate = String(state.daily?.date || state.daily?.as_of || "").slice(0, 10) || "—";
    const dataThrough = String(state.daily?.data_through || "").slice(0, 10) || "—";
    const eu = getEuQuotaSnapshot();

    // 市場動態前 3 則關鍵焦點
    const highlights = Array.isArray(state.daily?.highlights) ? state.daily.highlights.slice(0, 3) : [];
    const hlLines = highlights.length > 0
      ? highlights.map((h, i) => `  ${i + 1}. ${String(h?.title || "").trim()}${h?.impact ? `｜影響：${String(h.impact).trim()}` : ""}`).join("\n")
      : "  • 尚無可用焦點資料（請確認 data/muse_daily.json 讀取狀態）";

    // 本機私有記憶（唯讀）
    const wlRaw = readLocalJsonSafe(WINLOSS_KEY, []);
    const wlList = Array.isArray(wlRaw) ? wlRaw.filter(r => r && typeof r === "object") : [];
    const wlWins = wlList.filter(r => r.status === "贏單").length;
    const wlLosses = wlList.filter(r => r.status === "丟單").length;
    const wlPending = wlList.filter(r => r.status === "議價中").length;
    const wlClosed = wlWins + wlLosses;
    const wlWinRate = wlClosed > 0 ? `${Math.round((wlWins / wlClosed) * 1000) / 10}%` : "—";

    const fnRaw = readLocalJsonSafe(FUNNEL_CARDS_KEY, { cards: [] });
    const fnCards = fnRaw && typeof fnRaw === "object" && Array.isArray(fnRaw.cards) ? fnRaw.cards : [];
    const fnMt = fnCards.reduce((s, c) => s + (c?.mt != null && Number.isFinite(Number(c.mt)) ? Number(c.mt) : 0), 0);

    const focusHint = state.briefMode === "monthly"
      ? "本月管理聚焦：確認新季 EU 配額結轉公告、UK CBAM 上路後買方文件口徑，以及韓中案 2027/01/11 終判後續價格變化。"
      : "本週管理聚焦：追蹤 Q1 配額內接單節奏、關鍵客戶議價價差收斂，與卡關大單（等 PSR／待 L/C）推進。";

    return [
      `【P15 主管 30 秒${modeLabel}｜基準日 ${dailyDate}】`,
      `資料截至：${dataThrough}`,
      "",
      "一、結論先行",
      `• ${focusHint}`,
      "",
      "二、配額與政策（EU / UK 嚴格分離）",
      `• EU Cat.2 配額（${eu.orderNo}｜${eu.qText}）：剩餘 ${eu.remMtText}（${eu.remPctText}，as_of ${eu.asOf}；未假設前季餘額已結轉）`,
      "• UK CBAM：2027-01-01 已正式生效，2027 Q1 法定參考 £10.33/tCO2e（買方自理；與 EU CBAM 獨立運作）",
      "• 韓國對中國鍍鋅／彩塗案：具結提案參考價 CIF US$730 起（GI t≥1.0、≤Z120；非最終核定價，2027/01/11 終判）",
      "",
      `三、市場關鍵動態（來源：data/muse_daily.json｜${dailyDate}）`,
      hlLines,
      "",
      "四、業務復盤與大單便利貼（本機私有唯讀彙整）",
      wlList.length > 0
        ? `• A-3 復盤紀錄（p15_winloss_records_v1）：共 ${wlList.length} 筆（贏 ${wlWins}／丟 ${wlLosses}／議 ${wlPending}），贏單率 ${wlWinRate}`
        : "• A-3 復盤紀錄：尚無紀錄（贏單率 —）",
      fnCards.length > 0
        ? `• B-2 卡關便利貼（p15_b2_funnel_cards_v1）：共 ${fnCards.length} 張，合計 ${Math.round(fnMt).toLocaleString("en-US")} MT`
        : "• B-2 卡關便利貼：尚無紀錄（0 張｜0 MT）",
      "",
      "（註：本簡報稿不含未確認報價或客戶機密資訊，對外寄送前請再依實況微調。）"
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
    state.emailDraft = buildEmailDraft();
    state.briefDraft = buildExecutiveBrief();
    render();
  }

  function render() {
    const mount = document.getElementById(MOUNT_ID);
    if (!mount) return;
    if (!state.emailDraft) state.emailDraft = buildEmailDraft();
    if (!state.briefDraft) state.briefDraft = buildExecutiveBrief();

    const eu = getEuQuotaSnapshot();
    const failBanner = state.failedFiles.length > 0
      ? `<div class="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-950 font-semibold">⚠️ 暫無法讀取公開檔：${esc(state.failedFiles.join("、"))}（非阻塞提示；缺少欄位以「—」誠實顯示）</div>`
      : "";

    const scenarioBtns = SCENARIOS.map(sc => {
      const active = state.scenario === sc.key;
      return `<button type="button" data-e1-scenario="${esc(sc.key)}" class="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition ${active ? "bg-blue-900 text-white border-blue-900 shadow-sm" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}">${esc(sc.label)}</button>`;
    }).join("");

    mount.innerHTML = `
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-2">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded-full bg-indigo-900 text-amber-300 text-[10px] font-extrabold shrink-0">E-1 談判匯報</span>
              <h2 class="text-base font-black text-slate-900">異議攻防話術與主管匯報生成器（Playbook & Executive Brief）</h2>
            </div>
            <p class="text-xs text-slate-500 mt-1">唯讀連動公開配額與日報＋本機復盤／便利貼統計；不寫死未確認報價、碳排係數或真實客戶名。</p>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[10px] font-bold text-slate-700 whitespace-nowrap shrink-0">EU CBAM ≠ UK CBAM</span>
        </div>
        ${failBanner}
      </div>

      <!-- 區塊 ①：異議攻防話術生成器 -->
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3.5 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">💬 區塊 ①｜異議攻防話術生成器（商務英文回覆信）</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">EU Cat.2 最新唯讀快照：<b>${esc(eu.qText)}</b>｜剩餘 <b>${esc(eu.remMtText)}</b>（as_of ${esc(eu.asOf)}；不假設前季結轉）</p>
          </div>
          <button type="button" id="e1CopyEmailBtn" class="px-3.5 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold shadow-sm whitespace-nowrap">📋 一鍵複製英文信</button>
        </div>

        <div class="space-y-1.5">
          <div class="font-bold text-slate-700">1. 選擇殺價／異議情境（單選）</div>
          <div class="flex flex-nowrap overflow-x-auto sm:flex-wrap gap-1.5 pb-1">${scenarioBtns}</div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">客戶稱呼（留空用 Valued Partner）</span>
            <input id="e1CustomerInput" type="text" value="${esc(state.customerName)}" placeholder="例：Mr. Smith" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">產品規格（選填）</span>
            <input id="e1SpecInput" type="text" value="${esc(state.spec)}" placeholder="例：CR DC01 1.0x1250mm" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
          </label>
          <label class="block space-y-0.5">
            <span class="font-semibold text-slate-700">目標價差 USD/MT（空白不硬轉 0）</span>
            <input id="e1GapInput" type="number" min="0" step="1" value="${esc(state.priceGap)}" placeholder="選填" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
          </label>
          <div class="space-y-0.5">
            <span class="block font-semibold text-slate-700">語氣切換</span>
            <div class="flex gap-1.5 pt-0.5">
              <button type="button" data-e1-tone="firm" class="flex-1 px-2.5 py-1.5 rounded-lg font-bold border ${state.tone === "firm" ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300"}">堅定守價</button>
              <button type="button" data-e1-tone="flex" class="flex-1 px-2.5 py-1.5 rounded-lg font-bold border ${state.tone === "flex" ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300"}">有彈性交換條件</button>
            </div>
          </div>
        </div>

        <textarea id="e1EmailTextarea" rows="13" class="w-full border border-slate-300 rounded-xl p-3 bg-slate-50 font-mono text-[11.5px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500">${esc(state.emailDraft)}</textarea>
      </div>

      <!-- 區塊 ②：30 秒主管週報／月報簡報稿 -->
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">📑 區塊 ②｜30 秒主管週報／月報簡報稿</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">自動唯讀彙整配額／政策、日報焦點與本機復盤／便利貼統計；可於下方自由微調後複製。</p>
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
    const emailTa = mount.querySelector("#e1EmailTextarea");
    const briefTa = mount.querySelector("#e1BriefTextarea");

    const regenerateEmail = () => {
      state.emailDraft = buildEmailDraft();
      if (emailTa) emailTa.value = state.emailDraft;
    };

    mount.querySelectorAll("[data-e1-scenario]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.scenario = btn.dataset.e1Scenario || "low_cost_asia";
        state.emailDraft = buildEmailDraft();
        render();
      });
    });

    mount.querySelectorAll("[data-e1-tone]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.tone = btn.dataset.e1Tone === "flex" ? "flex" : "firm";
        state.emailDraft = buildEmailDraft();
        render();
      });
    });

    mount.querySelector("#e1CustomerInput")?.addEventListener("input", (e) => {
      state.customerName = e.target.value;
      regenerateEmail();
    });
    mount.querySelector("#e1SpecInput")?.addEventListener("input", (e) => {
      state.spec = e.target.value;
      regenerateEmail();
    });
    mount.querySelector("#e1GapInput")?.addEventListener("input", (e) => {
      state.priceGap = e.target.value;
      regenerateEmail();
    });
    emailTa?.addEventListener("input", () => {
      state.emailDraft = emailTa.value;
    });
    briefTa?.addEventListener("input", () => {
      state.briefDraft = briefTa.value;
    });

    mount.querySelector("#e1CopyEmailBtn")?.addEventListener("click", () => {
      const txt = emailTa ? emailTa.value : state.emailDraft;
      copyPlainText(txt, "英文回覆信");
    });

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
      const txt = briefTa ? briefTa.value : state.briefDraft;
      copyPlainText(txt, "主管簡報稿");
    });
  }

  window.E1PlaybookBrief = {
    render,
    refresh: () => {
      state.loaded = false;
      return loadPublicSources();
    },
    buildEmailDraft,
    buildExecutiveBrief
  };
})();
