// js/calc-eu.js - V5.2 歐盟 DDP 正向試算 + 當地市價逆向回推 FOB 引擎

function getEuParams() {
  return {
    freightUsd: parseFloat(document.getElementById("eu-freight-usd")?.value) || 0,
    marginUsd: parseFloat(document.getElementById("eu-lugano-margin")?.value) || 0,
    fx: parseFloat(document.getElementById("eu-fx")?.value) || 1.05,
    adPct: parseFloat(document.getElementById("eu-ad-pct")?.value) || 0,
    cbam: parseFloat(document.getElementById("eu-cbam")?.value) || 0,
    port: parseFloat(document.getElementById("eu-port")?.value) || 0,
    clearance: parseFloat(document.getElementById("eu-clearance")?.value) || 0,
    financePct: parseFloat(document.getElementById("eu-finance-pct")?.value) || 0,
    financeDays: parseFloat(document.getElementById("eu-finance-days")?.value) || 0,
    inland: parseFloat(document.getElementById("eu-inland")?.value) || 0,
    commPct: parseFloat(document.getElementById("eu-comm-pct")?.value) || 0
  };
}

function calcEU() {
  const fobInput = document.getElementById("eu-fob-usd");
  if (!fobInput) return;

  const fobUsd = parseFloat(fobInput.value) || 0;
  const p = getEuParams();

  // 正向：USD FOB -> USD CIF -> EUR CIF -> EUR DDP
  const cifUsd = fobUsd + p.freightUsd + p.marginUsd;
  const cifEur = cifUsd / p.fx;
  const adCost = cifEur * (p.adPct / 100);
  const baseForFinance = cifEur + adCost + p.port + p.clearance + p.cbam;
  const financeCost = baseForFinance * (p.financePct / 100) * (p.financeDays / 360);
  const costBeforeComm = baseForFinance + financeCost + p.inland;
  const commCost = p.commPct < 100 ? costBeforeComm * (p.commPct / (100 - p.commPct)) : 0;
  const finalDDP = costBeforeComm + commCost;

  document.getElementById("eu-cif-usd-res").innerText = `$${cifUsd.toFixed(2)}`;
  document.getElementById("eu-cif-eur-res").innerText = `€${cifEur.toFixed(2)}`;
  document.getElementById("res-cif").innerText = `€${cifEur.toFixed(2)}`;
  document.getElementById("res-ad").innerText = `€${adCost.toFixed(2)}`;
  document.getElementById("res-cbam").innerText = `€${p.cbam.toFixed(2)}`;
  document.getElementById("res-port").innerText = `€${(p.port + p.clearance).toFixed(2)}`;
  document.getElementById("res-finance").innerText = `€${financeCost.toFixed(2)}`;
  document.getElementById("res-inland").innerText = `€${p.inland.toFixed(2)}`;
  document.getElementById("res-comm").innerText = `€${commCost.toFixed(2)}`;
  document.getElementById("res-ddp").innerText = `€${finalDDP.toFixed(2)}`;

  calcEUReverse();
}

// 逆向：由客戶目標 DDP 或歐廠當地報價 (EUR/MT) 精準反推中鋼可報 FOB (USD/MT)
function calcEUReverse() {
  const targetDdpEl = document.getElementById("eu-target-ddp");
  if (!targetDdpEl) return;

  const targetDdp = parseFloat(targetDdpEl.value) || 0;
  const localMillPrice = parseFloat(document.getElementById("eu-local-mill-price")?.value) || 0;
  const importDiscount = parseFloat(document.getElementById("eu-import-discount")?.value) || 0;
  const p = getEuParams();

  // 若有填寫歐廠報價，自動提示建議目標 DDP = 歐廠報價 - 進口折讓
  const effectiveTargetDdp = localMillPrice > 0 ? Math.max(0, localMillPrice - importDiscount) : targetDdp;
  if (localMillPrice > 0) {
    document.getElementById("eu-effective-ddp-hint").innerText = `依歐廠 €${localMillPrice} 減進口折讓 €${importDiscount}，目標 DDP = €${effectiveTargetDdp.toFixed(2)}`;
  } else {
    document.getElementById("eu-effective-ddp-hint").innerText = `直接依上方輸入之目標 DDP €${effectiveTargetDdp.toFixed(2)} 進行逆推`;
  }

  // 1. 扣除德國佣金
  const costBeforeComm = effectiveTargetDdp * (1 - p.commPct / 100);
  // 2. 扣除內陸運費
  const afterInland = costBeforeComm - p.inland;
  // 3. 扣除融資利息
  const financeFactor = 1 + (p.financePct / 100) * (p.financeDays / 360);
  const baseForFinance = afterInland / financeFactor;
  // 4. 扣除 CBAM、港雜與清關
  const cifPlusAd = baseForFinance - p.cbam - p.port - p.clearance;
  // 5. 扣除 AD 關稅
  const impliedCifEur = cifPlusAd / (1 + p.adPct / 100);
  // 6. 歐元轉美元並扣除海運與貿易商利潤
  const impliedCifUsd = impliedCifEur * p.fx;
  const impliedFobUsd = impliedCifUsd - p.freightUsd - p.marginUsd;

  const currentFob = parseFloat(document.getElementById("eu-fob-usd")?.value) || 0;
  const gap = impliedFobUsd - currentFob;

  document.getElementById("rev-cif-eur").innerText = `€${impliedCifEur.toFixed(2)}`;
  document.getElementById("rev-cif-usd").innerText = `$${impliedCifUsd.toFixed(2)}`;
  document.getElementById("rev-fob-usd").innerText = `$${impliedFobUsd.toFixed(2)}`;

  const gapEl = document.getElementById("rev-fob-gap");
  if (gap >= 0) {
    gapEl.className = "text-xs font-bold text-emerald-700";
    gapEl.innerText = `✅ 具競爭力！可報 FOB 比目前試算價 ($${currentFob}) 高出 +$${gap.toFixed(2)}/MT`;
  } else {
    gapEl.className = "text-xs font-bold text-rose-700";
    gapEl.innerText = `⚠️ 須讓價 $${Math.abs(gap).toFixed(2)}/MT 才能達到客戶目標 DDP（目前試算 $${currentFob}）`;
  }
}

function applyLocalMillToTarget() {
  const localMillPrice = parseFloat(document.getElementById("eu-local-mill-price")?.value) || 0;
  const importDiscount = parseFloat(document.getElementById("eu-import-discount")?.value) || 0;
  if (localMillPrice > 0) {
    document.getElementById("eu-target-ddp").value = Math.max(0, localMillPrice - importDiscount).toFixed(1);
    calcEUReverse();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(calcEU, 400);
});
