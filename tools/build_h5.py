"""Build 《针路寻踪》 (Zhenlu Xunzong) single-file offline HTML from game/ and optionally emit an H5 ZIP package."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "game"
STABLE_TIME = (1980, 1, 1, 0, 0, 0)


def bundle_js() -> str:
    npm = shutil.which("npm.cmd") or shutil.which("npm")
    bun = shutil.which("bun.exe") or shutil.which("bun")
    if not bun:
        winget_bun = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft/WinGet/Packages/Oven-sh.Bun_Microsoft.Winget.Source_8wekyb3d8bbwe/bun-windows-x64/bun.exe"
        if winget_bun.exists():
            bun = str(winget_bun)

    if npm:
        cmd = [
            npm, "exec", "--yes", "--package=esbuild@0.28.2", "--",
            "esbuild", "game.js",
            "--bundle",
            "--format=iife",
            "--global-name=ZhenluXunzong",
            "--target=chrome78,safari13",
            "--supported:destructuring=true",
            "--charset=utf8",
            "--minify",
            "--legal-comments=none",
        ]
    elif bun:
        cmd = [
            bun, "build", "game.js",
            "--format=iife",
            "--target=browser",
            "--minify",
        ]
    else:
        raise SystemExit("构建需要安装 npm 或 bun。")

    result = subprocess.run(
        cmd,
        cwd=GAME,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
    )
    js = result.stdout.decode("utf-8")
    # 兼容旧版微信 iOS/Android WebView (Safari 13 / Chrome 78)：替换 Bun IIFE 注入的逻辑空赋值 ??=
    js = re.sub(r"\b([A-Za-z_$][\w$]*)\?\?=new WeakMap\b", r"(\1||(\1=new WeakMap))", js)
    js = re.sub(r"\(\s*([A-Za-z_$][\w$]*)\s*\?\?=\s*new WeakMap\s*\)", r"(\1||(\1=new WeakMap))", js)
    return js


def collect_art() -> dict[str, str]:
    art_dir = GAME / "art"
    assets: dict[str, str] = {}
    if not art_dir.exists():
        return assets
    for item in sorted(art_dir.iterdir()):
        if item.suffix.lower() not in (".webp", ".png", ".jpg", ".jpeg", ".svg"):
            continue
        mime = "svg+xml" if item.suffix.lower() == ".svg" else item.suffix.lower()[1:].replace("jpg", "jpeg")
        data = base64.b64encode(item.read_bytes()).decode("ascii")
        assets[item.name] = f"data:image/{mime};base64,{data}"
    return assets


def build_page() -> tuple[bytes, int]:
    bundle = bundle_js()
    if re.search(r"</script", bundle, flags=re.I):
        raise ValueError("打包脚本中存在未转义的 </script> 标签")

    assets = collect_art()
    art_bootstrap = (
        "<script>window.zhenluArt="
        + json.dumps(assets, separators=(",", ":"), ensure_ascii=False)
        + ";</script>\n"
        if assets
        else "<script>window.zhenluArt={};</script>\n"
    )

    html = (GAME / "index.html").read_text("utf-8")
    css = (GAME / "styles.css").read_text("utf-8")

    style_tag = '<link rel="stylesheet" href="styles.css">'
    entry_tag = '<script type="module" src="game.js"></script>'
    if html.count(style_tag) != 1 or html.count(entry_tag) != 1:
        raise ValueError("game/index.html 中必须且仅包含一处 styles.css 与 game.js 引用标签")

    html = html.replace(style_tag, "<style>\n" + css + "\n</style>")
    html = html.replace(entry_tag, art_bootstrap + "<script>\n" + bundle + "\n</script>")
    return html.encode("utf-8"), len(assets)


def write_package(path: Path, page: bytes) -> None:
    folder = ZipInfo("ZhenluXunzong/", STABLE_TIME)
    folder.create_system = 3
    folder.external_attr = (0o40755 << 16) | 0x10
    entry = ZipInfo("ZhenluXunzong/index.html", STABLE_TIME)
    entry.create_system = 3
    entry.external_attr = 0o100644 << 16
    with ZipFile(path, "w") as archive:
        archive.writestr(folder, b"")
        archive.writestr(entry, page, compress_type=ZIP_DEFLATED, compresslevel=9)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zip", type=Path, dest="archive", help="额外输出单目录 H5 压缩包路径")
    args = parser.parse_args()

    page, asset_count = build_page()
    if args.archive:
        write_package(args.archive, page)

    with NamedTemporaryFile(dir=ROOT, delete=False) as temp:
        temp.write(page)
    os.replace(temp.name, ROOT / "index.html")
    print(f"Built index.html ({len(page):,} bytes, {asset_count} embedded image assets).")


if __name__ == "__main__":
    main()
