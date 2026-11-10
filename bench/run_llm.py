"""Run one LLM over the prompting conditions of the unified ABSA benchmark.

Usage (Colab):  python run_llm.py --model mistral-7b [--dataset lap14] [--conditions a,b,c]
Results are written to results[_<dataset>]/<model>/<condition>.jsonl plus
meta.json and are resumable: a condition whose file already holds every test
id is skipped.
"""
import argparse
import json
import os
import re
import time

HERE = os.path.dirname(os.path.abspath(__file__))
LABEL_RE = re.compile(r"\b(positive|negative|neutral)\b")

DATASETS = {
    "rest16": {"prep": "prepared", "results": "results", "domain": "Restaurant"},
    "lap14": {"prep": "prepared_lap14", "results": "results_lap14", "domain": "Laptop"},
}

MODELS = {
    "gemma-2-2b": "google/gemma-2-2b-it",
    "llama-3.2-3b": "unsloth/Llama-3.2-3B-Instruct",
    "phi-3-mini": "microsoft/Phi-3-mini-4k-instruct",
    "gemma-3-4b": "google/gemma-3-4b-it",
    "qwen2.5-7b": "Qwen/Qwen2.5-7B-Instruct",
    "mistral-7b": "mistralai/Mistral-7B-Instruct-v0.3",
    # unquantized fp16 weights, for the memory/accuracy effect of 4-bit quantization
    "llama-3.2-3b-fp16": "unsloth/Llama-3.2-3B-Instruct",
    "gemma-2-2b-fp16": "google/gemma-2-2b-it",
    "phi-3-mini-fp16": "microsoft/Phi-3-mini-4k-instruct",
    # Gemma-3 with bf16 instead of fp32 compute, for the effect of compute precision
    "gemma-3-4b-bf16": "google/gemma-3-4b-it",
}

# condition -> (demonstration source, k, prompt template, demonstration order)
CONDITIONS = {
    "zero_shot": (None, 0, "A", "sim"),
    "one_shot_fixed": ("fixed1", 1, "A", "sim"),
    "three_shot_fixed": ("fixed3", 3, "A", "sim"),
    "rag_k1": ("cos", 1, "A", "sim"),
    "rag_k2": ("cos", 2, "A", "sim"),
    "rag_k3": ("cos", 3, "A", "sim"),
    "rag_k5": ("cos", 5, "A", "sim"),
    "rag_k8": ("cos", 8, "A", "sim"),
    "rag_textkey_k3": ("text_only", 3, "A", "sim"),
    "random_k3": ("random", 3, "A", "sim"),
    # revision: random control with more seeds and with matched demonstration length
    "random_k3_s1": ("random_s1", 3, "A", "sim"),
    "random_k3_s2": ("random_s2", 3, "A", "sim"),
    "random_k3_s3": ("random_s3", 3, "A", "sim"),
    "random_k3_s4": ("random_s4", 3, "A", "sim"),
    "random_len_k3": ("random_len", 3, "A", "sim"),
    # revision: alternative selection strategies
    "balanced_k3": ("balanced", 3, "A", "sim"),
    "mmr_k3": ("mmr", 3, "A", "sim"),
    "rag_hybrid_k3": ("hybrid", 3, "A", "sim"),
    "rag_bge_k3": ("bge", 3, "A", "sim"),
    "rag_senti_k3": ("senti", 3, "A", "sim"),
    "rag_ce_k3": ("ce", 3, "A", "sim"),
    # revision: demonstration order (most similar placed last, next to the query)
    "rag_rev_k3": ("cos", 3, "A", "rev"),
    # revision: a second prompt template (multi-turn chat, compact instruction)
    "tplB_zero_shot": (None, 0, "B", "sim"),
    "tplB_rag_k3": ("cos", 3, "B", "sim"),
    "tplB_random_k3": ("random", 3, "B", "sim"),
}
FP16_CONDITIONS = ["zero_shot", "rag_k3"]


def instruction(domain):
    return (
        f"Task: Aspect-Based Sentiment Analysis (ABSA) on {domain} Reviews.\n"
        "Determine the sentiment expressed toward the Target Aspect in the sentence.\n"
        "Answer with exactly one word: positive, negative, or neutral. "
        "Do not write any explanation."
    )


INSTRUCTION_B = ("Classify the sentiment that the review expresses toward the given aspect "
                 "as positive, negative or neutral. Reply with the label only.")

# The fixed one-shot example used in the original notebooks (not part of the dataset).
FIXED1 = [{"text": "The food was absolutely delicious, but the service was terrible.",
           "aspect": "food", "label": "positive"}]


def load_jsonl(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f]


def fixed3(train):
    """Three fixed train demonstrations, one per label (shortest sentence of each label)."""
    out = []
    for lab in ("positive", "negative", "neutral"):
        cands = sorted((t for t in train if t["label"] == lab),
                       key=lambda t: (len(t["text"]), t["id"]))
        out.append(cands[0])
    return out


def format_example(e):
    return f'Sentence: "{e["text"]}"\nTarget Aspect: "{e["aspect"]}"\nSentiment: {e["label"]}'


def build_prompt(inst, demos, domain):
    """Template A: one user message with instruction, demonstrations and query."""
    parts = [instruction(domain)]
    if demos:
        parts.append("Examples:\n\n" + "\n\n".join(format_example(d) for d in demos))
        parts.append("Now classify the following:")
    parts.append(f'Sentence: "{inst["text"]}"\nTarget Aspect: "{inst["aspect"]}"\nSentiment:')
    return "\n\n".join(parts)


def build_chat_b(inst, demos):
    """Template B: demonstrations as previous user/assistant turns, compact instruction."""
    def q(e):
        return f'Review: {e["text"]}\nAspect: {e["aspect"]}'
    msgs = []
    for i, d in enumerate(demos):
        msgs.append({"role": "user", "content": (INSTRUCTION_B + "\n\n" if i == 0 else "") + q(d)})
        msgs.append({"role": "assistant", "content": d["label"]})
    msgs.append({"role": "user", "content": ("" if demos else INSTRUCTION_B + "\n\n") + q(inst)})
    return msgs


def parse_label(raw):
    m = LABEL_RE.search(raw.lower())
    return m.group(1) if m else "invalid"


def demos_for(cond, inst, train_by_id, retrieval, fixed_sets):
    src, k, _, order = CONDITIONS[cond]
    if src is None:
        return []
    if src in fixed_sets:
        return fixed_sets[src]
    demos = [train_by_id[i] for i in retrieval[inst["id"]][src][:k]]
    return demos[::-1] if order == "rev" else demos


def all_prompts(test, train, prep, domain, conds):
    """condition -> list of prompts (str for template A, message list for template B)."""
    train_by_id = {t["id"]: t for t in train}
    with open(os.path.join(prep, "retrieval.json")) as f:
        retrieval = json.load(f)
    fixed_sets = {"fixed1": FIXED1, "fixed3": fixed3(train)}
    out = {}
    for c in conds:
        tpl = CONDITIONS[c][2]
        out[c] = [build_prompt(t, demos_for(c, t, train_by_id, retrieval, fixed_sets), domain) if tpl == "A"
                  else build_chat_b(t, demos_for(c, t, train_by_id, retrieval, fixed_sets)) for t in test]
    return out


def environment(hf_id):
    import platform
    import accelerate
    import bitsandbytes
    import torch
    import transformers
    env = {"python": platform.python_version(), "torch": torch.__version__, "cuda": torch.version.cuda,
           "cudnn": torch.backends.cudnn.version(), "transformers": transformers.__version__,
           "bitsandbytes": bitsandbytes.__version__, "accelerate": accelerate.__version__,
           "gpu": torch.cuda.get_device_name(0)}
    try:
        from huggingface_hub import model_info
        env["model_revision"] = model_info(hf_id).sha
    except Exception as e:  # offline or gated
        env["model_revision"] = f"unavailable: {type(e).__name__}"
    return env


def main():
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True, choices=MODELS)
    ap.add_argument("--dataset", default="rest16", choices=DATASETS)
    ap.add_argument("--conditions", default="all")
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--limit", type=int, default=0, help="debug: first N test items")
    args = ap.parse_args()

    cfg = DATASETS[args.dataset]
    prep = os.path.join(HERE, cfg["prep"])
    train = load_jsonl(os.path.join(prep, "train.jsonl"))
    test = load_jsonl(os.path.join(prep, "test.jsonl"))
    if args.limit:
        test = test[:args.limit]
    variant = args.model.endswith("-fp16") or args.model.endswith("-bf16")
    if args.conditions == "all":
        conds = FP16_CONDITIONS if variant else list(CONDITIONS)
    else:
        conds = args.conditions.split(",")
    if args.dataset != "rest16" and "one_shot_fixed" in conds:
        conds.remove("one_shot_fixed")  # the hand-written example is a restaurant sentence
    prompts = all_prompts(test, train, prep, cfg["domain"], conds)

    out_dir = os.path.join(HERE, cfg["results"], args.model)
    os.makedirs(out_dir, exist_ok=True)
    meta_path = os.path.join(out_dir, "meta.json")
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}

    hf_id = MODELS[args.model]
    tok = AutoTokenizer.from_pretrained(hf_id)
    tok.padding_side = "left"
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    # Gemma-3 activations overflow in fp16 (all outputs empty/invalid); the T4 has
    # no native bf16, so its non-quantized parts and 4-bit compute run in fp32.
    # The -bf16 variant measures what emulated bf16 compute does instead.
    if args.model == "gemma-3-4b-bf16":
        dtype = torch.bfloat16
    elif args.model.startswith("gemma-3"):
        dtype = torch.float32
    else:
        dtype = torch.float16
    extra = {"attn_implementation": "eager"} if args.model.startswith("gemma-3") else {}
    quant = None
    if not args.model.endswith("fp16"):
        quant = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                                   bnb_4bit_use_double_quant=True,
                                   bnb_4bit_compute_dtype=dtype)
    torch.cuda.reset_peak_memory_stats()
    t0 = time.perf_counter()
    model = AutoModelForCausalLM.from_pretrained(
        hf_id, quantization_config=quant, torch_dtype=dtype, device_map={"": 0}, **extra)
    model.eval()
    meta.update({
        "hf_id": hf_id,
        "quantization": "nf4-4bit-doublequant" if quant else "fp16",
        "compute_dtype": str(dtype),
        "gpu": torch.cuda.get_device_name(0),
        "load_seconds": time.perf_counter() - t0,
        "model_memory_footprint_gb": model.get_memory_footprint() / 1e9,
        "gpu_allocated_after_load_gb": torch.cuda.memory_allocated() / 1e9,
        "torch": torch.__version__,
        "env": environment(hf_id),
    })
    import transformers
    meta["transformers"] = transformers.__version__
    meta.setdefault("conditions", {})

    def chat(p):
        msgs = [{"role": "user", "content": p}] if isinstance(p, str) else p
        return tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)

    for cond in conds:
        path = os.path.join(out_dir, f"{cond}.jsonl")
        done = {r["id"] for r in load_jsonl(path)} if os.path.exists(path) else set()
        todo = [i for i, t in enumerate(test) if t["id"] not in done]
        if not todo:
            print(f"[{args.model}/{args.dataset}] {cond}: already complete")
            continue
        texts_all = {i: chat(prompts[cond][i]) for i in todo}
        # sort by length so batches pad little; order does not affect greedy outputs
        todo.sort(key=lambda i: len(texts_all[i]))
        torch.cuda.reset_peak_memory_stats()
        gen_time, n_prompt_tok, n_gen_tok = 0.0, 0, 0
        with open(path, "a", encoding="utf-8") as f:
            for b in range(0, len(todo), args.batch):
                idx = todo[b:b + args.batch]
                texts = [texts_all[i] for i in idx]
                enc = tok(texts, return_tensors="pt", padding=True,
                          add_special_tokens=False).to(model.device)
                torch.cuda.synchronize()
                t1 = time.perf_counter()
                with torch.no_grad():
                    out = model.generate(**enc, max_new_tokens=10, do_sample=False,
                                         pad_token_id=tok.pad_token_id)
                torch.cuda.synchronize()
                gen_time += time.perf_counter() - t1
                new = out[:, enc["input_ids"].shape[1]:]
                for j, i in enumerate(idx):
                    raw = tok.decode(new[j], skip_special_tokens=True)
                    ptoks = int(enc["attention_mask"][j].sum())
                    gtoks = int((new[j] != tok.pad_token_id).sum())
                    n_prompt_tok += ptoks
                    n_gen_tok += gtoks
                    f.write(json.dumps({"id": test[i]["id"], "gold": test[i]["label"],
                                        "pred": parse_label(raw), "raw": raw,
                                        "prompt_tokens": ptoks}) + "\n")
                f.flush()
        n = len(todo)
        meta["conditions"][cond] = {
            "n": n, "batch_size": args.batch,
            "seconds_total": gen_time,
            "ms_per_instance": 1e3 * gen_time / n,
            "mean_prompt_tokens": n_prompt_tok / n,
            "generated_tokens_per_second": n_gen_tok / gen_time,
            "peak_gpu_memory_gb": torch.cuda.max_memory_allocated() / 1e9,
        }
        with open(meta_path, "w") as mf:
            json.dump(meta, mf, indent=2)
        acc = sum(r["pred"] == r["gold"] for r in load_jsonl(path)) / len(test)
        print(f"[{args.model}/{args.dataset}] {cond}: acc={acc:.4f}  {1e3*gen_time/n:.0f} ms/inst")
    with open(meta_path, "w") as mf:
        json.dump(meta, mf, indent=2)


if __name__ == "__main__":
    main()
