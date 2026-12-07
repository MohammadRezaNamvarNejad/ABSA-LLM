"""Regenerate the confirmatory table (Table 5 of the paper) from analysis*/tests.csv and verify the manuscript.

Usage:  py -3 table5.py [path/to/manuscript.docx]

1. Writes tables/table5_confirmatory.csv: one row per model x dataset x comparison with the full-precision
   values (Delta accuracy = first condition minus second, paired bootstrap CI, discordant counts,
   exact McNemar p, Holm p) and the cell text exactly as printed in the paper.
2. Re-checks every row: Delta = (a_only - b_only) / n, CI ordered and containing Delta.
3. If a .docx is given, reads Table 5 from it and compares every cell with the regenerated text.
Exit code 1 on any mismatch.
"""
import csv
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
DS = [("rest16", "analysis", "Restaurants", 601), ("lap14", "analysis_lap14", "Laptops", 638)]
MODELS = [("gemma-2-2b", "Gemma-2-2B"), ("llama-3.2-3b", "Llama-3.2-3B"), ("phi-3-mini", "Phi-3-mini"),
          ("gemma-3-4b", "Gemma-3-4B"), ("qwen2.5-7b", "Qwen2.5-7B"), ("mistral-7b", "Mistral-7B")]
COLS = [("rag_k3", "zero_shot", "H1"), ("rag_k3", "random_k3", "H2"), ("rag_k3", "random_len_k3", "H2"),
        ("rag_k3", "three_shot_fixed", "H2"), ("rag_k8", "rag_k1", "RQ3"), ("balanced_k3", "rag_k3", "H4"),
        ("tplB_rag_k3", "tplB_zero_shot", "H5")]
MINUS = "−"


def r1(v):  # value as printed: one decimal, rounded like the compact file the builder reads
    return float(f"{100 * v:.1f}")


def sgn(v):
    if round(v * 10) == 0:
        return "0.0"
    return ("+" if v > 0 else MINUS) + f"{abs(v):.1f}"


def pf(p):
    p = float(f"{p:.2g}")  # the builder reads p values written with two significant digits
    if p < 0.001:
        return "< 0.001"
    if p >= 0.995:
        return "1.00"
    return f"{p:.3f}" if p < 0.1 else f"{p:.2f}"


def pv(p):
    s = pf(p)
    return "p " + s if s.startswith("<") else "p = " + s


def docx_table5(path):
    W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    root = ET.fromstring(zipfile.ZipFile(path).read("word/document.xml"))
    bodyel = root.find(W + "body")
    found = False
    for el in bodyel:
        if el.tag == W + "p":
            txt = "".join(t.text or "" for t in el.iter(W + "t"))
            found = txt.startswith("Table 5 ")
        elif el.tag == W + "tbl" and found:
            rows = []
            for tr in el.findall(W + "tr"):
                rows.append(["\n".join("".join(t.text or "" for t in p.iter(W + "t")) for p in tc.findall(W + "p"))
                             for tc in tr.findall(W + "tc")])
            return rows
    return None


def main():
    os.makedirs(os.path.join(HERE, "tables"), exist_ok=True)
    out, bad, expected = [], [], {}
    for ds, d, dname, n in DS:
        T = {(r["model"], r["a"], r["b"]): r for r in csv.DictReader(open(os.path.join(HERE, d, "tests.csv"), encoding="utf-8"))
             if r["family"] == "confirmatory"}
        for m, mname in MODELS:
            for a, b, hyp in COLS:
                r = T[(m, a, b)]
                dlt, lo, hi = float(r["delta_acc"]), float(r["dacc_lo"]), float(r["dacc_hi"])
                ao, bo = int(r["a_only"]), int(r["b_only"])
                if abs((ao - bo) / n - dlt) > 1e-9 or not (lo <= dlt <= hi) or lo > hi:
                    bad.append(f"{ds} {m} {a}-{b}: inconsistent values")
                cell = f"{sgn(r1(dlt))}\n[{sgn(r1(lo))}, {sgn(r1(hi))}]\n{pv(float(r['p_holm']))}"
                expected[(dname, mname, a, b)] = cell
                out.append({"dataset": ds, "model": m, "hypothesis": hyp, "comparison": f"{a} - {b}",
                            "delta_acc_points": f"{100 * dlt:.4f}", "ci95_lo": f"{100 * lo:.4f}", "ci95_hi": f"{100 * hi:.4f}",
                            "a_only": ao, "b_only": bo, "n_items": n, "p_mcnemar": r["p"], "p_holm": r["p_holm"],
                            "significant_holm_0.05": int(float(r["p_holm"]) < 0.05), "cell_as_printed": cell.replace("\n", " | ")})
    with open(os.path.join(HERE, "tables", "table5_confirmatory.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(out[0]))
        w.writeheader()
        w.writerows(out)
    print(f"wrote tables/table5_confirmatory.csv ({len(out)} rows); consistency problems: {len(bad)}")

    if len(sys.argv) > 1:
        rows = docx_table5(sys.argv[1])
        if rows is None:
            bad.append("Table 5 not found in the manuscript")
        else:
            group, checked = None, 0
            for row in rows[1:]:
                if all(c.strip() == "" for c in row[1:]):
                    group = row[0].strip()
                    continue
                for (a, b, _), cell in zip(COLS, row[1:]):
                    exp = expected[(group, row[0].strip(), a, b)]
                    checked += 1
                    if cell.strip() != exp:
                        bad.append(f"{group} {row[0]} {a}-{b}: manuscript {cell!r} vs script {exp!r}")
            print(f"compared {checked} cells of Table 5 in {os.path.basename(sys.argv[1])}")
    for b_ in bad:
        print("MISMATCH", b_)
    print("OK" if not bad else f"{len(bad)} problem(s)")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
