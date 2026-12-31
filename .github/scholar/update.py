"""Refresh citation figures from one public author page. Never request a search result."""
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import parse_qs, urlsplit

from lxml import html

HERE = Path(__file__).resolve().parent
PAPERS = json.loads((HERE / "papers.json").read_text(encoding="utf-8"))
OUTPUT = HERE.parents[1] / "scholar-counts.js"
USER = "dgh8XS4AAAAJ"
PROFILE = f"https://scholar.google.com/citations?user={USER}&hl=en"
IST = timezone(timedelta(hours=5, minutes=30))
PREFIX = "window.scholarCounts = "
CLUSTERS = re.compile(r"[0-9]{1,22}(?:,[0-9]{1,22}){0,19}")

def require(condition, reason):
    if not condition:
        raise ValueError(reason)

def read_public(url):
    # No cookies, sign-in, redirects, retries or alternate hosts.
    data = subprocess.check_output([
        "curl", "--disable", "--fail", "--silent", "--show-error", "--proto", "=https",
        "--user-agent", "NaveenAcademicProfile/1.0 (+https://naveenkumar-dse.github.io/)",
        "--max-time", "30", "--max-filesize", "2000000", url
    ], timeout=35)
    require(0 < len(data) <= 2000000, "Invalid response size")
    return data

def permitted(robots):
    # Evaluate only this fixed URL. Require an explicit allow rule.
    target = PROFILE.removeprefix("https://scholar.google.com")
    agents, matches, in_rules = [], [], False
    for line in robots.splitlines():
        field, _, value = line.partition("#")[0].partition(":")
        field, value = field.strip().lower(), value.strip()
        if field == "user-agent":
            if in_rules:
                agents, in_rules = [], False
            agents.append(value.lower())
        elif field in ("allow", "disallow"):
            in_rules = True
            if not value:
                continue
            pattern = re.escape(value.removesuffix("$")).replace(r"\*", ".*")
            if not re.match(pattern + ("$" if value.endswith("$") else ""), target):
                continue
            for agent in agents:
                if agent in ("*", "naveenacademicprofile"):
                    matches.append((agent != "*", len(value.replace("*", "")), field == "allow"))
    return bool(matches and max(matches)[2])

def plain(value):
    return re.sub("[^a-z0-9]", "", value.casefold())

def integer(value):
    require(re.fullmatch(r"(?:[0-9]{1,9}|[0-9]{1,3}(?:,[0-9]{3}){1,2})", value),
            "Invalid citation count")
    return int(value.replace(",", ""))

def parse_profile(source):
    doc = html.fromstring(source, parser=html.HTMLParser(encoding="utf-8", no_network=True))
    name = doc.get_element_by_id("gsc_prf_in").text_content().strip()
    bio = doc.get_element_by_id("gsc_prf_i").text_content().lower()
    require(name == "Naveen Kumar" and "delhi school of economics" in bio and
            "verified email at econdse.org" in bio, "Unexpected Scholar profile")
    totals = doc.xpath('//table[@id="gsc_rsb_st"]/tbody/tr[1]/td')
    require(len(totals) >= 2 and totals[0].text_content().strip() == "Citations", "Missing total")
    total = integer(totals[1].text_content().strip())
    rows = {}
    for tr in doc.xpath('//tr[@class="gsc_a_tr"]'):
        anchor, = tr.xpath('.//a[@class="gsc_a_at"]')
        args = parse_qs(urlsplit(anchor.get("href")).query)
        item, = args["citation_for_view"]
        owner, _, key = item.partition(":")
        require(owner == USER and args.get("user") == [USER], "Unexpected author identifier")
        if key not in PAPERS:
            continue
        require(key not in rows, "Ambiguous Scholar entry")
        target = PAPERS[key]
        allowed = {plain(target["title"]), plain(target.get("scholar_title", target["title"]))}
        authors = tr.xpath('.//div[@class="gs_gray"]')[0].text_content()
        require(plain(anchor.text_content()) in allowed and plain(authors) == plain(target["authors"]),
                "Paper title or author mismatch for " + key)
        cell, = tr.xpath('.//td[@class="gsc_a_c"]/a')
        value = cell.text_content().strip()
        if not value:
            require(not cell.get("href"), "Citation link without a count")
            rows[key] = None
            continue
        count = integer(value)
        location = urlsplit(cell.get("href", ""))
        require(location.scheme == "https" and location.netloc == "scholar.google.com" and
                location.path == "/scholar", "Unexpected citation target")
        cluster, = parse_qs(location.query)["cites"]
        require(CLUSTERS.fullmatch(cluster) and 0 < count <= total, "Invalid citation identifier or count")
        # Preserve combined Scholar records. Do not add their citations together.
        rows[key] = {"count": count, "cites": cluster}
    require(rows.keys() == PAPERS.keys(), "Incomplete public profile. Retaining the previous snapshot.")
    require(any(rows.values()), "No citation counts returned")
    return {key: rows[key] for key in PAPERS}

def save(rows, checked, path=OUTPUT):
    if path.exists():
        old = json.loads(path.read_text(encoding="utf-8").removeprefix(PREFIX).strip().removesuffix(";"))
        require(checked >= date.fromisoformat(old["date"]), "Older snapshot rejected")
        for key, row in old["papers"].items():
            require(not row or rows.get(key), "Previously reported count missing. Retaining the snapshot.")
    data = {"date": checked.isoformat(), "papers": rows}
    rendered = PREFIX + json.dumps(data, indent=2) + ";\n"
    temporary = path.with_suffix(".tmp")
    temporary.write_text(rendered, encoding="utf-8")
    temporary.replace(path)

def refresh():
    require(permitted(read_public("https://scholar.google.com/robots.txt").decode()),
            "Public author access is no longer explicitly allowed")
    rows = parse_profile(read_public(PROFILE))
    save(rows, datetime.now(IST).date())
    print(f"Matched {len(rows)} papers. Scholar displays counts for {sum(bool(x) for x in rows.values())}.")

if __name__ == "__main__":
    refresh()
