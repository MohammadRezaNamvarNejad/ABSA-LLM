"""Direct tests of differences between effects (fourth revision round).

Usage:  py -3 interactions.py

H5 (template x retrieval interaction), per model and dataset:
    DiD = (Retrieval - Zero-shot | template B) - (Retrieval - Zero-shot | template A)
  computed per item on the same test items; 95% CI and two-sided p from a paired item bootstrap,
  Holm over the six models of a dataset.

RQ3 (does the effect of k = 8 vs. k = 1 differ between models / datasets?):
  * between models, per dataset: global permutation test of equal effects (per item, the vector of
    differences c8 - c1 over the six models is permuted across models; statistic = variance of the
    six mean effects), plus all 15 pairwise differences of effects with paired bootstrap CIs (Holm).
  * between datasets, per model: Delta_rest - Delta_lap with an independent bootstrap of each
    test set (Holm over the six models).

Writes analysis_interactions.txt (fixed format read by paper/build.js).
"""
import json
import os
from itertools import combinations

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DATASETS = {"rest16": ("prepared", "results"), "lap14": ("prepared_lap14", "results_lap14")}
MAIN = ["gemma-2-2b", "llama-3.2-3b", "phi-3-mini", "gemma-3-4b", "qwen2.5-7b", "mistral-7b"]
B = 5000
NPERM = 5000


def holm(ps):
    ps = np.asarray(ps, float)
    out, run = np.empty(len(ps)), 0.0
    for r, i in enumerate(np.argsort(ps)):
        run = max(run, (len(ps) - r) * ps[i])
        out[i] = min(1.0, run)
    return out


def boot_p(boot):
    return min(1.0, 2 * min(np.mean(boot <= 0), np.mean(boot >= 0)))


def load(ds):
    prep, res = (os.path.join(HERE, d) for d in DATASETS[ds])
    test = [json.loads(l) for l in open(os.path.join(prep, "test.jsonl"), encoding="utf-8")]
    ids = [t["id"] for t in test]
    gold = np.array([t["label"] for t in test])

    def corr(m, c):
        r = {}
        for line in open(os.path.join(res, m, c + ".jsonl"), encoding="utf-8"):
            o = json.loads(line)
            r[o["id"]] = o["pred"]
        return (np.array([r[i] for i in ids]) == gold).astype(float)
    return len(ids), corr


def main():
    rng = np.random.default_rng(7)
    L = [f"#INFO B={B} NPERM={NPERM}"]
    kd = {}  # per-item k8 - k1 differences, per dataset and model
    L.append("#H5 ds model effA effB did lo hi p pholm")
    for ds in DATASETS:
        n, corr = load(ds)
        idx = rng.integers(0, n, size=(B, n))
        rows = []
        for m in MAIN:
            dA = corr(m, "rag_k3") - corr(m, "zero_shot")
            dB = corr(m, "tplB_rag_k3") - corr(m, "tplB_zero_shot")
            did = dB - dA
            boot = 100 * did[idx].mean(1)
            lo, hi = np.percentile(boot, [2.5, 97.5])
            rows.append([m, 100 * dA.mean(), 100 * dB.mean(), 100 * did.mean(), lo, hi, boot_p(boot)])
            kd[(ds, m)] = corr(m, "rag_k8") - corr(m, "rag_k1")
        for r, ph in zip(rows, holm([r[6] for r in rows])):
            L.append(f"{ds} {r[0]} {r[1]:.2f} {r[2]:.2f} {r[3]:.2f} {r[4]:.2f} {r[5]:.2f} {r[6]:.3g} {ph:.3g}")

    L.append("#KGLOBAL ds effects_min effects_max var p_perm")
    glob, pairs = [], []
    for ds in DATASETS:
        D = np.stack([kd[(ds, m)] for m in MAIN], 1)          # (n, 6)
        n = D.shape[0]
        stat = np.var(D.mean(0))
        cnt = 0
        for _ in range(NPERM):
            P = rng.permuted(D, axis=1)
            cnt += np.var(P.mean(0)) >= stat - 1e-15
        p = (cnt + 1) / (NPERM + 1)
        glob.append(f"{ds} {100 * D.mean(0).min():.2f} {100 * D.mean(0).max():.2f} {1e4 * stat:.3f} {p:.3g}")
        idx = rng.integers(0, n, size=(B, n))
        prs = []
        for a, b in combinations(range(len(MAIN)), 2):
            diff = D[:, a] - D[:, b]
            boot = 100 * diff[idx].mean(1)
            lo, hi = np.percentile(boot, [2.5, 97.5])
            prs.append([ds, MAIN[a], MAIN[b], 100 * diff.mean(), lo, hi, boot_p(boot)])
        for r, ph in zip(prs, holm([r[6] for r in prs])):
            pairs.append(f"{r[0]} {r[1]} {r[2]} {r[3]:.2f} {r[4]:.2f} {r[5]:.2f} {r[6]:.3g} {ph:.3g}")
    L += glob
    L.append("#KPAIR ds modelA modelB diff lo hi p pholm")
    L += pairs

    L.append("#KDS model effRest effLap diff lo hi p pholm")
    rows = []
    for m in MAIN:
        a, b = kd[("rest16", m)], kd[("lap14", m)]
        ia = rng.integers(0, len(a), size=(B, len(a)))
        ib = rng.integers(0, len(b), size=(B, len(b)))
        boot = 100 * (a[ia].mean(1) - b[ib].mean(1))
        lo, hi = np.percentile(boot, [2.5, 97.5])
        rows.append([m, 100 * a.mean(), 100 * b.mean(), 100 * (a.mean() - b.mean()), lo, hi, boot_p(boot)])
    for r, ph in zip(rows, holm([r[6] for r in rows])):
        L.append(f"{r[0]} {r[1]:.2f} {r[2]:.2f} {r[3]:.2f} {r[4]:.2f} {r[5]:.2f} {r[6]:.3g} {ph:.3g}")

    open(os.path.join(HERE, "analysis_interactions.txt"), "w").write("\n".join(L))
    print("\n".join(L))


if __name__ == "__main__":
    main()
