#!/usr/bin/env python3
"""
P15 每日情報按日唯讀歸檔與 manifest 索引產生器。

設計原則：
1. 僅歸檔 3 份單日快照（muse_price_history.json 為累加序列，不按日重複拷貝）：
   - data/muse_daily.json
   - data/daily_news.json
   - data/muse_indicators.json
2. 預設採 no-clobber（同日檔案已存在即跳過，絕不覆蓋），僅在明確傳入 --overwrite 時覆蓋。
3. 驗證防呆：必須為合法 JSON dict、頂層 date 符合 YYYY-MM-DD、不含 Email 格式字串。
4. 每次執行後依實際存在的 data/archive/YYYY-MM-DD/ 目錄重建 data/archive/manifest.json。
"""

import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT_DIR, "data")
ARCHIVE_DIR = os.path.join(DATA_DIR, "archive")
MANIFEST_PATH = os.path.join(ARCHIVE_DIR, "manifest.json")

TARGET_FILES = [
    "muse_daily.json",
    "daily_news.json",
    "muse_indicators.json",
]

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def validate_snapshot(raw_text, label):
    """回傳 (ok, obj_or_none, reason)。"""
    if EMAIL_RE.search(raw_text):
        return False, None, f"{label}: 偵測到 Email 格式字串，已攔截不歸檔"
    try:
        obj = json.loads(raw_text)
    except Exception as exc:
        return False, None, f"{label}: JSON 解析失敗（{exc}）"
    if not isinstance(obj, dict):
        return False, None, f"{label}: 頂層必須為 JSON 物件（dict）"
    date_str = str(obj.get("date") or "").strip()
    if not DATE_RE.match(date_str):
        return False, None, f"{label}: 頂層 date 欄位缺失或非 YYYY-MM-DD（實際值：{date_str!r}）"
    try:
        dt.date.fromisoformat(date_str)
    except ValueError:
        return False, None, f"{label}: date 不是有效日曆日期（{date_str!r}）"
    return True, obj, ""


def archive_one_file(filename, data_dir, archive_dir, overwrite=False, dry_run=False):
    src_path = os.path.join(data_dir, filename)
    if not os.path.isfile(src_path):
        print(f"[SKIP] 找不到來源檔：{src_path}")
        return False

    try:
        with open(src_path, "r", encoding="utf-8-sig") as f:
            raw_text = f.read()
    except Exception as exc:
        print(f"[WARN] 讀取失敗 {filename}: {exc}")
        return False

    ok, obj, reason = validate_snapshot(raw_text, filename)
    if not ok:
        print(f"[WARN] {reason}")
        return False

    date_str = obj["date"].strip()
    dest_dir = os.path.join(archive_dir, date_str)
    dest_path = os.path.join(dest_dir, filename)

    if os.path.exists(dest_path) and not overwrite:
        print(f"[SKIP] no-clobber 已存在：{dest_path}")
        return False

    action = "OVERWRITE" if os.path.exists(dest_path) else "ARCHIVE"
    if dry_run:
        print(f"[DRY-RUN] {action}: {filename} -> {dest_path}")
        return True

    os.makedirs(dest_dir, exist_ok=True)
    with open(dest_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(raw_text)
    print(f"[{action}] {filename} -> {dest_path}")
    return True


def build_manifest(archive_dir, dry_run=False):
    dates_out = []
    if os.path.isdir(archive_dir):
        day_dirs = [
            d for d in os.listdir(archive_dir)
            if DATE_RE.match(d) and os.path.isdir(os.path.join(archive_dir, d))
        ]
        day_dirs.sort(reverse=True)
        for day in day_dirs:
            day_path = os.path.join(archive_dir, day)
            present_names = []
            summary = {
                "dataThrough": "",
                "steelPriceCount": 0,
                "actionCardCount": 0,
                "tradeRemedyCount": 0,
            }
            for fname in TARGET_FILES:
                fpath = os.path.join(day_path, fname)
                if os.path.isfile(fpath):
                    present_names.append(fname.replace(".json", ""))
                    if fname == "muse_daily.json":
                        try:
                            with open(fpath, "r", encoding="utf-8-sig") as f:
                                md = json.load(f)
                            summary["dataThrough"] = str(md.get("data_through") or "")
                            summary["steelPriceCount"] = len(md.get("steel_prices") or [])
                            summary["actionCardCount"] = len(md.get("action_cards") or [])
                            summary["tradeRemedyCount"] = len(md.get("trade_remedies") or [])
                        except Exception as exc:
                            print(f"[WARN] 讀取摘要失敗 {fpath}: {exc}")
            if present_names:
                dates_out.append({
                    "date": day,
                    "files": present_names,
                    "summary": summary,
                })

    manifest = {
        "schemaVersion": "1.0",
        "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "dates": dates_out,
    }
    manifest_path = os.path.join(archive_dir, "manifest.json")
    if dry_run:
        print(f"[DRY-RUN] 將寫入 manifest：{manifest_path}（共 {len(dates_out)} 日）")
        return manifest

    os.makedirs(archive_dir, exist_ok=True)
    with open(manifest_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"[MANIFEST] 已更新 {manifest_path}（共 {len(dates_out)} 日）")
    return manifest


def backfill_from_git_hint():
    if shutil.which("git") is None:
        print("[INFO] 本機環境找不到 git 指令，略過 --backfill-from-git。可在有 git 的機器執行：")
        print("       git log --format='%H %cs' -- data/muse_daily.json data/daily_news.json data/muse_indicators.json")
        return
    try:
        out = subprocess.check_output(
            ["git", "log", "-n", "5", "--oneline", "--", "data/muse_daily.json"],
            cwd=ROOT_DIR,
            text=True,
            stderr=subprocess.DEVNULL,
        )
        print("[INFO] --backfill-from-git 為選用安全模式（預設不自動寫入舊檔）；近期 commit 參考：")
        print(out.strip() or "  (無紀錄)")
    except Exception:
        print("[INFO] 目前無法查詢 git 歷史，已安全略過 --backfill-from-git。")


def main():
    parser = argparse.ArgumentParser(description="P15 每日情報按日唯讀歸檔與 manifest 索引產生器")
    parser.add_argument("--data-dir", default=DATA_DIR, help="來源 data 目錄（預設 repo/data）")
    parser.add_argument("--archive-dir", default=ARCHIVE_DIR, help="歸檔目錄（預設 repo/data/archive）")
    parser.add_argument("--only", nargs="+", default=None, help="只處理指定檔名（如 daily_news.json）")
    parser.add_argument("--overwrite", action="store_true", help="允許覆蓋同日已存在的歸檔檔")
    parser.add_argument("--dry-run", action="store_true", help="只印預計動作，不寫入任何檔案")
    parser.add_argument("--backfill-from-git", action="store_true", help="顯示從 git 歷史回補的參考提示")
    args = parser.parse_args()

    if args.backfill_from_git:
        backfill_from_git_hint()

    selected = TARGET_FILES if not args.only else [f for f in args.only if f in TARGET_FILES]
    if args.only and len(selected) != len(args.only):
        ignored = [f for f in args.only if f not in TARGET_FILES]
        print(f"[WARN] 已忽略不支援歸檔的檔名：{ignored}")

    for fname in selected:
        archive_one_file(fname, args.data_dir, args.archive_dir, overwrite=args.overwrite, dry_run=args.dry_run)

    build_manifest(args.archive_dir, dry_run=args.dry_run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
