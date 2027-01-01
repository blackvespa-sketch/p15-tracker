/**
 * P15 Win/Loss 復盤追蹤 ＋ B-1 客戶 360° 帳戶記憶 ＋ B-2 訂單卡關漏斗視角
 * 版本：V6.59.1-A (?v=20270101-wlf2)
 * 原則：
 *  1. 全本機私有 localStorage 儲存（try/catch）：
 *     - p15_winloss_records_v1  : A-3 贏單／丟單復盤紀錄（Array）
 *     - p15_b2_funnel_cards_v1  : B-2 訂單卡關漏斗卡片看板（{ cards: [...] }，與舊版手動統計 p15_b2_funnel_v1 完全獨立）
 *  2. 公開倉脫敏原則：嚴禁寫死任何真實客戶名稱、歷史成交價或內部備註。
 *  3. 空值防呆：未填報價／目標價存 null（絕不轉 0）；無結案顯示贏單率「—」；無雙價顯示平均價差「—」。
 *  4. 響應式：漏斗看板與所有表單外層包覆 overflow-x-auto，相容 360px 手機窄版。
 */
(function () {
  "use strict";

  const WINLOSS_KEY = "p15_winloss_records_v1";
  const FUNNEL_CARDS_KEY = "p15_b2_funnel_cards_v1";
  const LEGACY_FUNNEL_KEY = "p15_b2_funnel_v1"; // 僅供單次唯讀遷移，絕不寫入或覆蓋

  const PRODUCTS = ["CR", "HR", "GI", "EG", "ES", "SPP"];
  const STATUSES = ["議價中", "贏單", "丟單"];
  const LOSS_REASONS = ["價格偏高", "交期過長", "配額/關稅", "匯率", "規格/PSR", "付款條件", "其他"];

  // 對齊 D-1 12 家代表鋼廠清單（純公開名稱，無報價或評語）
  const D1_MILLS_LIST = [
    "Nippon Steel（日本）",
    "JFE（日本）",
    "POSCO（韓國）",
    "Hyundai Steel（韓國）",
    "寶鋼 Baosteel（中國）",
    "鞍鋼 Ansteel（中國）",
    "JSW（印度）",
    "Tata Steel（印度）",
    "河靜 FHS（越南）",
    "和發 HPG（越南）",
    "ArcelorMittal（歐洲本土）",
    "Nucor（美國本土）"
  ];

  // 6 階段卡關漏斗（與 p15-wishlist-upgrades.js 鍵名完全相容）
  const FUNNEL_STAGES = [
    { key: "rfq", label: "詢單", hdrCls: "bg-slate-700 text-white" },
    { key: "quoted", label: "已報價", hdrCls: "bg-blue-700 text-white" },
    { key: "psr", label: "等 PSR", hdrCls: "bg-amber-500 text-slate-950" },
    { key: "lc", label: "待開 L/C", hdrCls: "bg-orange-600 text-white" },
    { key: "prod", label: "排產", hdrCls: "bg-indigo-700 text-white" },
    { key: "ship", label: "裝船倒數", hdrCls: "bg-emerald-700 text-white" }
  ];

  const uiState = {
    a3Open: false,
    b2Open: false,
    editingWlId: null,
    wlFormStatus: "議價中",
    wlFormReasons: [],
    wlFilterStatus: "ALL",
    wlFilterText: ""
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
    let el = document.getElementById("p15WlfToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "p15WlfToast";
      el.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:8px 16px;border-radius:999px;font-size:12px;font-weight:700;z-index:9999;box-shadow:0 8px 24px rgba(15,23,42,.35);transition:opacity .2s;";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2200);
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function parseOptionalNonNeg(raw) {
    const s = String(raw == null ? "" : raw).trim().replace(/,/g, "");
    if (!s) return { ok: true, value: null };
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0) return { ok: false, value: null };
    return { ok: true, value: n };
  }

  function fmtUsd(n) {
    if (n == null || !Number.isFinite(n)) return "—";
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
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

  // ==================== Data Accessors ====================
  function readWinLossRecords() {
    const raw = readJsonLs(WINLOSS_KEY, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(r => r && typeof r === "object" && r.id);
  }

  function saveWinLossRecords(list) {
    return writeJsonLs(WINLOSS_KEY, Array.isArray(list) ? list : []);
  }

  function migrateLegacyFunnelCardsOnce() {
    try {
      if (localStorage.getItem(FUNNEL_CARDS_KEY) !== null) return;
      const legacy = readJsonLs(LEGACY_FUNNEL_KEY, null);
      if (legacy && typeof legacy === "object" && !Array.isArray(legacy) && Array.isArray(legacy.cards) && legacy.cards.length > 0) {
        writeJsonLs(FUNNEL_CARDS_KEY, { cards: legacy.cards.slice() });
      }
    } catch (_) {}
  }

  function readFunnelStore() {
    const raw = readJsonLs(FUNNEL_CARDS_KEY, { cards: [] });
    if (Array.isArray(raw)) return { cards: raw };
    const cards = raw && typeof raw === "object" && Array.isArray(raw.cards) ? raw.cards : [];
    return { cards };
  }

  function saveFunnelStore(store) {
    const cards = store && typeof store === "object" && Array.isArray(store.cards) ? store.cards : [];
    return writeJsonLs(FUNNEL_CARDS_KEY, { cards });
  }

  function getB1CustomerNameSuggestions() {
    const custs = Array.isArray(window.DB?.customers) ? window.DB.customers : [];
    const seen = new Set();
    const names = [];
    custs.forEach(c => {
      const n = String(c?.name || "").trim();
      if (n && !seen.has(n)) {
        seen.add(n);
        names.push(n);
      }
    });
    return names.sort((a, b) => a.localeCompare(b, "zh-Hant"));
  }

  function normalizeCustKey(name) {
    return String(name || "").toLowerCase().split(/[（(]/)[0].replace(/\s+/g, " ").trim();
  }

  function computeWinLossStats(records) {
    const total = records.length;
    const wins = records.filter(r => r.status === "贏單").length;
    const losses = records.filter(r => r.status === "丟單").length;
    const pending = records.filter(r => r.status === "議價中").length;
    const closed = wins + losses;
    const winRate = closed > 0 ? Math.round((wins / closed) * 1000) / 10 : null;

    const gaps = records
      .filter(r => r.ourQuote != null && r.targetPrice != null && Number.isFinite(Number(r.ourQuote)) && Number.isFinite(Number(r.targetPrice)))
      .map(r => Number(r.ourQuote) - Number(r.targetPrice));
    const avgGap = gaps.length > 0 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
    return { total, wins, losses, pending, closed, winRate, avgGap, gapCount: gaps.length };
  }

  // ==================== 1. A-3 Win/Loss Tracker ====================
  function statusBadgeCls(status) {
    if (status === "贏單") return "bg-emerald-100 text-emerald-900 border-emerald-300";
    if (status === "丟單") return "bg-rose-100 text-rose-900 border-rose-300";
    return "bg-amber-100 text-amber-950 border-amber-300";
  }

  function renderA3WinLossMount() {
    const mount = document.getElementById("p15WlfA3Mount");
    if (!mount) return;

    const allRecords = readWinLossRecords();
    const stats = computeWinLossStats(allRecords);
    const editing = uiState.editingWlId ? allRecords.find(r => r.id === uiState.editingWlId) : null;
    const q = uiState.wlFilterText.trim().toLowerCase();

    const filtered = allRecords.filter(r => {
      if (uiState.wlFilterStatus !== "ALL" && r.status !== uiState.wlFilterStatus) return false;
      if (!q) return true;
      const blob = `${r.customer || ""} ${r.product || ""} ${r.spec || ""} ${r.competitorMill || ""} ${r.psrSpec || ""} ${r.termsNote || ""} ${(r.lossReasons || []).join(" ")}`.toLowerCase();
      return blob.includes(q);
    });

    const b1Names = getB1CustomerNameSuggestions();
    const datalistOpts = b1Names.map(n => `<option value="${esc(n)}"></option>`).join("");
    const millOpts = D1_MILLS_LIST.map(m => `<option value="${esc(m)}" ${editing && editing.competitorMill === m ? "selected" : ""}>${esc(m)}</option>`).join("");
    const isCustomMill = Boolean(editing && editing.competitorMill && !D1_MILLS_LIST.includes(editing.competitorMill));

    const statusBtns = STATUSES.map(st => {
      const active = uiState.wlFormStatus === st;
      return `<button type="button" data-wlf-form-status="${esc(st)}" class="px-3 py-1 rounded-full text-xs font-bold border transition ${active ? (st === "贏單" ? "bg-emerald-700 text-white border-emerald-700" : (st === "丟單" ? "bg-rose-700 text-white border-rose-700" : "bg-amber-500 text-slate-950 border-amber-600")) : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}">${esc(st)}</button>`;
    }).join("");

    const reasonBtns = LOSS_REASONS.map(rs => {
      const active = uiState.wlFormReasons.includes(rs);
      return `<button type="button" data-wlf-reason="${esc(rs)}" class="whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${active ? "bg-rose-600 text-white border-rose-600" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"}">${esc(rs)}</button>`;
    }).join("");

    const rowsHtml = filtered.length === 0
      ? `<div class="p-4 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300">${allRecords.length === 0 ? "尚無本機復盤紀錄／待補登" : "查無符合篩選條件的復盤紀錄"}</div>`
      : filtered.map(r => {
          const gap = (r.ourQuote != null && r.targetPrice != null) ? Number(r.ourQuote) - Number(r.targetPrice) : null;
          const gapTxt = gap == null ? "—" : `${gap > 0 ? "+" : ""}${fmtUsd(gap)}/MT`;
          return `
            <div class="p-3 rounded-xl border border-slate-200 bg-white space-y-1.5 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span class="px-2 py-0.5 rounded-full border text-[10.5px] font-extrabold ${statusBadgeCls(r.status)}">${esc(r.status)}</span>
                  <span class="font-black text-slate-900 truncate">${esc(r.customer || "未填客戶名")}</span>
                  <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10.5px]">${esc(r.product || "CR")}${r.qtyMt != null ? ` · ${Number(r.qtyMt).toLocaleString()} MT` : ""}</span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button type="button" data-wlf-edit="${esc(r.id)}" class="px-2 py-0.5 rounded border border-blue-300 bg-blue-50 text-blue-900 font-bold text-[10.5px] hover:bg-blue-100">編輯</button>
                  <button type="button" data-wlf-del="${esc(r.id)}" class="px-2 py-0.5 rounded border border-rose-300 bg-rose-50 text-rose-800 font-bold text-[10.5px] hover:bg-rose-100">刪除</button>
                </div>
              </div>
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-700">
                <span>我方報價：<b class="font-mono">${fmtUsd(r.ourQuote)}</b></span>
                <span>目標價：<b class="font-mono">${fmtUsd(r.targetPrice)}</b></span>
                <span>價差（我−目）：<b class="font-mono ${gap != null && gap > 0 ? "text-rose-700" : (gap != null && gap < 0 ? "text-emerald-700" : "")}">${gapTxt}</b></span>
                ${r.competitorMill ? `<span>對手：<b>${esc(r.competitorMill)}</b></span>` : ""}
              </div>
              ${r.spec || r.psrSpec || r.termsNote ? `<div class="text-[11px] text-slate-600 leading-snug">${r.spec ? `規格：${esc(r.spec)}　` : ""}${r.psrSpec ? `卡關 PSR：<b>${esc(r.psrSpec)}</b>　` : ""}${r.termsNote ? `條款/備註：${esc(r.termsNote)}` : ""}</div>` : ""}
              ${Array.isArray(r.lossReasons) && r.lossReasons.length ? `<div class="flex flex-wrap gap-1">${r.lossReasons.map(rs => `<span class="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold">#${esc(rs)}</span>`).join("")}</div>` : ""}
            </div>`;
        }).join("");

    mount.innerHTML = `
      <details id="p15WlfA3Details" ${uiState.a3Open ? "open" : ""} class="bg-white rounded-2xl shadow-sm border border-indigo-200 overflow-hidden">
        <summary class="cursor-pointer px-4 py-3 bg-indigo-50/60 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2 select-none">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-black text-indigo-950">🎯 贏單／丟單復盤追蹤（僅存本機）</span>
              <span class="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-[10.5px] font-bold text-indigo-900">${stats.total} 筆</span>
            </div>
            <div class="text-[11px] text-slate-600">選填筆記：只記「輸給對手很痛的單」，累積客戶歷史底牌</div>
          </div>
          <span class="text-[11px] text-indigo-700 font-bold shrink-0">點擊展開／收合 ▼</span>
        </summary>
        <div class="p-4 space-y-4 text-xs">
          <!-- 極簡統計條 -->
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div class="text-[10.5px] text-slate-500">總筆數（贏/丟/議）</div>
              <div class="text-base font-black text-slate-900 font-mono">${stats.total}<span class="text-[10.5px] font-normal text-slate-500"> (${stats.wins}/${stats.losses}/${stats.pending})</span></div>
            </div>
            <div class="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
              <div class="text-[10.5px] text-emerald-800">贏單率</div>
              <div class="text-base font-black text-emerald-900 font-mono">${stats.winRate != null ? `${stats.winRate}%` : "—"}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200">
              <div class="text-[10.5px] text-amber-900">平均目標價差</div>
              <div class="text-base font-black text-amber-950 font-mono">${stats.avgGap != null ? `${stats.avgGap > 0 ? "+" : ""}${fmtUsd(stats.avgGap)}` : "—"}</div>
            </div>
          </div>

          <!-- 新增／編輯表單 -->
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-extrabold text-slate-900">${editing ? "✏️ 編輯復盤紀錄" : "＋ 新增贏單／丟單復盤紀錄"}</span>
              <span class="text-[10.5px] text-slate-500">僅存本機瀏覽器，絕不寫入公開倉</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <label class="block space-y-0.5 sm:col-span-2 lg:col-span-1">
                <span class="font-semibold text-slate-700">客戶名稱（可選 B-1 建議）</span>
                <input id="wlfCustomer" type="text" list="wlfB1CustomerList" value="${esc(editing?.customer || "")}" placeholder="例：自填客戶或簡稱" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
                <datalist id="wlfB1CustomerList">${datalistOpts}</datalist>
              </label>
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">產品別</span>
                <select id="wlfProduct" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-semibold">
                  ${PRODUCTS.map(p => `<option value="${p}" ${(editing?.product || "CR") === p ? "selected" : ""}>${p}</option>`).join("")}
                </select>
              </label>
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">規格描述</span>
                <input id="wlfSpec" type="text" value="${esc(editing?.spec || "")}" placeholder="例：0.8x1219mm" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
              </label>
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">數量 (MT)</span>
                <input id="wlfQtyMt" type="number" min="0" step="1" value="${editing?.qtyMt != null ? esc(editing.qtyMt) : ""}" placeholder="選填" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">我方報價 ($/MT)</span>
                <input id="wlfOurQuote" type="number" min="0" step="0.5" value="${editing?.ourQuote != null ? esc(editing.ourQuote) : ""}" placeholder="空白不硬轉 0" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">客戶目標價 ($/MT)</span>
                <input id="wlfTargetPrice" type="number" min="0" step="0.5" value="${editing?.targetPrice != null ? esc(editing.targetPrice) : ""}" placeholder="空白不硬轉 0" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">搶單對手鋼廠</span>
                <select id="wlfMillSelect" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white">
                  <option value="">（未指定 / 無）</option>
                  ${millOpts}
                  <option value="__CUSTOM__" ${isCustomMill ? "selected" : ""}>自訂輸入…</option>
                </select>
              </label>
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">自訂對手鋼廠（選填）</span>
                <input id="wlfMillCustom" type="text" value="${isCustomMill ? esc(editing.competitorMill) : ""}" placeholder="若選自訂請輸入" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
              </label>
            </div>

            <div class="space-y-1.5">
              <div class="font-semibold text-slate-700">結案狀態</div>
              <div class="flex flex-wrap gap-1.5">${statusBtns}</div>
            </div>

            <div class="space-y-1.5">
              <div class="font-semibold text-slate-700">丟單主因標籤（可多選）</div>
              <div class="flex flex-wrap gap-1.5">${reasonBtns}</div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">曾卡 PSR 規格</span>
                <input id="wlfPsrSpec" type="text" value="${esc(editing?.psrSpec || "")}" placeholder="例：板形 / 粗糙度 / 鍍層附著..." class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
              </label>
              <label class="block space-y-0.5">
                <span class="font-semibold text-slate-700">偏好條款 / 備註（FOB / CIF / CFR / DDP / L/C）</span>
                <input id="wlfTermsNote" type="text" value="${esc(editing?.termsNote || "")}" placeholder="例：偏好 CIF + L/C at sight" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
              </label>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button type="button" id="wlfResetAllBtn" class="px-2.5 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 font-bold hover:bg-rose-50">重設／清空本機紀錄</button>
              <div class="flex items-center gap-2">
                ${editing ? `<button type="button" id="wlfCancelEditBtn" class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold">取消編輯</button>` : ""}
                <button type="button" id="wlfSaveBtn" class="px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-bold shadow-sm">${editing ? "更新紀錄" : "儲存復盤紀錄"}</button>
              </div>
            </div>
          </div>

          <!-- 篩選與列表 -->
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div class="flex flex-nowrap overflow-x-auto gap-1">
              ${["ALL", ...STATUSES].map(s => `<button type="button" data-wlf-filter="${esc(s)}" class="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border ${uiState.wlFilterStatus === s ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-300"}">${s === "ALL" ? "全部" : esc(s)}</button>`).join("")}
            </div>
            <input id="wlfSearchInput" type="text" value="${esc(uiState.wlFilterText)}" placeholder="搜尋客戶／對手／PSR..." class="w-full sm:w-52 px-2.5 py-1 rounded-lg border border-slate-300 bg-white" />
          </div>
          <div class="space-y-2 max-h-80 overflow-y-auto">${rowsHtml}</div>
        </div>
      </details>
    `;

    bindA3Events(mount);
  }

  function bindA3Events(mount) {
    const det = mount.querySelector("#p15WlfA3Details");
    if (det) {
      det.addEventListener("toggle", () => { uiState.a3Open = det.open; });
    }
    mount.querySelectorAll("[data-wlf-form-status]").forEach(btn => {
      btn.addEventListener("click", () => {
        uiState.wlFormStatus = btn.dataset.wlfFormStatus || "議價中";
        mount.querySelectorAll("[data-wlf-form-status]").forEach(b => {
          const st = b.dataset.wlfFormStatus;
          const active = st === uiState.wlFormStatus;
          b.className = `px-3 py-1 rounded-full text-xs font-bold border transition ${active ? (st === "贏單" ? "bg-emerald-700 text-white border-emerald-700" : (st === "丟單" ? "bg-rose-700 text-white border-rose-700" : "bg-amber-500 text-slate-950 border-amber-600")) : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}`;
        });
      });
    });
    mount.querySelectorAll("[data-wlf-reason]").forEach(btn => {
      btn.addEventListener("click", () => {
        const rs = btn.dataset.wlfReason;
        if (!rs) return;
        const idx = uiState.wlFormReasons.indexOf(rs);
        if (idx >= 0) uiState.wlFormReasons.splice(idx, 1);
        else uiState.wlFormReasons.push(rs);
        const active = uiState.wlFormReasons.includes(rs);
        btn.className = `whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${active ? "bg-rose-600 text-white border-rose-600" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"}`;
      });
    });

    const saveBtn = mount.querySelector("#wlfSaveBtn");
    if (saveBtn) {
      saveBtn.addEventListener("click", () => {
        const customer = String(document.getElementById("wlfCustomer")?.value || "").trim();
        const product = String(document.getElementById("wlfProduct")?.value || "CR");
        const spec = String(document.getElementById("wlfSpec")?.value || "").trim();
        const qtyRes = parseOptionalNonNeg(document.getElementById("wlfQtyMt")?.value);
        const ourRes = parseOptionalNonNeg(document.getElementById("wlfOurQuote")?.value);
        const tgtRes = parseOptionalNonNeg(document.getElementById("wlfTargetPrice")?.value);
        if (!qtyRes.ok || !ourRes.ok || !tgtRes.ok) {
          toast("⚠️ 數量、報價與目標價須為有效非負數（空白可留空）");
          return;
        }
        const millSel = String(document.getElementById("wlfMillSelect")?.value || "");
        const millCustom = String(document.getElementById("wlfMillCustom")?.value || "").trim();
        const competitorMill = millSel === "__CUSTOM__" ? millCustom : (millSel || millCustom);
        const psrSpec = String(document.getElementById("wlfPsrSpec")?.value || "").trim();
        const termsNote = String(document.getElementById("wlfTermsNote")?.value || "").trim();

        if (!customer && !spec && ourRes.value == null && tgtRes.value == null) {
          toast("⚠️ 請至少填入客戶名稱、規格或報價資訊");
          return;
        }

        const list = readWinLossRecords();
        const nowIso = new Date().toISOString().slice(0, 16).replace("T", " ");
        if (uiState.editingWlId) {
          const idx = list.findIndex(r => r.id === uiState.editingWlId);
          if (idx >= 0) {
            list[idx] = Object.assign({}, list[idx], {
              customer, product, spec,
              qtyMt: qtyRes.value,
              status: uiState.wlFormStatus,
              ourQuote: ourRes.value,
              targetPrice: tgtRes.value,
              competitorMill,
              lossReasons: uiState.wlFormReasons.slice(),
              psrSpec, termsNote,
              updatedAt: nowIso
            });
          }
          uiState.editingWlId = null;
        } else {
          list.unshift({
            id: uid("wl"),
            customer, product, spec,
            qtyMt: qtyRes.value,
            status: uiState.wlFormStatus,
            ourQuote: ourRes.value,
            targetPrice: tgtRes.value,
            competitorMill,
            lossReasons: uiState.wlFormReasons.slice(),
            psrSpec, termsNote,
            createdAt: nowIso,
            updatedAt: nowIso
          });
        }
        uiState.wlFormStatus = "議價中";
        uiState.wlFormReasons = [];
        if (saveWinLossRecords(list)) {
          toast("✅ 已儲存復盤紀錄（僅存本機）");
          renderA3WinLossMount();
          renderB1AccountMemoryInDrawer();
        }
      });
    }

    const cancelEditBtn = mount.querySelector("#wlfCancelEditBtn");
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener("click", () => {
        uiState.editingWlId = null;
        uiState.wlFormStatus = "議價中";
        uiState.wlFormReasons = [];
        renderA3WinLossMount();
      });
    }

    const resetBtn = mount.querySelector("#wlfResetAllBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (!window.confirm("確定清空所有本機 Win/Loss 復盤紀錄（p15_winloss_records_v1）？此操作無法復原。")) return;
        uiState.editingWlId = null;
        uiState.wlFormStatus = "議價中";
        uiState.wlFormReasons = [];
        if (saveWinLossRecords([])) {
          toast("🧹 已清空本機復盤紀錄");
          renderA3WinLossMount();
          renderB1AccountMemoryInDrawer();
        }
      });
    }

    mount.querySelectorAll("[data-wlf-edit]").forEach(btn => {
      btn.addEventListener("click", () => {
        const rec = readWinLossRecords().find(r => r.id === btn.dataset.wlfEdit);
        if (!rec) return;
        uiState.editingWlId = rec.id;
        uiState.wlFormStatus = rec.status || "議價中";
        uiState.wlFormReasons = Array.isArray(rec.lossReasons) ? rec.lossReasons.slice() : [];
        uiState.a3Open = true;
        renderA3WinLossMount();
      });
    });

    mount.querySelectorAll("[data-wlf-del]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.wlfDel;
        const list = readWinLossRecords().filter(r => r.id !== id);
        if (uiState.editingWlId === id) uiState.editingWlId = null;
        if (saveWinLossRecords(list)) {
          toast("🗑️ 已刪除該筆復盤紀錄");
          renderA3WinLossMount();
          renderB1AccountMemoryInDrawer();
        }
      });
    });

    mount.querySelectorAll("[data-wlf-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        uiState.wlFilterStatus = btn.dataset.wlfFilter || "ALL";
        renderA3WinLossMount();
      });
    });

    const searchInput = mount.querySelector("#wlfSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        uiState.wlFilterText = searchInput.value;
        const pos = searchInput.selectionStart;
        renderA3WinLossMount();
        const next = document.getElementById("wlfSearchInput");
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }
  }

  // ==================== 2. B-1 客戶 360° 帳戶記憶 ====================
  function renderB1AccountMemoryInDrawer() {
    const body = document.getElementById("b1DrawerBody");
    const idx = window.B1_STATE?.drawerIdx;
    const cust = (window.DB?.customers || [])[idx];
    if (!body || !cust) return;

    const existing = document.getElementById("p15WlfB1MemoryCard");
    if (existing) existing.remove();

    const targetKey = normalizeCustKey(cust.name);
    const records = readWinLossRecords().filter(r => {
      const rk = normalizeCustKey(r.customer);
      return rk && targetKey && (rk.includes(targetKey) || targetKey.includes(rk));
    });

    const card = document.createElement("div");
    card.id = "p15WlfB1MemoryCard";
    card.className = "p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2 text-xs";

    if (records.length === 0) {
      card.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-extrabold text-indigo-950">🧠 歷史議價與帳戶記憶（本機）</span>
          <button type="button" data-wlf-jump-a3="${esc(cust.name || "")}" class="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white text-[11px] font-bold">前往 A-3 新增 →</button>
        </div>
        <div class="text-[11px] text-slate-600">尚無復盤紀錄，可至 A-3 新增</div>
      `;
    } else {
      const wins = records.filter(r => r.status === "贏單").length;
      const losses = records.filter(r => r.status === "丟單").length;
      const pending = records.filter(r => r.status === "議價中").length;
      const latestWithTarget = records.find(r => r.targetPrice != null);
      const latestGap = (latestWithTarget && latestWithTarget.ourQuote != null)
        ? Number(latestWithTarget.ourQuote) - Number(latestWithTarget.targetPrice)
        : null;

      // 統計常見搶單對手
      const millCounts = {};
      records.forEach(r => {
        const m = String(r.competitorMill || "").trim();
        if (m) millCounts[m] = (millCounts[m] || 0) + 1;
      });
      const topMills = Object.entries(millCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const terms = Array.from(new Set(records.map(r => String(r.termsNote || "").trim()).filter(Boolean)));
      const psrs = Array.from(new Set(records.map(r => String(r.psrSpec || "").trim()).filter(Boolean)));

      card.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-extrabold text-indigo-950">🧠 歷史議價與帳戶記憶（本機共 ${records.length} 筆）</span>
          <button type="button" data-wlf-jump-a3="${esc(cust.name || "")}" class="px-2 py-0.5 rounded bg-white border border-indigo-300 text-indigo-900 text-[10.5px] font-bold hover:bg-indigo-100">去 A-3 維護 →</button>
        </div>
        <div class="grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div class="bg-white rounded-lg border border-indigo-200 p-1.5"><span class="text-slate-500">贏/丟/議</span><div class="font-black font-mono text-slate-900">${wins} / ${losses} / ${pending}</div></div>
          <div class="bg-white rounded-lg border border-indigo-200 p-1.5"><span class="text-slate-500">最近目標價</span><div class="font-black font-mono text-blue-950">${latestWithTarget ? fmtUsd(latestWithTarget.targetPrice) : "—"}</div></div>
          <div class="bg-white rounded-lg border border-indigo-200 p-1.5"><span class="text-slate-500">最近價差</span><div class="font-black font-mono ${latestGap != null && latestGap > 0 ? "text-rose-700" : "text-emerald-700"}">${latestGap != null ? `${latestGap > 0 ? "+" : ""}${fmtUsd(latestGap)}` : "—"}</div></div>
        </div>
        <div class="space-y-1 text-[11px] text-slate-700">
          <div><b>常見搶單對手：</b>${topMills.length ? topMills.map(([m, c]) => `${esc(m)}（${c}）`).join("、") : "待補登"}</div>
          <div><b>偏好條款：</b>${terms.length ? esc(terms.join(" ｜ ")) : "待補登"}</div>
          <div><b>曾卡 PSR 規格：</b>${psrs.length ? psrs.map(p => `<span class="inline-block mr-1 mb-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-bold">${esc(p)}</span>`).join("") : "無紀錄"}</div>
        </div>
      `;
    }

    body.prepend(card);
    const jumpBtn = card.querySelector("[data-wlf-jump-a3]");
    if (jumpBtn) {
      jumpBtn.addEventListener("click", () => {
        const cname = jumpBtn.dataset.wlfJumpA3 || "";
        if (typeof window.closeB1CustomerDrawer === "function") window.closeB1CustomerDrawer();
        if (typeof window.switchView === "function") window.switchView("calc-batch");
        uiState.a3Open = true;
        renderA3WinLossMount();
        setTimeout(() => {
          const inp = document.getElementById("wlfCustomer");
          if (inp) {
            if (cname && !inp.value) inp.value = cname;
            inp.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }, 120);
      });
    }
  }

  function wrapB1DrawerFunctions() {
    if (typeof window.renderB1DrawerBody === "function" && !window.renderB1DrawerBody._p15WlfWrapped) {
      const origRenderBody = window.renderB1DrawerBody;
      const wrapped = function () {
        const res = origRenderBody.apply(this, arguments);
        try { renderB1AccountMemoryInDrawer(); } catch (_) {}
        return res;
      };
      wrapped._p15WlfWrapped = true;
      window.renderB1DrawerBody = wrapped;
    }
    if (typeof window.openB1CustomerDrawer === "function" && !window.openB1CustomerDrawer._p15WlfWrapped) {
      const origOpen = window.openB1CustomerDrawer;
      const wrappedOpen = function () {
        const res = origOpen.apply(this, arguments);
        try { renderB1AccountMemoryInDrawer(); } catch (_) {}
        return res;
      };
      wrappedOpen._p15WlfWrapped = true;
      window.openB1CustomerDrawer = wrappedOpen;
    }
  }

  // ==================== 3. B-2 訂單卡關漏斗視角 ====================
  function renderB2FunnelMount() {
    const mount = document.getElementById("p15WlfB2FunnelMount");
    if (!mount) return;

    const store = readFunnelStore();
    const cards = store.cards || [];
    const totalMt = cards.reduce((s, c) => s + (c.mt != null && Number.isFinite(Number(c.mt)) ? Number(c.mt) : 0), 0);

    const colsHtml = FUNNEL_STAGES.map((stage, stageIdx) => {
      const stageCards = cards.filter(c => c.stage === stage.key);
      const stageMt = stageCards.reduce((s, c) => s + (c.mt != null && Number.isFinite(Number(c.mt)) ? Number(c.mt) : 0), 0);
      const hasPrev = stageIdx > 0;
      const hasNext = stageIdx < FUNNEL_STAGES.length - 1;

      const bodyHtml = stageCards.length === 0
        ? `<div class="p-3 text-center text-[10.5px] text-slate-400 border border-dashed border-slate-200 rounded-lg">尚無卡片</div>`
        : stageCards.map(c => `
            <div class="p-2.5 rounded-lg bg-white border border-slate-200 shadow-sm space-y-1.5 text-[11px]">
              <div class="flex items-start justify-between gap-1">
                <div class="font-extrabold text-slate-900 break-words leading-snug">${esc(c.customer || "未填客戶名")}</div>
                <button type="button" data-fn-del="${esc(c.id)}" title="刪除卡片" class="text-slate-400 hover:text-rose-600 font-bold text-sm leading-none shrink-0">&times;</button>
              </div>
              <div class="text-[10.5px] text-blue-950 font-semibold">${esc(c.product || "CR")}${c.mt != null ? `｜${Number(c.mt).toLocaleString()} MT` : "｜噸數待填"}</div>
              ${c.targetDate ? `<div class="text-[10px] font-mono text-slate-500">目標/裝船日：${esc(c.targetDate)}</div>` : ""}
              ${c.note ? `<div class="text-[10.5px] text-slate-600 leading-snug break-words">${esc(c.note)}</div>` : ""}
              <div class="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                <button type="button" ${hasPrev ? `data-fn-move="${esc(c.id)}" data-fn-dir="-1"` : "disabled"} class="px-1.5 py-0.5 rounded border text-[10px] font-bold ${hasPrev ? "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100" : "opacity-35 border-slate-200 text-slate-400 cursor-not-allowed"}">← 上階段</button>
                <button type="button" ${hasNext ? `data-fn-move="${esc(c.id)}" data-fn-dir="1"` : "disabled"} class="px-1.5 py-0.5 rounded border text-[10px] font-bold ${hasNext ? "bg-blue-50 border-blue-300 text-blue-900 hover:bg-blue-100" : "opacity-35 border-slate-200 text-slate-400 cursor-not-allowed"}">下階段 →</button>
              </div>
            </div>`).join("");

      return `
        <div class="min-w-[205px] w-[205px] shrink-0 rounded-xl border border-slate-200 bg-slate-50/80 flex flex-col overflow-hidden">
          <div class="px-2.5 py-2 ${stage.hdrCls} flex items-center justify-between gap-1">
            <span class="font-extrabold text-xs truncate">${stageIdx + 1}. ${esc(stage.label)}</span>
            <span class="font-mono text-[10px] font-bold opacity-95 whitespace-nowrap">${stageCards.length} 筆｜${Math.round(stageMt).toLocaleString()} MT</span>
          </div>
          <div class="p-2 space-y-2 flex-1 max-h-80 overflow-y-auto">${bodyHtml}</div>
        </div>`;
    }).join("");

    mount.innerHTML = `
      <details id="p15WlfB2Details" ${uiState.b2Open ? "open" : ""} class="bg-white rounded-2xl shadow-sm border border-teal-200 overflow-hidden">
        <summary class="cursor-pointer px-4 py-3 bg-teal-50/60 border-b border-teal-100 flex flex-wrap items-center justify-between gap-2 select-none">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-black text-teal-950">🔽 訂單卡關漏斗視角（本機追蹤）</span>
              <span class="px-2 py-0.5 rounded-full bg-white border border-teal-200 text-[10.5px] font-bold text-teal-900">共 ${cards.length} 張卡片｜合計 ${Math.round(totalMt).toLocaleString()} MT</span>
            </div>
            <div class="text-[11px] text-slate-600">選填便利貼：僅記最怕漏的幾張卡關大單（等 PSR／待 L/C），免逐筆建檔</div>
          </div>
          <span class="text-[11px] text-teal-700 font-bold shrink-0">點擊展開／收合 ▼</span>
        </summary>
        <div class="p-4 space-y-3 text-xs">
          <!-- 新增漏斗卡片列 -->
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 items-end">
            <label class="block space-y-0.5">
              <span class="font-semibold text-slate-700">客戶名</span>
              <input id="fnCustomer" type="text" placeholder="例：自填客戶或簡稱" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white" />
            </label>
            <label class="block space-y-0.5">
              <span class="font-semibold text-slate-700">產品 / 噸數 (MT)</span>
              <div class="flex gap-1">
                <select id="fnProduct" class="w-20 border border-slate-300 rounded-lg px-1.5 py-1.5 bg-white font-semibold">
                  ${PRODUCTS.map(p => `<option value="${p}">${p}</option>`).join("")}
                </select>
                <input id="fnMt" type="number" min="0" step="1" placeholder="MT" class="flex-1 min-w-0 border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-mono" />
              </div>
            </label>
            <label class="block space-y-0.5">
              <span class="font-semibold text-slate-700">起始階段</span>
              <select id="fnStage" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-semibold">
                ${FUNNEL_STAGES.map(s => `<option value="${s.key}">${esc(s.label)}</option>`).join("")}
              </select>
            </label>
            <label class="block space-y-0.5">
              <span class="font-semibold text-slate-700">目標日 / 裝船日</span>
              <input id="fnTargetDate" type="date" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-mono" />
            </label>
            <label class="block space-y-0.5">
              <span class="font-semibold text-slate-700">備註</span>
              <input id="fnNote" type="text" placeholder="卡關原因／條件提醒" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white" />
            </label>
            <button type="button" id="fnAddBtn" class="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold shadow-sm">＋ 新增卡片</button>
          </div>

          <!-- 6 階段橫向捲動漏斗看板 -->
          <div class="w-full overflow-x-auto pb-1">
            <div class="flex flex-nowrap gap-2.5 min-w-max">${colsHtml}</div>
          </div>
          <div class="text-[10.5px] text-slate-500">資料存於本機 <code>p15_b2_funnel_cards_v1</code>（與上方既有手動漏斗獨立運作，互不覆蓋），絕不寫入公開 <code>data/*.json</code>。</div>
        </div>
      </details>
    `;

    bindB2Events(mount);
  }

  function bindB2Events(mount) {
    const det = mount.querySelector("#p15WlfB2Details");
    if (det) {
      det.addEventListener("toggle", () => { uiState.b2Open = det.open; });
    }
    const addBtn = mount.querySelector("#fnAddBtn");
    if (addBtn) {
      addBtn.addEventListener("click", () => {
        const customer = String(document.getElementById("fnCustomer")?.value || "").trim();
        const product = String(document.getElementById("fnProduct")?.value || "CR");
        const mtRes = parseOptionalNonNeg(document.getElementById("fnMt")?.value);
        if (!mtRes.ok) { toast("⚠️ 噸數須為有效非負數"); return; }
        const stage = String(document.getElementById("fnStage")?.value || "rfq");
        const targetDate = String(document.getElementById("fnTargetDate")?.value || "").trim();
        const note = String(document.getElementById("fnNote")?.value || "").trim();
        if (!customer && !note) { toast("⚠️ 請至少填入客戶名或備註"); return; }

        const store = readFunnelStore();
        store.cards.unshift({
          id: uid("fn"),
          customer, product,
          mt: mtRes.value,
          stage,
          targetDate,
          note,
          updatedAt: new Date().toISOString().slice(0, 16).replace("T", " ")
        });
        if (saveFunnelStore(store)) {
          toast("✅ 已新增漏斗卡片");
          renderB2FunnelMount();
        }
      });
    }
    mount.querySelectorAll("[data-fn-move]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.fnMove;
        const dir = Number(btn.dataset.fnDir) || 0;
        const store = readFunnelStore();
        const card = store.cards.find(c => c.id === id);
        if (!card) return;
        const curIdx = FUNNEL_STAGES.findIndex(s => s.key === card.stage);
        const nextIdx = Math.max(0, Math.min(FUNNEL_STAGES.length - 1, curIdx + dir));
        if (nextIdx === curIdx) return;
        card.stage = FUNNEL_STAGES[nextIdx].key;
        card.updatedAt = new Date().toISOString().slice(0, 16).replace("T", " ");
        if (saveFunnelStore(store)) {
          renderB2FunnelMount();
        }
      });
    });
    mount.querySelectorAll("[data-fn-del]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.fnDel;
        const store = readFunnelStore();
        store.cards = store.cards.filter(c => c.id !== id);
        if (saveFunnelStore(store)) {
          toast("🗑️ 已刪除漏斗卡片");
          renderB2FunnelMount();
        }
      });
    });
  }

  function initAll() {
    migrateLegacyFunnelCardsOnce();
    wrapB1DrawerFunctions();
    renderA3WinLossMount();
    renderB2FunnelMount();
  }

  window.P15WinLossFunnel = {
    init: initAll,
    renderA3: renderA3WinLossMount,
    renderB1Memory: renderB1AccountMemoryInDrawer,
    renderB2: renderB2FunnelMount,
    getKeys: () => ({ winloss: WINLOSS_KEY, funnelCards: FUNNEL_CARDS_KEY, legacyFunnelReadOnly: LEGACY_FUNNEL_KEY })
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
