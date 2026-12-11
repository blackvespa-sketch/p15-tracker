// js/intel-barriers.js - V6.16 全球行情長期趨勢圖 (Chart.js) + 每日新聞摘要庫 + Fastmarkets PDF 拖曳自動擷取 + 本機 Gemini API Key + 各國貿易壁壘庫

const DEFAULT_FAST_PRICES = [
  { region: "北美", country: "美國", mill: "Steel cold-rolled coil, fob mill US (MB-STE-0185)", product: "CR", price: "$1,764/MT (原 $80/cwt)", note: "[2026-12-03] 漲跌 1 (1.27%)" },
  { region: "北美", country: "美國", mill: "Steel cold-rolled coil, import, ddp Houston (MB-STE-0181)", product: "CR", price: "$1,301–$1,356/MT (原 $1,180–$1,230/ST)", note: "[2026-12-02] 漲跌 -30 (-2.43%)" },
  { region: "歐洲", country: "北歐", mill: "Steel cold-rolled coil domestic, exw Northern Europe (MB-STE-0026)", product: "CR", price: "€910–€920/MT", note: "[2026-12-02] 漲跌 0 (0.00%)" },
  { region: "歐洲", country: "北歐", mill: "Steel cold-rolled coil import, cfr main port Northern Europe (MB-STE-0044)", product: "CR", price: "€720–€730/MT", note: "[2026-12-02] 漲跌 12.5 (1.75%)" }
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

const LOCAL_GEMINI_KEY_STORAGE = "p15_local_gemini_api_key_v1";

let extraMarketPrices = JSON.parse(localStorage.getItem("p15_market_prices_extra")) || [];
let extraPriceHistory = JSON.parse(localStorage.getItem("p15_price_history_extra")) || [];
let extraMarketSummaries = JSON.parse(localStorage.getItem("p15_market_summaries_extra")) || [];
let tradeBarriersData = JSON.parse(localStorage.getItem("p15_trade_barriers")) || DEFAULT_TRADE_BARRIERS;
let cleanNewsCache = JSON.parse(localStorage.getItem("p15_clean_news_cache") || "{}");

let currentChartProduct = "CR";
let currentMarketTableMode = "LATEST";
let priceChartInstance = null;

function getLocalGeminiApiKey() {
  return (localStorage.getItem(LOCAL_GEMINI_KEY_STORAGE) || "").trim();
}

function syncLocalGeminiKeyInput() {
  const input = document.getElementById("localGeminiApiKeyInput");
  const status = document.getElementById("localGeminiKeyStatus");
  const key = getLocalGeminiApiKey();
  if (input) input.value = key;
  if (status) {
    status.innerText = key
      ? "✅ 已設定本機 Gemini API Key（僅存於本機 localStorage，不會上傳 GitHub）"
      : "ℹ️ 未設定本機 Key（可點「📋 複製精簡新聞給 AI」貼回，省約 85% Token）";
  }
}

function saveLocalGeminiApiKey() {
  const input = document.getElementById("localGeminiApiKeyInput");
  const val = (input?.value || "").trim();
  if (!val) {
    localStorage.removeItem(LOCAL_GEMINI_KEY_STORAGE);
    syncLocalGeminiKeyInput();
    alert("已清除本機 Gemini API Key。");
    return;
  }
  localStorage.setItem(LOCAL_GEMINI_KEY_STORAGE, val);
  syncLocalGeminiKeyInput();
  alert("✅ 已儲存本機 Gemini API Key（僅存於此瀏覽器 localStorage，不會寫入 GitHub）。");
}

function clearLocalGeminiApiKey() {
  localStorage.removeItem(LOCAL_GEMINI_KEY_STORAGE);
  syncLocalGeminiKeyInput();
  alert("已移除本機 Gemini API Key。");
}

function isTextSummaryModel(modelName) {
  const n = String(modelName || "").toLowerCase();
  if (!n) return false;
  const blocked = ["tts", "audio", "image", "imagen", "veo", "embedding", "aqa", "live", "native-audio"];
  return !blocked.some(b => n.includes(b));
}

async function resolveAvailableGeminiModel(apiKey) {
  const listResp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
  );
  if (!listResp.ok) {
    const errBody = await listResp.text();
    throw new Error(`無法查詢模型清單 (HTTP ${listResp.status})：${errBody.slice(0, 160)}`);
  }
  const listData = await listResp.json();
  const validModels = (listData.models || [])
    .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
    .map(m => String(m.name || "").replace(/^models\//, ""))
    .filter(isTextSummaryModel);

  if (validModels.length === 0) {
    throw new Error("此 API Key 帳號目前沒有支援文字生成的可用模型。");
  }

  const preferred =
    validModels.find(n => n.includes("flash") && !n.includes("lite") && !n.includes("8b")) ||
    validModels.find(n => n.includes("flash")) ||
    validModels.find(n => n.includes("pro")) ||
    validModels[0];

  return { preferred, fallbackList: validModels };
}

async function generateSummaryViaLocalGemini(compactNewsText, reportDate, fileName) {
  const apiKey = getLocalGeminiApiKey();
  if (!apiKey || !compactNewsText) return null;

  const { preferred, fallbackList } = await resolveAvailableGeminiModel(apiKey);
  const modelsToTry = [preferred, ...fallbackList.filter(m => m !== preferred)].slice(0, 4);

  const prompt = [
    `請根據以下已淨化之 Fastmarkets 新聞純文字，為中貿國際 P15（扁平材外銷：冷軋 CR、電磁鋼 ES、電鍍鋅 EG）產出繁體中文重點摘要與 P15 業務建議。`,
    `請嚴格回傳合法 JSON（不要包含多餘說明），格式如下：`,
    `{"date":"${reportDate}","source":"${fileName} (Gemini 摘要)","macroPolicy":[""],"steelDynamics":[""],"competitorMoves":[""],"taiwanAsia":[""],"p15Action":""}`,
    ``,
    compactNewsText
  ].join("\n");

  let lastError = null;
  for (const model of modelsToTry) {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 }
        })
      }
    );

    if (resp.ok) {
      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const cleaned = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
      return JSON.parse(cleaned);
    }

    const errBody = await resp.text();
    lastError = new Error(`模型 ${model} 回應 HTTP ${resp.status}：${errBody.slice(0, 160)}`);
    if (resp.status !== 400 && resp.status !== 404) {
      throw lastError;
    }
  }

  throw lastError || new Error("所有可用文字模型皆呼叫失敗");
}

function detectRegionAndCountry(desc) {
  const d = " " + desc.toLowerCase() + " ";
  if (d.includes(" us ") || d.includes(" us,") || d.includes("midwest") || d.includes("houston") || d.includes("gulf") || d.includes("us south")) {
    return { region: "北美", country: "美國" };
  }
  if (d.includes("canada")) return { region: "北美", country: "加拿大" };
  if (d.includes(" uk ") || d.includes(" uk,") || d.includes("united kingdom")) return { region: "英國", country: "英國" };
  if (d.includes("northern europe")) return { region: "歐洲", country: "北歐" };
  if (d.includes("southern europe") || d.includes("italy") || d.includes("spain")) return { region: "歐洲", country: "南歐/義西" };
  if (d.includes("europe")) return { region: "歐洲", country: "歐洲" };
  if (d.includes("korea")) return { region: "韓國", country: "韓國" };
  if (d.includes("brazil")) return { region: "中南美", country: "巴西" };
  if (d.includes("south america") || d.includes("latin america")) return { region: "中南美", country: "南美/拉美" };
  if (d.includes("mexico")) return { region: "中南美", country: "墨西哥" };
  if (d.includes("india")) return { region: "中南美", country: "印度" };
  if (d.includes("china")) return { region: "其他", country: "中國" };
  if (d.includes("vietnam") || d.includes("southeast asia")) return { region: "其他", country: "越南/東南亞" };
  if (d.includes("turkey") || d.includes("uae") || d.includes("saudi") || d.includes("jebel ali")) return { region: "其他", country: "土耳其/中東" };
  return { region: "其他", country: "國際市場" };
}

function detectProductTag(desc, symbol) {
  if (symbol && symbol.startsWith("MB-STS-")) return "OTHER";
  const d = desc.toLowerCase();
  if (["steel bar", "pipe", "tube", "plate", "wire rod", "rebar", "beam", "section", "billet", "slab"].some(k => d.includes(k))) {
    return "OTHER";
  }
  if (d.includes("galvanized") || d.includes("galvalume") || d.includes("al-zn") || d.includes("prepainted")) return "HDG/GL";
  if (d.includes("cold-rolled") || d.includes("cold rolled")) return "CR";
  if (d.includes("hot-rolled") || d.includes("hot rolled")) return "HR";
  return "OTHER";
}

function convertPriceToMtObject(desc, lowVal, highVal) {
  const d = desc.toLowerCase();
  const hasHigh = highVal !== null && !isNaN(highVal) && highVal !== lowVal;
  const midVal = hasHigh ? (lowVal + highVal) / 2.0 : lowVal;
  const fmtInt = (n) => Math.round(n).toLocaleString();

  if (d.includes("$/cwt") || d.includes("usd/cwt")) {
    const mtLow = Math.round(lowVal * 22.0462);
    const mtMid = Math.round(midVal * 22.0462);
    const origStr = hasHigh ? `$${lowVal}–${highVal}/cwt` : `$${lowVal}/cwt`;
    const mtStr = hasHigh ? `$${fmtInt(mtLow)}–$${fmtInt(highVal * 22.0462)}/MT` : `$${fmtInt(mtLow)}/MT`;
    return { priceMt: mtMid, currency: "USD", text: `${mtStr} (原 ${origStr})` };
  }
  if (d.includes("short ton") || d.includes("$/st")) {
    const mtLow = Math.round(lowVal * 1.10231);
    const mtMid = Math.round(midVal * 1.10231);
    const origStr = hasHigh ? `$${lowVal.toLocaleString()}–$${highVal.toLocaleString()}/ST` : `$${lowVal.toLocaleString()}/ST`;
    const mtStr = hasHigh ? `$${fmtInt(mtLow)}–$${fmtInt(highVal * 1.10231)}/MT` : `$${fmtInt(mtLow)}/MT`;
    return { priceMt: mtMid, currency: "USD", text: `${mtStr} (原 ${origStr})` };
  }
  if (d.includes("€/tonne") || d.includes("eur/tonne")) {
    const text = hasHigh ? `€${lowVal.toLocaleString()}–€${highVal.toLocaleString()}/MT` : `€${lowVal.toLocaleString()}/MT`;
    return { priceMt: Math.round(midVal * 10) / 10, currency: "EUR", text };
  }
  if (d.includes("$/tonne") || d.includes("usd/tonne")) {
    const text = hasHigh ? `$${lowVal.toLocaleString()}–$${highVal.toLocaleString()}/MT` : `$${lowVal.toLocaleString()}/MT`;
    return { priceMt: Math.round(midVal * 10) / 10, currency: "USD", text };
  }
  let unit = " /MT";
  if (d.includes("reais")) unit = " BRL/MT";
  else if (d.includes("rupees")) unit = " INR/MT";
  else if (d.includes("yuan")) unit = " RMB/MT";
  const text = hasHigh ? `${lowVal.toLocaleString()}–${highVal.toLocaleString()}${unit}` : `${lowVal.toLocaleString()}${unit}`;
  return { priceMt: midVal, currency: "LOCAL", text };
}

function parseEnDateToIso(s) {
  const monthMap = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug:"08", sep:"09", oct:"10", nov:"11", dec:"12" };
  const m = s.match(/(\d{1,2})\s+([A-Za-z]{3})\s+(20\d{2})/);
  if (m) {
    return `${m[3]}-${monthMap[m[2].toLowerCase()] || "01"}-${m[1].padStart(2, "0")}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function parseFastmarketsBlockWithHistory(rawText) {
  const latestList = [];
  const historyList = [];
  const lines = rawText.split("\n").map(l => l.trim()).filter(l => l);
  const symbolRegex = /^(MB-[A-Z]{3}-\d{4})\b(.*)$/;
  const hasSymbol = lines.some(l => symbolRegex.test(l));

  if (hasSymbol) {
    let blocks = [];
    let current = null;
    lines.forEach(line => {
      const m = line.match(symbolRegex);
      if (m) {
        if (current) blocks.push(current);
        current = { symbol: m[1], rest: [m[2].trim()].filter(Boolean) };
      } else if (current) {
        if (line.startsWith("This material is provided") || line.endsWith("prices")) {
          blocks.push(current);
          current = null;
        } else {
          current.rest.push(line);
        }
      }
    });
    if (current) blocks.push(current);

    const monthMap = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug:"08", sep:"09", oct:"10", nov:"11", dec:"12" };

    blocks.forEach(b => {
      const fullText = b.rest.join(" ");
      const dateMatch = fullText.match(/(\d{1,2}\s+[A-Za-z]{3}\s+20\d{2})/);
      if (!dateMatch) return;

      const desc = fullText.slice(0, fullText.indexOf(dateMatch[0])).replace(/\|/g, " ").replace(/\s+/g, " ").trim();
      const product = detectProductTag(desc, b.symbol);
      if (product === "OTHER") return;

      const isoDate = parseEnDateToIso(dateMatch[1]);
      const afterDate = fullText.slice(fullText.indexOf(dateMatch[0]) + dateMatch[0].length);
      const monthMatch = afterDate.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(20\d{2})\b/);
      const priceZone = monthMatch ? afterDate.slice(0, afterDate.indexOf(monthMatch[0])) : afterDate;
      const avgZone = monthMatch ? afterDate.slice(afterDate.indexOf(monthMatch[0]) + monthMatch[0].length) : "";
      const avgIsoDate = monthMatch ? `${monthMatch[2]}-${monthMap[monthMatch[1].toLowerCase()]}-30` : null;

      const changeMatch = priceZone.match(/([+-]?\d+(?:\.\d+)?)\s*\(([+-]?\d+(?:\.\d+)?%)\)/);
      const changeStr = changeMatch ? `漲跌 ${changeMatch[1]} (${changeMatch[2]})` : "Fastmarkets 評估價";
      const purePricePart = changeMatch ? priceZone.slice(0, priceZone.indexOf(changeMatch[0])) : priceZone;

      const nums = (purePricePart.replace(/\|/g, " ").match(/\d+(?:\.\d+)?/g) || []).map(Number);
      if (nums.length > 0 && desc) {
        const lowVal = nums[0];
        const highVal = nums.length >= 2 ? nums[1] : null;
        const { region, country } = detectRegionAndCountry(desc);
        const cleanDesc = desc.replace(/,\s*(?:\$\/cwt|\$\/short ton|€\/tonne|\$\/tonne|Reais\/tonne|rupees\/tonne|yuan\/tonne).*$/i, "");
        const conv = convertPriceToMtObject(desc, lowVal, highVal);

        latestList.push({
          region,
          country,
          mill: `${cleanDesc} (${b.symbol})`,
          product,
          price: conv.text,
          note: `[${isoDate}] ${changeStr}`
        });

        if (conv.currency === "USD" || conv.currency === "EUR") {
          historyList.push({
            date: isoDate,
            symbol: b.symbol,
            product,
            region,
            country,
            label: `${cleanDesc} (${b.symbol})`,
            priceMt: conv.priceMt,
            currency: conv.currency,
            rawPrice: conv.text,
            change: changeMatch ? changeMatch[2] : "0.00%"
          });

          if (avgIsoDate && avgZone) {
            const avgNums = (avgZone.replace(/\|/g, " ").match(/\d+(?:\.\d+)?/g) || []).map(Number);
            if (avgNums.length > 0) {
              const aConv = convertPriceToMtObject(desc, avgNums[0], avgNums.length >= 2 ? avgNums[1] : null);
              historyList.push({
                date: avgIsoDate,
                symbol: b.symbol,
                product,
                region,
                country,
                label: `${cleanDesc} (${b.symbol})`,
                priceMt: aConv.priceMt,
                currency: aConv.currency,
                rawPrice: `${aConv.text} [上月均價]`,
                change: "月均基準"
              });
            }
          }
        }
      }
    });
  }
  return { latestList, historyList };
}

function mergePriceHistory(newEntries) {
  const dbHist = Array.isArray(window.DB?.priceHistory) ? window.DB.priceHistory : [];
  const map = new Map();
  [...dbHist, ...extraPriceHistory].forEach(item => {
    map.set(`${item.date}_${item.symbol}`, item);
  });
  newEntries.forEach(item => {
    map.set(`${item.date}_${item.symbol}`, item);
  });
  const merged = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  extraPriceHistory = merged;
  localStorage.setItem("p15_price_history_extra", JSON.stringify(merged));
  if (window.DB) {
    window.DB.priceHistory = merged;
  }
  return merged;
}

function getAllPriceHistory() {
  if (extraPriceHistory.length > 0) return extraPriceHistory;
  return Array.isArray(window.DB?.priceHistory) ? window.DB.priceHistory : [];
}

function setChartProduct(prod) {
  currentChartProduct = prod;
  const idMap = { "CR": "chart-btn-CR", "HR": "chart-btn-HR", "HDG/GL": "chart-btn-HDG" };
  Object.entries(idMap).forEach(([k, btnId]) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.className = "chart-prod-btn px-3 py-1.5 rounded-lg text-xs font-bold " +
      (k === prod ? "bg-blue-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200");
  });
  renderPriceTrendChart();
}

function renderPriceTrendChart() {
  const canvas = document.getElementById("priceTrendCanvas");
  if (!canvas || typeof Chart === "undefined") return;

  const history = getAllPriceHistory();
  const region = window.CURRENT_REGION || "ALL";

  let filtered = history.filter(h => h.product === currentChartProduct);
  if (region !== "ALL") {
    const regFiltered = filtered.filter(h => h.region && h.region.includes(region));
    if (regFiltered.length > 0) filtered = regFiltered;
  }

  const prioritySymbols = [
    "MB-STE-0185", "MB-STE-0181", "MB-STE-0026", "MB-STE-0044", "MB-STE-0103", "MB-STE-0145",
    "MB-STE-0184", "MB-STE-0180", "MB-STE-0028", "MB-STE-0046", "MB-STE-0102", "MB-STE-0144",
    "MB-STE-0186", "MB-STE-0030", "MB-STE-0091", "MB-STE-0104", "MB-STE-0009"
  ];

  const allDates = Array.from(new Set(filtered.map(h => h.date))).sort();
  const bySymbol = {};
  filtered.forEach(item => {
    if (!bySymbol[item.symbol]) {
      bySymbol[item.symbol] = {
        symbol: item.symbol,
        label: item.label.replace(/\s*\(MB-STE-\d+\)/, ""),
        currency: item.currency,
        region: item.region,
        points: {}
      };
    }
    bySymbol[item.symbol].points[item.date] = item.priceMt;
  });

  let seriesList = Object.values(bySymbol);
  seriesList.sort((a, b) => {
    const ia = prioritySymbols.indexOf(a.symbol);
    const ib = prioritySymbols.indexOf(b.symbol);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
  seriesList = seriesList.slice(0, 7);

  const palette = ["#1d4ed8", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2", "#4b5563"];
  const datasets = seriesList.map((s, idx) => {
    const color = palette[idx % palette.length];
    return {
      label: `${s.label} (${s.currency}/MT)`,
      data: allDates.map(d => s.points[d] !== undefined ? s.points[d] : null),
      borderColor: color,
      backgroundColor: color + "22",
      yAxisID: s.currency === "EUR" ? "yEUR" : "yUSD",
      tension: 0.25,
      spanGaps: true,
      borderWidth: 2.5,
      pointRadius: 4,
      pointHoverRadius: 6
    };
  });

  if (priceChartInstance) {
    priceChartInstance.destroy();
  }

  priceChartInstance = new Chart(canvas, {
    type: "line",
    data: { labels: allDates, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y !== null ? ctx.parsed.y.toLocaleString() : "-"}`
          }
        }
      },
      scales: {
        yUSD: {
          type: "linear",
          position: "left",
          title: { display: true, text: "USD / MT", font: { size: 11, weight: "bold" } },
          ticks: { font: { size: 10 } }
        },
        yEUR: {
          type: "linear",
          position: "right",
          grid: { drawOnChartArea: false },
          title: { display: true, text: "EUR / MT", font: { size: 11, weight: "bold" } },
          ticks: { font: { size: 10 } }
        },
        x: { ticks: { font: { size: 11 } } }
      }
    }
  });
}

function exportPriceHistoryCsv() {
  const history = getAllPriceHistory();
  if (!history.length) {
    alert("目前尚無歷史價格資料可匯出。");
    return;
  }
  const header = ["日期", "代碼", "鋼種", "區域", "國家", "報價指標", "公噸均價", "幣別", "原始報價區間", "漲跌幅"];
  const rows = history.map(h => [
    h.date, h.symbol, h.product, h.region, h.country,
    `"${(h.label || "").replace(/"/g, '""')}"`,
    h.priceMt, h.currency,
    `"${(h.rawPrice || "").replace(/"/g, '""')}"`,
    h.change || ""
  ].join(","));
  const csvContent = "\uFEFF" + [header.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `P15_Fastmarkets_PriceHistory_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function getAllMarketSummaries() {
  const dbSums = Array.isArray(window.DB?.marketSummaries) ? window.DB.marketSummaries : [];
  const map = new Map();
  dbSums.forEach(s => map.set(s.date, s));
  extraMarketSummaries.forEach(s => map.set(s.date, s));
  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function renderMarketSummaries() {
  syncLocalGeminiKeyInput();
  const selectEl = document.getElementById("summaryDateSelect");
  const container = document.getElementById("marketSummaryContainer");
  if (!selectEl || !container) return;

  const summaries = getAllMarketSummaries();
  if (summaries.length === 0) {
    selectEl.innerHTML = `<option value="">尚無摘要</option>`;
    container.innerHTML = `<div class="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-slate-500 text-center">尚無新聞摘要（拖曳上傳 Fastmarkets PDF 或點擊右上角「新增 / 編輯當日摘要」即可建立）。</div>`;
    return;
  }

  const prevVal = selectEl.value;
  selectEl.innerHTML = summaries.map(s => `<option value="${s.date}">${s.date}（${s.source || "Fastmarkets"}）</option>`).join("");
  if (prevVal && summaries.some(s => s.date === prevVal)) {
    selectEl.value = prevVal;
  }

  const chosen = summaries.find(s => s.date === selectEl.value) || summaries[0];
  const renderBullets = (arr) => {
    if (!Array.isArray(arr) || arr.length === 0) return `<p class="text-slate-400">無重點紀錄</p>`;
    return `<ul class="list-disc pl-4 space-y-1.5 text-slate-700 leading-relaxed">${arr.map(line => `<li>${line}</li>`).join("")}</ul>`;
  };

  const isAutoDraft = String(chosen.source || "").includes("自動萃取");
  const autoNotice = isAutoDraft
    ? `<div class="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 flex flex-wrap items-center justify-between gap-2">
        <span>💡 <b>目前為離線分欄快篩版：</b>若已設定本機 Gemini API Key，拖曳 PDF 時會自動產出中文四大摘要與 P15 建議；未設定 Key 也可點「<b>📋 複製精簡新聞給 AI（省 85% Token）</b>」後貼回。</span>
       </div>`
    : "";

  container.innerHTML = `
    ${autoNotice}
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
        <div class="font-extrabold text-slate-900 text-xs">1. 總體經濟與政策</div>
        ${renderBullets(chosen.macroPolicy)}
      </div>
      <div class="p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
        <div class="font-extrabold text-blue-950 text-xs">2. 鋼鐵與產業動態</div>
        ${renderBullets(chosen.steelDynamics)}
      </div>
      <div class="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
        <div class="font-extrabold text-amber-950 text-xs">3. 競爭鋼廠與企業動態</div>
        ${renderBullets(chosen.competitorMoves)}
      </div>
      <div class="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
        <div class="font-extrabold text-emerald-950 text-xs">4. 台灣與亞洲相關</div>
        ${renderBullets(chosen.taiwanAsia)}
      </div>
    </div>
    ${chosen.p15Action ? `
      <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 leading-relaxed">
        <span class="font-extrabold text-rose-800 mr-1">🎯 P15 業務行動建議：</span>${chosen.p15Action}
      </div>
    ` : ""}
  `;
}

function copyCompactNewsPromptForAi() {
  const summaries = getAllMarketSummaries();
  const selectEl = document.getElementById("summaryDateSelect");
  const current = summaries.find(s => s.date === selectEl?.value) || summaries[0];
  const date = current?.date || new Date().toISOString().slice(0, 10);
  const source = (current?.source || "Fastmarkets Steel prices & news Daily").replace(" (自動萃取)", "");
  const cachedText = cleanNewsCache[date] || current?.cleanNewsText || "";

  if (!cachedText) {
    alert("⚠️ 目前選取的日期尚無本機淨化新聞純文字快取。\n請先將當日 Fastmarkets PDF 拖曳至上方虛線框，再點擊此按鈕！");
    return;
  }

  const promptText = [
    `請將以下已去除價格表的 Fastmarkets 精簡新聞純文字，整理為中貿國際 P15（扁平材外銷：冷軋 CR、電磁鋼 ES、電鍍鋅 EG）戰情摘要，嚴格輸出為純 JSON 格式，欄位如下：`,
    `{"date":"${date}","source":"${source}","macroPolicy":[""],"steelDynamics":[""],"competitorMoves":[""],"taiwanAsia":[""],"p15Action":""}`,
    ``,
    `--- 以下為已淨化之新聞純文字（共 ${cachedText.length} 字元，已省去約 85% PDF 表格 Token） ---`,
    cachedText
  ].join("\n");

  navigator.clipboard.writeText(promptText).then(() => {
    alert(`✅ 已複製「精簡新聞＋AI 指令」至剪貼簿！（僅 ${cachedText.length} 字元，省去約 85% Token）`);
  }).catch(() => {
    prompt("請全選複製以下文字貼給 Gemini：", promptText);
  });
}

function applySummaryJsonPaste() {
  const raw = document.getElementById("sum-json-paste")?.value || "";
  if (!raw.trim()) {
    alert("請先貼上 AI 產出的 JSON 內容！");
    return;
  }
  try {
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    const obj = JSON.parse(cleaned);
    if (obj.date) document.getElementById("sum-date").value = obj.date;
    if (obj.source) document.getElementById("sum-source").value = obj.source;
    if (Array.isArray(obj.macroPolicy)) document.getElementById("sum-macro").value = obj.macroPolicy.join("\n");
    if (Array.isArray(obj.steelDynamics)) document.getElementById("sum-steel").value = obj.steelDynamics.join("\n");
    if (Array.isArray(obj.competitorMoves)) document.getElementById("sum-comp").value = obj.competitorMoves.join("\n");
    if (Array.isArray(obj.taiwanAsia)) document.getElementById("sum-tw").value = obj.taiwanAsia.join("\n");
    if (obj.p15Action) document.getElementById("sum-action").value = obj.p15Action;
    document.getElementById("sum-json-paste").value = "";
    alert("✅ 已自動解析並填入所有欄位！請檢查無誤後點擊下方「儲存至草稿」。");
  } catch (e) {
    alert("❌ JSON 格式解析失敗，請確認貼上內容完整：\n" + e.message);
  }
}

function openEditSummaryModal() {
  const summaries = getAllMarketSummaries();
  const selectEl = document.getElementById("summaryDateSelect");
  const current = summaries.find(s => s.date === selectEl?.value) || summaries[0];

  document.getElementById("sum-date").value = current?.date || new Date().toISOString().slice(0, 10);
  document.getElementById("sum-source").value = (current?.source || "Fastmarkets Steel prices & news Daily").replace(" (自動萃取)", "");
  document.getElementById("sum-macro").value = (current?.macroPolicy || []).join("\n");
  document.getElementById("sum-steel").value = (current?.steelDynamics || []).join("\n");
  document.getElementById("sum-comp").value = (current?.competitorMoves || []).join("\n");
  document.getElementById("sum-tw").value = (current?.taiwanAsia || []).join("\n");
  document.getElementById("sum-action").value = current?.p15Action || "";
  const pasteBox = document.getElementById("sum-json-paste");
  if (pasteBox) pasteBox.value = "";
  openModal("editSummaryModal");
}

function upsertMarketSummaryObject(summaryObj) {
  if (!summaryObj || !summaryObj.date) return;
  extraMarketSummaries = [summaryObj, ...extraMarketSummaries.filter(s => s.date !== summaryObj.date)];
  localStorage.setItem("p15_market_summaries_extra", JSON.stringify(extraMarketSummaries));
  if (window.DB) {
    window.DB.marketSummaries = getAllMarketSummaries();
    if (typeof saveDraftToLocal === "function") saveDraftToLocal();
  }
}

function saveMarketSummaryForm() {
  const date = document.getElementById("sum-date").value.trim();
  if (!date) {
    alert("請填寫報告日期！");
    return;
  }
  const splitLines = (id) => document.getElementById(id).value.split("\n").map(l => l.trim()).filter(Boolean);
  const newObj = {
    date,
    source: document.getElementById("sum-source").value.trim() || "Fastmarkets 日報",
    macroPolicy: splitLines("sum-macro"),
    steelDynamics: splitLines("sum-steel"),
    competitorMoves: splitLines("sum-comp"),
    taiwanAsia: splitLines("sum-tw"),
    p15Action: document.getElementById("sum-action").value.trim()
  };

  upsertMarketSummaryObject(newObj);
  renderMarketSummaries();
  const selectEl = document.getElementById("summaryDateSelect");
  if (selectEl) {
    selectEl.value = date;
    renderMarketSummaries();
  }
  closeModal("editSummaryModal");
  alert("✅ 已儲存當日重點摘要！若要永久寫入 GitHub 供團隊共享，請點擊頂部「儲存並發布至 GitHub」。");
}

function isWatermarkNoise(line) {
  const low = String(line || "").toLowerCase();
  return (
    low.includes("mail.csc.com.tw") ||
    low.includes("@csc.com.tw") ||
    low.includes("utc") ||
    line.includes("下載")
  );
}

function autoExtractNewsSummaryFromPdfPages(columnAwarePagesArray, reportDate, fileName) {
  const cleanParagraphs = [];

  columnAwarePagesArray.slice(0, 7).forEach((pageColsText, pIdx) => {
    const rawLines = pageColsText.split("\n").map(l => l.trim()).filter(l => {
      if (l.length < 16) return false;
      if (isWatermarkNoise(l)) return false;
      if (l.startsWith("This material is provided") || l.startsWith("Fastmarkets Global") || l.startsWith("Steel prices & news")) return false;
      if (/^Page \d+ of \d+$/i.test(l) || /^\d{1,2} [A-Za-z]+ 20\d{2}$/.test(l)) return false;
      return true;
    });

    let buffer = "";
    rawLines.forEach(line => {
      const normalizedLine = line.replace(/([A-Za-z])-\s+([a-z])/g, "$1$2");
      if (!buffer) {
        buffer = normalizedLine;
      } else if (!/[.!?。”"]$/.test(buffer) && /^[a-z0-9($€£¥,"'—–-]/.test(normalizedLine)) {
        buffer += " " + normalizedLine;
      } else {
        cleanParagraphs.push(`[P.${pIdx + 1}] ${buffer}`);
        buffer = normalizedLine;
      }
    });
    if (buffer) cleanParagraphs.push(`[P.${pIdx + 1}] ${buffer}`);
  });

  const compactNewsText = cleanParagraphs.join("\n").slice(0, 6500);
  cleanNewsCache[reportDate] = compactNewsText;
  localStorage.setItem("p15_clean_news_cache", JSON.stringify(cleanNewsCache));

  const macro = [], steel = [], comp = [], tw = [];
  cleanParagraphs.forEach(p => {
    const low = p.toLowerCase();
    if (p.length < 32) return;
    if (macro.length < 4 && (low.includes("antidumping") || low.includes("anti-dumping") || low.includes("tariff") || low.includes("duty") || low.includes("duties") || low.includes("safeguard") || low.includes("cbam") || low.includes("quota"))) {
      macro.push(p);
    } else if (tw.length < 4 && (low.includes("taiwan") || low.includes("vietnam") || low.includes("formosa") || low.includes("hoa phat") || low.includes("csc") || low.includes("china steel"))) {
      tw.push(p);
    } else if (comp.length < 4 && (low.includes("baosteel") || low.includes("posco") || low.includes("hyundai") || low.includes("vinmetal") || low.includes("primetals") || low.includes("arcelor") || low.includes("nippon") || low.includes("jfe") || low.includes("stegra") || low.includes("tata"))) {
      comp.push(p);
    } else if (steel.length < 4 && (low.includes("midwest") || low.includes("northern europe") || low.includes("cold-rolled") || low.includes("hot-rolled") || low.includes("galvanized") || low.includes("index") || low.includes("hrc") || low.includes("crc"))) {
      steel.push(p);
    }
  });

  const existingDb = (window.DB?.marketSummaries || []).find(s => s.date === reportDate);
  if (existingDb) {
    existingDb.cleanNewsText = compactNewsText;
  }

  const autoObj = {
    date: reportDate,
    source: `${fileName} (自動萃取)`,
    cleanNewsText: compactNewsText,
    macroPolicy: macro.length ? macro : ["本期無新增重大關稅裁決"],
    steelDynamics: steel.length ? steel : ["詳見下方扁平材報價明細表"],
    competitorMoves: comp.length ? comp : ["本期無新增主要競廠調盤公告"],
    taiwanAsia: tw.length ? tw : ["亞洲區域行情持穩盤整"],
    p15Action: "已設定本機 Gemini API Key 者將自動產出中文摘要；未設定者可點「📋 複製精簡新聞給 AI（省 85% Token）」貼回。"
  };

  extraMarketSummaries = [autoObj, ...extraMarketSummaries.filter(s => s.date !== reportDate)];
  localStorage.setItem("p15_market_summaries_extra", JSON.stringify(extraMarketSummaries));
  if (window.DB) {
    window.DB.marketSummaries = getAllMarketSummaries();
  }
  return compactNewsText;
}

function setMarketTableMode(mode) {
  currentMarketTableMode = mode;
  const btnLatest = document.getElementById("tbl-mode-LATEST");
  const btnHist = document.getElementById("tbl-mode-HISTORY");
  if (btnLatest && btnHist) {
    btnLatest.className = "px-3 py-1 " + (mode === "LATEST" ? "font-bold bg-blue-900 text-white" : "font-semibold bg-white text-slate-700 hover:bg-slate-100");
    btnHist.className = "px-3 py-1 " + (mode === "HISTORY" ? "font-bold bg-blue-900 text-white" : "font-semibold bg-white text-slate-700 hover:bg-slate-100");
  }
  renderMarketPrices();
}

function updateMarketDateBadge() {
  const badgeEl = document.getElementById("marketDateBadge");
  if (!badgeEl) return;
  const localMeta = JSON.parse(localStorage.getItem("p15_market_meta") || "null");
  const dbDate = window.DB?.marketUpdatedAt || window.DB?.lastUpdated || "2026-12-07";
  const dbSource = window.DB?.marketSource || "data/db.json 線上資料庫";
  const histCount = getAllPriceHistory().length;

  if (localMeta && localMeta.date) {
    badgeEl.innerText = `📅 目前基準日：${localMeta.date}（歷史庫已累積 ${histCount} 筆）`;
  } else {
    badgeEl.innerText = `📅 目前基準日：${dbDate}（歷史庫已累積 ${histCount} 筆｜${dbSource}）`;
  }
}

function renderMarketPrices() {
  updateMarketDateBadge();
  renderPriceTrendChart();
  renderMarketSummaries();

  const tbody = document.getElementById("competitorTableBody");
  if (!tbody) return;
  const region = window.CURRENT_REGION || "ALL";
  const search = (document.getElementById("globalSearch")?.value || "").toLowerCase();

  let rowsToRender = [];
  if (currentMarketTableMode === "HISTORY") {
    const hist = getAllPriceHistory().slice().sort((a, b) => b.date.localeCompare(a.date));
    rowsToRender = hist.map(h => ({
      region: h.region,
      country: h.country,
      mill: h.label,
      product: h.product,
      price: h.rawPrice,
      note: `[${h.date}] ${h.change}`
    }));
  } else {
    const dbCompetitors = Array.isArray(window.DB?.competitors) ? window.DB.competitors : [];
    rowsToRender = extraMarketPrices.length > 0
      ? [...extraMarketPrices, ...dbCompetitors.filter(c => !String(c.mill || "").includes("(MB-STE-"))]
      : (dbCompetitors.length > 0 ? dbCompetitors : DEFAULT_FAST_PRICES);
  }

  const filtered = rowsToRender.filter(item => {
    if (region !== "ALL" && item.region && !item.region.includes(region)) return false;
    if (search && !JSON.stringify(item).toLowerCase().includes(search)) return false;
    return true;
  });

  tbody.innerHTML = filtered.map(item => `
    <tr class="hover:bg-slate-50 transition">
      <td class="py-2.5 px-4 font-bold text-slate-800 whitespace-nowrap">${item.region || "-"}</td>
      <td class="py-2.5 px-4 font-semibold text-blue-900">
        <span class="text-[11px] text-slate-500 block">${item.country || ""}</span>
        <span>${item.mill || "-"}</span>
      </td>
      <td class="py-2.5 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded bg-slate-100 font-semibold">${item.product || "-"}</span></td>
      <td class="py-2.5 px-4 font-extrabold text-emerald-800 whitespace-nowrap">${item.price || "-"}</td>
      <td class="py-2.5 px-4 text-xs text-slate-600 leading-relaxed">${item.note || "-"}</td>
    </tr>
  `).join("");
}

function handlePdfDragOver(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("pdfDropZone")?.classList.add("border-blue-700", "bg-blue-100", "scale-[1.01]");
}

function handlePdfDragLeave(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("pdfDropZone")?.classList.remove("border-blue-700", "bg-blue-100", "scale-[1.01]");
}

function handlePdfDrop(event) {
  event.preventDefault();
  event.stopPropagation();
  document.getElementById("pdfDropZone")?.classList.remove("border-blue-700", "bg-blue-100", "scale-[1.01]");
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    handleFastmarketsPdfUpload({ target: { files: [files[0]], value: "" } });
  }
}

function extractReportDateFromFileOrText(fileName, fullText) {
  const fnMatch = fileName.match(/(20\d{2})(\d{2})(\d{2})/);
  if (fnMatch) return `${fnMatch[1]}-${fnMatch[2]}-${fnMatch[3]}`;
  const monthMap = { jan:"01", feb:"02", mar:"03", apr:"04", may:"05", jun:"06", jul:"07", aug:"08", sep:"09", oct:"10", nov:"11", dec:"12" };
  const txtMatch = fullText.match(/(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})/i);
  if (txtMatch) {
    return `${txtMatch[3]}-${monthMap[txtMatch[2].slice(0, 3).toLowerCase()] || "01"}-${txtMatch[1].padStart(2, "0")}`;
  }
  return new Date().toISOString().slice(0, 10);
}

async function handleFastmarketsPdfUpload(event) {
  const file = event.target?.files?.[0];
  if (!file) return;

  const statusEl = document.getElementById("pdfParseStatus");
  if (statusEl) statusEl.innerText = "⏳ 正在解析 PDF 報價表與新聞摘要...";

  const fname = file.name.toLowerCase();
  if (fname.includes("amm news")) {
    alert("⚠️ 您上傳的是「AMM news」（非鐵金屬與廢鋼日報），裡面不包含冷軋、熱軋與鍍鋅價格表！\n\n請改選檔名為「Fastmarkets Steel prices & news Daily ...pdf」的檔案。");
    if (event.target) event.target.value = "";
    if (statusEl) statusEl.innerText = "❌ 檔案不符（非 Steel prices & news）";
    return;
  }
  if (fname.includes("steel news daily") && !fname.includes("prices")) {
    alert("⚠️ 您上傳的是「Steel news Daily」（7 頁純新聞精簡版），裡面沒有完整價格表！\n\n請改選檔名為「Fastmarkets Steel prices & news Daily ...pdf」（約 16 頁完整版）的檔案。");
    if (event.target) event.target.value = "";
    if (statusEl) statusEl.innerText = "❌ 檔案不符（無價格表）";
    return;
  }

  try {
    if (!window.pdfjsLib) {
      throw new Error("PDF 解析元件尚未載入完成，請確認網路連線後重新整理頁面。");
    }

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    let allLatest = [];
    let allHistory = [];
    let pagesTextArray = [];
    let columnAwareNewsArray = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      const midX = (viewport.width || 595) * 0.49;
      const textContent = await page.getTextContent();

      const linesMap = {};
      const leftMap = {};
      const rightMap = {};

      textContent.items.forEach(item => {
        const x = item.transform[4];
        const y = Math.round(item.transform[5] / 4) * 4;
        if (!linesMap[y]) linesMap[y] = [];
        linesMap[y].push({ x, str: item.str });

        const targetCol = x < midX ? leftMap : rightMap;
        if (!targetCol[y]) targetCol[y] = [];
        targetCol[y].push({ x, str: item.str });
      });

      const buildLines = (mapObj) => Object.keys(mapObj).map(Number).sort((a, b) => b - a).map(y =>
        mapObj[y].sort((a, b) => a.x - b.x).map(i => i.str).join(" ").replace(/\s+/g, " ").trim()
      ).filter(Boolean);

      const pageText = buildLines(linesMap).join("\n");
      pagesTextArray.push(pageText);

      const colText = [...buildLines(leftMap), ...buildLines(rightMap)].join("\n");
      columnAwareNewsArray.push(colText);

      if (pageText.includes("MB-STE-")) {
        const { latestList, historyList } = parseFastmarketsBlockWithHistory(pageText);
        allLatest.push(...latestList);
        allHistory.push(...historyList);
      }
    }

    const uniqueMap = new Map();
    allLatest.forEach(item => {
      const codeMatch = item.mill.match(/\((MB-[A-Z]{3}-\d{4})\)/);
      const key = codeMatch ? codeMatch[1] : item.mill;
      if (!uniqueMap.has(key)) uniqueMap.set(key, item);
    });
    const finalItems = Array.from(uniqueMap.values());

    if (finalItems.length === 0) {
      alert("⚠️ 未在 PDF 中偵測到冷軋 (CR)、熱軋 (HR) 或鍍鋅 (HDG/GL) 價格代碼。\n請確認上傳的是「Fastmarkets Steel prices & news Daily」完整版 PDF。");
      if (statusEl) statusEl.innerText = "⚠️ 未找到扁平材價格表";
    } else {
      const reportDate = extractReportDateFromFileOrText(file.name, pagesTextArray[0] || "");
      localStorage.setItem("p15_market_meta", JSON.stringify({ date: reportDate, source: file.name }));

      extraMarketPrices = finalItems;
      localStorage.setItem("p15_market_prices_extra", JSON.stringify(extraMarketPrices));

      const totalHist = mergePriceHistory(allHistory);
      const compactNewsText = autoExtractNewsSummaryFromPdfPages(columnAwareNewsArray, reportDate, file.name);

      let aiSummaryGenerated = false;
      if (getLocalGeminiApiKey() && compactNewsText) {
        if (statusEl) statusEl.innerText = "🤖 正在透過本機 Gemini API Key 產出中文四大摘要與 P15 建議...";
        try {
          const aiObj = await generateSummaryViaLocalGemini(compactNewsText, reportDate, file.name);
          if (aiObj) {
            upsertMarketSummaryObject({
              date: aiObj.date || reportDate,
              source: aiObj.source || `${file.name} (Gemini 摘要)`,
              cleanNewsText: compactNewsText,
              macroPolicy: Array.isArray(aiObj.macroPolicy) ? aiObj.macroPolicy : [],
              steelDynamics: Array.isArray(aiObj.steelDynamics) ? aiObj.steelDynamics : [],
              competitorMoves: Array.isArray(aiObj.competitorMoves) ? aiObj.competitorMoves : [],
              taiwanAsia: Array.isArray(aiObj.taiwanAsia) ? aiObj.taiwanAsia : [],
              p15Action: aiObj.p15Action || ""
            });
            aiSummaryGenerated = true;
          }
        } catch (aiErr) {
          console.warn("本機 Gemini 摘要呼叫略過（保留離線快篩摘要）:", aiErr);
        }
      }

      if (window.DB) {
        const oldManualCompetitors = (window.DB.competitors || []).filter(c => !String(c.mill || "").includes("(MB-STE-"));
        window.DB.competitors = [...finalItems, ...oldManualCompetitors];
        window.DB.marketUpdatedAt = reportDate;
        window.DB.marketSource = file.name;
        if (typeof saveDraftToLocal === "function") saveDraftToLocal();
      }

      renderMarketPrices();
      if (typeof checkStaleDataReminder === "function") checkStaleDataReminder();

      const crCount = finalItems.filter(i => i.product === "CR").length;
      const hrCount = finalItems.filter(i => i.product === "HR").length;
      const hdgCount = finalItems.filter(i => i.product === "HDG/GL").length;
      if (statusEl) {
        statusEl.innerText = `✅ 已更新 ${reportDate} 報價（CR ${crCount} / HR ${hrCount} / HDG ${hdgCount}）｜歷史庫累計 ${totalHist.length} 筆${aiSummaryGenerated ? "｜已產出中文四大摘要" : ""}`;
      }
      alert(`✅ PDF 解析與歷史累加完成！（基準日：${reportDate}）\n• 本次最新報價：CR ${crCount} 筆、HR ${hrCount} 筆、HDG/GL ${hdgCount} 筆\n• 歷史價格資料庫累計：${totalHist.length} 筆數據點\n• 新聞摘要：${aiSummaryGenerated ? "已透過本機 Gemini API Key 自動產出中文四大摘要與 P15 建議" : "已建立精簡快取（可一鍵複製省 85% Token）"}`);
    }
  } catch (err) {
    console.error("PDF 解析失敗:", err);
    alert("❌ 解析 PDF 時發生錯誤：" + err.message);
    if (statusEl) statusEl.innerText = "❌ 解析失敗";
  } finally {
    if (event.target) event.target.value = "";
  }
}

function importFastmarketsText() {
  const raw = document.getElementById("fastmarketsPasteInput")?.value || "";
  if (!raw.trim()) return;
  const parts = raw.split(",").map(s => s.trim());
  if (parts.length >= 4) {
    extraMarketPrices.unshift({
      region: parts[0] || "北美",
      country: parts[1] || "市場指標",
      mill: parts[2] || "手動快貼",
      product: parts[3] || "CR",
      price: parts[4] || "-",
      note: parts[5] || "手動快貼補充"
    });
    localStorage.setItem("p15_market_prices_extra", JSON.stringify(extraMarketPrices));
    document.getElementById("fastmarketsPasteInput").value = "";
    renderMarketPrices();
  }
}

function resetMarketPrices() {
  if (confirm("確定要清除本機瀏覽器暫存，還原為 GitHub 線上版 data/db.json 的歷史價格與摘要嗎？")) {
    extraMarketPrices = [];
    extraPriceHistory = [];
    extraMarketSummaries = [];
    cleanNewsCache = {};
    localStorage.removeItem("p15_market_prices_extra");
    localStorage.removeItem("p15_price_history_extra");
    localStorage.removeItem("p15_market_summaries_extra");
    localStorage.removeItem("p15_clean_news_cache");
    localStorage.removeItem("p15_market_meta");
    renderMarketPrices();
  }
}

// ==================== C-1 各國 AD / 關稅查詢 ＋ 雙 Excel 拖曳同步 ＋ 銷售決策 SWOT 戰情引擎 ====================
window.C1_STATE = {
  marketFilter: "ALL",
  productFilter: "CR",
  exporterFilter: "台灣",
  keyword: "",
  swotProduct: "CR",
  swotMarket: "ALL",
  c54Region: "ALL",
  c54Country: "ALL",
  c54Measure: "ALL",
  c54Status: "ALL",
  c54OnlyCsc: false,
  c54OnlyOpp: false,
  c54Keyword: ""
};

const C54_REGION_GROUPS = [
  { id: "ALL", label: "🌐 全部地區", match: () => true },
  { id: "NA",  label: "🇺🇸 北美 (美/加/墨)", match: c => /^(US|CA|MX)/i.test(c.country || "") },
  { id: "EU",  label: "🇪🇺 歐洲與英國", match: c => /^(EU|UK|UA|TR|RU|COP30)/i.test(c.country || "") },
  { id: "NEA", label: "🇰🇷 東北亞 (日/韓/中)", match: c => /^(KR|JP|CN)/i.test(c.country || "") },
  { id: "SEA", label: "🇻🇳 東南亞 (越/泰/印/馬)", match: c => /^(VN|TH|ID|MY)/i.test(c.country || "") },
  { id: "SAS", label: "🇧🇷 南亞/中南美/澳非", match: c => /^(BR|IN|PK|BD|PE|AU|ZA|SA|EG|IR|MA)/i.test(c.country || "") }
];

function setC54Filter(key, val) {
  window.C1_STATE[key] = val;
  if (key === "c54Region") {
    window.C1_STATE.c54Country = "ALL";
  }
  renderC54WeeklySection();
}

function toggleC54Flag(key) {
  window.C1_STATE[key] = !window.C1_STATE[key];
  renderC54WeeklySection();
}

function resetC54Filters() {
  window.C1_STATE.c54Region = "ALL";
  window.C1_STATE.c54Country = "ALL";
  window.C1_STATE.c54Measure = "ALL";
  window.C1_STATE.c54Status = "ALL";
  window.C1_STATE.c54OnlyCsc = false;
  window.C1_STATE.c54OnlyOpp = false;
  window.C1_STATE.c54Keyword = "";
  const kwEl = document.getElementById("c54-keyword-input");
  if (kwEl) kwEl.value = "";
  const mEl = document.getElementById("c54-measure-select");
  if (mEl) mEl.value = "ALL";
  const sEl = document.getElementById("c54-status-select");
  if (sEl) sEl.value = "ALL";
  renderC54WeeklySection();
}

function splitC54DescriptionLatestAndHistory(desc) {
  const txt = String(desc || "").trim();
  if (!txt) return { latest: "", history: "" };
  const lines = txt.split(/
+/).map(s => s.trim()).filter(Boolean);
  if (lines.length <= 2 && txt.length <= 260) {
    return { latest: txt, history: "" };
  }
  // 尋找最後一個日期標記（如 2026.11.30 / 2026/12/02）作為最新重點段落
  let lastDateIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^202\d[\.\/\-]\d{1,2}/.test(lines[i])) {
      lastDateIdx = i;
    }
  }
  if (lastDateIdx > 0) {
    const latestPart = lines.slice(lastDateIdx).join("
");
    const olderPart = lines.slice(0, lastDateIdx).join("
");
    return { latest: latestPart, history: olderPart };
  }
  return {
    latest: lines.slice(0, 2).join("
"),
    history: lines.slice(2).join("
")
  };
}

function renderC54WeeklySection() {
  const c54Cases = getC1WeeklyCases();
  const wDate = window.DB?.c54WeeklyDate || trade_data_date_fallback();
  const dateBadge = document.getElementById("c54WeeklyDateBadge");
  if (dateBadge) dateBadge.innerText = `基準日：${wDate}`;

  const curReg = window.C1_STATE.c54Region || "ALL";
  const regObj = C54_REGION_GROUPS.find(r => r.id === curReg) || C54_REGION_GROUPS[0];

  // 1. 渲染區域膠囊列
  const pillsEl = document.getElementById("c54RegionPills");
  if (pillsEl) {
    pillsEl.innerHTML = C54_REGION_GROUPS.map(g => {
      const cnt = c54Cases.filter(g.match).length;
      const active = g.id === curReg;
      return `<button type="button" onclick="setC54Filter('c54Region', '${g.id}')" class="px-3 py-1.5 rounded-lg text-xs font-bold transition ${active ? "bg-blue-900 text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}">${g.label} <span class="ml-1 px-1.5 py-0.2 rounded-full text-[10px] ${active ? "bg-blue-700 text-blue-100" : "bg-white text-slate-600"}">${cnt}</span></button>`;
    }).join("");
  }

  // 2. 更新國別下拉選單（依所選區域動態列出）
  const regionScopedCases = c54Cases.filter(regObj.match);
  const countrySel = document.getElementById("c54-country-select");
  if (countrySel) {
    const countries = Array.from(new Set(regionScopedCases.map(c => c.country).filter(Boolean))).sort();
    const curCountry = window.C1_STATE.c54Country || "ALL";
    countrySel.innerHTML = `<option value="ALL">全部國家 (${countries.length}國 / ${regionScopedCases.length}筆)</option>` +
      countries.map(ct => {
        const cnt = regionScopedCases.filter(c => c.country === ct).length;
        return `<option value="${escapeHtml(ct)}" ${ct === curCountry ? "selected" : ""}>${escapeHtml(ct)} (${cnt})</option>`;
      }).join("");
  }

  // 3. 更新戰情按鈕樣式
  const cscBtn = document.getElementById("c54-btn-csc");
  if (cscBtn) {
    cscBtn.className = window.C1_STATE.c54OnlyCsc
      ? "px-2.5 py-1.5 rounded-lg font-bold border border-rose-700 bg-rose-600 text-white shadow-sm transition"
      : "px-2.5 py-1.5 rounded-lg font-bold border border-rose-300 bg-white text-rose-800 hover:bg-rose-50 transition";
  }
  const oppBtn = document.getElementById("c54-btn-opp");
  if (oppBtn) {
    oppBtn.className = window.C1_STATE.c54OnlyOpp
      ? "px-2.5 py-1.5 rounded-lg font-bold border border-emerald-700 bg-emerald-600 text-white shadow-sm transition"
      : "px-2.5 py-1.5 rounded-lg font-bold border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50 transition";
  }

  // 4. 多維度過濾 C54 案件
  const curCountry = window.C1_STATE.c54Country || "ALL";
  const curMeasure = window.C1_STATE.c54Measure || "ALL";
  const curStatus = window.C1_STATE.c54Status || "ALL";
  const onlyCsc = Boolean(window.C1_STATE.c54OnlyCsc);
  const onlyOpp = Boolean(window.C1_STATE.c54OnlyOpp);
  const kw = (window.C1_STATE.c54Keyword || "").trim().toLowerCase();

  const filteredC54 = regionScopedCases.filter(c => {
    if (curCountry !== "ALL" && c.country !== curCountry) return false;
    if (curMeasure !== "ALL") {
      const mt = String(c.measureType || "").toUpperCase();
      if (curMeasure === "AD" && !mt.includes("AD")) return false;
      if (curMeasure === "CVD" && !mt.includes("CVD")) return false;
      if (curMeasure === "TRQ_SG" && !(mt.includes("TRQ") || mt.includes("SG") || mt.includes("配額"))) return false;
      if (curMeasure === "CBAM_MP" && !(mt.includes("CBAM") || mt.includes("MELT") || mt.includes("MP") || mt.includes("EPD") || mt.includes("綠鋼"))) return false;
    }
    if (curStatus !== "ALL") {
      const st = String(c.status || "");
      if (curStatus === "已公告" && !(st.includes("公告") || st.includes("實施") || st.includes("公布"))) return false;
      if (curStatus === "調查中" && !(st.includes("調查") || st.includes("申請") || st.includes("立案") || st.includes("傳聞"))) return false;
      if (curStatus === "初判_終判" && !(st.includes("初判") || st.includes("終判") || st.includes("終裁") || st.includes("複查") || st.includes("複審"))) return false;
    }
    if (onlyCsc && !(c.cscAd === "Y" || String(c.affectsGroup || "").includes("Y"))) return false;
    if (onlyOpp && c.opportunity !== "Y") return false;
    if (kw) {
      const tokens = kw.split(/\s+/).filter(Boolean);
      const blob = JSON.stringify(c).toLowerCase();
      if (!tokens.every(t => blob.includes(t))) return false;
    }
    return true;
  });

  const sumBar = document.getElementById("c54SummaryBar");
  if (sumBar) {
    const cscCnt = filteredC54.filter(c => c.cscAd === "Y" || String(c.affectsGroup || "").includes("Y")).length;
    const oppCnt = filteredC54.filter(c => c.opportunity === "Y").length;
    sumBar.innerHTML = `📋 目前顯示 <b>${regObj.label}</b>${curCountry !== "ALL" ? ` › <b>${escapeHtml(curCountry)}</b>` : ""}：共符合 <b>${filteredC54.length}</b> 筆 C54 案件（其中 <span class="text-rose-700">⚠️ 涉中鋼/集團 ${cscCnt} 筆</span>、<span class="text-emerald-700">✨ 轉單商機 ${oppCnt} 筆</span>）`;
  }

  const c54ListEl = document.getElementById("c54WeeklyCasesGrid");
  if (c54ListEl) {
    c54ListEl.innerHTML = filteredC54.map(c => {
      const isOpp = c.opportunity === "Y";
      const isCscAd = c.cscAd === "Y";
      const isGroup = String(c.affectsGroup || "").includes("Y");
      const splitDesc = splitC54DescriptionLatestAndHistory(c.description);
      const hasHistoryBlock = Boolean(splitDesc.history || c.docRef);
      return `
        <div class="p-4 rounded-xl border ${isCscAd ? "border-rose-300 bg-rose-50/40" : (isOpp ? "border-emerald-300 bg-emerald-50/40" : "border-slate-200 bg-white")} space-y-2 text-xs shadow-sm">
          <div class="flex flex-wrap justify-between items-center gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-black text-slate-900">${escapeHtml(c.country)}</span>
              <span class="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold">${escapeHtml(c.productRaw)}</span>
              <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">${escapeHtml(c.measureType)}</span>
            </div>
            <div class="flex flex-wrap items-center gap-1">
              ${isCscAd ? `<span class="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px]">⚠️ 涉中鋼AD</span>` : (isGroup ? `<span class="px-2 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px]">集團相關</span>` : "")}
              ${isOpp ? `<span class="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">✨ 轉單商機</span>` : ""}
              ${c.status ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">${escapeHtml(c.status)}</span>` : ""}
            </div>
          </div>
          <div class="text-[11px] text-slate-600"><b>涉案／目標國：</b>${escapeHtml(c.targetCountries || "-")}</div>
          ${c.millRates ? `<div class="p-2 rounded bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 whitespace-pre-line">${escapeHtml(c.millRates)}</div>` : ""}
          ${splitDesc.latest ? `<p class="text-slate-800 leading-relaxed whitespace-pre-line">${escapeHtml(splitDesc.latest)}</p>` : ""}
          ${c.cscAnalysis ? `<div class="p-2.5 rounded bg-blue-50/80 border border-blue-200 text-blue-950 leading-relaxed whitespace-pre-line"><b>💡 中鋼應對／分析：</b>${escapeHtml(c.cscAnalysis)}</div>` : ""}
          ${hasHistoryBlock ? `
            <details class="pt-1 text-[11px]">
              <summary class="cursor-pointer font-bold text-slate-500 hover:text-blue-900 select-none">▶ 展開完整歷史沿革與中鋼文號</summary>
              <div class="mt-1.5 p-2.5 rounded bg-slate-50 border border-slate-200 text-slate-600 space-y-1.5 whitespace-pre-line">
                ${splitDesc.history ? `<div>${escapeHtml(splitDesc.history)}</div>` : ""}
                ${c.docRef ? `<div class="font-mono text-[10px] text-slate-500 border-t border-slate-200 pt-1">📎 相關文號／案號：${escapeHtml(c.docRef)}</div>` : ""}
              </div>
            </details>
          ` : ""}
        </div>
      `;
    }).join("") || `<div class="col-span-full p-6 text-center text-xs text-slate-400">目前 C54 篩選條件下無符合案件，請切換其他地區或點選「重設 C54 篩選」。</div>`;
  }
}

const C1_MARKET_PROFILES = {
  "🇺🇸 美國": {
    region: "北美",
    baseTariff: "232 關稅 50%（所有國家一致）",
    twAdvantage: "台灣冷軋 (CR) AD/CVD 0%（零反傾銷稅），鍍面舊案中鋼 0.71%；中國 CR 合計逾 531%、日本 CR 121.35%、韓國銷美暴增遭提告調查。",
    weakness: "50% 232 關稅墊高資金成本；HR 有 29.14% AD、ES 有 27.54% AD；中鋼不擔任 IOR。",
    opportunity: "美國本土 CR 高達 $1,764/MT 且交期延至 Q1，資料中心機櫃與超寬冷軋（如 SDI 鏽皮轉單）缺口極大，台灣 CR 為進口首選。",
    threat: "美國商務部強化 PMS（特殊市場狀況）認定與反規避查核（嚴防中國底材轉運）。",
    priority: "HIGH"
  },
  "🇪🇺 歐盟": {
    region: "歐洲",
    baseTariff: "Cat.2 配額內 0%（超額 50%）＋ CBAM",
    twAdvantage: "台灣享有獨立國家配額（含中鴻轉讓與自由額度），且一貫高爐製程具備 Melt & Pour 原產地優勢；SGS 查證 CBAM Actual Value 遠低於預設值 €96。",
    weakness: "冷軋面臨 20.7% AD 稅（中鋼/中鴻），配額總量縮減且 2026/7 新制若超額將面臨 AD + 50% SG 疊加。",
    opportunity: "俄白鋼材禁入且日韓受限，北歐進口 CR 報價回升至 €720–730/MT；高品級冷軋、電鍍鋅 EG（無 AD）與電磁鋼 ES（3B 國家配額）具高毛利空間。",
    threat: "配額搶報關時程緊迫（3/1 前裝船期限），且買方要求提供經第三方查證之 CBAM 實際排碳數據。",
    priority: "MEDIUM"
  },
  "🇬🇧 英國": {
    region: "英國",
    baseTariff: "冷軋 (CR) 無配額限制、AD 0%",
    twAdvantage: "英國自 2025 年起取消冷軋防衛配額限制且對台 AD 0%（比歐盟省下 20.7% 稅負）；Tata Steel UK 轉型單軋廠後進口依賴度高達 99%。",
    weakness: "中國冷軋 AD 屆期後重返英國市場形成一般級低價比價壓力；2027 年起實施 UK CBAM。",
    opportunity: "AI 資料中心機櫃（Upton Steel 每月 500 噸 DC01）與 3.0mm 厚規冷軋（日韓供應受限）為台灣最強利基切入點。",
    threat: "英國公共工程採購提高本土鋼材比重，且加工後再轉銷歐盟須留意原產地規則。",
    priority: "HIGH"
  },
  "🇨🇦 加拿大": {
    region: "北美",
    baseTariff: "非 FTA 國 TRQ 配額（超額 50%）＋ 中國熔鑄 25%",
    twAdvantage: "台灣冷軋無 AD/CVD（中國 CR 103.5%、越南 CR 105.7%、韓國 CR 64.3% 均遭重課）；加拿大對中國熔鑄鋼材加徵 25% 附加稅。",
    weakness: "非 FTA 國季配額縮減（冷軋單國季上限約 3,454 MT）採先搶先贏，超出課 50%；鍍面 CG/EG 台灣 Others 稅率 33.2%。",
    opportunity: "加西服務中心（Cascadia 等）因 Stelco 關停產線與資料中心專案，對 16G×60\"、12G×72\" 寬薄冷軋需求強勁，可搶占每季初免稅配額窗口。",
    threat: "加拿大政府擬縮短複查週期並推動 Buy Canadian 國產優先政策。",
    priority: "MEDIUM"
  },
  "🇧🇷 巴西": {
    region: "中南美",
    baseTariff: "TRQ 配額內 10.8%~12.6% / 配額外 25%~35%",
    twAdvantage: "巴西於 2026 年對中國熱軋 ($221–530/MT)、冷軋 ($322–641/MT)、鍍面 ($284–709/MT) 全面課徵高額反傾銷稅，大幅排除中國低價貨。",
    weakness: "非配額內超額關稅達 25%~35%，且需配合當地進口商之 4 個月滾動配額（Inciso I / II）；ES 中鋼有 $90/MT AD（POSCO $0）。",
    opportunity: "中國被重稅排除後，巴西經銷商急尋冷軋與鍍面替代貨源，台灣高品質冷軋具顯著轉單切入機會。",
    threat: "巴西正研擬效法歐盟導入 Melt & Pour 熔鑄地溯源制度。",
    priority: "HIGH"
  },
  "🇲🇽 墨西哥": {
    region: "中南美",
    baseTariff: "非 FTA 臨時關稅 10%~35%（PROSEC/IMMEX 豁免）",
    twAdvantage: "墨西哥對中國 HR ($305–355/MT)、越南 HR ($272–286/MT)、中國 CR (66%~103%)、韓國 CR (60.4%) 課徵重稅，且台灣 CR/HR 無 AD。",
    weakness: "台灣與墨西哥無 FTA，一般進口適用 10%~35% 臨時關稅；鍍面 EG/GI 中鋼有 22.26% AD。",
    opportunity: "鎖定具備 PROSEC 或 IMMEX 加工出口資格之墨西哥客戶（如家電、工具機、分條中心），可享 0% 關稅進口中鋼冷軋與電磁鋼。",
    threat: "銷往美國之墨國加工件受美墨邊境 Melt & Pour 規範限制，且墨國嚴審進口鋼廠白名單。",
    priority: "MEDIUM"
  },
  "🇮🇳 印度": {
    region: "中南美",
    baseTariff: "MFN 7.5%+社福捐 0.75%（高於 MIP 門檻免徵 SG）",
    twAdvantage: "中鋼具備完整印度 BIS 強制認證；高階冷軋（CIF > $824/MT）與電磁鋼 ES（排除在防衛稅外）可免徵 11.5% 防衛稅，且印度對中國 ES 課徵 $223–415/MT AD。",
    weakness: "台灣無 FTA 須負擔 8.25% 基礎關稅（日韓東協 0%）；印度海關嚴格要求前段製程原料 MTC 溯源。",
    opportunity: "配合中鋼印度子公司 CSCI 供應高規電磁鋼 ES 與車用/家電冷軋，避開低價競爭。",
    threat: "BIS 認證與前段原料品證書查核行政門檻高。",
    priority: "MEDIUM"
  },
  "🇰🇷 韓國": {
    region: "韓國",
    baseTariff: "MFN 0%（零關稅）＋ 對中日熱軋課徵 AD/MIP",
    twAdvantage: "零關稅且船期僅 2~3 天；韓國對中國與日本熱軋課徵 28%~33.5% 反傾銷稅／MIP 限價，對中國鍍鋅課徵 22%~33.7% 臨時 AD。",
    weakness: "POSCO 與 Hyundai Steel 本土供應鏈強大，且越南料積極搶進韓國一般市場。",
    opportunity: "切入韓國二三級非汽車用冷軋、熱軋與高規電鍍鋅補庫缺口。",
    threat: "韓國本土建商景氣偏弱，韓廠內銷轉外銷壓力外溢至周邊市場。",
    priority: "MEDIUM"
  },
  "🇦🇺 澳洲": {
    region: "大洋洲",
    baseTariff: "MFN 0%~5%（台灣 CR/HR/PLT 關稅 0%）",
    twAdvantage: "澳洲對中國熱軋課徵 38.1%~82.4% 雙反稅（中鋼僅 3.2% AD），對中國盤元課 39.5% AD，台灣冷軋 0% 關稅且無 AD。",
    weakness: "鍍鋅 CG 中鋼有 8.6% AD（CSVC 0%）；澳洲鋼鐵協會申請緊急防衛配額。",
    opportunity: "澳洲買家重視品質，中鋼熱軋（3.2% AD）與冷軋在澳洲結構管與服務中心具高度替代中國料優勢。",
    threat: "澳洲核准中國超寬版熱軋（≥1,580mm）豁免 AD，須防範局部規格比價。",
    priority: "HIGH"
  },
  "🇹🇭 泰國": {
    region: "東南亞",
    baseTariff: "MFN 5%（日韓中東協 FTA 0%）",
    twAdvantage: "中鋼熱軋 AD 僅 3.45%（遠低於中國 30.91%、越南 24.38%~42.34%、韓國 13.58%~58.85%）；中鋼冷軋 AD 8.8% 低於中國 20.11% 與越南 14.35%。",
    weakness: "台灣無 FTA 須負擔 5% 基礎關稅（日韓東協 0%）。",
    opportunity: "泰國汽車與家電供應鏈密集，厚板 >50mm 與高規冷軋/電磁鋼具穩定利基。",
    threat: "中國鋼廠透過添加合金元素規避稅則（泰國已擴大反規避課稅）。",
    priority: "LOW"
  }
};

function getC1TariffMatrix() {
  if (Array.isArray(window.DB?.tariffMatrix) && window.DB.tariffMatrix.length > 0) {
    return window.DB.tariffMatrix;
  }
  return Array.isArray(window.__EMBEDDED_TRADE_DATA__?.tariffMatrix) ? window.__EMBEDDED_TRADE_DATA__.tariffMatrix : [];
}

function getC1WeeklyCases() {
  if (Array.isArray(window.DB?.c54Cases) && window.DB.c54Cases.length > 0) {
    return window.DB.c54Cases;
  }
  return Array.isArray(window.__EMBEDDED_TRADE_DATA__?.c54Cases) ? window.__EMBEDDED_TRADE_DATA__.c54Cases : [];
}

function setC1Filter(key, val) {
  window.C1_STATE[key] = val;
  renderTradeBarriers();
}

function onC1KeywordInput(val) {
  window.C1_STATE.keyword = String(val || "");
  renderTradeBarriers();
}

function handleC1ExcelDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("c1ExcelDropZone")?.classList.add("border-blue-700", "bg-blue-100");
}

function handleC1ExcelDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("c1ExcelDropZone")?.classList.remove("border-blue-700", "bg-blue-100");
}

function handleC1ExcelDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById("c1ExcelDropZone")?.classList.remove("border-blue-700", "bg-blue-100");
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    processC1TradeExcelFiles(files);
  }
}

function handleC1ExcelSelect(e) {
  const files = e.target?.files;
  if (files && files.length > 0) {
    processC1TradeExcelFiles(files);
  }
  if (e.target) e.target.value = "";
}

function fmtExcelRateJs(val) {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "number") {
    if (val === 0) return "0%";
    if (Math.abs(val) > 0 && Math.abs(val) <= 6.0) {
      return `${parseFloat((val * 100).toFixed(2))}%`;
    }
    return String(val);
  }
  return String(val).trim();
}

function normC1ProductJs(p) {
  const s = String(p || "").toUpperCase().replace(/\n/g, " ").trim();
  if (!s) return "";
  if (s.includes("NGO") || s.includes("NOE") || s.includes("ES") || s.includes("電磁")) return "ES";
  if (s.includes("PLATE") || s.includes("PLT") || s.includes("鋼板") || s === "PL") return "PLT";
  if (s.includes("HR/PO") || s.includes("PLATE/ HR")) return "HR/PO";
  if (s.includes("HR") || s.includes("熱軋")) return "HR";
  if (s.includes("PO") || s.includes("酸洗")) return "PO";
  if (s.includes("CR") || s.includes("冷軋")) return "CR";
  if (s.includes("EG") && (s.includes("GI") || s.includes("CG"))) return "EG/GI";
  if (s.includes("EG") || s.includes("電鍍")) return "EG";
  if (s.includes("GI") || s.includes("CG") || s.includes("GA") || s.includes("GL") || s.includes("鍍")) return "GI/CG";
  if (s.includes("WR") || s.includes("盤元") || s.includes("線材")) return "WR";
  if (s.includes("PP") || s.includes("彩塗")) return "PP";
  if (s.includes("ALL") || s.includes("全")) return "ALL";
  return s;
}

function normC1ExporterJs(e) {
  const s = String(e || "").replace(/\*+|\(.*?\)|（.*?）/g, "").trim();
  const low = s.toLowerCase();
  if (!s) return "";
  if (s.includes("台") || low.includes("taiwan")) return "台灣";
  if (s.includes("大陸") || s.includes("中國") || low.includes("china")) return "中國大陸";
  if (s.includes("韓") || low.includes("korea")) return "韓國";
  if (s.includes("日") || low.includes("japan")) return "日本";
  if (s.includes("越") || low.includes("vietnam")) return "越南";
  if (s.includes("印") || low.includes("india")) return "印度";
  if (s.includes("歐") || low.includes("eu")) return "歐盟";
  if (s.includes("俄") || low.includes("russia")) return "俄羅斯";
  if (s.includes("土") || low.includes("turkey")) return "土耳其";
  if (s.includes("巴") || low.includes("brazil")) return "巴西";
  if (s.includes("美") || low.includes("usa")) return "美國";
  if (s.includes("加") || low.includes("canada")) return "加拿大";
  if (s.includes("墨") || low.includes("mexico")) return "墨西哥";
  if (s.includes("馬") || low.includes("malaysia")) return "馬來西亞";
  return s;
}

async function processC1TradeExcelFiles(fileList) {
  const statusEl = document.getElementById("c1ExcelStatus");
  if (statusEl) statusEl.innerText = "⏳ 正在解析貿易障礙 Excel 檔案...";

  if (typeof XLSX === "undefined") {
    alert("Excel 解析元件 (SheetJS) 尚未載入完成，請重新整理頁面後再試。");
    return;
  }

  await ensureBaseDbLoadedBeforeMerge();
  const summaryMsgs = [];

  try {
    for (const file of Array.from(fileList)) {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });

      // 判斷是否為「C54每周更新貿易障礙表.xlsx」（含 YYYY.MM.DD 工作表）
      const datedSheets = wb.SheetNames.filter(n => /^20\d{2}\.\d{2}\.\d{2}$/.test(n.trim())).sort();
      if (datedSheets.length > 0) {
        const latestSheet = datedSheets[datedSheets.length - 1];
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[latestSheet], { header: 1, defval: null });
        const headers = (rows[1] || []).map(h => String(h || "").trim());
        const parsedCases = [];
        for (let r = 2; r < rows.length; r++) {
          const row = rows[r] || [];
          if (!row.some(v => v !== null && v !== "")) continue;
          const obj = {};
          headers.forEach((h, i) => { if (h) obj[h] = row[i]; });
          const country = String(obj["發起國"] || "").trim();
          const prodRaw = String(obj["鋼品"] || "").trim();
          const mtype = String(obj["型態"] || "").trim();
          if (!country && !prodRaw && !mtype) continue;
          parsedCases.push({
            sheetDate: latestSheet.replace(/\./g, "-"),
            region: String(obj["區域"] || "遠國").trim(),
            country,
            productRaw: prodRaw.replace(/\n/g, " "),
            product: normC1ProductJs(prodRaw),
            measureType: mtype.replace(/\n/g, " "),
            targetCountries: String(obj["目標國"] || "").replace(/\n/g, " ").trim(),
            affectsGroup: String(obj["影響集團"] || "").trim(),
            cscAd: String(obj["中鋼AD"] || "").trim(),
            opportunity: String(obj["商機"] || "").trim(),
            millRates: String(obj["鋼廠稅率"] || "").trim(),
            status: String(obj["狀態"] || "").trim(),
            description: String(obj["說明"] || "").trim().slice(0, 450),
            cscAnalysis: String(obj["中鋼應對/分析"] || "").trim().slice(0, 450),
            docRef: String(obj["中鋼文號/參考文獻"] || obj["文號"] || "").trim()
          });
        }
        if (parsedCases.length > 0) {
          window.DB.c54Cases = parsedCases;
          window.DB.c54WeeklyDate = latestSheet.replace(/\./g, "-");
          summaryMsgs.push(`C54 每週動態（${latestSheet}）共 ${parsedCases.length} 筆`);
        }
      }

      // 判斷是否為「中鋼主要外銷市場貿易障礙彙整表(By 國別).xlsx」
      const countryConfigs = [
        ["USA (CSC)", "🇺🇸 美國", "北美"],
        ["EU", "🇪🇺 歐盟", "歐洲"],
        ["UK", "🇬🇧 英國", "英國"],
        ["Canada", "🇨🇦 加拿大", "北美"],
        ["Brazil 2026", "🇧🇷 巴西", "中南美"],
        ["Mexico", "🇲🇽 墨西哥", "中南美"],
        ["India", "🇮🇳 印度", "中南美"],
        ["South Korea", "🇰🇷 韓國", "韓國"],
        ["Japan", "🇯🇵 日本", "東北亞"],
        ["Australia", "🇦🇺 澳洲", "大洋洲"],
        ["Thailand", "🇹🇭 泰國", "東南亞"],
        ["Indonesia", "🇮🇩 印尼", "東南亞"],
        ["Vietnam", "🇻🇳 越南", "東南亞"],
        ["Philippines", "🇵🇭 菲律賓", "東南亞"],
        ["Malaysia", "🇲🇾 馬來西亞", "東南亞"],
        ["South Africa", "🇿🇦 南非", "非洲"],
        ["China ", "🇨🇳 中國大陸", "中國"]
      ];
      const matchedCountrySheets = countryConfigs.filter(([sn]) => wb.SheetNames.includes(sn));
      if (matchedCountrySheets.length > 0) {
        const parsedTariffs = [];
        matchedCountrySheets.forEach(([sname, cLabel, regLabel]) => {
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[sname], { header: 1, defval: null });
          let hIdx = -1;
          for (let r = 0; r < Math.min(6, rows.length); r++) {
            if ((rows[r] || []).some(c => String(c || "").includes("產品別"))) { hIdx = r; break; }
          }
          if (hIdx === -1) return;
          const colNames = (rows[hIdx] || []).map(c => String(c || "").replace(/\n/g, " ").trim());
          const srcCol = colNames.findIndex(h => h.includes("進口來源"));
          const millCol = colNames.findIndex(h => h.includes("鋼廠"));
          const tariffCol = colNames.findIndex(h => (h.includes("關稅") || h.includes("配額內關稅")) && !h.includes("232") && !h.includes("301") && !h.includes("Fentaynl") && !h.includes("對等") && !h.includes("熔煉"));
          const s232Col = colNames.findIndex(h => h.includes("232"));
          const adCol = colNames.findIndex(h => h.includes("反傾銷") && !h.includes("說明") && !h.includes("號碼") && !h.includes("HS"));
          const cvdCol = colNames.findIndex(h => h.includes("反補貼") && !h.includes("號碼"));
          const sgCol = colNames.findIndex(h => h.includes("防衛措施") || h.includes("配額外關稅"));
          const noteCol = colNames.findIndex(h => h.includes("備註") || h.includes("說明"));

          let curProdRaw = "", curSubType = "", curExporter = "", curTariff = "", curS232 = "", curSg = "";
          for (let r = hIdx + 1; r < Math.min(rows.length, 140); r++) {
            const vals = rows[r] || [];
            if (!vals.some(v => v !== null && v !== "")) continue;
            const c0 = String(vals[0] || "").trim();
            if (["註", "備註", "最後修訂", "資料來源", "FTA"].some(k => c0.startsWith(k))) break;
            if (c0) { curProdRaw = c0.replace(/\n/g, " "); curSubType = ""; }
            const c1 = String(vals[1] || "").trim();
            if (c1 && srcCol > 1) curSubType = c1.replace(/\n/g, " ");
            const cSrc = String(vals[srcCol >= 0 ? srcCol : 2] || "").trim();
            if (cSrc) {
              if (cSrc.includes(":") && cSrc.length > 30) continue;
              curExporter = normC1ExporterJs(cSrc);
              curTariff = ""; curS232 = ""; curSg = "";
            }
            if (!curProdRaw || !curExporter) continue;
            if (tariffCol >= 0 && vals[tariffCol] !== null && vals[tariffCol] !== "") curTariff = fmtExcelRateJs(vals[tariffCol]);
            if (s232Col >= 0 && vals[s232Col] !== null && vals[s232Col] !== "") curS232 = fmtExcelRateJs(vals[s232Col]);
            if (sgCol >= 0 && vals[sgCol] !== null && vals[sgCol] !== "") curSg = fmtExcelRateJs(vals[sgCol]);

            parsedTariffs.push({
              market: cLabel,
              region: regLabel,
              product: normC1ProductJs(curProdRaw),
              productRaw: curProdRaw,
              subType: curSubType,
              exporter: curExporter,
              mill: millCol >= 0 ? String(vals[millCol] || "ALL").replace(/\n/g, " ").strip?.() || String(vals[millCol] || "ALL").replace(/\n/g, " ").trim() : "ALL",
              mfnTariff: curTariff || "0%",
              extraTariff: curS232,
              adRate: (adCol >= 0 ? fmtExcelRateJs(vals[adCol]) : "") || "0% (無)",
              cvdRate: cvdCol >= 0 ? fmtExcelRateJs(vals[cvdCol]) : "",
              safeguard: curSg,
              note: noteCol >= 0 ? String(vals[noteCol] || "").replace(/\n/g, " ").trim().slice(0, 220) : ""
            });
          }
        });
        if (parsedTariffs.length > 0) {
          window.DB.tariffMatrix = parsedTariffs;
          summaryMsgs.push(`By 國別關稅與 AD 矩陣（${matchedCountrySheets.length} 國）共 ${parsedTariffs.length} 筆`);
        }
      }
    }

    if (summaryMsgs.length === 0) {
      throw new Error("未偵測到 C54 每週貿易障礙表或 By 國別貿易障礙彙整表的標準工作表格式。");
    }

    saveDraftToLocal();
    renderAllViews();
    if (statusEl) statusEl.innerText = `✅ 已同步更新：${summaryMsgs.join(" ＋ ")}（可按頂部「儲存並發布至 GitHub」永久保存）`;
    alert(`✅ 貿易障礙資料庫同步更新完成！\n• 更新項目：${summaryMsgs.join("\n• ")}\n\n💡 下方稅率查詢器與銷售決策 SWOT 儀表板已即時連動更新！`);
  } catch (err) {
    console.error("C-1 Excel 解析失敗:", err);
    if (statusEl) statusEl.innerText = "❌ 匯入失敗：" + err.message;
    alert("❌ 貿易障礙 Excel 解析失敗：" + err.message);
  }
}

function renderC1DecisionAndSwot() {
  const swotBox = document.getElementById("c1SwotDashboard");
  if (!swotBox) return;

  const prod = window.C1_STATE.swotProduct || "CR";
  const mkt = window.C1_STATE.swotMarket || "ALL";
  const prodNames = { CR: "冷軋 (CR)", ES: "電磁鋼 (ES)", GI: "鍍面鋼捲 (EG/GI)", HR: "熱軋 (HR)", PLT: "鋼板 (PLT)" };

  // 結合 B-2 接單統計與 C-1 市場 profile 產出推薦優先級與 SWOT
  const crOrders = Array.isArray(window.DB?.crOrders) ? window.DB.crOrders : [];
  const esOrders = Array.isArray(window.DB?.esOrders) ? window.DB.esOrders : [];

  const marketEntries = Object.entries(C1_MARKET_PROFILES).filter(([k]) => mkt === "ALL" || k === mkt);

  const cardsHtml = marketEntries.map(([mName, prof]) => {
    const badgeCls = prof.priority === "HIGH"
      ? "bg-emerald-100 text-emerald-900 border-emerald-300"
      : (prof.priority === "MEDIUM" ? "bg-amber-100 text-amber-900 border-amber-300" : "bg-slate-100 text-slate-700 border-slate-300");
    const badgeText = prof.priority === "HIGH" ? "🟢 優先強攻（高稅率差／高利基）" : (prof.priority === "MEDIUM" ? "🟡 配額內精準接單" : "⚪ 選擇性利基接單");

    // 計算 B-2 該市場最新接單量
    const cleanKey = mName.replace(/^[^\u4e00-\u9fa5A-Za-z]+/, "").trim();
    const matchedCr = crOrders.filter(r => `${r.region} ${r.subRegion}`.includes(cleanKey));
    const q1Mt = matchedCr.reduce((s, r) => s + numVal(r.q1_2027), 0);
    const q4Mt = matchedCr.reduce((s, r) => s + numVal(r.q4_2026), 0);

    return `
      <div class="p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-2.5 flex flex-col justify-between">
        <div>
          <div class="flex flex-wrap justify-between items-center gap-1.5 border-b border-slate-100 pb-2">
            <span class="text-sm font-black text-slate-900">${mName}</span>
            <span class="text-[11px] font-bold px-2 py-0.5 rounded border ${badgeCls}">${badgeText}</span>
          </div>
          <div class="text-[11px] text-slate-500 mt-1.5 flex justify-between">
            <span>基礎關稅/壁壘：<b>${prof.baseTariff}</b></span>
            ${(q1Mt > 0 || q4Mt > 0) ? `<span class="text-blue-900 font-bold">B-2 CR 27Q1: ${q1Mt.toLocaleString()} MT</span>` : ""}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5 text-xs">
            <div class="p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200">
              <div class="font-extrabold text-emerald-900 text-[11px]">S 優勢 (Strengths)</div>
              <p class="text-slate-700 mt-0.5 leading-relaxed">${prof.twAdvantage}</p>
            </div>
            <div class="p-2.5 rounded-lg bg-rose-50/80 border border-rose-200">
              <div class="font-extrabold text-rose-900 text-[11px]">W 劣勢 (Weaknesses)</div>
              <p class="text-slate-700 mt-0.5 leading-relaxed">${prof.weakness}</p>
            </div>
            <div class="p-2.5 rounded-lg bg-blue-50/80 border border-blue-200">
              <div class="font-extrabold text-blue-950 text-[11px]">O 機會 (Opportunities)</div>
              <p class="text-slate-700 mt-0.5 leading-relaxed">${prof.opportunity}</p>
            </div>
            <div class="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200">
              <div class="font-extrabold text-amber-950 text-[11px]">T 威脅 (Threats)</div>
              <p class="text-slate-700 mt-0.5 leading-relaxed">${prof.threat}</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join("");

  swotBox.innerHTML = cardsHtml;
}

function copyC1SwotSummary() {
  const mkt = window.C1_STATE.swotMarket || "ALL";
  const entries = Object.entries(C1_MARKET_PROFILES).filter(([k]) => mkt === "ALL" || k === mkt).slice(0, 5);
  const lines = [
    "【中貿國際 P15 | 全球外銷市場壁壘與 SWOT 決策摘要】",
    ...entries.map(([m, p]) => `■ ${m}（${p.baseTariff}）\n  • 優勢/機會：${p.twAdvantage} ${p.opportunity}\n  • 風險/注意：${p.weakness}`)
  ];
  navigator.clipboard.writeText(lines.join("\n")).then(() => alert("已複製 SWOT 決策摘要！")).catch(() => alert(lines.join("\n")));
}

function renderTradeBarriers() {
  const container = document.getElementById("policyContainer");
  if (!container) return;

  const tariffMatrix = getC1TariffMatrix();
  const c54Cases = getC1WeeklyCases();

  // 更新 C-1 資料庫狀態列
  const statusHint = document.getElementById("c1DbSyncHint");
  if (statusHint) {
    const wDate = window.DB?.c54WeeklyDate || trade_data_date_fallback();
    statusHint.innerText = `📊 已載入：By 國別稅率矩陣 ${tariffMatrix.length} 筆（涵蓋 17 國）＋ C54 每週動態 ${c54Cases.length} 筆（基準日：${wDate}）`;
  }

  // 渲染 SWOT 戰情儀表板
  renderC1DecisionAndSwot();

  // 渲染快速查稅器結果
  const queryBody = document.getElementById("c1TariffQueryBody");
  const querySummary = document.getElementById("c1TariffQuerySummary");
  if (queryBody) {
    const mFilter = window.C1_STATE.marketFilter || "ALL";
    const pFilter = window.C1_STATE.productFilter || "ALL";
    const eFilter = window.C1_STATE.exporterFilter || "ALL";
    const kw = (window.C1_STATE.keyword || "").trim().toLowerCase();

    const matched = tariffMatrix.filter(r => {
      if (mFilter !== "ALL" && r.market !== mFilter) return false;
      if (pFilter !== "ALL") {
        if (pFilter === "GI/CG") {
          if (!["GI/CG", "EG/GI", "EG"].includes(r.product)) return false;
        } else if (pFilter === "HR") {
          if (!["HR", "HR/PO", "PO"].includes(r.product)) return false;
        } else if (r.product !== pFilter) {
          return false;
        }
      }
      if (eFilter !== "ALL" && r.exporter !== eFilter) return false;
      if (kw) {
        const tokens = kw.split(/\s+/).filter(Boolean);
        const blob = JSON.stringify(r).toLowerCase();
        if (!tokens.every(t => blob.includes(t))) return false;
      }
      return true;
    });

    if (querySummary) {
      const mText = mFilter === "ALL" ? "全部進口國" : mFilter;
      const pText = pFilter === "ALL" ? "全部鋼品" : pFilter;
      const eText = eFilter === "ALL" ? "全部出口來源國（含競爭國對比）" : eFilter;
      querySummary.innerHTML = `🔍 查詢條件：<b>${mText}</b> × <b>${pText}</b> × <b>${eText}</b>｜共找到 <b>${matched.length}</b> 筆稅率與貿易救濟紀錄`;
    }

    queryBody.innerHTML = matched.slice(0, 120).map(r => {
      const isTw = r.exporter === "台灣";
      const hasAd = r.adRate && r.adRate !== "0% (無)" && r.adRate !== "0%";
      return `
        <tr class="${isTw ? "bg-blue-50/40" : "hover:bg-slate-50"} text-xs">
          <td class="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">${escapeHtml(r.market)}</td>
          <td class="py-2.5 px-3 font-semibold text-blue-900 whitespace-nowrap">${escapeHtml(r.productRaw)}${r.subType ? ` <span class="text-[10px] text-slate-500">(${escapeHtml(r.subType)})</span>` : ""}</td>
          <td class="py-2.5 px-3 whitespace-nowrap">
            <span class="px-2 py-0.5 rounded font-bold ${isTw ? "bg-blue-900 text-white" : "bg-slate-100 text-slate-700"}">${escapeHtml(r.exporter)}</span>
          </td>
          <td class="py-2.5 px-3 font-semibold text-slate-800">${escapeHtml(r.mill || "ALL")}</td>
          <td class="py-2.5 px-3 font-mono font-bold text-slate-800">${escapeHtml(r.mfnTariff || "0%")}${r.extraTariff ? `<div class="text-[10px] text-amber-800">232/附加: ${escapeHtml(r.extraTariff)}</div>` : ""}</td>
          <td class="py-2.5 px-3 font-mono font-extrabold ${hasAd ? "text-rose-700" : "text-emerald-700"}">${escapeHtml(r.adRate || "0% (無)")}${r.cvdRate ? `<div class="text-[10px] text-rose-600">CVD: ${escapeHtml(r.cvdRate)}</div>` : ""}</td>
          <td class="py-2.5 px-3 text-[11px] text-slate-600 max-w-xs">${escapeHtml(r.safeguard || r.note || "-")}</td>
        </tr>
      `;
    }).join("") || `<tr><td colspan="7" class="p-6 text-center text-xs text-slate-400">無符合篩選條件的稅率紀錄，請放寬篩選條件或清除關鍵字。</td></tr>`;
  }

  // 渲染 C54 每週最新動態（獨立區域＋戰情標籤篩選）
  renderC54WeeklySection();
}

function trade_data_date_fallback() {
  return window.__EMBEDDED_TRADE_DATA__?.c54WeeklyDate || "2026-12-11";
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

  if (!Array.isArray(window.DB.tariffMatrix)) window.DB.tariffMatrix = [...getC1TariffMatrix()];
  window.DB.tariffMatrix.unshift({
    market: country,
    region,
    product: normC1ProductJs(tariffName),
    productRaw: tariffName,
    subType: "",
    exporter: "台灣",
    mill: "中鋼/台廠",
    mfnTariff: tariffRate || "依公告",
    extraTariff: "",
    adRate: badge || "0% (無)",
    cvdRate: "",
    safeguard: "",
    note: `優勢：${pros}｜風險：${cons}`
  });

  if (typeof saveDraftToLocal === "function") saveDraftToLocal();
  renderTradeBarriers();
  closeModal("addBarrierModal");
  alert("✅ 已成功新增該國稅率與分析紀錄！");
}

window.setC1Filter = setC1Filter;
window.setC54Filter = setC54Filter;
window.toggleC54Flag = toggleC54Flag;
window.resetC54Filters = resetC54Filters;
window.onC1KeywordInput = onC1KeywordInput;
window.handleC1ExcelDragOver = handleC1ExcelDragOver;
window.handleC1ExcelDragLeave = handleC1ExcelDragLeave;
window.handleC1ExcelDrop = handleC1ExcelDrop;
window.handleC1ExcelSelect = handleC1ExcelSelect;
window.processC1TradeExcelFiles = processC1TradeExcelFiles;
window.copyC1SwotSummary = copyC1SwotSummary;

window.getLocalGeminiApiKey = getLocalGeminiApiKey;
window.syncLocalGeminiKeyInput = syncLocalGeminiKeyInput;
window.saveLocalGeminiApiKey = saveLocalGeminiApiKey;
window.clearLocalGeminiApiKey = clearLocalGeminiApiKey;
window.setChartProduct = setChartProduct;
window.renderPriceTrendChart = renderPriceTrendChart;
window.exportPriceHistoryCsv = exportPriceHistoryCsv;
window.renderMarketSummaries = renderMarketSummaries;
window.copyCompactNewsPromptForAi = copyCompactNewsPromptForAi;
window.applySummaryJsonPaste = applySummaryJsonPaste;
window.openEditSummaryModal = openEditSummaryModal;
window.saveMarketSummaryForm = saveMarketSummaryForm;
window.setMarketTableMode = setMarketTableMode;
window.renderMarketPrices = renderMarketPrices;
window.handlePdfDragOver = handlePdfDragOver;
window.handlePdfDragLeave = handlePdfDragLeave;
window.handlePdfDrop = handlePdfDrop;
window.handleFastmarketsPdfUpload = handleFastmarketsPdfUpload;
window.importFastmarketsText = importFastmarketsText;
window.resetMarketPrices = resetMarketPrices;
window.renderTradeBarriers = renderTradeBarriers;
window.addNewBarrierRule = addNewBarrierRule;

document.addEventListener("DOMContentLoaded", () => {
  syncLocalGeminiKeyInput();
  renderMarketPrices();
  renderTradeBarriers();
});
