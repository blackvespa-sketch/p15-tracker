// js/intel-barriers.js - V6.0 全球行情自動化匯入 (B-3) 與各國貿易壁壘/稅率庫 (C-1)

const DEFAULT_MARKET_PRICES = [
  { region: "北美", product: "冷軋 (CR Coil)", benchmark: "US Midwest Domestic (Fastmarkets)", localPrice: "$1,085 / MT ($49.20/cwt)", cscRef: "CFR $870 ~ $900", spread: "+$185 ~ $215", trend: "↑ 週漲 +$15", note: "美廠交期拉長至 6-8 週，進口材具價格空間" },
  { region: "歐洲", product: "冷軋 (CR Coil)", benchmark: "N. Europe Domestic Ex-Works (Fastmarkets)", localPrice: "€730 / MT (~$767)", cscRef: "DDP €895 (含 AD 20.7%)", spread: "-€165 (稅負墊高)", trend: "→ 持平盤整", note: "受 20.7% AD 限制，主攻免稅配額或高品級差異化" },
  { region: "英國", product: "冷軋 (CR Coil)", benchmark: "UK Domestic DDP (Fastmarkets)", localPrice: "£640 / MT (~$810)", cscRef: "CFR $840 / DDP £695", spread: "-£55", trend: "↓ 微跌 -£5", note: "英國脫歐後獨立配額，第4季配額餘額需緊盯" },
  { region: "韓國", product: "冷軋 / 電磁鋼", benchmark: "Korea Domestic / POSCO Ref", localPrice: "₩1,120,000 (~$815)", cscRef: "CFR $810 ~ $830", spread: "持平", trend: "→ 觀望", note: "中鋼高規 CR 與電磁鋼具品質口碑，避開低價普碳紅海" },
  { region: "中南美", product: "冷軋 (CR Coil)", benchmark: "India Domestic Mumbai (Fastmarkets)", localPrice: "₹64,500 (~$765)", cscRef: "CFR $780", spread: "-$15", trend: "↑ 內需轉強", note: "印度 BIS/QCO 認證為核心門檻，中鋼已取證具優勢" },
  { region: "中南美", product: "冷軋 (CR Coil)", benchmark: "Brazil Domestic Ex-Works", localPrice: "R$4,850 (~$835)", cscRef: "CFR $810 (配額內)", spread: "+$25", trend: "→ 持平", note: "巴西採 TRQ 配額制，超額課徵 25% 關稅" }
];

const DEFAULT_TRADE_BARRIERS = [
  {
    region: "北美",
    country: "🇺🇸 美國 (USA)",
    badge: "232 關稅 25%｜無配額上限",
    badgeColor: "bg-amber-100 text-amber-900 border-amber-300",
    tariffs: [
      { item: "Section 232 鋼鐵關稅", rate: "25% (從價稅)", status: "現行有效（台灣無豁免）" },
      { item: "冷軋反傾銷稅 (AD)", rate: "0% (台灣不在課徵名單)", status: "優勢：中韓日等國遭課重稅" },
      { item: "冷軋平衡稅 (CVD)", rate: "0% (無補貼稅)", status: "優勢：通關稅負單純可預測" }
    ],
    pros: "① 台灣冷軋無 AD/CVD 懲罰性關稅（相較中國 265%、韓國/日本受限），僅需負擔 25% 232 關稅；② 美國本土鋼價長期高於亞洲 $180-$220/MT，加上 25% 關稅後中貿報價仍具明顯利潤與價格競爭力；③ 中鋼品質受美國 Service Center (如 Metallia, Reliance) 高度認可。",
    cons: "① 25% 關稅墊高資金週轉成本；② 美國本土電弧爐廠 (Nucor, SDI) 交期短，若美廠降價搶單會壓縮進口價差。"
  },
  {
    region: "歐洲",
    country: "🇪🇺 歐盟 (European Union)",
    badge: "AD 20.7% ＋ 防衛配額 ＋ CBAM",
    badgeColor: "bg-rose-100 text-rose-900 border-rose-300",
    tariffs: [
      { item: "冷軋反傾銷稅 (AD)", rate: "20.7% (中鋼稅率)", status: "高壁壘（大陸 19.7%~22.1%）" },
      { item: "鋼鐵防衛措施 (Safeguard)", rate: "配額內 0% / 超額 25%", status: "按季控管（台灣具獨立國別配額）" },
      { item: "CBAM 碳邊境調整機制", rate: "2026 起正式計費", status: "按實際碳排申報（中鋼高爐排碳需精算）" }
    ],
    pros: "① 台灣在歐盟冷軋 (Category 2) 擁有「獨立國別配額」，不需與其他國家搶『其他國 (Other Countries)』配額池，排船期較可控；② 高強度鋼、特殊深衝料 (DC06/IF) 歐廠交期長，客戶仍有剛性補庫需求。",
    cons: "① 20.7% AD 稅率極重，普碳商業級 (DC01) 完稅後 (DDP) 難以與歐廠競爭；② 2026 年 CBAM 正式進入財務清繳期，進口商對碳排數據與成本分攤態度謹慎。"
  },
  {
    region: "英國",
    country: "🇬🇧 英國 (United Kingdom)",
    badge: "獨立防衛配額｜無冷軋 AD",
    badgeColor: "bg-emerald-100 text-emerald-900 border-emerald-300",
    tariffs: [
      { item: "冷軋反傾銷稅 (AD)", rate: "0% (英國未延續歐盟對台 CR AD)", status: "重大優勢！" },
      { item: "UK 鋼鐵防衛配額", rate: "配額內 0% / 超額 25%", status: "按季分配（台灣享有國別配額）" },
      { item: "UK CBAM", rate: "預計 2027 年實施", status: "2026 年仍處於緩衝籌備期" }
    ],
    pros: "① 英國脫歐後未對台灣冷軋課徵反傾銷稅，相較出口歐盟省下 20.7% 稅負，是歐洲區最具利潤潛力的突破口；② 英國本土冷軋產能萎縮（Tata Steel Port Talbot 轉型停爐），進口依賴度大幅提升。",
    cons: "① 英國整體製造業需求復甦較緩；② 國別配額總量較歐盟小，需精準控管到港時間避免超額被課 25%。"
  },
  {
    region: "韓國",
    country: "🇰🇷 韓國 (South Korea)",
    badge: "零關稅｜本土雙雄主導",
    badgeColor: "bg-blue-100 text-blue-900 border-blue-300",
    tariffs: [
      { item: "MFN / WTO 基礎關稅", rate: "0% (鋼鐵產品零關稅)", status: "無關稅壁壘" },
      { item: "反傾銷稅 (AD)", rate: "0% (無針對台灣 CR)", status: "自由貿易" }
    ],
    pros: "① 零關稅且船期僅 2-3 天，補貨極快；② 中鋼在特定高品級冷軋、特殊規格與電磁鋼 (ES) 領域，可作為韓國買家分散 POSCO / Hyundai 單一供應風險的第二來源。",
    cons: "① 韓國本土 POSCO 與 Hyundai Steel 產能龐大且護盤意願強；② 中國低價熱冷軋大量湧入韓國市場，壓低當地流通行情。"
  },
  {
    region: "中南美",
    country: "🇮🇳 印度 (India) & 🇧🇷 巴西 (Brazil)",
    badge: "印度 BIS 認證｜巴西 TRQ 配額",
    badgeColor: "bg-purple-100 text-purple-900 border-purple-300",
    tariffs: [
      { item: "印度基礎關稅 (BCD)", rate: "7.5% ~ 15% (視稅則)", status: "強制要求 BIS / QCO 認證" },
      { item: "巴西進口配額 (TRQ)", rate: "配額內 9%~12% / 超額 25%", status: "每 4 個月檢討一次配額額度" }
    ],
    pros: "① 印度實施嚴格的 BIS 與 QCO 品質強制認證，擋掉大量未認證外國鋼廠，中鋼已取得完整 BIS 證書，具備『合規通行證』優勢；② 巴西汽車與家電製造業對高品級冷軋仍有穩定進口需求。",
    cons: "① 印度本土鋼廠 (JSW, Tata) 擴產快且常發起貿易救濟調查；② 巴西 TRQ 配額一旦用罄，25% 懲罰性關稅將使接單停滯。"
  }
];

let marketPricesData = JSON.parse(localStorage.getItem("p15_market_prices")) || DEFAULT_MARKET_PRICES;
let tradeBarriersData = JSON.parse(localStorage.getItem("p15_trade_barriers")) || DEFAULT_TRADE_BARRIERS;

function renderMarketPrices() {
  const tbody = document.getElementById("competitorTableBody");
  if (!tbody) return;
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").toLowerCase();

  const filtered = marketPricesData.filter(item => {
    const matchRegion = region === "ALL" || item.region === region;
    const matchSearch = !search || JSON.stringify(item).toLowerCase().includes(search);
    return matchRegion && matchSearch;
  });

  tbody.innerHTML = filtered.map((item, idx) => `
    <tr class="hover:bg-slate-50 transition">
      <td class="py-3 px-4 font-bold text-slate-800">${item.region}</td>
      <td class="py-3 px-4 font-semibold text-blue-900">${item.benchmark}</td>
      <td class="py-3 px-3 text-slate-700">${item.product}</td>
      <td class="py-3 px-3 font-extrabold text-slate-900">${item.localPrice}</td>
      <td class="py-3 px-4 font-bold text-emerald-700">${item.cscRef} <span class="block text-[11px] font-normal text-slate-500">價差：${item.spread}</span></td>
      <td class="py-3 px-4 text-xs">
        <span class="inline-block px-2 py-0.5 rounded font-bold mb-1 ${item.trend.includes('↑') ? 'bg-rose-100 text-rose-800' : (item.trend.includes('↓') ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700')}">${item.trend}</span>
        <div class="text-slate-600">${item.note}</div>
      </td>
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
    // 支援 Tab (Excel 複製) 或逗號分隔：區域, 指標名稱, 當地價格, 中鋼參考價, 趨勢, 備註
    const parts = line.includes("\t") ? line.split("\t") : line.split(",");
    if (parts.length >= 3) {
      marketPricesData.unshift({
        region: (parts[0] || "北美").trim(),
        benchmark: (parts[1] || "Fastmarkets 報價").trim(),
        product: "冷軋 (CR Coil)",
        localPrice: (parts[2] || "-").trim(),
        cscRef: (parts[3] || "依公式試算").trim(),
        spread: "即時更新",
        trend: (parts[4] || "→ 最新").trim(),
        note: (parts[5] || "由 Fastmarkets / 市場日報匯入").trim()
      });
      addedCount++;
    }
  });

  if (addedCount > 0) {
    localStorage.setItem("p15_market_prices", JSON.stringify(marketPricesData));
    renderMarketPrices();
    document.getElementById("fastmarketsPasteInput").value = "";
    alert(`✅ 成功匯入 ${addedCount} 筆最新市場行情！`);
  } else {
    alert("格式無法辨識，請確認每行至少包含：區域, 價格指標, 當地價格");
  }
}

function resetMarketPrices() {
  if (confirm("確定要將行情表還原為系統預設值嗎？")) {
    marketPricesData = JSON.parse(JSON.stringify(DEFAULT_MARKET_PRICES));
    localStorage.removeItem("p15_market_prices");
    renderMarketPrices();
  }
}

function renderTradeBarriers() {
  const container = document.getElementById("policyContainer");
  if (!container) return;
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").toLowerCase();

  const filtered = tradeBarriersData.filter(item => {
    const matchRegion = region === "ALL" || item.region === region;
    const matchSearch = !search || JSON.stringify(item).toLowerCase().includes(search);
    return matchRegion && matchSearch;
  });

  container.innerHTML = filtered.map(b => `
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


// 與既有 app.js 連動：攔截 switchView / setRegionFilter / globalSearch，確保 B-1/B-2/B-4/B-5 與 B-3/C-1 同步運作
window.addEventListener("load", () => {
  renderMarketPrices();
  renderTradeBarriers();

  if (typeof window.setRegionFilter === "function") {
    const origSetRegion = window.setRegionFilter;
    window.setRegionFilter = function(region) {
      window.CURRENT_REGION = region;
      origSetRegion(region);
      renderMarketPrices();
      renderTradeBarriers();
    };
  }

  if (typeof window.switchView === "function") {
    const origSwitchView = window.switchView;
    window.switchView = function(viewId) {
      origSwitchView(viewId);
      if (viewId === "calc-ddp" && typeof calcEUDDP === "function") {
        calcEUDDP();
        calcEUReverse();
      }
      if (viewId === "market") renderMarketPrices();
      if (viewId === "policy") renderTradeBarriers();
    };
  }

  const searchEl = document.getElementById("globalSearch");
  if (searchEl) {
    searchEl.addEventListener("input", () => {
      renderMarketPrices();
      renderTradeBarriers();
    });
  }
});
