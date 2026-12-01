"""Figures for the revised paper, drawn from bench/analysis*/compact.txt.

fig_k.png        accuracy / macro-F1 vs number of retrieved demonstrations (both datasets)
fig_strat.png    accuracy change vs zero-shot for every demonstration-selection strategy (both datasets)
fig_quality.png  label agreement of the selected demonstrations vs mean LLM accuracy (both datasets)
"""
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
BENCH = os.path.join(HERE, "..", "bench")
MODELS = ["gemma-2-2b", "llama-3.2-3b", "phi-3-mini", "gemma-3-4b", "qwen2.5-7b", "mistral-7b"]
NAMES = {"gemma-2-2b": "Gemma-2-2B", "llama-3.2-3b": "Llama-3.2-3B", "phi-3-mini": "Phi-3-mini",
         "gemma-3-4b": "Gemma-3-4B", "qwen2.5-7b": "Qwen2.5-7B", "mistral-7b": "Mistral-7B"}
# validated categorical palette (fixed order) + one marker per model as secondary encoding
COL = dict(zip(MODELS, ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300"]))
MK = dict(zip(MODELS, ["o", "s", "^", "D", "v", "P"]))
INK, MUTED = "#222222", "#6b6b6b"


def load(path):
    S, Q = {}, []
    sec = None
    for line in open(path, encoding="utf-8"):
        p = line.split()
        if not p:
            continue
        if p[0].startswith("#"):
            sec = p[0]
            continue
        if sec == "#S":
            S[(p[0], p[1])] = {"acc": float(p[2]), "f1": float(p[7])}
        elif sec == "#Q":
            Q.append((p[0], float(p[1]), float(p[4]), float(p[5])))
    return S, Q


plt.rcParams.update({"font.family": "Times New Roman", "font.size": 8.5, "axes.edgecolor": MUTED,
                     "axes.labelcolor": INK, "xtick.color": MUTED, "ytick.color": MUTED,
                     "axes.spines.top": False, "axes.spines.right": False, "lines.linewidth": 1.3})
R, QR = load(os.path.join(BENCH, "analysis", "compact.txt"))
L, QL = load(os.path.join(BENCH, "analysis_lap14", "compact.txt"))

# ---------------------------------------------------------------- Fig. k
fig, axes = plt.subplots(2, 2, figsize=(7.0, 4.6))
for row, (S, ks, ds) in enumerate(((R, [0, 1, 2, 3, 5, 8], "Restaurants (SemEval-2016)"),
                                   (L, [0, 1, 2, 3, 5, 8], "Laptops (SemEval-2014)"))):
    for col, (key, lab) in enumerate((("acc", "Accuracy (%)"), ("f1", "Macro-F1 (%)"))):
        ax = axes[row][col]
        for m in MODELS:
            pts = [(i, S[(m, "zero_shot" if k == 0 else f"rag_k{k}")][key]) for i, k in enumerate(ks)
                   if (m, "zero_shot" if k == 0 else f"rag_k{k}") in S]
            if len(pts) < 2:
                continue
            ax.plot([x for x, _ in pts], [y for _, y in pts], marker=MK[m], ms=4.5, color=COL[m],
                    markeredgecolor="white", markeredgewidth=0.6, label=NAMES[m])
        ax.set_xticks(range(len(ks)))
        ax.set_xticklabels([str(k) for k in ks])
        ax.grid(axis="y", color="#e6e6e6", lw=0.6)
        ax.set_ylabel(lab)
        ax.set_title(ds, fontsize=8.5, color=INK, loc="left")
        if row == 1:
            ax.set_xlabel("retrieved demonstrations k (0 = zero-shot)")
h, l = axes[0][0].get_legend_handles_labels()
fig.legend(h, l, loc="lower center", ncol=6, fontsize=7.5, frameon=False)
fig.tight_layout(rect=(0, 0.05, 1, 1))
fig.savefig(os.path.join(HERE, "fig_k.png"), dpi=300)

# ---------------------------------------------------------------- Fig. strategies (both datasets)
STRAT = [("three_shot_fixed", "Fixed 3-shot"), ("random_len_k3", "Random, length-matched"),
         ("rag_k3", "Similarity (MiniLM)"), ("rag_textkey_k3", "Similarity, sentence key"),
         ("rag_rev_k3", "Similarity, reversed order"), ("rag_hybrid_k3", "Hybrid (cos + aspect)"),
         ("rag_bge_k3", "Similarity (BGE)"), ("rag_senti_k3", "Similarity (sentiment enc.)"),
         ("rag_ce_k3", "Cross-encoder re-rank"), ("mmr_k3", "MMR (diversity)"),
         ("balanced_k3", "Class-balanced")]
SEEDS = ("random_k3", "random_k3_s1", "random_k3_s2", "random_k3_s3", "random_k3_s4")
fig, axes = plt.subplots(1, 2, figsize=(7.0, 4.4), sharey=True)
n = len(STRAT) + 1
off = {m: (i - 2.5) * 0.13 for i, m in enumerate(MODELS)}
for ax, S, ds in ((axes[0], R, "Restaurants (SemEval-2016)"), (axes[1], L, "Laptops (SemEval-2014)")):
    for m in MODELS:
        z = S[(m, "zero_shot")]["acc"]
        seeds = [S[(m, c)]["acc"] - z for c in SEEDS if (m, c) in S]
        ax.plot([min(seeds), max(seeds)], [off[m], off[m]], color=COL[m], lw=2.2, alpha=0.55, solid_capstyle="round")
        ax.plot([sum(seeds) / len(seeds)], [off[m]], marker=MK[m], ms=5, color=COL[m], markeredgecolor="white",
                markeredgewidth=0.6, label=NAMES[m])
        for j, (c, _) in enumerate(STRAT, start=1):
            if (m, c) in S:
                ax.plot([S[(m, c)]["acc"] - z], [j + off[m]], marker=MK[m], ms=5, color=COL[m],
                        markeredgecolor="white", markeredgewidth=0.6)
    ax.axvline(0, color=INK, lw=0.8)
    ax.set_yticks(range(n))
    ax.set_yticklabels(["Random, 5 seeds"] + [s for _, s in STRAT], fontsize=7.5)
    ax.grid(axis="x", color="#e6e6e6", lw=0.6)
    ax.set_xlabel("accuracy change vs. zero-shot (points)", fontsize=8)
    ax.set_title(ds, fontsize=8.5, color=INK, loc="left")
axes[0].invert_yaxis()
h, l = axes[0].get_legend_handles_labels()
fig.legend(h, l, loc="lower center", ncol=6, fontsize=7.5, frameon=False)
fig.tight_layout(rect=(0, 0.05, 1, 1))
fig.savefig(os.path.join(HERE, "fig_strat.png"), dpi=300)

# ---------------------------------------------------------------- Fig. quality
LBL = {"rag_k3": "MiniLM", "rag_textkey_k3": "sentence key", "random_k3": "random", "random_len_k3": "random, len.",
       "balanced_k3": "balanced", "mmr_k3": "MMR", "rag_hybrid_k3": "hybrid", "rag_bge_k3": "BGE",
       "rag_senti_k3": "sentiment enc.", "rag_ce_k3": "cross-enc."}
# label offsets for points that would otherwise overlap (laptops)
OFF = {("Lapt", "random_len_k3"): (3, -9), ("Lapt", "mmr_k3"): (-20, 4), ("Lapt", "rag_k3"): (3, -9),
       ("Lapt", "rag_hybrid_k3"): (3, 4), ("Lapt", "rag_textkey_k3"): (-38, -8)}
fig, axes = plt.subplots(1, 2, figsize=(7.0, 2.6))
for ax, Q, ds, col in ((axes[0], QR, "Restaurants (SemEval-2016)", "#2a78d6"), (axes[1], QL, "Laptops (SemEval-2014)", "#eb6834")):
    for c, agree, acc, f1 in Q:
        ax.plot(agree, acc, "o", ms=5, color=col, markeredgecolor="white", markeredgewidth=0.6)
        dx, dy = OFF.get((ds[:4], c), (3, 3))
        ax.annotate(LBL.get(c, c), (agree, acc), xytext=(dx, dy), textcoords="offset points", fontsize=6.5, color=INK)
    ax.set_xlabel("demonstrations sharing the query label (%)")
    ax.set_ylabel("mean accuracy of 6 models (%)")
    ax.set_title(ds, fontsize=8.5, color=INK, loc="left")
    ax.grid(color="#e6e6e6", lw=0.6)
fig.tight_layout()
fig.savefig(os.path.join(HERE, "fig_quality.png"), dpi=300)
print("figures written")
