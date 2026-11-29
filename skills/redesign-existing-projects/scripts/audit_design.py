#!/usr/bin/env python3
"""Quick design audit for an existing web project.

Scans a codebase for the generic / "AI-default" patterns listed in SKILL.md
and prints findings grouped by category. It only finds *leads*: every hit
still needs a human (or Claude) look before being changed.

Usage:
    python scripts/audit_design.py <project-path>
    python scripts/audit_design.py <project-path> --json
    python scripts/audit_design.py <project-path> --max-per-rule 5

Standard library only. Always exits 0 so it never blocks a workflow.
"""

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

SKIP_DIRS = {
    "node_modules", ".git", "dist", "build", ".next", ".nuxt", ".svelte-kit",
    ".output", "out", "coverage", "vendor", "__pycache__", ".venv", "venv",
    ".turbo", ".cache", ".vercel",
}
STYLE_EXT = {".css", ".scss", ".sass", ".less"}
MARKUP_EXT = {".html", ".htm", ".jsx", ".tsx", ".vue", ".svelte", ".astro", ".php", ".erb", ".hbs"}
SCRIPT_EXT = {".js", ".ts", ".mjs"}
ALL_EXT = STYLE_EXT | MARKUP_EXT | SCRIPT_EXT
MAX_FILE_BYTES = 800_000

MARKUP_SCRIPT = MARKUP_EXT | SCRIPT_EXT
EVERYTHING = ALL_EXT

SEVERITY_ORDER = {"high": 0, "medium": 1, "low": 2}

# (id, category, severity, regex, extensions, message)
RULES = [
    # ---- Typography ----
    ("font-inter-only", "Typography", "medium",
     r"font-family\s*:\s*['\"]?Inter\b[^;}]*[;}]", EVERYTHING,
     "Inter used as the font. Swap for Geist, Outfit, Cabinet Grotesk or Satoshi."),
    ("font-weights-binary", "Typography", "low",
     r"font-weight\s*:\s*(?:400|normal)\b", STYLE_EXT,
     "Check hierarchy: use 500/600 as well, not only 400 and 700."),
    # ---- Color and surfaces ----
    ("pure-black-bg", "Color", "medium",
     r"background(?:-color)?\s*:\s*(?:#0{3}(?:0{3})?\b|black\b|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\))", STYLE_EXT | MARKUP_EXT,
     "Pure #000 background. Use off-black (#0a0a0a, #121212) or a tinted dark."),
    ("tailwind-bg-black", "Color", "medium",
     r"\bbg-black\b(?!/)", MARKUP_SCRIPT,
     "bg-black is pure #000. Try a tinted near-black."),
    ("ai-gradient", "Color", "high",
     r"(?:from|via|to)-(?:purple|violet|indigo|fuchsia)-\d{2,3}|linear-gradient\([^)]*(?:#(?:6366f1|8b5cf6|a855f7|7c3aed|4f46e5|9333ea)|purple|violet|indigo)",
     EVERYTHING,
     "Purple/blue 'AI gradient'. Use a neutral base plus one considered accent."),
    ("pure-black-shadow", "Color", "low",
     r"box-shadow\s*:[^;}]*rgba?\(\s*0\s*,\s*0\s*,\s*0", STYLE_EXT | MARKUP_EXT,
     "Pure-black shadow. Tint the shadow toward the background hue."),
    # ---- Layout ----
    ("height-100vh", "Layout", "high",
     r"(?<![-\w])height\s*:\s*100vh|\bh-screen\b|\bh-\[100vh\]", EVERYTHING,
     "100vh jumps on mobile Safari. Use min-height: 100dvh (min-h-dvh)."),
    ("three-equal-cols", "Layout", "medium",
     r"grid-cols-3\b|repeat\(\s*3\s*,\s*1fr\s*\)", EVERYTHING,
     "Three equal columns is the most generic feature row. Try zig-zag or asymmetric grid."),
    # ---- Interactivity ----
    ("dead-link", "Interactivity", "high",
     r"href\s*=\s*[\"']#[\"']", MARKUP_EXT,
     "Dead link (href='#'). Link somewhere real or disable visually."),
    ("window-alert", "Interactivity", "medium",
     r"\balert\s*\(", MARKUP_SCRIPT,
     "alert() used. Show an inline message instead."),
    ("transition-none", "Interactivity", "medium",
     r"transition\s*:\s*none", STYLE_EXT | MARKUP_EXT,
     "Transitions disabled. Use 200-300ms transitions on interactive elements."),
    ("outline-removed", "Interactivity", "high",
     r"outline\s*:\s*(?:none|0)\b|\bfocus:outline-none\b", EVERYTHING,
     "Focus outline removed. Make sure a visible focus ring replaces it."),
    ("animate-layout-props", "Interactivity", "medium",
     r"transition\s*:[^;}]*\b(?:width|height|top|left)\b", STYLE_EXT | MARKUP_EXT,
     "Transitioning layout properties. Animate transform and opacity instead."),
    # ---- Content ----
    ("lorem-ipsum", "Content", "high",
     r"lorem ipsum|dolor sit amet", MARKUP_SCRIPT,
     "Lorem Ipsum found. Write real draft copy."),
    ("generic-names", "Content", "medium",
     r"\b(?:John Doe|Jane Doe|Jane Smith|John Smith)\b", MARKUP_SCRIPT,
     "Generic placeholder name. Use realistic, diverse names."),
    ("placeholder-brands", "Content", "low",
     r"\b(?:Acme(?: Corp| Inc)?|SmartFlow|Nexus)\b", MARKUP_SCRIPT,
     "Placeholder company name. Invent a believable brand."),
    ("ai-cliches", "Content", "medium",
     r"\b(?:Elevate|Seamless(?:ly)?|Unleash|Next-Gen|Game-changer|Delve|Tapestry)\b|in the world of",
     MARKUP_EXT | {".js", ".ts"},
     "AI copywriting cliche. Write plain, specific language."),
    ("oops-message", "Content", "low",
     r"\bOops\b", MARKUP_SCRIPT,
     "'Oops!' error copy. Be direct: 'Connection failed. Please try again.'"),
    ("success-exclamation", "Content", "low",
     r"(?:Success|Thank you|Thanks|Welcome|Saved|Done|Congratulations)[^<>\n\"'`]{0,40}!", MARKUP_SCRIPT,
     "Exclamation mark in a success message. Be confident, not loud."),
    ("round-fake-numbers", "Content", "low",
     r"\b99\.99\s?%|\$100\.00\b|\b1234567890\b|\(?123\)?[-. ]456[-. ]7890", MARKUP_SCRIPT,
     "Suspiciously round placeholder number. Use organic data (47.2%, $99.00)."),
    # ---- Iconography ----
    ("lucide-feather", "Iconography", "low",
     r"lucide|feather-icons|react-feather", MARKUP_SCRIPT,
     "Lucide/Feather are the default AI icon sets. Consider Phosphor or Heroicons."),
    # ---- Code quality ----
    ("img-no-alt", "Code quality", "high",
     r"<img\b(?![^>]*\balt\s*=)[^>]*>", MARKUP_EXT,
     "<img> without alt text."),
    ("img-empty-alt", "Code quality", "low",
     r"<img\b[^>]*\balt\s*=\s*(?:\"\"|''|\"image\"|'image')", MARKUP_EXT,
     "Empty or generic alt text. Check if the image is meaningful."),
    ("huge-z-index", "Code quality", "medium",
     r"z-index\s*:\s*(?:\d{4,}|[2-9]\d{2})\b|\bz-\[\d{3,}\]", EVERYTHING,
     "Arbitrary large z-index. Define a z-index scale."),
    ("inline-style", "Code quality", "low",
     r"<[a-zA-Z][^>]*\sstyle\s*=\s*[\"{]", MARKUP_EXT,
     "Inline style. Move to the project's styling system."),
]


def line_of(text, pos):
    return text.count("\n", 0, pos) + 1


def snippet(text, m):
    start = text.rfind("\n", 0, m.start()) + 1
    end = text.find("\n", m.end())
    end = len(text) if end == -1 else end
    return text[start:end].strip()[:140]


def collect_files(root: Path):
    for p in root.rglob("*"):
        if not p.is_file() or p.suffix.lower() not in ALL_EXT:
            continue
        if any(part in SKIP_DIRS for part in p.relative_to(root).parts):
            continue
        if p.name.endswith((".min.js", ".min.css")):
            continue
        try:
            if p.stat().st_size > MAX_FILE_BYTES:
                continue
        except OSError:
            continue
        yield p


def detect_stack(root: Path):
    info = {"frameworks": [], "tailwind": None, "styling": [], "icons": []}
    pkg = root / "package.json"
    if pkg.exists():
        try:
            data = json.loads(pkg.read_text(encoding="utf-8"))
        except Exception:
            data = {}
        deps = {**data.get("dependencies", {}), **data.get("devDependencies", {})}
        for name in ("next", "react", "vue", "nuxt", "svelte", "@sveltejs/kit", "astro", "vite"):
            if name in deps:
                info["frameworks"].append(f"{name}@{deps[name]}")
        if "tailwindcss" in deps:
            ver = deps["tailwindcss"]
            major = re.search(r"\d+", ver)
            info["tailwind"] = f"{ver} (v{major.group(0)})" if major else ver
        for name in ("lucide-react", "lucide", "feather-icons", "react-feather"):
            if name in deps:
                info["icons"].append(name)
        for name in ("styled-components", "@emotion/react", "sass", "framer-motion", "motion", "gsap"):
            if name in deps:
                info["styling"].append(name)
    else:
        info["frameworks"].append("no package.json (likely plain HTML/CSS)")
    return info


def project_checks(root: Path, files, texts):
    """Things that are missing somewhere in the project (absence checks)."""
    blob = "\n".join(texts.values())
    low = blob.lower()
    out = []

    def add(cat, sev, msg):
        out.append({"category": cat, "severity": sev, "message": msg})

    has_font = re.search(r"font-family|@font-face|fonts\.googleapis|next/font|fontsource|font-sans|fontFamily", blob)
    if not has_font:
        add("Typography", "high", "No custom font found. Browser default fonts are in use.")
    if "text-wrap" not in low and "text-balance" not in low and "text-pretty" not in low:
        add("Typography", "low", "No text-wrap: balance/pretty found. Orphaned words likely.")
    if "tabular-nums" not in low and "font-mono" not in low and "monospace" not in low:
        add("Typography", "low", "No tabular-nums or monospace found. Check data-heavy numbers.")
    if not re.search(r"max-width|max-w-|\bcontainer\b", blob):
        add("Layout", "medium", "No max-width container found. Content may stretch edge to edge.")
    if not re.search(r":hover|hover:", blob):
        add("Interactivity", "high", "No hover states found anywhere.")
    if not re.search(r":active|active:", blob):
        add("Interactivity", "medium", "No :active / pressed feedback found.")
    if not re.search(r":focus-visible|focus-visible:|:focus\b|focus:ring|focus:", blob):
        add("Interactivity", "high", "No focus styles found. Keyboard users get no indicator.")
    if not re.search(r"scroll-behavior|scroll-smooth", blob):
        add("Interactivity", "low", "No smooth scrolling for anchor links.")
    if not re.search(r"skeleton|shimmer|animate-pulse", low):
        add("Interactivity", "low", "No skeleton/loading state found.")
    if not re.search(r"empty[-_ ]?state|no results|nothing here|get started", low):
        add("Interactivity", "low", "No empty state found.")
    if not re.search(r"aria-current|\.active\b|is-active|isactive|usepathname|router-link-active|nav-link.*active", low):
        add("Interactivity", "low", "No active-page styling found in navigation.")
    # Semantic HTML
    divs = len(re.findall(r"<div\b", blob))
    sem = len(re.findall(r"<(?:nav|main|article|section|aside|header|footer)\b", blob))
    if divs >= 15 and sem == 0:
        add("Code quality", "high", f"Div soup: {divs} <div> and zero semantic tags (nav/main/section/article/aside).")
    elif divs >= 30 and sem * 8 < divs:
        add("Code quality", "medium", f"Mostly <div>s ({divs}) versus semantic tags ({sem}).")
    elif divs and "<main" not in low and sem and re.search(r"<html|<body", low):
        add("Code quality", "low", "No <main> landmark found.")
    # Meta + favicon
    has_markup_head = re.search(r"<head|<html|metadata|<Head", blob)
    if has_markup_head:
        if not re.search(r"<title|title\s*:", blob):
            add("Code quality", "high", "No <title> found.")
        if not re.search(r"name=[\"']description|description\s*:", blob):
            add("Code quality", "medium", "No meta description found.")
        if not re.search(r"og:image|openGraph", blob):
            add("Code quality", "medium", "No og:image / Open Graph tags found.")
        has_icon_file = any((root / d / n).exists()
                            for d in ("", "public", "static", "app", "src/app")
                            for n in ("favicon.ico", "favicon.svg", "favicon.png", "icon.png", "icon.svg"))
        if not has_icon_file and not re.search(r"rel=[\"'](?:shortcut )?icon", blob):
            add("Iconography", "medium", "No favicon found.")
        if not re.search(r"name=[\"']viewport", blob) and "<meta" in low:
            add("Code quality", "high", "No viewport meta tag found.")
    # Strategic omissions
    if not re.search(r"skip[- ]to|skip-link|skiplink|sr-only.*skip", low):
        add("Strategic omissions", "medium", "No 'skip to content' link.")
    if not re.search(r"privacy|terms", low):
        add("Strategic omissions", "medium", "No privacy policy / terms links found.")
    names = " ".join(p.name.lower() for p in files)
    if not re.search(r"404|not-found|notfound", names) and not re.search(r"404|not found", low):
        add("Strategic omissions", "low", "No custom 404 page found.")
    if "<form" in low or "<input" in low:
        if not re.search(r"required|pattern=|validate|zod|yup|aria-invalid|error", blob):
            add("Strategic omissions", "medium", "Forms found but no validation or error handling detected.")
    return out


def run(root: Path, max_per_rule: int):
    files = list(collect_files(root))
    texts = {}
    for p in files:
        try:
            texts[p] = p.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue

    hits = defaultdict(list)
    counts = defaultdict(int)
    for rule_id, cat, sev, pattern, exts, msg in RULES:
        rx = re.compile(pattern, re.IGNORECASE if rule_id in ("lorem-ipsum", "ai-cliches", "oops-message", "lucide-feather", "font-inter-only") else 0)
        for p, text in texts.items():
            if p.suffix.lower() not in exts:
                continue
            seen_lines = set()
            for m in rx.finditer(text):
                ln = line_of(text, m.start())
                if ln in seen_lines:
                    continue
                seen_lines.add(ln)
                counts[rule_id] += 1
                if len(hits[rule_id]) < max_per_rule:
                    hits[rule_id].append({
                        "file": str(p.relative_to(root)),
                        "line": ln,
                        "code": snippet(text, m),
                    })

    findings = []
    for rule_id, cat, sev, _, _, msg in RULES:
        if counts[rule_id]:
            findings.append({
                "rule": rule_id, "category": cat, "severity": sev, "message": msg,
                "total": counts[rule_id], "examples": hits[rule_id],
            })
    if report_icons := detect_stack(root)["icons"]:
        findings.append({
            "rule": "icon-dependency", "category": "Iconography", "severity": "low",
            "message": f"Default AI icon set in dependencies ({', '.join(report_icons)}). Consider Phosphor or Heroicons.",
            "total": 1, "examples": [],
        })
    for item in (project_checks(root, files, texts) if texts else []):
        item.update({"rule": "project-check", "total": 1, "examples": []})
        findings.append(item)

    findings.sort(key=lambda f: (SEVERITY_ORDER[f["severity"]], f["category"]))
    return {
        "root": str(root),
        "files_scanned": len(texts),
        "stack": detect_stack(root),
        "findings": findings,
    }


def print_report(report):
    s = report["stack"]
    print(f"Design audit: {report['root']}")
    print(f"Files scanned: {report['files_scanned']}")
    print(f"Frameworks: {', '.join(s['frameworks']) or 'none detected'}")
    print(f"Tailwind: {s['tailwind'] or 'not used'}")
    if s["styling"]:
        print(f"Other libs: {', '.join(s['styling'])}")
    print()
    if report["files_scanned"] == 0:
        print("No HTML/CSS/JS/TS/framework files found. Check the path.")
        return
    if not report["findings"]:
        print("No findings. (Still read the code: this script only checks mechanical patterns.)")
        return
    by_cat = defaultdict(list)
    for f in report["findings"]:
        by_cat[f["category"]].append(f)
    tally = defaultdict(int)
    for f in report["findings"]:
        tally[f["severity"]] += 1
    print(f"Findings: {tally['high']} high, {tally['medium']} medium, {tally['low']} low\n")
    for cat in by_cat:
        print(f"## {cat}")
        for f in by_cat[cat]:
            count = f" ({f['total']}x)" if f["rule"] != "project-check" else ""
            print(f"- [{f['severity'].upper()}] {f['message']}{count}")
            for ex in f["examples"]:
                print(f"    {ex['file']}:{ex['line']}  {ex['code']}")
        print()
    print("Note: hits are leads, not verdicts. Verify each one in context before changing it.")


def main():
    ap = argparse.ArgumentParser(description="Audit a web project for generic design patterns.")
    ap.add_argument("path", help="Project root directory")
    ap.add_argument("--json", action="store_true", help="Print JSON instead of text")
    ap.add_argument("--max-per-rule", type=int, default=3, help="Max example lines shown per rule (default 3)")
    args = ap.parse_args()

    root = Path(args.path).resolve()
    if not root.is_dir():
        print(f"Not a directory: {root}", file=sys.stderr)
        return 0
    report = run(root, args.max_per_rule)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print_report(report)
    return 0


if __name__ == "__main__":
    sys.exit(main())