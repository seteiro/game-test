#!/usr/bin/env python3
"""Build the Peel the Potato static site with Python only.

The output is a self-contained ``site/`` directory suitable for Step Code
Desktop Sites, Cloudflare Pages, or any ordinary static file host.
"""

from __future__ import annotations

import re
import shutil
import sys
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


PROJECT_ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = PROJECT_ROOT / "site"
SRC_DIR = PROJECT_ROOT / "src"
ASSETS_DIR = PROJECT_ROOT / "assets"
INDEX_FILE = PROJECT_ROOT / "index.html"

IMAGE_META_KEYS = {
    "og:image",
    "og:image:url",
    "og:image:secure_url",
    "twitter:image",
    "twitter:image:src",
    "msapplication-tileimage",
}

EXTERNAL_IMPORT_RE = re.compile(
    r"(?:@import\s+(?:url\(\s*)?|(?:import|export)\s+(?:[^;\n]*?\s+from\s+)?|import\s*\(\s*)"
    r"[\"']?(?:https?:)?//",
    re.IGNORECASE,
)


class BuildError(RuntimeError):
    """Raised when the static bundle cannot be produced safely."""


class IndexReferenceParser(HTMLParser):
    """Collect local resources and forbidden external script/stylesheet URLs."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.local_refs: list[str] = []
        self.external_script_stylesheets: list[str] = []
        self._seen: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {name: (value or "") for name, value in attrs}
        tag = tag.lower()

        if tag == "script" and values.get("src"):
            self._add_resource(values["src"], resource_kind="script")
        if tag == "link" and values.get("href"):
            rel = {item.lower() for item in values.get("rel", "").split()}
            kind = "stylesheet" if "stylesheet" in rel else "link"
            self._add_resource(values["href"], resource_kind=kind)
        if tag in {"img", "source", "video", "audio", "iframe", "embed", "input"}:
            if values.get("src"):
                self._add_resource(values["src"], resource_kind=tag)
            if values.get("srcset"):
                self._add_srcset(values["srcset"])
        if tag in {"video", "audio"} and values.get("poster"):
            self._add_resource(values["poster"], resource_kind="poster")
        if tag == "object" and values.get("data"):
            self._add_resource(values["data"], resource_kind="object")
        if tag in {"use", "image"} and values.get("href"):
            self._add_resource(values["href"], resource_kind=tag)
        if tag == "meta":
            key = (values.get("property") or values.get("name") or "").lower()
            if key in IMAGE_META_KEYS and values.get("content"):
                self._add_resource(values["content"], resource_kind="meta-image")

    def _add_srcset(self, srcset: str) -> None:
        # A data URI can contain commas; none are needed by this project, but
        # skipping the whole value avoids corrupting one into fake candidates.
        if srcset.lstrip().lower().startswith("data:"):
            return
        for candidate in srcset.split(","):
            parts = candidate.strip().split()
            if parts:
                self._add_resource(parts[0], resource_kind="srcset")

    def _add_resource(self, raw_url: str, resource_kind: str) -> None:
        raw_url = raw_url.strip()
        if not raw_url or raw_url.lower().startswith(("data:", "blob:", "javascript:")):
            return

        parsed = urlsplit(raw_url)
        is_external_http = parsed.scheme.lower() in {"http", "https"} or bool(parsed.netloc) or raw_url.startswith("//")
        if is_external_http:
            if resource_kind in {"script", "stylesheet"}:
                self.external_script_stylesheets.append(raw_url)
            return
        if parsed.scheme and parsed.scheme.lower() != "file":
            return

        local_path = unquote(parsed.path)
        if not local_path or local_path in self._seen:
            return
        self._seen.add(local_path)
        self.local_refs.append(local_path)


def copy_source_tree(source: Path, destination: Path, suffixes: set[str] | None = None) -> int:
    if not source.is_dir():
        raise BuildError(f"Missing source directory: {source}")

    copied = 0
    for source_file in sorted(source.rglob("*")):
        if not source_file.is_file():
            continue
        if suffixes is not None and source_file.suffix.lower() not in suffixes:
            continue
        target_file = destination / source_file.relative_to(source)
        target_file.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source_file, target_file)
        copied += 1
    return copied


def resolve_local_ref(site_dir: Path, ref: str) -> Path:
    parsed = urlsplit(ref)
    relative = unquote(parsed.path).lstrip("/\\")
    candidate = (site_dir / relative).resolve()
    site_root = site_dir.resolve()
    try:
        candidate.relative_to(site_root)
    except ValueError as exc:
        raise BuildError(f"Local reference escapes site/: {ref}") from exc
    return candidate


def verify_index(site_dir: Path) -> tuple[int, int]:
    index_path = site_dir / "index.html"
    if not index_path.is_file():
        raise BuildError("site/index.html is missing")

    parser = IndexReferenceParser()
    parser.feed(index_path.read_text(encoding="utf-8"))
    parser.close()

    if parser.external_script_stylesheets:
        joined = ", ".join(parser.external_script_stylesheets)
        raise BuildError(f"External HTTP CDN script/stylesheet links are not allowed: {joined}")

    for ref in parser.local_refs:
        target = resolve_local_ref(site_dir, ref)
        if not target.is_file():
            raise BuildError(f"Referenced local asset is missing from site/: {ref}")

    return len(parser.local_refs), len(parser.external_script_stylesheets)


def verify_no_external_code_imports(site_dir: Path) -> None:
    offenders: list[str] = []
    for folder, suffixes in (("src", {".js", ".css"}),):
        for path in sorted((site_dir / folder).rglob("*")):
            if not path.is_file() or path.suffix.lower() not in suffixes:
                continue
            text = path.read_text(encoding="utf-8", errors="replace")
            if EXTERNAL_IMPORT_RE.search(text):
                offenders.append(str(path.relative_to(site_dir)))
    if offenders:
        raise BuildError("External HTTP code imports are not allowed: " + ", ".join(offenders))


def bundle_stats(site_dir: Path) -> tuple[int, int]:
    files = [path for path in site_dir.rglob("*") if path.is_file()]
    total_bytes = sum(path.stat().st_size for path in files)
    return len(files), total_bytes


def build_site() -> tuple[Path, int, int, int]:
    if not INDEX_FILE.is_file():
        raise BuildError(f"Missing entry file: {INDEX_FILE}")

    staging = Path(tempfile.mkdtemp(prefix=".peel-potato-site-", dir=PROJECT_ROOT))
    try:
        shutil.copy2(INDEX_FILE, staging / "index.html")
        src_count = copy_source_tree(SRC_DIR, staging / "src", {".js", ".css"})
        if src_count == 0:
            raise BuildError("No .js or .css files found in src/")

        if ASSETS_DIR.is_dir():
            copy_source_tree(ASSETS_DIR, staging / "assets")

        ref_count, external_count = verify_index(staging)
        verify_no_external_code_imports(staging)

        if SITE_DIR.exists():
            if SITE_DIR.is_dir():
                shutil.rmtree(SITE_DIR)
            else:
                SITE_DIR.unlink()
        staging.replace(SITE_DIR)
    finally:
        if staging.exists():
            shutil.rmtree(staging)

    file_count, total_bytes = bundle_stats(SITE_DIR)
    return SITE_DIR, file_count, total_bytes, ref_count


def main() -> int:
    try:
        site_dir, file_count, total_bytes, ref_count = build_site()
    except (BuildError, OSError) as exc:
        print(f"Build failed: {exc}", file=sys.stderr)
        return 1

    print(f"Built static site: {site_dir}")
    print(f"Files: {file_count}")
    print(f"Bundle size: {total_bytes / 1024:.1f} KB")
    print(f"Local references verified: {ref_count}")
    print("External CDN scripts/stylesheets: 0")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
