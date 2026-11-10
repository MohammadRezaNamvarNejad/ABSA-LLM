"""Gemini counterpart of run_llm.py (same prompts, same parser, same test set).

Free-tier quotas are small, so the run is resumable and only a subset of
conditions is evaluated by default.  Usage:
    GEMINI_API_KEY=... python run_gemini.py
"""
import argparse
import json
import os
import time

from run_llm import HERE, CONDITIONS, all_prompts, load_jsonl, parse_label

PREP = os.path.join(HERE, "prepared")

DEFAULT_CONDS = "zero_shot,one_shot_fixed,rag_k3,random_k3"


def main():
    import httpx
    from google import genai
    from google.genai import errors, types

    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="gemini-3.1-flash-lite")
    ap.add_argument("--conditions", default=DEFAULT_CONDS)
    ap.add_argument("--sleep", type=float, default=4.5, help="seconds between calls")
    ap.add_argument("--out", default=os.path.join(HERE, "results"))
    args = ap.parse_args()

    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    cfg = types.GenerateContentConfig(temperature=0.0, max_output_tokens=10)
    train = load_jsonl(os.path.join(PREP, "train.jsonl"))
    test = load_jsonl(os.path.join(PREP, "test.jsonl"))
    prompts = all_prompts(test, train, PREP, "Restaurant", args.conditions.split(","))
    out_dir = os.path.join(args.out, args.model)
    os.makedirs(out_dir, exist_ok=True)

    for cond in args.conditions.split(","):
        assert cond in CONDITIONS, cond
        path = os.path.join(out_dir, f"{cond}.jsonl")
        done = {r["id"] for r in load_jsonl(path)} if os.path.exists(path) else set()
        with open(path, "a", encoding="utf-8") as f:
            for i, inst in enumerate(test):
                if inst["id"] in done:
                    continue
                for attempt in range(10):
                    try:
                        t0 = time.perf_counter()
                        resp = client.models.generate_content(
                            model=args.model, contents=prompts[cond][i], config=cfg)
                        latency = time.perf_counter() - t0
                        raw = resp.text or ""
                        break
                    except errors.ClientError as e:
                        if e.code == 429 and "PerDay" in str(e):
                            print("daily quota exhausted; rerun later to resume")
                            return
                        if e.code == 403:
                            print("403 forbidden (key revoked or blocked); rerun later to resume")
                            return
                        if e.code != 429:
                            raise
                        time.sleep(30 * (attempt + 1))
                    except errors.ServerError:
                        # 503 "high demand" spikes are short; retry quickly
                        time.sleep(5 * (attempt + 1))
                    except (httpx.HTTPError, OSError):
                        # dropped connections (flaky network / VPN)
                        time.sleep(10 * (attempt + 1))
                else:
                    print("too many retries; rerun later to resume")
                    return
                usage = resp.usage_metadata
                f.write(json.dumps({"id": inst["id"], "gold": inst["label"],
                                    "pred": parse_label(raw), "raw": raw,
                                    "prompt_tokens": getattr(usage, "prompt_token_count", None),
                                    "latency_s": latency}) + "\n")
                f.flush()
                time.sleep(args.sleep)
        rows = load_jsonl(path)
        print(f"{cond}: {len(rows)}/{len(test)} done, "
              f"acc so far={sum(r['pred'] == r['gold'] for r in rows) / len(rows):.4f}")


if __name__ == "__main__":
    main()
