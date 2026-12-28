"""任意の更新用。未収録の文字には引き続き端末の日本語フォントを使用する。"""

from pathlib import Path
import re
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
page = (root / "index.html").read_text(encoding="utf-8")
front = (
    page[page.index("<body"):page.index('class="home-info"')]
    + "".join(re.findall(r"<summary>(.*?)</summary>", page, flags=re.S))
    + page[page.index('<aside id="homeInstall"'):page.index('id="workspace"')]
    + "月火水木金土日予測次の本日目あと残り追加する方法"
)
content = page + "".join(
    path.read_text(encoding="utf-8")
    for path in [
        root / "privacy.html",
        *sorted((root / "scripts").glob("*.js")),
        root / "data/courses.js",
    ]
)


def japanese(text):
    return set(re.findall(r"[ぁ-ゖァ-ヾ一-龯々「」〜・。？！（）、ー]", text))


first = japanese(front) | {chr(c) for c in range(32, 127)} | set("−＋—　：×％±…©／")
extra = japanese(content) - first
with tempfile.TemporaryDirectory() as folder:
    for name, glyphs in [("heading", first), ("text", extra)]:
        chars = Path(folder) / (name + ".txt")
        chars.write_text("".join(sorted(glyphs)), encoding="utf-8")
        output = root / "fonts" / (name + ".woff2")
        subprocess.run(
            [
                "pyftsubset", str(source),
                f"--text-file={chars}", "--flavor=woff2", "--layout-features=kern,liga,palt",
                f"--output-file={output}",
            ],
            check=True,
        )
        print(name, len(glyphs), output.stat().st_size)
