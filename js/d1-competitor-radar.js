/**
 * D-1 競爭對手與鋼廠戰情室（Competitor & Mill Radar）
 * 版本：V6.57-A (?v=20270101-d1v1)
 * 原則：
 *  1. 公開脫敏架構：嚴禁寫死未確認報價、交期週數、碳排係數、客戶全名或內部評語。
 *  2. 公開基準唯讀連動：鎖定 window.__EMBEDDED_DB__ 的 tradePolicies / tariffMatrix，不誤切 localStorage 草稿 p15_db_draft。
 *  3. 嚴格分離 EU CBAM 與 UK CBAM；引用 tradePolicies[20]（韓國對中國案）須標註「提案參考價，非最終核定價；2027/01/11 終判」。
 *  4. 每日動態唯讀 fetch ./data/muse_daily.json（cache: "no-store"），顯示真實 date / data_through。
 *  5. 本機私有筆記僅存 localStorage: p15_d1_mill_notes（try/catch），無填寫顯示「待補登」。
 *  6. 響應式：所有篩選列與表格外層加 overflow-x-auto，確保 360px 手機無整頁橫向溢出。
 */
(function () {
  "use strict";

  const NOTES_STORAGE_KEY = "p15_d1_mill_notes";
  const MOUNT_ID = "view-d1-radar";

  const D1_REGIONS = [
    { key: "ALL", label: "全部區域", flag: "🌍" },
    { key: "JP", label: "日本", flag: "🇯🇵" },
    { key: "KR", label: "韓國", flag: "🇰🇷" },
    { key: "CN", label: "中國", flag: "🇨🇳" },
    { key: "IN", label: "印度", flag: "🇮🇳" },
    { key: "VN", label: "越南", flag: "🇻🇳" },
    { key: "EU_US", label: "歐美本土", flag: "🌐" }
  ];

  const D1_MILLS = [
    {
      id: "nippon_steel",
      name: "Nippon Steel",
      zhName: "日本製鐵",
      regionKey: "JP",
      countryLabel: "日本",
      flag: "🇯🇵",
      processTag: "一貫高爐為主",
      tariffExporters: ["日本"],
      millAliases: ["NSC", "NIPPON", "日本製鐵", "新日鐵"],
      policyKeywords: ["日本", "JP", "Nippon"],
      dailyCountryCodes: ["JP"],
      dailyKeywords: ["Nippon", "NSC", "日本"],
      roleNote: "日本指標一貫廠，高規車用／家電與精密板材主要對標對手。"
    },
    {
      id: "jfe",
      name: "JFE",
      zhName: "JFE Steel",
      regionKey: "JP",
      countryLabel: "日本",
      flag: "🇯🇵",
      processTag: "一貫高爐為主",
      tariffExporters: ["日本"],
      millAliases: ["JFE"],
      policyKeywords: ["日本", "JP", "JFE"],
      dailyCountryCodes: ["JP"],
      dailyKeywords: ["JFE", "日本"],
      roleNote: "日本指標一貫廠，歐洲與亞洲冷軋／鍍面高品級市場主要競廠。"
    },
    {
      id: "posco",
      name: "POSCO",
      zhName: "浦項鋼鐵",
      regionKey: "KR",
      countryLabel: "韓國",
      flag: "🇰🇷",
      processTag: "一貫高爐為主",
      tariffExporters: ["韓國"],
      millAliases: ["POSCO", "浦項"],
      policyKeywords: ["韓國", "KR", "POSCO"],
      dailyCountryCodes: ["KR"],
      dailyKeywords: ["POSCO", "韓國", "韓廠"],
      roleNote: "韓國龍頭鋼廠，跨冷軋、鍍面與電磁鋼，涉多國 AD/CVD 與規避調查觀察。"
    },
    {
      id: "hyundai_steel",
      name: "Hyundai Steel",
      zhName: "現代製鐵",
      regionKey: "KR",
      countryLabel: "韓國",
      flag: "🇰🇷",
      processTag: "一貫高爐＋電爐",
      tariffExporters: ["韓國"],
      millAliases: ["HYUNDAI", "現代"],
      policyKeywords: ["韓國", "KR", "Hyundai"],
      dailyCountryCodes: ["KR"],
      dailyKeywords: ["Hyundai", "現代", "韓國"],
      roleNote: "韓國主力鋼廠，具車用供應鏈背景，為韓系外銷主要競廠之一。"
    },
    {
      id: "baosteel",
      name: "寶鋼（Baosteel）",
      zhName: "寶武集團 / 寶鋼",
      regionKey: "CN",
      countryLabel: "中國",
      flag: "🇨🇳",
      processTag: "一貫高爐為主",
      tariffExporters: ["中國大陸", "中國"],
      millAliases: ["寶鋼", "BAOSTEEL", "BAOWU", "寶武", "寶山"],
      policyKeywords: ["中國", "CN", "寶鋼", "寶武", "Baoshan"],
      dailyCountryCodes: ["CN"],
      dailyKeywords: ["Baosteel", "寶武", "寶鋼", "中國"],
      roleNote: "中國指標大型鋼廠，涉歐美巴韓日多國貿易救濟與具結觀察名單。"
    },
    {
      id: "ansteel",
      name: "鞍鋼（Ansteel）",
      zhName: "鞍鋼集團",
      regionKey: "CN",
      countryLabel: "中國",
      flag: "🇨🇳",
      processTag: "一貫高爐為主",
      tariffExporters: ["中國大陸", "中國"],
      millAliases: ["鞍鋼", "ANSTEEL", "ANGANG"],
      policyKeywords: ["中國", "CN", "鞍鋼"],
      dailyCountryCodes: ["CN"],
      dailyKeywords: ["Ansteel", "鞍鋼", "中國"],
      roleNote: "中國指標國營鋼廠，為中國外銷扁鋼價格基準與貿易救濟觀察對象。"
    },
    {
      id: "jsw",
      name: "JSW",
      zhName: "JSW Steel",
      regionKey: "IN",
      countryLabel: "印度",
      flag: "🇮🇳",
      processTag: "一貫廠＋電爐擴產",
      tariffExporters: ["印度"],
      millAliases: ["JSW"],
      policyKeywords: ["印度", "IN", "JSW"],
      dailyCountryCodes: ["IN"],
      dailyKeywords: ["JSW", "印度", "孟買"],
      roleNote: "印度大型扁鋼供應商，歐盟與中東市場出口節奏具關鍵影響。"
    },
    {
      id: "tata_steel",
      name: "Tata Steel",
      zhName: "塔塔鋼鐵",
      regionKey: "IN",
      countryLabel: "印度",
      flag: "🇮🇳",
      processTag: "印度一貫／英國轉型中",
      tariffExporters: ["印度"],
      millAliases: ["TATA", "TISCO", "塔塔"],
      policyKeywords: ["印度", "IN", "Tata"],
      dailyCountryCodes: ["IN"],
      dailyKeywords: ["Tata", "印度", "孟買"],
      roleNote: "印度龍頭鋼廠，同步影響英國本土供給結構與歐印外銷格局。"
    },
    {
      id: "fhs",
      name: "河靜（FHS）",
      zhName: "台塑河靜鋼鐵",
      regionKey: "VN",
      countryLabel: "越南",
      flag: "🇻🇳",
      processTag: "一貫高爐",
      tariffExporters: ["越南"],
      millAliases: ["FHS", "FORMOSA", "河靜"],
      policyKeywords: ["越南", "VN", "河靜", "Formosa"],
      dailyCountryCodes: ["VN"],
      dailyKeywords: ["Formosa", "FHS", "河靜", "越南"],
      roleNote: "東南亞指標一貫廠，熱軋盤價牽動越南與亞太下游冷軋／鍍面成本。"
    },
    {
      id: "hpg",
      name: "和發（HPG）",
      zhName: "Hoa Phat Group",
      regionKey: "VN",
      countryLabel: "越南",
      flag: "🇻🇳",
      processTag: "一貫高爐",
      tariffExporters: ["越南"],
      millAliases: ["HPG", "HOA PHAT", "和發"],
      policyKeywords: ["越南", "VN", "和發", "Hoa Phat"],
      dailyCountryCodes: ["VN"],
      dailyKeywords: ["Hoa Phat", "HPG", "和發", "越南"],
      roleNote: "越南最大鋼鐵集團，區域 HRC 與鍍面出口動向具指標意義。"
    },
    {
      id: "arcelormittal",
      name: "ArcelorMittal",
      zhName: "安賽樂米塔爾",
      regionKey: "EU_US",
      countryLabel: "歐盟／歐洲本土",
      flag: "🇪🇺",
      processTag: "歐洲本土龍頭（高爐＋電爐轉型）",
      tariffExporters: ["法國", "德國", "瑞典"],
      millAliases: ["ARCELOR", "MITTAL"],
      policyKeywords: ["歐盟", "歐洲", "EU", "德國", "CBAM"],
      dailyCountryCodes: ["EU"],
      dailyKeywords: ["ArcelorMittal", "歐盟", "北歐", "義大利"],
      roleNote: "歐洲本土指標鋼廠，牽動歐盟 EXW 盤價基準、防衛配額與 CBAM 節奏。"
    },
    {
      id: "nucor",
      name: "Nucor",
      zhName: "紐柯鋼鐵",
      regionKey: "EU_US",
      countryLabel: "美國本土",
      flag: "🇺🇸",
      processTag: "電爐 EAF 指標廠",
      tariffExporters: ["美國"],
      millAliases: ["NUCOR"],
      policyKeywords: ["美國", "US", "232", "Nucor"],
      dailyCountryCodes: ["US"],
      dailyKeywords: ["Nucor", "CSP", "美國", "AISI"],
      roleNote: "美國本土電爐指標廠，每週 CSP 盤價直接錨定北美市場價格水位。"
    }
  ];

  const SPEC_MOAT_CARDS = [
    {
      id: "bf_low_residual",
      category: "化學/製程",
      title: "高爐低殘餘元素",
      summary: "穩定沖壓、成形與鍍層附著，區隔電爐料雜質風險。",
      scenarios: "深衝／連續沖壓件、汽車結構件、家電外殼及對鍍層附著性要求嚴格之應用。",
      weaknessCheck: "核對對手料源是否以電爐廢鋼（EAF）為主、Cu/Sn/Cr/Ni 等殘餘元素批次波動是否偏高，以及過去是否曾出現成形開裂或鍍層剝離客訴。",
      defenseAngle: "以「批次化學成分一致性與下游良率穩定」切入，強調總持有成本（TCO）優於單看名目報價；若涉及高強度或深衝規格，建議買方要求提供批次 MTC 核對殘餘元素分布。",
      enArg: "Compared with scrap-based steel where residual elements may vary across heats, our integrated blast-furnace steelmaking provides more consistent chemistry to support stable stamping, forming, and coating adhesion. Actual guaranteed values remain subject to mutually confirmed mill specifications, MTC, and PSR."
    },
    {
      id: "spp_enamel",
      category: "專用途",
      title: "SPP 搪瓷用鋼",
      summary: "專供搪瓷塗層燒結與抗魚鱗爆需求。",
      scenarios: "熱水器內膽、烤箱腔體、廚衛搪瓷設備、建築搪瓷板等需高溫燒結塗層之專用途。",
      weaknessCheck: "確認對手是否僅以一般冷軋（如 CQ/SPCC）替代搪瓷專用級、是否具備抗魚鱗爆（fishscale resistance）驗證與氫滲透管控能力。",
      defenseAngle: "從「燒結良率與返工成本」對話，提醒搪瓷瑕疵多發生在高溫燒成後且無法簡易修復，專用鋼種在製程穩定度上具備顯著防禦價值。",
      enArg: "For enameling applications, our dedicated SPP enameling-grade steel is engineered to support enamel firing stability and help mitigate fishscale risk, reducing post-firing scrap and rework exposure compared with general-purpose grades. Final guarantees are subject to confirmed mill specs, MTC, and PSR."
    },
    {
      id: "jis_quarter_thickness",
      category: "尺寸精度",
      title: "1/4 JIS 厚度精度",
      summary: "提升沖壓尺寸穩定度與良率表現。",
      scenarios: "自動化高速沖壓、精密機殼、伺服器機櫃、模具間隙窄之多站連沖產線。",
      weaknessCheck: "核對對手合約允差是否停留在標準 JIS 全幅允差、頭尾厚差或同捲橫向凸度（crown）是否導致模具卡料、毛邊或尺寸超差。",
      defenseAngle: "將厚度精度轉譯為「每噸可產出有效件數＋模具耗損降低＋換捲調機時間縮短」，協助採購向製造端證明高精度帶來的實質產線效益。",
      enArg: "With tighter thickness tolerance control (up to 1/4 JIS standard range where specified and confirmed), our cold-rolled strip helps improve stamping dimensional stability, press-line yield, and tooling consistency. Exact tolerance guarantees are subject to confirmed order specifications, MTC, and PSR."
    },
    {
      id: "ge_r20_surface",
      category: "表面品質",
      title: "GE / R20 表面優勢",
      summary: "外觀表面品質與塗裝穩定度要求。",
      scenarios: "家電外露面板、資料中心機櫃門板、高外觀塗裝件與嚴格面品檢驗應用。",
      weaknessCheck: "確認對手面品等級承諾（外露／非外露區隔）、表面粗糙度管控一致性，以及是否易出現輥印、氧化皮殘留或塗裝橘皮差異。",
      defenseAngle: "建議以「塗裝前打磨返工率＋外露件不良報廢率」進行雙方案對照，凸顯外觀等級與表面粗糙度管控對終端品牌良率的價值。",
      enArg: "For exposed and appearance-critical parts, our GE / R20 surface-grade capability supports consistent surface quality and paintability, helping minimize sanding, touch-up, and cosmetic rejection during finishing. Guaranteed surface limits remain subject to mutually confirmed specifications, MTC, and PSR."
    }
  ];

  const state = {
    regionFilter: "ALL",
    searchText: "",
    specCategory: "ALL",
    specSearch: "",
    sectionFilter: "ALL",
    expandedTariffMills: {},
    dailyLoaded: false,
    dailyLoading: false,
    dailyFailed: false,
    daily: null,
    tco: {
      compPrice: 900,
      compScrap: 4.5,
      compExtra: 25,
      compOther: 10,
      p15Price: 935,
      p15Scrap: 1.0,
      p15Extra: 0,
      p15Other: 0,
      qtyMt: 500
    }
  };

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    if (typeof window.showP15Toast === "function") {
      window.showP15Toast(msg);
      return;
    }
    let el = document.getElementById("d1Toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "d1Toast";
      el.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:8px 16px;border-radius:999px;font-size:12px;font-weight:700;z-index:9999;box-shadow:0 8px 24px rgba(15,23,42,.35);transition:opacity .2s;";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._timer);
    el._timer = setTimeout(() => { el.style.opacity = "0"; }, 2200);
  }

  function copyText(text, label) {
    const done = () => showToast(`✅ 已複製${label || "內容"}`);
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
      showToast("⚠️ 瀏覽器未允許自動複製，請手動選取");
    }
  }

  function readAllNotes() {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function writeAllNotes(map) {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(map || {}));
      return true;
    } catch (_) {
      showToast("⚠️ 無法寫入本機 localStorage（可能已滿或受限）");
      return false;
    }
  }

  function getMillNote(millId) {
    const all = readAllNotes();
    const rec = all[millId];
    if (!rec || typeof rec !== "object") {
      return { exportPrice: "", leadTimeWeeks: "", cbamFactorRef: "", notes: "", updatedAt: "" };
    }
    return {
      exportPrice: String(rec.exportPrice || ""),
      leadTimeWeeks: String(rec.leadTimeWeeks || ""),
      cbamFactorRef: String(rec.cbamFactorRef || ""),
      notes: String(rec.notes || ""),
      updatedAt: String(rec.updatedAt || "")
    };
  }

  // 鎖定公開基準：優先使用 window.__EMBEDDED_DB__，絕不讀 localStorage 草稿 p15_db_draft
  function getPublicTradePolicies() {
    if (Array.isArray(window.__EMBEDDED_DB__?.tradePolicies) && window.__EMBEDDED_DB__.tradePolicies.length > 0) {
      return window.__EMBEDDED_DB__.tradePolicies.map((tp, idx) => ({ tp, idx }));
    }
    if (Array.isArray(window.DB?.tradePolicies)) {
      return window.DB.tradePolicies.map((tp, idx) => ({ tp, idx }));
    }
    return [];
  }

  function getPublicTariffMatrix() {
    if (Array.isArray(window.__EMBEDDED_DB__?.tariffMatrix) && window.__EMBEDDED_DB__.tariffMatrix.length > 0) {
      return window.__EMBEDDED_DB__.tariffMatrix;
    }
    if (Array.isArray(window.DB?.tariffMatrix)) {
      return window.DB.tariffMatrix;
    }
    return [];
  }

  // 嚴格分離 EU CBAM 與 UK CBAM 標籤
  function classifyPolicyTags(tp, idx) {
    const mkt = String(tp?.market || "");
    const issue = String(tp?.issue || "");
    const detail = String(tp?.detail || "");
    const blob = `${mkt} ${issue} ${detail}`;
    const tags = [];
    const hasUkCbam = /UK\s*CBAM|英國碳邊境|2026\/802/i.test(blob);
    const hasEuCbam = /EU\s*CBAM|歐盟.*CBAM|碳邊境調整機制（EU|\bCBAM\b/i.test(blob) && !/英國|UK\s*CBAM|2026\/802/i.test(mkt + " " + issue);
    if (hasUkCbam) tags.push({ txt: "UK CBAM", cls: "bg-slate-900 text-amber-300 border-slate-700" });
    if (hasEuCbam) tags.push({ txt: "EU CBAM", cls: "bg-emerald-100 text-emerald-900 border-emerald-300" });
    if (/反傾銷|\bAD\b|CVD|GECEX|SECEX|2026\/2547|具結/i.test(issue + " " + detail)) {
      tags.push({ txt: "AD/CVD", cls: "bg-rose-100 text-rose-900 border-rose-300" });
    }
    if (/配額|TRQ|Cat\.?\s*2|防衛/i.test(issue)) {
      tags.push({ txt: "配額/TRQ", cls: "bg-blue-100 text-blue-900 border-blue-300" });
    }
    if (idx === 20 || (/韓國/.test(mkt) && /中國/.test(issue) && /具結|2027\/01\/11/.test(blob))) {
      tags.push({ txt: "CIF US$730 起（提案參考價，非最終核定；2027/01/11 終判）", cls: "bg-amber-100 text-amber-950 border-amber-400" });
    }
    return tags;
  }

  function extractKrChinaRefPriceNote(tp, idx) {
    const mkt = String(tp?.market || "");
    const issue = String(tp?.issue || "");
    const detail = String(tp?.detail || "");
    const isKrCn = idx === 20 || (/韓國/.test(mkt) && /中國/.test(issue) && /具結|2027\/01\/11/.test(issue + " " + detail));
    if (!isKrCn) return "";
    const tierMatch = detail.match(/t\s*>=?\s*1\.0\s*為\s*(730\/760\/805|\d+\/\d+\/\d+)/);
    const tierInfo = tierMatch ? `｜原檔參考區間 ${tierMatch[1]} USD/MT CIF` : "";
    return `具結提案參考價 CIF US$730 起（GI t≥1.0、≤Z120${tierInfo}；非最終核定價，2027/01/11 終判）`;
  }

  function matchMillPolicies(mill, allPolicies) {
    const kws = Array.isArray(mill.policyKeywords) ? mill.policyKeywords : [];
    const matched = [];
    for (const item of allPolicies) {
      const tp = item.tp;
      if (!tp || typeof tp !== "object") continue;
      const mkt = String(tp.market || "");
      const issue = String(tp.issue || "");
      const detail = String(tp.detail || "");
      // 特別保護：不因內文順帶提到 UK/EU 而把兩邊 CBAM 混掛
      let hit = false;
      for (const kw of kws) {
        if (!kw) continue;
        if (kw.length <= 2) {
          const re = new RegExp(`\\b${kw}\\b`, "i");
          if (re.test(mkt) || re.test(issue)) { hit = true; break; }
        } else {
          if (mkt.includes(kw) || issue.includes(kw)) { hit = true; break; }
          if (detail.includes(kw) && ["寶鋼", "寶武", "鞍鋼", "河靜", "和發", "POSCO", "Nippon", "JFE", "JSW", "Tata", "Nucor", "ArcelorMittal", "Baoshan"].includes(kw)) {
            hit = true; break;
          }
        }
      }
      if (hit) matched.push(item);
    }
    // 確保中國廠與韓國廠（POSCO/Hyundai Steel）必帶入索引 20，並置頂顯示 CIF US$730 起提案參考價
    if (mill.regionKey === "CN" || mill.regionKey === "KR") {
      const p20 = allPolicies.find(x => x.idx === 20);
      if (p20) {
        const rest = matched.filter(m => m.idx !== 20);
        return [p20].concat(rest);
      }
    }
    return matched;
  }

  function matchMillTariffs(mill, matrix) {
    const expSet = new Set(mill.tariffExporters || []);
    const aliases = (mill.millAliases || []).map(a => String(a).toUpperCase());
    const specific = [];
    const general = [];
    for (const row of matrix) {
      if (!row || typeof row !== "object") continue;
      const exp = String(row.exporter || "").trim();
      if (!expSet.has(exp)) continue;
      const millStr = String(row.mill || "").trim().toUpperCase();
      const hasDuty = Boolean(String(row.adRate || "").trim() || String(row.cvdRate || "").trim() || String(row.safeguard || "").trim());
      if (millStr && aliases.some(a => millStr.includes(a))) {
        specific.push(row);
      } else if (hasDuty && (millStr === "" || /^(ALL|OTHERS?|其他|其他廠商)$/.test(millStr))) {
        general.push(row);
      }
    }
    const dedupe = (arr) => {
      const seen = new Set();
      return arr.filter(r => {
        const k = `${r.market}|${r.product}|${r.mill}|${r.adRate}|${r.cvdRate}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    };
    return {
      specific: dedupe(specific),
      general: dedupe(general)
    };
  }

  function matchMillDaily(mill) {
    const d = state.daily;
    if (!d || typeof d !== "object") return [];
    const hits = [];
    const codes = new Set(mill.dailyCountryCodes || []);
    const kws = (mill.dailyKeywords || []).map(k => String(k).toLowerCase());
    const matchesKw = (txt) => {
      const low = String(txt || "").toLowerCase();
      return kws.some(k => k && low.includes(k));
    };

    (Array.isArray(d.competitor_watch) ? d.competitor_watch : []).forEach(c => {
      const cc = String(c?.country || "").toUpperCase();
      if (codes.has(cc) || matchesKw(`${c?.mill || ""} ${c?.move || ""}`)) {
        hits.push({
          kind: "競廠動態",
          cls: "bg-indigo-50 border-indigo-200 text-indigo-950",
          title: `${c?.mill || cc || ""}（${c?.product || "扁鋼"}）`,
          body: String(c?.move || ""),
          tip: String(c?.tip || "")
        });
      }
    });

    (Array.isArray(d.trade_remedies) ? d.trade_remedies : []).forEach(tr => {
      const targets = Array.isArray(tr?.target_countries) ? tr.target_countries.join(" ") : "";
      const blob = `${tr?.importing_country || ""} ${targets} ${tr?.detail || ""} ${tr?.duty_rate || ""}`;
      const hitTarget = (mill.tariffExporters || []).some(e => targets.includes(e.replace("大陸", "")));
      const hitImp = (mill.id === "nucor" && String(tr?.importing_country || "").includes("美國"))
        || (mill.id === "arcelormittal" && String(tr?.importing_country || "").includes("歐盟"));
      if (hitTarget || hitImp || (mill.name.length >= 3 && blob.toLowerCase().includes(mill.name.toLowerCase().split("（")[0]))) {
        hits.push({
          kind: `救濟/${tr?.stage || "動態"}`,
          cls: "bg-rose-50 border-rose-200 text-rose-950",
          title: `${tr?.importing_country || ""}｜${tr?.product || ""}`,
          body: `${tr?.duty_rate ? `稅率：${tr.duty_rate}；` : ""}${tr?.detail || ""}`,
          tip: tr?.as_of ? `as_of: ${String(tr.as_of).slice(0, 10)}` : ""
        });
      }
    });

    (Array.isArray(d.action_cards) ? d.action_cards : []).forEach(a => {
      const m = String(a?.market || "").toUpperCase();
      const hitMill = matchesKw(`${a?.headline || ""} ${a?.rationale || ""}`) && kws.some(k => ["nucor", "posco", "nippon", "jfe", "baosteel", "寶武", "寶鋼", "和發", "河靜"].includes(k) && String(`${a?.headline || ""} ${a?.rationale || ""}`).toLowerCase().includes(k));
      if (hitMill || (mill.id === "nucor" && m === "US") || (mill.id === "arcelormittal" && m === "EU")) {
        hits.push({
          kind: `行動卡・${a?.action_type || "建議"}`,
          cls: "bg-blue-50 border-blue-200 text-blue-950",
          title: String(a?.headline || ""),
          body: String(a?.rationale || ""),
          tip: ""
        });
      }
    });

    return hits.slice(0, 4);
  }

  async function ensureDailyLoaded(forceRender) {
    if (state.dailyLoaded || state.dailyLoading) return;
    state.dailyLoading = true;
    try {
      const res = await fetch(`./data/muse_daily.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      state.daily = json && typeof json === "object" ? json : null;
      state.dailyFailed = !state.daily;
    } catch (_) {
      state.dailyFailed = true;
      state.daily = null;
    } finally {
      state.dailyLoaded = true;
      state.dailyLoading = false;
      if (forceRender) render();
    }
  }

  function computeTco(t) {
    const parseQuote = (v) => {
      if (v === "" || v == null || String(v).trim() === "") return NaN;
      const n = Number(v);
      return Number.isFinite(n) ? n : NaN;
    };
    const parseOptionalNum = (v, fallback) => {
      if (v === "" || v == null || String(v).trim() === "") return fallback;
      const n = Number(v);
      return Number.isFinite(n) ? n : NaN;
    };
    const compPrice = parseQuote(t.compPrice);
    const compScrap = parseOptionalNum(t.compScrap, 0);
    const compExtra = parseOptionalNum(t.compExtra, 0);
    const compOther = parseOptionalNum(t.compOther, 0);
    const p15Price = parseQuote(t.p15Price);
    const p15Scrap = parseOptionalNum(t.p15Scrap, 0);
    const p15Extra = parseOptionalNum(t.p15Extra, 0);
    const p15Other = parseOptionalNum(t.p15Other, 0);
    const qtyMt = parseOptionalNum(t.qtyMt, 0);

    const errors = [];
    if (!Number.isFinite(compPrice) || compPrice <= 0) errors.push("對手方案：請輸入大於 0 的有效報價");
    if (!Number.isFinite(p15Price) || p15Price <= 0) errors.push("中鋼方案（P15）：請輸入大於 0 的有效報價");
    if (!Number.isFinite(compScrap) || compScrap < 0 || compScrap >= 100) errors.push("對手損耗率須符合 0 ≤ r < 100");
    if (!Number.isFinite(p15Scrap) || p15Scrap < 0 || p15Scrap >= 100) errors.push("中鋼損耗率須符合 0 ≤ r < 100");
    if (!Number.isFinite(qtyMt) || qtyMt < 0) errors.push("整單比較噸數須 ≥ 0");
    if ([compExtra, compOther, p15Extra, p15Other].some(x => !Number.isFinite(x) || x < 0)) {
      errors.push("附加與其他費用請輸入有效非負數字");
    }
    if (errors.length > 0) {
      return { valid: false, errors };
    }

    const compYieldBase = compPrice / (1 - compScrap / 100);
    const p15YieldBase = p15Price / (1 - p15Scrap / 100);
    const compUnit = compYieldBase + compExtra + compOther;
    const p15Unit = p15YieldBase + p15Extra + p15Other;
    const diffPerMt = compUnit - p15Unit; // >0 代表 P15 更省
    const totalDiff = diffPerMt * qtyMt;

    return {
      valid: true,
      errors: [],
      compPrice, compScrap, compExtra, compOther, compYieldBase, compUnit,
      p15Price, p15Scrap, p15Extra, p15Other, p15YieldBase, p15Unit,
      qtyMt, diffPerMt, totalDiff
    };
  }

  function fmtUsd(n, digits) {
    if (!Number.isFinite(n)) return "—";
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function buildTariffTop5Summary(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const scoreRow = (r) => {
      const blob = `${r.adRate || ""} ${r.cvdRate || ""} ${r.safeguard || ""} ${r.extraTariff || ""}`;
      const pcts = (blob.match(/\d+(\.\d+)?(?=%)/g) || []).map(Number).filter(Number.isFinite);
      const maxPct = pcts.length ? Math.max(...pcts) : 0;
      const prodBonus = /\b(CR|GI|HR|EG|CG)\b/i.test(`${r.product || ""} ${r.productRaw || ""}`) ? 20 : 0;
      const sgBonus = /50%|232|配額|TRQ|具結|終判/.test(blob) ? 25 : 0;
      const specificBonus = r.mill && !/^(ALL|OTHERS?|其他|其他廠商)$/i.test(String(r.mill).trim()) ? 15 : 0;
      return maxPct + prodBonus + sgBonus + specificBonus;
    };
    const byMarket = new Map();
    rows.forEach(r => {
      const mkt = String(r.market || "其他").trim();
      const sc = scoreRow(r);
      const prev = byMarket.get(mkt);
      if (!prev || sc > prev.score) {
        byMarket.set(mkt, { row: r, score: sc });
      }
    });
    return Array.from(byMarket.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map(x => x.row);
  }

  function formatTariffRateBrief(r) {
    const parts = [
      r.adRate ? `AD ${r.adRate}` : "",
      r.cvdRate ? `CVD ${r.cvdRate}` : "",
      r.safeguard ? `SG ${String(r.safeguard).slice(0, 26)}` : ""
    ].filter(Boolean);
    return parts.length ? parts.join(" / ") : "—";
  }

  function renderMillWallHtml() {
    const allPolicies = getPublicTradePolicies();
    const matrix = getPublicTariffMatrix();
    const q = state.searchText.trim().toLowerCase();

    const filtered = D1_MILLS.filter(m => {
      if (state.regionFilter !== "ALL" && m.regionKey !== state.regionFilter) return false;
      if (!q) return true;
      const blob = `${m.name} ${m.zhName} ${m.countryLabel} ${m.processTag} ${m.roleNote} ${(m.tariffExporters || []).join(" ")}`.toLowerCase();
      return blob.includes(q);
    });

    const dailyDate = state.daily ? String(state.daily.date || state.daily.as_of || "").slice(0, 10) : "";
    const dailyThrough = state.daily ? String(state.daily.data_through || "").slice(0, 10) : "";
    const dailyBanner = state.dailyFailed
      ? `<div class="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">⚠️ 暫無法讀取 <code>data/muse_daily.json</code>（非阻塞提示：鋼廠卡牆與公開基準資料仍可正常查閱）。</div>`
      : (!state.dailyLoaded
        ? `<div class="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-500">正在唯讀載入 <code>data/muse_daily.json</code> 最新動態…</div>`
        : `<div class="text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
            <span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">🔒 公開基準鎖定（tradePolicies ${allPolicies.length} 筆｜tariffMatrix ${matrix.length} 筆）</span>
            <span class="font-mono text-[10.5px] text-slate-500">日報 date: ${esc(dailyDate || "—")}${dailyThrough ? `（data_through: ${esc(dailyThrough)}）` : ""}</span>
          </div>`);

    const regionBtns = D1_REGIONS.map(r => {
      const active = state.regionFilter === r.key;
      return `<button type="button" data-d1-region="${esc(r.key)}" class="whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${active ? "bg-blue-900 text-white border-blue-900 shadow-sm" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}">${r.flag} ${esc(r.label)}</button>`;
    }).join("");

    const cardsHtml = filtered.length === 0
      ? `<div class="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">查無符合篩選條件的鋼廠。</div>`
      : filtered.map(mill => {
          const policies = matchMillPolicies(mill, allPolicies);
          const tariffs = matchMillTariffs(mill, matrix);
          const combinedTariffs = tariffs.specific.concat(tariffs.general);
          const showAllTariffs = Boolean(state.expandedTariffMills[mill.id]);
          const shownTariffs = showAllTariffs ? combinedTariffs : combinedTariffs.slice(0, 5);
          const dailyHits = matchMillDaily(mill);
          const note = getMillNote(mill.id);
          const hasNote = Boolean(note.exportPrice || note.leadTimeWeeks || note.cbamFactorRef || note.notes);

          const policyHtml = policies.length === 0
            ? `<div class="text-[11px] text-slate-500">暫無直接對應公開政策條目</div>`
            : `<div class="space-y-1.5">${policies.slice(0, 4).map(({ tp, idx }) => {
                const tags = classifyPolicyTags(tp, idx);
                const refPriceNote = extractKrChinaRefPriceNote(tp, idx);
                return `<div class="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] space-y-1">
                  <div class="flex flex-wrap items-center gap-1">
                    ${tags.map(t => `<span class="px-1.5 py-0.5 rounded border text-[10px] font-bold ${t.cls}">${esc(t.txt)}</span>`).join("")}
                    <span class="text-[10px] font-mono text-slate-500">[#${idx}] ${esc(tp.market || "")}</span>
                  </div>
                  <div class="font-bold text-slate-900 leading-snug">${esc(tp.issue || "")}</div>
                  ${refPriceNote ? `<div class="text-[10.5px] font-bold text-amber-950 bg-amber-50 border border-amber-300 rounded px-2 py-1 leading-snug">📌 ${esc(refPriceNote)}</div>` : ""}
                </div>`;
              }).join("")}${policies.length > 4 ? `<div class="text-[10px] text-slate-500">另有 ${policies.length - 4} 筆相關條目，可前往 C-1 檢視全文。</div>` : ""}</div>`;

          const top5Tariffs = buildTariffTop5Summary(combinedTariffs);
          const tariffHtml = combinedTariffs.length === 0
            ? `<div class="text-[11px] text-slate-500">本機公開稅率表無對應出口稅率列（${mill.id === "nucor" ? "美國本土鋼廠，非他國出口被課稅對象" : "待核對"}）。</div>`
            : `<div class="space-y-1.5">
                <div class="space-y-1">
                  ${top5Tariffs.map(r => `
                    <div class="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                      <span class="font-bold text-slate-900 whitespace-nowrap">${esc(r.market || "")} <span class="font-mono text-slate-600 font-normal">｜${esc(r.product || r.productRaw || "扁鋼")}</span></span>
                      <span class="text-rose-900 font-semibold">${esc(formatTariffRateBrief(r))}</span>
                    </div>`).join("")}
                </div>
                <details class="rounded-lg border border-slate-200 bg-white overflow-hidden">
                  <summary class="cursor-pointer px-2.5 py-1.5 text-[10.5px] font-bold text-blue-900 hover:bg-slate-50 select-none">▸ 展開完整 ${combinedTariffs.length} 列原始明細（查證用）</summary>
                  <div class="overflow-x-auto border-t border-slate-200 max-h-72 overflow-y-auto">
                    <table class="min-w-[380px] w-full text-left border-collapse text-[10.5px]">
                      <thead class="bg-slate-100 text-slate-700 sticky top-0">
                        <tr>
                          <th class="py-1 px-2">市場</th>
                          <th class="py-1 px-2">品項</th>
                          <th class="py-1 px-2">廠別</th>
                          <th class="py-1 px-2">AD / CVD / SG</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-slate-200 bg-white">
                        ${combinedTariffs.map(r => `<tr>
                          <td class="py-1 px-2 whitespace-nowrap">${esc(r.market || "")}</td>
                          <td class="py-1 px-2 whitespace-nowrap font-mono">${esc(r.product || r.productRaw || "")}</td>
                          <td class="py-1 px-2">${esc(r.mill || "ALL")}</td>
                          <td class="py-1 px-2 text-slate-800">${esc(formatTariffRateBrief(r))}</td>
                        </tr>`).join("")}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>`;

          const dailyHtml = !state.dailyLoaded
            ? `<div class="text-[11px] text-slate-400">載入中…</div>`
            : (state.dailyFailed
              ? `<div class="text-[11px] text-amber-800">日報暫時無法讀取</div>`
              : (dailyHits.length === 0
                ? `<div class="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">今日無新動態</div>`
                : `<div class="space-y-1.5">${dailyHits.map(h => `
                    <div class="p-2 rounded-lg border text-[11px] ${h.cls}">
                      <div class="font-bold">[${esc(h.kind)}] ${esc(h.title)}</div>
                      <div class="mt-0.5 leading-snug opacity-90">${esc(h.body)}</div>
                      ${h.tip ? `<div class="mt-0.5 text-[10px] opacity-80">${esc(h.tip)}</div>` : ""}
                    </div>`).join("")}</div>`));

          return `
            <article class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col gap-3 min-w-0">
              <div class="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-base">${mill.flag}</span>
                    <h4 class="text-sm font-black text-slate-900">${esc(mill.name)}</h4>
                    <span class="text-[11px] text-slate-500">${esc(mill.zhName)}</span>
                  </div>
                  <div class="text-[11px] text-slate-600 mt-0.5">${esc(mill.countryLabel)}｜${esc(mill.processTag)}</div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${hasNote ? "bg-indigo-100 text-indigo-900" : "bg-slate-100 text-slate-500"} shrink-0">${hasNote ? "已填本機筆記" : "私有欄：待補登"}</span>
              </div>

              <p class="text-[11.5px] text-slate-700 leading-relaxed">${esc(mill.roleNote)}</p>

              <!-- 本機私有欄位摘要（空值一律顯示待補登） -->
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10.5px] bg-slate-50 border border-dashed border-slate-300 rounded-xl p-2">
                <div><span class="text-slate-500">外銷報價水位：</span><div class="font-bold text-slate-800">${esc(note.exportPrice || "待補登")}</div></div>
                <div><span class="text-slate-500">交期週數：</span><div class="font-bold text-slate-800">${esc(note.leadTimeWeeks || "待補登")}</div></div>
                <div class="col-span-2 sm:col-span-1"><span class="text-slate-500">CBAM 係數參考：</span><div class="font-bold text-slate-800">${esc(note.cbamFactorRef || "待補登")}</div></div>
              </div>

              <div class="space-y-1">
                <div class="text-[11px] font-extrabold text-slate-800">📜 公開貿易政策連動</div>
                ${policyHtml}
              </div>

              <div class="space-y-1">
                <div class="text-[11px] font-extrabold text-slate-800">🧾 已知 AD / CVD / 稅率列（共 ${combinedTariffs.length} 筆）</div>
                ${tariffHtml}
              </div>

              <div class="space-y-1">
                <div class="text-[11px] font-extrabold text-slate-800">📰 OA 日報最新動態</div>
                ${dailyHtml}
              </div>

              <details class="rounded-xl border border-indigo-200 bg-indigo-50/40 text-xs mt-auto">
                <summary class="cursor-pointer px-3 py-2 font-bold text-indigo-950 flex items-center justify-between select-none">
                  <span>🔒 編輯本機私有筆記（僅存本機瀏覽器，不寫入公開倉）</span>
                  <span class="text-[10px]">展開 ▼</span>
                </summary>
                <div class="px-3 pb-3 pt-1.5 border-t border-indigo-100 space-y-2 text-[11px]">
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label class="block space-y-0.5">
                      <span class="font-semibold text-slate-700">外銷報價水位 ($/MT)</span>
                      <input type="text" data-d1-note-field="exportPrice" data-mill-id="${esc(mill.id)}" value="${esc(note.exportPrice)}" placeholder="待補登" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white" />
                    </label>
                    <label class="block space-y-0.5">
                      <span class="font-semibold text-slate-700">交期週數</span>
                      <input type="text" data-d1-note-field="leadTimeWeeks" data-mill-id="${esc(mill.id)}" value="${esc(note.leadTimeWeeks)}" placeholder="待補登" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white" />
                    </label>
                    <label class="block space-y-0.5">
                      <span class="font-semibold text-slate-700">CBAM 係數參考</span>
                      <input type="text" data-d1-note-field="cbamFactorRef" data-mill-id="${esc(mill.id)}" value="${esc(note.cbamFactorRef)}" placeholder="待補登" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white" />
                    </label>
                  </div>
                  <label class="block space-y-0.5">
                    <span class="font-semibold text-slate-700">品質短板 / 談判觀察筆記</span>
                    <textarea rows="2" data-d1-note-field="notes" data-mill-id="${esc(mill.id)}" placeholder="待補登（僅存本機瀏覽器，不會推送至公開倉）" class="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white">${esc(note.notes)}</textarea>
                  </label>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-[10px] text-slate-500">${note.updatedAt ? `上次更新：${esc(note.updatedAt)}` : "尚未儲存過本機筆記"}</span>
                    <div class="flex items-center gap-1.5">
                      <button type="button" data-d1-reset-note="${esc(mill.id)}" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100">重設本機筆記</button>
                      <button type="button" data-d1-save-note="${esc(mill.id)}" class="px-3 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-bold">儲存本機筆記</button>
                    </div>
                  </div>
                </div>
              </details>
            </article>`;
        }).join("");

    return `
      <div id="d1MillWall" class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">🏭 1. 競廠鋼廠檔案卡牆（6 大區域｜12 家代表鋼廠）</h3>
            <p class="text-xs text-slate-500 mt-0.5">唯讀連動公開貿易政策、稅率矩陣與 OA 日報；私有報價／交期／係數／觀察僅存本機瀏覽器 <code>p15_d1_mill_notes</code>。</p>
          </div>
          <button type="button" id="d1ClearAllNotesBtn" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold border border-slate-300 whitespace-nowrap">重設全部本機筆記</button>
        </div>
        ${dailyBanner}
        <div class="flex flex-col sm:flex-row sm:items-center gap-2">
          <div class="flex flex-nowrap overflow-x-auto gap-1.5 pb-1 sm:pb-0 flex-1">${regionBtns}</div>
          <input id="d1MillSearchInput" type="text" value="${esc(state.searchText)}" placeholder="搜尋鋼廠／國家／製程..." class="w-full sm:w-56 px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">${cardsHtml}</div>
      </div>`;
  }

  function renderTcoResultHtml() {
    const res = computeTco(state.tco);
    if (!res.valid) {
      return `<div class="rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-3 text-xs text-amber-950 space-y-1">
        <div class="font-extrabold">⚠️ 請輸入大於 0 的有效報價</div>
        <div class="text-[11px] text-amber-900">${esc(res.errors.join("；"))}（已阻擋假單位成本、假差額與話術複製）</div>
      </div>`;
    }
    const p15Cheaper = res.diffPerMt > 0.004;
    const compCheaper = res.diffPerMt < -0.004;
    const absDiff = Math.abs(res.diffPerMt);
    const absTotal = Math.abs(res.totalDiff);
    const badgeHtml = p15Cheaper
      ? `<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-extrabold">✅ 中鋼方案（P15）整體 TCO 更低：每噸省 ${fmtUsd(absDiff, 2)}</span>`
      : (compCheaper
        ? `<span class="px-2.5 py-1 rounded-full bg-rose-100 text-rose-900 border border-rose-300 text-xs font-extrabold">⚠️ 對手方案整體 TCO 更低：每噸差 ${fmtUsd(absDiff, 2)}</span>`
        : `<span class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-300 text-xs font-extrabold">➖ 兩方案整體 TCO 相當</span>`);

    return `
      <div class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">${badgeHtml}<span class="text-[11px] text-slate-500 font-mono">整單比較噸數：${res.qtyMt.toLocaleString("en-US")} MT</span></div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div class="rounded-xl border ${compCheaper ? "border-emerald-300 bg-emerald-50/40" : "border-slate-200 bg-slate-50"} p-3">
            <div class="text-[11px] text-slate-600 font-semibold">對手真實單位成本（TCO）</div>
            <div class="text-lg font-black text-slate-900 mt-0.5 font-mono">${fmtUsd(res.compUnit, 2)}<span class="text-[11px] font-normal text-slate-500"> /MT</span></div>
            <div class="text-[10px] text-slate-500 mt-0.5">含損耗換算 ${fmtUsd(res.compYieldBase, 2)} ＋ 附加 ${fmtUsd(res.compExtra + res.compOther, 2)}</div>
          </div>
          <div class="rounded-xl border ${p15Cheaper ? "border-emerald-300 bg-emerald-50/40" : "border-slate-200 bg-slate-50"} p-3">
            <div class="text-[11px] text-slate-600 font-semibold">中鋼（P15）真實單位成本（TCO）</div>
            <div class="text-lg font-black text-blue-950 mt-0.5 font-mono">${fmtUsd(res.p15Unit, 2)}<span class="text-[11px] font-normal text-slate-500"> /MT</span></div>
            <div class="text-[10px] text-slate-500 mt-0.5">含損耗換算 ${fmtUsd(res.p15YieldBase, 2)} ＋ 附加 ${fmtUsd(res.p15Extra + res.p15Other, 2)}</div>
          </div>
          <div class="rounded-xl border border-slate-200 bg-white p-3">
            <div class="text-[11px] text-slate-600 font-semibold">每噸淨差額（對手 − 中鋼）</div>
            <div class="text-lg font-black mt-0.5 font-mono ${p15Cheaper ? "text-emerald-700" : (compCheaper ? "text-rose-700" : "text-slate-700")}">${res.diffPerMt >= 0 ? "+" : "-"}${fmtUsd(absDiff, 2)}<span class="text-[11px] font-normal text-slate-500"> /MT</span></div>
            <div class="text-[10px] text-slate-500 mt-0.5">${p15Cheaper ? "正值代表 P15 有效成本較低" : (compCheaper ? "負值代表對手有效成本較低" : "雙方有效成本相等")}</div>
          </div>
          <div class="rounded-xl border border-slate-200 bg-white p-3">
            <div class="text-[11px] text-slate-600 font-semibold">整單總差額（${res.qtyMt.toLocaleString("en-US")} MT）</div>
            <div class="text-lg font-black mt-0.5 font-mono ${p15Cheaper ? "text-emerald-700" : (compCheaper ? "text-rose-700" : "text-slate-700")}">${res.totalDiff >= 0 ? "+" : "-"}${fmtUsd(absTotal, 0)}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">免責：實際表現依確認規格／MTC 為準</div>
          </div>
        </div>
      </div>`;
  }

  function renderTcoSectionHtml() {
    const t = state.tco;
    return `
      <div id="d1TcoCalc" class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">🧮 2. 日廠 TCO 良率說服試算器（純前端互動計算）</h3>
            <p class="text-xs text-slate-500 mt-0.5">公式：<code>有效單位成本 = 報價 / (1 - 損耗率 / 100) + 附加成本 + 其他差異</code></p>
          </div>
          <button type="button" id="d1TcoResetBtn" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold border border-slate-300 whitespace-nowrap">重設範例值</button>
        </div>

        <div class="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-950 font-semibold">
          ⚠️ 範例參考值，請依實際報價輸入；本試算僅供談判情境對比，實際表現依雙方確認之規格／MTC 為準。
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <div class="font-extrabold text-slate-900 flex items-center justify-between gap-2">
              <span>對手方案（例：低價／他廠）</span>
              <span class="text-[10px] font-normal text-amber-800">⚠️ 範例參考值</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label class="block space-y-0.5">
                <span class="text-slate-600 font-semibold">CFR / DDP 報價 ($/MT)</span>
                <input type="number" step="1" min="0" data-d1-tco="compPrice" value="${esc(t.compPrice)}" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="text-slate-600 font-semibold">預估不良/損耗率 (%)</span>
                <input type="number" step="0.1" min="0" max="99.9" data-d1-tco="compScrap" value="${esc(t.compScrap)}" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="text-slate-600 font-semibold">停機/重工/索賠附加 ($/MT)</span>
                <input type="number" step="1" min="0" data-d1-tco="compExtra" value="${esc(t.compExtra)}" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="text-slate-600 font-semibold">其他差異費用 ($/MT)</span>
                <input type="number" step="1" min="0" data-d1-tco="compOther" value="${esc(t.compOther)}" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
            </div>
          </div>

          <div class="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2">
            <div class="font-extrabold text-blue-950 flex items-center justify-between gap-2">
              <span>中鋼方案（P15）</span>
              <span class="text-[10px] font-normal text-amber-800">⚠️ 範例參考值</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label class="block space-y-0.5">
                <span class="text-slate-600 font-semibold">CFR / DDP 報價 ($/MT)</span>
                <input type="number" step="1" min="0" data-d1-tco="p15Price" value="${esc(t.p15Price)}" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="text-slate-600 font-semibold">預估不良/損耗率 (%)</span>
                <input type="number" step="0.1" min="0" max="99.9" data-d1-tco="p15Scrap" value="${esc(t.p15Scrap)}" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="text-slate-600 font-semibold">停機/重工/索賠附加 ($/MT)</span>
                <input type="number" step="1" min="0" data-d1-tco="p15Extra" value="${esc(t.p15Extra)}" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
              <label class="block space-y-0.5">
                <span class="text-slate-600 font-semibold">其他差異費用 ($/MT)</span>
                <input type="number" step="1" min="0" data-d1-tco="p15Other" value="${esc(t.p15Other)}" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
              </label>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3 text-xs">
          <label class="flex items-center gap-2">
            <span class="font-bold text-slate-700 whitespace-nowrap">整單比較噸數 (MT)</span>
            <input type="number" step="10" min="0" data-d1-tco="qtyMt" value="${esc(t.qtyMt)}" class="w-28 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono" />
          </label>
          <div class="flex flex-wrap items-center gap-1.5 ml-auto">
            <button type="button" id="d1CopyTcoZhBtn" class="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold shadow-sm">📋 複製中文論述</button>
            <button type="button" id="d1CopyTcoEnBtn" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-white font-bold shadow-sm">📋 複製英文說服話術</button>
          </div>
        </div>

        <div id="d1TcoResultBox">${renderTcoResultHtml()}</div>
      </div>`;
  }

  function renderSpecMoatHtml() {
    const cats = ["ALL", "化學/製程", "專用途", "尺寸精度", "表面品質"];
    const q = state.specSearch.trim().toLowerCase();
    const filtered = SPEC_MOAT_CARDS.filter(c => {
      if (state.specCategory !== "ALL" && c.category !== state.specCategory) return false;
      if (!q) return true;
      return `${c.title} ${c.summary} ${c.scenarios} ${c.weaknessCheck} ${c.defenseAngle} ${c.category}`.toLowerCase().includes(q);
    });

    const catBtns = cats.map(cat => {
      const active = state.specCategory === cat;
      return `<button type="button" data-d1-spec-cat="${esc(cat)}" class="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold border ${active ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}">${esc(cat === "ALL" ? "全部類別" : cat)}</button>`;
    }).join("");

    const cards = filtered.length === 0
      ? `<div class="col-span-full text-center text-xs text-slate-500 py-4">查無符合條件的規格護城河卡片。</div>`
      : filtered.map(c => `
          <article class="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3.5 flex flex-col gap-2 text-xs min-w-0">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-bold">${esc(c.category)}</span>
                <h4 class="text-sm font-black text-slate-900">${esc(c.title)}</h4>
              </div>
              <button type="button" data-d1-copy-spec="${esc(c.id)}" class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-[10.5px] font-bold whitespace-nowrap shrink-0">📋 一鍵複製英文論點</button>
            </div>
            <p class="font-semibold text-emerald-950">${esc(c.summary)}</p>
            <div class="space-y-1 text-[11px] text-slate-700 leading-relaxed">
              <div><b class="text-slate-900">適用場景：</b>${esc(c.scenarios)}</div>
              <div><b class="text-slate-900">對手弱點核對：</b>${esc(c.weaknessCheck)}</div>
              <div><b class="text-slate-900">建議提問／防禦切入：</b>${esc(c.defenseAngle)}</div>
            </div>
            <div class="mt-auto pt-1.5 border-t border-emerald-200/70 text-[10px] text-slate-500">※ 通用技術亮點，實際保證值以廠規／MTC／PSR 為準。</div>
          </article>`).join("");

    return `
      <div id="d1SpecMoat" class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 class="text-sm md:text-base font-black text-slate-900">🛡️ 3. P15 規格防禦護城河（Spec Moat）速查表</h3>
            <p class="text-xs text-slate-500 mt-0.5">通用技術亮點，實際保證值以廠規／MTC／PSR 為準。</p>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-bold">共 ${SPEC_MOAT_CARDS.length} 張速查卡</span>
        </div>
        <div class="flex flex-col sm:flex-row sm:items-center gap-2">
          <div class="flex flex-nowrap overflow-x-auto gap-1.5 pb-1 sm:pb-0 flex-1">${catBtns}</div>
          <input id="d1SpecSearchInput" type="text" value="${esc(state.specSearch)}" placeholder="搜尋賣點／場景／弱點..." class="w-full sm:w-56 px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">${cards}</div>
      </div>`;
  }

  function bindEvents(root) {
    // 區塊切換膠囊
    root.querySelectorAll("[data-d1-section]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.sectionFilter = btn.dataset.d1Section || "ALL";
        render();
      });
    });

    // 區域篩選
    root.querySelectorAll("[data-d1-region]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.regionFilter = btn.dataset.d1Region || "ALL";
        render();
      });
    });

    // 鋼廠搜尋（保留游標焦點）
    const millSearch = root.querySelector("#d1MillSearchInput");
    if (millSearch) {
      millSearch.addEventListener("input", () => {
        state.searchText = millSearch.value;
        const pos = millSearch.selectionStart;
        render();
        const next = document.getElementById("d1MillSearchInput");
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    // 展開／收合全部稅率列
    root.querySelectorAll("[data-d1-toggle-tariff]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.d1ToggleTariff;
        state.expandedTariffMills[id] = !state.expandedTariffMills[id];
        render();
      });
    });

    // 儲存單廠本機筆記
    root.querySelectorAll("[data-d1-save-note]").forEach(btn => {
      btn.addEventListener("click", () => {
        const millId = btn.dataset.d1SaveNote;
        const all = readAllNotes();
        const payload = { updatedAt: new Date().toISOString().slice(0, 16).replace("T", " ") };
        root.querySelectorAll(`[data-d1-note-field][data-mill-id="${millId}"]`).forEach(el => {
          payload[el.dataset.d1NoteField] = String(el.value || "").trim();
        });
        if (!payload.exportPrice && !payload.leadTimeWeeks && !payload.cbamFactorRef && !payload.notes) {
          delete all[millId];
        } else {
          all[millId] = payload;
        }
        if (writeAllNotes(all)) {
          showToast("✅ 已儲存本機筆記（僅存本機瀏覽器）");
          render();
        }
      });
    });

    // 重設單廠本機筆記
    root.querySelectorAll("[data-d1-reset-note]").forEach(btn => {
      btn.addEventListener("click", () => {
        const millId = btn.dataset.d1ResetNote;
        const all = readAllNotes();
        delete all[millId];
        if (writeAllNotes(all)) {
          showToast("🧹 已清除該廠本機筆記");
          render();
        }
      });
    });

    // 重設全部本機筆記
    const clearAllBtn = root.querySelector("#d1ClearAllNotesBtn");
    if (clearAllBtn) {
      clearAllBtn.addEventListener("click", () => {
        if (!window.confirm("確定清除所有鋼廠的本機私有筆記（p15_d1_mill_notes）？")) return;
        try { localStorage.removeItem(NOTES_STORAGE_KEY); } catch (_) {}
        showToast("🧹 已重設全部本機筆記");
        render();
      });
    }

    // TCO 輸入即時計算（不整頁重繪，避免失焦）
    const syncTcoCopyButtons = () => {
      const ok = computeTco(state.tco).valid;
      ["d1CopyTcoZhBtn", "d1CopyTcoEnBtn"].forEach(id => {
        const b = document.getElementById(id);
        if (!b) return;
        b.disabled = !ok;
        b.classList.toggle("opacity-50", !ok);
        b.classList.toggle("cursor-not-allowed", !ok);
        b.title = ok ? "" : "請先輸入大於 0 的有效報價後再複製話術";
      });
    };
    syncTcoCopyButtons();

    root.querySelectorAll("[data-d1-tco]").forEach(el => {
      el.addEventListener("input", () => {
        state.tco[el.dataset.d1Tco] = el.value;
        const box = document.getElementById("d1TcoResultBox");
        if (box) box.innerHTML = renderTcoResultHtml();
        syncTcoCopyButtons();
      });
    });

    const resetTcoBtn = root.querySelector("#d1TcoResetBtn");
    if (resetTcoBtn) {
      resetTcoBtn.addEventListener("click", () => {
        state.tco = {
          compPrice: 900, compScrap: 4.5, compExtra: 25, compOther: 10,
          p15Price: 935, p15Scrap: 1.0, p15Extra: 0, p15Other: 0,
          qtyMt: 500
        };
        render();
        showToast("🔄 已重設 TCO 範例參考值");
      });
    }

    const copyZhBtn = root.querySelector("#d1CopyTcoZhBtn");
    if (copyZhBtn) {
      copyZhBtn.addEventListener("click", () => {
        const res = computeTco(state.tco);
        if (!res.valid) { showToast("⚠️ 請輸入大於 0 的有效報價後再複製中文論述"); return; }
        const winner = res.diffPerMt > 0.004
          ? `中鋼方案（P15）整體有效成本每噸低約 ${fmtUsd(Math.abs(res.diffPerMt), 2)}，以 ${res.qtyMt.toLocaleString("en-US")} MT 計算整單差異約 ${fmtUsd(Math.abs(res.totalDiff), 0)}。`
          : (res.diffPerMt < -0.004
            ? `以當前輸入條件試算，對手方案有效成本每噸低約 ${fmtUsd(Math.abs(res.diffPerMt), 2)}，整單差異約 ${fmtUsd(Math.abs(res.totalDiff), 0)}；建議再核對實際損耗、停機與品質條款差異。`
            : "以當前輸入條件試算，兩方案整體有效成本相當。");
        const text = [
          "【TCO 總持有成本比較論述】",
          `• 對手方案：報價 ${fmtUsd(res.compPrice, 2)}/MT｜預估損耗率 ${res.compScrap}%｜附加/其他 ${fmtUsd(res.compExtra + res.compOther, 2)}/MT → 有效單位成本 ${fmtUsd(res.compUnit, 2)}/MT`,
          `• 中鋼方案（P15）：報價 ${fmtUsd(res.p15Price, 2)}/MT｜預估損耗率 ${res.p15Scrap}%｜附加/其他 ${fmtUsd(res.p15Extra + res.p15Other, 2)}/MT → 有效單位成本 ${fmtUsd(res.p15Unit, 2)}/MT`,
          `• 評估結論：${winner}`,
          "（免責前提：以上試算僅供評估參考，實際表現依雙方確認之規格／MTC 為準。）"
        ].join("\n");
        copyText(text, "中文 TCO 論述");
      });
    }

    const copyEnBtn = root.querySelector("#d1CopyTcoEnBtn");
    if (copyEnBtn) {
      copyEnBtn.addEventListener("click", () => {
        const res = computeTco(state.tco);
        if (!res.valid) { showToast("⚠️ 請輸入大於 0 的有效報價後再複製英文話術"); return; }
        const diffAbs = fmtUsd(Math.abs(res.diffPerMt), 2);
        const totAbs = fmtUsd(Math.abs(res.totalDiff), 0);
        const summary = res.diffPerMt > 0.004
          ? `On a total cost of ownership (TCO) basis, the CSC (P15) option indicates approximately ${diffAbs}/MT lower effective cost (about ${totAbs} across ${res.qtyMt.toLocaleString("en-US")} MT).`
          : (res.diffPerMt < -0.004
            ? `Under the current assumptions, the alternative option indicates approximately ${diffAbs}/MT lower effective cost (about ${totAbs} across ${res.qtyMt.toLocaleString("en-US")} MT); actual yield and downtime exposure should be verified carefully.`
            : `Under the current assumptions, both options result in a comparable effective cost per metric ton.`);
        const text = [
          "To evaluate true landed competitiveness beyond nominal offer price, we can compare effective cost on a yield-adjusted TCO basis:",
          `- Alternative option: ${fmtUsd(res.compPrice, 2)}/MT offer, ${res.compScrap}% estimated scrap/loss, plus ${fmtUsd(res.compExtra + res.compOther, 2)}/MT additional/other costs -> ${fmtUsd(res.compUnit, 2)}/MT effective cost.`,
          `- CSC (P15) option: ${fmtUsd(res.p15Price, 2)}/MT offer, ${res.p15Scrap}% estimated scrap/loss, plus ${fmtUsd(res.p15Extra + res.p15Other, 2)}/MT additional/other costs -> ${fmtUsd(res.p15Unit, 2)}/MT effective cost.`,
          summary,
          "Note: Figures are illustrative for commercial discussion only; actual performance is subject to mutually confirmed specifications / MTC."
        ].join("\n");
        copyText(text, "英文 TCO 說服話術");
      });
    }

    // 規格護城河分類與搜尋
    root.querySelectorAll("[data-d1-spec-cat]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.specCategory = btn.dataset.d1SpecCat || "ALL";
        render();
      });
    });

    const specSearch = root.querySelector("#d1SpecSearchInput");
    if (specSearch) {
      specSearch.addEventListener("input", () => {
        state.specSearch = specSearch.value;
        const pos = specSearch.selectionStart;
        render();
        const next = document.getElementById("d1SpecSearchInput");
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    root.querySelectorAll("[data-d1-copy-spec]").forEach(btn => {
      btn.addEventListener("click", () => {
        const card = SPEC_MOAT_CARDS.find(c => c.id === btn.dataset.d1CopySpec);
        if (card) copyText(card.enArg, `「${card.title}」英文論點`);
      });
    });
  }

  function render() {
    const root = document.getElementById(MOUNT_ID);
    if (!root) return;

    const sectionPills = [
      { key: "ALL", label: "全部區塊" },
      { key: "WALL", label: "🏭 鋼廠檔案卡牆" },
      { key: "TCO", label: "🧮 TCO 良率試算" },
      { key: "MOAT", label: "🛡️ 規格防禦護城河" }
    ].map(p => {
      const active = state.sectionFilter === p.key;
      return `<button type="button" data-d1-section="${p.key}" class="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition ${active ? "bg-slate-900 text-amber-300 border-slate-900" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"}">${p.label}</button>`;
    }).join("");

    root.innerHTML = `
      <div class="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded-full bg-indigo-900 text-amber-300 text-[10px] font-extrabold shrink-0">D-1 競廠戰情</span>
              <h2 class="text-base font-black text-slate-900">競爭對手與鋼廠戰情室（Competitor & Mill Radar）</h2>
            </div>
            <p class="text-xs text-slate-500 mt-1">公開脫敏架構：鋼廠檔案卡牆、日廠 TCO 良率說服試算器、P15 規格防禦護城河速查表。未確認之報價／交期／係數一律留空待補登。</p>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[10px] font-bold text-slate-700 whitespace-nowrap shrink-0">EU CBAM ≠ UK CBAM</span>
        </div>
        <div class="flex flex-nowrap overflow-x-auto gap-1.5 pb-1">${sectionPills}</div>
      </div>
      ${state.sectionFilter === "ALL" || state.sectionFilter === "WALL" ? renderMillWallHtml() : ""}
      ${state.sectionFilter === "ALL" || state.sectionFilter === "TCO" ? renderTcoSectionHtml() : ""}
      ${state.sectionFilter === "ALL" || state.sectionFilter === "MOAT" ? renderSpecMoatHtml() : ""}
    `;

    bindEvents(root);
    if (!state.dailyLoaded && !state.dailyLoading) {
      ensureDailyLoaded(true);
    }
  }

  window.D1CompetitorRadar = {
    render,
    refreshDaily: () => {
      state.dailyLoaded = false;
      state.dailyFailed = false;
      return ensureDailyLoaded(true);
    },
    getStorageKey: () => NOTES_STORAGE_KEY
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      // 延後至切進 D-1 時主動 fetch，若已在顯示則立即繪製
      const root = document.getElementById(MOUNT_ID);
      if (root && !root.classList.contains("hidden")) render();
    });
  }
})();
