"""Paired comparison of numeric-precision variants against the 4-bit NF4 runs.

Writes analysis[_lap14]/precision.csv and appends nothing to compact.txt; the
paper builder reads the CSV. Usage: python precision.py --dataset rest16
"""
import argparse
import json
import os

import numpy as np
import pandas as pd

from analyze import DATASETS, HERE, ci, load, macro_f1, mcnemar, resample_idx

# variant -> (NF4 reference run, description)
VARIANTS = {
    "llama-3.2-3b-fp16": ("llama-3.2-3b", "fp16 weights and compute"),
    "gemma-2-2b-fp16": ("gemma-2-2b", "fp16 weights and compute"),
    "phi-3-mini-fp16": ("phi-3-mini", "fp16 weights and compute"),
    "gemma-3-4b-bf16": ("gemma-3-4b", "NF4 weights with bf16 compute (reference: fp32 compute)"),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", default="rest16", choices=DATASETS)
    args = ap.parse_args()
    prep_d, res_d, out_d = (os.path.join(HERE, d) for d in DATASETS[args.dataset])
    test = [json.loads(l) for l in open(os.path.join(prep_d, "test.jsonl"), encoding="utf-8")]
    ids = [t["id"] for t in test]
    gold = np.array([t["label"] for t in test])
    idx = resample_idx(gold, np.random.default_rng(42), False)
    rows = []
    for var, (base, desc) in VARIANTS.items():
        for cond in ("zero_shot", "rag_k3"):
            pv, pb = os.path.join(res_d, var, cond + ".jsonl"), os.path.join(res_d, base, cond + ".jsonl")
            if not (os.path.exists(pv) and os.path.exists(pb)):
                continue
            rv, rb = load(pv), load(pb)
            if not all(i in rv and i in rb for i in ids):
                continue
            a = np.array([rv[i]["pred"] for i in ids])
            b = np.array([rb[i]["pred"] for i in ids])
            ca, cb = a == gold, b == gold
            n01, n10, p = mcnemar(ca, cb)
            lo, hi = ci(ca[idx].mean(1) - cb[idx].mean(1))
            mv = json.load(open(os.path.join(res_d, var, "meta.json")))
            mb = json.load(open(os.path.join(res_d, base, "meta.json")))
            cv, cb_ = mv["conditions"][cond], mb["conditions"][cond]
            rows.append({"variant": var, "base": base, "desc": desc, "condition": cond,
                         "acc_var": ca.mean(), "acc_base": cb.mean(),
                         "f1_var": macro_f1(gold, a), "f1_base": macro_f1(gold, b),
                         "dacc": ca.mean() - cb.mean(), "dacc_lo": lo, "dacc_hi": hi,
                         "var_only": n01, "base_only": n10, "p": p,
                         "agree": float(np.mean(a == b)),
                         "foot_var": mv["model_memory_footprint_gb"], "foot_base": mb["model_memory_footprint_gb"],
                         "peak_var": cv["peak_gpu_memory_gb"], "peak_base": cb_["peak_gpu_memory_gb"],
                         "ms_var": cv["ms_per_instance"], "ms_base": cb_["ms_per_instance"],
                         "compute_var": mv.get("compute_dtype"), "compute_base": mb.get("compute_dtype")})
    pd.DataFrame(rows).to_csv(os.path.join(out_d, "precision.csv"), index=False)
    print(pd.DataFrame(rows)[["variant", "condition", "acc_var", "acc_base", "dacc", "p", "agree"]] if rows else "no variants")


if __name__ == "__main__":
    main()
