"""Check Preditto's Markdown conventions and HTTP operation coverage offline."""

import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = Path("AI_LEARN/archive")
MODULES = Path("AI_LEARN/modules")
API = Path("backend/docs")


def markdown(path):
    """Ignore fenced examples while preserving diagnostic line numbers."""
    fence = ""
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if fence:
            if line.strip().startswith(fence) and not line.strip().strip(fence[0]):
                fence = ""
        elif match := re.match(r"^ {0,3}(`{3,}|~{3,})", line):
            fence = match[1]
        else:
            yield number, line


def anchors(lines):
    result = set()
    for _, line in lines:
        result.update(re.findall(r'<a (?:id|name)="([^"]+)"', line))
        if re.match(r"^#{1,6} ", line):
            title = re.sub(r"\[([^]]+)\]\([^)]+\)", r"\1", line.lstrip("# ").strip())
            slug = re.sub(r"[^\w -]", "", title.lower()).replace(" ", "-")
            key, n = slug, 0
            while key in result:
                n += 1
                key = f"{slug}-{n}"
            result.add(key)
    return result


def operations():
    # Only paths are plain JSON. The surrounding Go template has dynamic fields.
    spec = (ROOT / API / "swagger/docs.go").read_text(encoding="utf-8")
    paths, _ = json.JSONDecoder().raw_decode(spec.split('"paths":', 1)[1].lstrip())
    verbs = {"get", "post", "put", "patch", "delete", "options", "head"}
    return {(verb.upper(), path) for path, item in paths.items()
            if path.startswith("/api/") for verb in item if verb in verbs}


def main():
    files = subprocess.check_output(
        ["git", "ls-files", "-co", "--exclude-standard", "-z", "--", "*.md"], cwd=ROOT
    ).decode("utf-8").split("\0")
    docs, errors = {}, []
    for name in sorted(set(files) - {""}):
        path = Path(name)
        if not (ROOT / path).is_file():  # Local deletions can still be in the index.
            continue
        try:
            docs[path] = list(markdown(ROOT / path))
        except UnicodeDecodeError as exc:
            errors.append(f"{path}: invalid UTF-8 at byte {exc.start}")

    ids = {p: anchors(lines) for p, lines in docs.items()}
    indexed, documented = set(), set()
    link_count = 0
    for path, lines in docs.items():
        if ARCHIVE in path.parents:
            continue  # Past command records can mention retired files.
        for number, line in lines:
            if path.parent == API and path.name not in {"responses.md", "swagger.md"}:
                # Count declarations, not references to other endpoints in prose.
                entry = re.sub(r"^#{1,6}\s+", "", line)
                if match := re.match(r"(?:`|\|\s*)([A-Z]+)\s+(?:\|\s*`)?(/api/[^`\s|]+)`", entry):
                    documented.add(match.groups())
            text = re.sub(r"`[^`]*`", "", line)
            for dest in re.findall(r"\]\(([^)\s]+)\)", text):
                url = urlsplit(dest)
                if url.scheme or url.netloc:
                    continue
                link_count += 1
                where = f"{path}:{number}"
                target = ROOT / path.parent / unquote(url.path) if url.path else ROOT / path
                try:
                    relative = target.resolve().relative_to(ROOT)
                except ValueError:
                    errors.append(f"{where}: link outside project: {dest}")
                    continue
                if not target.exists():
                    errors.append(f"{where}: missing target: {dest}")
                elif url.fragment and unquote(url.fragment) not in ids.get(relative, set()):
                    errors.append(f"{where}: unknown anchor: {dest}")
                if path == MODULES / "index.md" and line.startswith("|"):
                    # Only the Owner column registers a module. Related links do not.
                    cells = text.split("|")
                    if len(cells) >= 4 and f"]({dest})" in cells[2]:
                        indexed.add(relative)

    modules = {p for p in docs if MODULES in p.parents and p != MODULES / "index.md"}
    for path in sorted(modules - indexed):
        errors.append(f"{path}: missing from {MODULES}/index.md")
    expected = operations()
    for method, route in sorted(expected - documented):
        errors.append(f"Missing endpoint contract: {method} {route}")
    for method, route in sorted(documented - expected):
        errors.append(f"Missing from Swagger: {method} {route}")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"OK: {len(docs)} UTF-8 files, {link_count} active local links, "
          f"{len(modules)} modules, {len(expected)} API operations.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
