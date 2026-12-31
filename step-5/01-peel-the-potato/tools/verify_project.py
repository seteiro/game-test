#!/usr/bin/env python3
"""Static pre-flight and delivery gate for Peel the Potato.

Usage:
    python3 tools/verify_project.py
    python3 tools/verify_project.py --site-dir site

The script intentionally uses only the Python standard library.  It never
modifies the project and exits 0 if and only if its FAIL counter is zero.
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Set, Tuple
from urllib.parse import unquote, urlsplit


REQUIRED_IDS = (
    "c", "ttl", "pct", "lang", "hint", "kinds",
    "s0", "s1", "s2", "s3", "quick", "tops",
    "t0", "t1", "t2", "t3", "t4", "t5", "t6", "t7",
    "tools", "new", "all", "cnt", "brag", "zout", "zin", "mute",
    "shelf", "grid", "shut", "card", "pic", "bshare", "bsave", "bshut", "bmsg",
)

IDENT = r"[A-Za-z_$][\w$]*"
MODULE_SUFFIXES = {".js", ".mjs"}


class Reporter:
    def __init__(self, root: Path) -> None:
        self.root = root.resolve()
        self.passes = 0
        self.fails = 0

    def path(self, path: Path) -> str:
        try:
            return str(path.resolve().relative_to(self.root))
        except (ValueError, OSError):
            return str(path)

    def ok(self, message: str) -> None:
        self.passes += 1
        print(f"[PASS] {message}")

    def fail(self, message: str) -> None:
        self.fails += 1
        print(f"[FAIL] {message}")

    def info(self, message: str) -> None:
        print(f"[INFO] {message}")

    def summary(self) -> None:
        print()
        print(f"SUMMARY: PASS={self.passes} FAIL={self.fails}")
        if self.fails == 0:
            print("RESULT: READY (all static checks passed)")
        else:
            print("RESULT: NOT READY (resolve every FAIL above)")


def read_text(path: Path, reporter: Reporter, label: str) -> Optional[str]:
    try:
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError as exc:
        reporter.fail(f"{label}: file is not valid UTF-8 ({exc})")
    except OSError as exc:
        reporter.fail(f"{label}: cannot read file ({exc})")
    return None


def line_at(text: str, position: int) -> int:
    return text.count("\n", 0, max(0, position)) + 1


def is_within(path: Path, root: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve())
        return True
    except (ValueError, OSError):
        return False


def decode_js_escapes(text: str) -> str:
    """Decode the common JS string escapes needed to inspect shader literals."""
    out: List[str] = []
    i = 0
    simple = {
        "n": "\n", "r": "\r", "t": "\t", "b": "\b", "f": "\f", "v": "\v",
        "0": "\0", "\\": "\\", "'": "'", '"': '"', "`": "`",
    }
    while i < len(text):
        if text[i] != "\\" or i + 1 >= len(text):
            out.append(text[i])
            i += 1
            continue
        esc = text[i + 1]
        if esc in simple:
            out.append(simple[esc])
            i += 2
            continue
        if esc == "x" and re.match(r"[0-9A-Fa-f]{2}", text[i + 2:i + 4]):
            out.append(chr(int(text[i + 2:i + 4], 16)))
            i += 4
            continue
        if esc == "u":
            if i + 2 < len(text) and text[i + 2] == "{":
                close = text.find("}", i + 3)
                if close != -1 and re.fullmatch(r"[0-9A-Fa-f]+", text[i + 3:close]):
                    out.append(chr(int(text[i + 3:close], 16)))
                    i = close + 1
                    continue
            if re.match(r"[0-9A-Fa-f]{4}", text[i + 2:i + 6]):
                out.append(chr(int(text[i + 2:i + 6], 16)))
                i += 6
                continue
        if esc == "\r":
            i += 2
            if i < len(text) and text[i] == "\n":
                i += 1
            continue
        if esc == "\n":
            i += 2
            continue
        # Preserve unknown escapes rather than silently changing the shader.
        out.append("\\")
        out.append(esc)
        i += 2
    return "".join(out)


@dataclass
class JSLiteral:
    start: int
    content_start: int
    content_end: int
    content: str
    text: str
    template: bool


@dataclass
class JSAnalysis:
    code: str
    no_comments: str
    literals: List[JSLiteral] = field(default_factory=list)
    errors: List[str] = field(default_factory=list)


def analyze_js(source: str) -> JSAnalysis:
    """Mask comments/strings while retaining offsets and literal contents.

    ``code`` masks comments, strings, templates and regex literals, so module
    declarations can be found without matching text inside shader strings.
    ``no_comments`` masks only comments, allowing import specifiers to be read.
    """
    n = len(source)
    code = list(source)
    no_comments = list(source)
    literals: List[JSLiteral] = []
    errors: List[str] = []

    def mask(chars: List[str], start: int, end: int) -> None:
        for index in range(start, min(end, n)):
            if chars[index] not in "\r\n":
                chars[index] = " "

    def parse_string(start: int) -> Tuple[int, bool]:
        quote = source[start]
        index = start + 1
        while index < n:
            char = source[index]
            if char == "\\":
                index += 2
                continue
            if char == quote:
                return index + 1, True
            if char in "\r\n":
                return index, False
            index += 1
        return n, False

    def parse_regex(start: int) -> Tuple[int, bool]:
        index = start + 1
        in_class = False
        while index < n:
            char = source[index]
            if char == "\\":
                index += 2
                continue
            if char in "\r\n":
                return index, False
            if char == "[":
                in_class = True
            elif char == "]":
                in_class = False
            elif char == "/" and not in_class:
                index += 1
                while index < n and source[index].isalpha():
                    index += 1
                return index, True
            index += 1
        return n, False

    def regex_can_start(index: int) -> bool:
        previous = index - 1
        while previous >= 0 and source[previous].isspace():
            previous -= 1
        if previous < 0:
            return True
        if source[previous] in "([{=,:;!?&|+\-*%^~<>":
            return True
        prefix = source[max(0, previous - 20):previous + 1]
        return bool(re.search(
            r"(?:^|[^\w$])(return|throw|case|delete|void|typeof|instanceof|in|of|yield|await|else|do)\s*$",
            prefix,
        ))

    def skip_expression(index: int) -> int:
        depth = 1
        while index < n:
            if source.startswith("//", index):
                newline = source.find("\n", index + 2)
                index = n if newline == -1 else newline + 1
                continue
            if source.startswith("/*", index):
                close = source.find("*/", index + 2)
                index = n if close == -1 else close + 2
                continue
            char = source[index]
            if char in "'\"":
                index, _ = parse_string(index)
                continue
            if char == "`":
                index = parse_template(index)
                continue
            if char == "/" and regex_can_start(index):
                index, _ = parse_regex(index)
                continue
            if char == "{":
                depth += 1
            elif char == "}":
                depth -= 1
                if depth == 0:
                    return index + 1
            index += 1
        errors.append(f"unterminated template interpolation near line {line_at(source, index)}")
        return n

    def parse_template(start: int) -> int:
        content_start = start + 1
        index = content_start
        while index < n:
            char = source[index]
            if char == "\\":
                index += 2
                continue
            if char == "`":
                content_end = index
                raw = source[content_start:content_end]
                literals.append(JSLiteral(
                    start=start,
                    content_start=content_start,
                    content_end=content_end,
                    content=raw,
                    text=decode_js_escapes(raw),
                    template=True,
                ))
                return index + 1
            if char == "$" and index + 1 < n and source[index + 1] == "{":
                index = skip_expression(index + 2)
                continue
            index += 1
        errors.append(f"unterminated template literal near line {line_at(source, start)}")
        return n

    index = 0
    while index < n:
        if source.startswith("//", index):
            newline = source.find("\n", index + 2)
            end = n if newline == -1 else newline
            mask(code, index, end)
            mask(no_comments, index, end)
            index = end
            continue
        if source.startswith("/*", index):
            close = source.find("*/", index + 2)
            end = n if close == -1 else close + 2
            mask(code, index, end)
            mask(no_comments, index, end)
            if close == -1:
                errors.append(f"unterminated block comment near line {line_at(source, index)}")
            index = end
            continue
        char = source[index]
        if char in "'\"":
            end, closed = parse_string(index)
            raw = source[index + 1:end - 1] if closed else source[index + 1:end]
            literals.append(JSLiteral(
                start=index,
                content_start=index + 1,
                content_end=end - 1 if closed else end,
                content=raw,
                text=decode_js_escapes(raw),
                template=False,
            ))
            mask(code, index, end)
            if not closed:
                errors.append(f"unterminated string literal near line {line_at(source, index)}")
            index = end
            continue
        if char == "`":
            end = parse_template(index)
            mask(code, index, end)
            index = end
            continue
        if char == "/" and regex_can_start(index):
            end, closed = parse_regex(index)
            mask(code, index, end)
            if not closed:
                errors.append(f"unterminated regex literal near line {line_at(source, index)}")
            index = end
            continue
        index += 1

    literals.sort(key=lambda literal: literal.start)
    return JSAnalysis("".join(code), "".join(no_comments), literals, errors)


@dataclass
class ImportRecord:
    specifier: str
    names: List[str]
    line: int


@dataclass
class ReexportRecord:
    specifier: str
    original: str
    exported: str
    line: int


@dataclass
class JSModule:
    path: Path
    source: str
    analysis: JSAnalysis
    exports: Set[str] = field(default_factory=set)
    imports: List[ImportRecord] = field(default_factory=list)
    reexports: List[ReexportRecord] = field(default_factory=list)
    star_reexports: List[Tuple[str, int]] = field(default_factory=list)


def parse_import_names(body: str) -> List[str]:
    names: List[str] = []
    for item in body.split(","):
        item = item.strip()
        if not item:
            continue
        original = re.split(r"\s+as\s+", item, maxsplit=1)[0].strip()
        if not re.fullmatch(IDENT, original):
            raise ValueError(f"invalid named import {item!r}")
        names.append(original)
    return names


def exported_variable_names(code: str, start: int) -> List[str]:
    parts: List[str] = []
    part_start = start
    depth = 0
    index = start
    while index < len(code):
        char = code[index]
        if char in "([{":
            depth += 1
        elif char in ")]}":
            if depth == 0:
                break
            depth -= 1
        elif char == ";" and depth == 0:
            parts.append(code[part_start:index])
            break
        elif char == "," and depth == 0:
            parts.append(code[part_start:index])
            part_start = index + 1
        elif char in "\r\n" and depth == 0:
            tail = code[index:]
            if re.match(r"\s*(?:export|import|function|class|const|let|var|if|for|while|return|throw|try|switch)\b", tail):
                break
        index += 1
    else:
        parts.append(code[part_start:index])
    if index < len(code) and code[index] == ";":
        pass
    elif not parts or parts[-1] != code[part_start:index]:
        parts.append(code[part_start:index])

    names: List[str] = []
    for part in parts:
        match = re.match(rf"\s*({IDENT})", part)
        if match:
            names.append(match.group(1))
    return names


def parse_module(path: Path, source: str, reporter: Reporter) -> JSModule:
    analysis = analyze_js(source)
    module = JSModule(path, source, analysis)
    for error in analysis.errors:
        reporter.fail(f"{reporter.path(path)}: JS lexer: {error}")

    code = analysis.code
    no_comments = analysis.no_comments

    def is_code_match(match: re.Match[str]) -> bool:
        return match.start() < len(code) and not code[match.start()].isspace()

    if re.search(r"\bexport\s+default\b", code):
        module.exports.add("default")

    for match in re.finditer(rf"\bexport\s+(?:async\s+)?function\s*\*?\s*({IDENT})", code):
        module.exports.add(match.group(1))
    for match in re.finditer(rf"\bexport\s+class\s+({IDENT})", code):
        module.exports.add(match.group(1))
    for match in re.finditer(r"\bexport\s+(?:const|let|var)\b", code):
        module.exports.update(exported_variable_names(code, match.end()))

    export_list = re.compile(
        rf"\bexport\s*\{{([^{{}}]*)\}}\s*(?:from\s*(['\"])([^'\"]+)\2)?",
        re.DOTALL,
    )
    for match in export_list.finditer(no_comments):
        if not is_code_match(match):
            continue
        specifier = match.group(3)
        for item in match.group(1).split(","):
            item = item.strip()
            if not item:
                continue
            pieces = re.split(r"\s+as\s+", item, maxsplit=1)
            original = pieces[0].strip()
            exported = pieces[1].strip() if len(pieces) == 2 else original
            if not re.fullmatch(IDENT, original) or not re.fullmatch(IDENT, exported):
                reporter.fail(
                    f"{reporter.path(path)}:{line_at(source, match.start())}: invalid export list item {item!r}"
                )
                continue
            if specifier:
                module.reexports.append(ReexportRecord(
                    specifier, original, exported, line_at(source, match.start())
                ))
            else:
                module.exports.add(exported)

    namespace_export = re.compile(
        rf"\bexport\s*\*\s*as\s+({IDENT})\s*from\s*(['\"])([^'\"]+)\2",
        re.DOTALL,
    )
    for match in namespace_export.finditer(no_comments):
        if is_code_match(match):
            module.exports.add(match.group(1))

    star_export = re.compile(r"\bexport\s*\*\s*from\s*(['\"])([^'\"]+)\1", re.DOTALL)
    for match in star_export.finditer(no_comments):
        if is_code_match(match):
            module.star_reexports.append((match.group(2), line_at(source, match.start())))

    named_import = re.compile(
        rf"\bimport\s+(?:{IDENT}\s*,\s*)?\{{([^{{}}]*)\}}\s*from\s*(['\"])([^'\"]+)\2",
        re.DOTALL,
    )
    for match in named_import.finditer(no_comments):
        if not is_code_match(match):
            continue
        try:
            names = parse_import_names(match.group(1))
        except ValueError as exc:
            reporter.fail(f"{reporter.path(path)}:{line_at(source, match.start())}: {exc}")
            continue
        module.imports.append(ImportRecord(match.group(3), names, line_at(source, match.start())))

    default_import_patterns = (
        re.compile(rf"\bimport\s+({IDENT})\s*,\s*\*\s*as\s+{IDENT}\s*from\s*(['\"])([^'\"]+)\2", re.DOTALL),
        re.compile(rf"\bimport\s+({IDENT})\s+from\s*(['\"])([^'\"]+)\2", re.DOTALL),
    )
    for pattern in default_import_patterns:
        for match in pattern.finditer(no_comments):
            if is_code_match(match):
                module.imports.append(ImportRecord(
                    match.group(3), ["default"], line_at(source, match.start())
                ))

    namespace_import = re.compile(
        rf"\bimport\s*\*\s*as\s+{IDENT}\s+from\s*(['\"])([^'\"]+)\1",
        re.DOTALL,
    )
    for match in namespace_import.finditer(no_comments):
        if is_code_match(match):
            module.imports.append(ImportRecord(match.group(2), [], line_at(source, match.start())))

    side_effect_import = re.compile(r"\bimport\s*(['\"])([^'\"]+)\1", re.DOTALL)
    for match in side_effect_import.finditer(no_comments):
        if is_code_match(match):
            module.imports.append(ImportRecord(match.group(2), [], line_at(source, match.start())))

    return module


def resolve_import(
    importer: Path,
    specifier: str,
    allowed_root: Path,
    reporter: Reporter,
) -> Optional[Path]:
    label = f"{reporter.path(importer)}: import {specifier!r}"
    if not specifier.startswith("."):
        reporter.fail(f"{label}: non-relative module specifier (bundle must be self-contained)")
        return None
    parsed = urlsplit(specifier)
    raw_path = unquote(parsed.path)
    if not raw_path:
        reporter.fail(f"{label}: empty relative path")
        return None
    target = (importer.parent / raw_path).resolve()
    if not is_within(target, allowed_root):
        reporter.fail(f"{label}: path escapes allowed bundle root {reporter.path(allowed_root)}")
        return None
    if target.suffix.lower() not in MODULE_SUFFIXES:
        reporter.fail(f"{label}: expected a .js/.mjs module, got {target.suffix or 'no suffix'}")
        return None
    if not target.is_file():
        reporter.fail(f"{label}: broken relative path -> {reporter.path(target)}")
        return None
    return target


def check_module_tree(
    src_dir: Path,
    allowed_root: Path,
    label: str,
    reporter: Reporter,
) -> Dict[Path, JSModule]:
    failures_before = reporter.fails
    if not src_dir.is_dir():
        reporter.fail(f"{label}: missing source directory {reporter.path(src_dir)}")
        return {}

    js_files = sorted(path for path in src_dir.rglob("*.js") if path.is_file())
    if not js_files:
        reporter.fail(f"{label}: no .js files found")

    node = shutil.which("node")
    if node is None:
        reporter.fail(f"{label}: node executable not found; cannot run node --check")
    else:
        for path in js_files:
            try:
                result = subprocess.run(
                    [node, "--check", str(path)],
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=30,
                )
            except subprocess.TimeoutExpired:
                reporter.fail(f"{reporter.path(path)}: node --check timed out after 30s")
                continue
            except OSError as exc:
                reporter.fail(f"{reporter.path(path)}: cannot execute node --check ({exc})")
                continue
            if result.returncode != 0:
                detail = (result.stderr or result.stdout or "no diagnostic").strip()
                reporter.fail(f"{reporter.path(path)}: node --check failed\n{detail}")
            else:
                reporter.ok(f"{reporter.path(path)}: node --check")

    modules: Dict[Path, JSModule] = {}
    for path in js_files:
        source = read_text(path, reporter, reporter.path(path))
        if source is not None:
            modules[path.resolve()] = parse_module(path, source, reporter)

    export_cache: Dict[Path, Set[str]] = {}

    def get_module(path: Path) -> Optional[JSModule]:
        resolved = path.resolve()
        if resolved in modules:
            return modules[resolved]
        source = read_text(resolved, reporter, reporter.path(resolved))
        if source is None:
            return None
        module = parse_module(resolved, source, reporter)
        modules[resolved] = module
        return module

    def resolve_exports(path: Path, stack: Set[Path]) -> Set[str]:
        resolved = path.resolve()
        if resolved in export_cache:
            return export_cache[resolved]
        if resolved in stack:
            return set()
        module = get_module(resolved)
        if module is None:
            return set()
        exports = set(module.exports)
        next_stack = set(stack)
        next_stack.add(resolved)
        for record in module.reexports:
            target = resolve_import(resolved, record.specifier, allowed_root, reporter)
            if target is None:
                continue
            target_exports = resolve_exports(target, next_stack)
            if record.original not in target_exports:
                reporter.fail(
                    f"{reporter.path(resolved)}:{record.line}: re-export missing "
                    f"{record.original!r} from {record.specifier!r}"
                )
            exports.add(record.exported)
        for specifier, line in module.star_reexports:
            target = resolve_import(resolved, specifier, allowed_root, reporter)
            if target is None:
                continue
            target_exports = resolve_exports(target, next_stack)
            if not target_exports:
                reporter.fail(f"{reporter.path(resolved)}:{line}: star re-export resolved no exports from {specifier!r}")
            exports.update(target_exports)
        export_cache[resolved] = exports
        return exports

    import_count = 0
    for path, module in list(modules.items()):
        for record in module.imports:
            import_count += 1
            target = resolve_import(path, record.specifier, allowed_root, reporter)
            if target is None or not record.names:
                continue
            target_exports = resolve_exports(target, set())
            for name in record.names:
                if name not in target_exports:
                    reporter.fail(
                        f"{reporter.path(path)}:{record.line}: missing export {name!r} "
                        f"from {record.specifier!r}"
                    )

    # Validate re-exports even when no other module imports them.
    for path in list(modules):
        resolve_exports(path, set())

    if reporter.fails == failures_before:
        total_exports = sum(len(module.exports) for module in modules.values())
        reporter.ok(
            f"{label}: ES module cross-check ({len(modules)} files, "
            f"{import_count} imports, {total_exports} direct exports)"
        )
    return modules


def mask_comments_and_strings(text: str, line_comments: bool) -> Tuple[str, str, List[str]]:
    """Return (comments-only, comments+strings-masked, errors) for CSS/GLSL."""
    n = len(text)
    no_comments = list(text)
    masked = list(text)
    errors: List[str] = []

    def blank(chars: List[str], start: int, end: int) -> None:
        for index in range(start, min(end, n)):
            if chars[index] not in "\r\n":
                chars[index] = " "

    index = 0
    while index < n:
        if line_comments and text.startswith("//", index):
            end = text.find("\n", index + 2)
            end = n if end == -1 else end
            blank(no_comments, index, end)
            blank(masked, index, end)
            index = end
            continue
        if text.startswith("/*", index):
            close = text.find("*/", index + 2)
            end = n if close == -1 else close + 2
            blank(no_comments, index, end)
            blank(masked, index, end)
            if close == -1:
                errors.append(f"unterminated block comment near line {line_at(text, index)}")
            index = end
            continue
        if text[index] in "'\"":
            quote = text[index]
            end = index + 1
            closed = False
            while end < n:
                if text[end] == "\\":
                    end += 2
                    continue
                if text[end] == quote:
                    end += 1
                    closed = True
                    break
                if text[end] in "\r\n":
                    break
                end += 1
            blank(masked, index, end)
            if not closed:
                errors.append(f"unterminated string near line {line_at(text, index)}")
            index = end
            continue
        index += 1
    return "".join(no_comments), "".join(masked), errors


def braces_balanced(text: str) -> Tuple[bool, str]:
    stack: List[int] = []
    for index, char in enumerate(text):
        if char == "{":
            stack.append(index)
        elif char == "}":
            if not stack:
                return False, f"unexpected closing brace at shader/CSS line {line_at(text, index)}"
            stack.pop()
    if stack:
        return False, f"unclosed brace at shader/CSS line {line_at(text, stack[-1])}"
    return True, ""


def infer_literal_name(source: str, literal: JSLiteral) -> str:
    prefix = source[max(0, literal.start - 240):literal.start]
    patterns = (
        rf"({IDENT})\s*=\s*(?:String\.raw\s*)?$",
        rf"({IDENT})\s*:\s*$",
    )
    for pattern in patterns:
        match = re.search(pattern, prefix)
        if match:
            return match.group(1)
    return "<anonymous>"


def infer_shader_kind(name: str, shader: str) -> str:
    lowered = name.lower()
    if "frag" in lowered or re.search(r"(?:^|[_\-.])fs(?:$|[_\-.])", lowered) or lowered.endswith("fs"):
        return "fragment"
    if "vertex" in lowered or "vert" in lowered or re.search(r"(?:^|[_\-.])vs(?:$|[_\-.])", lowered) or lowered.endswith("vs"):
        return "vertex"
    _, code, _ = mask_comments_and_strings(shader, line_comments=True)
    if not re.search(r"\bgl_Position\b", code):
        return "fragment"
    return "vertex"


def check_glsl(modules: Dict[Path, JSModule], label: str, reporter: Reporter) -> None:
    failures_before = reporter.fails
    shader_count = 0
    for path, module in sorted(modules.items()):
        for literal in module.analysis.literals:
            if not re.search(r"#version\s+300\s+es\b", literal.text):
                continue
            shader_count += 1
            name = infer_literal_name(module.source, literal)
            kind = infer_shader_kind(name, literal.text)
            shader_label = f"{reporter.path(path)}:{line_at(module.source, literal.start)} shader {name} ({kind})"
            shader_failures_before = reporter.fails
            lines = literal.text.splitlines()
            first_line = lines[0] if lines else ""
            if not re.fullmatch(r"[ \t]*#version[ \t]+300[ \t]+es[ \t]*", first_line):
                reporter.fail(
                    f"{shader_label}: '#version 300 es' must be on the very first line "
                    "(no leading newline/comment)"
                )

            _, code, lexical_errors = mask_comments_and_strings(literal.text, line_comments=True)
            for error in lexical_errors:
                reporter.fail(f"{shader_label}: {error}")
            version_lines = [
                line for line in code.splitlines()
                if re.match(r"[ \t]*#version\b", line)
            ]
            if len(version_lines) != 1:
                reporter.fail(f"{shader_label}: expected exactly one #version directive, found {len(version_lines)}")

            if kind == "fragment" and not re.search(
                r"\bprecision\s+(?:highp|mediump)\s+float\s*;", code
            ):
                reporter.fail(f"{shader_label}: fragment shader lacks precision highp/mediump float;")

            balanced, detail = braces_balanced(code)
            if not balanced:
                reporter.fail(f"{shader_label}: {detail}")

            if re.search(r"\bgl_FragColor\b", code):
                reporter.fail(f"{shader_label}: legacy gl_FragColor is invalid in GLSL ES 3.00")
            if re.search(r"\btexture2D\s*\(", code):
                reporter.fail(f"{shader_label}: legacy texture2D() is invalid in GLSL ES 3.00")

            if reporter.fails == shader_failures_before:
                reporter.ok(f"{shader_label}: GLSL ES 3.00 static sanity")

    if shader_count == 0:
        reporter.info(f"{label}: no #version 300 es shader literals found")
    elif reporter.fails == failures_before:
        reporter.ok(f"{label}: GLSL ES 3.00 scan ({shader_count} shaders)")


@dataclass
class HTMLReference:
    tag: str
    attribute: str
    url: str
    line: int
    dependency: bool


class HTMLAuditParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: Dict[str, int] = {}
        self.duplicate_ids: List[Tuple[str, int, int]] = []
        self.references: List[HTMLReference] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        tag = tag.lower()
        values: Dict[str, str] = {}
        for key, value in attrs:
            values[key.lower()] = value or ""
        line = self.getpos()[0]

        element_id = values.get("id")
        if element_id:
            if element_id in self.ids:
                self.duplicate_ids.append((element_id, self.ids[element_id], line))
            else:
                self.ids[element_id] = line

        def add(attribute: str, dependency: bool = True) -> None:
            url = values.get(attribute, "").strip()
            if url:
                self.references.append(HTMLReference(tag, attribute, url, line, dependency))

        if tag == "script":
            add("src")
        elif tag == "link":
            add("href")
        elif tag in {"img", "source", "audio", "video", "iframe", "embed", "track", "input"}:
            add("src")
            add("poster")
        elif tag == "object":
            add("data")
        elif tag == "a":
            add("href", dependency=False)
        elif tag == "meta":
            meta_name = (values.get("property") or values.get("name") or "").lower()
            if meta_name in {"og:image", "og:image:url", "twitter:image", "twitter:image:src"}:
                url = values.get("content", "").strip()
                if url:
                    self.references.append(HTMLReference(tag, "content", url, line, True))

        srcset = values.get("srcset")
        if srcset:
            for url in parse_srcset(srcset):
                self.references.append(HTMLReference(tag, "srcset", url, line, True))

    handle_startendtag = handle_starttag


def parse_srcset(value: str) -> List[str]:
    """Extract srcset URLs without splitting commas inside data URLs."""
    urls: List[str] = []
    index = 0
    length = len(value)
    while index < length:
        while index < length and (value[index].isspace() or value[index] == ","):
            index += 1
        if index >= length:
            break
        start = index
        while index < length and not value[index].isspace():
            index += 1
        url = value[start:index]
        if url.endswith(","):
            url = url.rstrip(",")
            if url:
                urls.append(url)
            continue
        if url:
            urls.append(url)
        while index < length and value[index] != ",":
            index += 1
        if index < length:
            index += 1
    return urls


def external_url(url: str) -> bool:
    stripped = url.strip()
    if stripped.startswith("//"):
        return True
    try:
        return urlsplit(stripped).scheme.lower() in {"http", "https"}
    except ValueError:
        return False


def check_local_reference(
    url: str,
    source_file: Path,
    allowed_root: Path,
    reporter: Reporter,
    context: str,
) -> None:
    stripped = url.strip()
    if not stripped or stripped.startswith("#") or stripped.startswith("?"):
        return
    try:
        parsed = urlsplit(stripped)
    except ValueError:
        reporter.fail(f"{context}: malformed URL {stripped!r}")
        return
    if parsed.scheme or parsed.netloc:
        return
    raw_path = unquote(parsed.path)
    if not raw_path:
        return
    target = (source_file.parent / raw_path).resolve()
    if not is_within(target, allowed_root):
        reporter.fail(f"{context}: relative URL escapes bundle root -> {stripped!r}")
        return
    if not target.exists():
        reporter.fail(f"{context}: broken relative link {stripped!r} -> {reporter.path(target)}")


def check_html(base_dir: Path, label: str, reporter: Reporter) -> None:
    failures_before = reporter.fails
    path = base_dir / "index.html"
    if not path.is_file():
        reporter.fail(f"{label}: missing {reporter.path(path)}")
        return
    source = read_text(path, reporter, reporter.path(path))
    if source is None:
        return

    parser = HTMLAuditParser()
    try:
        parser.feed(source)
        parser.close()
    except Exception as exc:  # HTMLParser is tolerant, but keep the gate alive.
        reporter.fail(f"{reporter.path(path)}: HTML parser error ({exc})")
        return

    missing = [element_id for element_id in REQUIRED_IDS if element_id not in parser.ids]
    if missing:
        reporter.fail(f"{reporter.path(path)}: missing required IDs: {', '.join(missing)}")
    for element_id, first_line, duplicate_line in parser.duplicate_ids:
        reporter.fail(
            f"{reporter.path(path)}: duplicate id {element_id!r} "
            f"(first line {first_line}, duplicate line {duplicate_line})"
        )

    seen_refs: Set[Tuple[str, str, str, int]] = set()
    for reference in parser.references:
        key = (reference.tag, reference.attribute, reference.url, reference.line)
        if key in seen_refs:
            continue
        seen_refs.add(key)
        context = f"{reporter.path(path)}:{reference.line} <{reference.tag} {reference.attribute}>"
        if reference.dependency and external_url(reference.url):
            reporter.fail(f"{context}: external dependency is not allowed: {reference.url}")
            continue
        check_local_reference(reference.url, path, base_dir, reporter, context)

    if reporter.fails == failures_before:
        reporter.ok(f"{label}: HTML DOM IDs, self-contained dependencies, and relative links")


def check_css(css_path: Path, allowed_root: Path, label: str, reporter: Reporter) -> None:
    failures_before = reporter.fails
    if not css_path.is_file():
        reporter.fail(f"{label}: missing {reporter.path(css_path)}")
        return
    source = read_text(css_path, reporter, reporter.path(css_path))
    if source is None:
        return
    no_comments, masked, errors = mask_comments_and_strings(source, line_comments=False)
    for error in errors:
        reporter.fail(f"{reporter.path(css_path)}: CSS lexer: {error}")
    balanced, detail = braces_balanced(masked)
    if not balanced:
        reporter.fail(f"{reporter.path(css_path)}: CSS {detail}")

    for match in re.finditer(
        r"@import\s+(?:url\s*\(\s*)?['\"]?\s*(?:https?:)?//",
        no_comments,
        flags=re.IGNORECASE,
    ):
        reporter.fail(
            f"{reporter.path(css_path)}:{line_at(source, match.start())}: "
            "external @import is not allowed"
        )

    checked_urls: Set[str] = set()
    url_pattern = re.compile(
        r"url\(\s*(?:\"([^\"]*)\"|'([^']*)'|([^)]*))\s*\)",
        flags=re.IGNORECASE | re.DOTALL,
    )
    for match in url_pattern.finditer(no_comments):
        url = next(group for group in match.groups() if group is not None).strip()
        if url in checked_urls:
            continue
        checked_urls.add(url)
        context = f"{reporter.path(css_path)}:{line_at(source, match.start())} CSS url()"
        if external_url(url):
            reporter.fail(f"{context}: external dependency is not allowed: {url}")
            continue
        check_local_reference(url, css_path, allowed_root, reporter, context)

    for match in re.finditer(r"@import\s*(['\"])([^'\"]+)\1", no_comments, flags=re.IGNORECASE | re.DOTALL):
        url = match.group(2)
        if url in checked_urls:
            continue
        checked_urls.add(url)
        context = f"{reporter.path(css_path)}:{line_at(source, match.start())} CSS @import"
        if external_url(url):
            reporter.fail(f"{context}: external dependency is not allowed: {url}")
            continue
        check_local_reference(url, css_path, allowed_root, reporter, context)

    if reporter.fails == failures_before:
        reporter.ok(f"{label}: CSS braces and local/external resource integrity")


def compare_file(source: Path, target: Path, reporter: Reporter) -> None:
    if not target.is_file():
        reporter.fail(f"bundle: missing packaged file {reporter.path(target)}")
        return
    try:
        if source.read_bytes() != target.read_bytes():
            reporter.fail(f"bundle: packaged file differs from source: {reporter.path(target)}")
    except OSError as exc:
        reporter.fail(f"bundle: cannot compare {reporter.path(target)} ({exc})")


def mirror_check(source_dir: Path, target_dir: Path, suffixes: Optional[Set[str]], reporter: Reporter) -> int:
    if not source_dir.is_dir():
        return 0
    count = 0
    for source_file in sorted(path for path in source_dir.rglob("*") if path.is_file()):
        if suffixes is not None and source_file.suffix.lower() not in suffixes:
            continue
        count += 1
        relative = source_file.relative_to(source_dir)
        compare_file(source_file, target_dir / relative, reporter)
    return count


def check_site(root: Path, site_dir: Path, explicit: bool, reporter: Reporter) -> None:
    if not site_dir.exists():
        if explicit:
            reporter.fail(f"site: requested --site-dir does not exist: {reporter.path(site_dir)}")
        else:
            reporter.info("site: no site/ directory found; packaged-site checks skipped")
        return
    if not site_dir.is_dir():
        reporter.fail(f"site: path is not a directory: {reporter.path(site_dir)}")
        return

    reporter.info(f"site: verifying packaged bundle at {reporter.path(site_dir)}")
    site_index = site_dir / "index.html"
    if not site_index.is_file():
        reporter.fail(f"site: missing {reporter.path(site_index)}")
    else:
        root_index = root / "index.html"
        if root_index.is_file():
            compare_file(root_index, site_index, reporter)
    check_html(site_dir, "site", reporter)

    site_src = site_dir / "src"
    if not site_src.is_dir():
        reporter.fail(f"site: missing {reporter.path(site_src)}")
    else:
        mirrored = mirror_check(root / "src", site_src, {".js", ".css"}, reporter)
        if mirrored == 0:
            reporter.info("site: source src/ contained no .js/.css files to mirror")
        site_modules = check_module_tree(site_src, site_dir, "site/src", reporter)
        check_glsl(site_modules, "site/src", reporter)
        for css_path in sorted(site_src.rglob("*.css")):
            check_css(css_path, site_dir, reporter.path(css_path), reporter)
        if not (site_src / "styles.css").is_file():
            reporter.fail(f"site: missing {reporter.path(site_src / 'styles.css')}")

    site_assets = site_dir / "assets"
    if not site_assets.is_dir():
        reporter.fail(f"site: missing {reporter.path(site_assets)}")
    else:
        asset_count = mirror_check(root / "assets", site_assets, None, reporter)
        packaged_assets = sum(1 for path in site_assets.rglob("*") if path.is_file())
        reporter.info(
            f"site/assets: {packaged_assets} packaged files "
            f"({asset_count} source files required)"
        )

    bundle_files = [path for path in site_dir.rglob("*") if path.is_file()]
    total_bytes = 0
    for path in bundle_files:
        try:
            total_bytes += path.stat().st_size
        except OSError as exc:
            reporter.fail(f"site: cannot stat {reporter.path(path)} ({exc})")
    print(
        f"[INFO] Bundle size: {total_bytes:,} bytes "
        f"({total_bytes / 1024:.2f} KiB; {total_bytes / (1024 * 1024):.2f} MiB), "
        f"{len(bundle_files)} files"
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Verify JS syntax/modules, GLSL ES 3.00, HTML/CSS integrity, and an optional site/ bundle.",
        epilog="Exit status is 0 only when FAIL=0.",
    )
    parser.add_argument(
        "--site-dir",
        metavar="DIR",
        default=None,
        help="packaged site directory to verify (default: <project>/site; relative paths are project-relative)",
    )
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    root = Path(__file__).resolve().parents[1]
    reporter = Reporter(root)

    print("Peel the Potato — static pre-flight & delivery gate")
    print(f"Project: {root}")
    print()

    root_modules = check_module_tree(root / "src", root, "src", reporter)
    check_glsl(root_modules, "src", reporter)
    check_html(root, "project", reporter)
    check_css(root / "src" / "styles.css", root, "src/styles.css", reporter)

    explicit_site = args.site_dir is not None
    site_value = args.site_dir if explicit_site else "site"
    site_dir = Path(site_value)
    if not site_dir.is_absolute():
        site_dir = root / site_dir
    check_site(root, site_dir.resolve(), explicit_site, reporter)

    reporter.summary()
    return 0 if reporter.fails == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
