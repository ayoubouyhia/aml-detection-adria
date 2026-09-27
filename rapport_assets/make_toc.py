import json, re, subprocess, sys
pdf = sys.argv[1]
entries = json.load(open("toc_entries.json", encoding="utf-8"))
out = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True).stdout
pages = out.split("\f")
if not pages[-1].strip(): pages = pages[:-1]
lines_by_page, label = [], []
for pg in pages:
    ls = [re.sub(r"\s+", " ", l.strip()) for l in pg.split("\n") if l.strip()]
    lines_by_page.append(ls)
    label.append(ls[-1] if ls and re.fullmatch(r"[ivxlc]+|\d+", ls[-1]) else None)
isroman = lambda x: x is not None and re.fullmatch(r"[ivxlc]+", x)
isarab = lambda x: x is not None and re.fullmatch(r"\d+", x)
body_idx = [i for i, l in enumerate(label) if isarab(l)]
front_idx = [i for i, l in enumerate(label) if isroman(l)]

def first_line_eq(text, idxs):
    for i in idxs:
        if text in lines_by_page[i]: return i
    return None
res = [None] * len(entries)
chap_start = {}
for k, e in enumerate(entries):
    if e["kind"] == "front":
        i = first_line_eq(e["title"], front_idx)
    elif e["kind"] == "intro":
        i = first_line_eq("Introduction Générale", body_idx)
    elif e["kind"] == "chapter":
        i = next((i for i in body_idx if f"CHAPITRE {e['chap']}" in lines_by_page[i]), None)
        chap_start[e["chap"]] = i
    else:
        i = None
    res[k] = i
starts = sorted(v for v in chap_start.values() if v is not None)
def chap_range(c):
    s = chap_start[c]; nxt = [v for v in starts if v > s]
    conc = first_line_eq("Conclusion Générale et Perspectives", body_idx)
    return s, (nxt[0] if nxt else (conc if conc else len(pages)))
for k, e in enumerate(entries):
    if e["kind"] == "chapIntro": res[k] = chap_start[e["chap"]]
    elif e["kind"] == "chapConcl":
        s, t = chap_range(e["chap"])
        cand = [i for i in body_idx if s <= i < t and "Conclusion" in lines_by_page[i]]
        res[k] = cand[-1] if cand else None
    elif e["kind"] == "num":
        pref = e["num"] + " "; head = re.sub(r"\s+", " ", e["text"])[:14]
        s = chap_start.get(e["chap"], 0) if e["chap"] != "A" else (first_line_eq("Annexes", body_idx) or 0)
        res[k] = next((i for i in body_idx if i >= (s or 0) and any(l.startswith(pref) and head in l for l in lines_by_page[i])), None)
    elif e["kind"] in ("conclGen", "refs", "annexes"):
        res[k] = first_line_eq(e["title"], body_idx)
missing = [entries[k]["title"] for k, v in enumerate(res) if v is None]
json.dump([label[v] if v is not None else "?" for v in res], open("toc_pages.json", "w", encoding="utf-8"))
print("entrees:", len(entries), "| introuvables:", missing)
