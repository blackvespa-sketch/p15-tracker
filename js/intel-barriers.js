// js/intel-barriers.js - V6.1 全球行情自動化匯入 (B-3) 與各國貿易壁壘/稅率庫 (C-1)（完整整併 db.json 最新數據）

const DEFAULT_FAST_PRICES = [
  { region: "北美", country: "美國", mill: "US Midwest (Fastmarkets)", product: "CR Coil", price: "$1,600~1,700/ST", note: "本土冷軋高企，進口加計 50% 232 關稅後仍具套利空間" },
  { region: "歐洲", country: "歐陸", mill: "N. Europe Ex-Works (Fastmarkets)", product: "CR Coil", price: "€730 / MT", note: "受 20.7% AD 與 CBAM 影響，主攻配額內及高品級規格" }
];

const DEFAULT_TRADE_BARRIERS = [
  {
    region: "北美",
    country: "🇺🇸 美國 (USA)",
    badge: "232 關稅 50%｜冷軋 AD/CVD 0%",
    badgeColor: "bg-amber-100 text-amber-900 border-amber-300",
    tariffs: [
      { item: "Section 232 鋼鐵關稅", rate: "50% (現行稅率)", status: "本土冷軋達 $1,600~1,700/ST，進口仍具套利空間" },
      { item: "冷軋反傾銷 / 平衡稅 (AD/CVD)", rate: "0% (台灣不在課徵名單)", status: "優勢：韓國輸美暴增已引發本土鋼廠反傾銷請願" }
    ],
    pros: "① 台灣冷軋無 AD/CVD 懲罰性關稅，中鋼嚴格控量守價避開反傾銷調查；② 美國資料中心機櫃需求帶動缺料（SDI 寬幅鏽皮問題使客戶指定中鋼超寬冷軋）。",
    cons: "① 50% 232 關稅墊高資金成本且放大台灣與越南價差；② 中鋼不願擔任 IOR，對有 AD 的鍍面產品較難操作。"
  },
  {
    region: "歐洲",
    country: "🇪🇺 歐盟 (European Union)",
    badge: "AD 20.7% ＋ Cat.2 配額 ＋ CBAM",
    badgeColor: "bg-rose-100 text-rose-900 border-rose-300",
    tariffs: [
      { item: "冷軋反傾銷稅 (AD)", rate: "20.7% (中鋼/中鴻)", status: "高壁壘；實績配額須於 2027/1/29 前報關" },
      { item: "Cat.2 冷軋防衛配額", rate: "配額內 0% / 超額 50%", status: "2026/7 起免稅配額降至 1,830 萬噸，超額稅率調升至 50%" },
      { item: "CBAM & Melt and Pour", rate: "暫估 €72/MT (Actual 查證中)", status: "2026/10 起須提熔鑄地證明，對中鋼一貫製程有利" }
    ],
    pros: "① 台灣享有獨立國別配額（含中鴻轉讓與自由額度共 24,198 MT 可用空間）；② SGS 查證 Actual Value 取代預設值後將大幅提升 DDP 競爭力；③ 2028/6 前評估以熔鑄地認定配額資格，有利中鋼一貫作業。",
    cons: "① 20.7% AD 疊加超額 50% 關稅風險，船期與配額控管容錯率極低；② 德國客戶（如 Knauf, Duferco）要求 DDP 完稅報價並緊盯 CBAM 實際排碳。"
  },
  {
    region: "英國",
    country: "🇬🇧 英國 (United Kingdom)",
    badge: "冷軋無配額限制｜AD 0%",
    badgeColor: "bg-emerald-100 text-emerald-900 border-emerald-300",
    tariffs: [
      { item: "冷軋反傾銷稅 (AD)", rate: "0% (無對台冷軋 AD)", status: "重大優勢！省下 20.7% 稅負" },
      { item: "UK 冷軋配額限制", rate: "無配額限制 (優先拓銷品項)", status: "英國 11/16 公布 M&P 申報規定，僅作資料蒐集" },
      { item: "UK CBAM 預估", rate: "約 £17 ~ £31 / MT", status: "排放差異將直接反映到客戶到手價" }
    ],
    pros: "① 冷軋無配額限制且免徵 20.7% AD，為歐洲區最優先拓銷市場；② Tata Steel UK 轉型期間外購板材，AI 資料中心機櫃（Upton Steel）與熱軋轉冷軋需求強勁。",
    cons: "① 杭鋼低價冷軋（CFR $670~680）成為一般級比價基準；② 英國加工後若再銷往歐盟，客戶會顧慮原產地追溯與歐盟 AD 連動。"
  },
  {
    region: "韓國",
    country: "🇰🇷 韓國 (South Korea)",
    badge: "零關稅｜對中熱軋實施 MIP",
    badgeColor: "bg-blue-100 text-blue-900 border-blue-300",
    tariffs: [
      { item: "MFN 基礎關稅 / 冷軋 AD", rate: "0% (自由貿易)", status: "船期短（2-3 天），補庫快速" },
      { item: "對中國熱軋反傾銷 MIP", rate: "最低限價約 $731~737", status: "預計 1 月終裁，越南料趁勢搶進" }
    ],
    pros: "① 零關稅且交期極快；② 受惠於韓國對中國熱軋實施 MIP 限價，中鋼可評估二三級非汽車一般料及高規冷軋/電磁鋼補位機會。",
    cons: "① 韓國本土 POSCO 與 Hyundai Steel 主導市場；② 越南低價材積極搶進韓國一般料市場。"
  },
  {
    region: "中南美",
    country: "🇮🇳 印度 & 🇧🇷 巴西 / 🇲🇽 墨西哥",
    badge: "印度 BIS 認證｜美墨 Melt & Pour",
    badgeColor: "bg-purple-100 text-purple-900 border-purple-300",
    tariffs: [
      { item: "印度 BIS / QCO 認證", rate: "BCD 7.5% ~ 15%", status: "強制認證門檻，中鋼已完整取證" },
      { item: "美墨邊境 Melt & Pour", rate: "非北美熔鑄課徵高關稅", status: "墨西哥加工廠銷美須符合北美熔鑄規定" }
    ],
    pros: "① 中鋼具備完整印度 BIS 證書，在電磁鋼（Metallia 墨印線）與高規冷軋具穩定出貨實績；② 墨西哥內需製造業（如 Truper 工具鋼、家電）仍有進口需求。",
    cons: "① 凡最終銷往美國的墨西哥加工訂單，因 Melt & Pour 條款會優先採用美國本土料源。"
  }
];

let extraMarketPrices = JSON.parse(localStorage.getItem("p15_market_prices_extra")) || [];
let tradeBarriersData = JSON.parse(localStorage.getItem("p15_trade_barriers")) || DEFAULT_TRADE_BARRIERS;

function renderMarketPrices() {
  const tbody = document.getElementById("competitorTableBody");
  if (!tbody) return;
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").toLowerCase();

  // 合併 db.json 的 competitors + 使用者貼上的 Fastmarkets 行情 + 預設指標
  const dbCompetitors = Array.isArray(window.DB?.competitors) ? window.DB.competitors : [];
  const allRows = [...extraMarketPrices, ...dbCompetitors, ...DEFAULT_FAST_PRICES];

  const filtered = allRows.filter(item => {
    if (region !== "ALL" && item.region && !item.region.includes(region)) return false;
    if (search && !JSON.stringify(item).toLowerCase().includes(search)) return false;
    return true;
  });

  tbody.innerHTML = filtered.map(item => `
    <tr class="hover:bg-slate-50 transition">
      <td class="py-2.5 px-4 font-bold text-slate-800 whitespace-nowrap">${item.region || "-"}</td>
      <td class="py-2.5 px-4 font-semibold text-blue-900 whitespace-nowrap">${item.country || "-"}</td>
      <td class="py-2.5 px-3 font-bold text-slate-700 whitespace-nowrap">${item.mill || "-"}</td>
      <td class="py-2.5 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded bg-slate-100 font-semibold">${item.product || "-"}</span></td>
      <td class="py-2.5 px-4 font-extrabold text-emerald-800 whitespace-nowrap">${item.price || "-"}</td>
      <td class="py-2.5 px-4 text-xs text-slate-600 leading-relaxed">${item.note || "-"}</td>
    </tr>
  `).join("");
}

function importFastmarketsText() {
  const raw = document.getElementById("fastmarketsPasteInput")?.value || "";
  const lines = raw.split("\n").map(l => l.trim()).filter(l => l);
  if (!lines.length) {
    alert("請先貼上行情資料！");
    return;
  }

  let addedCount = 0;
  lines.forEach(line => {
    const parts = line.includes("\t") ? line.split("\t") : line.split(",");
    if (parts.length >= 3) {
      extraMarketPrices.unshift({
        region: (parts[0] || "北美").trim(),
        country: (parts[1] || "Fastmarkets").trim(),
        mill: (parts[2] || "市場指標").trim(),
        product: (parts[3] || "CR").trim(),
        price: (parts[4] || parts[2] || "-").trim(),
        note: (parts[5] || "由 Fastmarkets / 每日市調快貼匯入").trim()
      });
      addedCount++;
    }
  });

  if (addedCount > 0) {
    localStorage.setItem("p15_market_prices_extra", JSON.stringify(extraMarketPrices));
    renderMarketPrices();
    document.getElementById("fastmarketsPasteInput").value = "";
    alert(`✅ 成功匯入 ${addedCount} 筆最新市場行情！`);
  } else {
    alert("格式無法辨識，請確認每行至少包含：區域, 國家/來源, 鋼廠/指標, 產品, 報價, 備註");
  }
}

function resetMarketPrices() {
  if (confirm("確定要清除手動匯入的行情，還原為 db.json 線上競品資料嗎？")) {
    extraMarketPrices = [];
    localStorage.removeItem("p15_market_prices_extra");
    renderMarketPrices();
  }
}

function renderTradeBarriers() {
  const container = document.getElementById("policyContainer");
  if (!container) return;
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").toLowerCase();

  // 1. 先渲染 db.json 裡的最新政策動態快報 (tradePolicies)
  const dbPolicies = Array.isArray(window.DB?.tradePolicies) ? window.DB.tradePolicies : [];
  const filteredDbPolicies = dbPolicies.filter(p => {
    if (region !== "ALL") {
      const m = p.market || "";
      const matchNA = region === "北美" && (m.includes("美") || m.includes("US"));
      const matchEU = region === "歐洲" && (m.includes("歐") || m.includes("EU"));
      const matchUK = region === "英國" && (m.includes("英") || m.includes("UK"));
      const matchKR = region === "韓國" && (m.includes("韓") || m.includes("KR"));
      if (!m.includes(region) && !matchNA && !matchEU && !matchUK && !matchKR) return false;
    }
    if (search && !JSON.stringify(p).toLowerCase().includes(search)) return false;
    return true;
  });

  let dbBannerHtml = "";
  if (filteredDbPolicies.length > 0) {
    dbBannerHtml = `
      <div class="col-span-full bg-slate-900 text-white rounded-2xl p-5 shadow-md space-y-3">
        <div class="flex justify-between items-center border-b border-slate-700 pb-2">
          <span class="text-xs font-extrabold text-amber-400 tracking-wider uppercase">📡 最新貿易政策與關稅動態快報（同步自 data/db.json）</span>
          <span class="text-[11px] text-slate-400">更新日期：${window.DB?.lastUpdated || "2026-12-01"}</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          ${filteredDbPolicies.map(p => `
            <div class="bg-slate-800/90 border border-slate-700 rounded-xl p-3.5 space-y-1">
              <div class="flex justify-between items-center">
                <span class="font-bold text-blue-300">${p.market || ""}</span>
                <span class="text-[11px] font-bold text-amber-300">${p.issue || ""}</span>
              </div>
              <p class="text-slate-200 leading-relaxed pt-1">${p.detail || ""}</p>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  // 2. 渲染各國稅率明細與中鋼優劣勢對照卡片
  const filteredBarriers = tradeBarriersData.filter(item => {
    const matchRegion = region === "ALL" || item.region === region;
    const matchSearch = !search || JSON.stringify(item).toLowerCase().includes(search);
    return matchRegion && matchSearch;
  });

  const cardsHtml = filteredBarriers.map(b => `
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between space-y-4">
      <div>
        <div class="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-3 mb-3">
          <h3 class="text-base font-black text-slate-900">${b.country}</h3>
          <span class="text-xs font-bold px-2.5 py-1 rounded-lg border ${b.badgeColor}">${b.badge}</span>
        </div>
        <div class="space-y-2 mb-4">
          <div class="text-xs font-bold text-slate-500 uppercase tracking-wider">📌 現行關稅與貿易壁壘明細</div>
          <div class="bg-slate-50 rounded-xl border border-slate-200 divide-y divide-slate-200 text-xs">
            ${b.tariffs.map(t => `
              <div class="p-2.5 flex justify-between items-center gap-2">
                <div>
                  <span class="font-bold text-slate-800 block">${t.item}</span>
                  <span class="text-[11px] text-slate-500">${t.status}</span>
                </div>
                <span class="font-extrabold text-rose-700 bg-rose-50 px-2 py-1 rounded border border-rose-200 shrink-0">${t.rate}</span>
              </div>
            `).join("")}
          </div>
        </div>
      </div>

      <div class="space-y-2.5 text-xs pt-2 border-t border-slate-100">
        <div class="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-950 leading-relaxed">
          <span class="font-extrabold text-emerald-800 block mb-1">✅ 中鋼 / 中貿競爭優勢 (Pros)：</span>
          ${b.pros}
        </div>
        <div class="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-950 leading-relaxed">
          <span class="font-extrabold text-amber-800 block mb-1">⚠️ 劣勢與接單風險提示 (Cons)：</span>
          ${b.cons}
        </div>
      </div>
    </div>
  `).join("");

  container.innerHTML = dbBannerHtml + cardsHtml;
}

function addNewBarrierRule() {
  const region = document.getElementById("nb-region").value;
  const country = document.getElementById("nb-country").value.trim();
  const badge = document.getElementById("nb-badge").value.trim();
  const tariffName = document.getElementById("nb-tariff-name").value.trim();
  const tariffRate = document.getElementById("nb-tariff-rate").value.trim();
  const pros = document.getElementById("nb-pros").value.trim();
  const cons = document.getElementById("nb-cons").value.trim();

  if (!country || !tariffName) {
    alert("請填寫國家名稱與稅率項目！");
    return;
  }

  tradeBarriersData.unshift({
    region,
    country,
    badge: badge || "最新貿易壁壘更新",
    badgeColor: "bg-blue-100 text-blue-900 border-blue-300",
    tariffs: [{ item: tariffName, rate: tariffRate || "依公告", status: "手動新增追蹤" }],
    pros: pros || "待補充優勢分析",
    cons: cons || "待補充風險評估"
  });

  localStorage.setItem("p15_trade_barriers", JSON.stringify(tradeBarriersData));
  renderTradeBarriers();
  closeModal("addBarrierModal");
  alert("✅ 已成功新增該國貿易壁壘與優劣勢分析！");
}

document.addEventListener("DOMContentLoaded", () => {
  renderMarketPrices();
  renderTradeBarriers();
});
