// Builds the revised IEEE-style paper (A4, two columns) from summary.txt and k_ablation.png.
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  AlignmentType, WidthType, BorderStyle, SectionType, TabStopType, VerticalAlign,
  ShadingType, FootnoteReferenceRun,
} = require("docx");

// ---------------------------------------------------------------- data
const rows = fs.readFileSync("summary.txt", "utf8").trim().split(/\r?\n/).map(l => l.split(";"));
const S = {};
const F = ["acc", "acc_lo", "acc_hi", "f1", "f1_lo", "f1_hi", "f1_pos", "f1_neg", "f1_neu", "invalid",
  "ptok", "ms", "gtps", "peak", "foot"];
for (const r of rows) {
  const o = {};
  F.forEach((k, i) => (o[k] = parseFloat(r[i + 2])));
  S[`${r[0]}|${r[1]}`] = o;
}
const MODELS = [
  ["gemma-2-2b", "Gemma-2-2B-it", "2.6B"],
  ["llama-3.2-3b", "Llama-3.2-3B-Instruct", "3.2B"],
  ["phi-3-mini", "Phi-3-mini-4k-instruct", "3.8B"],
  ["gemma-3-4b", "Gemma-3-4B-it", "4.3B"],
  ["qwen2.5-7b", "Qwen2.5-7B-Instruct", "7.6B"],
  ["mistral-7b", "Mistral-7B-Instruct-v0.3", "7.2B"],
];
const pct = v => (100 * v).toFixed(1);
const g = (m, c) => S[`${m}|${c}`];

// ---------------------------------------------------------------- references (numbered by first citation)
const REFS = {
  pontiki: 'M. Pontiki, D. Galanis, H. Papageorgiou, I. Androutsopoulos, S. Manandhar, M. AL-Smadi, M. Al-Ayyoub, Y. Zhao, B. Qin, O. De Clercq, V. Hoste, M. Apidianaki, X. Tannier, N. Loukachevitch, E. Kotelnikov, N. Bel, S. M. Jiménez-Zafra, and G. Eryiğit, "SemEval-2016 Task 5: Aspect based sentiment analysis," in Proc. 10th Int. Workshop on Semantic Evaluation (SemEval-2016), San Diego, CA, USA, 2016, pp. 19–30.',
  zhangSurvey: 'W. Zhang, X. Li, Y. Deng, L. Bing, and W. Lam, "A survey on aspect-based sentiment analysis: Tasks, methods, and challenges," IEEE Trans. Knowl. Data Eng., vol. 35, no. 11, pp. 11019–11038, 2023.',
  hua: 'Y. C. Hua, P. Denny, J. Wicker, and K. Taskova, "A systematic review of aspect-based sentiment analysis: Domains, methods, and trends," Artif. Intell. Rev., vol. 57, art. no. 296, 2024.',
  tang: 'D. Tang, B. Qin, and T. Liu, "Aspect level sentiment classification with deep memory network," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), Austin, TX, USA, 2016, pp. 214–224.',
  wangAtae: 'Y. Wang, M. Huang, X. Zhu, and L. Zhao, "Attention-based LSTM for aspect-level sentiment classification," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), Austin, TX, USA, 2016, pp. 606–615.',
  sun: 'C. Sun, L. Huang, and X. Qiu, "Utilizing BERT for aspect-based sentiment analysis via constructing auxiliary sentence," in Proc. Conf. North American Chapter of the Association for Computational Linguistics (NAACL-HLT), Minneapolis, MN, USA, 2019, pp. 380–385.',
  brown: 'T. B. Brown et al., "Language models are few-shot learners," in Advances in Neural Information Processing Systems (NeurIPS), vol. 33, 2020, pp. 1877–1901.',
  zhangReality: 'W. Zhang, Y. Deng, B. Liu, S. J. Pan, and L. Bing, "Sentiment analysis in the era of large language models: A reality check," in Findings of the Association for Computational Linguistics: NAACL 2024, Mexico City, Mexico, 2024, pp. 3881–3906.',
  bai: 'Y. Bai, Z. Han, Y. Zhao, H. Gao, Z. Zhang, X. Wang, and M. Hu, "Is compound aspect-based sentiment analysis addressed by LLMs?," in Findings of the Association for Computational Linguistics: EMNLP 2024, Miami, FL, USA, 2024.',
  smid: 'J. Šmíd, P. Přibáň, and P. Král, "LLaMA-based models for aspect-based sentiment analysis," in Proc. 14th Workshop on Computational Approaches to Subjectivity, Sentiment, & Social Media Analysis (WASSA), Bangkok, Thailand, 2024, pp. 63–70.',
  mughal: 'N. Mughal, G. Mujtaba, S. Shaikh, A. Kumar, and S. M. Daudpota, "Comparative analysis of deep natural networks and large language models for aspect-based sentiment analysis," IEEE Access, vol. 12, pp. 60943–60959, 2024.',
  hosseini: 'E. Hosseini-Asl, W. Liu, and C. Xiong, "A generative language model for few-shot aspect-based sentiment analysis," in Findings of the Association for Computational Linguistics: NAACL 2022, Seattle, WA, USA, 2022, pp. 770–787.',
  seoh: 'R. Seoh, I. Birle, M. Tak, H.-S. Chang, B. Pinette, and A. Hough, "Open aspect target sentiment classification with natural language prompts," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), 2021, pp. 6311–6322.',
  lewis: 'P. Lewis et al., "Retrieval-augmented generation for knowledge-intensive NLP tasks," in Advances in Neural Information Processing Systems (NeurIPS), vol. 33, 2020, pp. 9459–9474.',
  liuGood: 'J. Liu, D. Shen, Y. Zhang, B. Dolan, L. Carin, and W. Chen, "What makes good in-context examples for GPT-3?," in Proc. Deep Learning Inside Out (DeeLIO 2022): 3rd Workshop on Knowledge Extraction and Integration for Deep Learning Architectures, Dublin, Ireland, 2022, pp. 100–114.',
  rubin: 'O. Rubin, J. Herzig, and J. Berant, "Learning to retrieve prompts for in-context learning," in Proc. Conf. North American Chapter of the Association for Computational Linguistics (NAACL-HLT), Seattle, WA, USA, 2022, pp. 2655–2671.',
  min: 'S. Min, X. Lyu, A. Holtzman, M. Artetxe, M. Lewis, H. Hajishirzi, and L. Zettlemoyer, "Rethinking the role of demonstrations: What makes in-context learning work?," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), Abu Dhabi, UAE, 2022, pp. 11048–11064.',
  zhao: 'Z. Zhao, E. Wallace, S. Feng, D. Klein, and S. Singh, "Calibrate before use: Improving few-shot performance of language models," in Proc. 38th Int. Conf. Machine Learning (ICML), PMLR vol. 139, 2021, pp. 12697–12706.',
  lu: 'Y. Lu, M. Bartolo, A. Moore, S. Riedel, and P. Stenetorp, "Fantastically ordered prompts and where to find them: Overcoming few-shot prompt order sensitivity," in Proc. 60th Annu. Meeting of the Association for Computational Linguistics (ACL), Dublin, Ireland, 2022, pp. 8086–8098.',
  lostMiddle: 'N. F. Liu, K. Lin, J. Hewitt, A. Paranjape, M. Bevilacqua, F. Petroni, and P. Liang, "Lost in the middle: How language models use long contexts," Trans. Assoc. Comput. Linguistics, vol. 12, pp. 157–173, 2024.',
  jian: 'Z. Jian, Y. Chen, J. Li, S. Wang, X. Zeng, J. Yao, X. An, and Q. Wu, "Syntactic and semantic similarity retrieval prompting enhances aspect sentiment quad prediction," in Proc. 39th AAAI Conf. Artificial Intelligence (AAAI-25), 2025.',
  mathebula: 'M. Mathebula, A. Modupe, and V. Marivate, "Fine-tuning retrieval-augmented generation with an auto-regressive language model for sentiment analysis in financial reviews," Applied Sciences, vol. 14, no. 23, art. no. 10782, 2024.',
  int8: 'T. Dettmers, M. Lewis, Y. Belkada, and L. Zettlemoyer, "LLM.int8(): 8-bit matrix multiplication for transformers at scale," in Advances in Neural Information Processing Systems (NeurIPS), vol. 35, 2022.',
  qlora: 'T. Dettmers, A. Pagnoni, A. Holtzman, and L. Zettlemoyer, "QLoRA: Efficient finetuning of quantized LLMs," in Advances in Neural Information Processing Systems (NeurIPS), vol. 36, 2023.',
  gptq: 'E. Frantar, S. Ashkboos, T. Hoefler, and D. Alistarh, "GPTQ: Accurate post-training quantization for generative pre-trained transformers," in Proc. 11th Int. Conf. Learning Representations (ICLR), 2023.',
  sbert: 'N. Reimers and I. Gurevych, "Sentence-BERT: Sentence embeddings using Siamese BERT-networks," in Proc. Conf. Empirical Methods in Natural Language Processing and 9th Int. Joint Conf. Natural Language Processing (EMNLP-IJCNLP), Hong Kong, China, 2019, pp. 3982–3992.',
  minilm: 'W. Wang, F. Wei, L. Dong, H. Bao, N. Yang, and M. Zhou, "MiniLM: Deep self-attention distillation for task-agnostic compression of pre-trained transformers," in Advances in Neural Information Processing Systems (NeurIPS), vol. 33, 2020, pp. 5776–5788.',
  faiss: 'J. Johnson, M. Douze, and H. Jégou, "Billion-scale similarity search with GPUs," IEEE Trans. Big Data, vol. 7, no. 3, pp. 535–547, 2021.',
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

// ---------------------------------------------------------------- text helpers
const FONT = "Times New Roman";
const SZ = 20; // 10 pt
function runs(text, base = {}) {
  // inline markup: **bold**, *italic*, [@a,b] citations, _{sub}, ^{sup}
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\[@[^\]]+\]|_\{[^}]+\}|\^\{[^}]+\})/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), font: FONT, size: SZ, ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, font: FONT, size: SZ, ...base }));
    else if (t.startsWith("[@")) out.push(new TextRun({ text: cite(t.slice(2, -1)), font: FONT, size: SZ, ...base }));
    else if (t.startsWith("_{")) out.push(new TextRun({ text: t.slice(2, -1), subScript: true, font: FONT, size: SZ, ...base }));
    else if (t.startsWith("^{")) out.push(new TextRun({ text: t.slice(2, -1), superScript: true, font: FONT, size: SZ, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), italics: true, font: FONT, size: SZ, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), font: FONT, size: SZ, ...base }));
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
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const section = title => {
  subNo = 0;
  const label = title === "Acknowledgment" || title === "References" ? "" : ROMAN[secNo++] + ". ";
  return new Paragraph({
    children: [new TextRun({ text: label + title, smallCaps: true, font: FONT, size: SZ })],
    alignment: AlignmentType.CENTER, spacing: { before: 200, after: 100 }, keepNext: true,
  });
};
const sub = title => new Paragraph({
  children: [new TextRun({ text: String.fromCharCode(65 + subNo++) + ". " + title, italics: true, font: FONT, size: SZ })],
  spacing: { before: 120, after: 60 }, keepNext: true,
});
const bullet = text => new Paragraph({
  children: [new TextRun({ text: "•\t", font: FONT, size: SZ }), ...runs(text)],
  alignment: AlignmentType.JUSTIFIED,
  indent: { left: 288, hanging: 216 }, tabStops: [{ type: TabStopType.LEFT, position: 288 }],
  spacing: { after: 30 },
});
const equation = (text, n) => new Paragraph({
  children: [...runs(text, { italics: false }), new TextRun({ text: `\t(${n})`, font: FONT, size: SZ })],
  tabStops: [{ type: TabStopType.CENTER, position: 2510 }, { type: TabStopType.RIGHT, position: 5021 }],
  spacing: { before: 60, after: 60 },
});
const eqLine = (text, n) => new Paragraph({
  children: [new TextRun({ text: "\t", font: FONT, size: SZ }), ...runs(text), new TextRun({ text: `\t(${n})`, font: FONT, size: SZ })],
  tabStops: [{ type: TabStopType.CENTER, position: 2510 }, { type: TabStopType.RIGHT, position: 5021 }],
  spacing: { before: 60, after: 60 },
});

// ---------------------------------------------------------------- tables
let tabNo = 0;
const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const LINE = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
function tableCaption(title) {
  return [
    new Paragraph({ children: [new TextRun({ text: "TABLE " + ROMAN[tabNo++], font: FONT, size: 16 })],
      alignment: AlignmentType.CENTER, spacing: { before: 120 }, keepNext: true }),
    new Paragraph({ children: [new TextRun({ text: title, smallCaps: true, font: FONT, size: 16 })],
      alignment: AlignmentType.CENTER, spacing: { after: 60 }, keepNext: true }),
  ];
}
function table(header, data, widths, opt = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const fs = opt.size || 15;
  const mk = (txt, i, isHead, rIdx, nRows) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 20, bottom: 20, left: 50, right: 50 },
    borders: {
      top: isHead ? LINE : NONE,
      bottom: isHead || rIdx === nRows - 1 ? LINE : NONE,
      left: NONE, right: NONE,
    },
    shading: opt.shadeRows && opt.shadeRows.includes(rIdx) && !isHead
      ? { type: ShadingType.CLEAR, fill: "EDEDED", color: "auto" } : undefined,
    children: String(txt).split("\n").map(line => new Paragraph({
      children: runs(line, { size: fs, bold: isHead || undefined }),
      alignment: i === 0 && !opt.centerFirst ? AlignmentType.LEFT : AlignmentType.CENTER,
      keepNext: true,
    })),
  });
  return new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: widths,
    alignment: AlignmentType.CENTER,
    rows: [
      new TableRow({ tableHeader: true, children: header.map((h, i) => mk(h, i, true, -1, data.length)) }),
      ...data.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => mk(c, i, false, ri, data.length)) })),
    ],
  });
}
const spacer = () => new Paragraph({ children: [], spacing: { after: 60 } });

// ---------------------------------------------------------------- content
const title = [
  new Paragraph({
    children: [new TextRun({ text: "Does Retrieval Help In-Context Aspect-Based Sentiment Classification? A Controlled Evaluation of Quantized Small Language Models", font: FONT, size: 44 })],
    alignment: AlignmentType.CENTER, spacing: { after: 240 },
  }),
];
const author = (name, mail) => [
  new Paragraph({ children: [new TextRun({ text: name, font: FONT, size: 22 })], alignment: AlignmentType.CENTER }),
  ...["Department of Computer Engineering", "Islamic Azad University, Qazvin Branch", "Qazvin, Iran"].map(t =>
    new Paragraph({ children: [new TextRun({ text: t, italics: true, font: FONT, size: 20 })], alignment: AlignmentType.CENTER })),
  new Paragraph({ children: [new TextRun({ text: mail, font: FONT, size: 20 })], alignment: AlignmentType.CENTER }),
];
const authors = new Table({
  width: { size: 10282, type: WidthType.DXA }, columnWidths: [5141, 5141],
  borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
  rows: [new TableRow({ children: [
    new TableCell({ width: { size: 5141, type: WidthType.DXA }, borders: { top: NONE, bottom: NONE, left: NONE, right: NONE },
      children: author("Mohammad Reza Namvarnejad", "mohammadreza.namvar@iau.ir") }),
    new TableCell({ width: { size: 5141, type: WidthType.DXA }, borders: { top: NONE, bottom: NONE, left: NONE, right: NONE },
      children: author("Behrouz Masoumi", "masoumi@qiau.ac.ir") }),
  ] })],
});

const absPara = (label, text) => new Paragraph({
  children: [new TextRun({ text: label, bold: true, italics: true, font: FONT, size: 18 }),
    ...runs(text, { bold: true, size: 18 })],
  alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 204 }, spacing: { after: 100 },
});

const zs = m => g(m, "zero_shot"), r3 = m => g(m, "rag_k3");
const latInc = MODELS.map(([m]) => r3(m).ms / zs(m).ms - 1);
const minInc = Math.round(100 * Math.min(...latInc)), maxInc = Math.round(100 * Math.max(...latInc));

const abstract = absPara("Abstract—",
  `Retrieving labelled examples that are similar to the input is often assumed to improve in-context learning for aspect-based sentiment analysis (ABSA). We test this assumption in a controlled setting for aspect-term sentiment classification on the SemEval-2016 restaurant data, using six instruction-tuned open models with 2–8 billion parameters, quantized to 4-bit NF4 and run on a single 16 GB NVIDIA T4 GPU, together with a partial evaluation of a commercial model. All conditions share one prompt template, one decoding configuration and one output parser; demonstrations are retrieved only from the official training split and all models are evaluated on the official test split (601 instances). We compare zero-shot prompting, fixed one-shot and three-shot prompts, randomly sampled demonstrations and similarity-based retrieval with k ∈ {1, 2, 3, 5, 8}, and report accuracy, macro-F1, per-class F1, bootstrap confidence intervals and Holm-corrected McNemar tests. Retrieval did not improve over zero-shot prompting for any model: at k = 3 the accuracy change ranged from −6.7 to −0.2 points and the decrease was significant for Gemma-2-2B and Llama-3.2-3B. Retrieved demonstrations were never significantly better than random ones, larger k gave no consistent gain, and the neutral class remained the main weakness. Retrieval itself costs about 6 ms per query, but the longer prompts increase generation latency by ${minInc}–${maxInc}%. 4-bit quantization reduced the weight memory of Llama-3.2-3B from 6.4 GB to 2.2 GB without a loss in accuracy. For this task and model scale, zero-shot prompting is a strong and cheaper baseline, and retrieval-augmented ABSA systems should be compared against matched random and fixed-example controls.`);
const keywords = absPara("Keywords—", "aspect-based sentiment analysis; large language models; in-context learning; demonstration retrieval; retrieval-augmented generation; quantization");

const C = []; // two-column content part 1
C.push(abstract, keywords);

C.push(section("Introduction"));
C.push(body(`Aspect-based sentiment analysis (ABSA) identifies the sentiment expressed toward specific aspects of an entity, for example the food or the service of a restaurant [@pontiki,zhangSurvey]. A single review often contains different opinions about different aspects, which sentence-level classification cannot represent. Supervised neural models, from attention-based recurrent networks [@wangAtae,tang] to fine-tuned BERT [@sun], achieve strong results but need labelled in-domain data and transfer poorly across domains [@hua].`));
C.push(body(`Instruction-tuned large language models (LLMs) can perform the task through in-context learning (ICL), without updating their weights [@brown]. Systematic evaluations show that LLMs handle simple sentiment classification well but still lag behind fine-tuned small models on structured ABSA tasks [@zhangReality,bai]. A common recipe for improving ICL is to retrieve the training examples that are most similar to the test input and to place them in the prompt as demonstrations [@liuGood,rubin]. In ABSA, this idea has been combined with syntactic retrieval for quadruple prediction [@jian] and with fine-tuning for financial reviews [@mathebula], and it is frequently described as retrieval-augmented generation (RAG) [@lewis].`));
C.push(body(`Whether similarity-based retrieval actually helps is less clear than it seems. Demonstrations mainly communicate the output format and label space, and their exact content can matter surprisingly little [@min]. ICL is also sensitive to label imbalance and to the order of demonstrations [@zhao,lu]. A fair test therefore has to separate the effect of *which* examples are shown from the effect of *how many* examples are shown and how long the prompt becomes. It also has to keep the test set out of the retrieval index, use the same prompt, decoding and parsing for every model, and report uncertainty. These conditions are often not met in comparisons that report large gains from retrieval.`));
C.push(body(`This paper evaluates retrieval-based demonstration selection for aspect-term sentiment classification under such controls, with small open models that can be served on a single 16 GB GPU after 4-bit quantization [@qlora].`));
C.push(body(`**Contribution.** Our contribution is empirical. We provide a controlled, leakage-free comparison showing that, for six 4-bit quantized open models with 2–8B parameters on the SemEval-2016 restaurant test set, similarity-based demonstration retrieval does not outperform zero-shot prompting, a fixed three-shot prompt or randomly chosen demonstrations. In detail:`, { after: 30 }));
C.push(bullet(`a unified benchmark in which all models share the data split, prompt template, decoding and parser, and the retrieval index contains only training data;`));
C.push(bullet(`controls for the number of demonstrations and prompt length (fixed three-shot and random three-shot prompts), an ablation over k ∈ {1, 2, 3, 5, 8} and over the retrieval key, and a direct measurement of retrieval quality;`));
C.push(bullet(`accuracy, macro-F1 and per-class F1 with 95% bootstrap confidence intervals and paired significance tests;`));
C.push(bullet(`measurements of latency, prompt length, GPU memory and the memory and accuracy effect of 4-bit quantization.`));

C.push(section("Related Work"));
C.push(sub("Supervised ABSA"));
C.push(body(`Before LLMs, ABSA was addressed with supervised neural architectures. Attention-based LSTMs [@wangAtae] and memory networks [@tang] model the interaction between an aspect and its context, and fine-tuned BERT models reframe the task as sentence-pair classification [@sun]. Surveys document their accuracy and their dependence on labelled in-domain data [@zhangSurvey,hua]. We do not train such models; we cite them to place the task and its standard benchmark [@pontiki] in context.`));
C.push(sub("LLMs for ABSA"));
C.push(body(`Zhang et al. [@zhangReality] found that LLMs perform well on simple sentiment classification in zero- and few-shot settings but fall behind fine-tuned small models on structured tasks such as aspect-sentiment triplet extraction. Bai et al. [@bai] reached a similar conclusion for compound ABSA tasks. Šmíd et al. [@smid] fine-tuned LLaMA-based models and obtained competitive ABSA results, and Mughal et al. [@mughal] compared deep neural networks with LLMs. Earlier work used generative models and natural-language prompts for few-shot ABSA [@hosseini,seoh]. These studies examine model families, tasks or fine-tuning; they do not isolate the effect of retrieved demonstrations, which is the focus here.`));
C.push(sub("Demonstration Retrieval and RAG"));
C.push(body(`Liu et al. [@liuGood] showed that selecting the nearest training examples in an embedding space can improve GPT-3, and Rubin et al. [@rubin] trained a retriever for this purpose. Min et al. [@min] showed that demonstration labels can often be randomized with little loss, which suggests that demonstrations largely convey format and label space. Zhao et al. [@zhao] identified majority-label and recency biases in few-shot prompting, and Lu et al. [@lu] showed sensitivity to demonstration order. Strictly speaking, RAG [@lewis] retrieves knowledge passages to support generation; the setting studied here retrieves labelled demonstrations and is better described as retrieval-based demonstration selection, a special case of RAG.`));
C.push(body(`In ABSA, Jian et al. [@jian] combined syntactic and semantic similarity retrieval for aspect sentiment quad prediction, a structured task where examples also teach the output format. Mathebula et al. [@mathebula] combined RAG with fine-tuning for financial sentiment. Our study differs from both in three ways: (i) we study the simpler aspect-term classification task, where instruction-tuned models already perform well zero-shot; (ii) we compare retrieval against matched controls with the same number of demonstrations; and (iii) we restrict ourselves to small quantized models and measure their cost. Table I summarizes these differences.`));
C.push(sub("Quantized LLMs"));
C.push(body(`Post-training quantization reduces the memory needed to serve LLMs. LLM.int8() [@int8] and GPTQ [@gptq] quantize weights to 8 and 3–4 bits, and QLoRA [@qlora] introduced the 4-bit NormalFloat (NF4) data type with double quantization, which we use here through the bitsandbytes library.`));

C.push(...tableCaption("Positioning of This Work"));
C.push(table(
  ["Approach", "Training", "What it shows", "Limitation for our question"],
  [
    [`Supervised ABSA ${cite("tang,sun")}`, "Full fine-tuning", "Strong in-domain accuracy", "Needs labelled data; not ICL"],
    [`LLM evaluations ${cite("zhangReality,bai")}`, "None / few-shot", "LLMs vs. small fine-tuned models", "Do not isolate retrieval"],
    [`LLM fine-tuning ${cite("smid")}`, "Fine-tuning", "Competitive ABSA with LLaMA", "Training cost; no ICL controls"],
    [`Similarity retrieval ${cite("liuGood,jian")}`, "None", "Gains from nearest-neighbour demonstrations", "Few matched random/fixed controls"],
    [`RAG + fine-tuning ${cite("mathebula")}`, "Fine-tuning", "Domain adaptation (finance)", "Retrieval and training effects mixed"],
    ["This work", "None", "Controlled test of retrieval vs. zero-shot, fixed and random demonstrations", "One dataset and domain; models ≤ 8B"],
  ],
  [1250, 850, 1500, 1421], { size: 14 }));
C.push(spacer());

C.push(section("Method"));
C.push(sub("Task Formulation"));
C.push(body(`We address aspect-term sentiment classification (ATSC). An instance is a pair (*s*, *a*), where *s* = (*w*_{1}, …, *w*_{n}) is a review sentence and *a* = (*w*_{i}, …, *w*_{j}) is an aspect term that occurs explicitly in *s*. The goal is to predict the sentiment polarity *y* ∈ 𝒴 = {positive, negative, neutral} that *s* expresses toward *a*. Aspect extraction and aspect-category detection are not part of the task; the aspect span is given.`));
C.push(body(`Let *M*_{θ} be an instruction-tuned LLM whose parameters θ stay frozen. A prompting strategy builds a prompt from an instruction *I*, a demonstration set *D* = ((*s*_{1}, *a*_{1}, *y*_{1}), …, (*s*_{k}, *a*_{k}, *y*_{k})) and the query:`));
C.push(eqLine("ŷ = parse( greedy( *M*_{θ}, *P*(*I*, *D*, *s*, *a*) ) )", 1));
C.push(body(`where greedy(·) is greedy decoding and parse(·) returns the first label word in the output, or *invalid* if none is found; invalid outputs are counted as errors. The strategies differ only in *D*:`, { after: 30, noIndent: true }));
C.push(bullet(`**Zero-shot:** *D* = ∅.`));
C.push(bullet(`**Fixed one-shot:** one hand-written example that is not part of the dataset (“The food was absolutely delicious, but the service was terrible.”, aspect *food*, positive), identical for all queries.`));
C.push(bullet(`**Fixed three-shot:** one training example per class (the shortest training sentence of each class), identical for all queries. It matches the number of demonstrations of RAG with k = 3.`));
C.push(bullet(`**Random (k = 3):** three training examples sampled uniformly for each query (seed 42). It matches RAG in number of demonstrations and prompt length but not in similarity.`));
C.push(bullet(`**RAG (k ∈ {1, 2, 3, 5, 8}):** the k training examples most similar to the query, most similar first.`));
C.push(bullet(`**RAG, sentence key (k = 3):** as above, but the retrieval key omits the aspect term.`));
C.push(sub("Demonstration Retrieval"));
C.push(body(`Each training instance is embedded with the sentence encoder all-MiniLM-L6-v2 [@sbert,minilm] using the key string “Sentence: *s* | Target Aspect: *a*”. The 384-dimensional vectors are L2-normalized and stored in an exact FAISS index (IndexFlatIP) [@faiss], so the inner product equals cosine similarity. The index contains the training split only; test instances are never indexed.`));
C.push(body(`Euclidean (L2) distance is also common for this purpose. For unit vectors *u* and *v*,`));
C.push(eqLine("‖*u* − *v*‖² = 2 − 2 cos(*u*, *v*)", 2));
C.push(body(`so L2 and cosine produce the same ranking. The encoder already outputs unit vectors (norms between 0.9999998 and 1.0000001), and the top-3 neighbours under raw L2 and cosine were identical for 99.5% of test queries; the remaining differences come from floating-point ties.`, { noIndent: true }));
C.push(sub("Prompt and Decoding"));
C.push(body(`All models receive the same prompt, placed in a single user turn of each model’s chat template:`, { after: 40 }));
const promptBox = new Table({
  width: { size: 5021, type: WidthType.DXA }, columnWidths: [5021],
  rows: [new TableRow({ children: [new TableCell({
    width: { size: 5021, type: WidthType.DXA },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    borders: { top: LINE, bottom: LINE, left: LINE, right: LINE },
    children: [
      "Task: Aspect-Based Sentiment Analysis (ABSA) on Restaurant Reviews.",
      "Determine the sentiment expressed toward the Target Aspect in the sentence.",
      "Answer with exactly one word: positive, negative, or neutral. Do not write any explanation.",
      "[Examples: … (only if k > 0)]",
      "[Now classify the following:]",
      "Sentence: \"<s>\"",
      "Target Aspect: \"<a>\"",
      "Sentiment:",
    ].map(t => new Paragraph({ children: [new TextRun({ text: t, font: "Courier New", size: 14 })] })),
  })] })],
});
C.push(promptBox);
C.push(body(`Each demonstration uses the same three-line format followed by its label. Decoding is greedy with at most 10 new tokens; batches of 8 prompts are left-padded.`, { before: 60 }));
C.push(sub("Algorithm and Complexity"));
C.push(body(`Algorithm 1 summarizes the pipeline. Exact search over *N* training vectors of dimension *d* costs O(*Nd*) per query; with *N* = 1714 and *d* = 384 this took 0.02 ms on a CPU, and embedding the query took 5.6 ms.`, { after: 60 }));
const algLines = [
  ["**Algorithm 1** Retrieval-based demonstration selection for ATSC", true],
  ["**Input:** training set 𝒯, query (*s*, *a*), strategy, k"],
  ["**Output:** label ŷ"],
  ["1: *Index construction (once)*"],
  ["2:  𝒯 ← Filter(𝒯)  // drop NULL targets, merge duplicates, drop target-level conflicts"],
  ["3:  **for** each (*s*_{i}, *a*_{i}, *y*_{i}) ∈ 𝒯 **do** add normalize(E(*s*_{i} | *a*_{i})) to index"],
  ["4: *Inference*"],
  ["5:  **if** strategy = RAG **then** *D* ← top-k(index, normalize(E(*s* | *a*)))"],
  ["6:  **else** *D* ← fixed, random or empty set"],
  ["7:  *x* ← ChatTemplate(*P*(*I*, *D*, *s*, *a*))"],
  ["8:  *o* ← GreedyDecode(*M*_{θ}, *x*, max 10 tokens)"],
  ["9:  **return** ŷ ← parse(*o*)"],
];
C.push(new Table({
  width: { size: 5021, type: WidthType.DXA }, columnWidths: [5021],
  rows: [new TableRow({ children: [new TableCell({
    width: { size: 5021, type: WidthType.DXA },
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    borders: { top: LINE, bottom: LINE, left: NONE, right: NONE },
    children: algLines.map(([t, head]) => new Paragraph({
      children: runs(t, { size: 16 }),
      border: head ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: "000000", space: 1 } } : undefined,
    })),
  })] })],
}));
C.push(spacer());

C.push(section("Experimental Setup"));
C.push(sub("Data and Preprocessing"));
C.push(body(`We use the restaurant domain of SemEval-2016 Task 5, subtask 1 [@pontiki], with its official training set as the demonstration pool and its official gold test set for evaluation. We keep opinions with an explicit target, merge opinions that annotate the same target span with the same polarity under different aspect categories, and remove target spans that carry opposite polarities in different categories, because their target-level label is undefined. The 2016 restaurant data contain no opinions labelled “conflict”. Table II reports the counts. One test sentence also appears verbatim in the training data; we keep it to respect the official split.`));
C.push(...tableCaption("Dataset Statistics After Preprocessing"));
C.push(table(
  ["", "Train", "Test"],
  [
    ["Sentences", "2000", "676"],
    ["Opinion annotations", "2507", "859"],
    ["Removed: NULL target", "627", "209"],
    ["Merged: duplicate span, same polarity", "106", "25"],
    ["Removed: span with conflicting polarities", "60 (29 spans)", "24 (11 spans)"],
    ["Instances kept", "1714", "601"],
    ["  positive / negative / neutral", "1220 / 433 / 61", "460 / 113 / 28"],
  ],
  [2721, 1150, 1150], { size: 15 }));
C.push(spacer());
C.push(sub("Models and Hardware"));
C.push(body(`We evaluate six instruction-tuned open models: Gemma-2-2B-it [@gemma2], Llama-3.2-3B-Instruct [@llama3], Phi-3-mini-4k-instruct [@phi3], Gemma-3-4B-it [@gemma3], Qwen2.5-7B-Instruct [@qwen25] and Mistral-7B-Instruct-v0.3 [@mistral]. All are loaded with 4-bit NF4 weights and double quantization [@qlora] and fp16 computation. Gemma-3-4B produced only empty outputs with fp16 computation, so it was run with fp32 computation; its latencies are therefore not directly comparable to the other models. To measure the effect of quantization, Llama-3.2-3B was also run unquantized in fp16 on the zero-shot and RAG (k = 3) conditions.`));
C.push(body(`All open-model experiments ran on a single NVIDIA Tesla T4 GPU (16 GB) in Google Colab. The T4 is a data-centre GPU rather than a consumer card; we report peak memory so that readers can judge which consumer GPUs would suffice. The commercial model Gemini-3.1-Flash-Lite was queried through its API with temperature 0 and at most 10 output tokens. Because of free-tier quotas, it was evaluated only in the zero-shot condition on the first 286 test instances (Section V-F).`));
C.push(sub("Metrics and Statistical Tests"));
C.push(body(`We report accuracy, macro-F1 over the three classes and per-class precision, recall and F1. Since 76.5% of test instances are positive, accuracy alone overstates performance, and macro-F1 is dominated by the neutral class (28 instances). 95% confidence intervals are percentile bootstrap intervals over 2000 resamples of the test set [@efron]. Conditions are compared on the same instances with the exact McNemar test [@mcnemar,dietterich]; within each model, the p-values of the six planned comparisons are corrected with the Holm method [@holm]. As non-LLM references we report the majority class and a k-nearest-neighbour vote over the same retrieved neighbours.`));

// ---- full-width part: Table III + Fig. 1
const W = [];
const mainConds = [["zero_shot", "Zero-shot"], ["one_shot_fixed", "Fixed 1-shot"], ["three_shot_fixed", "Fixed 3-shot"],
  ["random_k3", "Random (k=3)"], ["rag_k3", "RAG (k=3)"]];
W.push(...tableCaption("Accuracy and Macro-F1 (%) on the Official Test Set (n = 601) with 95% Bootstrap Confidence Intervals"));
const t3rows = [];
for (const [m, name, p] of MODELS) {
  const best = Math.max(...mainConds.map(([c]) => g(m, c).acc));
  t3rows.push([`${name} (${p})`, ...mainConds.map(([c]) => {
    const o = g(m, c);
    const a = `${pct(o.acc)} [${pct(o.acc_lo)}, ${pct(o.acc_hi)}]`;
    return (o.acc === best ? `**${a}**` : a) + `\n${pct(o.f1)} [${pct(o.f1_lo)}, ${pct(o.f1_hi)}]`;
  })]);
}
W.push(table(["Model", ...mainConds.map(c => c[1])], t3rows, [2232, 1610, 1610, 1610, 1610, 1610], { size: 15 }));
W.push(new Paragraph({ children: runs("Each cell: accuracy [CI] (first line) and macro-F1 [CI] (second line). Bold: best accuracy per model. Majority-class baseline: 76.5% accuracy, 28.9% macro-F1.", { size: 14 }),
  alignment: AlignmentType.LEFT, spacing: { before: 40, after: 160 } }));
const img = fs.readFileSync("k_ablation.png");
W.push(new Paragraph({ children: [new ImageRun({ type: "png", data: img, transformation: { width: 660, height: 273 } })],
  alignment: AlignmentType.CENTER, keepNext: true }));
W.push(new Paragraph({ children: runs("Fig. 1. Accuracy (left) and macro-F1 (right) as a function of the number of retrieved demonstrations k; k = 0 is zero-shot prompting.", { size: 16 }),
  alignment: AlignmentType.CENTER, spacing: { before: 40, after: 160 } }));

// ---- two-column part 2
const D = [];
D.push(section("Results"));
D.push(sub("Baselines"));
D.push(body(`Predicting the majority class gives 76.5% accuracy and 28.9% macro-F1. A k-nearest-neighbour vote over the retrieved training examples gives 75.7–78.4% accuracy and 44.1–46.1% macro-F1 for k = 1 to 8, barely above the majority baseline. On their own, the retrieved neighbours therefore carry little label information beyond the class prior. Every LLM condition is well above both baselines.`));
D.push(sub("Main Comparison"));
D.push(body(`Table III shows the main results. Zero-shot prompting reaches 90.9–95.0% accuracy. The best condition for each model is zero-shot or a fixed or random prompt, never RAG: Gemma-2-2B and Phi-3-mini are best with the fixed three-shot prompt, Llama-3.2-3B, Gemma-3-4B and Qwen2.5-7B with zero-shot, and Mistral-7B with fixed three-shot and random demonstrations (tied). With k = 3, RAG lowers accuracy relative to zero-shot for all six models, by 0.2 (Qwen2.5-7B) to 6.7 points (Llama-3.2-3B). Most confidence intervals overlap, so the differences must be judged with paired tests (Section V-D).`));
D.push(body(`Llama-3.2-3B is an outlier: any demonstrations, including the fixed and random ones, reduce its accuracy by 6–9 points. For this model the harm comes from adding demonstrations at all, not from how they are selected.`));
D.push(body(`Model size does not predict the effect of retrieval. The smallest model, Gemma-2-2B, has the highest zero-shot accuracy, and the only model for which RAG roughly matches zero-shot is Qwen2.5-7B (92.9% vs. 93.0%), while Mistral-7B, of similar size, loses 1.5 points.`));
D.push(sub("Effect of k"));
D.push(body(`Fig. 1 varies the number of retrieved demonstrations. No model improves on zero-shot at any k. For Gemma-2-2B, accuracy and macro-F1 fall almost monotonically as k grows, and for Phi-3-mini accuracy does. Llama-3.2-3B recovers slightly from k = 2 to k = 8 (82.0% to 85.0%) but stays 6 points below zero-shot. Qwen2.5-7B and Mistral-7B fluctuate within about 2 points. Using the sentence alone as the retrieval key (Section III-A) did not help either: at k = 3 it changed accuracy by −1.7 to +0.5 points compared with the sentence-plus-aspect key.`));
D.push(sub("Is Retrieval Better Than Its Controls?"));
const T = {
  "gemma-2-2b": [[-2.83, "0.006"], [-3.00, "0.006"], [-1.16, "0.56"]],
  "llama-3.2-3b": [[-6.66, "<0.001"], [2.33, "0.33"], [0.50, "0.82"]],
  "phi-3-mini": [[-2.16, "0.12"], [-3.16, "0.005"], [-1.33, "0.54"]],
  "gemma-3-4b": [[-2.33, "0.064"], [-0.33, "0.88"], [0.83, "0.88"]],
  "qwen2.5-7b": [[-0.17, "1.00"], [1.33, "0.61"], [1.50, "0.61"]],
  "mistral-7b": [[-1.50, "0.54"], [-2.16, "0.18"], [-2.16, "0.18"]],
};
D.push(body(`Table IV reports paired McNemar tests for RAG with k = 3. Compared with zero-shot, RAG is significantly worse for Gemma-2-2B and Llama-3.2-3B and not significantly different for the other four models. It is significantly worse than the fixed three-shot prompt for Gemma-2-2B and Phi-3-mini. It is never significantly different from three random demonstrations (all Holm-corrected p ≥ 0.18). Selecting demonstrations by similarity therefore brought no measurable benefit over choosing them at random, which is consistent with the view that demonstrations mainly convey format and label space [@min].`));
D.push(...tableCaption("Accuracy Difference (Points) of RAG (k = 3) Against Each Control, With Holm-Corrected McNemar p-Values"));
const sg = ([d, p]) => `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)} (${p})`;
D.push(table(["Model", "vs. zero-shot", "vs. fixed 3-shot", "vs. random 3"],
  MODELS.map(([m, n]) => [n.replace("-Instruct-v0.3", "").replace("-Instruct", "").replace("-4k-instruct", "").replace("-it", ""), ...T[m].map(sg)]),
  [1400, 1207, 1207, 1207], { size: 15 }));
D.push(new Paragraph({ children: runs("Negative values: RAG is worse. Llama-3.2-3B in fp16: −5.0 (p < 0.001) vs. zero-shot.", { size: 14 }), spacing: { before: 40, after: 120 } }));
D.push(sub("Per-Class Results"));
D.push(body(`Table V shows per-class F1 for zero-shot prompting and RAG with k = 3. Positive and negative aspects are classified well by all models. The neutral class is the main weakness: its F1 ranges from 0.13 to 0.58 under zero-shot prompting, and RAG lowers it for five of the six models. Retrieval cannot fix this, because the retrieved neighbours rarely contain neutral examples: on average only 73.8% of the three retrieved neighbours share the query’s label (58.9% for random neighbours), and only 3.6% of the training pool is neutral. Retrieved demonstrations therefore tend to reinforce the majority label, a bias that Zhao et al. [@zhao] also observed in few-shot prompting.`));
D.push(...tableCaption("Per-Class F1 for Zero-Shot (ZS) and RAG (k = 3)"));
D.push(table(["Model", "Positive\nZS / RAG", "Negative\nZS / RAG", "Neutral\nZS / RAG"],
  MODELS.map(([m, n]) => [n.replace("-Instruct-v0.3", "").replace("-Instruct", "").replace("-4k-instruct", "").replace("-it", ""),
    `${zs(m).f1_pos.toFixed(2)} / ${r3(m).f1_pos.toFixed(2)}`, `${zs(m).f1_neg.toFixed(2)} / ${r3(m).f1_neg.toFixed(2)}`,
    `${zs(m).f1_neu.toFixed(2)} / ${r3(m).f1_neu.toFixed(2)}`]),
  [1400, 1207, 1207, 1207], { size: 15 }));
D.push(spacer());
D.push(body(`Invalid outputs were almost absent: one invalid output out of 601 (Gemma-2-2B, k = 8), and none in every other condition. With the instruction and parser used here, output-format instability was not a problem that retrieval needed to solve, and we do not claim that retrieval reduces hallucination.`));
D.push(sub("Commercial Model"));
const GEM = { gem: [97.9, 87.4], best: ["Qwen2.5-7B", 96.5, 83.6] };
D.push(body(`Because of API quotas, Gemini-3.1-Flash-Lite could be evaluated only in the zero-shot condition on the first 286 test instances. On this subset it reached 97.9% accuracy and 87.4% macro-F1, compared with 94.4–96.5% accuracy for the six quantized open models’ zero-shot predictions on the same 286 instances. RAG could not be evaluated for this model, so we draw no conclusion about retrieval for commercial models; the figures above only place the open models relative to a commercial system.`));
D.push(sub("Efficiency"));
D.push(body(`Table VI lists the measured costs. Retrieval itself is cheap (5.6 ms to embed the query and 0.02 ms to search on a CPU), but demonstrations roughly double the prompt length and increase generation time by ${minInc}–${maxInc}% at k = 3 and more at k = 8. Peak GPU memory stays below 7 GB for every quantized model and condition. Quantization reduced the weight memory of Llama-3.2-3B from 6.43 GB in fp16 to 2.20 GB in NF4 (−66%), and its zero-shot accuracy was 90.9% with NF4 against 88.0% in fp16, so quantization did not cost accuracy here. Generation was slightly faster in fp16 (53 vs. 59 ms per instance) because NF4 weights are de-quantized during computation. All experiments ran on a cloud T4 without per-token API fees; one model and condition took 0.5–8 minutes of GPU time for the 601 test instances.`));
D.push(...tableCaption("Cost per Model: Weight Memory, Peak GPU Memory, Prompt Length and Latency (ms per Instance, Batch Size 8)"));
const eff = MODELS.map(([m, n]) => [n.replace("-Instruct-v0.3", "").replace("-Instruct", "").replace("-4k-instruct", "").replace("-it", ""),
  zs(m).foot.toFixed(2), `${zs(m).peak.toFixed(1)} / ${r3(m).peak.toFixed(1)}`,
  `${Math.round(zs(m).ptok)} / ${Math.round(r3(m).ptok)}`, `${Math.round(zs(m).ms)} / ${Math.round(r3(m).ms)}${m === "gemma-3-4b" ? "*" : ""}`]);
const f16z = g("llama-3.2-3b-fp16", "zero_shot"), f16r = g("llama-3.2-3b-fp16", "rag_k3");
eff.push(["Llama-3.2-3B fp16", f16z.foot.toFixed(2), `${f16z.peak.toFixed(1)} / ${f16r.peak.toFixed(1)}`,
  `${Math.round(f16z.ptok)} / ${Math.round(f16r.ptok)}`, `${Math.round(f16z.ms)} / ${Math.round(f16r.ms)}`]);
D.push(table(["Model", "Weights\n(GB)", "Peak GPU (GB)\nZS / RAG", "Prompt tokens\nZS / RAG", "Latency (ms)\nZS / RAG"],
  eff, [1300, 700, 1007, 1007, 1007], { size: 14 }));
D.push(new Paragraph({ children: runs("RAG: k = 3. *Gemma-3-4B computed in fp32 (see Section IV-B).", { size: 14 }), spacing: { before: 40, after: 120 } }));

D.push(section("Discussion and Limitations"));
D.push(body(`The main finding is negative: for aspect-term sentiment classification with small instruction-tuned models, retrieving similar demonstrations did not help, and it often hurt. Three observations point to likely reasons. First, zero-shot accuracy is already high, so demonstrations add little task information beyond what the instruction provides. Second, the retrieved neighbours are dominated by positive examples and match the query’s label only about three times in four, so they push predictions toward the majority class, especially at the expense of the neutral class. Third, demonstrations lengthen the prompt and introduce other sentences and aspects that the model must ignore; Llama-3.2-3B was harmed by every kind of demonstration. Our prompts are at most about 420 tokens, so we do not attribute these effects to the long-context “lost in the middle” phenomenon [@lostMiddle], which concerns much longer inputs.`));
D.push(body(`These results do not show that retrieval is useless for ABSA. Structured tasks such as quadruple prediction, where demonstrations also teach a complex output format, may benefit more [@jian]. Our conclusions are limited to one dataset, domain and language; one prompt template; one embedding model; k ≤ 8; a single random seed for the random condition; and models with up to 7.6B parameters. The neutral class has only 28 test instances, so its F1 estimates are noisy. The commercial model was evaluated only partially, and all latency figures refer to one T4 GPU with batch size 8. We did not train a supervised baseline; fine-tuned models reported in the literature remain the reference for maximum accuracy [@zhangReality].`));

D.push(section("Conclusion"));
D.push(body(`We evaluated retrieval-based demonstration selection for aspect-term sentiment classification on SemEval-2016 restaurant reviews under controlled conditions: an official, leakage-free split; one prompt, decoder and parser for all models; matched fixed and random controls; an ablation over k; and paired significance tests. For six 4-bit quantized models with 2–8B parameters, retrieval never outperformed zero-shot prompting and was never better than random demonstrations, while it increased latency. Zero-shot prompting of a small quantized model on a single 16 GB GPU is a strong, inexpensive baseline for this task. Future work should examine harder ABSA subtasks, other domains and languages, retrieval that balances labels, and larger models, and should always include matched random and fixed-example controls.`));

D.push(section("Acknowledgment"));
D.push(body(`The authors thank the faculty members of the Department of Computer Engineering and Information Technology at Islamic Azad University, Qazvin Branch, for their constructive comments. The first author also thanks his family and his spouse for their patience and support.`));
D.push(body(`Code, preprocessed data, retrieval indices and all model outputs needed to reproduce the results are available from the authors.`));

D.push(section("References"));
// references are emitted after all citations are resolved
function refList() {
  return order.map((k, i) => new Paragraph({
    children: [new TextRun({ text: `[${i + 1}]`, font: FONT, size: 16 }), new TextRun({ text: "\t" + REFS[k], font: FONT, size: 16 })],
    indent: { left: 360, hanging: 360 }, tabStops: [{ type: TabStopType.LEFT, position: 360 }],
    alignment: AlignmentType.JUSTIFIED, spacing: { after: 20 },
  }));
}
const unused = Object.keys(REFS).filter(k => !order.includes(k));
if (unused.length) console.log("unused refs:", unused.join(", "));

// ---------------------------------------------------------------- document
const page = { size: { width: 11906, height: 16838 }, margin: { top: 1077, bottom: 1440, left: 812, right: 812 } };
const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: SZ } } } },
  sections: [
    { properties: { page }, children: [...title, authors, new Paragraph({ children: [], spacing: { after: 200 } })] },
    { properties: { page, type: SectionType.CONTINUOUS, column: { count: 2, space: 239, equalWidth: true } }, children: C },
    { properties: { page, type: SectionType.CONTINUOUS, column: { count: 1 } }, children: W },
    { properties: { page, type: SectionType.CONTINUOUS, column: { count: 2, space: 239, equalWidth: true } }, children: [...D, ...refList()] },
  ],
});
Packer.toBuffer(doc).then(b => {
  fs.writeFileSync("ABSA-Article-revised.docx", b);
  console.log("written", b.length, "bytes,", order.length, "references");
});
