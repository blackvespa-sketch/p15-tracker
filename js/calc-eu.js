// js/calc-eu.js - V5.4 歐盟 DDP 正向試算 + 當地市價逆向回推 FOB 引擎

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

function setEuText(id, text) {
  const el = document.getElementById(id);
  if (el) el.innerText = text;
}

function calcEU() {
  const fobInput = document.getElementById("eu-fob-usd");
  if (!fobInput) return;

  const fobUsd = parseFloat(fobInput.value) || 0;
  const p = getEuParams();

  const cifUsd = fobUsd + p.freightUsd + p.marginUsd;
  const cifEur = cifUsd / p.fx;
  const adCost = cifEur * (p.adPct / 100);
  const baseForFinance = cifEur + adCost + p.port + p.clearance + p.cbam;
  const financeCost = baseForFinance * (p.financePct / 100) * (p.financeDays / 360);
  const costBeforeComm = baseForFinance + financeCost + p.inland;
  const commCost = p.commPct < 100 ? costBeforeComm * (p.commPct / (100 - p.commPct)) : 0;
  const finalDDP = costBeforeComm + commCost;

  setEuText("eu-cif-usd-res", `$${cifUsd.toFixed(2)}`);
  setEuText("res-cif", `€${cifEur.toFixed(2)}`);
  setEuText("res-ad", `€${adCost.toFixed(2)}`);
  setEuText("res-cbam", `€${p.cbam.toFixed(2)}`);
  setEuText("res-port", `€${(p.port + p.clearance).toFixed(2)}`);
  setEuText("res-finance", `€${financeCost.toFixed(2)}`);
  setEuText("res-inland", `€${p.inland.toFixed(2)}`);
  setEuText("res-comm", `€${commCost.toFixed(2)}`);
  setEuText("res-ddp", `€${finalDDP.toFixed(2)}`);

  calcEUReverse();
}

function calcEUReverse() {
  const targetDdpEl = document.getElementById("eu-target-ddp");
  if (!targetDdpEl) return;

  const targetDdp = parseFloat(targetDdpEl.value) || 0;
  const localMillPrice = parseFloat(document.getElementById("eu-local-mill-price")?.value) || 0;
  const importDiscount = parseFloat(document.getElementById("eu-import-discount")?.value) || 0;
  const p = getEuParams();

  const effectiveTargetDdp = localMillPrice > 0 ? Math.max(0, localMillPrice - importDiscount) : targetDdp;
  if (localMillPrice > 0) {
    setEuText("eu-effective-ddp-hint", `依歐廠 €${localMillPrice} 減進口折讓 €${importDiscount}，目標 DDP = €${effectiveTargetDdp.toFixed(2)}`);
  } else {
    setEuText("eu-effective-ddp-hint", `直接依上方輸入之目標 DDP €${effectiveTargetDdp.toFixed(2)} 進行逆推`);
  }

  const costBeforeComm = effectiveTargetDdp * (1 - p.commPct / 100);
  const afterInland = costBeforeComm - p.inland;
  const financeFactor = 1 + (p.financePct / 100) * (p.financeDays / 360);
  const baseForFinance = afterInland / financeFactor;
  const cifPlusAd = baseForFinance - p.cbam - p.port - p.clearance;
  const impliedCifEur = cifPlusAd / (1 + p.adPct / 100);
  const impliedCifUsd = impliedCifEur * p.fx;
  const impliedFobUsd = impliedCifUsd - p.freightUsd - p.marginUsd;

  const currentFob = parseFloat(document.getElementById("eu-fob-usd")?.value) || 0;
  const gap = impliedFobUsd - currentFob;

  setEuText("rev-cif-eur", `€${impliedCifEur.toFixed(2)}`);
  setEuText("rev-cif-usd", `$${impliedCifUsd.toFixed(2)}`);
  setEuText("rev-fob-usd", `$${impliedFobUsd.toFixed(2)}`);

  const gapEl = document.getElementById("rev-fob-gap");
  if (gapEl) {
    if (gap >= 0) {
      gapEl.className = "text-xs font-bold text-emerald-700";
      gapEl.innerText = `✅ 具競爭力！可報 FOB 比目前試算價 ($${currentFob}) 高出 +$${gap.toFixed(2)}/MT`;
    } else {
      gapEl.className = "text-xs font-bold text-rose-700";
      gapEl.innerText = `⚠️ 須讓價 $${Math.abs(gap).toFixed(2)}/MT 才能達到客戶目標 DDP（目前試算 $${currentFob}）`;
    }
  }
}

function applyLocalMillToTarget() {
  const localMillPrice = parseFloat(document.getElementById("eu-local-mill-price")?.value) || 0;
  const importDiscount = parseFloat(document.getElementById("eu-import-discount")?.value) || 0;
  if (localMillPrice > 0) {
    const targetEl = document.getElementById("eu-target-ddp");
    if (targetEl) targetEl.value = Math.max(0, localMillPrice - importDiscount).toFixed(1);
    calcEUReverse();
  }
}

setTimeout(calcEU, 300);