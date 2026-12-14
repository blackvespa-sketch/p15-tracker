// js/calc-ddp.js (V6.38 IIFE-isolated module)
(function() {
function calcEUDDP() {
  const fobUsd = parseFloat(document.getElementById("ddp-fob-usd")?.value) || 0;
  const freightUsd = parseFloat(document.getElementById("ddp-freight-usd")?.value) || 80;
  const fx = parseFloat(document.getElementById("ddp-fx")?.value) || 1.05;
  const marginUsd = parseFloat(document.getElementById("ddp-lugano-margin")?.value) || 5;
  const adPct = parseFloat(document.getElementById("ddp-ad-pct")?.value) || 0;
  const cbam = parseFloat(document.getElementById("ddp-cbam")?.value) || 0;
  const port = parseFloat(document.getElementById("ddp-port")?.value) || 0;
  const clearance = parseFloat(document.getElementById("ddp-clearance")?.value) || 0;
  const inland = parseFloat(document.getElementById("ddp-inland")?.value) || 0;
  const cifUsd = fobUsd + freightUsd + marginUsd;
  const cifEur = cifUsd / fx;
  const adCost = cifEur * (adPct / 100);
  const finalDdp = cifEur + adCost + cbam + port + clearance + inland;
  if (document.getElementById("ddp-cif-usd-res")) document.getElementById("ddp-cif-usd-res").innerText = `$${cifUsd.toFixed(2)}`;
  if (document.getElementById("res-cif")) document.getElementById("res-cif").innerText = `€${cifEur.toFixed(2)}`;
  if (document.getElementById("res-ad")) document.getElementById("res-ad").innerText = `€${adCost.toFixed(2)}`;
  if (document.getElementById("res-cbam-fwd")) document.getElementById("res-cbam-fwd").innerText = `€${cbam.toFixed(2)}`;
  if (document.getElementById("res-port-fwd")) document.getElementById("res-port-fwd").innerText = `€${(port + clearance).toFixed(2)}`;
  if (document.getElementById("res-inland-fwd")) document.getElementById("res-inland-fwd").innerText = `€${inland.toFixed(2)}`;
  if (document.getElementById("res-ddp")) document.getElementById("res-ddp").innerText = `€${finalDdp.toFixed(2)}`;
}
function applyLocalMillToTarget() {
  document.getElementById("ddp-target-ddp").value = (parseFloat(document.getElementById("ddp-local-mill-price").value) || 0) - (parseFloat(document.getElementById("ddp-import-discount").value) || 0);
  calcEUReverse();
}
function calcEUReverse() {
  const targetDdp = parseFloat(document.getElementById("ddp-target-ddp")?.value) || 0;
  const freightUsd = parseFloat(document.getElementById("ddp-freight-usd")?.value) || 80;
  const marginUsd = parseFloat(document.getElementById("ddp-lugano-margin")?.value) || 5;
  const fx = parseFloat(document.getElementById("ddp-fx")?.value) || 1.05;
  const adPct = parseFloat(document.getElementById("ddp-ad-pct")?.value) || 0;
  const cbam = parseFloat(document.getElementById("ddp-cbam")?.value) || 0;
  const port = parseFloat(document.getElementById("ddp-port")?.value) || 0;
  const clearance = parseFloat(document.getElementById("ddp-clearance")?.value) || 0;
  const inland = parseFloat(document.getElementById("ddp-inland")?.value) || 0;
  const nonCifCosts = cbam + port + clearance + inland;
  const targetCifEur = (targetDdp - nonCifCosts) / (1 + adPct / 100);
  const targetCifUsd = targetCifEur * fx;
  const targetFobUsd = targetCifUsd - freightUsd - marginUsd;
  if (document.getElementById("rev-non-cif-costs")) document.getElementById("rev-non-cif-costs").innerText = `- €${nonCifCosts.toFixed(2)}`;
  if (document.getElementById("rev-cif-eur")) document.getElementById("rev-cif-eur").innerText = `€${targetCifEur.toFixed(2)}`;
  if (document.getElementById("rev-cif-usd")) document.getElementById("rev-cif-usd").innerText = `$${targetCifUsd.toFixed(2)}`;
  if (document.getElementById("rev-freight-margin")) document.getElementById("rev-freight-margin").innerText = `- $${(freightUsd + marginUsd).toFixed(2)}`;
  if (document.getElementById("rev-fob-usd")) document.getElementById("rev-fob-usd").innerText = `$${Math.max(0, targetFobUsd).toFixed(2)}`;
}
window.calcEUDDP = calcEUDDP;
window.applyLocalMillToTarget = applyLocalMillToTarget;
window.calcEUReverse = calcEUReverse;
})();
