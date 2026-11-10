# ABSA-LLM: Does similarity-based demonstration retrieval help in-context ABSA?

Code, data splits, demonstration selections and model outputs for the paper

> **Does Similarity-Based Demonstration Retrieval Help In-Context Aspect-Based Sentiment Classification? A Controlled Evaluation with Quantized Small Language Models**
> M. R. Namvarnejad and B. Masoumi, Islamic Azad University, Qazvin Branch.

The task is aspect-term sentiment classification (ATSC): given a sentence and an aspect term that occurs in it, predict `positive`, `negative` or `neutral`. No model is fine-tuned. Every model gets the same prompt template, decoding settings and output parser, and only the in-context demonstrations change between conditions.

## Datasets

| Dataset | Source | Train | Test | Test neutral |
|---|---|---|---|---|
| `rest16` | SemEval-2016 Task 5, restaurants, subtask 1 (official train and gold test XML) | 1714 | 601 | 28 |
| `lap14` | SemEval-2014 Task 4, laptops (ABSA-PyTorch `.seg` release, conflict labels removed) | 2328 | 638 | 169 |

Demonstrations are only ever drawn from the training split, and the retrieval index never contains a test instance. `bench/prepared*/stats.json` lists the filtering counts and the train/test sentence overlaps. Each dataset has exactly one test sentence that also occurs in its training split, with the same aspect and label. The analysis reports every score both with and without that sentence.

## Conditions

| Group | Conditions |
|---|---|
| No demonstrations | `zero_shot`, `tplB_zero_shot` |
| Fixed | `one_shot_fixed` (restaurants only), `three_shot_fixed` (one example per class) |
| Random | `random_k3` (seed 42) plus seeds 1–4 (`random_k3_s1` … `_s4`), and `random_len_k3`, which matches the retrieved demonstrations in length |
| Similarity retrieval | `rag_k{1,2,3,5,8}` (all-MiniLM-L6-v2 with cosine similarity over `Sentence | Target Aspect`), `rag_textkey_k3` (sentence-only key), `rag_rev_k3` (reversed order) |
| Other selection strategies | `balanced_k3` (nearest example of each class), `mmr_k3` (diversity-aware), `rag_hybrid_k3` (cosine plus aspect overlap), `rag_bge_k3` (BGE-base encoder), `rag_senti_k3` (sentiment-tuned encoder), `rag_ce_k3` (cross-encoder re-ranking) |
| Second prompt template | `tplB_zero_shot`, `tplB_rag_k3`, `tplB_random_k3` (multi-turn chat format with a compact instruction) |

Models: Gemma-2-2B-it, Llama-3.2-3B-Instruct, Phi-3-mini-4k-instruct, Gemma-3-4B-it, Qwen2.5-7B-Instruct and Mistral-7B-Instruct-v0.3. All are run with 4-bit NF4 weights on one NVIDIA T4 (16 GB). Unquantized fp16 runs of Llama-3.2-3B, Gemma-2-2B and Phi-3-mini measure the effect of quantization. Gemma-3-4B is computed in fp32, because fp16 gives empty outputs; a bf16 variant is included for comparison. A partial zero-shot run of Gemini-3.1-Flash-Lite is also included.

## Reproducing

```bash
pip install -U transformers accelerate bitsandbytes sentence-transformers faiss-cpu scikit-learn scipy pandas
cd bench
python prepare_data.py --dataset rest16      # writes prepared/ (extends retrieval.json without changing existing selections)
python prepare_data.py --dataset lap14       # writes prepared_lap14/
python run_llm.py --model gemma-2-2b --dataset rest16            # all conditions; resumable
python run_revision.py                                           # every revision experiment, in order
python analyze.py --dataset rest16 && python analyze.py --dataset lap14
```

Gated models (Gemma, Mistral) need a Hugging Face token in the `HF_TOKEN` environment variable. `bench/ABSA_benchmark.ipynb` runs the same steps in Google Colab.

Each `results*/<model>/meta.json` records:
- library versions (Python, PyTorch, CUDA, Transformers, bitsandbytes, Accelerate);
- the GPU;
- the exact Hugging Face model revision;
- load time;
- weight memory;
- per-condition latency, prompt length and peak GPU memory.

Latency is the wall-clock time of `model.generate` only. CUDA is synchronized before and after each batch of 8 left-padded prompts; tokenization and parsing are excluded.

## Layout

```
bench/
  prepare_data.py     data filtering, demonstration selection, retrieval-quality statistics
  run_llm.py          prompting conditions, templates, generation, timing
  run_revision.py     runs all revision experiments (resumable)
  run_gemini.py       Gemini API counterpart
  analyze.py          metrics, bootstrap CIs, McNemar/Holm tests, seed aggregates, error analysis
  prepared*/          train/test instances, demonstration selections, statistics
  results*/           one JSONL per model and condition (id, gold, prediction, raw output, prompt tokens)
  analysis*/          summary, tests, seeds, neutral-class and error-analysis tables
data/                 SemEval source files
paper/                manuscript sources (docx builder)
legacy notebooks      *_RAG.ipynb: exploratory notebooks of the first version (not used for the paper)
```

## Citation

Please also cite the datasets:

- M. Pontiki et al., "SemEval-2016 Task 5: Aspect based sentiment analysis," SemEval 2016.
- M. Pontiki et al., "SemEval-2014 Task 4: Aspect based sentiment analysis," SemEval 2014.
