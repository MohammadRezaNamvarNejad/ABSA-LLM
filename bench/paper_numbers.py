"""Compact dump of the numbers the paper needs (run in Colab after analyze.py).

Also scores the partial Gemini zero-shot run (gemini_zero_shot.jsonl next to
this script) against every open model on the same subset of test items.
"""
import json
import os
import sys

import numpy as np
import pandas as pd
from sklearn.metrics import f1_score

BENCH = sys.argv[1] if len(sys.argv) > 1 else "."
A = os.path.join(BENCH, "analysis")
LABELS = ["positive", "negative", "neutral"]

s = pd.read_csv(os.path.join(A, "summary.csv"))
cols = ["model", "condition", "accuracy", "acc_lo", "acc_hi", "macro_f1", "f1_lo", "f1_hi",
        "F1_positive", "F1_negative", "F1_neutral", "invalid_rate", "mean_prompt_tokens",
        "ms_per_instance", "gen_tok_per_s", "peak_gpu_gb", "model_footprint_gb"]
print("#S")
for r in s[cols].itertuples(index=False):
    print(";".join([r[0], r[1]] + [f"{v:.4g}" if isinstance(v, float) else str(v) for v in r[2:]]))
t = pd.read_csv(os.path.join(A, "tests.csv"))
print("#T")
for r in t.itertuples(index=False):
    print(f"{r.model};{r.a};{r.b};{r.delta_acc:.4f};{r.delta_f1:.4f};{r.a_only_correct};{r.b_only_correct};{r.p:.2g};{r.p_holm:.2g}")
b = pd.read_csv(os.path.join(A, "baselines.csv"))
print("#B")
for r in b.itertuples(index=False):
    print(f"{r.baseline};{r.accuracy:.4f};{r.acc_ci};{r.macro_f1:.4f};{r.f1_ci}")

gpath = os.path.join(BENCH, "gemini_zero_shot.jsonl")
if os.path.exists(gpath):
    g = {}
    for l in open(gpath):
        r = json.loads(l)
        g[r["id"]] = r
    ids = list(g)
    print(f"#G n={len(ids)}")
    gold = np.array([g[i]["gold"] for i in ids])
    gp = np.array([g[i]["pred"] for i in ids])
    print(f"gemini;{np.mean(gp == gold):.4f};{f1_score(gold, gp, labels=LABELS, average='macro', zero_division=0):.4f};"
          f"{np.mean([g[i]['latency_s'] for i in ids])*1e3:.0f}")
    for m in sorted(os.listdir(os.path.join(BENCH, "results"))):
        for c in ("zero_shot", "rag_k3"):
            p = os.path.join(BENCH, "results", m, f"{c}.jsonl")
            if not os.path.exists(p) or m.startswith("gemini"):
                continue
            rows = {json.loads(l)["id"]: json.loads(l)["pred"] for l in open(p)}
            if not all(i in rows for i in ids):
                continue
            mp = np.array([rows[i] for i in ids])
            print(f"{m}|{c};{np.mean(mp == gold):.4f};"
                  f"{f1_score(gold, mp, labels=LABELS, average='macro', zero_division=0):.4f}")
