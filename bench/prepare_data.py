"""Build the unified ABSA benchmark data.

Task (ATSC): given a sentence and an explicit aspect term, predict its
polarity in {positive, negative, neutral}.

Datasets
  rest16  SemEval-2016 Task 5 restaurants (official train / gold test XML)
  lap14   SemEval-2014 Task 4 laptops (train / gold test in the widely used
          ABSA-PyTorch .seg format; conflict labels already removed)

Demonstrations come from the TRAIN split only and evaluation uses the TEST
split only, so the retrieval index never contains a test instance.

Outputs (in bench/prepared for rest16, bench/prepared_lap14 for lap14):
  train.jsonl, test.jsonl        instances after filtering
  retrieval.json                 per-test-instance demonstration ids for every selection strategy
  stats.json                     counts of kept / removed instances, label distributions, overlaps
  retrieval_quality.json         label agreement etc. of every selection strategy

For rest16 an existing retrieval.json is extended, never rewritten: the
selections used by already-finished runs are kept and only new keys are added.
"""
import argparse
import json
import os
import random
import time
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict

import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
LABELS = ["positive", "negative", "neutral"]
SEED = 42
RANDOM_SEEDS = [1, 2, 3, 4]          # extra seeds for the random control (42 is the original)
KS = [1, 2, 3, 5, 8]
EMBEDDER = "sentence-transformers/all-MiniLM-L6-v2"
ALT_EMBEDDER = "BAAI/bge-base-en-v1.5"
SENTI_ENCODER = "cardiffnlp/twitter-roberta-base-sentiment-latest"
CROSS_ENCODER = "cross-encoder/ms-marco-MiniLM-L-6-v2"
HYBRID_LAMBDA = 0.3                  # weight of aspect-term overlap in hybrid retrieval
MMR_LAMBDA = 0.5                     # relevance / diversity trade-off
CE_POOL = 20                         # candidates re-ranked by the cross-encoder
LEN_TRIES = 300                      # random triples drawn per query for length matching

DATASETS = {
    "rest16": {"out": "prepared", "train": "ABSA16_Restaurants_Train_SB1_v2.xml",
               "test": "ABSA16_Restaurants_Test_SB1_GOLD.xml", "format": "semeval16"},
    "lap14": {"out": "prepared_lap14", "train": "lap14/Laptops_Train.xml.seg",
              "test": "lap14/Laptops_Test_Gold.xml.seg", "format": "seg"},
}


def parse(path, split):
    """SemEval-2016 XML -> (instances, stats). One instance per unique (sentence, target span)."""
    root = ET.parse(path).getroot()
    stats = Counter()
    groups = defaultdict(list)  # (sid, target, from, to) -> opinions
    texts = {}
    for sent in root.iter("sentence"):
        sid = sent.get("id")
        stats["sentences"] += 1
        texts[sid] = sent.find("text").text
        ops = sent.find("Opinions")
        if ops is None:
            stats["sentences_without_opinions"] += 1
            continue
        for op in ops.findall("Opinion"):
            stats["opinions_total"] += 1
            target, pol = op.get("target"), op.get("polarity")
            if target == "NULL":
                stats["removed_null_target"] += 1
                continue
            if pol == "conflict":
                stats["removed_conflict_label"] += 1
                continue
            groups[(sid, target, op.get("from"), op.get("to"))].append(
                (op.get("category"), pol))

    instances = []
    for (sid, target, frm, to), ops in groups.items():
        pols = {p for _, p in ops}
        if len(pols) > 1:
            # same target span annotated with opposite polarities under different
            # categories -> undefined at target level, treat as conflict
            stats["removed_target_level_conflict_spans"] += 1
            stats["removed_target_level_conflict_opinions"] += len(ops)
            continue
        stats["merged_duplicate_category_opinions"] += len(ops) - 1
        instances.append({
            "id": f"{split}:{sid}:{frm}:{to}",
            "sid": sid,
            "text": texts[sid],
            "aspect": target,
            "categories": sorted({c for c, _ in ops}),
            "label": pols.pop(),
        })
    stats["instances_kept"] = len(instances)
    stats["label_distribution"] = dict(Counter(i["label"] for i in instances))
    return instances, dict(stats)


def parse_seg(path, split):
    """ABSA-PyTorch .seg (sentence with $T$ / aspect / polarity in {-1,0,1}) -> (instances, stats)."""
    pol = {"1": "positive", "-1": "negative", "0": "neutral"}
    lines = open(path, encoding="utf-8").read().splitlines()
    instances, sids = [], {}
    for n, i in enumerate(range(0, len(lines) - 2, 3)):
        aspect = lines[i + 1].strip()
        text = lines[i].replace("$T$", aspect).strip()
        sid = sids.setdefault(text, len(sids))
        instances.append({"id": f"{split}:{n}", "sid": str(sid), "text": text, "aspect": aspect,
                          "categories": [], "label": pol[lines[i + 2].strip()]})
    stats = {"sentences": len(sids), "instances_kept": len(instances),
             "label_distribution": dict(Counter(i["label"] for i in instances)),
             "note": "conflict labels removed in the source files"}
    return instances, stats


def key(inst):
    return f"Sentence: {inst['text']} | Target Aspect: {inst['aspect']}"


def demo_len(inst):
    """Length of a demonstration in whitespace tokens (model-independent proxy for prompt tokens)."""
    return len(inst["text"].split()) + len(inst["aspect"].split()) + 6


def norm(x):
    x = x.astype("float32").copy()
    faiss.normalize_L2(x)
    return x


def topk(scores, k):
    idx = np.argsort(-scores, axis=1, kind="stable")[:, :k]
    return idx


def senti_embed(strings):
    """Mean-pooled last hidden state of a sentiment-tuned RoBERTa (sentiment-aware embedding)."""
    import torch
    from transformers import AutoModel, AutoTokenizer
    tok = AutoTokenizer.from_pretrained(SENTI_ENCODER)
    model = AutoModel.from_pretrained(SENTI_ENCODER).eval()
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    model.to(dev)
    out = []
    with torch.no_grad():
        for b in range(0, len(strings), 64):
            enc = tok(strings[b:b + 64], padding=True, truncation=True, max_length=128,
                      return_tensors="pt").to(dev)
            h = model(**enc).last_hidden_state
            m = enc["attention_mask"].unsqueeze(-1)
            out.append(((h * m).sum(1) / m.sum(1)).cpu().numpy())
    return np.concatenate(out)


def jaccard(a, b):
    a, b = set(a.lower().split()), set(b.lower().split())
    return len(a & b) / len(a | b) if a | b else 0.0


def build_retrieval(train, test, existing=None):
    """Return {test id: {strategy: [train ids]}} and timing info."""
    enc = SentenceTransformer(EMBEDDER)
    kmax = max(KS)

    def embed(model, strings):
        return model.encode(strings, batch_size=128, convert_to_numpy=True,
                            show_progress_bar=False).astype("float32")

    tr_raw = embed(enc, [key(i) for i in train])
    t0 = time.perf_counter()
    te_raw = embed(enc, [key(i) for i in test])
    t_embed = (time.perf_counter() - t0) / len(test)
    tr, te = norm(tr_raw), norm(te_raw)
    ip = faiss.IndexFlatIP(tr.shape[1])
    ip.add(tr)
    t0 = time.perf_counter()
    _, nn_cos = ip.search(te, kmax)
    t_search = (time.perf_counter() - t0) / len(test)
    l2 = faiss.IndexFlatL2(tr_raw.shape[1])
    l2.add(tr_raw)
    _, nn_l2 = l2.search(te_raw, kmax)
    tr_txt = norm(embed(enc, [i["text"] for i in train]))
    te_txt = norm(embed(enc, [i["text"] for i in test]))
    nn_txt = topk(te_txt @ tr_txt.T, kmax)
    sim = te @ tr.T                                   # cosine, test x train

    ids = [i["id"] for i in train]
    labels = np.array([i["label"] for i in train])
    lens = np.array([demo_len(i) for i in train])
    out = {t["id"]: {} for t in test}

    # --- strategies of the original study (seed 42 random kept in its original sampling order)
    rng = random.Random(SEED)
    for q, t in enumerate(test):
        out[t["id"]].update({
            "cos": [ids[j] for j in nn_cos[q]],
            "l2": [ids[j] for j in nn_l2[q]],
            "text_only": [ids[j] for j in nn_txt[q]],
            "random": rng.sample(ids, kmax),
        })
    # --- additional random seeds
    for s in RANDOM_SEEDS:
        rng = random.Random(s)
        for t in test:
            out[t["id"]][f"random_s{s}"] = rng.sample(ids, kmax)
    # --- length-matched random: random triple whose total length is closest to the retrieved top-3
    rng = random.Random(1000)
    for q, t in enumerate(test):
        target = lens[nn_cos[q][:3]].sum()
        best, gap = None, None
        for _ in range(LEN_TRIES):
            c = rng.sample(range(len(train)), 3)
            d = abs(lens[c].sum() - target)
            if gap is None or d < gap:
                best, gap = c, d
        out[t["id"]]["random_len"] = [ids[j] for j in best]
    # --- class-balanced: nearest neighbour of each class, most similar first
    for q, t in enumerate(test):
        picks = [int(np.argmax(np.where(labels == lab, sim[q], -9))) for lab in LABELS]
        picks.sort(key=lambda j: -sim[q, j])
        out[t["id"]]["balanced"] = [ids[j] for j in picks]
    # --- diversity-aware (MMR) over the 50 nearest candidates
    for q, t in enumerate(test):
        cand = list(np.argsort(-sim[q])[:50])
        chosen = [cand.pop(0)]
        while len(chosen) < 3:
            red = np.max(tr[cand] @ tr[chosen].T, axis=1)
            score = MMR_LAMBDA * sim[q, cand] - (1 - MMR_LAMBDA) * red
            chosen.append(cand.pop(int(np.argmax(score))))
        out[t["id"]]["mmr"] = [ids[j] for j in chosen]
    # --- hybrid: cosine + aspect-term overlap
    asp = np.array([[jaccard(t["aspect"], x["aspect"]) for x in train] for t in test], dtype="float32")
    nn_h = topk(sim + HYBRID_LAMBDA * asp, kmax)
    for q, t in enumerate(test):
        out[t["id"]]["hybrid"] = [ids[j] for j in nn_h[q]]
    # --- alternative general-purpose encoder
    alt = SentenceTransformer(ALT_EMBEDDER)
    nn_b = topk(norm(embed(alt, [key(i) for i in test])) @ norm(embed(alt, [key(i) for i in train])).T, kmax)
    for q, t in enumerate(test):
        out[t["id"]]["bge"] = [ids[j] for j in nn_b[q]]
    # --- sentiment-aware encoder
    nn_s = topk(norm(senti_embed([key(i) for i in test])) @ norm(senti_embed([key(i) for i in train])).T, kmax)
    for q, t in enumerate(test):
        out[t["id"]]["senti"] = [ids[j] for j in nn_s[q]]
    # --- cross-encoder re-ranking of the 20 nearest bi-encoder candidates
    from sentence_transformers import CrossEncoder
    ce = CrossEncoder(CROSS_ENCODER)
    pool = topk(sim, CE_POOL)
    pairs = [(key(t), key(train[j])) for q, t in enumerate(test) for j in pool[q]]
    sc = np.array(ce.predict(pairs, batch_size=256, show_progress_bar=False)).reshape(len(test), CE_POOL)
    for q, t in enumerate(test):
        order = np.argsort(-sc[q], kind="stable")
        out[t["id"]]["ce"] = [ids[pool[q][j]] for j in order[:kmax]]

    if existing:
        # keep the selections that finished runs were built on; report any drift
        drift = Counter()
        for tid, old in existing.items():
            for k_, v in old.items():
                if out[tid].get(k_) != v:
                    drift[k_] += 1
                out[tid][k_] = v
        print("kept existing selections; differences from recomputation:", dict(drift))
    timing = {"embed": t_embed * 1e3, "faiss_search": t_search * 1e3}
    norms = {"min": float(np.linalg.norm(tr_raw, axis=1).min()), "max": float(np.linalg.norm(tr_raw, axis=1).max())}
    return out, timing, norms


def quality(train, test, retrieval, timing, norms):
    by_id = {i["id"]: i for i in train}
    q = {"norms": norms, "timing_cpu_ms_per_query": timing}
    q["l2_equals_cos_top3_fraction"] = float(np.mean(
        [retrieval[t["id"]]["l2"][:3] == retrieval[t["id"]]["cos"][:3] for t in test]))
    methods = [m for m in retrieval[test[0]["id"]] if m != "l2"]
    for m in methods:
        q[m] = {}
        for k in KS:
            if len(retrieval[test[0]["id"]][m]) < k:
                continue
            lab = cat = maj = neu_q = neu_n = ln = 0.0
            for t in test:
                nb = [by_id[j] for j in retrieval[t["id"]][m][:k]]
                lab += np.mean([n["label"] == t["label"] for n in nb])
                cat += np.mean([bool(set(n["categories"]) & set(t["categories"])) for n in nb])
                maj += Counter(n["label"] for n in nb).most_common(1)[0][0] == t["label"]
                ln += sum(demo_len(n) for n in nb)
                if t["label"] == "neutral":
                    neu_q += 1
                    neu_n += np.mean([n["label"] == "neutral" for n in nb])
            n = len(test)
            q[m][f"k{k}"] = {"label_agreement": lab / n, "category_agreement": cat / n,
                             "majority_label_accuracy": maj / n, "mean_demo_words": ln / n,
                             "neutral_share_for_neutral_queries": neu_n / max(neu_q, 1)}
    return q


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", default="rest16", choices=DATASETS)
    args = ap.parse_args()
    cfg = DATASETS[args.dataset]
    out_dir = os.path.join(HERE, cfg["out"])
    os.makedirs(out_dir, exist_ok=True)
    reader = parse if cfg["format"] == "semeval16" else parse_seg
    train, tr_stats = reader(os.path.join(DATA, cfg["train"]), "train")
    test, te_stats = reader(os.path.join(DATA, cfg["test"]), "test")

    for name, rows in (("train", train), ("test", test)):
        with open(os.path.join(out_dir, f"{name}.jsonl"), "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")

    rpath = os.path.join(out_dir, "retrieval.json")
    existing = json.load(open(rpath)) if os.path.exists(rpath) else None
    retrieval, timing, norms = build_retrieval(train, test, existing)
    with open(rpath, "w", encoding="utf-8") as f:
        json.dump(retrieval, f)
    q = quality(train, test, retrieval, timing, norms)
    with open(os.path.join(out_dir, "retrieval_quality.json"), "w") as f:
        json.dump(q, f, indent=2)

    # train/test overlap: identical sentences, identical (sentence, aspect) pairs and label agreement
    tr_text = defaultdict(list)
    for i in train:
        tr_text[i["text"]].append(i)
    overlap = []
    for t in test:
        for i in tr_text.get(t["text"], []):
            overlap.append({"test_id": t["id"], "train_id": i["id"], "text": t["text"],
                            "same_aspect": i["aspect"] == t["aspect"], "same_label": i["label"] == t["label"],
                            "retrieved_rank_cos": retrieval[t["id"]]["cos"].index(i["id"])
                            if i["id"] in retrieval[t["id"]]["cos"] else None})
    stats = {"train": tr_stats, "test": te_stats,
             "train_test_identical_sentences": len({o["text"] for o in overlap}),
             "train_test_overlap": overlap}
    with open(os.path.join(out_dir, "stats.json"), "w") as f:
        json.dump(stats, f, indent=2)
    print(json.dumps(stats, indent=2)[:3000])
    print(json.dumps({m: v.get("k3") for m, v in q.items() if isinstance(v, dict) and "k3" in v}, indent=1))


if __name__ == "__main__":
    main()
