/**
 * D-3 全產品線切換架構（Multi-Product Switcher）設定底座
 * 版本：V6.61-A (?v=20270101-d3v1)
 * 原則：
 *  1. 零入侵、可抽換設定底座：定義標準化 window.P15_PRODUCT_PROFILES 與事件廣播 p15:product-changed。
 *  2. 絕不捏造尚未確認的附價數值、白名單或配額餘額；stub 產品線誠實標示「待擴充／待建置」。
 *  3. 不覆蓋 C-1 既有產品篩選按鈕或 A-1/A-2/A-3 試算邏輯，100% 向下相容。
 *  4. 狀態僅存本機 localStorage: p15_active_product_v1（try/catch），預設 "CR"。
 *  5. 響應式：膠囊列採 flex-nowrap overflow-x-auto whitespace-nowrap，360px 手機窄版無整頁橫向溢出。
 */
(function () {
  "use strict";

  const STORAGE_KEY = "p15_active_product_v1";
  const MOUNT_ID = "p15D3ProductSwitcherMount";
  const EVENT_NAME = "p15:product-changed";

  const P15_PRODUCT_PROFILES = {
    CR: {
      code: "CR",
      label: "CR 冷軋",
      status: "active",
      euQuotaCategory: "Category 2",
      euQuotaIndicatorKey: "eu_taric_cat2",
      pricingSource: "data/pricing.json (D-2 / D-4)",
      whitelistStatus: "115/4Q 白名單已啟用"
    },
    ES: {
      code: "ES",
      label: "ES 電磁鋼片",
      status: "stub",
      euQuotaCategory: "Category 3B（參考）",
      euQuotaIndicatorKey: null,
      pricingSource: "待擴充",
      whitelistStatus: "待建置"
    },
    EGGI: {
      code: "EGGI",
      label: "EG/GI 塗鍍",
      status: "stub",
      euQuotaCategory: "Category 4A / 4B（參考）",
      euQuotaIndicatorKey: null,
      pricingSource: "待擴充",
      whitelistStatus: "待建置"
    },
    SPP: {
      code: "SPP",
      label: "SPP 搪瓷",
      status: "stub",
      euQuotaCategory: "依實際稅則歸類",
      euQuotaIndicatorKey: null,
      pricingSource: "待獨立抽離",
      whitelistStatus: "待建置"
    },
    HR: {
      code: "HR",
      label: "HR 熱軋／厚板",
      status: "stub",
      euQuotaCategory: "Category 1（參考）",
      euQuotaIndicatorKey: null,
      pricingSource: "待擴充",
      whitelistStatus: "待建置"
    }
  };

  const PROFILE_ORDER = ["CR", "ES", "EGGI", "SPP", "HR"];

  // 暴露標準化唯讀設定檔
  window.P15_PRODUCT_PROFILES = P15_PRODUCT_PROFILES;

  function esc(v) {
    if (typeof window.escapeHtml === "function") return window.escapeHtml(String(v == null ? "" : v));
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function readSavedCode() {
    try {
      const code = String(localStorage.getItem(STORAGE_KEY) || "CR").trim().toUpperCase();
      return Object.prototype.hasOwnProperty.call(P15_PRODUCT_PROFILES, code) ? code : "CR";
    } catch (_) {
      return "CR";
    }
  }

  function saveCode(code) {
    try {
      localStorage.setItem(STORAGE_KEY, code);
      return true;
    } catch (_) {
      return false;
    }
  }

  let activeCode = readSavedCode();

  function cloneProfile(code) {
    const p = P15_PRODUCT_PROFILES[code] || P15_PRODUCT_PROFILES.CR;
    return Object.assign({}, p);
  }

  function getActiveProfile() {
    return cloneProfile(activeCode);
  }

  function getAllProfiles() {
    return PROFILE_ORDER.map(code => cloneProfile(code));
  }

  function dispatchProductChanged(profile) {
    try {
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: profile }));
    } catch (_) {}
  }

  function render() {
    const mount = document.getElementById(MOUNT_ID);
    if (!mount) return;
    const cur = getActiveProfile();
    const isStub = cur.status !== "active";

    const pillsHtml = PROFILE_ORDER.map(code => {
      const p = P15_PRODUCT_PROFILES[code];
      const active = code === cur.code;
      const cls = active
        ? (p.status === "active"
          ? "bg-blue-900 text-white border-blue-900 shadow-sm"
          : "bg-amber-600 text-white border-amber-700 shadow-sm")
        : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300";
      const dot = p.status === "active"
        ? `<span class="inline-block w-1.5 h-1.5 rounded-full ${active ? "bg-emerald-300" : "bg-emerald-600"}"></span>`
        : `<span class="inline-block w-1.5 h-1.5 rounded-full ${active ? "bg-amber-200" : "bg-slate-400"}"></span>`;
      return `<button type="button" data-d3-code="${esc(p.code)}" class="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-bold transition ${cls}" title="${esc(p.status === "active" ? "已啟用產品線" : "預留底座（待擴充）")}">${dot}<span>${esc(p.label)}</span></button>`;
    }).join("");

    const stubNoticeHtml = isStub
      ? `<div id="p15D3StubNoticeBar" class="mt-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-[11px] flex flex-wrap items-center justify-between gap-2">
          <div class="leading-snug min-w-0">
            <b>⚠️ 目前檢視預留產品線「${esc(cur.label)}」</b>｜配額類別／附價表／白名單尚未串接，既有試算仍以 CR 冷軋基準運作
            <span class="hidden sm:inline text-amber-900/90">（配額：${esc(cur.euQuotaCategory)}｜附價：${esc(cur.pricingSource)}｜白名單：${esc(cur.whitelistStatus)}）</span>
          </div>
          <button type="button" id="p15D3BackToCrBtn" class="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-md bg-blue-900 hover:bg-blue-800 text-white text-[10.5px] font-bold shadow-sm">切回 CR 冷軋</button>
        </div>`
      : "";

    mount.innerHTML = `
      <div class="bg-white px-3.5 py-2 rounded-xl shadow-sm border border-slate-200 max-w-full overflow-hidden">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-[11px] font-extrabold text-slate-700 whitespace-nowrap shrink-0">產品線底座：</span>
          <div class="flex flex-nowrap overflow-x-auto whitespace-nowrap items-center gap-1.5 pb-0.5 flex-1 min-w-0" style="-webkit-overflow-scrolling: touch;">${pillsHtml}</div>
          <span class="hidden xl:inline text-[10.5px] text-slate-500 whitespace-nowrap shrink-0">${esc(cur.euQuotaCategory)} · ${esc(cur.pricingSource)} · ${esc(cur.whitelistStatus)}</span>
        </div>
        ${stubNoticeHtml}
      </div>
    `;

    mount.querySelectorAll("[data-d3-code]").forEach(btn => {
      btn.addEventListener("click", () => {
        setActiveProduct(btn.dataset.d3Code);
      });
    });
    const backBtn = mount.querySelector("#p15D3BackToCrBtn");
    if (backBtn) {
      backBtn.addEventListener("click", () => setActiveProduct("CR"));
    }
  }

  function setActiveProduct(code) {
    const nextCode = String(code || "").trim().toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(P15_PRODUCT_PROFILES, nextCode)) {
      return getActiveProfile();
    }
    activeCode = nextCode;
    saveCode(activeCode);
    const profile = getActiveProfile();
    render();
    dispatchProductChanged(profile);
    return profile;
  }

  window.P15ProductSwitcher = {
    getActiveProfile,
    setActiveProduct,
    getAllProfiles,
    getStorageKey: () => STORAGE_KEY,
    getEventName: () => EVENT_NAME,
    render
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", render);
  } else {
    render();
  }
})();
