"""Aggregate results into the tables, tests and error analyses used in the paper.

Usage:  python analyze.py [--dataset rest16|lap14]

Per model x condition: accuracy, macro-F1 and per-class P/R/F1 with 95%
percentile-bootstrap CIs (plain and class-stratified), invalid-output rate,
scores with the train/test duplicate removed, and efficiency fields.
Paired comparisons: exact McNemar test plus paired-bootstrap CIs of the
accuracy and macro-F1 differences, Holm-corrected within each pre-declared
family (see FAMILIES).  Also: random-seed aggregates, neutral-class
sensitivity and an error analysis of retrieval vs zero-shot.

Writes analysis[_lap14]/{summary,tests,seeds,errors,neutral}.csv and compact.txt.
"""
import argparse
import json
import os
from collections import Counter

import numpy as np
import pandas as pd
from scipy.stats import binomtest, spearmanr, t as tdist
from sklearn.metrics import f1_score, precision_recall_fscore_support

HERE = os.path.dirname(os.path.abspath(__file__))
LABELS = ["positive", "negative", "neutral"]
B = 2000
DATASETS = {"rest16": ("prepared", "results", "analysis"),
            "lap14": ("prepared_lap14", "results_lap14", "analysis_lap14")}
MODEL_ORDER = ["gemma-2-2b", "llama-3.2-3b", "phi-3-mini", "gemma-3-4b", "qwen2.5-7b", "mistral-7b",
               "gemini-3.1-flash-lite", "llama-3.2-3b-fp16", "gemma-2-2b-fp16", "phi-3-mini-fp16",
               "gemma-3-4b-bf16"]
MAIN = MODEL_ORDER[:6]
RANDOM_SEEDS = ["random_k3", "random_k3_s1", "random_k3_s2", "random_k3_s3", "random_k3_s4"]

# Pre-declared comparison families (a, b): Holm correction is applied within each family per model.
FAMILIES = {
    "confirmatory": [
        ("rag_k3", "zero_shot"),          # H1  retrieval vs no demonstrations
        ("rag_k3", "random_k3"),          # H2  retrieval vs random demonstrations (seed 42)
        ("rag_k3", "random_len_k3"),      # H2  retrieval vs length-matched random demonstrations
        ("rag_k3", "three_shot_fixed"),   # H2  retrieval vs fixed demonstrations
        ("rag_k8", "rag_k1"),             # H3  more retrieved demonstrations vs fewer
        ("balanced_k3", "rag_k3"),        # H4  class-balanced vs plain retrieval
        ("tplB_rag_k3", "tplB_zero_shot"),  # H5 H1 under the second prompt template
    ],
    "selection_vs_rag": [(c, "rag_k3") for c in
                         ["mmr_k3", "rag_hybrid_k3", "rag_bge_k3", "rag_senti_k3", "rag_ce_k3",
                          "rag_rev_k3", "rag_textkey_k3"]],
    "selection_vs_zero_shot": [(c, "zero_shot") for c in
                               ["balanced_k3", "mmr_k3", "rag_hybrid_k3", "rag_bge_k3", "rag_senti_k3",
                                "rag_ce_k3", "rag_rev_k3", "random_len_k3", "three_shot_fixed"]],
    # exploratory, added in the second round: is a template-B gain due to similarity or to demonstrations?
    "template_b": [("tplB_rag_k3", "tplB_random_k3"), ("tplB_random_k3", "tplB_zero_shot")],
}


def load(path):
    rows = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            rows[r["id"]] = r
    return rows


def macro_f1(g, p):
    return f1_score(g, p, labels=LABELS, average="macro", zero_division=0)


def class_f1(g, p):
    return f1_score(g, p, labels=LABELS, average=None, zero_division=0)


CODE = {"positive": 0, "negative": 1, "neutral": 2, "invalid": 3}


def boot_class_f1(g, p, idx):
    """Per-class F1 for every bootstrap resample at once: returns (B, 3)."""
    gc = np.vectorize(CODE.get)(g)[idx]
    pc = np.vectorize(CODE.get)(p)[idx]
    out = []
    for k in range(3):
        tp = np.sum((gc == k) & (pc == k), axis=1)
        denom = np.sum(gc == k, axis=1) + np.sum(pc == k, axis=1)
        out.append(np.where(denom > 0, 2 * tp / np.maximum(denom, 1), 0.0))
    return np.stack(out, axis=1)


def resample_idx(g, rng, stratified):
    n = len(g)
    if not stratified:
        return rng.integers(0, n, size=(B, n))
    parts = [np.flatnonzero(g == lab) for lab in LABELS]
    return np.concatenate([p[rng.integers(0, len(p), size=(B, len(p)))] for p in parts if len(p)], axis=1)


def ci(x):
    return np.percentile(x, [2.5, 97.5])


def mcnemar(c1, c2):
    b = int(np.sum(c1 & ~c2))
    c = int(np.sum(~c1 & c2))
    return b, c, (binomtest(b, b + c, 0.5).pvalue if b + c else 1.0)


def holm(ps):
    ps = np.asarray(ps, dtype=float)
    order = np.argsort(ps)
    adj = np.empty(len(ps))
    running = 0.0
    for rank, i in enumerate(order):
        running = max(running, (len(ps) - rank) * ps[i])
        adj[i] = min(1.0, running)
    return adj


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", default="rest16", choices=DATASETS)
    args = ap.parse_args()
    prep_d, res_d, out_d = (os.path.join(HERE, d) for d in DATASETS[args.dataset])
    os.makedirs(out_d, exist_ok=True)
    rng = np.random.default_rng(42)

    test = [json.loads(l) for l in open(os.path.join(prep_d, "test.jsonl"), encoding="utf-8")]
    train = {json.loads(l)["id"]: json.loads(l) for l in open(os.path.join(prep_d, "train.jsonl"), encoding="utf-8")}
    retr = json.load(open(os.path.join(prep_d, "retrieval.json")))
    stats = json.load(open(os.path.join(prep_d, "stats.json")))
    quality = json.load(open(os.path.join(prep_d, "retrieval_quality.json")))
    ids = [t["id"] for t in test]
    gold = np.array([t["label"] for t in test])
    dup = {o["test_id"] for o in stats.get("train_test_overlap", []) if o["same_aspect"]}
    keep = np.array([i not in dup for i in ids])
    idx_plain = resample_idx(gold, rng, False)
    idx_strat = resample_idx(gold, rng, True)

    preds, rows = {}, []
    models = [m for m in MODEL_ORDER if os.path.isdir(os.path.join(res_d, m))]
    for m in models:
        mp = os.path.join(res_d, m, "meta.json")
        meta = json.load(open(mp)) if os.path.exists(mp) else {}
        for fn in sorted(os.listdir(os.path.join(res_d, m))):
            if not fn.endswith(".jsonl"):
                continue
            c = fn[:-6]
            r = load(os.path.join(res_d, m, fn))
            if not all(i in r for i in ids):
                print(f"skip incomplete {m}/{c}: {len(r)}/{len(ids)}")
                continue
            p = np.array([r[i]["pred"] for i in ids])
            preds[(m, c)] = p
            corr = (p == gold).astype(float)
            row = {"model": m, "condition": c, "n": len(ids), "accuracy": corr.mean(), "macro_f1": macro_f1(gold, p)}
            for tag, idx in (("", idx_plain), ("s", idx_strat)):
                a = corr[idx].mean(axis=1)
                cf = boot_class_f1(gold, p, idx)
                f = cf.mean(axis=1)
                row[f"acc_lo{tag}"], row[f"acc_hi{tag}"] = ci(a)
                row[f"f1_lo{tag}"], row[f"f1_hi{tag}"] = ci(f)
                if tag == "":
                    for j, lab in enumerate(LABELS):
                        row[f"F1_{lab}_lo"], row[f"F1_{lab}_hi"] = ci(cf[:, j])
            pr, rc, f1, _ = precision_recall_fscore_support(gold, p, labels=LABELS, zero_division=0)
            for lab, a_, b_, f_ in zip(LABELS, pr, rc, f1):
                row[f"P_{lab}"], row[f"R_{lab}"], row[f"F1_{lab}"] = a_, b_, f_
            row["invalid_rate"] = float(np.mean(p == "invalid"))
            row["acc_nodup"] = float(np.mean(p[keep] == gold[keep]))
            row["f1_nodup"] = macro_f1(gold[keep], p[keep])
            cm = meta.get("conditions", {}).get(c, {})
            row.update({"mean_prompt_tokens": cm.get("mean_prompt_tokens", np.mean([r[i]["prompt_tokens"] or 0 for i in ids])),
                        "ms_per_instance": cm.get("ms_per_instance", np.nan),
                        "peak_gpu_gb": cm.get("peak_gpu_memory_gb", np.nan),
                        "model_footprint_gb": meta.get("model_memory_footprint_gb", np.nan),
                        "pred_dist": json.dumps(Counter(p.tolist()))})
            rows.append(row)
    S = pd.DataFrame(rows)
    S.to_csv(os.path.join(out_d, "summary.csv"), index=False)

    # ---------------- paired comparisons
    tests = []
    for m in models:
        for fam, pairs in FAMILIES.items():
            fam_rows = []
            for a, b in pairs:
                if (m, a) not in preds or (m, b) not in preds:
                    continue
                pa, pb = preds[(m, a)], preds[(m, b)]
                ca, cb = pa == gold, pb == gold
                n01, n10, pv = mcnemar(ca, cb)
                da = (ca[idx_plain].mean(1) - cb[idx_plain].mean(1))
                df = boot_class_f1(gold, pa, idx_plain).mean(1) - boot_class_f1(gold, pb, idx_plain).mean(1)
                fam_rows.append({"model": m, "family": fam, "a": a, "b": b,
                                 "delta_acc": ca.mean() - cb.mean(), "dacc_lo": ci(da)[0], "dacc_hi": ci(da)[1],
                                 "delta_f1": macro_f1(gold, pa) - macro_f1(gold, pb), "df1_lo": ci(df)[0], "df1_hi": ci(df)[1],
                                 "a_only": n01, "b_only": n10, "p": pv})
            if fam_rows:
                for t_, ph in zip(fam_rows, holm([t_["p"] for t_ in fam_rows])):
                    t_["p_holm"] = ph
                tests.extend(fam_rows)
    T = pd.DataFrame(tests)
    T.to_csv(os.path.join(out_d, "tests.csv"), index=False)

    # ---------------- random seeds
    seeds = []
    for m in models:
        accs = [S[(S.model == m) & (S.condition == c)].accuracy.values for c in RANDOM_SEEDS]
        f1s = [S[(S.model == m) & (S.condition == c)].macro_f1.values for c in RANDOM_SEEDS]
        accs = [a[0] for a in accs if len(a)]
        f1s = [f[0] for f in f1s if len(f)]
        if len(accs) < 2:
            continue
        rag = S[(S.model == m) & (S.condition == "rag_k3")]
        half = tdist.ppf(0.975, len(accs) - 1) / np.sqrt(len(accs))
        seeds.append({"model": m, "n_seeds": len(accs),
                      "acc_mean": np.mean(accs), "acc_sd": np.std(accs, ddof=1),
                      "acc_ci_lo": np.mean(accs) - half * np.std(accs, ddof=1),
                      "acc_ci_hi": np.mean(accs) + half * np.std(accs, ddof=1),
                      "acc_min": min(accs), "acc_max": max(accs),
                      "f1_mean": np.mean(f1s), "f1_sd": np.std(f1s, ddof=1),
                      "rag_acc": rag.accuracy.values[0] if len(rag) else np.nan,
                      "rag_f1": rag.macro_f1.values[0] if len(rag) else np.nan})
    pd.DataFrame(seeds).to_csv(os.path.join(out_d, "seeds.csv"), index=False)

    # ---------------- neutral-class sensitivity
    neu = []
    n_neu = int(np.sum(gold == "neutral"))
    for (m, c), p in preds.items():
        if c not in ("zero_shot", "rag_k3", "balanced_k3", "three_shot_fixed", "random_k3"):
            continue
        f0 = class_f1(gold, p)[2]
        miss = np.flatnonzero((gold == "neutral") & (p != "neutral"))
        if len(miss):
            p1 = p.copy()
            p1[miss[0]] = "neutral"
            f_up = class_f1(gold, p1)[2]
        else:
            f_up = f0
        row = S[(S.model == m) & (S.condition == c)].iloc[0]
        neu.append({"model": m, "condition": c, "n_neutral": n_neu, "F1_neutral": f0,
                    "lo": row.F1_neutral_lo, "hi": row.F1_neutral_hi,
                    "P_neutral": row.P_neutral, "R_neutral": row.R_neutral,
                    "delta_one_more_correct": f_up - f0})
    pd.DataFrame(neu).to_csv(os.path.join(out_d, "neutral.csv"), index=False)

    # ---------------- error analysis: what retrieved demonstrations do to predictions
    err = []
    for m in models:
        for c in ("rag_k3", "balanced_k3", "random_k3", "rag_rev_k3"):
            if (m, c) not in preds or (m, "zero_shot") not in preds:
                continue
            src = {"rag_k3": "cos", "balanced_k3": "balanced", "random_k3": "random", "rag_rev_k3": "cos"}[c]
            demo_labels = [[train[j]["label"] for j in retr[i][src][:3]] for i in ids]
            maj = np.array([Counter(d).most_common(1)[0][0] for d in demo_labels])
            agree = np.array([sum(l == g for l in d) for d, g in zip(demo_labels, gold)])
            same_aspect = np.array([any(train[j]["aspect"].lower() == t["aspect"].lower() for j in retr[t["id"]][src][:3])
                                    for t in test])
            pz, pr_ = preds[(m, "zero_shot")], preds[(m, c)]
            cz, cr = pz == gold, pr_ == gold
            harmed, helped = cz & ~cr, ~cz & cr
            row = {"model": m, "condition": c, "helped": int(helped.sum()), "harmed": int(harmed.sum()),
                   "follow_demo_majority": float(np.mean(pr_ == maj)),
                   "zs_equals_demo_majority": float(np.mean(pz == maj)),
                   "harmed_to_demo_majority": float(np.mean(pr_[harmed] == maj[harmed])) if harmed.any() else np.nan,
                   "harmed_majority_wrong": float(np.mean(maj[harmed] != gold[harmed])) if harmed.any() else np.nan,
                   "acc_same_aspect": float(cr[same_aspect].mean()) if same_aspect.any() else np.nan,
                   "acc_same_aspect_zs": float(cz[same_aspect].mean()) if same_aspect.any() else np.nan,
                   "share_same_aspect": float(same_aspect.mean())}
            for a in range(4):
                sel = agree == a
                row[f"n_agree{a}"] = int(sel.sum())
                row[f"acc_agree{a}"] = float(cr[sel].mean()) if sel.any() else np.nan
                row[f"acc_agree{a}_zs"] = float(cz[sel].mean()) if sel.any() else np.nan
            for lab in LABELS:
                sel = gold == lab
                row[f"{lab}_acc_zs"] = float(cz[sel].mean())
                row[f"{lab}_acc"] = float(cr[sel].mean())
            nsel = gold == "neutral"
            row["neutral_pred_pos"] = float(np.mean(pr_[nsel] == "positive"))
            row["neutral_pred_neg"] = float(np.mean(pr_[nsel] == "negative"))
            row["neutral_pred_pos_zs"] = float(np.mean(pz[nsel] == "positive"))
            row["neutral_pred_neg_zs"] = float(np.mean(pz[nsel] == "negative"))
            err.append(row)
    E = pd.DataFrame(err)
    E.to_csv(os.path.join(out_d, "errors.csv"), index=False)

    # ---------------- retrieval quality vs downstream accuracy (across selection strategies)
    strat = {"rag_k3": "cos", "rag_textkey_k3": "text_only", "random_k3": "random", "random_len_k3": "random_len",
             "balanced_k3": "balanced", "mmr_k3": "mmr", "rag_hybrid_k3": "hybrid", "rag_bge_k3": "bge",
             "rag_senti_k3": "senti", "rag_ce_k3": "ce"}
    qa = []
    for c, key in strat.items():
        sub = S[(S.condition == c) & S.model.isin(MAIN)]
        if key in quality and len(sub) == len(MAIN):
            qa.append({"condition": c, "label_agreement": quality[key]["k3"]["label_agreement"],
                       "neutral_share": quality[key]["k3"]["neutral_share_for_neutral_queries"],
                       "demo_words": quality[key]["k3"]["mean_demo_words"],
                       "mean_acc": sub.accuracy.mean(), "mean_f1": sub.macro_f1.mean()})
    Q = pd.DataFrame(qa)
    if len(Q) > 3:
        rho_a = spearmanr(Q.label_agreement, Q.mean_acc)
        rho_f = spearmanr(Q.label_agreement, Q.mean_f1)
        Q.attrs["rho"] = (rho_a.statistic, rho_a.pvalue, rho_f.statistic, rho_f.pvalue)
    Q.to_csv(os.path.join(out_d, "quality_vs_acc.csv"), index=False)

    write_compact(out_d, S, T, pd.DataFrame(seeds), pd.DataFrame(neu), E, Q, dup, args.dataset)


def write_compact(out_d, S, T, SD, N, E, Q, dup, ds):
    """Short, fixed-format dump of every number the paper uses (percentages, 1 decimal)."""
    P = lambda v: "nan" if pd.isna(v) else f"{100 * v:.1f}"
    L = [f"#DS {ds} dup={len(dup)}"]
    L.append("#S model cond acc lo hi slo shi f1 lo hi slo shi Fpos Fneg Fneu Fneulo Fneuhi Pneu Rneu inv accND f1ND tok ms peak foot")
    for r in S.itertuples(index=False):
        L.append(" ".join([r.model, r.condition] + [P(getattr(r, k)) for k in
                 ("accuracy", "acc_lo", "acc_hi", "acc_los", "acc_his", "macro_f1", "f1_lo", "f1_hi", "f1_los", "f1_his",
                  "F1_positive", "F1_negative", "F1_neutral", "F1_neutral_lo", "F1_neutral_hi", "P_neutral", "R_neutral",
                  "invalid_rate", "acc_nodup", "f1_nodup")]
                 + [f"{r.mean_prompt_tokens:.0f}", f"{r.ms_per_instance:.0f}" if not pd.isna(r.ms_per_instance) else "nan",
                    f"{r.peak_gpu_gb:.2f}" if not pd.isna(r.peak_gpu_gb) else "nan",
                    f"{r.model_footprint_gb:.2f}" if not pd.isna(r.model_footprint_gb) else "nan"]))
    L.append("#P per-class P/R model cond Ppos Rpos Pneg Rneg Pneu Rneu")
    for r in S[S.condition.isin(["zero_shot", "rag_k3", "balanced_k3"])].itertuples(index=False):
        L.append(" ".join([r.model, r.condition] + [P(getattr(r, k)) for k in
                 ("P_positive", "R_positive", "P_negative", "R_negative", "P_neutral", "R_neutral")]))
    L.append("#T model family a b dacc lo hi df1 lo hi aonly bonly p pholm")
    for r in T.itertuples(index=False):
        L.append(f"{r.model} {r.family[:4]} {r.a} {r.b} {P(r.delta_acc)} {P(r.dacc_lo)} {P(r.dacc_hi)} "
                 f"{P(r.delta_f1)} {P(r.df1_lo)} {P(r.df1_hi)} {r.a_only} {r.b_only} {r.p:.2g} {r.p_holm:.2g}")
    L.append("#R model nseeds accmean sd cilo cihi min max f1mean f1sd ragacc ragf1")
    for r in SD.itertuples(index=False):
        L.append(" ".join([r.model, str(r.n_seeds)] + [P(getattr(r, k)) for k in
                 ("acc_mean", "acc_sd", "acc_ci_lo", "acc_ci_hi", "acc_min", "acc_max", "f1_mean", "f1_sd", "rag_acc", "rag_f1")]))
    L.append("#N model cond nneu F1 lo hi P R d1")
    for r in N.itertuples(index=False):
        L.append(f"{r.model} {r.condition} {r.n_neutral} {P(r.F1_neutral)} {P(r.lo)} {P(r.hi)} {P(r.P_neutral)} "
                 f"{P(r.R_neutral)} {P(r.delta_one_more_correct)}")
    if len(E):
        cols = [c for c in E.columns if c not in ("model", "condition")]
        L.append("#E model cond " + " ".join(cols))
        for r in E.itertuples(index=False):
            d = r._asdict()
            L.append(" ".join([r.model, r.condition] + [str(d[c]) if isinstance(d[c], (int, np.integer)) else P(d[c]) for c in cols]))
    if len(Q):
        L.append("#Q cond labagree neushare words meanacc meanf1")
        for r in Q.itertuples(index=False):
            L.append(f"{r.condition} {P(r.label_agreement)} {P(r.neutral_share)} {r.demo_words:.0f} {P(r.mean_acc)} {P(r.mean_f1)}")
        if "rho" in Q.attrs:
            L.append("#rho acc %.2f p %.2g f1 %.2f p %.2g" % Q.attrs["rho"])
    txt = "\n".join(L)
    open(os.path.join(out_d, "compact.txt"), "w").write(txt)
    print(f"compact.txt: {len(txt)} chars")


if __name__ == "__main__":
    main()
