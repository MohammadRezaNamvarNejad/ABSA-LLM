// Builds the revised manuscript (A4, single column, Springer-style headings and captions) from
// bench/analysis*/compact.txt, bench/analysis*/robust.txt, bench/analysis*/precision.csv,
// bench/prepared*/ statistics and the figures made by fig.py.
// Every number in tables and in computed sentences comes from those files; rebuild after new runs.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  AlignmentType, WidthType, BorderStyle, TabStopType, VerticalAlign, ShadingType,
} = require("docx");

// ================================================================ data
const BENCH = path.join(__dirname, "..", "bench");
function loadCompact(file) {
  const out = { S: {}, P: {}, T: {}, R: {}, N: {}, E: {}, Q: [], rho: null };
  let sec = null, ecols = null;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (!p[0]) continue;
    if (p[0].startsWith("#")) {
      sec = p[0];
      if (sec === "#E") ecols = p.slice(3);
      if (sec === "#rho") out.rho = { acc: +p[2], pacc: +p[4], f1: +p[6], pf1: +p[8] };
      continue;
    }
    const n = v => (v === "nan" ? NaN : +v);
    if (sec === "#S") {
      const k = ["acc", "acc_lo", "acc_hi", "acc_slo", "acc_shi", "f1", "f1_lo", "f1_hi", "f1_slo", "f1_shi",
        "Fpos", "Fneg", "Fneu", "Fneu_lo", "Fneu_hi", "Pneu", "Rneu", "inv", "accND", "f1ND", "tok", "ms", "peak", "foot"];
      const o = {}; k.forEach((kk, i) => (o[kk] = n(p[i + 2])));
      out.S[`${p[0]}|${p[1]}`] = o;
    } else if (sec === "#P") {
      const o = {}; ["Ppos", "Rpos", "Pneg", "Rneg", "Pneu", "Rneu"].forEach((kk, i) => (o[kk] = n(p[i + 2])));
      out.P[`${p[0]}|${p[1]}`] = o;
    } else if (sec === "#T") {
      out.T[`${p[0]}|${p[2]}|${p[3]}`] = { m: p[0], a: p[2], b: p[3], fam: p[1], d: n(p[4]), lo: n(p[5]), hi: n(p[6]), df1: n(p[7]), f1lo: n(p[8]),
        f1hi: n(p[9]), aonly: n(p[10]), bonly: n(p[11]), p: n(p[12]), ph: n(p[13]) };
    } else if (sec === "#R") {
      const o = {}; ["n", "mean", "sd", "lo", "hi", "min", "max", "f1mean", "f1sd", "rag", "ragf1"].forEach((kk, i) => (o[kk] = n(p[i + 1])));
      out.R[p[0]] = o;
    } else if (sec === "#N") {
      out.N[`${p[0]}|${p[1]}`] = { n: n(p[2]), F1: n(p[3]), lo: n(p[4]), hi: n(p[5]), P: n(p[6]), R: n(p[7]), d1: n(p[8]) };
    } else if (sec === "#E") {
      const o = {}; ecols.forEach((c, i) => (o[c] = n(p[i + 2])));
      out.E[`${p[0]}|${p[1]}`] = o;
    } else if (sec === "#Q") {
      out.Q.push({ c: p[0], agree: n(p[1]), neu: n(p[2]), words: n(p[3]), acc: n(p[4]), f1: n(p[5]) });
    }
  }
  return out;
}
function loadRobust(file) {
  const out = { POOL: {}, SEED: [], EQ: {}, AG: {}, MEM: {}, nbad: NaN, delta: NaN, B: NaN };
  let sec = null;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (!p[0]) continue;
    if (p[0].startsWith("#")) {
      sec = p[0];
      if (sec === "#DS") { out.B = +p[2].split("=")[1]; out.delta = +p[3].split("=")[1]; }
      if (sec === "#CHECK") out.nbad = +p[2];
      continue;
    }
    if (sec === "#POOL") out.POOL[p[0]] = { d: +p[1], lo: +p[2], hi: +p[3], p: +p[4], ph: +p[5], smin: +p[6], smax: +p[7], npos: +p[8], nneg: +p[9] };
    else if (sec === "#SEED") out.SEED.push({ m: p[0], s: p[1], d: +p[2], p: +p[3], ph: +p[4] });
    else if (sec === "#EQ") out.EQ[`${p[0]}|${p[2]}`] = { d: +p[3], lo90: +p[4], hi90: +p[5], lo95: +p[6], hi95: +p[7], eq: +p[8], gx: +p[9] };
    else if (sec === "#AGREE3") out.AG[p[0]] = { n: +p[1], r: +p[2], z: +p[3], a: +p[4], b: +p[5], p: +p[6] };
    else if (sec === "#MEM") out.MEM[p[0]] = { peak: +p[1], cond: p[2] };
  }
  return out;
}
function loadCsv(file) {
  if (!fs.existsSync(file)) return [];
  const [h, ...rows] = fs.readFileSync(file, "utf8").trim().split(/\r?\n/);
  const cols = h.split(",");
  return rows.filter(Boolean).map(r => {
    const v = r.split(","); const o = {};
    cols.forEach((c, i) => (o[c] = isNaN(+v[i]) ? v[i] : +v[i]));
    return o;
  });
}
const DS = {
  rest16: { ...loadCompact(path.join(BENCH, "analysis", "compact.txt")),
    rob: loadRobust(path.join(BENCH, "analysis", "robust.txt")),
    prec: loadCsv(path.join(BENCH, "analysis", "precision.csv")),
    stats: JSON.parse(fs.readFileSync(path.join(BENCH, "prepared", "stats.json"))),
    qual: JSON.parse(fs.readFileSync(path.join(BENCH, "prepared", "retrieval_quality.json"))),
    name: "Restaurants", short: "Rest16", lc: "restaurants", n: 601 },
  lap14: { ...loadCompact(path.join(BENCH, "analysis_lap14", "compact.txt")),
    rob: loadRobust(path.join(BENCH, "analysis_lap14", "robust.txt")),
    prec: loadCsv(path.join(BENCH, "analysis_lap14", "precision.csv")),
    stats: JSON.parse(fs.readFileSync(path.join(BENCH, "prepared_lap14", "stats.json"))),
    qual: JSON.parse(fs.readFileSync(path.join(BENCH, "prepared_lap14", "retrieval_quality.json"))),
    name: "Laptops", short: "Lap14", lc: "laptops", n: 638 },
};
const MODELS = [
  ["gemma-2-2b", "Gemma-2-2B-it", "Gemma-2-2B", "2.6B", "google/gemma-2-2b-it"],
  ["llama-3.2-3b", "Llama-3.2-3B-Instruct", "Llama-3.2-3B", "3.2B", "meta-llama/Llama-3.2-3B-Instruct"],
  ["phi-3-mini", "Phi-3-mini-4k-instruct", "Phi-3-mini", "3.8B", "microsoft/Phi-3-mini-4k-instruct"],
  ["gemma-3-4b", "Gemma-3-4B-it", "Gemma-3-4B", "4.3B", "google/gemma-3-4b-it"],
  ["qwen2.5-7b", "Qwen2.5-7B-Instruct", "Qwen2.5-7B", "7.6B", "Qwen/Qwen2.5-7B-Instruct"],
  ["mistral-7b", "Mistral-7B-Instruct-v0.3", "Mistral-7B", "7.2B", "mistralai/Mistral-7B-Instruct-v0.3"],
];
const MAINM = MODELS.map(m => m[0]);
const SHORT = Object.fromEntries(MODELS.map(m => [m[0], m[2]]));
const S = (ds, m, c) => DS[ds].S[`${m}|${c}`];
const T = (ds, m, a, b) => DS[ds].T[`${m}|${a}|${b}`];
const avail = (ds, conds) => MAINM.filter(m => conds.every(c => S(ds, m, c)));
const MISSING = [];
const PLAN = ["zero_shot", "three_shot_fixed", "random_k3", "random_k3_s1", "random_k3_s2", "random_k3_s3", "random_k3_s4", "random_len_k3", "rag_k1", "rag_k2", "rag_k3", "rag_k5", "rag_k8", "rag_textkey_k3", "rag_rev_k3", "balanced_k3", "mmr_k3", "rag_hybrid_k3", "rag_bge_k3", "rag_senti_k3", "rag_ce_k3", "tplB_zero_shot", "tplB_rag_k3", "tplB_random_k3"];
for (const ds of Object.keys(DS)) for (const m of MAINM) for (const c of PLAN) if (!S(ds, m, c)) MISSING.push(`${ds}/${m}/${c}`);
for (const ds of Object.keys(DS)) if (DS[ds].rob.nbad !== 0) throw new Error(`consistency check of the paired tests failed for ${ds}`);

// formatting
const f1 = v => (Number.isFinite(v) ? v.toFixed(1) : "–");
const MINUS = "−";
const sgn = v => (!Number.isFinite(v) ? "–" : (Math.round(v * 10) === 0 ? "0.0" : (v > 0 ? "+" : MINUS) + Math.abs(v).toFixed(1)));
const neg = s => String(s).replace(/(^|[\s\[(\/,;])-(?=\d)/g, "$1" + MINUS);
const pf = p => (!Number.isFinite(p) ? "–" : p < 0.001 ? "< 0.001" : p >= 0.995 ? "1.00" : p < 0.1 ? p.toFixed(3) : p.toFixed(2));
const pv = p => (p < 0.001 ? "p < 0.001" : "p = " + pf(p));
const boldLines = s => s.split("\n").map(l => `**${l}**`).join("\n");
const range = arr => { const a = arr.filter(Number.isFinite); return [Math.min(...a), Math.max(...a)]; };
const word = n => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"][n] ?? String(n);
const Word = n => { const w = word(n); return w[0].toUpperCase() + w.slice(1); };
const ci = (lo, hi) => `[${sgn(lo)}, ${sgn(hi)}]`;

function cmp(ds, a, b) {
  const rows = MAINM.map(m => [m, T(ds, m, a, b)]).filter(([, t]) => t);
  const d = rows.map(([, t]) => t.d);
  return {
    rows, n: rows.length, d, min: Math.min(...d), max: Math.max(...d),
    nNeg: d.filter(x => x < 0).length, nPos: d.filter(x => x > 0).length,
    sigNeg: rows.filter(([, t]) => t.ph < 0.05 && t.d < 0).map(([m]) => m),
    sigPos: rows.filter(([, t]) => t.ph < 0.05 && t.d > 0).map(([m]) => m),
  };
}
const names = ms => (ms.length === 0 ? "none" : ms.length === 1 ? SHORT[ms[0]] :
  ms.slice(0, -1).map(m => SHORT[m]).join(", ") + " and " + SHORT[ms[ms.length - 1]]);
const of = (k, n) => `${word(k)} of ${word(n)}`;
const pairsTxt = arr => arr.length === 0 ? "none" : arr.map(([ds, m]) => `${SHORT[m]} on ${DS[ds].lc}`).reduce((s, t, i, a) => s + (i === 0 ? "" : i === a.length - 1 ? (a.length > 2 ? ", and " : " and ") : ", ") + t, "");

// ================================================================ references
const REFS = {
  pontiki16: 'M. Pontiki, D. Galanis, H. Papageorgiou, I. Androutsopoulos, S. Manandhar, M. AL-Smadi, M. Al-Ayyoub, Y. Zhao, B. Qin, O. De Clercq, V. Hoste, M. Apidianaki, X. Tannier, N. Loukachevitch, E. Kotelnikov, N. Bel, S. M. Jiménez-Zafra, and G. Eryiğit, "SemEval-2016 Task 5: Aspect based sentiment analysis," in Proc. 10th Int. Workshop on Semantic Evaluation (SemEval-2016), San Diego, CA, USA, 2016, pp. 19–30.',
  pontiki14: 'M. Pontiki, D. Galanis, J. Pavlopoulos, H. Papageorgiou, I. Androutsopoulos, and S. Manandhar, "SemEval-2014 Task 4: Aspect based sentiment analysis," in Proc. 8th Int. Workshop on Semantic Evaluation (SemEval 2014), Dublin, Ireland, 2014, pp. 27–35.',
  zhangSurvey: 'W. Zhang, X. Li, Y. Deng, L. Bing, and W. Lam, "A survey on aspect-based sentiment analysis: Tasks, methods, and challenges," IEEE Trans. Knowl. Data Eng., vol. 35, no. 11, pp. 11019–11038, 2023.',
  hua: 'Y. C. Hua, P. Denny, J. Wicker, and K. Taskova, "A systematic review of aspect-based sentiment analysis: Domains, methods, and trends," Artif. Intell. Rev., vol. 57, art. no. 296, 2024.',
  tang: 'D. Tang, B. Qin, and T. Liu, "Aspect level sentiment classification with deep memory network," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), Austin, TX, USA, 2016, pp. 214–224.',
  wangAtae: 'Y. Wang, M. Huang, X. Zhu, and L. Zhao, "Attention-based LSTM for aspect-level sentiment classification," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), Austin, TX, USA, 2016, pp. 606–615.',
  sun: 'C. Sun, L. Huang, and X. Qiu, "Utilizing BERT for aspect-based sentiment analysis via constructing auxiliary sentence," in Proc. Conf. North American Chapter of the Association for Computational Linguistics (NAACL-HLT), Minneapolis, MN, USA, 2019, pp. 380–385.',
  brown: 'T. B. Brown et al., "Language models are few-shot learners," in Advances in Neural Information Processing Systems (NeurIPS), vol. 33, 2020, pp. 1877–1901.',
  zhangReality: 'W. Zhang, Y. Deng, B. Liu, S. J. Pan, and L. Bing, "Sentiment analysis in the era of large language models: A reality check," in Findings of the Association for Computational Linguistics: NAACL 2024, Mexico City, Mexico, 2024, pp. 3881–3906.',
  bai: 'Y. Bai, Z. Han, Y. Zhao, H. Gao, Z. Zhang, X. Wang, and M. Hu, "Is compound aspect-based sentiment analysis addressed by LLMs?," in Findings of the Association for Computational Linguistics: EMNLP 2024, Miami, FL, USA, 2024, pp. 7836–7861.',
  smid: 'J. Šmíd, P. Přibáň, and P. Král, "LLaMA-based models for aspect-based sentiment analysis," in Proc. 14th Workshop on Computational Approaches to Subjectivity, Sentiment, & Social Media Analysis (WASSA), Bangkok, Thailand, 2024, pp. 63–70.',
  mughal: 'N. Mughal, G. Mujtaba, S. Shaikh, A. Kumar, and S. M. Daudpota, "Comparative analysis of deep natural networks and large language models for aspect-based sentiment analysis," IEEE Access, vol. 12, pp. 60943–60959, 2024, doi: 10.1109/ACCESS.2024.3386969.',
  hosseini: 'E. Hosseini-Asl, W. Liu, and C. Xiong, "A generative language model for few-shot aspect-based sentiment analysis," in Findings of the Association for Computational Linguistics: NAACL 2022, Seattle, WA, USA, 2022, pp. 770–787.',
  seoh: 'R. Seoh, I. Birle, M. Tak, H.-S. Chang, B. Pinette, and A. Hough, "Open aspect target sentiment classification with natural language prompts," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), 2021, pp. 6311–6322.',
  lewis: 'P. Lewis et al., "Retrieval-augmented generation for knowledge-intensive NLP tasks," in Advances in Neural Information Processing Systems (NeurIPS), vol. 33, 2020, pp. 9459–9474.',
  liuGood: 'J. Liu, D. Shen, Y. Zhang, B. Dolan, L. Carin, and W. Chen, "What makes good in-context examples for GPT-3?," in Proc. Deep Learning Inside Out (DeeLIO 2022): 3rd Workshop on Knowledge Extraction and Integration for Deep Learning Architectures, Dublin, Ireland, 2022, pp. 100–114.',
  rubin: 'O. Rubin, J. Herzig, and J. Berant, "Learning to retrieve prompts for in-context learning," in Proc. Conf. North American Chapter of the Association for Computational Linguistics (NAACL-HLT), Seattle, WA, USA, 2022, pp. 2655–2671.',
  min: 'S. Min, X. Lyu, A. Holtzman, M. Artetxe, M. Lewis, H. Hajishirzi, and L. Zettlemoyer, "Rethinking the role of demonstrations: What makes in-context learning work?," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), Abu Dhabi, UAE, 2022, pp. 11048–11064.',
  zhao: 'Z. Zhao, E. Wallace, S. Feng, D. Klein, and S. Singh, "Calibrate before use: Improving few-shot performance of language models," in Proc. 38th Int. Conf. Machine Learning (ICML), PMLR vol. 139, 2021, pp. 12697–12706.',
  lu: 'Y. Lu, M. Bartolo, A. Moore, S. Riedel, and P. Stenetorp, "Fantastically ordered prompts and where to find them: Overcoming few-shot prompt order sensitivity," in Proc. 60th Annu. Meeting of the Association for Computational Linguistics (ACL), Dublin, Ireland, 2022, pp. 8086–8098.',
  lostMiddle: 'N. F. Liu, K. Lin, J. Hewitt, A. Paranjape, M. Bevilacqua, F. Petroni, and P. Liang, "Lost in the middle: How language models use long contexts," Trans. Assoc. Comput. Linguistics, vol. 12, pp. 157–173, 2024.',
  jian: 'Z. Jian, Y. Chen, J. Li, S. Wang, X. Zeng, J. Yao, X. An, and Q. Wu, "SimRP: Syntactic and semantic similarity retrieval prompting enhances aspect sentiment quad prediction," in Proc. 39th AAAI Conf. Artificial Intelligence (AAAI-25), vol. 39, no. 23, 2025, pp. 24248–24256, doi: 10.1609/aaai.v39i23.34601.',
  wangRetr: 'Q. Wang, H. Xu, K. Ding, B. Liang, and R. Xu, "In-context example retrieval from multi-perspectives for few-shot aspect-based sentiment analysis," in Proc. Joint Int. Conf. Computational Linguistics, Language Resources and Evaluation (LREC-COLING 2024), Torino, Italy, 2024, pp. 8975–8985.',
  faima: 'S. Yang, X. Jiang, H. Zhao, W. Zeng, H. Liu, and Y. Jia, "FaiMA: Feature-aware in-context learning for multi-domain aspect-based sentiment analysis," in Proc. Joint Int. Conf. Computational Linguistics, Language Resources and Evaluation (LREC-COLING 2024), Torino, Italy, 2024, pp. 7089–7100.',
  mathebula: 'M. Mathebula, A. Modupe, and V. Marivate, "Fine-tuning retrieval-augmented generation with an auto-regressive language model for sentiment analysis in financial reviews," Applied Sciences, vol. 14, no. 23, art. no. 10782, 2024.',
  int8: 'T. Dettmers, M. Lewis, Y. Belkada, and L. Zettlemoyer, "LLM.int8(): 8-bit matrix multiplication for transformers at scale," in Advances in Neural Information Processing Systems (NeurIPS), vol. 35, 2022.',
  qlora: 'T. Dettmers, A. Pagnoni, A. Holtzman, and L. Zettlemoyer, "QLoRA: Efficient finetuning of quantized LLMs," in Advances in Neural Information Processing Systems (NeurIPS), vol. 36, 2023.',
  gptq: 'E. Frantar, S. Ashkboos, T. Hoefler, and D. Alistarh, "GPTQ: Accurate post-training quantization for generative pre-trained transformers," in Proc. 11th Int. Conf. Learning Representations (ICLR), 2023.',
  sbert: 'N. Reimers and I. Gurevych, "Sentence-BERT: Sentence embeddings using Siamese BERT-networks," in Proc. Conf. Empirical Methods in Natural Language Processing and 9th Int. Joint Conf. Natural Language Processing (EMNLP-IJCNLP), Hong Kong, China, 2019, pp. 3982–3992.',
  minilm: 'W. Wang, F. Wei, L. Dong, H. Bao, N. Yang, and M. Zhou, "MiniLM: Deep self-attention distillation for task-agnostic compression of pre-trained transformers," in Advances in Neural Information Processing Systems (NeurIPS), vol. 33, 2020, pp. 5776–5788.',
  bge: 'S. Xiao, Z. Liu, P. Zhang, N. Muennighoff, D. Lian, and J.-Y. Nie, "C-Pack: Packed resources for general Chinese embeddings," in Proc. 47th Int. ACM SIGIR Conf. Research and Development in Information Retrieval, Washington, DC, USA, 2024, pp. 641–649.',
  timelms: 'D. Loureiro, F. Barbieri, L. Neves, L. Espinosa Anke, and J. Camacho-Collados, "TimeLMs: Diachronic language models from Twitter," in Proc. 60th Annu. Meeting of the Association for Computational Linguistics: System Demonstrations, Dublin, Ireland, 2022, pp. 251–260.',
  nogueira: 'R. Nogueira and K. Cho, "Passage re-ranking with BERT," arXiv:1901.04085, 2019.',
  mmr: 'J. Carbonell and J. Goldstein, "The use of MMR, diversity-based reranking for reordering documents and producing summaries," in Proc. 21st Annu. Int. ACM SIGIR Conf. Research and Development in Information Retrieval, Melbourne, Australia, 1998, pp. 335–336.',
  faiss: 'J. Johnson, M. Douze, and H. Jégou, "Billion-scale similarity search with GPUs," IEEE Trans. Big Data, vol. 7, no. 3, pp. 535–547, 2021.',
  transformers: 'T. Wolf et al., "Transformers: State-of-the-art natural language processing," in Proc. Conf. Empirical Methods in Natural Language Processing: System Demonstrations, 2020, pp. 38–45.',
  gemma2: 'Gemma Team, "Gemma 2: Improving open language models at a practical size," Google DeepMind, Tech. Rep., 2024.',
  gemma3: 'Gemma Team, "Gemma 3 technical report," Google DeepMind, Tech. Rep., 2025.',
  llama3: 'A. Grattafiori et al., "The Llama 3 herd of models," Meta AI, Tech. Rep., 2024.',
  phi3: 'M. Abdin et al., "Phi-3 technical report: A highly capable language model locally on your phone," Microsoft, Tech. Rep., 2024.',
  qwen25: 'Qwen Team, "Qwen2.5 technical report," Alibaba Group, Tech. Rep., 2024.',
  mistral: 'A. Q. Jiang et al., "Mistral 7B," Mistral AI, Tech. Rep., 2023.',
  mcnemar: 'Q. McNemar, "Note on the sampling error of the difference between correlated proportions or percentages," Psychometrika, vol. 12, no. 2, pp. 153–157, 1947.',
  dietterich: 'T. G. Dietterich, "Approximate statistical tests for comparing supervised classification learning algorithms," Neural Computation, vol. 10, no. 7, pp. 1895–1923, 1998.',
  holm: 'S. Holm, "A simple sequentially rejective multiple test procedure," Scand. J. Statist., vol. 6, no. 2, pp. 65–70, 1979.',
  efron: 'B. Efron and R. J. Tibshirani, An Introduction to the Bootstrap. New York, NY, USA: Chapman & Hall, 1993.',
  dror: 'R. Dror, G. Baumer, S. Shlomov, and R. Reichart, "The hitchhiker\'s guide to testing statistical significance in natural language processing," in Proc. 56th Annu. Meeting of the Association for Computational Linguistics (ACL), Melbourne, Australia, 2018, pp. 1383–1392.',
  schuirmann: 'D. J. Schuirmann, "A comparison of the two one-sided tests procedure and the power approach for assessing the equivalence of average bioavailability," J. Pharmacokinet. Biopharm., vol. 15, no. 6, pp. 657–680, 1987.',
  lakens: 'D. Lakens, "Equivalence tests: A practical primer for t tests, correlations, and meta-analyses," Soc. Psychol. Personal. Sci., vol. 8, no. 4, pp. 355–362, 2017.',
};
const order = [];
function cite(keys) {
  const nums = keys.split(",").map(k => k.trim()).map(k => {
    if (!REFS[k]) throw new Error("unknown ref " + k);
    if (!order.includes(k)) order.push(k);
    return order.indexOf(k) + 1;
  });
  return "[" + nums.join(", ") + "]";
}

// ================================================================ layout helpers
const FONT = "Times New Roman";
const SZ = 22; // 11 pt body
const TW = 9070; // text width (A4, 2.5 cm margins), twips
const LINE240 = 276; // 1.15 line spacing
function runs(text, base = {}) {
  // inline markup: **bold**, *italic*, [@a,b] citations, _{sub}, ^{sup}
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\[@[^\]]+\]|_\{[^}]+\}|\^\{[^}]+\})/g;
  let last = 0, m;
  const push = (t, o = {}) => out.push(new TextRun({ text: t, font: FONT, size: SZ, ...base, ...o }));
  while ((m = re.exec(text))) {
    if (m.index > last) push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) push(t.slice(2, -2), { bold: true });
    else if (t.startsWith("[@")) push(cite(t.slice(2, -1)));
    else if (t.startsWith("_{")) push(t.slice(2, -1), { subScript: true });
    else if (t.startsWith("^{")) push(t.slice(2, -1), { superScript: true });
    else push(t.slice(1, -1), { italics: true });
    last = m.index + t.length;
  }
  if (last < text.length) push(text.slice(last));
  return out;
}
const body = (text, opt = {}) => new Paragraph({
  children: runs(text, opt.run || {}),
  alignment: opt.align || AlignmentType.JUSTIFIED,
  indent: opt.noIndent ? undefined : { firstLine: 340 },
  spacing: { after: opt.after ?? 60, before: opt.before ?? 0, line: LINE240 },
  keepNext: opt.keepNext,
});
let secNo = 0, subNo = 0;
const section = (title, numbered = true) => {
  subNo = 0;
  const label = numbered ? `${++secNo} ` : "";
  return new Paragraph({
    children: [new TextRun({ text: label + title, bold: true, font: FONT, size: 26 })],
    spacing: { before: 320, after: 140 }, keepNext: true,
  });
};
const sub = title => new Paragraph({
  children: [new TextRun({ text: `${secNo}.${++subNo} ${title}`, bold: true, font: FONT, size: SZ })],
  spacing: { before: 200, after: 80 }, keepNext: true,
});
const bullet = (text, lead = "•") => new Paragraph({
  children: [new TextRun({ text: lead + "\t", font: FONT, size: SZ }), ...runs(text)],
  alignment: AlignmentType.JUSTIFIED,
  indent: { left: 400, hanging: 300 }, tabStops: [{ type: TabStopType.LEFT, position: 400 }],
  spacing: { after: 40, line: LINE240 },
});
let eqNo = 0;
const eq = text => new Paragraph({
  children: [new TextRun({ text: "\t", font: FONT, size: SZ }), ...runs(text), new TextRun({ text: `\t(${++eqNo})`, font: FONT, size: SZ })],
  tabStops: [{ type: TabStopType.CENTER, position: TW / 2 }, { type: TabStopType.RIGHT, position: TW }],
  spacing: { before: 80, after: 80 },
});

const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const LINE = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
const THIN = { style: BorderStyle.SINGLE, size: 2, color: "808080" };
const TAB = {}; // key -> number, so text can refer to tables before they appear
const tref = key => { if (!TAB[key]) TAB[key] = Object.keys(TAB).length + 1; return "Table " + TAB[key]; };
// number tables in the order in which they are placed in the document
["prior", "data", "models", "main", "tests", "seeds", "bounds", "quality", "tpl", "perclass", "errors", "prec", "eff"].forEach(tref);
const FIG = {};
const fref = key => { if (!FIG[key]) FIG[key] = Object.keys(FIG).length + 1; return "Fig. " + FIG[key]; };
["k", "strat", "quality"].forEach(fref);
const tableCaption = (key, title) => new Paragraph({
  children: [new TextRun({ text: `Table ${TAB[key]} `, bold: true, font: FONT, size: 18 }), ...runs(title, { size: 18 })],
  spacing: { before: 200, after: 80 }, keepNext: true, keepLines: true,
});
function table(header, data, widths, opt = {}) {
  const tot0 = widths.reduce((a, b) => a + b, 0);
  const W = widths.map(w => Math.round(w * TW / tot0));
  const fsz = opt.size || 16;
  const mk = (txt, i, isHead, rIdx, nRows) => new TableCell({
    width: { size: W[i], type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 20, bottom: 20, left: 60, right: 60 },
    borders: {
      top: isHead ? LINE : (opt.groupStarts && opt.groupStarts.includes(rIdx) ? THIN : NONE),
      bottom: isHead || rIdx === nRows - 1 ? LINE : NONE, left: NONE, right: NONE,
    },
    shading: opt.shadeRows && opt.shadeRows.includes(rIdx) && !isHead ? { type: ShadingType.CLEAR, fill: "EDEDED", color: "auto" } : undefined,
    children: String(txt).split("\n").map(line => new Paragraph({
      children: runs(neg(line), { size: fsz, bold: isHead || undefined }),
      alignment: i === 0 && !opt.centerFirst ? AlignmentType.LEFT : AlignmentType.CENTER,
      keepNext: isHead || rIdx >= nRows - 2 || nRows <= 8 || undefined,
    })),
  });
  return new Table({
    width: { size: TW, type: WidthType.DXA }, columnWidths: W, alignment: AlignmentType.CENTER,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: header.map((h, i) => mk(h, i, true, -1, data.length)) }),
      ...data.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => mk(c, i, false, ri, data.length)) })),
    ],
  });
}
const note = text => new Paragraph({ children: runs(text, { size: 16 }), alignment: AlignmentType.JUSTIFIED, spacing: { before: 60, after: 200 } });
function figure(key, file, w, h, caption) {
  return [
    new Paragraph({ children: [new ImageRun({ type: "png", data: fs.readFileSync(path.join(__dirname, file)), transformation: { width: w, height: h } })],
      alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160 } }),
    new Paragraph({ children: [new TextRun({ text: `Fig. ${FIG[key]} `, bold: true, font: FONT, size: 18 }), ...runs(caption, { size: 18 })],
      alignment: AlignmentType.JUSTIFIED, spacing: { before: 60, after: 240 } }),
  ];
}
function box(lines, size = 16) {
  return new Table({
    width: { size: TW, type: WidthType.DXA }, columnWidths: [TW],
    rows: [new TableRow({ cantSplit: true, children: [new TableCell({
      width: { size: TW, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 140, right: 140 },
      borders: { top: LINE, bottom: LINE, left: LINE, right: LINE },
      children: lines.map(t => new Paragraph({ children: [new TextRun({ text: t, font: "Courier New", size })] })),
    })] })],
  });
}

// ================================================================ derived numbers
const R16 = "rest16", L14 = "lap14", BOTH = [R16, L14];
const H = {};
for (const ds of BOTH) {
  H[ds] = {
    h1: cmp(ds, "rag_k3", "zero_shot"),
    h2r: cmp(ds, "rag_k3", "random_k3"), h2l: cmp(ds, "rag_k3", "random_len_k3"), h2f: cmp(ds, "rag_k3", "three_shot_fixed"),
    k: cmp(ds, "rag_k8", "rag_k1"), h4: cmp(ds, "balanced_k3", "rag_k3"), h5: cmp(ds, "tplB_rag_k3", "tplB_zero_shot"),
  };
}
const zsRange = ds => range(avail(ds, ["zero_shot"]).map(m => S(ds, m, "zero_shot").acc));
const q16 = DS.rest16.qual, q14 = DS.lap14.qual;
const pctq = v => (100 * v).toFixed(1);
const lat = MAINM.map(m => S(R16, m, "rag_k3").ms / S(R16, m, "zero_shot").ms - 1).filter(Number.isFinite);
const latMin = Math.round(100 * Math.min(...lat)), latMax = Math.round(100 * Math.max(...lat));
const st16 = DS.rest16.stats, st14 = DS.lap14.stats;
const precAll = [...DS.rest16.prec.map(r => ({ ...r, ds: R16 })), ...DS.lap14.prec.map(r => ({ ...r, ds: L14 }))];
const fp16All = precAll.filter(r => r.variant.endsWith("fp16"));
const precZ = DS.rest16.prec.find(r => r.variant === "llama-3.2-3b-fp16" && r.condition === "zero_shot");
const precRange = { mem: [Math.round(100 * Math.min(...fp16All.map(r => 1 - r.foot_base / r.foot_var))), Math.round(100 * Math.max(...fp16All.map(r => 1 - r.foot_base / r.foot_var)))],
  d: [Math.min(...fp16All.map(r => 100 * r.dacc)), Math.max(...fp16All.map(r => 100 * r.dacc))] };
const tplBbetter = ds => avail(ds, ["zero_shot", "tplB_zero_shot"]).filter(m => S(ds, m, "tplB_zero_shot").acc > S(ds, m, "zero_shot").acc);
const rho = DS.rest16.rho, rhoL = DS.lap14.rho;
const ALT = ["rag_bge_k3", "rag_senti_k3", "rag_ce_k3", "rag_hybrid_k3", "mmr_k3", "rag_textkey_k3", "rag_rev_k3"];
const ALTNAME = { rag_bge_k3: "BGE", rag_senti_k3: "the sentiment-tuned encoder", rag_ce_k3: "the cross-encoder", rag_hybrid_k3: "the hybrid score", mmr_k3: "MMR", rag_textkey_k3: "the sentence key", rag_rev_k3: "the reversed order" };
const altSig = [];
for (const ds of BOTH) for (const m of MAINM) for (const c of ALT) { const t = T(ds, m, c, "rag_k3"); if (t && t.ph < 0.05) altSig.push({ ds, m, c, t }); }
const altRange = ds => range(MAINM.flatMap(m => ALT.map(c => T(ds, m, c, "rag_k3")?.d)).filter(Number.isFinite));
// pooled random seeds and bounded-effect analysis
const POOL = (ds, m) => DS[ds].rob.POOL[m];
const EQ = (ds, m, b) => DS[ds].rob.EQ[`${m}|${b}`];
const DELTA = DS.rest16.rob.delta, NBOOT = DS.rest16.rob.B;
const combos = BOTH.flatMap(ds => MAINM.map(m => [ds, m]));
const poolPos = combos.filter(([ds, m]) => POOL(ds, m) && POOL(ds, m).ph < 0.05 && POOL(ds, m).d > 0);
const poolNeg = combos.filter(([ds, m]) => POOL(ds, m) && POOL(ds, m).ph < 0.05 && POOL(ds, m).d < 0);
const gx = b => combos.filter(([ds, m]) => EQ(ds, m, b)?.gx === 1);
const eqv = b => combos.filter(([ds, m]) => EQ(ds, m, b)?.eq === 1);
const notGx = b => combos.filter(([ds, m]) => EQ(ds, m, b) && EQ(ds, m, b).gx !== 1);
// a single Holm correction over all confirmatory tests of both datasets
const confAll = BOTH.flatMap(ds => Object.values(DS[ds].T).filter(t => t.fam === "conf" && MAINM.includes(t.m)).map(t => ({ ...t, ds })));
(() => {
  const ps = confAll.map(t => t.p), idx = ps.map((_, i) => i).sort((a, b) => ps[a] - ps[b]);
  let run = 0; idx.forEach((i, r) => { run = Math.max(run, (ps.length - r) * ps[i]); confAll[i].pg = Math.min(1, run); });
})();
const confSig = confAll.filter(t => t.ph < 0.05), confSigG = confAll.filter(t => t.pg < 0.05);
const h1SigG = confAll.filter(t => t.a === "rag_k3" && t.b === "zero_shot" && t.pg < 0.05);
// direct tests of differences between effects (bench/interactions.py)
const IA = (() => {
  const o = { H5: {}, KG: {}, KP: [], KD: {} }; let sec = null;
  for (const line of fs.readFileSync(path.join(BENCH, "analysis_interactions.txt"), "utf8").split(/\r?\n/)) {
    const p = line.trim().split(/\s+/); if (!p[0]) continue;
    if (p[0].startsWith("#")) { sec = p[0]; continue; }
    if (sec === "#H5") o.H5[`${p[0]}|${p[1]}`] = { a: +p[2], b: +p[3], d: +p[4], lo: +p[5], hi: +p[6], p: +p[7], ph: +p[8] };
    else if (sec === "#KGLOBAL") o.KG[p[0]] = { min: +p[1], max: +p[2], v: +p[3], p: +p[4] };
    else if (sec === "#KPAIR") o.KP.push({ ds: p[0], a: p[1], b: p[2], d: +p[3], lo: +p[4], hi: +p[5], p: +p[6], ph: +p[7] });
    else if (sec === "#KDS") o.KD[p[0]] = { r: +p[1], l: +p[2], d: +p[3], lo: +p[4], hi: +p[5], p: +p[6], ph: +p[7] };
  }
  return o;
})();
const IH5 = (ds, m) => IA.H5[`${ds}|${m}`];
const h5sig = combos.filter(([ds, m]) => IH5(ds, m).ph < 0.05);
const kpSig = ds => IA.KP.filter(x => x.ds === ds && x.ph < 0.05);
const kdSig = MAINM.filter(m => IA.KD[m].ph < 0.05);
const kdRange = range(MAINM.map(m => IA.KD[m].d)), kdMinPh = Math.min(...MAINM.map(m => IA.KD[m].ph));
// interference subset
const AG = (ds, m) => DS[ds].rob.AG[m];
const agLower = combos.filter(([ds, m]) => AG(ds, m) && AG(ds, m).r < AG(ds, m).z);
const agSig = combos.filter(([ds, m]) => AG(ds, m) && AG(ds, m).r < AG(ds, m).z && AG(ds, m).p < 0.05);
// peak memory of the NF4 runs over both datasets and all conditions
const memNF4 = MAINM.map(m => { const a = DS.rest16.rob.MEM[m], b = DS.lap14.rob.MEM[m]; return a.peak >= b.peak ? { m, ...a, ds: R16 } : { m, ...b, ds: L14 }; });
const memMax = memNF4.reduce((x, y) => (y.peak > x.peak ? y : x));
const memBelow7 = memNF4.filter(x => x.peak < 7);
// combined summaries over the twelve model-dataset combinations
const h1all = { min: Math.min(H[R16].h1.min, H[L14].h1.min), max: Math.max(H[R16].h1.max, H[L14].h1.max),
  sigNeg: H[R16].h1.sigNeg.length + H[L14].h1.sigNeg.length, sigPos: H[R16].h1.sigPos.length + H[L14].h1.sigPos.length, n: H[R16].h1.n + H[L14].h1.n };
const cntWord = n => (n === 1 ? "one combination" : `${word(n)} combinations`);

// ================================================================ title, authors, abstract
const TITLE = "A Controlled Evaluation of Retrieval-Based In-Context Learning for Aspect-Term Sentiment Classification";
const AFFIL = "Department of Computer Engineering and Information Technology, Qa.C., Islamic Azad University, Qazvin, Iran";
const P = (children, opt = {}) => new Paragraph({ children, alignment: opt.align || AlignmentType.LEFT, spacing: { after: opt.after ?? 60, before: opt.before ?? 0, line: opt.line } });
const TR = (text, o = {}) => new TextRun({ text, font: FONT, size: SZ, ...o });
const front = [
  P([TR("ORIGINAL ARTICLE", { size: 18, bold: true, color: "555555" })], { after: 200 }),
  P([TR(TITLE, { size: 34, bold: true })], { after: 280, line: 360 }),
  P([TR("Mohammad Reza Namvarnejad"), TR("1", { superScript: true }), TR(" · "), TR("Behrooz Masoumi"), TR("1,*", { superScript: true })], { after: 200 }),
  P([TR("1", { superScript: true, size: 18 }), TR(AFFIL, { size: 18 })], { after: 40 }),
  P([TR("*", { superScript: true, size: 18 }), TR("Corresponding author: Behrooz Masoumi, masoumi@qiau.ac.ir", { size: 18 })], { after: 40 }),
  P([TR("Mohammad Reza Namvarnejad: mohammadreza.namvar@iau.ir", { size: 18 })], { after: 360 }),
];
const h1r = H[R16].h1, h1l = H[L14].h1;
const ABSTRACT = `Similarity-based retrieval of labelled demonstrations is widely used for in-context learning in aspect-based sentiment analysis, but its benefit is rarely separated from the effects of having demonstrations at all and of their number, length and label distribution. This study evaluates retrieval-based in-context learning for aspect-term sentiment classification on SemEval-2016 restaurant and SemEval-2014 laptop reviews with six instruction-tuned open models of 2–8 billion parameters quantized to 4 bits. All conditions share the data split, prompt, decoding and output parser. The controls comprise five random seeds, length-matched random and fixed demonstrations, class-balanced and diversity-aware selection, four alternative retrievers and a second prompt template; differences are assessed with paired bootstrap intervals and Holm-corrected McNemar tests. With three retrieved demonstrations, accuracy changed by ${sgn(h1all.min)} to ${sgn(h1all.max)} points relative to zero-shot prompting; no significant gain was found in any of the ${word(h1all.n)} model–dataset combinations, and ${cntWord(h1all.sigNeg)} showed a significant decrease. Against the five random seeds pooled, retrieval was significantly better in ${cntWord(poolPos.length)} and significantly worse in ${cntWord(poolNeg.length)}. Selection strategies with higher label agreement did not yield higher accuracy. In exploratory tests, the effect of the number of demonstrations differed between models, and the size of the retrieval effect depended on the prompt template in ${cntWord(h5sig.length)}. Within the tested setting, the results provide no evidence of a consistent advantage of similarity-based retrieval over zero-shot prompting or random demonstrations.`;
const abstract = [
  P([TR("Abstract", { bold: true })], { after: 80 }),
  new Paragraph({ children: runs(ABSTRACT, { size: 20 }), alignment: AlignmentType.JUSTIFIED, spacing: { after: 160, line: LINE240 } }),
  new Paragraph({ children: [TR("Keywords ", { bold: true, size: 20 }), TR("Aspect-term sentiment classification · In-context learning · Demonstration selection · Small language models · Quantization · Statistical evaluation", { size: 20 })],
    spacing: { after: 200 } }),
];

// ================================================================ text
const X = [];
X.push(section("Introduction"));
X.push(body(`Aspect-based sentiment analysis (ABSA) identifies the sentiment expressed toward specific aspects of an entity, for example the food or the service of a restaurant [@pontiki16,zhangSurvey]. A single review often contains different opinions about different aspects, which sentence-level classification cannot represent. Supervised neural models, from attention-based recurrent networks [@wangAtae,tang] to fine-tuned BERT [@sun], achieve strong results but require labelled in-domain data and transfer poorly across domains [@hua].`, { noIndent: true }));
X.push(body(`Instruction-tuned large language models (LLMs) can perform the task through in-context learning (ICL), without updating their weights [@brown]. A widely used recipe for improving ICL is to retrieve the labelled training examples that are most similar to the test input and to place them in the prompt as demonstrations [@liuGood,rubin]. In ABSA, this recipe has been extended with trained, multi-perspective and syntax-aware retrievers [@wangRetr,faima,jian]. Three claims are implicit in this line of work: (C1) similar demonstrations help a model beyond what the instruction alone provides; (C2) they help because of their similarity, not merely because demonstrations are present or because the prompt becomes longer; and (C3) adding more retrieved demonstrations helps further.`));
X.push(body(`These claims are rarely tested against the controls that would separate them. Demonstrations mainly communicate the output format and the label space, and their exact content can matter surprisingly little [@min]; ICL is also sensitive to label imbalance and to the order of demonstrations [@zhao,lu]. As Sect. 2 and ${tref("prior")} show, studies that report gains from retrieval in ABSA usually compare it with one random draw or with no demonstrations, rarely match prompt length and seldom test significance. Many of them also address extraction tasks, in which demonstrations teach a complex output format; this is a different mechanism from the one at stake in classification.`));
X.push(body(`**Terminology.** In this paper, *in-context learning* denotes prompting a frozen model with an instruction and, optionally, labelled demonstrations, and *retrieval-based demonstration selection* (retrieval-based ICL, or simply *retrieval*) denotes choosing those demonstrations by their similarity to the query. The term retrieval-augmented generation (RAG) is reserved for the setting of Lewis et al. [@lewis], in which retrieved passages supply knowledge for generation, and it is not used for the conditions studied here. Condition identifiers in the released code keep the prefix rag_ for historical reasons (for example, rag_k3 denotes retrieval with k = 3).`));
X.push(body(`**Hypotheses and research question.** The first two claims are tested as hypotheses and the third is treated as an exploratory question. The task is aspect-term sentiment classification (ATSC) with small open models quantized to 4 bits [@qlora], so that every model fits on one 16 GB GPU:`, { after: 40 }));
X.push(bullet(`**H1 (from C1):** similarity-based retrieval of k = 3 demonstrations improves accuracy over zero-shot prompting.`));
X.push(bullet(`**H2 (from C2):** retrieved demonstrations outperform random demonstrations of the same number (and of matched length) and a fixed set of demonstrations of the same size.`));
X.push(bullet(`**RQ3 (from C3, exploratory):** does the effect of the number of in-context demonstrations on accuracy vary with the model and the dataset? It is examined over k ∈ {1, 2, 3, 5, 8}, with k = 8 vs. k = 1 as the planned comparison.`));
X.push(body(`Two secondary hypotheses address explanations that are often offered when retrieval fails: **H4**, label-aware (class-balanced) selection improves over plain similarity retrieval; and **H5**, the effect of retrieval relative to zero-shot prompting does not depend on the prompt template, tested directly as a template × retrieval interaction.`, { noIndent: true }));
X.push(body(`**Contribution.** The contribution is empirical; no new method is proposed. The study provides:`, { noIndent: true, after: 40 }));
X.push(bullet(`a controlled, leakage-free benchmark on two domains (SemEval-2016 restaurants, SemEval-2014 laptops) in which all models share the data split, prompt, decoding and output parser;`));
X.push(bullet(`controls that separate similarity from the presence, number, length, label distribution and order of demonstrations: five random seeds, length-matched random demonstrations, a fixed three-shot prompt, class-balanced and diversity-aware (MMR) selection, a hybrid semantic-plus-aspect retriever, a stronger general-purpose encoder, a sentiment-tuned encoder and a cross-encoder re-ranker;`));
X.push(bullet(`per-class precision, recall and F1 with class-stratified bootstrap intervals, paired confidence intervals, exact McNemar tests with Holm correction within declared families, a comparison with the pooled random seeds, a bounded-effect (equivalence) analysis that states which effect sizes the data can exclude, and direct tests of differences between effects (template × retrieval interaction, heterogeneity of the effect of k);`));
X.push(bullet(`an error analysis that examines candidate explanations of the observed effects (retrieval quality, class imbalance, label copying, interference, order); and`));
X.push(bullet(`measurements of latency, memory and the effect of 4-bit quantization and compute precision, together with the code, data splits, demonstration selections, raw model outputs and analysis scripts needed to reproduce every number.`));
X.push(body(`The remainder of the paper is organized as follows. Sect. 2 reviews related work, Sect. 3 describes the selection strategies, prompts and statistical analysis, and Sect. 4 the data, models and environment. Sect. 5 reports the results in the order of the hypotheses, Sect. 6 discusses them together with the limitations of the study, and Sect. 7 concludes.`));

X.push(section("Related Work"));
X.push(body(`Prior work is organized here by the question it answers for the hypotheses above rather than by model family. ${tref("prior")} summarizes the studies closest to the present one along the dimensions that matter for a causal reading of “retrieval helps”: task, model type, how demonstrations are selected, how many are used, whether random and fixed controls exist and how results are evaluated statistically.`, { noIndent: true }));
X.push(sub("What Do Demonstrations Contribute to ICL?"));
X.push(body(`Two findings in the general ICL literature pull in opposite directions. Liu et al. [@liuGood] showed that the nearest training examples in an embedding space improve GPT-3 over random examples, and Rubin et al. [@rubin] trained a retriever that improves further. Min et al. [@min], however, found that replacing demonstration labels with random ones often costs little, which suggests that demonstrations mostly convey the format, the label space and the input distribution. The two findings are compatible if the benefit of similarity depends on how much of the task still has to be specified by examples: when the instruction already fixes the label space and the output format, as in three-way sentiment classification, less is left for similar examples to contribute. Two further results make demonstrations a possible source of harm. Zhao et al. [@zhao] showed that the majority label and the last label in a prompt bias predictions, and Lu et al. [@lu] showed that the order of the same demonstrations can change accuracy considerably. Both effects are confounded with similarity in retrieval: the nearest neighbours of a query share its majority class more often, and retrieval also determines the order. A test of C2 therefore needs controls that keep the number, length and label distribution of demonstrations while removing similarity, which motivates the random, length-matched and class-balanced conditions of this study.`, { noIndent: true }));
X.push(sub("LLMs for ABSA"));
X.push(body(`Systematic evaluations agree that LLMs handle sentence- and aspect-level polarity classification well in zero- and few-shot settings but fall behind fine-tuned small models on structured ABSA tasks such as triplet or quadruple extraction [@zhangReality,bai]. In those studies, demonstrations are drawn at random or stratified by class, and results are averaged over three runs without significance tests; they establish the capability gap but do not isolate demonstration selection. Fine-tuning studies close part of the gap: Šmíd et al. [@smid] fine-tuned LLaMA-based models on ABSA and used a fixed set of the first ten training examples for their ICL comparison, and Mughal et al. [@mughal] compared deep neural networks with LLMs. Generative and prompt-based approaches to few-shot ABSA predate instruction-tuned LLMs [@hosseini,seoh]. The common thread is that, for ATSC specifically, zero-shot LLMs are already strong; whether retrieval can still add something is the question asked by H1.`, { noIndent: true }));
X.push(sub("Retrieval of Demonstrations for ABSA"));
X.push(body(`Recent ABSA work goes beyond off-the-shelf sentence encoders. Wang et al. [@wangRetr] train a retriever with contrastive learning that combines overall semantics, syntactic structure and aspect-sentiment semantics, and report gains over random, BM25 and EPR retrieval for joint aspect-sentiment extraction with LLaMA models using four demonstrations; the candidate pool is restricted to 100 training examples, and no significance tests are reported. FaiMA [@faima] retrieves demonstrations with a feature-aware graph module for multi-domain ABSA and fine-tunes LLaMA with them, averaging five seeds; there, the effect of retrieval is entangled with that of instruction tuning. SimRP [@jian] combines syntactic and semantic similarity to construct prompts for aspect sentiment quad prediction, and Mathebula et al. [@mathebula] combine retrieval-augmented generation with fine-tuning for (non-aspect) financial sentiment. Three patterns limit what these studies reveal about the claims above. First, most target extraction tasks, in which demonstrations also teach the output structure, so their gains need not transfer to classification. Second, the random baseline is a single draw that is not matched in length to the retrieved set, so similarity is confounded with prompt length and label distribution. Third, gains of one to a few F1 points are reported without paired tests, although such differences are within the sampling variability of test sets with a few hundred items [@dror]. The present study keeps the task fixed to ATSC, uses five random seeds and a length-matched control, and tests every planned comparison with paired statistics.`, { noIndent: true }));
X.push(sub("Quantized Small Models"));
X.push(body(`Post-training quantization makes LLMs deployable on modest hardware. LLM.int8() [@int8] and GPTQ [@gptq] quantize weights to 8 and 3–4 bits, and QLoRA [@qlora] introduced the 4-bit NormalFloat (NF4) data type with double quantization, which is used here through the bitsandbytes library. ABSA studies with LLMs rarely report whether quantization changes accuracy, although it determines which hardware is needed; it is therefore measured here for several models instead of being assumed harmless.`, { noIndent: true }));
X.push(tableCaption("prior", "Comparison of studies on demonstration selection for (aspect-based) sentiment analysis"));
X.push(table(
  ["Study", "Task", "Model type", "Demonstration selection", "# demos", "Random control", "Fixed control", "Statistical evaluation"],
  [
    [`Liu et al. ${cite("liuGood")}`, "Sentence sentiment (SST-2), not ABSA", "GPT-3 (175B), ICL", "kNN over RoBERTa sentence embeddings", "3", "Yes", "No", "Mean ± SD of 5 random draws; no tests"],
    [`Rubin et al. ${cite("rubin")}`, "Semantic parsing, not ABSA", "GPT-Neo, GPT-J, Codex, ICL", "Trained dense retriever (EPR)", "Up to context", "Yes", "No", "Single runs; no tests"],
    [`Zhang et al. ${cite("zhangReality")}`, "ATSC, ASTE and others", "Flan-T5, Flan-UL2, ChatGPT", "Random, K per sentiment class", "1, 5, 10 per class", "Only random", "No", "Mean of 3 runs; no tests"],
    [`Bai et al. ${cite("bai")}`, "Compound ABSA (triplets, quads)", "GPT-3.5, Llama-3-70B", "Random", "0, 1, 5, 10", "Only random", "No", "Mean of 3 runs; no tests"],
    [`Šmíd et al. ${cite("smid")}`, "ACSA, E2E-ABSA, quads", "LLaMA-2, Orca-2 (ICL and fine-tuned)", "Fixed: first 10 training examples", "10", "No", "Yes", "Mean of 5 seeds (fine-tuning); no tests"],
    [`Wang et al. ${cite("wangRetr")}`, "Aspect–sentiment pair extraction", "LLaMA-7B–30B, GPT-J, Baichuan2, ChatGPT", "Trained multi-perspective retriever", "4", "Yes (1 draw)", "No", "Best of 3 retriever seeds; no tests"],
    [`Yang et al. (FaiMA) ${cite("faima")}`, "Multi-domain ABSA", "LLaMA, instruction-tuned with demonstrations", "Feature-aware graph retrieval", "k", "Yes", "No", "Mean of 5 seeds; no tests"],
    [`Mathebula et al. ${cite("mathebula")}`, "Binary financial sentiment, not ABSA", "Fine-tuned autoregressive LM + RAG", "Dense retrieval", "5", "No", "No", "Single evaluation; no tests"],
    ["This study", "ATSC (restaurants, laptops)", "Six 2–8B open models, 4-bit, ICL only", "Cosine kNN, 4 alternative retrievers, class-balanced, MMR, hybrid", "1–8", "Yes, 5 seeds + length-matched", "Yes", "Stratified bootstrap, paired CIs, McNemar + Holm in declared families, equivalence bounds"],
  ],
  [1430, 1240, 1500, 1640, 700, 900, 640, 2252], { size: 15, shadeRows: [8] }));
X.push(note("ATSC aspect-term sentiment classification; ASTE aspect sentiment triplet extraction; ACSA aspect-category sentiment analysis. “Only random”: random demonstrations are the only selection method, so selection is not compared. SimRP " + cite("jian") + " is discussed in the text but omitted here because its demonstration counts and controls could not be verified from the published version."));

X.push(section("Method"));
X.push(sub("Task Formulation"));
X.push(body(`The task is aspect-term sentiment classification (ATSC). An instance is a pair (*s*, *a*), where *s* = (*w*_{1}, …, *w*_{n}) is a review sentence and *a* = (*w*_{i}, …, *w*_{j}) is an aspect term that occurs explicitly in *s*. The goal is to predict the sentiment polarity *y* ∈ 𝒴 = {positive, negative, neutral} that *s* expresses toward *a*; the aspect span is given.`, { noIndent: true }));
X.push(body(`Let *M*_{θ} be an instruction-tuned LLM whose parameters θ stay frozen. A prompting condition builds a prompt from a template *P*, an instruction *I*, a demonstration sequence *D* = ((*s*_{1}, *a*_{1}, *y*_{1}), …, (*s*_{k}, *a*_{k}, *y*_{k})) drawn from the training set 𝒯, and the query:`));
X.push(eq("ŷ = parse( greedy( *M*_{θ}, *P*(*I*, *D*, *s*, *a*) ) )"));
X.push(body(`where greedy(·) denotes greedy decoding and parse(·) returns the first label word in the output, or *invalid* if none is found; invalid outputs count as errors. Conditions differ only in *D* and, for H5, in *P*.`, { noIndent: true }));
X.push(sub("Demonstration Selection Strategies"));
X.push(body(`Let E(·) be a sentence encoder and *e* = E(“Sentence: *s* | Target Aspect: *a*”) the L2-normalized embedding of the query key; *e*_{t} is the embedding of training instance *t* ∈ 𝒯. The baseline retriever is all-MiniLM-L6-v2 [@sbert,minilm] with an exact FAISS inner-product index [@faiss]:`, { noIndent: true }));
X.push(eq("*D*_{sim} = top-k_{t ∈ 𝒯}  cos(*e*, *e*_{t}),  ordered by decreasing similarity"));
X.push(body(`Because the vectors have unit norm (measured norms ${q16.norms.min.toFixed(7)}–${q16.norms.max.toFixed(7)}), ‖*e* − *e*_{t}‖² = 2 − 2 cos(*e*, *e*_{t}), so Euclidean and cosine retrieval give the same ranking up to floating-point ties (identical top-3 sets for ${pctq(q16.l2_equals_cos_top3_fraction)}% and ${pctq(q14.l2_equals_cos_top3_fraction)}% of restaurant and laptop queries). The other conditions are:`, { noIndent: true, after: 40 }));
X.push(bullet(`**Zero-shot:** *D* = ∅.`));
X.push(bullet(`**Fixed three-shot:** the shortest training sentence of each class, identical for all queries.`));
X.push(bullet(`**Random (k = 3), five seeds:** three training examples drawn uniformly for each query, with seeds 42, 1, 2, 3 and 4.`));
X.push(bullet(`**Length-matched random (k = 3):** for each query, 300 random triples are drawn and the one whose total length (in whitespace tokens) is closest to that of the retrieved top-3 is kept. It matches retrieval in the number and length of demonstrations but not in similarity.`));
X.push(bullet(`**Similarity retrieval** with k ∈ {1, 2, 3, 5, 8}; a variant with the sentence alone as key; and a variant with the order reversed so that the most similar demonstration is adjacent to the query.`));
X.push(bullet(`**Class-balanced (label-aware, at most one per class):** the nearest training example of each class, ordered by similarity, so that every prompt shows one positive, one negative and one neutral example.`));
X.push(bullet(`**Diversity-aware (MMR):** maximal marginal relevance [@mmr] over the 50 nearest candidates with λ = 0.5:`));
X.push(eq("*t*^{*} = argmax_{t ∈ C∖D} [ λ cos(*e*, *e*_{t}) − (1 − λ) max_{d ∈ D} cos(*e*_{t}, *e*_{d}) ]"));
X.push(bullet(`**Hybrid semantic + aspect:** score(*t*) = cos(*e*, *e*_{t}) + 0.3 · J(*a*, *a*_{t}), where J is the Jaccard overlap of the aspect-term tokens.`));
X.push(bullet(`**Alternative encoders:** BGE-base-en-v1.5 [@bge], a stronger general-purpose encoder, and a sentiment-tuned encoder (mean-pooled twitter-roberta-base-sentiment-latest [@timelms]).`));
X.push(bullet(`**Cross-encoder re-ranking:** the 20 nearest MiniLM candidates re-scored jointly with the query by ms-marco-MiniLM-L-6-v2 [@nogueira].`));
X.push(sub("Prompt Templates"));
X.push(body(`Template A, used for all conditions unless stated otherwise, places the instruction, the demonstrations and the query in one user turn of each model’s chat template:`, { noIndent: true, after: 80 }));
X.push(box(["Task: Aspect-Based Sentiment Analysis (ABSA) on <Domain> Reviews.",
  "Determine the sentiment expressed toward the Target Aspect in the sentence.",
  "Answer with exactly one word: positive, negative, or neutral. Do not write any explanation.",
  "[Examples: <demonstrations in the query format, each followed by its label>]",
  "[Now classify the following:]",
  "Sentence: \"<s>\"", "Target Aspect: \"<a>\"", "Sentiment:"]));
X.push(body(`Template B is a multi-turn chat with a compact instruction (“Classify the sentiment that the review expresses toward the given aspect as positive, negative or neutral. Reply with the label only.”). Each demonstration is a user turn (“Review: … / Aspect: …”) followed by an assistant turn that contains only its label, and the query is the final user turn. The two templates therefore differ in three respects at once—the wording of the instruction, the turn structure and the way demonstrations are presented—and these components are not varied separately. Comparisons between templates measure the effect of the alternative template as a whole (H5), not of any single component.`, { before: 120, noIndent: true }));
X.push(sub("Pipeline and Cost"));
X.push(body(`Algorithm 1 summarizes the pipeline. Exact search over *N* training vectors of dimension *d* costs O(*Nd*) per query. On the CPU of the preparation machine, embedding a query took ${q16.timing_cpu_ms_per_query.embed.toFixed(1)} ms and the search ${q16.timing_cpu_ms_per_query.faiss_search.toFixed(2)} ms (*N* = ${st16.train.instances_kept}, *d* = 384), which is negligible compared with generation.`, { noIndent: true, after: 100 }));
const algLines = [
  ["**Algorithm 1** Retrieval-based demonstration selection for ATSC", true],
  ["**Input:** training set 𝒯, query (*s*, *a*), strategy σ, k, template *P*"],
  ["**Output:** label ŷ"],
  ["1: *Index construction (once, training data only)*"],
  ["2:    𝒯 ← Filter(𝒯)   // Sect. 4.1: drop NULL targets, merge duplicate spans, drop target-level conflicts"],
  ["3:    **for** (*s*_{i}, *a*_{i}, *y*_{i}) ∈ 𝒯 **do** add normalize(E(*s*_{i} | *a*_{i})) to the index"],
  ["4: *Inference*"],
  ["5:    *D* ← Select_{σ}(index, normalize(E(*s* | *a*)), k)   // Sect. 3.2"],
  ["6:    *x* ← ChatTemplate(*P*(*I*, *D*, *s*, *a*))"],
  ["7:    *o* ← GreedyDecode(*M*_{θ}, *x*, at most 10 new tokens)"],
  ["8:    **return** ŷ ← parse(*o*)"],
];
X.push(new Table({
  width: { size: TW, type: WidthType.DXA }, columnWidths: [TW],
  rows: [new TableRow({ cantSplit: true, children: [new TableCell({
    width: { size: TW, type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 100, right: 100 },
    borders: { top: LINE, bottom: LINE, left: NONE, right: NONE },
    children: algLines.map(([t, head]) => new Paragraph({ children: runs(t, { size: 18 }),
      border: head ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: "000000", space: 1 } } : undefined })),
  })] })],
}));
X.push(sub("Statistical Analysis"));
X.push(body(`**Metrics and intervals.** Accuracy, macro-F1 and per-class precision, recall and F1 are reported. Confidence intervals (95%) are percentile bootstrap intervals over 2000 resamples of the test set [@efron]; for macro-F1 and per-class F1, a class-stratified bootstrap that keeps the class counts of the test set fixed is used in addition, which avoids resamples with very few neutral items. Differences between two conditions on the same items are reported with a paired bootstrap interval (both conditions resampled with the same indices) for Δaccuracy and Δmacro-F1, where Δ is always the first condition minus the second, and tested with the exact McNemar test [@mcnemar,dietterich]. Intervals are written as [lower, upper] and p values with two decimals (three below 0.1) or as p < 0.001 throughout.`, { noIndent: true }));
X.push(body(`**Families and multiple testing.** Holm correction [@holm] is applied within comparison families that were fixed in the analysis code before the revision conditions were run. Each family is defined per model and dataset, because each statistical statement in this paper has the form “condition a differs from condition b for model m on dataset d”; general conclusions are drawn from the pattern across the ${word(combos.length)} model–dataset combinations rather than from a single pooled test. The *confirmatory* family contains seven planned comparisons: retrieval (k = 3) vs. zero-shot (H1); retrieval vs. random demonstrations (seed 42), length-matched random demonstrations and the fixed three-shot prompt (H2); k = 8 vs. k = 1 (RQ3); class-balanced selection vs. retrieval (H4); and retrieval vs. zero-shot under template B (H5). The k = 8 vs. k = 1 comparison was declared as part of this family and is kept there although RQ3 is interpreted as exploratory, so that the correction of the other tests is not relaxed after the fact. Because a per-combination correction does not control the error rate of the paper as a whole, a single Holm correction over all ${confAll.length} confirmatory tests of both datasets is reported as a check. All other comparisons are *exploratory* and corrected in separate families: (i) each alternative selection strategy vs. retrieval; (ii) each strategy vs. zero-shot; (iii) under template B, retrieval vs. random demonstrations and random demonstrations vs. zero-shot (added in the second revision round); and (iv) retrieval vs. the pooled random seeds (added in the third round, corrected over the six models of a dataset); and (v) the tests of differences between effects described below (added in the fourth round). Exploratory results are labelled as such in the text and in the tables.`));
X.push(body(`**Differences between effects.** A comparison that is significant for one model or template and not significant for another is not a test of the difference between the two effects. Such differences are therefore tested directly (exploratory family (v)). For H5, the per-item difference-in-differences DiD_{i} = (c^{B,retr}_{i} − c^{B,zs}_{i}) − (c^{A,retr}_{i} − c^{A,zs}_{i}), where *c* = 1 for a correct prediction, estimates the template × retrieval interaction on the same items; its 95% interval and two-sided p value come from a paired item bootstrap (5000 resamples), with Holm correction over the six models of a dataset. For RQ3, the effect of k = 8 vs. k = 1 is compared (a) between the six models of a dataset by a permutation test of equal effects, in which the per-item vector of differences is permuted across models and the statistic is the variance of the six mean effects, together with all fifteen pairwise differences of effects (paired bootstrap, Holm over the pairs); and (b) between the two datasets for each model, by an independent bootstrap of the two test sets (Holm over the six models).`));
X.push(body(`**Random seeds.** Seed 42 was the random condition of the original experimental design and is therefore the comparator in the confirmatory family; the four additional seeds quantify how much accuracy depends on which random examples are shown. To compare retrieval with the distribution of all seeds rather than with one draw, the correctness of each test item under random selection is averaged over the five seeds, and Δ_{pool} = acc(retrieval) − mean_{s} acc(random_{s}). Its 95% interval and two-sided p value come from a two-level bootstrap (${NBOOT} resamples) that resamples the test items and, independently, the seeds, so that both the test sample and the choice of seeds contribute to the uncertainty. Each seed is also compared with retrieval separately (McNemar, Holm over the five seeds).`));
X.push(body(`**Absence of evidence and evidence of absence.** A non-significant difference shows only that the data do not demonstrate an effect, not that the effect is zero. To state which effects the data can exclude, the 90% paired bootstrap interval of each primary difference (retrieval vs. zero-shot, pooled random, length-matched random and fixed demonstrations) is compared with a margin of δ = ${DELTA} accuracy points [@schuirmann,lakens]. The margin was fixed in this revision before the analysis was run, but it was not pre-registered; it corresponds to about ${Math.round(DELTA / 100 * DS.rest16.n)}–${Math.round(DELTA / 100 * DS.lap14.n)} test items and to the size of the gains typically reported for demonstration retrieval. If the 90% interval lies inside (−δ, δ), the two conditions are declared equivalent (two one-sided tests at α = 0.05); if only its upper bound lies below δ, a gain of δ or more is rejected at α = 0.05 (one-sided).`));

X.push(section("Experimental Setup"));
X.push(sub("Data and Preprocessing"));
const s16 = st16.train, t16 = st16.test;
X.push(body(`**Restaurants.** The English restaurant data of SemEval-2016 Task 5, Subtask 1 [@pontiki16] are used, with the official training file (ABSA16_Restaurants_Train_SB1_v2.xml) as the demonstration pool and the official gold test file (ABSA16_Restaurants_Test_SB1_GOLD.xml) for evaluation. Each sentence carries zero or more opinions, each with an aspect category, an opinion target (the aspect term with its character offsets) and a polarity. Instances are built in three steps, with counts given as training / test. (1) Opinions whose target is NULL, i.e., implicit aspects without an explicit term, are removed (${s16.removed_null_target} / ${t16.removed_null_target} opinions), because ATSC requires an explicit term. (2) The remaining opinions are grouped by sentence and target offsets, and each group yields one instance. When the same span is annotated more than once under different categories (for example, FOOD#QUALITY and FOOD#PRICES) and all polarities agree, the opinions are merged into one instance with that polarity (${s16.merged_duplicate_category_opinions} / ${t16.merged_duplicate_category_opinions} opinions merged). (3) When the opinions of one span carry different polarities, the target-level label is undefined and the span is removed (${s16.removed_target_level_conflict_spans} spans with ${s16.removed_target_level_conflict_opinions} opinions / ${t16.removed_target_level_conflict_spans} spans with ${t16.removed_target_level_conflict_opinions} opinions). Opinions labelled conflict would also be removed, but the release contains none. Starting from ${s16.opinions_total} / ${t16.opinions_total} opinions, this yields ${s16.instances_kept} / ${t16.instances_kept} instances.`, { noIndent: true }));
X.push(body(`**Laptops.** The laptop data of SemEval-2014 Task 4, Subtask 2 [@pontiki14] are used in the preprocessed release of the ABSA-PyTorch repository (files Laptops_Train.xml.seg and Laptops_Test_Gold.xml.seg), with the official train/test split. Each record contains the sentence with the aspect term masked, the term and its polarity; aspect terms labelled conflict were removed in that release, and SemEval-2014 annotates explicit terms only, so there are no NULL targets. No further filtering is applied, and repeated aspect terms are kept as separate instances as in the source, which yields ${st14.train.instances_kept} / ${st14.test.instances_kept} instances. This domain differs from restaurants in vocabulary and has a much larger neutral class (${(100 * st14.test.label_distribution.neutral / st14.test.instances_kept).toFixed(1)}% of test items vs. ${(100 * st16.test.label_distribution.neutral / st16.test.instances_kept).toFixed(1)}%). The preprocessed files of both datasets are part of the released material.`));
X.push(body(`**Train/test overlap.** Each dataset contains exactly one test sentence that also occurs in its training split, with the same aspect term and the same label (restaurants: “The atmosphere was great.”; laptops: a sentence recommending apple.com). In both cases the duplicate is the top-1 retrieved neighbour of its own test item, so retrieval places the gold answer in the prompt. The official split is kept, and every score is also reported without this item (Sect. 5.8).`));
X.push(tableCaption("data", "Dataset statistics after preprocessing"));
const ld = (s, k) => `${s[k].label_distribution.positive} / ${s[k].label_distribution.negative} / ${s[k].label_distribution.neutral}`;
X.push(table(["", "Rest16 train", "Rest16 test", "Lap14 train", "Lap14 test"], [
  ["Sentences", String(s16.sentences), String(t16.sentences), String(st14.train.sentences), String(st14.test.sentences)],
  ["Instances (aspect terms)", String(s16.instances_kept), String(t16.instances_kept), String(st14.train.instances_kept), String(st14.test.instances_kept)],
  ["Positive / negative / neutral", ld(st16, "train"), ld(st16, "test"), ld(st14, "train"), ld(st14, "test")],
  ["Majority-class accuracy (%)", "", f1(100 * t16.label_distribution.positive / t16.instances_kept), "", f1(100 * st14.test.label_distribution.positive / st14.test.instances_kept)],
  ["Test sentences also in train", "", String(st16.train_test_identical_sentences), "", String(st14.train_test_identical_sentences)],
], [2600, 1200, 1200, 1200, 1200], { size: 15 }));
X.push(note(`Restaurant filtering (train / test): ${s16.removed_null_target} / ${t16.removed_null_target} NULL-target opinions removed; ${s16.merged_duplicate_category_opinions} / ${t16.merged_duplicate_category_opinions} duplicate-category opinions merged; ${s16.removed_target_level_conflict_spans} / ${t16.removed_target_level_conflict_spans} spans with conflicting polarities removed.`));
X.push(sub("Models, Software and Hardware"));
X.push(body(`Six instruction-tuned open models are evaluated: Gemma-2-2B-it [@gemma2], Llama-3.2-3B-Instruct [@llama3], Phi-3-mini-4k-instruct [@phi3], Gemma-3-4B-it [@gemma3], Qwen2.5-7B-Instruct [@qwen25] and Mistral-7B-Instruct-v0.3 [@mistral] (${tref("models")}). All are loaded with 4-bit NF4 weights and double quantization [@qlora] and fp16 computation, except Gemma-3-4B: with fp16 computation it produced only empty outputs, a known overflow issue of Gemma-3 in fp16, so it is computed in fp32 with eager attention, and a bf16-compute variant quantifies the cost of this choice (Sect. 5.9). To measure the effect of quantization, Llama-3.2-3B, Gemma-2-2B and Phi-3-mini are also run unquantized in fp16 for zero-shot prompting and retrieval (k = 3) on both datasets.`, { noIndent: true }));
X.push(body(`All open-model runs used one NVIDIA Tesla T4 GPU (16 GB) in Google Colab with Python 3.13.16, PyTorch 2.14.1 (CUDA 13.0, cuDNN 9.28), Transformers 5.22.1 [@transformers], bitsandbytes 0.50.2 and Accelerate 1.16.0 (1.15.0 for one precision-variant run), as recorded in the environment file stored with every result; sentence-transformers and FAISS (CPU) were used for retrieval. Prompts are processed in batches of 8 with left padding, greedy decoding and at most 10 new tokens. Latency is the wall-clock time of the generate call only, with CUDA synchronized before and after each batch, divided by the batch size; tokenization, retrieval and parsing are excluded. Peak memory is the maximum GPU memory allocated by PyTorch per condition. The Hugging Face revision of each checkpoint is stored with every result file.`));
X.push(tableCaption("models", "Evaluated models and checkpoints"));
const rev = m => { try { return JSON.parse(fs.readFileSync(path.join(BENCH, "results", m, "meta.json"))).env.model_revision.slice(0, 7); } catch { return "–"; } };
const hfid = m => { try { return JSON.parse(fs.readFileSync(path.join(BENCH, "results", m, "meta.json"))).hf_id; } catch { return "–"; } };
X.push(table(["Model", "Parameters", "Hugging Face checkpoint", "Revision", "NF4 weights (GB)"],
  MODELS.map(([m, , n, p]) => [n, p, hfid(m), rev(m), S(R16, m, "zero_shot").foot.toFixed(2)]),
  [1700, 900, 3400, 1100, 1300], { size: 17 }));
X.push(note("Llama-3.2-3B was loaded from an ungated mirror with identical weights. The commercial model Gemini-3.1-Flash-Lite was queried through its API (temperature 0, at most 10 output tokens) only in the zero-shot condition on the first 286 restaurant test items because of free-tier quotas; it serves only as a reference point."));

// ---------------------------------------------------------------- results
X.push(section("Results"));
X.push(body(`Results are reported in the order of the hypotheses. ${tref("main")} gives the main conditions with confidence intervals and ${tref("tests")} the confirmatory paired comparisons. Every LLM condition is far above the majority-class baseline, and a vote over the labels of the retrieved neighbours alone would reach only ${pctq(q16.cos.k3.majority_label_accuracy)}% (restaurants) and ${pctq(q14.cos.k3.majority_label_accuracy)}% (laptops) accuracy at k = 3, so the models do not simply reproduce the labels of their demonstrations.`, { noIndent: true }));
const MAINC = [["zero_shot", "Zero-shot"], ["three_shot_fixed", "Fixed 3-shot"], ["SEEDS", "Random k = 3\n(5 seeds, mean ± SD)"],
  ["random_len_k3", "Random k = 3,\nlength-matched"], ["rag_k3", "Retrieval\nk = 3"], ["balanced_k3", "Class-balanced\nk = 3"]];
X.push(tableCaption("main", "Accuracy and macro-F1 (%) with 95% bootstrap confidence intervals"));
const mainRows = [], groupStarts = [];
for (const ds of BOTH) {
  groupStarts.push(mainRows.length);
  mainRows.push([`**${DS[ds].name} (n = ${DS[ds].n})**`, "", "", "", "", "", ""]);
  for (const [m, , n] of MODELS) {
    const accs = MAINC.map(([c]) => (c === "SEEDS" ? DS[ds].R[m]?.mean : S(ds, m, c)?.acc)).filter(Number.isFinite);
    const best = Math.max(...accs);
    mainRows.push([n, ...MAINC.map(([c]) => {
      if (c === "SEEDS") {
        const r = DS[ds].R[m];
        if (!r) return "–";
        const a = `${f1(r.mean)} ± ${f1(r.sd)}`;
        return (r.mean === best ? `**${a}**` : a) + `\n${f1(r.f1mean)} ± ${f1(r.f1sd)}`;
      }
      const o = S(ds, m, c);
      if (!o) return "–";
      const a = `${f1(o.acc)} [${f1(o.acc_lo)}, ${f1(o.acc_hi)}]`;
      return (o.acc === best ? `**${a}**` : a) + `\n${f1(o.f1)} [${f1(o.f1_slo)}, ${f1(o.f1_shi)}]`;
    })]);
  }
}
X.push(table(["Model", ...MAINC.map(c => c[1])], mainRows, [1500, 1480, 1480, 1460, 1480, 1480, 1522], { size: 15, groupStarts, shadeRows: groupStarts }));
X.push(note(`Each cell: accuracy [percentile bootstrap CI] (first line) and macro-F1 [class-stratified bootstrap CI] (second line); random: mean ± SD over five seeds. Bold: best accuracy per model and dataset. Majority class: ${f1(100 * t16.label_distribution.positive / t16.instances_kept)}% accuracy on restaurants and ${f1(100 * st14.test.label_distribution.positive / st14.test.instances_kept)}% on laptops.`));

X.push(sub("H1: Does Retrieval Improve on Zero-Shot Prompting?"));
X.push(body(`H1 is not supported. On restaurants, zero-shot accuracy is ${f1(zsRange(R16)[0])}–${f1(zsRange(R16)[1])}%, and retrieval with k = 3 lowers it for ${of(h1r.nNeg, h1r.n)} models, by ${sgn(h1r.max)} to ${sgn(h1r.min)} points; the decrease is significant after Holm correction for ${names(h1r.sigNeg)}, and no model improves significantly. On laptops, where zero-shot accuracy is lower (${f1(zsRange(L14)[0])}–${f1(zsRange(L14)[1])}%) and more room for improvement exists, the change ranges from ${sgn(h1l.min)} to ${sgn(h1l.max)} points, with a significant decrease for ${names(h1l.sigNeg)} and ${h1l.sigPos.length ? "a significant increase for " + names(h1l.sigPos) : "no significant increase"} (${tref("tests")}). Under a single Holm correction over all ${confAll.length} confirmatory tests, ${word(h1SigG.length)} of the ${word(h1all.sigNeg)} significant decreases remain significant.`, { noIndent: true }));
X.push(body(`A non-significant result does not show that retrieval has no effect. The bounded-effect analysis (${tref("bounds")}) therefore asks which gains the data exclude: a gain of ${DELTA} points or more over zero-shot prompting is rejected for ${of(gx("zero_shot").length, combos.length)} model–dataset combinations${notGx("zero_shot").length ? `, the exception being ${pairsTxt(notGx("zero_shot"))}` : ""}, whereas strict equivalence within ±${DELTA} points can be shown for only ${word(eqv("zero_shot").length)}, because several intervals extend below −${DELTA} points. In the tested settings, there is therefore no evidence of a benefit of retrieval over zero-shot prompting, and gains of the size usually reported can be ruled out for nearly all combinations.`));
X.push(body(`Model size does not predict the effect. The smallest model, Gemma-2-2B, has the highest restaurant accuracy zero-shot, and Llama-3.2-3B is harmed most by retrieval, while models of similar size (Qwen2.5-7B, Mistral-7B) react differently. The result also holds without the duplicated test item: scores computed without it differ from those with it by at most ${f1(Math.max(...Object.values(DS.rest16.S).concat(Object.values(DS.lap14.S)).map(o => Math.abs(o.acc - o.accND)).filter(Number.isFinite)))} points.`));
X.push(tableCaption("tests", "Confirmatory comparisons: Δaccuracy in points (first condition minus second), 95% paired bootstrap CI and Holm-corrected McNemar p value"));
const TC = [["rag_k3", "zero_shot", "H1\nRetr. − ZS"], ["rag_k3", "random_k3", "H2\nRetr. − random\n(seed 42)"], ["rag_k3", "random_len_k3", "H2\nRetr. − length-\nmatched random"],
  ["rag_k3", "three_shot_fixed", "H2\nRetr. − fixed\n3-shot"], ["rag_k8", "rag_k1", "RQ3 (expl.)\nk = 8 − k = 1"], ["balanced_k3", "rag_k3", "H4\nBalanced −\nRetr."], ["tplB_rag_k3", "tplB_zero_shot", "H5\nTemplate B:\nRetr. − ZS"]];
const tRows = [], tGroups = [];
for (const ds of BOTH) {
  tGroups.push(tRows.length);
  tRows.push([`**${DS[ds].name}**`, ...TC.map(() => "")]);
  for (const [m, , n] of MODELS) {
    tRows.push([n, ...TC.map(([a, b]) => {
      const t = T(ds, m, a, b); if (!t) return "–";
      const s = `${sgn(t.d)}\n${ci(t.lo, t.hi)}\n${pv(t.ph)}`;
      return t.ph < 0.05 ? boldLines(s) : s;
    })]);
  }
}
X.push(table(["Model", ...TC.map(c => c[2])], tRows, [1300, 1270, 1270, 1270, 1270, 1270, 1270, 1272], { size: 15, groupStarts: tGroups, shadeRows: tGroups }));
X.push(note(`Each cell: Δaccuracy (points); 95% paired bootstrap CI; Holm-corrected exact McNemar p within the confirmatory family of the model and dataset. Negative values: the first condition is less accurate. Bold: Holm-corrected p < 0.05. Retr.: retrieval (k = 3, MiniLM); ZS: zero-shot. The table is regenerated from the raw analysis output by bench/table5.py, which checks that every Δ equals the difference of the discordant-pair counts divided by n and lies inside its interval, and compares all 84 cells with this table; full-precision values are given in Supplementary File S1 (table5_confirmatory.csv). The H5 column tests H1 within template B; the template × retrieval interaction is reported in Table ${TAB.tpl}. The k = 8 vs. k = 1 comparison is part of the declared family but is interpreted as exploratory (RQ3).`));

X.push(sub("H2: Is Retrieval Better Than Random or Fixed Demonstrations?"));
const rr = H[R16].h2r, rl = H[R16].h2l, rf = H[R16].h2f, lr = H[L14].h2r, ll = H[L14].h2l, lf = H[L14].h2f;
X.push(body(`In the confirmatory tests, retrieval is never significantly better than random demonstrations with the same k (seed 42; restaurants: Δ = ${sgn(rr.min)} to ${sgn(rr.max)} points; laptops: ${sgn(lr.min)} to ${sgn(lr.max)}) or than the length-matched random control (restaurants: ${sgn(rl.min)} to ${sgn(rl.max)}; laptops: ${sgn(ll.min)} to ${sgn(ll.max)}).${rr.sigNeg.length || lr.sigNeg.length ? ` It is significantly *worse* than random demonstrations for ${[rr.sigNeg.length ? names(rr.sigNeg) + " on restaurants" : "", lr.sigNeg.length ? names(lr.sigNeg) + " on laptops" : ""].filter(Boolean).join(" and ")}.` : ""} The fixed three-shot prompt, which shows the same three short examples to every query, is significantly better than retrieval for ${names(rf.sigNeg)} on restaurants${lf.sigNeg.length ? ` and ${names(lf.sigNeg)} on laptops` : ""}${rf.sigPos.length || lf.sigPos.length ? `, and significantly worse for ${pairsTxt([...rf.sigPos.map(m => [R16, m]), ...lf.sigPos.map(m => [L14, m])])}` : ", and never significantly worse"}.`, { noIndent: true }));
const pPhi = POOL(L14, "phi-3-mini"), lenPhi = EQ(L14, "phi-3-mini", "random_len_k3"), zsPhi = T(L14, "phi-3-mini", "rag_k3", "zero_shot");
X.push(body(`Because the confirmatory test uses a single seed, retrieval is also compared with all five seeds (${tref("seeds")}; exploratory). On restaurants the seed standard deviation is only ${f1(Math.min(...Object.values(DS.rest16.R).map(r => r.sd)))}–${f1(Math.max(...Object.values(DS.rest16.R).map(r => r.sd)))} points; on laptops it is larger (${f1(Math.min(...Object.values(DS.lap14.R).map(r => r.sd)))}–${f1(Math.max(...Object.values(DS.lap14.R).map(r => r.sd)))} points), which shows why a single random draw can be an unreliable baseline on harder data. Against the pooled seeds, retrieval differs by ${sgn(range(MAINM.map(m => POOL(R16, m).d))[0])} to ${sgn(range(MAINM.map(m => POOL(R16, m).d))[1])} points on restaurants and ${sgn(range(MAINM.map(m => POOL(L14, m).d))[0])} to ${sgn(range(MAINM.map(m => POOL(L14, m).d))[1])} points on laptops. After Holm correction it is significantly better for ${pairsTxt(poolPos)}${poolPos.length === 1 && poolPos[0][1] === "phi-3-mini" && poolPos[0][0] === L14 ? ` (${sgn(pPhi.d)} points, 95% CI ${ci(pPhi.lo, pPhi.hi)}, Holm ${pv(pPhi.ph)})` : ""} and significantly worse for ${pairsTxt(poolNeg)}${poolNeg.length ? ` (${poolNeg.map(([ds, m]) => `${sgn(POOL(ds, m).d)} points, Holm ${pv(POOL(ds, m).ph)}`).join("; ")})` : ""}. ${poolPos.some(([ds, m]) => ds === L14 && m === "phi-3-mini") ? `The advantage for Phi-3-mini is the only case in which retrieval outperforms random selection; it is smaller against the length-matched control (${sgn(lenPhi.d)} points, 95% CI ${ci(lenPhi.lo95, lenPhi.hi95)}), and it does not translate into a gain over zero-shot prompting (${sgn(zsPhi.d)} points, Holm ${pv(zsPhi.ph)}).` : ""}`));
X.push(body(`H2 is therefore not supported as a general statement: across ${word(combos.length)} combinations, retrieval is better than the pooled random seeds in ${word(poolPos.length)}, worse in ${word(poolNeg.length)} and not distinguishable in the others, and a gain of ${DELTA} points or more over the pooled seeds is rejected for ${of(gx("POOLED").length, combos.length)} combinations (${tref("bounds")}). Differences of the size of the seed spread, in both directions, are what would be expected if similarity had no systematic effect; the data are consistent with this reading but cannot exclude small model-specific benefits.`));
X.push(tableCaption("seeds", "Retrieval compared with random demonstrations over five seeds (accuracy, %; exploratory)"));
const seedRows = [];
for (const ds of BOTH) for (const [m, , n] of MODELS) {
  const r = DS[ds].R[m], p = POOL(ds, m); if (!r || !p) continue;
  const s = `${sgn(p.d)} ${ci(p.lo, p.hi)}`;
  seedRows.push([`${n} (${DS[ds].short})`, `${f1(r.mean)} ± ${f1(r.sd)}`, `${f1(r.min)}–${f1(r.max)}`, f1(r.rag),
    p.ph < 0.05 ? `**${s}**` : s, p.ph < 0.05 ? `**${pf(p.ph)}**` : pf(p.ph), `${sgn(p.smin)} to ${sgn(p.smax)}`, `${p.npos} / ${p.nneg}`]);
}
X.push(table(["Model (dataset)", "Random:\nmean ± SD", "Random:\nrange", "Retrieval\nk = 3", "Δ vs. pooled seeds\n[95% CI]", "Holm p", "Δ vs. single\nseeds", "Seeds with\nHolm p < 0.05:\nRetr. better / worse"],
  seedRows, [1700, 1000, 900, 800, 1500, 700, 1200, 1270], { size: 15 }));
X.push(note(`Δ vs. pooled seeds: retrieval minus the mean of the five seeds; CI and p from a two-level bootstrap over test items and seeds (${NBOOT} resamples), Holm-corrected over the six models of a dataset. Bold: Holm p < 0.05. Last column: per-seed exact McNemar tests, Holm-corrected over the five seeds.`));
X.push(tableCaption("bounds", `Bounded-effect analysis: Δaccuracy (points) of retrieval (k = 3) with 90% paired bootstrap CI, margin δ = ${DELTA} points`));
const BC = [["zero_shot", "vs. zero-shot"], ["POOLED", "vs. pooled\nrandom seeds"], ["random_len_k3", "vs. length-\nmatched random"], ["three_shot_fixed", "vs. fixed\n3-shot"]];
const bRows = [];
for (const ds of BOTH) for (const [m, , n] of MODELS) {
  bRows.push([`${n} (${DS[ds].short})`, ...BC.map(([b]) => { const e = EQ(ds, m, b); if (!e) return "–"; return `${sgn(e.d)} ${ci(e.lo90, e.hi90)}${e.eq ? " ‡" : e.gx ? " †" : ""}`; })]);
}
X.push(table(["Model (dataset)", ...BC.map(c => c[1])], bRows, [1800, 1800, 1800, 1800, 1800], { size: 15 }));
X.push(note(`†: the upper bound is below +${DELTA}, so a gain of ${DELTA} points or more is rejected (one-sided α = 0.05). ‡: the whole interval lies within ±${DELTA} points (equivalence by two one-sided tests, α = 0.05). No mark: neither conclusion can be drawn. The margin was fixed in this revision before the analysis and was not pre-registered.`));

X.push(sub("RQ3: Does the Effect of the Number of Demonstrations Differ Between Models and Datasets?"));
const k3r = H[R16].k, k3l = H[L14].k;
X.push(body(`${fref("k")} traces accuracy and macro-F1 over k (exploratory). On restaurants, no model improves over zero-shot prompting at any k; Gemma-2-2B declines almost monotonically with k, and the planned within-model comparison of k = 8 with k = 1 is significant only for ${names(k3r.sigNeg.concat(k3r.sigPos))} (Δ = ${sgn(k3r.min)} to ${sgn(k3r.max)} points across models). On laptops, k = 8 is significantly worse than k = 1 for ${names(k3l.sigNeg)} and significantly better for ${names(k3l.sigPos)}; the latter model is also the one that is hurt most by a single retrieved example (k = 1), so its recovery at larger k reflects a reduced penalty rather than a benefit over zero-shot prompting.`, { noIndent: true }));
X.push(body(`These within-combination results alone do not show that the effect of k differs, because a significant comparison for one model and a non-significant one for another is not a test of their difference. The direct tests (Sect. 3.5) give the following picture. Between models, the hypothesis that the k = 8 vs. k = 1 effect is equal for all six models is rejected on both datasets (permutation test; restaurants: effects from ${sgn(IA.KG.rest16.min)} to ${sgn(IA.KG.rest16.max)} points, ${pv(IA.KG.rest16.p)}; laptops: ${sgn(IA.KG.lap14.min)} to ${sgn(IA.KG.lap14.max)} points, ${pv(IA.KG.lap14.p)}), and after Holm correction ${word(kpSig(R16).length)} of the fifteen pairs of models differ on restaurants and ${word(kpSig(L14).length)} on laptops. Between datasets, the effect for the same model differs by ${sgn(kdRange[0])} to ${sgn(kdRange[1])} points, but ${kdSig.length ? `only ${names(kdSig)} ${kdSig.length === 1 ? "differs" : "differ"} significantly after Holm correction` : `no difference remains significant after Holm correction (smallest Holm ${pv(kdMinPh)})`}. In this exploratory analysis, the effect of k therefore appears to differ between models, with direct statistical support, whereas a dependence on the dataset is not demonstrated. In either case, adding retrieved demonstrations is not a reliable way to improve accuracy for this task.`));
X.push(...figure("k", "fig_k.png", 560, 368, "Accuracy and macro-F1 as a function of the number of retrieved demonstrations k (k = 0: zero-shot) on restaurants (top) and laptops (bottom)"));

X.push(sub("H4 and Other Selection Strategies"));
const b16 = H[R16].h4, b14 = H[L14].h4;
const bSig = b16.sigPos.concat(b14.sigPos);
X.push(body(`Class-balanced selection, which guarantees one example per class, is ${bSig.length ? "significantly better than plain retrieval only for " + names(bSig) : "never significantly better than plain retrieval after correction"} (restaurants: Δ = ${sgn(b16.min)} to ${sgn(b16.max)} points; laptops: ${sgn(b14.min)} to ${sgn(b14.max)}), and it is not better than zero-shot prompting (${fref("strat")}). H4 is therefore not supported in general. ${fref("strat")} shows all selection strategies on both datasets relative to zero-shot prompting: almost every strategy and model lies to the left of zero, and the strategies are interleaved with the range of the random seeds. In the exploratory family (each strategy vs. MiniLM retrieval, Holm-corrected per model and dataset), the alternatives change accuracy by ${sgn(altRange(R16)[0])} to ${sgn(altRange(R16)[1])} points on restaurants and ${sgn(altRange(L14)[0])} to ${sgn(altRange(L14)[1])} points on laptops; ${altSig.length === 0 ? "none differs significantly from the MiniLM baseline for any model" : `the only significant ${altSig.length === 1 ? "difference is" : "differences are"} ${altSig.map(x => `${ALTNAME[x.c]} for ${SHORT[x.m]} on ${DS[x.ds].lc} (${sgn(x.t.d)} points, Holm ${pv(x.t.ph)})`).join(" and ")}${altSig.every(x => x.t.d < 0) ? (altSig.length === 1 ? ", a decrease" : ", all decreases") : ""}`}. No alternative retriever or selection rule improves significantly on plain retrieval.`, { noIndent: true }));
X.push(body(`**Label agreement and accuracy (descriptive).** ${tref("quality")} describes the selected demonstrations directly. The alternative encoders retrieve neighbours that share the query’s label more often: the sentiment-tuned encoder raises this label agreement on restaurants from ${pctq(q16.cos.k3.label_agreement)}% to ${pctq(q16.senti.k3.label_agreement)}% and BGE to ${pctq(q16.bge.k3.label_agreement)}%, and on laptops the sentiment-tuned encoder raises it from ${pctq(q14.cos.k3.label_agreement)}% to ${pctq(q14.senti.k3.label_agreement)}%. Label agreement is only one property of a demonstration set, so a higher value does not by itself mean better retrieval. Across the ten strategies, the Spearman correlation between label agreement and the mean accuracy of the six models is ρ = ${neg(rho.acc.toFixed(2))} (${pv(rho.pacc)}) on restaurants and ρ = ${neg(rhoL.acc.toFixed(2))} (${pv(rhoL.pacc)}) on laptops, and with macro-F1 ρ = ${neg(rho.f1.toFixed(2))} and ${neg(rhoL.f1.toFixed(2))} (${fref("quality")}). With only ten strategies, which are not independent of one another, these correlations are descriptive and have little power. They provide no indication that strategies with higher label agreement yield higher accuracy: on restaurants, class-balanced selection, which by construction has the lowest label agreement (33%), reaches the highest mean accuracy, and on laptops random selection does. This pattern suggests, without establishing it, that retrieval quality as measured here is not what limits the benefit of retrieval for this task.`));
X.push(...figure("strat", "fig_strat.png", 600, 377, "Accuracy change relative to zero-shot prompting for every demonstration-selection strategy (k = 3) on restaurants (left) and laptops (right). The top row shows the mean and range over five random seeds"));
X.push(tableCaption("quality", "Properties of the selected demonstrations (k = 3) and mean accuracy of the six models"));
const QL = { rag_k3: "Similarity (MiniLM)", rag_textkey_k3: "Similarity, sentence key", random_k3: "Random (seed 42)", random_len_k3: "Random, length-matched",
  balanced_k3: "Class-balanced", mmr_k3: "MMR", rag_hybrid_k3: "Hybrid", rag_bge_k3: "Similarity (BGE)", rag_senti_k3: "Similarity (sentiment encoder)", rag_ce_k3: "Cross-encoder" };
const QK = { rag_k3: "cos", rag_textkey_k3: "text_only", random_k3: "random", random_len_k3: "random_len", balanced_k3: "balanced", mmr_k3: "mmr", rag_hybrid_k3: "hybrid", rag_bge_k3: "bge", rag_senti_k3: "senti", rag_ce_k3: "ce" };
const qL = c => DS.lap14.Q.find(x => x.c === c);
X.push(table(["Strategy", "Same label (%)\nRest / Lap", "Neutral share,\nneutral queries (%)\nRest / Lap", "Label vote\naccuracy (%)\nRest / Lap", "Mean accuracy (%)\nRest / Lap", "Mean macro-F1 (%)\nRest / Lap"],
  DS.rest16.Q.map(q => [QL[q.c] || q.c, `${f1(q.agree)} / ${f1(qL(q.c)?.agree)}`, `${f1(q.neu)} / ${f1(qL(q.c)?.neu)}`,
    `${pctq(q16[QK[q.c]].k3.majority_label_accuracy)} / ${pctq(q14[QK[q.c]].k3.majority_label_accuracy)}`, `${f1(q.acc)} / ${f1(qL(q.c)?.acc)}`, `${f1(q.f1)} / ${f1(qL(q.c)?.f1)}`]),
  [2300, 1300, 1400, 1300, 1400, 1370], { size: 16 }));
X.push(note("Same label: share of demonstrations whose label equals the query’s gold label. Neutral share: share of neutral demonstrations for the neutral queries (28 on restaurants, 169 on laptops). Label vote: accuracy of predicting the majority label of the three demonstrations, without an LLM."));
X.push(...figure("quality", "fig_quality.png", 600, 223, `Label agreement of the selected demonstrations vs. mean accuracy of the six models (k = 3; descriptive). Spearman ρ = ${neg(rho.acc.toFixed(2))} (restaurants, ${pv(rho.pacc)}) and ${neg(rhoL.acc.toFixed(2))} (laptops, ${pv(rhoL.pacc)}) over ten strategies`));

X.push(sub("H5: Robustness to the Prompt Template"));
const t5r = H[R16].h5, t5l = H[L14].h5;
const mL = "mistral-7b", mT = T(L14, mL, "tplB_rag_k3", "tplB_zero_shot");
const tbWorse = BOTH.flatMap(ds => MAINM.map(m => [ds, m]).filter(([ds2, m]) => { const t = T(ds2, m, "tplB_rag_k3", "tplB_random_k3"); return t && t.ph < 0.05 && t.d < 0; }));
X.push(body(`Template B changes the absolute numbers and, in one case, the comparison with zero-shot prompting (${tref("tpl")}). Since the two templates differ in instruction wording, turn structure and the presentation of demonstrations at the same time, the differences below are effects of the alternative template as a whole. With template B, retrieval is significantly worse than zero-shot prompting for ${names(t5r.sigNeg)} on restaurants${t5l.sigNeg.length ? ` and ${names(t5l.sigNeg)} on laptops` : ""}, and significantly better ${t5r.sigPos.length || t5l.sigPos.length ? `for ${[t5r.sigPos.length ? names(t5r.sigPos) + " on restaurants" : "", t5l.sigPos.length ? names(t5l.sigPos) + " on laptops" : ""].filter(Boolean).join(" and ")}` : "for no model"}. ${mT && mT.ph < 0.05 ? `The gain for Mistral-7B on laptops (${sgn(mT.d)} points, Holm ${pv(mT.ph)}) is the only significant benefit of retrieval over zero-shot prompting in the study. With the template-B zero-shot prompt, Mistral-7B recognizes only ${f1(S(L14, mL, "tplB_zero_shot").Rneu)}% of the neutral items, and demonstrations restore neutral predictions. The random-demonstration control under template B (exploratory) indicates that similarity is not required for this gain: random demonstrations raise accuracy by ${sgn(T(L14, mL, "tplB_random_k3", "tplB_zero_shot").d)} points over zero-shot prompting (Holm ${pv(T(L14, mL, "tplB_random_k3", "tplB_zero_shot").ph)}), and retrieval is not better than random selection (${sgn(T(L14, mL, "tplB_rag_k3", "tplB_random_k3").d)} points, Holm ${pv(T(L14, mL, "tplB_rag_k3", "tplB_random_k3").ph)}). The gain is therefore attributable to the presence of labelled examples under this template rather than to their similarity. Across both datasets and all models, retrieval under template B is never significantly better than random demonstrations under template B${tbWorse.length ? ` and is significantly worse for ${pairsTxt(tbWorse)}` : ""}. ` : ""}The choice of template matters more than retrieval for some models: on restaurants, template B raises zero-shot accuracy for ${of(tplBbetter(R16).length, avail(R16, ["zero_shot", "tplB_zero_shot"]).length)} models (Llama-3.2-3B from ${f1(S(R16, "llama-3.2-3b", "zero_shot").acc)}% to ${f1(S(R16, "llama-3.2-3b", "tplB_zero_shot").acc)}%), whereas on laptops it lowers zero-shot accuracy for ${of(avail(L14, ["zero_shot", "tplB_zero_shot"]).length - tplBbetter(L14).length, avail(L14, ["zero_shot", "tplB_zero_shot"]).length)} models, mainly through lower neutral recall. The comparisons above are made within each template. Whether the effect of retrieval differs between the templates is tested directly by the interaction Δ_{B} − Δ_{A} (${tref("tpl")}, last column; exploratory). After Holm correction, it is significant for ${pairsTxt(h5sig)} (${h5sig.map(([ds, m]) => `${sgn(IH5(ds, m).d)} points, 95% CI ${ci(IH5(ds, m).lo, IH5(ds, m).hi)}`).join("; ")}): in ${of(h5sig.length, combos.length)} combinations the size of the retrieval effect, and for ${word(h5sig.filter(([ds, m]) => Math.sign(IH5(ds, m).a) !== Math.sign(IH5(ds, m).b)).length)} of them its direction, depends on the template. H5 is therefore not supported. What holds under both templates is narrower: in the planned tests, retrieval is never significantly better than the random demonstrations of the same template, and its only significant gain over zero-shot prompting is matched by random demonstrations.`, { noIndent: true }));
X.push(tableCaption("tpl", "Accuracy (%) under templates A and B, retrieval effects within each template and the template × retrieval interaction"));
const tplRows = [];
const tplP = (ds, m, a, b) => T(ds, m, a, b) ? `${sgn(T(ds, m, a, b).d)} (${pf(T(ds, m, a, b).ph)})` : "–";
for (const ds of BOTH) for (const [m, , n] of MODELS) {
  if (!S(ds, m, "tplB_zero_shot")) continue;
  tplRows.push([`${n} (${DS[ds].short})`, f1(S(ds, m, "zero_shot").acc), f1(S(ds, m, "tplB_zero_shot").acc), f1(S(ds, m, "rag_k3").acc), f1(S(ds, m, "tplB_rag_k3")?.acc), f1(S(ds, m, "tplB_random_k3")?.acc),
    tplP(ds, m, "tplB_rag_k3", "tplB_zero_shot"), tplP(ds, m, "tplB_rag_k3", "tplB_random_k3"),
    (x => { const t = `${sgn(x.d)} ${ci(x.lo, x.hi)} (${pf(x.ph)})`; return x.ph < 0.05 ? `**${t}**` : t; })(IH5(ds, m))]);
}
X.push(table(["Model (dataset)", "ZS\nA", "ZS\nB", "Retr.\nA", "Retr.\nB", "Rand.\nB", "B: Retr. − ZS\n(Holm p;\nconfirmatory)", "B: Retr. − Rand.\n(Holm p;\nexploratory)", "Interaction\n(Retr. − ZS)_{B} −\n(Retr. − ZS)_{A}\n[95% CI] (Holm p)"], tplRows, [1500, 560, 560, 560, 560, 560, 1150, 1150, 1900], { size: 14 }));
X.push(note("Template A: single user turn; template B: multi-turn chat with a compact instruction, demonstrations as user/assistant turns (Sect. 3.3). Differences in points with Holm-corrected p values. Interaction: difference of the retrieval effects of the two templates on the same items, paired bootstrap CI, Holm over the six models of a dataset (exploratory); bold: Holm p < 0.05."));

X.push(sub("Per-Class Results and the Neutral Class"));
X.push(body(`${tref("perclass")} reports precision, recall and F1 per class for zero-shot prompting and retrieval. Positive and negative aspects are recognized well by every model; the neutral class is the main weakness and the main source of the differences in macro-F1. On restaurants, neutral recall is low for most models, and retrieval lowers it further for several of them, mostly by turning neutral items into negative ones. Precision on the neutral class is unstable because some models predict it very rarely (Phi-3-mini predicts it for only a handful of items, so its neutral precision of 100% rests on one or two predictions).`, { noIndent: true }));
X.push(body(`With only 28 neutral items, restaurant neutral F1 is fragile: the class-stratified interval for Gemma-2-2B zero-shot spans ${f1(S(R16, "gemma-2-2b", "zero_shot").Fneu_lo)}–${f1(S(R16, "gemma-2-2b", "zero_shot").Fneu_hi)}%, and in the sensitivity analysis a single additional correct neutral prediction changes neutral F1 by ${f1(Math.min(...Object.values(DS.rest16.N).map(o => o.d1)))}–${f1(Math.max(...Object.values(DS.rest16.N).map(o => o.d1)))} points, more than many of the differences between conditions. The laptop test set has ${st14.test.label_distribution.neutral} neutral items, and there one item changes neutral F1 by only ${f1(Math.min(...Object.values(DS.lap14.N).map(o => o.d1)))}–${f1(Math.max(...Object.values(DS.lap14.N).map(o => o.d1)))} points. Since the conclusions about H1 and H2 are the same on both datasets and rest on accuracy, which is dominated by the large classes, they do not depend on the noisy restaurant neutral estimates; differences in restaurant neutral F1 should not be interpreted on their own.`));
X.push(tableCaption("perclass", "Per-class precision, recall and F1 (%) for zero-shot prompting (ZS) and retrieval with k = 3 (Retr.)"));
const pcRows = [], pcGroups = [];
for (const ds of BOTH) {
  pcGroups.push(pcRows.length);
  pcRows.push([`**${DS[ds].name}**`, "", "", "", "", "", "", "", "", ""]);
  for (const [m, , n] of MODELS) {
    const pz = DS[ds].P[`${m}|zero_shot`], pr = DS[ds].P[`${m}|rag_k3`], sz = S(ds, m, "zero_shot"), sr = S(ds, m, "rag_k3");
    if (!pz || !pr) continue;
    const c = (a, b) => `${f1(a)} / ${f1(b)}`;
    pcRows.push([n, c(pz.Ppos, pr.Ppos), c(pz.Rpos, pr.Rpos), c(sz.Fpos, sr.Fpos), c(pz.Pneg, pr.Pneg), c(pz.Rneg, pr.Rneg), c(sz.Fneg, sr.Fneg),
      c(pz.Pneu, pr.Pneu), c(pz.Rneu, pr.Rneu), `${c(sz.Fneu, sr.Fneu)}\n[${f1(sz.Fneu_lo)}, ${f1(sz.Fneu_hi)}] /\n[${f1(sr.Fneu_lo)}, ${f1(sr.Fneu_hi)}]`]);
  }
}
X.push(table(["Model", "Pos P", "Pos R", "Pos F1", "Neg P", "Neg R", "Neg F1", "Neu P", "Neu R", "Neu F1\n[95% CI]"], pcRows,
  [1300, 880, 880, 880, 880, 880, 880, 880, 880, 1342], { size: 14, groupStarts: pcGroups, shadeRows: pcGroups }));
X.push(note("Each cell: zero-shot / retrieval. Neutral F1 intervals: percentile bootstrap. Restaurants have 28 neutral test items, laptops 169."));

X.push(sub("Error Analysis"));
const e = (ds, m, c) => DS[ds].E[`${m}|${c}`];
const eR = MAINM.map(m => e(R16, m, "rag_k3")).filter(Boolean);
const harmedMajWrong = range(eR.map(x => x.harmed_majority_wrong));
const agN = [AG(R16, MAINM[0]).n, AG(L14, MAINM[0]).n];
const agL = AG(R16, "llama-3.2-3b");
X.push(body(`${tref("errors")} examines five candidate explanations for the absence of a benefit, using the items on which retrieval changed the prediction relative to zero-shot prompting. The analysis is observational: it describes how predictions change, but it does not manipulate the demonstrations, so none of the explanations below is established causally.`, { noIndent: true }));
X.push(body(`*(i) Embedding quality.* If poor neighbours were the cause, better encoders should help; they raise label agreement but not accuracy (Sect. 5.4). *(ii) Class imbalance.* Neighbours inherit the class imbalance of the pool: on restaurants only ${pctq(q16.cos.k3.neutral_share_for_neutral_queries)}% of the demonstrations retrieved for neutral queries are neutral (laptops: ${pctq(q14.cos.k3.neutral_share_for_neutral_queries)}%). This accounts for part of the neutral errors, but balancing the classes does not close the gap to zero-shot prompting. *(iii) Label copying.* Among the items that retrieval harmed, the majority label of the demonstrations was wrong in only ${f1(harmedMajWrong[0])}–${f1(harmedMajWrong[1])}% of cases on restaurants, and with retrieval the models agreed with the demonstrations’ majority label hardly more often than their zero-shot predictions already did. Copying wrong labels is thus not the main source of errors. *(iv) Interference.* On the items whose three retrieved demonstrations *all* carry the gold label (${agN[0]} restaurant and ${agN[1]} laptop items), retrieval is less accurate than zero-shot prompting for ${of(agLower.length, combos.length)} model–dataset combinations, significantly so (uncorrected McNemar p < 0.05) for ${word(agSig.length)} (e.g., Llama-3.2-3B on restaurants: ${f1(agL.r)}% vs. ${f1(agL.z)}%, ${pv(agL.p)}). This is consistent with interference—correctly labelled but different sentences and aspects drawing the model away from the query—but it does not prove it. The subset is defined by the outcome of retrieval, its items may differ from the others in difficulty, and the tests are not corrected for multiplicity; a causal test would require replacing demonstrations while holding their labels fixed. *(v) Prior knowledge.* Zero-shot accuracy is already high, and the remaining errors concentrate on ambiguous neutral items, for which demonstrations may not supply the missing information. Demonstration *order* has little effect: placing the most similar example next to the query changes accuracy by ${sgn(Math.min(...BOTH.flatMap(ds => MAINM.map(m => T(ds, m, "rag_rev_k3", "rag_k3")?.d)).filter(Number.isFinite)))} to ${sgn(Math.max(...BOTH.flatMap(ds => MAINM.map(m => T(ds, m, "rag_rev_k3", "rag_k3")?.d)).filter(Number.isFinite)))} points across both datasets, never significantly after correction.`));
X.push(tableCaption("errors", "Error analysis of retrieval (k = 3) relative to zero-shot prompting"));
const errRows = [];
for (const ds of BOTH) for (const [m, , n] of MODELS) {
  const x = e(ds, m, "rag_k3"), ag = AG(ds, m); if (!x || !ag) continue;
  errRows.push([`${n} (${DS[ds].short})`, `${x.helped} / ${x.harmed}`, f1(x.harmed_majority_wrong), `${f1(x.follow_demo_majority)} / ${f1(x.zs_equals_demo_majority)}`,
    `${f1(ag.r)} / ${f1(ag.z)}\n(${pv(ag.p)})`, `${f1(x.acc_agree0)} / ${f1(x.acc_agree0_zs)}`]);
}
X.push(table(["Model (dataset)", "Helped /\nharmed", "Harmed: demo.\nmajority wrong (%)", "Follows demo.\nmajority (%):\nRetr. / ZS", "Accuracy (%), 3 of 3\ndemos. correct:\nRetr. / ZS (McNemar)", "Accuracy (%), 0 of 3\ndemos. correct:\nRetr. / ZS"],
  errRows, [1800, 900, 1300, 1400, 1700, 1500], { size: 15 }));
X.push(note(`Helped / harmed: items correct only with retrieval / only with zero-shot prompting. The last two columns compare retrieval and zero-shot prompting on the same subsets of items, defined by how many of the three retrieved demonstrations carry the gold label (3 of 3: ${agN[0]} restaurant and ${agN[1]} laptop items); McNemar p values are uncorrected.`));

X.push(sub("Train/Test Overlap"));
X.push(body(`The duplicated sentences have the same aspect and label in training and test data and are retrieved at rank 1 for their own test item, so retrieval conditions effectively see the answer for these items. Removing them changes accuracy by at most ${f1(Math.max(...Object.values(DS.rest16.S).concat(Object.values(DS.lap14.S)).map(o => Math.abs(o.acc - o.accND)).filter(Number.isFinite)))} points and macro-F1 by at most ${f1(Math.max(...Object.values(DS.rest16.S).concat(Object.values(DS.lap14.S)).map(o => Math.abs(o.f1 - o.f1ND)).filter(Number.isFinite)))} points in any condition, and no conclusion changes. The overlap is too small to bias the comparison, and its direction would favour retrieval.`, { noIndent: true }));

X.push(sub("Quantization and Compute Precision"));
const precRows = [];
for (const ds of BOTH) for (const r of DS[ds].prec) {
  precRows.push([`${SHORT[r.base]} ${r.variant.endsWith("bf16") ? "bf16 compute" : "fp16"} (${DS[ds].short})`, r.condition === "zero_shot" ? "ZS" : "Retr.",
    `${f1(100 * r.acc_var)} / ${f1(100 * r.acc_base)}`, `${sgn(100 * r.dacc)}\n${ci(100 * r.dacc_lo, 100 * r.dacc_hi)}`, pf(r.p),
    `${r.foot_var.toFixed(2)} / ${r.foot_base.toFixed(2)}`, `${Math.round(r.ms_var)} / ${Math.round(r.ms_base)}`]);
}
const PV = (v, c, ds = R16) => DS[ds].prec.find(r => r.variant === v && r.condition === c);
const g3z = PV("gemma-3-4b-bf16", "zero_shot");
const g3all = precAll.filter(r => r.variant === "gemma-3-4b-bf16");
const sigPrec = fp16All.filter(r => r.p < 0.05);
const ppairs = [...new Set(precAll.map(r => r.variant + "|" + r.ds))].map(k => k.split("|"));
const sameSign = ppairs.filter(([v, ds]) => { const z = PV(v, "zero_shot", ds), r = PV(v, "rag_k3", ds); return z && r && Math.sign(r.acc_var - z.acc_var) === Math.sign(r.acc_base - z.acc_base); });
X.push(body(`${tref("prec")} compares each precision variant with the corresponding 4-bit NF4 run on the same items of both datasets. NF4 reduced weight memory by ${precRange.mem[0]}–${precRange.mem[1]}% (e.g., Llama-3.2-3B from ${precZ.foot_var.toFixed(2)} GB to ${precZ.foot_base.toFixed(2)} GB). The accuracy differences between fp16 and NF4 range from ${sgn(precRange.d[0])} to ${sgn(precRange.d[1])} points and go in both directions: NF4 is more accurate for Llama-3.2-3B in all four comparisons and less accurate for Gemma-2-2B in three of four; ${of(sigPrec.length, fp16All.length)} comparisons reach uncorrected significance (p < 0.05), and the two versions agree on ${f1(100 * Math.min(...fp16All.map(r => r.agree)))}–${f1(100 * Math.max(...fp16All.map(r => r.agree)))}% of predictions. Quantization therefore shifts accuracy by model-specific amounts of up to ${f1(Math.max(...fp16All.map(r => Math.abs(100 * r.dacc))))} points, but the direction of the effect of retrieval relative to zero-shot prompting is the same in both precisions for ${of(sameSign.length, ppairs.length)} model–dataset pairs. Latency differs by at most ${Math.round(100 * Math.max(...fp16All.map(r => Math.abs(r.ms_var / r.ms_base - 1))))}% in either direction, since NF4 weights are de-quantized on the fly. For Gemma-3-4B, fp16 computation is unusable (empty outputs), so the main runs use fp32 computation, which makes it the slowest model per instance (${Math.round(S(R16, "gemma-3-4b", "zero_shot").ms)} ms zero-shot vs. ${Math.round(S(R16, "gemma-2-2b", "zero_shot").ms)}–${Math.round(S(R16, "mistral-7b", "zero_shot").ms)} ms for the others). bf16 computation, which has the dynamic range of fp32, produces ${f1(100 * Math.min(...g3all.map(r => r.agree)))}–${f1(100 * Math.max(...g3all.map(r => r.agree)))}% identical predictions on both datasets (no significant difference) and lowers peak memory from ${g3z.peak_base.toFixed(2)} to ${g3z.peak_var.toFixed(2)} GB, but it is ${Math.round(100 * (g3z.ms_var / g3z.ms_base - 1))}% slower on the T4, which has no native bf16 support. The choice of fp32 computation therefore does not affect the reported accuracies.`, { noIndent: true }));
X.push(tableCaption("prec", "Precision variants vs. 4-bit NF4 on the same items"));
X.push(table(["Variant (dataset)", "Condition", "Accuracy (%)\nvariant / NF4", "Δaccuracy\n[95% CI]", "McNemar p", "Weights (GB)\nvariant / NF4", "ms per instance\nvariant / NF4"],
  precRows, [2300, 900, 1300, 1300, 900, 1300, 1300], { size: 15 }));
X.push(note("Δaccuracy: variant minus NF4 (points), paired bootstrap CI; McNemar p uncorrected. ZS: zero-shot; Retr.: retrieval with k = 3."));

X.push(sub("Efficiency"));
X.push(tableCaption("eff", "Cost per model on restaurants (batch size 8)"));
X.push(table(["Model", "Weights (GB)", "Peak GPU (GB)\nZS / Retr.", "Prompt tokens\nZS / Retr.", "Latency (ms)\nZS / Retr."],
  MODELS.map(([m, , n]) => [n + (m === "gemma-3-4b" ? "*" : ""), S(R16, m, "zero_shot").foot.toFixed(2),
    `${S(R16, m, "zero_shot").peak.toFixed(1)} / ${S(R16, m, "rag_k3").peak.toFixed(1)}`,
    `${Math.round(S(R16, m, "zero_shot").tok)} / ${Math.round(S(R16, m, "rag_k3").tok)}`,
    `${Math.round(S(R16, m, "zero_shot").ms)} / ${Math.round(S(R16, m, "rag_k3").ms)}`]),
  [2000, 1400, 1800, 1800, 1800], { size: 15 }));
X.push(note("Retr.: retrieval with k = 3, template A. Peak GPU: maximum memory allocated by PyTorch. *Gemma-3-4B computed in fp32 (Sect. 4.2)."));
X.push(body(`${tref("eff")} lists the measured costs on restaurants. Retrieval itself costs a few milliseconds on a CPU, but three demonstrations roughly double the prompt length and increase generation time by ${latMin}–${latMax}% at k = 3, and more at k = 8. In the tested configuration (one T4, batch size 8, at most 10 new tokens), the peak memory allocated by the NF4 models over all conditions of both datasets was at most ${memMax.peak.toFixed(1)} GB (${SHORT[memMax.m]} with fp32 computation, k = 8 on ${DS[memMax.ds].lc}); ${of(memBelow7.length, memNF4.length)} models stayed below 7 GB in every condition. Whether a model fits on a particular GPU with 8 GB also depends on memory that PyTorch does not report as allocated (CUDA context, allocator caching), on the batch size and on the context length, so these figures indicate, but do not guarantee, that the quantized models can run on such hardware. Since retrieval does not improve accuracy here, its additional cost is not justified for this task.`, { noIndent: true }));
X.push(sub("Commercial Model"));
X.push(body(`As a reference point, Gemini-3.1-Flash-Lite reached 97.9% accuracy and 87.4% macro-F1 zero-shot on the first 286 restaurant test items, compared with 94.4–96.5% accuracy for the six quantized open models on the same items. Retrieval could not be evaluated for this model, so no conclusion about retrieval is drawn for commercial models.`, { noIndent: true }));

// ---------------------------------------------------------------- discussion
X.push(section("Discussion"));
X.push(sub("Relation to the Claims in the Introduction"));
X.push(body(`The three claims of Sect. 1 fare differently. For C1 (similar demonstrations help), no supporting evidence was found on either domain: across ${word(h1all.n)} model–dataset combinations, retrieval improved accuracy significantly in none and lowered it significantly in ${word(h1all.sigNeg)}, and gains of ${DELTA} points or more could be rejected for ${word(gx("zero_shot").length)}. The single significant gain under the alternative template (Sect. 5.5) is matched by random demonstrations under that template, so it reflects the presence of demonstrations rather than their similarity. For C2 (similarity is what helps), the evidence is mixed at the level of individual combinations and negative overall: retrieval was better than the pooled random seeds for ${pairsTxt(poolPos)}, worse for ${pairsTxt(poolNeg)} and indistinguishable elsewhere, and selection rules that raise label agreement did not raise accuracy. For C3 (more helps), the exploratory analysis of RQ3 found effects of k that differ between models and are often negative, whereas a difference between the datasets was not demonstrated. The template × retrieval interaction (Sect. 5.5) adds that the size of the retrieval effect also depends on the prompt template for some models. The laptop domain, with lower zero-shot accuracy and a much larger neutral class, was added because a ceiling effect on restaurants could have hidden a benefit of retrieval; the same pattern there makes a pure ceiling explanation unlikely.`, { noIndent: true }));
X.push(sub("Relation to Prior Work"));
X.push(body(`The results are consistent with Min et al. [@min], who found that demonstration content matters little once format and label space are conveyed, and they extend this observation to the selection of demonstrations for ATSC: when the instruction already defines a three-way label space, no consistent benefit of similarity was measurable. They do not contradict Liu et al. [@liuGood] and Rubin et al. [@rubin], whose gains were obtained with base models and tasks in which demonstrations must also define the task, nor the ABSA retrieval studies [@wangRetr,faima,jian], which address extraction tasks in which demonstrations teach the output structure; Wang et al. themselves note that the choice of examples has only a slight impact for their largest model. Rather, the present results delimit them: a benefit of retrieval reported for structured ABSA tasks should not be assumed for aspect-term classification with instruction-tuned models. Compared with the evaluations of Zhang et al. [@zhangReality] and Bai et al. [@bai], which found LLMs competitive on ATSC with random demonstrations, the choice of demonstrations does not change this picture, and statistically controlled comparisons are needed to see it: several differences of 1–2 points, comparable to gains reported in prior work, lie within the paired confidence intervals and the seed spread observed here.`, { noIndent: true }));
X.push(body(`The error analysis offers a possible, but not established, mechanism. Zhao et al. [@zhao] attributed few-shot errors to majority-label and recency biases, which would predict that wrong demonstration labels cause errors and that order matters. In the present data both effects are weak: harmed items mostly had correctly labelled demonstrations, and reversing the order changed little. An explanation consistent with these observations is interference, in which additional sentences about other aspects, even correctly labelled ones, compete with the query for the model’s attention; testing it directly would require interventions on the content of the demonstrations. This would differ from the long-context “lost in the middle” effect [@lostMiddle], which concerns inputs far longer than the prompts used here (at most about 450 tokens).`));
X.push(sub("Practical Implications"));
X.push(body(`For English ATSC with small instruction-tuned models of the kind evaluated here, a carefully worded zero-shot prompt, or a small fixed set of one example per class, is a cheaper and at least as accurate choice as retrieval. If retrieval is used, the template should be validated per model, since the template had a larger effect than retrieval for some models. 4-bit NF4 quantization changed accuracy by model-specific amounts but did not change the conclusions, and in the tested configuration the peak memory allocated by the quantized models stayed below 8 GB; compute precision must nevertheless be checked per model and GPU, as Gemma-3 shows, where fp16 fails while bf16 and fp32 give the same predictions at different speed and memory cost.`, { noIndent: true }));
X.push(sub("Limitations"));
X.push(bullet(`**Scope.** The study covers ATSC on two English review domains with six instruction-tuned open models of 2–8B parameters under 4-bit quantization. Structured ABSA tasks (triplets, quadruples), other languages, other domains, base models, larger models and commercial models with retrieval were not evaluated and may behave differently, in particular when demonstrations must teach an output format.`));
X.push(bullet(`**Retrievers.** Five off-the-shelf retrievers and three label- or diversity-aware selection rules were compared, but no task-specific retriever was trained as in [@wangRetr,rubin]; a trained retriever might select more useful demonstrations.`));
X.push(bullet(`**Statistical power and margins.** With about 600 test items, differences below roughly 1.5–2 accuracy points cannot be detected reliably, and strict equivalence within ±${DELTA} points could be shown only for a minority of comparisons. The margin δ = ${DELTA} was fixed during the revision and was not pre-registered. The restaurant test set has 28 neutral items, so neutral-class estimates are noisy (Sect. 5.6).`));
X.push(bullet(`**Multiplicity and post-hoc analyses.** Holm correction is applied within families defined per model and dataset; a single correction over all confirmatory tests is reported as a check. The exploratory families, including the interaction and heterogeneity tests for H5 and RQ3, were added in later revision rounds and should be read as hypothesis-generating.`));
X.push(bullet(`**Mechanism.** The interference account rests on an observational subset analysis and is not tested by intervention.`));
X.push(bullet(`**Prompting.** Two templates, greedy decoding and k ≤ 8 were tested, and the components of the templates were not varied separately. Calibration methods [@zhao], chain-of-thought prompting and longer contexts were outside the scope.`));
X.push(bullet(`**Hardware.** Latency and memory refer to one T4 GPU with batch size 8; other hardware and batch sizes will give different absolute values.`));

X.push(section("Conclusion"));
X.push(body(`This study tested, under controlled conditions, whether similarity-based retrieval of labelled demonstrations improves in-context aspect-term sentiment classification with small quantized LLMs. For six instruction-tuned open models on English restaurant and laptop reviews, retrieval did not significantly improve over zero-shot prompting in any model–dataset combination (H1 not supported), and gains of ${DELTA} points or more could be rejected for nearly all combinations. Retrieval was not consistently better than random, length-matched random or fixed demonstrations (H2 not supported); against the pooled random seeds it was significantly better for one combination and significantly worse for one. In exploratory tests, the effect of the number of demonstrations differed between models but not demonstrably between datasets (RQ3), and the size of the retrieval effect depended on the prompt template for ${word(h5sig.length)} combinations, so H5 was not supported. Alternative retrievers, class-balanced and diversity-aware selection, a different demonstration order and an alternative prompt template did not reveal a consistent advantage of similarity-based retrieval over zero-shot prompting or random demonstrations. These findings are limited to English ATSC, the two domains and the models evaluated, and they should not be generalized to other ABSA tasks, languages or model families without further tests. Future work should apply the same controls to structured ABSA tasks, trained retrievers and larger models, and should report matched random and fixed baselines with paired statistics as standard practice.`, { noIndent: true }));

X.push(section("Acknowledgements", false));
X.push(body(`The authors thank the faculty members of the Department of Computer Engineering and Information Technology, Qa.C., Islamic Azad University, Qazvin, for their constructive comments. The first author also thanks his family and his spouse for their patience and support.`, { noIndent: true }));
X.push(section("Declarations", false));
X.push(body(`**Funding** The authors did not receive support from any organization for the submitted work.`, { noIndent: true }));
X.push(body(`**Conflict of interest** The authors declare that they have no known competing financial interests or personal relationships that could have appeared to influence the work reported in this paper.`, { noIndent: true }));
X.push(body(`**Data and code availability** The code, the preprocessed data splits, all demonstration selections, every model output (one JSONL file per model and condition with the raw generation and the parsed label), the analysis scripts and the environment records are available at https://github.com/MohammadRezaNamvarNejad/ABSA-LLM. Supplementary File S1 (table5_confirmatory.csv) contains Table 5 at full precision and is generated, together with the check of the printed table, by bench/table5.py.`, { noIndent: true }));
X.push(section("References", false));

function refList() {
  return order.map((k, i) => new Paragraph({
    children: [new TextRun({ text: `[${i + 1}]`, font: FONT, size: 18 }), new TextRun({ text: "\t" + REFS[k], font: FONT, size: 18 })],
    indent: { left: 440, hanging: 440 }, tabStops: [{ type: TabStopType.LEFT, position: 440 }],
    alignment: AlignmentType.JUSTIFIED, spacing: { after: 40 },
  }));
}

// ================================================================ document
const page = { size: { width: 11906, height: 16838 }, margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } };
const refs = refList(); // after all text has been built, so numbering is complete
const unused = Object.keys(REFS).filter(k => !order.includes(k));
if (unused.length) console.log("unused refs:", unused.join(", "));
const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: SZ } } } },
  sections: [{ properties: { page }, children: [...front, ...abstract, ...X, ...refs] }],
});
Packer.toBuffer(doc).then(b => {
  fs.writeFileSync(path.join(__dirname, "ABSA-Article-revised.docx"), b);
  console.log("written", b.length, "bytes,", order.length, "references,", Object.keys(TAB).length, "tables,", Object.keys(FIG).length, "figures");
  console.log("abstract words:", ABSTRACT.split(/\s+/).length);
  if (MISSING.length) console.log("MISSING runs (" + MISSING.length + "):", MISSING.join(" "));
});
