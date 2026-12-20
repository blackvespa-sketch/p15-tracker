#!/usr/bin/env python3
"""
P15 Layer-3 Daily Steel Intelligence Fetcher (V6.50)
Fetches FX rates, CME US HRC futures (3-tier fail-safe), SGX Iron Ore 62%,
EU TARIC Category 2 Taiwan CRC quota status, and RSS steel/tariff headlines.
Never fails the entire run on a single source error; preserves prior values.
"""
import json
import os
import re
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT_DIR, "data", "daily_news.json")
TZ_TW = timezone(timedelta(hours=8))


def load_previous():
    if os.path.exists(OUT_PATH):
        try:
            with open(OUT_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}


def http_get_json(url, timeout=12):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 P15-Intel/6.50"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def http_get_text(url, timeout=12):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 P15-Intel/6.50"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def fetch_fx(prev_fx):
    res = dict(prev_fx or {})
    try:
        data = http_get_json("https://open.er-api.com/v6/latest/USD")
        rates = data.get("rates", {})
        if rates.get("EUR") and rates.get("TWD"):
            eur_usd = round(1.0 / float(rates["EUR"]), 4)
            usd_twd = round(float(rates["TWD"]), 2)
            gbp_usd = round(1.0 / float(rates["GBP"]), 4) if rates.get("GBP") else res.get("gbpUsd", 1.26)
            usd_cad = round(float(rates["CAD"]), 4) if rates.get("CAD") else res.get("usdCad", 1.38)
            old_eur = float(res.get("eurUsd") or eur_usd)
            vol_pct = round(abs((eur_usd - old_eur) / old_eur) * 100, 2) if old_eur else 0.0
            return {
                "eurUsd": eur_usd,
                "usdTwd": usd_twd,
                "gbpUsd": gbp_usd,
                "usdCad": usd_cad,
                "vol30dPct": max(vol_pct, float(res.get("vol30dPct") or 0.0)),
                "source": "open.er-api.com",
                "updatedAt": datetime.now(TZ_TW).strftime("%Y-%m-%d %H:%M"),
                "status": "ok",
            }
    except Exception as e:
        res["lastError"] = str(e)
    return res or {
        "eurUsd": 1.06, "usdTwd": 32.45, "gbpUsd": 1.26, "usdCad": 1.38,
        "vol30dPct": 1.2, "source": "fallback", "updatedAt": datetime.now(TZ_TW).strftime("%Y-%m-%d %H:%M"), "status": "fallback"
    }


def fetch_yahoo_quote(symbol):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}?range=5d&interval=1d"
    data = http_get_json(url)
    results = data.get("chart", {}).get("result") or []
    if not results:
        return None
    meta = results[0].get("meta") or {}
    price = meta.get("regularMarketPrice") or meta.get("previousClose") or meta.get("chartPreviousClose")
    prev_close = meta.get("previousClose") or meta.get("chartPreviousClose")
    market_time = meta.get("regularMarketTime")
    currency = str(meta.get("currency") or "").upper()
    if price is None:
        return None
    return {
        "symbol": meta.get("symbol") or symbol,
        "price": float(price),
        "previousClose": float(prev_close) if prev_close is not None else None,
        "currency": currency,
        "marketTime": int(market_time) if market_time is not None else None,
    }


def validate_yahoo_quote(quote, max_age_days=3, max_dev_pct=15.0):
    if not quote or quote.get("price") is None or quote["price"] <= 0:
        return False, "missing or non-positive price"
    if quote.get("currency") != "USD":
        return False, f"unexpected currency: {quote.get('currency') or 'empty'}"
    market_time = quote.get("marketTime")
    if market_time is None:
        return False, "missing regularMarketTime"
    quote_dt = datetime.fromtimestamp(market_time, tz=timezone.utc)
    now_utc = datetime.now(timezone.utc)
    age_days = (now_utc - quote_dt).total_seconds() / 86400.0
    if age_days > max_age_days or age_days < -1:
        return False, f"stale quote date: {quote_dt.strftime('%Y-%m-%d')} ({age_days:.1f}d old)"
    prev_close = quote.get("previousClose")
    if prev_close and prev_close > 0:
        dev_pct = abs(quote["price"] - prev_close) / prev_close * 100.0
        if dev_pct > max_dev_pct:
            return False, f"price deviation too large: {dev_pct:.1f}% vs prevClose {prev_close}"
    return True, quote_dt.astimezone(TZ_TW).strftime("%Y-%m-%d")


def fetch_cme_hrc(prev_cme):
    res = dict(prev_cme or {})
    last_reason = None
    # Probe correct CME US HRC futures symbol (HRC=F); never use HR=F (EUR/HUF FX).
    for sym, tier in [("HRC=F", "HRC=F_front_month")]:
        try:
            quote = fetch_yahoo_quote(sym)
            ok, detail = validate_yahoo_quote(quote, max_age_days=3, max_dev_pct=15.0)
            if ok and quote["price"] > 100:
                st_price = quote["price"]
                mt_price = round(st_price * 1.10231)
                return {
                    "priceUsdSt": round(st_price, 1),
                    "priceUsdMt": mt_price,
                    "contract": tier,
                    "currency": "USD",
                    "quoteDate": detail,
                    "source": "Yahoo Finance (CME HRC)",
                    "updatedAt": datetime.now(TZ_TW).strftime("%Y-%m-%d %H:%M"),
                    "status": "ok",
                }
            last_reason = f"{sym}: {detail}" if not ok else f"{sym}: price out of range ({quote['price']})"
        except Exception as e:
            last_reason = f"{sym}: {e}"
    # Preserve last valid cached value; never mark invalid/missing quote as ok.
    if last_reason:
        res["lastError"] = last_reason
    if res.get("priceUsdMt") is not None:
        res["status"] = "cached"
        return res
    return {
        "priceUsdSt": None,
        "priceUsdMt": None,
        "contract": "unavailable",
        "source": "Yahoo Finance (CME HRC)",
        "updatedAt": datetime.now(TZ_TW).strftime("%Y-%m-%d %H:%M"),
        "status": "unavailable",
        "lastError": last_reason or "no valid quote",
    }


def fetch_raw_materials(prev_rm):
    res = dict(prev_rm or {})
    io_price = res.get("ironOreUsdMt")
    io_status = "cached" if io_price is not None else "unavailable"
    io_error = None
    io_quote_date = res.get("ironOreQuoteDate")
    wti_price = res.get("wtiCrudeUsd", 70.0)
    try:
        q_io = fetch_yahoo_quote("TIO=F")
        ok, detail = validate_yahoo_quote(q_io, max_age_days=3, max_dev_pct=15.0)
        if ok and q_io["price"] > 20:
            io_price = round(q_io["price"], 2)
            io_status = "ok"
            io_quote_date = detail
        else:
            io_error = f"TIO=F: {detail}" if not ok else f"TIO=F: price out of range ({q_io['price']})"
    except Exception as e:
        io_error = f"TIO=F: {e}"
    try:
        q_wti = fetch_yahoo_quote("CL=F")
        ok_wti, _ = validate_yahoo_quote(q_wti, max_age_days=3, max_dev_pct=15.0)
        if ok_wti and q_wti["price"] > 10:
            wti_price = round(q_wti["price"], 2)
    except Exception:
        pass
    coking_coal = res.get("cokingCoalUsdMt", 205.0)
    basket = round(1.6 * float(io_price) + 0.7 * float(coking_coal)) if io_price is not None else res.get("basketIndexUsdMt")
    out = {
        "ironOreUsdMt": io_price,
        "ironOreStatus": io_status,
        "cokingCoalUsdMt": coking_coal,
        "wtiCrudeUsd": wti_price,
        "basketIndexUsdMt": basket,
        "updatedAt": datetime.now(TZ_TW).strftime("%Y-%m-%d %H:%M"),
    }
    if io_quote_date:
        out["ironOreQuoteDate"] = io_quote_date
    if io_error:
        out["ironOreError"] = io_error
    return out


def fetch_eu_taric_cat2(prev_eu):
    res = dict(prev_eu or {})
    try:
        url = "https://ec.europa.eu/taxation_customs/dds2/taric/quota_consultation.jsp?Lang=en&Origin=TW&Code=7209"
        html = http_get_text(url, timeout=10)
        m_bal = re.search(r"(\d{1,3}(?:,\d{3})+)\s*(?:KG|TNE|MT)", html, re.I)
        is_crit = bool(re.search(r"critical", html, re.I))
        if m_bal:
            return {
                "category": "Category 2 (Cold Rolled Flat Products)",
                "origin": "TW",
                "remainingText": m_bal.group(1),
                "critical": is_crit,
                "source": "EU TARIC",
                "updatedAt": datetime.now(TZ_TW).strftime("%Y-%m-%d %H:%M"),
                "status": "ok",
            }
    except Exception as e:
        res["lastError"] = str(e)
    return res or {
        "category": "Category 2 (Cold Rolled Flat Products)",
        "origin": "TW",
        "remainingText": "4,198 MT (淨空間)",
        "critical": True,
        "source": "cached_baseline",
        "updatedAt": datetime.now(TZ_TW).strftime("%Y-%m-%d %H:%M"),
        "status": "fallback",
    }


def fetch_steel_rss(prev_news):
    items = []
    rss_url = "https://news.google.com/rss/search?q=steel+cold+rolled+HRC+tariff+CBAM+when:3d&hl=en-US&gl=US&ceid=US:en"
    try:
        xml_txt = http_get_text(rss_url, timeout=12)
        root = ET.fromstring(xml_txt)
        for it in root.findall(".//item")[:8]:
            title = (it.findtext("title") or "").strip()
            link = (it.findtext("link") or "").strip()
            pub = (it.findtext("pubDate") or "").strip()
            if title:
                items.append({"title": title, "link": link, "pubDate": pub})
    except Exception:
        pass
    if items:
        return items
    return prev_news if isinstance(prev_news, list) and prev_news else [
        {"title": "Global CRC & HRC markets monitor EU safeguard quota & US lead times", "link": "", "pubDate": datetime.now(TZ_TW).strftime("%Y-%m-%d")}
    ]


def main():
    prev = load_previous()
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    payload = {
        "schemaVersion": "6.50",
        "updatedAt": datetime.now(TZ_TW).isoformat(),
        "date": datetime.now(TZ_TW).strftime("%Y-%m-%d"),
        "fx": fetch_fx(prev.get("fx")),
        "cmeHrc": fetch_cme_hrc(prev.get("cmeHrc")),
        "rawMaterials": fetch_raw_materials(prev.get("rawMaterials")),
        "euTaricCat2": fetch_eu_taric_cat2(prev.get("euTaricCat2")),
        "rssBriefs": fetch_steel_rss(prev.get("rssBriefs")),
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"Wrote {OUT_PATH} successfully at {payload['updatedAt']}")


if __name__ == "__main__":
    main()
