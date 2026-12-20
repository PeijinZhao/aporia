"""Build an offline page and source zip from a tested APORIA worktree."""
from io import BytesIO
import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
# Explicit paths also work in an unpacked copy without any Git metadata.
# Never ship local cases, editor settings, caches or development dependencies.
FILES = """
.dockerignore .gitattributes .github/workflows/ci.yml .gitignore Dockerfile
LICENSE README.md README.zh-CN.md THIRD-PARTY.txt
docs/aporia.png docs/aporia.tex docs/methods.md docs/verification.md
index.html package.json package-lock.json requirements-test.txt tsconfig.json
scripts/aporia.cjs scripts/build.cjs scripts/release.py
src/alignment.ts src/analysis.tsx src/app.tsx src/bindings.css src/bindings.tsx
src/editor.tsx src/explore.css src/explore.tsx
src/language.ts src/logic.ts src/map.tsx src/react-dom.d.ts
src/storage.ts src/styles.css src/template.html src/visuals.tsx
tests/alignment.test.cjs tests/bilingual.json
tests/browser-smoke.cjs tests/components.test.cjs tests/explore.test.cjs tests/logic.test.cjs
tests/test_reference.py tests/translation.json
""".split()


def package():
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Expected a numeric release version")

    archive = BytesIO()
    with ZipFile(archive, "w") as output:
        for name in sorted(FILES):
            source = ROOT / name
            if source.resolve() != source or not source.is_file():
                raise ValueError(f"Expected a regular file at {name}")
            # Fixed timestamp, ordering and file modes for reproducible archives.
            entry = ZipInfo("aporia/" + name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, source.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)

    with ZipFile(archive) as check:
        html = check.read("aporia/index.html")
        if check.testzip() or html != (ROOT / "index.html").read_bytes():
            raise RuntimeError("Archive verification failed")
    target = ROOT / "dist"
    target.mkdir(exist_ok=True)
    for name, data in [(f"APORIA-v{version}.html", html), (f"aporia-v{version}.zip", archive.getvalue())]:
        path = target / name
        if path.resolve() != path:
            raise ValueError(f"Unexpected symlink at {path}")
        if not path.exists() or path.read_bytes() != data:
            path.write_bytes(data)
        print(f"dist/{name} ({len(data):,} bytes)")


if __name__ == "__main__":
    package()
