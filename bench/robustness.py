"""Robustness analyses added in the third revision round.

Usage:  py -3 robustness.py            (both datasets)

1. Seed-pooled random baseline.  Retrieval (k = 3) is compared with the distribution of all
   five random seeds instead of seed 42 only: for every item the random correctness is the
   mean over seeds, Delta = acc(retrieval) - mean_s acc(random_s).  The 95% CI and the
   two-sided p value come from a two-level bootstrap that resamples test items and seeds.
   Each seed is also tested separately (exact McNemar, Holm over the five seeds).
2. Equivalence / bounded-effect analysis.  With a margin of DELTA accuracy points, fixed in
   this round before the tests were computed (not pre-registered), the 90% paired bootstrap CI
   of each primary difference is compared with (-DELTA, +DELTA): inside -> equivalent (TOST,
   alpha = 0.05); upper bound below +DELTA -> a gain of DELTA points or more is rejected.
3. Consistency check of the confirmatory table: the point estimate lies inside its CI, its sign
   matches the discordant counts, and the McNemar p agrees with the CI excluding zero.
4. Peak GPU memory per model over all conditions (NF4 runs and precision variants).

Writes analysis[_lap14]/robust.txt (fixed format read by paper/build.js).
"""
import json
import os

import numpy as np
from scipy.stats import binomtest

HERE = os.path.dirname(os.path.abspath(__file__))
DATASETS = {"rest16": ("prepared", "results", "analysis"),
            "lap14": ("prepared_lap14", "results_lap14", "analysis_lap14")}
MAIN = ["gemma-2-2b", "llama-3.2-3b", "phi-3-mini", "gemma-3-4b", "qwen2.5-7b", "mistral-7b"]
SEEDS = ["random_k3", "random_k3_s1", "random_k3_s2", "random_k3_s3", "random_k3_s4"]
B = 5000
DELTA = 2.0  # accuracy points
PRIMARY = [("rag_k3", "zero_shot"), ("rag_k3", "POOLED"), ("rag_k3", "random_len_k3"), ("rag_k3", "three_shot_fixed")]


def holm(ps):
    ps = np.asarray(ps, float)
    out, run = np.empty(len(ps)), 0.0
    for r, i in enumerate(np.argsort(ps)):
        run = max(run, (len(ps) - r) * ps[i])
        out[i] = min(1.0, run)
    return out


def correct(res_d, m, c, ids, gold):
    p = os.path.join(res_d, m, c + ".jsonl")
    if not os.path.exists(p):
        return None
    r = {}
    for line in open(p, encoding="utf-8"):
        o = json.loads(line)
        r[o["id"]] = o["pred"]
    if not all(i in r for i in ids):
        return None
    return np.array([r[i] for i in ids]) == gold


def main():
    lines_all = {}
    for ds, (prep, res, out) in DATASETS.items():
        prep_d, res_d, out_d = (os.path.join(HERE, d) for d in (prep, res, out))
        test = [json.loads(l) for l in open(os.path.join(prep_d, "test.jsonl"), encoding="utf-8")]
        ids = [t["id"] for t in test]
        gold = np.array([t["label"] for t in test])
        n = len(ids)
        rng = np.random.default_rng(42)
        idx = rng.integers(0, n, size=(B, n))
        L = [f"#DS {ds} B={B} delta={DELTA}"]

        L.append("#POOL model dpool lo hi p pholm seedmin seedmax nseedsig_pos nseedsig_neg")
        pool_rows, seed_rows = [], []
        for m in MAIN:
            cr = correct(res_d, m, "rag_k3", ids, gold)
            cs = [correct(res_d, m, s, ids, gold) for s in SEEDS]
            cs = [c for c in cs if c is not None]
            if cr is None or len(cs) < 2:
                continue
            Cs = np.stack(cs).astype(float)            # (S, n)
            d_obs = 100 * (cr.mean() - Cs.mean())
            sidx = rng.integers(0, len(cs), size=(B, len(cs)))
            boot = np.empty(B)
            for b in range(B):
                ii = idx[b]
                boot[b] = cr[ii].mean() - Cs[sidx[b]][:, ii].mean()
            boot *= 100
            lo, hi = np.percentile(boot, [2.5, 97.5])
            p = min(1.0, 2 * min(np.mean(boot <= 0), np.mean(boot >= 0)))
            ps, ds_ = [], []
            for c in cs:
                b_ = int(np.sum(cr & ~c)); c_ = int(np.sum(~cr & c))
                ps.append(binomtest(b_, b_ + c_, 0.5).pvalue if b_ + c_ else 1.0)
                ds_.append(100 * (cr.mean() - c.mean()))
            ph = holm(ps)
            npos = int(sum(1 for d, q in zip(ds_, ph) if q < 0.05 and d > 0))
            nneg = int(sum(1 for d, q in zip(ds_, ph) if q < 0.05 and d < 0))
            pool_rows.append([m, d_obs, lo, hi, p, min(ds_), max(ds_), npos, nneg])
            for s, d, q, qh in zip(SEEDS, ds_, ps, ph):
                seed_rows.append(f"{m} {s} {d:.2f} {q:.3g} {qh:.3g}")
        # Holm over the six models of a dataset (exploratory family "pooled random")
        for r, ph_ in zip(pool_rows, holm([r[4] for r in pool_rows])):
            L.append(f"{r[0]} {r[1]:.2f} {r[2]:.2f} {r[3]:.2f} {r[4]:.3g} {ph_:.3g} {r[5]:.2f} {r[6]:.2f} {r[7]} {r[8]}")
        L.append("#SEED model seed d p pholm")
        L += seed_rows

        # equivalence: 90% paired bootstrap CI vs +-DELTA
        L.append("#EQ model a b d lo90 hi90 lo95 hi95 equiv gain_excluded")
        for m in MAIN:
            cr = correct(res_d, m, "rag_k3", ids, gold)
            if cr is None:
                continue
            for a, b in PRIMARY:
                if b == "POOLED":
                    cs = [correct(res_d, m, s, ids, gold) for s in SEEDS]
                    cs = [c for c in cs if c is not None]
                    cb = np.stack(cs).astype(float).mean(0)
                else:
                    cb = correct(res_d, m, b, ids, gold)
                    if cb is None:
                        continue
                    cb = cb.astype(float)
                ca = cr.astype(float)
                diff = 100 * (ca[idx].mean(1) - cb[idx].mean(1))
                d = 100 * (ca.mean() - cb.mean())
                lo90, hi90 = np.percentile(diff, [5, 95])
                lo95, hi95 = np.percentile(diff, [2.5, 97.5])
                eq = int(lo90 > -DELTA and hi90 < DELTA)
                gx = int(hi90 < DELTA)
                L.append(f"{m} {a} {b} {d:.2f} {lo90:.2f} {hi90:.2f} {lo95:.2f} {hi95:.2f} {eq} {gx}")

        # consistency check of the confirmatory tests written by analyze.py
        import csv
        bad = []
        with open(os.path.join(out_d, "tests.csv"), encoding="utf-8") as f:
            for r in csv.DictReader(f):
                d, lo, hi = float(r["delta_acc"]), float(r["dacc_lo"]), float(r["dacc_hi"])
                a_only, b_only, p = int(r["a_only"]), int(r["b_only"]), float(r["p"])
                if not (lo - 1e-9 <= d <= hi + 1e-9):
                    bad.append(f"{r['model']} {r['a']}-{r['b']} d outside CI")
                if abs((a_only - b_only) / n - d) > 1e-9:
                    bad.append(f"{r['model']} {r['a']}-{r['b']} d != (a_only-b_only)/n")
                if lo > hi:
                    bad.append(f"{r['model']} {r['a']}-{r['b']} lo>hi")
                if p < 0.01 and lo <= 0 <= hi:
                    bad.append(f"{r['model']} {r['a']}-{r['b']} p<0.01 but CI spans 0")
        L.append(f"#CHECK nbad {len(bad)}")
        L += ["#BAD " + b for b in bad]

        # items whose three retrieved demonstrations all carry the gold label: retrieval vs zero-shot
        train = {}
        for l in open(os.path.join(prep_d, "train.jsonl"), encoding="utf-8"):
            o = json.loads(l); train[o["id"]] = o["label"]
        retr = json.load(open(os.path.join(prep_d, "retrieval.json")))
        agree3 = np.array([all(train[j] == g for j in retr[i]["cos"][:3]) for i, g in zip(ids, gold)])
        L.append("#AGREE3 model n acc_retr acc_zs a_only b_only p")
        for m in MAIN:
            cr, cz = correct(res_d, m, "rag_k3", ids, gold), correct(res_d, m, "zero_shot", ids, gold)
            if cr is None or cz is None:
                continue
            r_, z_ = cr[agree3], cz[agree3]
            b_, c_ = int(np.sum(r_ & ~z_)), int(np.sum(~r_ & z_))
            pv = binomtest(b_, b_ + c_, 0.5).pvalue if b_ + c_ else 1.0
            L.append(f"{m} {int(agree3.sum())} {100 * r_.mean():.2f} {100 * z_.mean():.2f} {b_} {c_} {pv:.3g}")

        # peak memory
        L.append("#MEM model maxpeak argmax")
        for m in sorted(os.listdir(res_d)):
            mp = os.path.join(res_d, m, "meta.json")
            if not os.path.exists(mp):
                continue
            meta = json.load(open(mp))
            pk = {c: v.get("peak_gpu_memory_gb") for c, v in meta.get("conditions", {}).items() if v.get("peak_gpu_memory_gb")}
            if pk:
                c = max(pk, key=pk.get)
                L.append(f"{m} {pk[c]:.2f} {c}")
        open(os.path.join(out_d, "robust.txt"), "w").write("\n".join(L))
        lines_all[ds] = L
        print("\n".join(L))


if __name__ == "__main__":
    main()
