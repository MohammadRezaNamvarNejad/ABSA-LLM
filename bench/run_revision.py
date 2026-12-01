"""Run every experiment added in the revision, in priority order (resumable).

Usage (Colab, from the bench folder):  python run_revision.py
Each call to run_llm.py skips conditions that are already complete, so the
script can simply be started again after a disconnect.
"""
import subprocess
import sys

MODELS = ["gemma-2-2b", "llama-3.2-3b", "phi-3-mini", "qwen2.5-7b", "mistral-7b", "gemma-3-4b"]
REST16_NEW = ["random_k3_s1", "random_k3_s2", "random_k3_s3", "random_k3_s4", "random_len_k3",
              "balanced_k3", "mmr_k3", "rag_hybrid_k3", "rag_bge_k3", "rag_senti_k3", "rag_ce_k3",
              "rag_rev_k3", "tplB_zero_shot", "tplB_rag_k3", "tplB_random_k3"]
LAP14 = ["zero_shot", "three_shot_fixed", "random_k3", "random_k3_s1", "random_k3_s2", "random_len_k3",
         "rag_k1", "rag_k3", "rag_k8", "balanced_k3", "tplB_zero_shot", "tplB_rag_k3",
         # second round: complete laptop coverage (same conditions as restaurants)
         "random_k3_s3", "random_k3_s4", "rag_k2", "rag_k5", "rag_textkey_k3", "mmr_k3",
         "rag_hybrid_k3", "rag_bge_k3", "rag_senti_k3", "rag_ce_k3", "rag_rev_k3", "tplB_random_k3"]
VARIANTS = ["gemma-2-2b-fp16", "phi-3-mini-fp16", "gemma-3-4b-bf16"]
LAP14_VARIANTS = ["llama-3.2-3b-fp16"] + VARIANTS

JOBS = ([(m, "rest16", REST16_NEW) for m in MODELS]
        + [(m, "lap14", LAP14) for m in MODELS]
        + [(v, "rest16", ["zero_shot", "rag_k3"]) for v in VARIANTS]
        + [(v, "lap14", ["zero_shot", "rag_k3"]) for v in LAP14_VARIANTS])


def main():
    only = set(sys.argv[1:])
    for model, ds, conds in JOBS:
        if only and model not in only and ds not in only:
            continue
        print(f"=== {model} / {ds}", flush=True)
        r = subprocess.run([sys.executable, "run_llm.py", "--model", model, "--dataset", ds,
                            "--conditions", ",".join(conds)])
        if r.returncode:
            print(f"!!! {model}/{ds} exited with {r.returncode}; continuing", flush=True)


if __name__ == "__main__":
    main()
