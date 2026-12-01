// Builds the revised IEEE-style paper (A4, two columns) from bench/analysis*/compact.txt,
// bench/analysis*/precision.csv, bench/prepared*/ statistics and the figures made by fig.py.
// Every number in tables and in computed sentences comes from those files; rebuild after new runs.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  AlignmentType, WidthType, BorderStyle, SectionType, TabStopType, VerticalAlign, ShadingType,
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
      out.T[`${p[0]}|${p[2]}|${p[3]}`] = { fam: p[1], d: n(p[4]), lo: n(p[5]), hi: n(p[6]), df1: n(p[7]), f1lo: n(p[8]),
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
    prec: loadCsv(path.join(BENCH, "analysis", "precision.csv")),
    stats: JSON.parse(fs.readFileSync(path.join(BENCH, "prepared", "stats.json"))),
    qual: JSON.parse(fs.readFileSync(path.join(BENCH, "prepared", "retrieval_quality.json"))),
    name: "Restaurants", short: "Rest16", n: 601 },
  lap14: { ...loadCompact(path.join(BENCH, "analysis_lap14", "compact.txt")),
    prec: loadCsv(path.join(BENCH, "analysis_lap14", "precision.csv")),
    stats: JSON.parse(fs.readFileSync(path.join(BENCH, "prepared_lap14", "stats.json"))),
    qual: JSON.parse(fs.readFileSync(path.join(BENCH, "prepared_lap14", "retrieval_quality.json"))),
    name: "Laptops", short: "Lap14", n: 638 },
};
const MODELS = [
  ["gemma-2-2b", "Gemma-2-2B-it", "Gemma-2-2B", "2.6B", "google/gemma-2-2b-it"],
  ["llama-3.2-3b", "Llama-3.2-3B-Instruct", "Llama-3.2-3B", "3.2B", "meta-llama/Llama-3.2-3B-Instruct"],
  ["phi-3-mini", "Phi-3-mini-4k-instruct", "Phi-3-mini", "3.8B", "microsoft/Phi-3-mini-4k-instruct"],
  ["gemma-3-4b", "Gemma-3-4B-it", "Gemma-3-4B", "4.3B", "google/gemma-3-4b-it"],
  ["qwen2.5-7b", "Qwen2.5-7B-Instruct", "Qwen2.5-7B", "7.6B", "Qwen/Qwen2.5-7B-Instruct"],
  ["mistral-7b", "Mistral-7B-Instruct-v0.3", "Mistral-7B", "7.2B", "mistralai/Mistral-7B-Instruct-v0.3"],
];
const SHORT = Object.fromEntries(MODELS.map(m => [m[0], m[2]]));
const S = (ds, m, c) => DS[ds].S[`${m}|${c}`];
const T = (ds, m, a, b) => DS[ds].T[`${m}|${a}|${b}`];
const avail = (ds, conds) => MODELS.map(m => m[0]).filter(m => conds.every(c => S(ds, m, c)));
const MISSING = [];
// complete set of conditions each dataset is meant to have per model
const PLAN = {
  rest16: ["zero_shot", "three_shot_fixed", "random_k3", "random_k3_s1", "random_k3_s2", "random_k3_s3", "random_k3_s4", "random_len_k3", "rag_k1", "rag_k2", "rag_k3", "rag_k5", "rag_k8", "rag_textkey_k3", "rag_rev_k3", "balanced_k3", "mmr_k3", "rag_hybrid_k3", "rag_bge_k3", "rag_senti_k3", "rag_ce_k3", "tplB_zero_shot", "tplB_rag_k3", "tplB_random_k3"],
  lap14: ["zero_shot", "three_shot_fixed", "random_k3", "random_k3_s1", "random_k3_s2", "random_k3_s3", "random_k3_s4", "random_len_k3", "rag_k1", "rag_k2", "rag_k3", "rag_k5", "rag_k8", "rag_textkey_k3", "rag_rev_k3", "balanced_k3", "mmr_k3", "rag_hybrid_k3", "rag_bge_k3", "rag_senti_k3", "rag_ce_k3", "tplB_zero_shot", "tplB_rag_k3", "tplB_random_k3"],
};
for (const ds of Object.keys(PLAN)) for (const [m] of MODELS) for (const c of PLAN[ds]) if (!S(ds, m, c)) MISSING.push(`${ds}/${m}/${c}`);

// formatting
const f1 = v => (Number.isFinite(v) ? v.toFixed(1) : "–");
const MINUS = "−";
const sgn = v => (!Number.isFinite(v) ? "–" : (v > 0 ? "+" : v < 0 ? MINUS : "") + Math.abs(v).toFixed(1));
const neg = s => String(s).replace(/(^|[\s\[(\/,])-(?=\d)/g, "$1" + MINUS);
const pv = p => (p < 0.001 ? "p < 0.001" : "p = " + pf(p));
const boldLines = s => s.split("\n").map(l => `**${l}**`).join("\n");
const pf = p => (!Number.isFinite(p) ? "–" : p < 0.001 ? "< 0.001" : p >= 0.995 ? "1.00" : p < 0.01 ? p.toFixed(3) : p.toFixed(2));
const range = arr => { const a = arr.filter(Number.isFinite); return [Math.min(...a), Math.max(...a)]; };
const word = n => ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);
const Word = n => { const w = word(n); return w[0].toUpperCase() + w.slice(1); };

// summary of one planned comparison across the models that have it
function cmp(ds, a, b) {
  const rows = MODELS.map(([m]) => [m, T(ds, m, a, b)]).filter(([, t]) => t);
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
};
const order = [];
function cite(keys) {
  const nums = keys.split(",").map(k => k.trim()).map(k => {
    if (!REFS[k]) throw new Error("unknown ref " + k);
    if (!order.includes(k)) order.push(k);
    return order.indexOf(k) + 1;
  });
  return "[" + nums.join("], [") + "]";
}

// ================================================================ layout helpers
const FONT = "Times New Roman";
const SZ = 20; // 10 pt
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
  indent: opt.noIndent ? undefined : { firstLine: 204 },
  spacing: { after: opt.after ?? 0, before: opt.before ?? 0, line: 240 },
  keepNext: opt.keepNext,
});
let secNo = 0, subNo = 0;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"];
const section = title => {
  subNo = 0;
  const label = ["Acknowledgment", "References", "Data and Code Availability"].includes(title) ? "" : ROMAN[secNo++] + ". ";
  return new Paragraph({
    children: [new TextRun({ text: label + title, smallCaps: true, font: FONT, size: SZ })],
    alignment: AlignmentType.CENTER, spacing: { before: 200, after: 100 }, keepNext: true,
  });
};
const sub = title => new Paragraph({
  children: [new TextRun({ text: String.fromCharCode(65 + subNo++) + ". " + title, italics: true, font: FONT, size: SZ })],
  spacing: { before: 120, after: 60 }, keepNext: true,
});
const bullet = (text, lead = "•") => new Paragraph({
  children: [new TextRun({ text: lead + "\t", font: FONT, size: SZ }), ...runs(text)],
  alignment: AlignmentType.JUSTIFIED,
  indent: { left: 360, hanging: 288 }, tabStops: [{ type: TabStopType.LEFT, position: 360 }],
  spacing: { after: 30 },
});
const eqLine = (text, n) => new Paragraph({
  children: [new TextRun({ text: "\t", font: FONT, size: SZ }), ...runs(text), new TextRun({ text: `\t(${n})`, font: FONT, size: SZ })],
  tabStops: [{ type: TabStopType.CENTER, position: 2510 }, { type: TabStopType.RIGHT, position: 5021 }],
  spacing: { before: 60, after: 60 },
});
let eqNo = 0;
const eq = text => eqLine(text, ++eqNo);

let tabNo = 0, figNo = 0;
const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const LINE = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
const THIN = { style: BorderStyle.SINGLE, size: 2, color: "808080" };
const TAB = {}; // label -> roman numeral, so text can refer to tables before they appear
const tref = key => { if (!TAB[key]) TAB[key] = ROMAN[Object.keys(TAB).length]; return "Table " + TAB[key]; };
// number tables in the order in which they are placed in the document
["prior", "data", "models", "main", "tests", "perclass", "seeds", "quality", "tpl", "errors", "prec", "eff"].forEach(tref);
const FIG = {};
const fref = key => { if (!FIG[key]) FIG[key] = Object.keys(FIG).length + 1; return "Fig. " + FIG[key]; };
function tableCaption(key, title) {
  tref(key); tabNo++;
  return [
    new Paragraph({ children: [new TextRun({ text: "TABLE " + TAB[key], font: FONT, size: 16 })],
      alignment: AlignmentType.CENTER, spacing: { before: 120 }, keepNext: true }),
    new Paragraph({ children: [new TextRun({ text: title, smallCaps: true, font: FONT, size: 16 })],
      alignment: AlignmentType.CENTER, spacing: { after: 60 }, keepNext: true }),
  ];
}
function table(header, data, widths, opt = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const fsz = opt.size || 15;
  const mk = (txt, i, isHead, rIdx, nRows) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 15, bottom: 15, left: 45, right: 45 },
    borders: {
      top: isHead ? LINE : (opt.groupStarts && opt.groupStarts.includes(rIdx) ? THIN : NONE),
      bottom: isHead || rIdx === nRows - 1 ? LINE : NONE, left: NONE, right: NONE,
    },
    shading: opt.shadeRows && opt.shadeRows.includes(rIdx) && !isHead ? { type: ShadingType.CLEAR, fill: "EDEDED", color: "auto" } : undefined,
    children: String(txt).split("\n").map(line => new Paragraph({
      children: runs(neg(line), { size: fsz, bold: isHead || undefined }),
      alignment: i === 0 && !opt.centerFirst ? AlignmentType.LEFT : AlignmentType.CENTER, keepNext: true,
    })),
  });
  return new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: widths, alignment: AlignmentType.CENTER,
    rows: [
      new TableRow({ tableHeader: true, children: header.map((h, i) => mk(h, i, true, -1, data.length)) }),
      ...data.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => mk(c, i, false, ri, data.length)) })),
    ],
  });
}
const note = text => new Paragraph({ children: runs(text, { size: 14 }), alignment: AlignmentType.JUSTIFIED, spacing: { before: 40, after: 140 } });
const spacer = () => new Paragraph({ children: [], spacing: { after: 60 } });
function figure(key, file, w, h, caption) {
  fref(key); figNo++;
  return [
    new Paragraph({ children: [new ImageRun({ type: "png", data: fs.readFileSync(path.join(__dirname, file)), transformation: { width: w, height: h } })],
      alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 80 } }),
    new Paragraph({ children: runs(`Fig. ${FIG[key]}. ${caption}`, { size: 16 }), alignment: AlignmentType.JUSTIFIED, spacing: { before: 40, after: 160 } }),
  ];
}
function box(lines, size = 14) {
  return new Table({
    width: { size: 5021, type: WidthType.DXA }, columnWidths: [5021],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: 5021, type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 100, right: 100 },
      borders: { top: LINE, bottom: LINE, left: LINE, right: LINE },
      children: lines.map(t => new Paragraph({ children: [new TextRun({ text: t, font: "Courier New", size })] })),
    })] })],
  });
}

// ================================================================ derived numbers
const R16 = "rest16", L14 = "lap14";
const H = {}; // hypothesis summaries per dataset
for (const ds of [R16, L14]) {
  H[ds] = {
    h1: cmp(ds, "rag_k3", "zero_shot"),
    h2r: cmp(ds, "rag_k3", "random_k3"), h2l: cmp(ds, "rag_k3", "random_len_k3"), h2f: cmp(ds, "rag_k3", "three_shot_fixed"),
    h3: cmp(ds, "rag_k8", "rag_k1"), h4: cmp(ds, "balanced_k3", "rag_k3"), h5: cmp(ds, "tplB_rag_k3", "tplB_zero_shot"),
  };
}
const zsRange = ds => range(avail(ds, ["zero_shot"]).map(m => S(ds, m, "zero_shot").acc));
const nModels = ds => avail(ds, ["zero_shot", "rag_k3"]).length;
const q16 = DS.rest16.qual, q14 = DS.lap14.qual;
const pctq = v => (100 * v).toFixed(1);
const lat = MODELS.map(([m]) => S(R16, m, "rag_k3").ms / S(R16, m, "zero_shot").ms - 1).filter(Number.isFinite);
const latMin = Math.round(100 * Math.min(...lat)), latMax = Math.round(100 * Math.max(...lat));
const st16 = DS.rest16.stats, st14 = DS.lap14.stats;
const llamaPrec = DS.rest16.prec.filter(r => r.variant === "llama-3.2-3b-fp16");
const precZ = llamaPrec.find(r => r.condition === "zero_shot"), precR = llamaPrec.find(r => r.condition === "rag_k3");
const precAll = [...DS.rest16.prec.map(r => ({ ...r, ds: R16 })), ...DS.lap14.prec.map(r => ({ ...r, ds: L14 }))];
const fp16All = precAll.filter(r => r.variant.endsWith("fp16"));
const precRange = { mem: [Math.round(100 * Math.min(...fp16All.map(r => 1 - r.foot_base / r.foot_var))), Math.round(100 * Math.max(...fp16All.map(r => 1 - r.foot_base / r.foot_var)))],
  d: [Math.min(...fp16All.map(r => 100 * r.dacc)), Math.max(...fp16All.map(r => 100 * r.dacc))] };
const seedsBelow = ds => MODELS.map(m => m[0]).filter(m => DS[ds].R[m] && DS[ds].R[m].rag < DS[ds].R[m].lo);
const seedsAbove = ds => MODELS.map(m => m[0]).filter(m => DS[ds].R[m] && DS[ds].R[m].rag > DS[ds].R[m].hi);
const seedsIn = ds => MODELS.map(m => m[0]).filter(m => DS[ds].R[m] && DS[ds].R[m].rag >= DS[ds].R[m].lo && DS[ds].R[m].rag <= DS[ds].R[m].hi);
const tplBbetter = ds => avail(ds, ["zero_shot", "tplB_zero_shot"]).filter(m => S(ds, m, "tplB_zero_shot").acc > S(ds, m, "zero_shot").acc);
const rho = DS.rest16.rho, rhoL = DS.lap14.rho;
const ALT = ["rag_bge_k3", "rag_senti_k3", "rag_ce_k3", "rag_hybrid_k3", "mmr_k3", "rag_textkey_k3", "rag_rev_k3"];
const ALTNAME = { rag_bge_k3: "BGE", rag_senti_k3: "the sentiment-tuned encoder", rag_ce_k3: "the cross-encoder", rag_hybrid_k3: "the hybrid score", mmr_k3: "MMR", rag_textkey_k3: "the sentence key", rag_rev_k3: "the reversed order" };
const altSig = [];
for (const ds of [R16, L14]) for (const [m] of MODELS) for (const c of ALT) { const t = T(ds, m, c, "rag_k3"); if (t && t.ph < 0.05) altSig.push({ ds, m, c, t }); }
const altRange = ds => range(MODELS.flatMap(([m]) => ALT.map(c => T(ds, m, c, "rag_k3")?.d)).filter(Number.isFinite));

// ================================================================ title, authors, abstract
const TITLE = "Does Similarity-Based Retrieval of Labelled Demonstrations Improve In-Context Aspect-Based Sentiment Classification? A Controlled Evaluation with Quantized Small Language Models";
const title = [new Paragraph({ children: [new TextRun({ text: TITLE, font: FONT, size: 40 })], alignment: AlignmentType.CENTER, spacing: { after: 240 } })];
const author = (name, mail) => [
  new Paragraph({ children: [new TextRun({ text: name, font: FONT, size: 22 })], alignment: AlignmentType.CENTER }),
  ...["Department of Computer Engineering", "Islamic Azad University, Qazvin Branch", "Qazvin, Iran"].map(t =>
    new Paragraph({ children: [new TextRun({ text: t, italics: true, font: FONT, size: 20 })], alignment: AlignmentType.CENTER })),
  new Paragraph({ children: [new TextRun({ text: mail, font: FONT, size: 20 })], alignment: AlignmentType.CENTER }),
];
const cellNB = { top: NONE, bottom: NONE, left: NONE, right: NONE };
const authors = new Table({
  width: { size: 10282, type: WidthType.DXA }, columnWidths: [5141, 5141],
  borders: { ...cellNB, insideHorizontal: NONE, insideVertical: NONE },
  rows: [new TableRow({ children: [
    new TableCell({ width: { size: 5141, type: WidthType.DXA }, borders: cellNB, children: author("Mohammad Reza Namvarnejad", "mohammadreza.namvar@iau.ir") }),
    new TableCell({ width: { size: 5141, type: WidthType.DXA }, borders: cellNB, children: author("Behrouz Masoumi", "masoumi@qiau.ac.ir") }),
  ] })],
});
const absPara = (label, text) => new Paragraph({
  children: [new TextRun({ text: label, bold: true, italics: true, font: FONT, size: 18 }), ...runs(text, { bold: true, size: 18 })],
  alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 204 }, spacing: { after: 100 },
});

const h1r = H[R16].h1, h1l = H[L14].h1;
const abstract = absPara("Abstract—", (
  `In-context learning (ICL) for aspect-based sentiment analysis (ABSA) often retrieves the labelled training examples most similar to the input and uses them as demonstrations, on the assumption that similar demonstrations help. We test this assumption for aspect-term sentiment classification on SemEval-2016 restaurant and SemEval-2014 laptop reviews, using six instruction-tuned open models with 2–8 billion parameters, quantized to 4-bit NF4 on a single 16 GB GPU. All conditions share the data split, decoding and output parser, and the retrieval index contains training data only. We state three hypotheses in advance: retrieved demonstrations improve over zero-shot prompting (H1), retrieval beats random and fixed demonstrations (H2), and more retrieved demonstrations do not necessarily improve accuracy (H3). Controls include five random seeds, a length-matched random condition, a fixed three-shot prompt, label- and diversity-aware selection, four alternative retrievers, a second prompt template and demonstration order; we report per-class precision, recall and F1, stratified bootstrap intervals and Holm-corrected paired tests within pre-declared families. H1 was not supported: with three retrieved demonstrations accuracy changed by ${sgn(h1r.min)} to ${sgn(h1r.max)} points on restaurants and by ${sgn(h1l.min)} to ${sgn(h1l.max)} points on laptops, with ${word(h1r.sigNeg.length + h1l.sigNeg.length)} significant decreases and no significant gain; the only significant gain over zero-shot (Mistral-7B with the second template on laptops) was matched by random demonstrations under the same template. H2 was not supported either: retrieval was never significantly better than random or length-matched random demonstrations, and better retrievers raised the label agreement of the demonstrations without raising accuracy. H3 was supported, with the direction of the effect of k depending on the model. Even demonstrations that all carried the correct label lowered accuracy for some models, which points to interference rather than label copying. 4-bit quantization cut weight memory by ${precRange.mem[0]}–${precRange.mem[1]}% with model-specific accuracy differences of ${sgn(precRange.d[0])} to ${sgn(precRange.d[1])} points, and did not change the direction of the retrieval effect. The contribution is empirical: for this task and model scale, zero-shot prompting is a strong baseline, and claims about retrieval should be checked against matched random and fixed controls.`));
const keywords = absPara("Keywords—", "aspect-based sentiment analysis; in-context learning; demonstration selection; retrieval; small language models; quantization; statistical evaluation");

// ================================================================ part 1 (two columns): introduction, related work
const C = [abstract, keywords];
C.push(section("Introduction"));
C.push(body(`Aspect-based sentiment analysis (ABSA) identifies the sentiment expressed toward specific aspects of an entity, for example the food or the service of a restaurant [@pontiki16,zhangSurvey]. A single review often contains different opinions about different aspects, which sentence-level classification cannot represent. Supervised neural models, from attention-based recurrent networks [@wangAtae,tang] to fine-tuned BERT [@sun], achieve strong results but need labelled in-domain data and transfer poorly across domains [@hua].`));
C.push(body(`Instruction-tuned large language models (LLMs) can perform the task through in-context learning (ICL), without updating their weights [@brown]. A widely used recipe for improving ICL is to retrieve the labelled training examples that are most similar to the test input and to place them in the prompt as demonstrations [@liuGood,rubin]. In ABSA this recipe has been extended with trained, multi-perspective and syntax-aware retrievers [@wangRetr,faima,jian], and similar pipelines are often presented as retrieval-augmented generation (RAG) [@lewis,mathebula]. Three claims are implicit in this line of work: (C1) similar demonstrations help a model beyond what the instruction alone provides; (C2) they help because of their similarity, not merely because demonstrations are present or because the prompt becomes longer; and (C3) adding more retrieved demonstrations helps further.`));
C.push(body(`These claims are rarely tested against the controls that would separate them. Demonstrations mainly communicate the output format and label space, and their exact content can matter surprisingly little [@min]; ICL is also sensitive to label imbalance and to the order of demonstrations [@zhao,lu]. As Section II and ${tref("prior")} show, studies that report gains from retrieval in ABSA usually compare it with one random draw or with no demonstrations, rarely match prompt length, and seldom test significance. Many also study extraction tasks in which demonstrations teach a complex output format, which is a different mechanism from the one at stake in classification.`));
C.push(body(`**Terminology.** We use *in-context learning* for prompting a frozen model with an instruction and, optionally, labelled demonstrations; *retrieval-based demonstration selection* (or simply *retrieval*) for choosing those demonstrations by similarity to the query; and *RAG* only in the sense of Lewis et al. [@lewis], where retrieved passages provide knowledge for generation. The setting studied here is retrieval-based demonstration selection, a special case of the broader RAG idea; condition names such as “RAG (k = 3)” in our code refer to it.`));
C.push(body(`**Hypotheses.** We test the three claims as pre-specified hypotheses on aspect-term sentiment classification (ATSC), with small open models quantized to 4 bits [@qlora] so that they fit on one 16 GB GPU:`, { after: 30 }));
C.push(bullet(`**H1 (from C1):** similarity-based retrieval of k = 3 demonstrations improves accuracy over zero-shot prompting.`));
C.push(bullet(`**H2 (from C2):** retrieved demonstrations outperform random demonstrations (five seeds and a length-matched variant) and a fixed set of demonstrations of the same size.`));
C.push(bullet(`**H3 (from C3, stated as the alternative):** more retrieved demonstrations do not necessarily improve accuracy; we compare k = 8 with k = 1 and trace k ∈ {1, 2, 3, 5, 8}.`));
C.push(body(`Two secondary hypotheses address explanations that are often offered when retrieval fails: **H4**, that label-aware (class-balanced) selection improves over plain similarity retrieval, and **H5**, that the answer to H1 does not depend on the prompt template. ${Word(7)} planned paired comparisons implement H1–H5 for each model and dataset (Section III-E).`, { noIndent: true }));
C.push(body(`**Contribution.** The contribution is empirical; we do not propose a new method. We provide:`, { after: 30 }));
C.push(bullet(`a controlled, leakage-free benchmark on two domains (SemEval-2016 restaurants, SemEval-2014 laptops) in which all models share the data split, prompt, decoding and parser;`));
C.push(bullet(`controls that isolate similarity from the presence, number, length, label distribution and order of demonstrations: five random seeds, length-matched random demonstrations, a fixed three-shot prompt, class-balanced and diversity-aware (MMR) selection, a hybrid semantic-plus-aspect retriever, a stronger general-purpose encoder, a sentiment-tuned encoder and a cross-encoder re-ranker;`));
C.push(bullet(`per-class precision, recall and F1 with class-stratified bootstrap intervals, paired confidence intervals for accuracy differences, exact McNemar tests with Holm correction within declared families, a sensitivity analysis for the small neutral class and an analysis of the train/test overlap;`));
C.push(bullet(`an error analysis that tests candidate causes of the observed effects (retrieval quality, class imbalance, the model’s prior, interference from demonstrations, order); and`));
C.push(bullet(`measurements of latency, memory and the effect of 4-bit quantization and compute precision, with the software environment and model revisions needed to reproduce them. Code, data splits, demonstration selections and all model outputs are released (see Data and Code Availability).`));

C.push(section("Related Work"));
C.push(body(`We organize prior work by the question it answers for our hypotheses rather than by model family. ${tref("prior")} summarizes the studies that are closest to ours along the dimensions that matter for a causal reading of “retrieval helps”: task, model type, how demonstrations are selected, how many are used, whether random and fixed controls exist, and how results are evaluated statistically.`));
C.push(sub("What Do Demonstrations Contribute to ICL?"));
C.push(body(`Two findings in the general ICL literature pull in opposite directions. Liu et al. [@liuGood] showed that the nearest training examples in an embedding space improve GPT-3 over random examples, and Rubin et al. [@rubin] trained a retriever that improves further. Min et al. [@min], however, found that replacing demonstration labels with random ones often costs little, which suggests that demonstrations mostly convey the format, the label space and the input distribution. The two findings are compatible if the benefit of similarity depends on how much the task still needs to be specified by examples: when the instruction already fixes the label space and the output format, as in three-way sentiment classification, there is less left for similar examples to contribute. Two further results make demonstrations a possible source of harm. Zhao et al. [@zhao] showed that the majority label and the last label in a prompt bias predictions, and Lu et al. [@lu] showed that the order of the same demonstrations can change accuracy considerably. Both effects are confounded with similarity in retrieval: nearest neighbours of a query share its majority class more often, and retrieval also determines order. A test of C2 therefore needs controls that keep the number, length and label distribution of demonstrations while removing similarity, which is how we designed the random, length-matched and class-balanced conditions.`));
C.push(sub("LLMs for ABSA: What Is Already Known"));
C.push(body(`Systematic evaluations agree that LLMs handle sentence- and aspect-level polarity classification well in zero- and few-shot settings but fall behind fine-tuned small models on structured ABSA tasks such as triplet or quadruple extraction [@zhangReality,bai]. In those studies, demonstrations are drawn at random or stratified by class, and results are averaged over three runs without significance tests; they establish the capability gap but do not isolate demonstration selection. Fine-tuning studies close part of the gap: Šmíd et al. [@smid] fine-tuned LLaMA-based models on ABSA and used a fixed set of the first ten training examples for their ICL comparison, and Mughal et al. [@mughal] compared deep neural networks with LLMs. Generative and prompt-based approaches for few-shot ABSA predate instruction-tuned LLMs [@hosseini,seoh]. The common thread is that, for ATSC specifically, zero-shot LLMs are already strong; whether retrieval can still add something is precisely what H1 asks.`));
C.push(sub("Retrieval of Demonstrations for ABSA"));
C.push(body(`Recent ABSA work goes beyond off-the-shelf sentence encoders. Wang et al. [@wangRetr] train a retriever with contrastive learning that combines overall semantics, syntactic structure and aspect-sentiment semantics, and report gains over random, BM25 and EPR retrieval for joint aspect-sentiment extraction with LLaMA models using four demonstrations; the candidate pool is restricted to 100 training examples and no significance tests are reported. FaiMA [@faima] retrieves demonstrations with a feature-aware graph module for multi-domain ABSA and fine-tunes LLaMA with them, averaging five seeds; there, the effect of retrieval is entangled with the effect of instruction tuning. SimRP [@jian] combines syntactic and semantic similarity to construct prompts for aspect sentiment quad prediction, and Mathebula et al. [@mathebula] combine retrieval with fine-tuning for (non-aspect) financial sentiment. Three patterns limit what these studies tell us about our claims. First, most target extraction tasks, where demonstrations also teach the output structure, so their gains need not transfer to classification. Second, the random baseline is a single draw that is not matched in length to the retrieved set, so similarity is confounded with prompt length and label distribution. Third, gains of one to a few F1 points are reported without paired tests, although such differences are within the sampling variability of test sets of a few hundred items [@dror]. Our study keeps the task fixed to ATSC, uses five random seeds and a length-matched control, and tests every planned comparison with paired statistics.`));
C.push(sub("Quantized Small Models"));
C.push(body(`Post-training quantization makes LLMs deployable on modest hardware. LLM.int8() [@int8] and GPTQ [@gptq] quantize weights to 8 and 3–4 bits, and QLoRA [@qlora] introduced the 4-bit NormalFloat (NF4) data type with double quantization, which we use through the bitsandbytes library. ABSA studies with LLMs rarely report whether quantization changes accuracy, although it determines which hardware is needed; we therefore measure it for several models instead of assuming it is harmless.`));

// ---- full-width Table I
const W1 = [];
W1.push(...tableCaption("prior", "Comparison of Studies on Demonstration Selection for (Aspect-Based) Sentiment Analysis"));
W1.push(table(
  ["Study", "ABSA task", "Model type", "Demonstration selection", "# demos", "Random\ncontrol", "Fixed\ncontrol", "Statistical evaluation"],
  [
    [`Liu et al. ${cite("liuGood")}`, "None (sentence sentiment, SST-2)", "GPT-3 (175B), ICL", "kNN over RoBERTa sentence embeddings", "3", "Yes", "No", "Mean ± SD of 5 random draws; no tests"],
    [`Rubin et al. ${cite("rubin")}`, "None (semantic parsing)", "GPT-Neo, GPT-J, Codex, ICL", "Trained dense retriever (EPR)", "Up to context", "Yes", "No", "Single runs; no tests"],
    [`Zhang et al. ${cite("zhangReality")}`, "ATSC, ASTE and others", "Flan-T5, Flan-UL2, ChatGPT", "Random, K per sentiment class", "1, 5, 10 per class", "Only random", "No", "Mean of 3 runs; no tests"],
    [`Bai et al. ${cite("bai")}`, "Compound ABSA (triplets, quads)", "GPT-3.5, Llama-3-70B", "Random", "0, 1, 5, 10", "Only random", "No", "Mean of 3 runs; no tests"],
    [`Šmíd et al. ${cite("smid")}`, "ACSA, E2E-ABSA, quads", "LLaMA-2, Orca-2 (ICL and fine-tuned)", "Fixed: first 10 training examples", "10", "No", "Yes", "Mean of 5 seeds (fine-tuning); no tests"],
    [`Wang et al. ${cite("wangRetr")}`, "Aspect–sentiment pair extraction", "LLaMA-7B–30B, GPT-J, Baichuan2, ChatGPT", "Trained multi-perspective retriever", "4", "Yes (1 draw)", "No", "Best of 3 retriever seeds; no tests"],
    [`Yang et al. (FaiMA) ${cite("faima")}`, "Multi-domain ABSA", "LLaMA, instruction-tuned with demonstrations", "Feature-aware graph retrieval", "k", "Yes", "No", "Mean of 5 seeds; no tests"],
    [`Mathebula et al. ${cite("mathebula")}`, "None (binary financial sentiment)", "Fine-tuned autoregressive LM + RAG", "Dense retrieval", "5", "No", "No", "Single evaluation; no tests"],
    ["This work", "ATSC (restaurants, laptops)", "Six 2–8B open models, 4-bit, ICL only", "Cosine kNN, 4 alternative retrievers, balanced, MMR, hybrid", "1–8", "Yes, 5 seeds + length-matched", "Yes", "Stratified bootstrap, paired CIs, McNemar + Holm in declared families"],
  ],
  [1430, 1240, 1500, 1640, 760, 860, 600, 2252], { size: 13, shadeRows: [8] }));
W1.push(note("ATSC: aspect-term sentiment classification; ASTE: aspect sentiment triplet extraction; ACSA: aspect-category sentiment analysis. “Only random”: random demonstrations are the only selection method, so selection is not compared. SimRP " + cite("jian") + " is discussed in the text but omitted here because its demonstration counts and controls could not be verified from the published version."));

// ================================================================ part 2 (two columns): method and setup
const M = [];
M.push(section("Method"));
M.push(sub("Task Formulation"));
M.push(body(`We address aspect-term sentiment classification (ATSC). An instance is a pair (*s*, *a*), where *s* = (*w*_{1}, …, *w*_{n}) is a review sentence and *a* = (*w*_{i}, …, *w*_{j}) is an aspect term that occurs explicitly in *s*. The goal is to predict the sentiment polarity *y* ∈ 𝒴 = {positive, negative, neutral} that *s* expresses toward *a*; the aspect span is given.`));
M.push(body(`Let *M*_{θ} be an instruction-tuned LLM whose parameters θ stay frozen. A prompting condition builds a prompt from a template *P*, an instruction *I*, a demonstration sequence *D* = ((*s*_{1}, *a*_{1}, *y*_{1}), …, (*s*_{k}, *a*_{k}, *y*_{k})) drawn from the training set 𝒯, and the query:`));
M.push(eq("ŷ = parse( greedy( *M*_{θ}, *P*(*I*, *D*, *s*, *a*) ) )"));
M.push(body(`where greedy(·) is greedy decoding and parse(·) returns the first label word in the output, or *invalid* if none is found; invalid outputs count as errors. Conditions differ only in *D* (and, for H5, in *P*).`, { noIndent: true }));
M.push(sub("Demonstration Selection Strategies"));
M.push(body(`Let E(·) be a sentence encoder and *e* = E(“Sentence: *s* | Target Aspect: *a*”) the L2-normalized embedding of the query key; *e*_{t} is the embedding of training instance *t* ∈ 𝒯. The baseline retriever is all-MiniLM-L6-v2 [@sbert,minilm] with an exact FAISS inner-product index [@faiss]:`));
M.push(eq("*D*_{sim} = top-k_{t ∈ 𝒯}  cos(*e*, *e*_{t}),  ordered by decreasing similarity"));
M.push(body(`Because the vectors have unit norm (measured norms ${q16.norms.min.toFixed(7)}–${q16.norms.max.toFixed(7)}), ‖*e* − *e*_{t}‖² = 2 − 2 cos(*e*, *e*_{t}), so Euclidean and cosine retrieval give the same ranking up to floating-point ties (identical top-3 sets for ${pctq(q16.l2_equals_cos_top3_fraction)}% and ${pctq(q14.l2_equals_cos_top3_fraction)}% of restaurant and laptop queries). The other conditions are:`, { noIndent: true, after: 30 }));
M.push(bullet(`**Zero-shot:** *D* = ∅.`));
M.push(bullet(`**Fixed one-shot** (restaurants only, kept from the original study): one hand-written example outside the dataset.`));
M.push(bullet(`**Fixed three-shot:** the shortest training sentence of each class, identical for all queries.`));
M.push(bullet(`**Random (k = 3), five seeds:** three training examples drawn uniformly per query, with seeds 42, 1, 2, 3 and 4.`));
M.push(bullet(`**Length-matched random (k = 3):** for each query, 300 random triples are drawn and the one whose total length (in whitespace tokens) is closest to that of the retrieved top-3 is kept. It matches retrieval in number and length of demonstrations but not in similarity.`));
M.push(bullet(`**Similarity retrieval** with k ∈ {1, 2, 3, 5, 8}; a variant with the sentence alone as key; and a variant with the order reversed so that the most similar demonstration is adjacent to the query.`));
M.push(bullet(`**Class-balanced (label-aware, per-class cap of one):** the nearest training example of each class, ordered by similarity, so every prompt shows one positive, one negative and one neutral example.`));
M.push(bullet(`**Diversity-aware (MMR):** maximal marginal relevance [@mmr] over the 50 nearest candidates with λ = 0.5:`));
M.push(eq("*t*^{*} = argmax_{t ∈ C∖D} [ λ cos(*e*, *e*_{t}) − (1 − λ) max_{d ∈ D} cos(*e*_{t}, *e*_{d}) ]"));
M.push(bullet(`**Hybrid semantic + aspect:** score(*t*) = cos(*e*, *e*_{t}) + 0.3 · J(*a*, *a*_{t}), where J is the Jaccard overlap of the aspect-term tokens.`));
M.push(bullet(`**Alternative encoders:** BGE-base-en-v1.5 [@bge], a stronger general-purpose encoder, and a sentiment-tuned encoder (mean-pooled twitter-roberta-base-sentiment-latest [@timelms]).`));
M.push(bullet(`**Cross-encoder re-ranking:** the 20 nearest MiniLM candidates re-scored jointly with the query by ms-marco-MiniLM-L-6-v2 [@nogueira].`));
M.push(sub("Prompt Templates"));
M.push(body(`Template A (used for all conditions unless stated otherwise) places the instruction, the demonstrations and the query in one user turn of each model’s chat template:`, { after: 40 }));
M.push(box(["Task: Aspect-Based Sentiment Analysis (ABSA) on <Domain> Reviews.",
  "Determine the sentiment expressed toward the Target Aspect in the sentence.",
  "Answer with exactly one word: positive, negative, or neutral. Do not write any explanation.",
  "[Examples: <demonstrations in the query format, each followed by its label>]",
  "[Now classify the following:]",
  "Sentence: \"<s>\"", "Target Aspect: \"<a>\"", "Sentiment:"]));
M.push(body(`Template B is a multi-turn chat with a compact instruction (“Classify the sentiment that the review expresses toward the given aspect as positive, negative or neutral. Reply with the label only.”). Each demonstration is a user turn (“Review: … / Aspect: …”) followed by an assistant turn containing only its label, and the query is the final user turn. Template B tests whether the conclusions depend on the prompt format (H5).`, { before: 60 }));
M.push(sub("Pipeline and Cost"));
M.push(body(`Algorithm 1 summarizes the pipeline. Exact search over *N* training vectors of dimension *d* costs O(*Nd*) per query. On the CPU of the preparation machine, embedding a query took ${q16.timing_cpu_ms_per_query.embed.toFixed(1)} ms and searching ${q16.timing_cpu_ms_per_query.faiss_search.toFixed(2)} ms (*N* = ${st16.train.instances_kept}, *d* = 384); retrieval is therefore negligible compared with generation.`, { after: 60 }));
const algLines = [
  ["**Algorithm 1** Retrieval-based demonstration selection for ATSC", true],
  ["**Input:** training set 𝒯, query (*s*, *a*), strategy σ, k, template *P*"],
  ["**Output:** label ŷ"],
  ["1: *Index construction (once, training data only)*"],
  ["2:  𝒯 ← Filter(𝒯)  // drop NULL targets, merge duplicates, drop target-level conflicts"],
  ["3:  **for** (*s*_{i}, *a*_{i}, *y*_{i}) ∈ 𝒯 **do** add normalize(E(*s*_{i} | *a*_{i})) to the index"],
  ["4: *Inference*"],
  ["5:  *D* ← Select_{σ}(index, normalize(E(*s* | *a*)), k)  // Section III-B"],
  ["6:  *x* ← ChatTemplate(*P*(*I*, *D*, *s*, *a*))"],
  ["7:  *o* ← GreedyDecode(*M*_{θ}, *x*, max 10 tokens)"],
  ["8:  **return** ŷ ← parse(*o*)"],
];
M.push(new Table({
  width: { size: 5021, type: WidthType.DXA }, columnWidths: [5021],
  rows: [new TableRow({ children: [new TableCell({
    width: { size: 5021, type: WidthType.DXA }, margins: { top: 40, bottom: 40, left: 80, right: 80 },
    borders: { top: LINE, bottom: LINE, left: NONE, right: NONE },
    children: algLines.map(([t, head]) => new Paragraph({ children: runs(t, { size: 16 }),
      border: head ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: "000000", space: 1 } } : undefined })),
  })] })],
}));
M.push(sub("Statistical Analysis"));
M.push(body(`We report accuracy, macro-F1 and per-class precision, recall and F1. Confidence intervals (95%) are percentile bootstrap intervals over 2000 resamples of the test set [@efron]; for macro-F1 and per-class F1 we additionally use a class-stratified bootstrap that keeps the class counts of the test set fixed, which avoids resamples with very few neutral items. Differences between two conditions on the same items are reported with a paired bootstrap interval (both conditions resampled with the same indices) for Δaccuracy and Δmacro-F1, and tested with the exact McNemar test [@mcnemar,dietterich].`));
M.push(body(`**Holm families.** Multiple-comparison correction [@holm] is applied within pre-declared families, separately for every model and dataset. The *confirmatory* family contains the seven planned comparisons: RAG(k=3) vs. zero-shot (H1); RAG(k=3) vs. random (seed 42), length-matched random and fixed three-shot (H2); RAG(k=8) vs. RAG(k=1) (H3); class-balanced vs. RAG(k=3) (H4); and RAG(k=3) vs. zero-shot under template B (H5). Three *exploratory* families are corrected separately: every alternative selection strategy vs. RAG(k=3); every strategy vs. zero-shot; and, under template B, RAG(k=3) vs. random demonstrations and random demonstrations vs. zero-shot (added in the second round to separate the effect of similarity from that of having demonstrations). The random-seed conditions are summarized by their mean, standard deviation and a t-based 95% interval over seeds, which measures the variability due to the choice of demonstrations rather than to the test sample.`));

M.push(section("Experimental Setup"));
M.push(sub("Data"));
M.push(body(`**Restaurants.** We use SemEval-2016 Task 5, subtask 1 [@pontiki16], with the official training set as demonstration pool and the official gold test set for evaluation. We keep opinions with an explicit target, merge opinions that annotate the same span with the same polarity under different categories, and remove spans that carry opposite polarities, whose target-level label is undefined.`));
M.push(body(`**Laptops.** We use SemEval-2014 Task 4 laptops [@pontiki14] in the widely used release of the ABSA-PyTorch repository, in which conflict labels are already removed, again with the official train/test split. This domain differs from restaurants in vocabulary and, importantly, has a much larger neutral class (${ (100 * st14.test.label_distribution.neutral / st14.test.instances_kept).toFixed(1)}% of test items vs. ${(100 * st16.test.label_distribution.neutral / st16.test.instances_kept).toFixed(1)}%).`));
M.push(...tableCaption("data", "Dataset Statistics After Preprocessing"));
const ld = (s, k) => `${s[k].label_distribution.positive} / ${s[k].label_distribution.negative} / ${s[k].label_distribution.neutral}`;
M.push(table(["", "Rest16 train", "Rest16 test", "Lap14 train", "Lap14 test"], [
  ["Sentences", "2000", "676", String(st14.train.sentences), String(st14.test.sentences)],
  ["Instances (aspect terms)", String(st16.train.instances_kept), String(st16.test.instances_kept), String(st14.train.instances_kept), String(st14.test.instances_kept)],
  ["Positive / negative / neutral", ld(st16, "train"), ld(st16, "test"), ld(st14, "train"), ld(st14, "test")],
  ["Majority-class accuracy (%)", "", f1(100 * st16.test.label_distribution.positive / st16.test.instances_kept), "", f1(100 * st14.test.label_distribution.positive / st14.test.instances_kept)],
  ["Test sentences also in train", "", "1", "", "1"],
], [1600, 860, 860, 850, 851], { size: 14 }));
M.push(note(`Rest16 filtering: ${st16.train.removed_null_target ?? 627} / ${st16.test.removed_null_target ?? 209} opinions with NULL target removed, duplicate-category opinions merged, and spans with conflicting polarities removed (train / test).`));
M.push(body(`**Train/test overlap.** Each dataset contains exactly one test sentence that also occurs in its training split, with the same aspect term and the same label (restaurants: “The atmosphere was great.”; laptops: a sentence recommending apple.com). In both cases the duplicate is the top-1 retrieved neighbour of its own test item, so retrieval places the gold answer in the prompt. We keep the official split but report every score also without this item (Section V-H).`));
M.push(sub("Models, Software and Hardware"));
M.push(body(`We evaluate six instruction-tuned open models: Gemma-2-2B-it [@gemma2], Llama-3.2-3B-Instruct [@llama3], Phi-3-mini-4k-instruct [@phi3], Gemma-3-4B-it [@gemma3], Qwen2.5-7B-Instruct [@qwen25] and Mistral-7B-Instruct-v0.3 [@mistral] (${tref("models")}). All are loaded with 4-bit NF4 weights and double quantization [@qlora] and fp16 computation, except Gemma-3-4B: with fp16 computation it produced only empty outputs, a known overflow issue of Gemma-3 in fp16, so it is computed in fp32 with eager attention, and a bf16-compute variant is evaluated to quantify the cost of this choice (Section V-I). To measure the effect of quantization, Llama-3.2-3B, Gemma-2-2B and Phi-3-mini are also run unquantized in fp16 for zero-shot and RAG (k = 3).`));
M.push(body(`All open-model runs used one NVIDIA Tesla T4 (16 GB) in Google Colab with Python ${"3.13"}, PyTorch 2.14.1 (CUDA 13.0, cuDNN 9.28), Transformers 5.22.1 [@transformers], bitsandbytes 0.50.2 and Accelerate 1.15.0; sentence-transformers and FAISS (CPU) were used for retrieval. Prompts are processed in batches of 8 with left padding, greedy decoding and at most 10 new tokens. Latency is the wall-clock time of the generate call only, with CUDA synchronized before and after each batch, divided by the batch size; tokenization, retrieval and parsing are excluded. Peak memory is the maximum allocated GPU memory per condition. The exact library versions and Hugging Face revision of each checkpoint are stored with every result file.`));
M.push(...tableCaption("models", "Evaluated Models and Checkpoints"));
const rev = m => { try { return JSON.parse(fs.readFileSync(path.join(BENCH, "results", m, "meta.json"))).env.model_revision.slice(0, 7); } catch { return "–"; } };
const hfid = m => { try { return JSON.parse(fs.readFileSync(path.join(BENCH, "results", m, "meta.json"))).hf_id; } catch { return "–"; } };
M.push(table(["Model", "Params", "Hugging Face checkpoint", "Revision", "NF4 weights (GB)"],
  MODELS.map(([m, , n, p]) => [n, p, hfid(m), rev(m), S(R16, m, "zero_shot").foot.toFixed(2)]),
  [1050, 520, 2150, 650, 651], { size: 13 }));
M.push(note("Llama-3.2-3B was loaded from an ungated mirror with identical weights. The commercial model Gemini-3.1-Flash-Lite was queried through its API (temperature 0, at most 10 output tokens) only in the zero-shot condition on the first 286 restaurant test items because of free-tier quotas; it is used only as a reference point."));

// ================================================================ part 3 (full width): main results table + Fig k
const W2 = [];
const MAINC = [["zero_shot", "Zero-shot"], ["three_shot_fixed", "Fixed 3-shot"], ["SEEDS", "Random k=3\n(seed mean ± SD)"],
  ["random_len_k3", "Random k=3\nlength-matched"], ["rag_k3", "Retrieval k=3"], ["balanced_k3", "Class-balanced\nk=3"]];
W2.push(...tableCaption("main", "Accuracy and Macro-F1 (%) with 95% Bootstrap Confidence Intervals"));
const mainRows = [], groupStarts = [];
for (const ds of [R16, L14]) {
  groupStarts.push(mainRows.length);
  mainRows.push([`**${DS[ds].name} (n = ${DS[ds].n})**`, "", "", "", "", "", ""]);
  for (const [m, , n] of MODELS) {
    if (!S(ds, m, "zero_shot")) { mainRows.push([n, "pending", "", "", "", "", ""]); continue; }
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
W2.push(table(["Model", ...MAINC.map(c => c[1])], mainRows, [1500, 1480, 1480, 1460, 1480, 1480, 1522], { size: 13, groupStarts, shadeRows: groupStarts }));
W2.push(note(`Each cell: accuracy [percentile bootstrap CI] (first line) and macro-F1 [class-stratified bootstrap CI] (second line); random: mean ± SD over ${DS.rest16.R["gemma-2-2b"]?.n ?? 5} seeds (restaurants) and ${DS.lap14.R["gemma-2-2b"]?.n ?? 3} seeds (laptops). Bold: best accuracy per model and dataset. Majority class: ${f1(100 * st16.test.label_distribution.positive / st16.test.instances_kept)}% accuracy on restaurants, ${f1(100 * st14.test.label_distribution.positive / st14.test.instances_kept)}% on laptops.`));
W2.push(...figure("k", "fig_k.png", 640, 420, "Accuracy and macro-F1 as a function of the number of retrieved demonstrations k (k = 0: zero-shot) on restaurants (top) and laptops (bottom)."));

// ================================================================ part 4 (two columns): results
const D = [];
D.push(section("Results"));
D.push(body(`We report results in the order of the hypotheses. ${tref("main")} gives the main conditions with confidence intervals and ${tref("tests")} the confirmatory paired comparisons. Every LLM condition is far above the majority-class baseline, and a vote over the labels of the retrieved neighbours alone would reach only ${pctq(q16.cos.k3.majority_label_accuracy)}% (restaurants) and ${pctq(q14.cos.k3.majority_label_accuracy)}% (laptops) accuracy at k = 3, so the models do not simply copy their demonstrations.`));
D.push(sub("H1: Does Retrieval Improve on Zero-Shot Prompting?"));
D.push(body(`No. On restaurants, zero-shot accuracy is ${f1(zsRange(R16)[0])}–${f1(zsRange(R16)[1])}% and retrieval with k = 3 lowers it for ${of(h1r.nNeg, h1r.n)} models, by ${sgn(h1r.max)} to ${sgn(h1r.min)} points; the decrease is significant after Holm correction for ${names(h1r.sigNeg)}, and no model improves significantly. On laptops, where zero-shot accuracy is lower (${f1(zsRange(L14)[0])}–${f1(zsRange(L14)[1])}%) and there is more room for improvement, the change ranges from ${sgn(h1l.min)} to ${sgn(h1l.max)} points over ${word(h1l.n)} models, with a significant decrease for ${names(h1l.sigNeg)} and ${h1l.sigPos.length ? "a significant increase for " + names(h1l.sigPos) : "no significant increase"}. The paired intervals in ${tref("tests")} show that the largest possible gains compatible with the data are small: the upper bound of the 95% interval of Δaccuracy never exceeds ${f1(Math.max(...[...h1r.rows, ...h1l.rows].map(([, t]) => t.hi)))} points. Claim C1 is therefore not supported for ATSC with these models: similar demonstrations do not add information that the instruction does not already provide.`));
D.push(body(`Model size does not predict the effect. The smallest model, Gemma-2-2B, has the highest restaurant accuracy zero-shot, and Llama-3.2-3B is harmed most by retrieval, while models of similar size (Qwen2.5-7B, Mistral-7B) react differently. The H1 result also holds without the duplicated test item: scores computed without it differ from those with it by at most ${f1(Math.max(...Object.values(DS.rest16.S).concat(Object.values(DS.lap14.S)).map(o => Math.abs(o.acc - o.accND)).filter(Number.isFinite)))} points.`));

D.push(sub("H2: Is Retrieval Better Than Random or Fixed Demonstrations?"));
const rr = H[R16].h2r, rl = H[R16].h2l, rf = H[R16].h2f, lr = H[L14].h2r, ll = H[L14].h2l, lf = H[L14].h2f;
D.push(body(`No. Against random demonstrations with the same k, retrieval is never significantly better on either dataset (restaurants: Δ = ${sgn(rr.min)} to ${sgn(rr.max)} points; laptops: ${sgn(lr.min)} to ${sgn(lr.max)}), and the same holds against the length-matched random control (restaurants ${sgn(rl.min)} to ${sgn(rl.max)}, laptops ${sgn(ll.min)} to ${sgn(ll.max)}), which rules out prompt length as an explanation for any difference.${rr.sigNeg.length || lr.sigNeg.length ? ` Retrieval is even significantly *worse* than random for ${[rr.sigNeg.length ? names(rr.sigNeg) + " on restaurants" : "", lr.sigNeg.length ? names(lr.sigNeg) + " on laptops" : ""].filter(Boolean).join(" and ")}.` : ""} The fixed three-shot prompt, which shows the same three short examples to every query, is significantly better than retrieval for ${names(rf.sigNeg)} on restaurants${lf.sigNeg.length ? ` and ${names(lf.sigNeg)} on laptops` : ""}${rf.sigPos.length || lf.sigPos.length ? `, and significantly worse for ${names([...rf.sigPos, ...lf.sigPos])}` : ", and never significantly worse"}.`));
D.push(body(`The five random seeds quantify how much accuracy depends on which random examples are shown (${tref("seeds")}). On restaurants the seed standard deviation is only ${f1(Math.min(...Object.values(DS.rest16.R).map(r => r.sd)))}–${f1(Math.max(...Object.values(DS.rest16.R).map(r => r.sd)))} points, so a single random draw is a reasonable control for this task, contrary to the concern that one seed may be unrepresentative. On laptops the seed SD is larger (${f1(Math.min(...Object.values(DS.lap14.R).map(r => r.sd)))}–${f1(Math.max(...Object.values(DS.lap14.R).map(r => r.sd)))} points), which is why five seeds rather than one are needed there. Retrieval falls below the 95% seed interval for ${names(seedsBelow(R16))} on restaurants and ${names(seedsBelow(L14))} on laptops, inside it for ${names(seedsIn(R16))} (restaurants) and ${names(seedsIn(L14))} (laptops), and above it for ${names(seedsAbove(R16))} (restaurants) and ${names(seedsAbove(L14))} (laptops). That retrieval is sometimes slightly better and sometimes slightly worse than random selection, with differences of the same size as the seed spread, is what one expects if similarity has no systematic effect. Claim C2 is not supported.`));
D.push(...tableCaption("seeds", "Random Demonstrations Over Seeds vs. Retrieval (Accuracy, %)"));
const seedRows = [];
for (const ds of [R16, L14]) for (const [m, , n] of MODELS) {
  const r = DS[ds].R[m]; if (!r) continue;
  seedRows.push([`${n} (${DS[ds].short})`, String(r.n), `${f1(r.mean)} ± ${f1(r.sd)}`, `[${f1(r.lo)}, ${f1(r.hi)}]`, `${f1(r.min)}–${f1(r.max)}`, f1(r.rag)]);
}
D.push(table(["Model (dataset)", "Seeds", "Mean ± SD", "95% t-CI", "Range", "Retrieval k=3"], seedRows, [1500, 450, 800, 830, 720, 721], { size: 13 }));
D.push(spacer());

D.push(sub("H3: Do More Retrieved Demonstrations Help?"));
const k3r = H[R16].h3, k3l = H[L14].h3;
D.push(body(`Not necessarily, as H3 predicted. ${fref("k")} traces accuracy and macro-F1 over k. On restaurants no model improves over zero-shot at any k; Gemma-2-2B declines almost monotonically with k, and the planned comparison of k = 8 with k = 1 is significant only for ${names(k3r.sigNeg.concat(k3r.sigPos))} (Δ = ${sgn(k3r.min)} to ${sgn(k3r.max)} points across models). On laptops the direction depends on the model: k = 8 is significantly worse than k = 1 for ${names(k3l.sigNeg)} and significantly better for ${names(k3l.sigPos)}. The latter model is also the one that is hurt most by a single retrieved example (k = 1), so its recovery at larger k reflects a reduced penalty rather than a benefit over zero-shot. Claim C3 is not supported as a general rule, and the effect of k is model-specific rather than monotone.`));

D.push(sub("H4 and Other Selection Strategies"));
const b16 = H[R16].h4, b14 = H[L14].h4;
const bSig = b16.sigPos.concat(b14.sigPos);
D.push(body(`Class-balanced selection, which guarantees one example per class, is ${bSig.length ? "significantly better than plain retrieval only for " + names(bSig) : "never significantly better than plain retrieval after correction"} (restaurants: Δ = ${sgn(b16.min)} to ${sgn(b16.max)} points; laptops: ${sgn(b14.min)} to ${sgn(b14.max)}), and it is not better than zero-shot (${fref("strat")}). H4 is therefore not supported in general. ${fref("strat")} shows all eleven selection strategies on both datasets relative to zero-shot: almost every strategy and model lies to the left of zero, and the strategies are interleaved with the random-seed range. In the exploratory family (each strategy vs. MiniLM retrieval, Holm-corrected per model and dataset), the alternatives change accuracy by ${sgn(altRange(R16)[0])} to ${sgn(altRange(R16)[1])} points on restaurants and ${sgn(altRange(L14)[0])} to ${sgn(altRange(L14)[1])} on laptops; ${altSig.length === 0 ? "none differs significantly from the MiniLM baseline for any model" : `the only significant ${altSig.length === 1 ? "difference is" : "differences are"} ${altSig.map(x => `${ALTNAME[x.c]} for ${SHORT[x.m]} on ${x.ds === R16 ? "restaurants" : "laptops"} (${sgn(x.t.d)} points, Holm ${pv(x.t.ph)})`).join(" and ")}${altSig.every(x => x.t.d < 0) ? (altSig.length === 1 ? ", a decrease" : ", all decreases") : ""}`}. No alternative retriever or selection rule improves significantly on plain retrieval.`));
D.push({ wide: figure("strat", "fig_strat.png", 640, 400, "Accuracy change relative to zero-shot for every demonstration-selection strategy (k = 3) on restaurants (left) and laptops (right). The top row shows the mean and range over five random seeds.") });
D.push(body(`**Does better retrieval help?** ${tref("quality")} measures the selected demonstrations directly. The alternative encoders do retrieve “better” neighbours by the usual criterion: the sentiment-tuned encoder raises the share of demonstrations that share the query’s label from ${pctq(q16.cos.k3.label_agreement)}% to ${pctq(q16.senti.k3.label_agreement)}% and BGE to ${pctq(q16.bge.k3.label_agreement)}%. Yet the mean accuracy of the six models hardly changes, and across the ten strategies the Spearman correlation between label agreement and mean accuracy is ρ = ${neg(rho.acc.toFixed(2))} (${pv(rho.pacc)}) on restaurants and ρ = ${neg(rhoL.acc.toFixed(2))} (${pv(rhoL.pacc)}) on laptops, and with macro-F1 ρ = ${neg(rho.f1.toFixed(2))} and ${neg(rhoL.f1.toFixed(2)) }, i.e., never positive (${fref("quality")}). On laptops the sentiment-tuned encoder raises label agreement from ${pctq(q14.cos.k3.label_agreement)}% to ${pctq(q14.senti.k3.label_agreement)}%, again without raising mean accuracy. On restaurants, class-balanced selection, which by construction has the lowest label agreement (33%), even reaches the highest mean accuracy; on laptops the highest mean accuracy belongs to random selection. Retrieval quality is therefore not the bottleneck: improving the embedding model would not rescue claims C1 and C2.`));
D.push(...tableCaption("quality", "Properties of the Selected Demonstrations (k = 3) and Mean Accuracy of the Six Models"));
const QL = { rag_k3: "Similarity (MiniLM)", rag_textkey_k3: "Similarity, sentence key", random_k3: "Random (seed 42)", random_len_k3: "Random, length-matched",
  balanced_k3: "Class-balanced", mmr_k3: "MMR", rag_hybrid_k3: "Hybrid", rag_bge_k3: "Similarity (BGE)", rag_senti_k3: "Similarity (sentiment enc.)", rag_ce_k3: "Cross-encoder" };
const QK = { rag_k3: "cos", rag_textkey_k3: "text_only", random_k3: "random", random_len_k3: "random_len", balanced_k3: "balanced", mmr_k3: "mmr", rag_hybrid_k3: "hybrid", rag_bge_k3: "bge", rag_senti_k3: "senti", rag_ce_k3: "ce" };
const qL = c => DS.lap14.Q.find(x => x.c === c);
D.push(table(["Strategy", "Same label (%)\nRest / Lap", "Neutral share,\nneutral queries\nRest / Lap", "Label vote\nacc. (%)\nRest / Lap", "Mean acc. (%)\nRest / Lap", "Mean F1 (%)\nRest / Lap"],
  DS.rest16.Q.map(q => [QL[q.c] || q.c, `${f1(q.agree)} / ${f1(qL(q.c)?.agree)}`, `${f1(q.neu)} / ${f1(qL(q.c)?.neu)}`,
    `${pctq(q16[QK[q.c]].k3.majority_label_accuracy)} / ${pctq(q14[QK[q.c]].k3.majority_label_accuracy)}`, `${f1(q.acc)} / ${f1(qL(q.c)?.acc)}`, `${f1(q.f1)} / ${f1(qL(q.c)?.f1)}`]),
  [1400, 780, 800, 760, 780, 761], { size: 13 }));
D.push(note("Same label: share of demonstrations whose label equals the query’s gold label. Neutral share: share of neutral demonstrations for the neutral queries (28 on restaurants, 169 on laptops). Label vote: accuracy of predicting the majority label of the three demonstrations, without an LLM."));
D.push({ wide: figure("quality", "fig_quality.png", 640, 240, `Label agreement of the selected demonstrations vs. mean accuracy of the six models (k = 3). Spearman ρ = ${neg(rho.acc.toFixed(2))} (restaurants, ${pv(rho.pacc)}) and ${neg(rhoL.acc.toFixed(2))} (laptops, ${pv(rhoL.pacc)}).`) });

D.push(sub("H5: Robustness to the Prompt Template"));
const t16 = H[R16].h5, t14 = H[L14].h5;
const mL = "mistral-7b", mT = T(L14, mL, "tplB_rag_k3", "tplB_zero_shot");
const tbWorse = [R16, L14].flatMap(ds => MODELS.map(([m]) => [ds, m]).filter(([ds2, m]) => { const t = T(ds2, m, "tplB_rag_k3", "tplB_random_k3"); return t && t.ph < 0.05 && t.d < 0; }));
const tbBetter = [R16, L14].flatMap(ds => MODELS.map(([m]) => [ds, m]).filter(([ds2, m]) => { const t = T(ds2, m, "tplB_rag_k3", "tplB_random_k3"); return t && t.ph < 0.05 && t.d > 0; }));
D.push(body(`Template B changes the absolute numbers and, in one case, the conclusion about retrieval (${tref("tpl")}). With template B, retrieval is significantly worse than zero-shot for ${names(t16.sigNeg)} on restaurants${t14.sigNeg.length ? ` and ${names(t14.sigNeg)} on laptops` : ""}, and significantly better ${t16.sigPos.length || t14.sigPos.length ? `for ${[t16.sigPos.length ? names(t16.sigPos) + " on restaurants" : "", t14.sigPos.length ? names(t14.sigPos) + " on laptops" : ""].filter(Boolean).join(" and ")}` : "for no model"}. ${mT && mT.ph < 0.05 ? `The gain for Mistral-7B on laptops (${sgn(mT.d)} points, Holm ${pv(mT.ph)}) is the only significant benefit of retrieval over zero-shot in the study. Its cause is visible in the per-class results: with the template-B zero-shot prompt Mistral-7B recognizes only ${f1(S(L14, mL, "tplB_zero_shot").Rneu)}% of the neutral items, and demonstrations restore neutral predictions. The random-demonstration control under template B settles whether similarity plays a role: random demonstrations raise accuracy even more (${sgn(T(L14, mL, "tplB_random_k3", "tplB_zero_shot").d)} points over zero-shot, Holm ${pv(T(L14, mL, "tplB_random_k3", "tplB_zero_shot").ph)}), and retrieval is not better than random (${sgn(T(L14, mL, "tplB_rag_k3", "tplB_random_k3").d)} points, Holm ${pv(T(L14, mL, "tplB_rag_k3", "tplB_random_k3").ph)}). The gain therefore comes from showing examples of the label space, not from their similarity, which is consistent with H2. Across both datasets and all models, retrieval under template B is never significantly better than random demonstrations under template B${tbWorse.length ? ` and is significantly worse for ${tbWorse.map(([ds, m]) => `${SHORT[m]} on ${ds === R16 ? "restaurants" : "laptops"}`).join(" and ")}` : ""}. ` : ""}The template itself matters more than retrieval for some models: on restaurants template B raises zero-shot accuracy for ${of(tplBbetter(R16).length, avail(R16, ["zero_shot", "tplB_zero_shot"]).length)} models (Llama-3.2-3B from ${f1(S(R16, "llama-3.2-3b", "zero_shot").acc)}% to ${f1(S(R16, "llama-3.2-3b", "tplB_zero_shot").acc)}%), whereas on laptops it lowers it for ${of(avail(L14, ["zero_shot", "tplB_zero_shot"]).length - tplBbetter(L14).length, avail(L14, ["zero_shot", "tplB_zero_shot"]).length)} models, mainly through lower neutral recall. H5 is thus supported for the question this study asks: under both templates, similarity-based retrieval is never better than random demonstrations, while the best template is model- and domain-specific.`));
D.push(...tableCaption("tpl", "Accuracy (%) Under Templates A and B"));
const tplRows = [];
const tplP = (ds, m, a, b) => T(ds, m, a, b) ? `${sgn(T(ds, m, a, b).d)} (${pf(T(ds, m, a, b).ph)})` : "–";
for (const ds of [R16, L14]) for (const [m, , n] of MODELS) {
  if (!S(ds, m, "tplB_zero_shot")) continue;
  tplRows.push([`${n} (${DS[ds].short})`, f1(S(ds, m, "zero_shot").acc), f1(S(ds, m, "tplB_zero_shot").acc), f1(S(ds, m, "rag_k3").acc), f1(S(ds, m, "tplB_rag_k3")?.acc), f1(S(ds, m, "tplB_random_k3")?.acc),
    tplP(ds, m, "tplB_rag_k3", "tplB_zero_shot"), tplP(ds, m, "tplB_rag_k3", "tplB_random_k3")]);
}
D.push(table(["Model (dataset)", "ZS\nA", "ZS\nB", "Retr.\nA", "Retr.\nB", "Rand.\nB", "B: Retr. − ZS\n(Holm p)", "B: Retr. − Rand.\n(Holm p)"], tplRows, [1260, 380, 380, 400, 400, 400, 900, 901], { size: 11 }));
D.push(spacer());

D.push(sub("Per-Class Results and the Neutral Class"));
D.push(body(`${tref("perclass")} reports precision, recall and F1 per class for zero-shot prompting and retrieval. Positive and negative aspects are recognized well by every model; the neutral class is the main weakness and the main source of the differences in macro-F1. On restaurants, neutral recall is low for most models and retrieval lowers it further for several of them, mostly by turning neutral items into negative ones. Precision on neutral is unstable because some models predict neutral very rarely (Phi-3-mini predicts it for only a handful of items, so its neutral precision of 100% rests on one or two predictions).`));
D.push(body(`With only 28 neutral items, restaurant neutral F1 is fragile: the class-stratified interval for Gemma-2-2B zero-shot spans ${f1(S(R16, "gemma-2-2b", "zero_shot").Fneu_lo)}–${f1(S(R16, "gemma-2-2b", "zero_shot").Fneu_hi)}%, and in the sensitivity analysis a single additional correct neutral prediction changes neutral F1 by ${f1(Math.min(...Object.values(DS.rest16.N).map(o => o.d1)))}–${f1(Math.max(...Object.values(DS.rest16.N).map(o => o.d1)))} points, more than many of the differences between conditions. The laptop test set has ${st14.test.label_distribution.neutral} neutral items, and there one item changes neutral F1 by only ${f1(Math.min(...Object.values(DS.lap14.N).map(o => o.d1)))}–${f1(Math.max(...Object.values(DS.lap14.N).map(o => o.d1)))} points. Since the conclusions about H1–H3 are the same on both datasets and rest on accuracy, which is dominated by the large classes, they do not depend on the noisy restaurant neutral estimates; differences in restaurant neutral F1 should not be interpreted on their own.`));

D.push(sub("Error Analysis: Why Does Retrieval Not Help?"));
const e = (ds, m, c) => DS[ds].E[`${m}|${c}`];
const eR = MODELS.map(([m]) => e(R16, m, "rag_k3")).filter(Boolean);
const harmedMajWrong = range(eR.map(x => x.harmed_majority_wrong));
const agree3 = MODELS.map(([m]) => [m, e(R16, m, "rag_k3")]).filter(([, x]) => x && x.acc_agree3 < x.acc_agree3_zs);
D.push(body(`${tref("errors")} tests five candidate explanations for the absence of a benefit, using the items on which retrieval changed the prediction relative to zero-shot.`));
D.push(body(`*(i) Embedding quality.* If poor neighbours were the cause, better encoders should help; they raise label agreement but not accuracy (Section V-D). *(ii) Class imbalance.* Neighbours inherit the class imbalance of the pool: on restaurants only ${pctq(q16.cos.k3.neutral_share_for_neutral_queries)}% of the demonstrations retrieved for neutral queries are neutral (laptops: ${pctq(q14.cos.k3.neutral_share_for_neutral_queries)}%). This explains part of the neutral errors, but balancing the classes does not remove the gap to zero-shot. *(iii) Label copying.* Among the items that retrieval harmed, the majority label of the demonstrations was wrong in only ${f1(harmedMajWrong[0])}–${f1(harmedMajWrong[1])}% of cases on restaurants, and with retrieval the models agreed with the demonstrations’ majority label hardly more often than their zero-shot predictions already did (${tref("errors")}). Errors are thus not mainly caused by copying wrong labels. *(iv) Interference.* The strongest evidence comes from items whose three retrieved demonstrations *all* carry the gold label: even there, retrieval is less accurate than zero-shot for ${of(agree3.length, eR.length)} models (e.g., Llama-3.2-3B ${f1(e(R16, "llama-3.2-3b", "rag_k3").acc_agree3)}% vs. ${f1(e(R16, "llama-3.2-3b", "rag_k3").acc_agree3_zs)}%). Correctly labelled but different sentences and aspects therefore distract the model—a semantic interference effect that is independent of label quality. *(v) Prior knowledge.* Zero-shot accuracy is already high and the remaining errors are concentrated in genuinely ambiguous neutral items, where demonstrations cannot supply the missing information. Demonstration *order* has little effect: placing the most similar example next to the query changes accuracy by ${sgn(Math.min(...[R16, L14].flatMap(ds => MODELS.map(([m]) => T(ds, m, "rag_rev_k3", "rag_k3")?.d)).filter(Number.isFinite)))} to ${sgn(Math.max(...[R16, L14].flatMap(ds => MODELS.map(([m]) => T(ds, m, "rag_rev_k3", "rag_k3")?.d)).filter(Number.isFinite)))} points across both datasets, never significantly after correction.`));
D.push(...tableCaption("errors", "Error Analysis of Retrieval (k = 3) Relative to Zero-Shot"));
const errRows = [];
for (const ds of [R16, L14]) for (const [m, , n] of MODELS) {
  const x = e(ds, m, "rag_k3"); if (!x) continue;
  errRows.push([`${n} (${DS[ds].short})`, `${x.helped} / ${x.harmed}`, f1(x.harmed_majority_wrong), `${f1(x.follow_demo_majority)} / ${f1(x.zs_equals_demo_majority)}`,
    `${f1(x.acc_agree3)} / ${f1(x.acc_agree3_zs)}`, `${f1(x.acc_agree0)} / ${f1(x.acc_agree0_zs)}`]);
}
D.push(table(["Model (dataset)", "Helped /\nharmed", "Harmed: demo\nmajority wrong (%)", "Follows demo\nmajority: Retr. / ZS", "Acc., 3/3 demos\ncorrect: Retr. / ZS", "Acc., 0/3 demos\ncorrect: Retr. / ZS"],
  errRows, [1400, 560, 760, 780, 760, 761], { size: 12 }));
D.push(note("Helped/harmed: items correct only with retrieval / only zero-shot. The last two columns compare retrieval and zero-shot on the same subsets of items, defined by how many of the three retrieved demonstrations carry the gold label."));

D.push(sub("Train/Test Overlap"));
D.push(body(`The duplicated sentences have the same aspect and label in train and test and are retrieved at rank 1 for their own test item, so retrieval conditions effectively see the answer for these items. Removing them changes accuracy by at most ${f1(Math.max(...Object.values(DS.rest16.S).concat(Object.values(DS.lap14.S)).map(o => Math.abs(o.acc - o.accND)).filter(Number.isFinite)))} points and macro-F1 by at most ${f1(Math.max(...Object.values(DS.rest16.S).concat(Object.values(DS.lap14.S)).map(o => Math.abs(o.f1 - o.f1ND)).filter(Number.isFinite)))} points in any condition, and no conclusion changes. The overlap is too small to bias the comparison, and its direction would favour retrieval, which strengthens rather than weakens our negative result.`));

D.push(sub("Quantization and Compute Precision"));
const precRows = [];
for (const ds of [R16, L14]) for (const r of DS[ds].prec) {
  precRows.push([`${SHORT[r.base]} ${r.variant.endsWith("bf16") ? "bf16 compute" : "fp16"} (${DS[ds].short})`, r.condition === "zero_shot" ? "ZS" : "Retr.",
    `${f1(100 * r.acc_var)} / ${f1(100 * r.acc_base)}`, `${sgn(100 * r.dacc)} [${sgn(100 * r.dacc_lo)}, ${sgn(100 * r.dacc_hi)}]`, pf(r.p),
    `${r.foot_var.toFixed(2)} / ${r.foot_base.toFixed(2)}`, `${Math.round(r.ms_var)} / ${Math.round(r.ms_base)}`]);
}
const precModels = [...new Set(DS.rest16.prec.map(r => r.variant))];
const PV = (v, c, ds = R16) => DS[ds].prec.find(r => r.variant === v && r.condition === c);
const fpRows = fp16All;
const g3z = PV("gemma-3-4b-bf16", "zero_shot"), g3r = PV("gemma-3-4b-bf16", "rag_k3");
const g3all = precAll.filter(r => r.variant === "gemma-3-4b-bf16");
const sigPrec = fpRows.filter(r => r.p < 0.05);
const pairs = [...new Set(precAll.map(r => r.variant + "|" + r.ds))].map(k => k.split("|"));
const sameSign = pairs.filter(([v, ds]) => { const z = PV(v, "zero_shot", ds), r = PV(v, "rag_k3", ds); return z && r && Math.sign(r.acc_var - z.acc_var) === Math.sign(r.acc_base - z.acc_base); });
D.push(body(`${tref("prec")} compares each precision variant with the corresponding 4-bit NF4 run on the same items of both datasets. NF4 reduced weight memory by ${precRange.mem[0]}–${precRange.mem[1]}% (e.g., Llama-3.2-3B from ${precZ.foot_var.toFixed(2)} GB to ${precZ.foot_base.toFixed(2)} GB). The accuracy differences between fp16 and NF4 range from ${sgn(precRange.d[0])} to ${sgn(precRange.d[1])} points and go in both directions: NF4 is more accurate for Llama-3.2-3B in all four comparisons and less accurate for Gemma-2-2B in three of four, and ${word(sigPrec.length)} of ${word(fpRows.length)} comparisons reach uncorrected significance (p < 0.05); the two versions agree on ${f1(100 * Math.min(...fpRows.map(r => r.agree)))}–${f1(100 * Math.max(...fpRows.map(r => r.agree)))}% of predictions. Quantization therefore shifts accuracy by model-specific amounts of up to ${f1(Math.max(...fp16All.map(r => Math.abs(100 * r.dacc))))} points, but it does not change the comparison of interest: the effect of retrieval relative to zero-shot has the same sign in both precisions for ${of(sameSign.length, pairs.length)} model–dataset pairs. Latency differs by at most ${Math.round(100 * Math.max(...fpRows.map(r => Math.abs(r.ms_var / r.ms_base - 1))))}% in either direction, since NF4 weights are de-quantized on the fly. For Gemma-3-4B, fp16 computation is unusable (empty outputs), so the main runs use fp32 computation, which makes it the slowest model per instance (${Math.round(S(R16, "gemma-3-4b", "zero_shot").ms)} ms zero-shot vs. ${Math.round(S(R16, "gemma-2-2b", "zero_shot").ms)}–${Math.round(S(R16, "mistral-7b", "zero_shot").ms)} ms for the others). bf16 computation, which has the dynamic range of fp32, produces ${f1(100 * Math.min(...g3all.map(r => r.agree)))}–${f1(100 * Math.max(...g3all.map(r => r.agree)))}% identical predictions on both datasets (no significant difference), and lowers peak memory from ${g3z.peak_base.toFixed(2)} to ${g3z.peak_var.toFixed(2)} GB, but it is ${Math.round(100 * (g3z.ms_var / g3z.ms_base - 1))}% slower on the T4, which has no native bf16 support. The choice of fp32 computation therefore does not affect any reported accuracy.`));
D.push(...tableCaption("prec", "Precision Variants vs. 4-Bit NF4 (Same Items)"));
D.push(table(["Variant (dataset)", "Cond.", "Acc. variant /\nNF4 (%)", "Δacc [95% CI]", "McNemar\np", "Weights (GB)\nvariant / NF4", "ms / inst.\nvariant / NF4"],
  precRows.length ? precRows : [["–", "", "", "", "", "", ""]], [1420, 420, 720, 900, 520, 520, 521], { size: 12 }));
D.push(spacer());

D.push(sub("Efficiency"));
D.push(body(`${tref("eff")} lists the measured costs. Retrieval itself costs a few milliseconds on a CPU, but three demonstrations roughly double the prompt length and increase generation time by ${latMin}–${latMax}% at k = 3, and more at k = 8. Peak GPU memory stays below ${Math.ceil(Math.max(...MODELS.map(([m]) => S(R16, m, "rag_k8")?.peak ?? 0)))} GB for every quantized model and condition, so all six models fit on a consumer GPU with 8 GB of memory. Since retrieval does not improve accuracy, its additional cost is not justified for this task.`));
D.push(...tableCaption("eff", "Cost per Model on Restaurants (Batch Size 8)"));
D.push(table(["Model", "Weights\n(GB)", "Peak GPU (GB)\nZS / Retr.", "Prompt tokens\nZS / Retr.", "Latency (ms)\nZS / Retr."],
  MODELS.map(([m, , n]) => [n + (m === "gemma-3-4b" ? "*" : ""), S(R16, m, "zero_shot").foot.toFixed(2),
    `${S(R16, m, "zero_shot").peak.toFixed(1)} / ${S(R16, m, "rag_k3").peak.toFixed(1)}`,
    `${Math.round(S(R16, m, "zero_shot").tok)} / ${Math.round(S(R16, m, "rag_k3").tok)}`,
    `${Math.round(S(R16, m, "zero_shot").ms)} / ${Math.round(S(R16, m, "rag_k3").ms)}`]),
  [1300, 700, 1007, 1007, 1007], { size: 13 }));
D.push(note("Retr.: retrieval with k = 3, template A. *Gemma-3-4B computed in fp32 (Section IV-B)."));
D.push(sub("Commercial Model"));
D.push(body(`As a reference point, Gemini-3.1-Flash-Lite reached 97.9% accuracy and 87.4% macro-F1 zero-shot on the first 286 restaurant test items, compared with 94.4–96.5% accuracy for the six quantized open models on the same items. Retrieval could not be evaluated for this model, so we draw no conclusion about retrieval for commercial models.`));

// ---- discussion
D.push(section("Discussion"));
D.push(sub("Relation to the Claims in the Introduction"));
D.push(body(`The three claims stated in Section I fare differently. C1 (similar demonstrations help) is not supported on either domain: of ${h1r.n + h1l.n} model–dataset combinations, retrieval improved accuracy significantly in none and lowered it significantly in ${h1r.sigNeg.length + h1l.sigNeg.length}; the single significant gain under the alternative template (Section V-E) is matched by random demonstrations under that template, so it is a benefit of demonstrations, not of similarity. C2 (similarity is what helps) is not supported: retrieval is never better than random or length-matched random demonstrations (and in one case significantly worse), and making retrieval better by standard criteria does not make the models better. C3 (more helps) is false as a general rule, as H3 anticipated: the effect of k is model-specific and in several cases negative. The laptop domain, with lower zero-shot accuracy and a much larger neutral class, was added precisely because a ceiling effect on restaurants could have hidden a benefit of retrieval; the same pattern there makes a pure ceiling explanation unlikely.`));
D.push(sub("Relation to Prior Work"));
D.push(body(`Our results are consistent with Min et al. [@min], who found that demonstration content matters little once format and label space are conveyed, and they extend this finding to the selection of demonstrations in ABSA: when the instruction already defines a three-way label space, similarity adds nothing measurable. They do not contradict Liu et al. [@liuGood] and Rubin et al. [@rubin], whose gains were obtained with base models and tasks in which demonstrations must also define the task, nor the ABSA retrieval studies [@wangRetr,faima,jian], which address extraction tasks where demonstrations teach the output structure; Wang et al. themselves note that the choice of examples has only a slight impact for their largest model. Rather, our results delimit them: the benefit of retrieval reported for structured ABSA tasks should not be assumed for aspect-term classification with instruction-tuned models. Compared with the evaluations of Zhang et al. [@zhangReality] and Bai et al. [@bai], which found LLMs competitive on ATSC with random demonstrations, we show that the choice of demonstrations does not change this picture, and that statistically controlled comparisons are needed to see it: several differences between conditions of 1–2 points, comparable to gains reported in prior work, are within the paired confidence intervals and the seed spread observed here.`));
D.push(body(`The error analysis suggests a mechanism. Zhao et al. [@zhao] attributed few-shot errors to majority-label and recency biases, which would predict that wrong demonstration labels cause errors and that order matters. In our data both effects are weak: harmed items mostly had correct demonstration labels, and reversing the order changed little. The remaining explanation is interference: additional sentences about other aspects, even correctly labelled, compete with the query for the model’s attention. This differs from the long-context “lost in the middle” effect [@lostMiddle], which concerns inputs far longer than our prompts of at most about 450 tokens.`));
D.push(sub("Practical Implications"));
D.push(body(`For ATSC with small instruction-tuned models, a carefully worded zero-shot prompt—or a small fixed set of one example per class—is a cheaper and at least as accurate choice as retrieval. If retrieval is used, the template should be validated per model, since the template had a larger effect than retrieval for some models. 4-bit quantization is safe for this task and makes the models deployable on 8 GB GPUs, but compute precision must be checked per model and GPU, as Gemma-3 shows: fp16 fails, while bf16 and fp32 give the same predictions at different speed and memory cost.`));

D.push(section("Limitations"));
D.push(bullet(`**Task and data.** We study ATSC on two English review domains. Structured ABSA tasks (triplets, quadruples), other languages and other domains may behave differently, in particular when demonstrations must teach an output format.`));
D.push(bullet(`**Models.** We evaluate open models with 2–8B parameters under 4-bit quantization; larger models, base (non-instruction-tuned) models and commercial models with retrieval were not evaluated. The commercial model was evaluated only partially and only zero-shot.`));
D.push(bullet(`**Retrievers.** We compare five off-the-shelf retrievers and three label- or diversity-aware selection rules but do not train a task-specific retriever as in [@wangRetr,rubin]; a trained retriever might select more useful demonstrations, although the absence of any correlation between label agreement and accuracy suggests limited headroom.`));
D.push(bullet(`**Statistical power.** The restaurant test set has 28 neutral items, so neutral-class estimates are noisy (Section V-F). With about 600 test items, differences below roughly 1.5–2 accuracy points cannot be detected reliably; our conclusions concern the absence of effects of the size usually reported, not of arbitrarily small effects.`));
D.push(bullet(`**Prompting.** Two templates, greedy decoding and k ≤ 8 were tested. Calibration methods [@zhao], chain-of-thought prompting and longer contexts were outside the scope.`));
D.push(bullet(`**Seeds and variance.** Five random seeds per dataset quantify selection variance; the laptop seed SD of up to ${f1(Math.max(...Object.values(DS.lap14.R).map(r => r.sd)))} points shows that single-seed random baselines can mislead on harder datasets, and more seeds would narrow the intervals further.`));
D.push(bullet(`**Hardware.** Latency and memory refer to one T4 GPU with batch size 8; other hardware and batch sizes will give different absolute values, although the relative costs should be similar.`));

D.push(section("Conclusion"));
D.push(body(`We tested, under controlled conditions, whether similarity-based retrieval of labelled demonstrations improves in-context aspect-term sentiment classification with small quantized LLMs. Across six models and two domains, retrieval did not improve over zero-shot prompting (H1 not supported), was not better than random, length-matched random or fixed demonstrations (H2 not supported), and more demonstrations did not reliably help (H3 supported). Better retrievers, class-balanced and diversity-aware selection, a different demonstration order and, with one explained exception, a different prompt template did not change these conclusions. The error analysis points to interference from demonstrations rather than to poor retrieval or label copying. Future work should test the same controls on structured ABSA tasks, with trained retrievers and larger models, and report matched random and fixed baselines with paired statistics as a matter of course.`));

D.push(section("Data and Code Availability"));
D.push(body(`The code, the preprocessed data splits, all demonstration selections, every model output (one JSONL file per model and condition with the raw generation and the parsed label), the analysis scripts and the environment records are available at https://github.com/MohammadRezaNamvarNejad/ABSA-LLM (to be made public upon publication).`));
D.push(section("Acknowledgment"));
D.push(body(`The authors thank the faculty members of the Department of Computer Engineering and Information Technology at Islamic Azad University, Qazvin Branch, for their constructive comments. The first author also thanks his family and his spouse for their patience and support.`));
D.push(section("References"));

// ---- full width per-class table (placed before references in part 4 via separate section)
const W3 = [];
W3.push(...tableCaption("perclass", "Per-Class Precision, Recall and F1 (%) for Zero-Shot (ZS) and Retrieval k = 3 (Retr.)"));
const pcRows = [], pcGroups = [];
for (const ds of [R16, L14]) {
  pcGroups.push(pcRows.length);
  pcRows.push([`**${DS[ds].name}**`, "", "", "", "", "", "", "", "", ""]);
  for (const [m, , n] of MODELS) {
    const pz = DS[ds].P[`${m}|zero_shot`], pr = DS[ds].P[`${m}|rag_k3`], sz = S(ds, m, "zero_shot"), sr = S(ds, m, "rag_k3");
    if (!pz || !pr) continue;
    const c = (a, b) => `${f1(a)} / ${f1(b)}`;
    pcRows.push([n, c(pz.Ppos, pr.Ppos), c(pz.Rpos, pr.Rpos), c(sz.Fpos, sr.Fpos), c(pz.Pneg, pr.Pneg), c(pz.Rneg, pr.Rneg), c(sz.Fneg, sr.Fneg),
      c(pz.Pneu, pr.Pneu), c(pz.Rneu, pr.Rneu), `${c(sz.Fneu, sr.Fneu)}\n[${f1(sz.Fneu_lo)}–${f1(sz.Fneu_hi)}] / [${f1(sr.Fneu_lo)}–${f1(sr.Fneu_hi)}]`]);
  }
}
W3.push(table(["Model", "Pos P", "Pos R", "Pos F1", "Neg P", "Neg R", "Neg F1", "Neu P", "Neu R", "Neu F1 [95% CI]"], pcRows,
  [1300, 880, 880, 880, 880, 880, 880, 880, 880, 1342], { size: 12, groupStarts: pcGroups, shadeRows: pcGroups }));
W3.push(note("Each cell: zero-shot / retrieval. Neutral F1 intervals: percentile bootstrap. Restaurants have 28 neutral test items, laptops 169."));

// ---- tests table (full width)
const W4 = [];
W4.push(...tableCaption("tests", "Confirmatory Comparisons: Δaccuracy (Points) [95% Paired Bootstrap CI] and Holm-Corrected McNemar p"));
const TC = [["rag_k3", "zero_shot", "H1: Retr. − ZS"], ["rag_k3", "random_k3", "H2: Retr. − random"], ["rag_k3", "random_len_k3", "H2: Retr. − len.-matched"],
  ["rag_k3", "three_shot_fixed", "H2: Retr. − fixed 3"], ["rag_k8", "rag_k1", "H3: k=8 − k=1"], ["balanced_k3", "rag_k3", "H4: balanced − Retr."], ["tplB_rag_k3", "tplB_zero_shot", "H5: (B) Retr. − ZS"]];
const tRows = [], tGroups = [];
for (const ds of [R16, L14]) {
  tGroups.push(tRows.length);
  tRows.push([`**${DS[ds].name}**`, ...TC.map(() => "")]);
  for (const [m, , n] of MODELS) {
    if (!T(ds, m, "rag_k3", "zero_shot")) continue;
    tRows.push([n, ...TC.map(([a, b]) => {
      const t = T(ds, m, a, b); if (!t) return "–";
      const s = `${sgn(t.d)} [${sgn(t.lo)}, ${sgn(t.hi)}]\n${pv(t.ph)}`;
      return t.ph < 0.05 ? boldLines(s) : s;
    })]);
  }
}
W4.push(table(["Model", ...TC.map(c => c[2])], tRows, [1300, 1270, 1270, 1270, 1270, 1270, 1270, 1272], { size: 12, groupStarts: tGroups, shadeRows: tGroups }));
W4.push(note("Negative values: the first condition is worse. Bold: Holm-corrected p < 0.05 within the confirmatory family of the model and dataset. Paired CIs and Δmacro-F1 for all comparisons, and the exploratory families, are in the released analysis files."));

function refList() {
  return order.map((k, i) => new Paragraph({
    children: [new TextRun({ text: `[${i + 1}]`, font: FONT, size: 16 }), new TextRun({ text: "\t" + REFS[k], font: FONT, size: 16 })],
    indent: { left: 360, hanging: 360 }, tabStops: [{ type: TabStopType.LEFT, position: 360 }],
    alignment: AlignmentType.JUSTIFIED, spacing: { after: 20 },
  }));
}

// ================================================================ document
// Results text refers to the tests and per-class tables; place them as full-width blocks right after the main table.
const page = { size: { width: 11906, height: 16838 }, margin: { top: 1077, bottom: 1440, left: 812, right: 812 } };
const two = { page, type: SectionType.CONTINUOUS, column: { count: 2, space: 239, equalWidth: true } };
const one = { page, type: SectionType.CONTINUOUS, column: { count: 1 } };
const refs = refList(); // after all text has been built, so numbering is complete
const unused = Object.keys(REFS).filter(k => !order.includes(k));
if (unused.length) console.log("unused refs:", unused.join(", "));
// two-column results text, interrupted by full-width figures ({ wide: [...] } markers in D)
function splitWide(items) {
  const out = []; let cur = [];
  for (const it of items) {
    if (it && it.wide) { if (cur.length) out.push({ properties: two, children: cur }); out.push({ properties: one, children: it.wide }); cur = []; }
    else cur.push(it);
  }
  if (cur.length) out.push({ properties: two, children: cur });
  return out;
}
const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: SZ } } } },
  sections: [
    { properties: { page }, children: [...title, authors, new Paragraph({ children: [], spacing: { after: 200 } })] },
    { properties: two, children: C },
    { properties: one, children: W1 },
    { properties: two, children: M },
    { properties: one, children: [...W2, ...W4, ...W3] },
    ...splitWide([...D, ...refs]),
  ],
});
Packer.toBuffer(doc).then(b => {
  fs.writeFileSync(path.join(__dirname, "ABSA-Article-revised.docx"), b);
  console.log("written", b.length, "bytes,", order.length, "references,", Object.keys(TAB).length, "tables,", Object.keys(FIG).length, "figures");
  if (MISSING.length) console.log("MISSING runs (" + MISSING.length + "):", MISSING.join(" "));
});
