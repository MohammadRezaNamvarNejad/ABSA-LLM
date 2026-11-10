// Point-by-point response to the supervisor's review of the previous version.
const fs = require("fs");
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType, WidthType,
  BorderStyle, ShadingType, VerticalAlign } = require("docx");

const FONT = "Times New Roman";
const p = (text, o = {}) => new Paragraph({
  children: [new TextRun({ text, font: FONT, size: o.size || 22, bold: o.bold, italics: o.italics })],
  alignment: o.align || AlignmentType.LEFT, spacing: { after: o.after ?? 120 },
});
const LINE = { style: BorderStyle.SINGLE, size: 4, color: "999999" };
const cell = (text, w, head) => new TableCell({
  width: { size: w, type: WidthType.DXA },
  margins: { top: 60, bottom: 60, left: 100, right: 100 },
  verticalAlign: VerticalAlign.TOP,
  borders: { top: LINE, bottom: LINE, left: LINE, right: LINE },
  shading: head ? { type: ShadingType.CLEAR, fill: "D9E2F3", color: "auto" } : undefined,
  children: text.split("\n").map(t => new Paragraph({
    children: [new TextRun({ text: t, font: FONT, size: 19, bold: head })], spacing: { after: 40 } })),
});
const W = [2300, 5300, 1426];

const items = [
  ["Tone and framing: soften overclaims (“indisputable power”, hallucination reduction).",
   "All overclaims were removed. The paper no longer claims that retrieval reduces hallucination; it reports that invalid outputs were almost absent (1 of 601 in a single condition) and states explicitly that no such claim is made. Results are described with confidence intervals and significance tests.",
   "Abstract; V-E; VI"],
  ["Retitle without “Democratizing”.",
   "New title: “Does Retrieval Help In-Context Aspect-Based Sentiment Classification? A Controlled Evaluation of Quantized Small Language Models”.",
   "Title"],
  ["Critical Related Work that differentiates from similarity-retrieval / RAG ABSA work.",
   "Related Work was rewritten into four parts (supervised ABSA, LLMs for ABSA, demonstration retrieval and RAG, quantization). It discusses Liu et al., Rubin et al., Min et al., Zhao et al., Lu et al., Jian et al. (AAAI-25) and Mathebula et al., explains why our setting is retrieval-based demonstration selection rather than RAG in the strict sense, and states three concrete differences. Table I was revised accordingly.",
   "II, Table I"],
  ["Clear train/test split proving no leakage.",
   "All experiments now use the official SemEval-2016 restaurant training set as the only retrieval pool and the official gold test set for evaluation. The test set is never indexed. One test sentence that also appears verbatim in the training set is reported.",
   "III-B, IV-A"],
  ["Counts of kept and removed (conflict / NULL) instances.",
   "Table II reports sentences, opinions, NULL targets removed, duplicates merged, target-level conflicts removed and the final label distribution for both splits (train 1714, test 601). We note that the 2016 data contain no “conflict” polarity labels.",
   "IV-A, Table II"],
  ["Precise task formulation.",
   "Section III-A defines ATSC formally (sentence, given aspect span, label set), the frozen model, the prompt function, greedy decoding and the parser (Eq. 1), and the demonstration set for every strategy.",
   "III-A"],
  ["k ablation (1, 2, 3, 5, 8).",
   "All six open models were run with k = 1, 2, 3, 5, 8.",
   "V-C, Fig. 1"],
  ["Random Retrieval baseline.",
   "Added a random-demonstration condition with k = 3 (seed 42) and a kNN label-vote baseline. Retrieval was never significantly better than random demonstrations.",
   "III-A, V-A, V-D"],
  ["L2 vs cosine.",
   "Shown analytically (‖u−v‖² = 2 − 2cos for unit vectors) and empirically: the embeddings are unit-norm and top-3 neighbours are identical for 99.5% of queries. The study now uses cosine (IndexFlatIP). A sentence-only retrieval key was added as a further ablation.",
   "III-B, Eq. 2"],
  ["Precision, Recall, Macro-F1 and per-class F1.",
   "Macro-F1 is reported with CIs for every condition (Table III); per-class F1 in Table V; per-class precision and recall are computed in the released analysis files.",
   "Tables III, V"],
  ["Confidence intervals or statistical tests.",
   "95% bootstrap CIs (2000 resamples) for accuracy and macro-F1; exact McNemar tests with Holm correction for six planned comparisons per model.",
   "IV-C, Table IV"],
  ["Control the One-shot vs RAG comparison (number of examples, prompt length).",
   "Added a fixed three-shot prompt and a random three-shot prompt, which match RAG (k = 3) in the number of demonstrations and, for the random condition, in prompt length. Mean prompt lengths are reported in Table VI.",
   "III-A, V-D, Table VI"],
  ["Treat “RAG not uniformly helpful” (e.g., Gemma-2 86→76) as a key finding.",
   "This is now the main finding and the stated contribution. Under controlled conditions, retrieval did not improve over zero-shot for any of the six models and was significantly worse for two. The earlier per-model figures (including 86→76 for Gemma-2 and 96% for Gemini) came from small subsets and inconsistent pipelines and have been replaced by the new results on the full official test set.",
   "Abstract; I; V; VI"],
  ["Efficiency evidence: latency, retrieval time, GPU memory, tokens/s, fp16 vs 4-bit, cost; careful with “consumer-grade”.",
   "Table VI reports weight memory, peak GPU memory, prompt length and latency for zero-shot and RAG; retrieval time (5.6 ms embedding, 0.02 ms search); Llama-3.2-3B in fp16 vs NF4 (6.43 vs 2.20 GB, 88.0% vs 90.9% accuracy); GPU time per run. “Consumer-grade” was removed; the paper states that the T4 is a data-centre GPU and reports peak memory instead. Generated tokens per second were measured but are not reported, as outputs are only 1–3 tokens long and the figure would be misleading.",
   "IV-B, V-G, Table VI"],
  ["Clear statement of the contribution.",
   "A single, explicit contribution paragraph was added at the end of the Introduction, followed by four specific items.",
   "I"],
  ["More references (LLM ABSA, RAG, ICL, few-shot ABSA, quantized LLMs); replace arXiv with peer-reviewed versions.",
   "38 references (previously 10). arXiv-only entries were replaced by peer-reviewed versions (Zhang et al., Findings of NAACL 2024; Bai et al., Findings of EMNLP 2024) or removed. Added peer-reviewed work on ICL and demonstration selection, RAG, few-shot ABSA, quantization and statistics. The only non-peer-reviewed entries are the technical reports of the evaluated models.",
   "References"],
];

const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: 22 } } } },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    children: [
      p("Response to Review Comments", { size: 32, bold: true, align: AlignmentType.CENTER, after: 60 }),
      p("“Does Retrieval Help In-Context Aspect-Based Sentiment Classification? A Controlled Evaluation of Quantized Small Language Models”", { italics: true, align: AlignmentType.CENTER, after: 240 }),
      p("We thank the reviewer for the detailed comments. To address them, we rebuilt the experimental pipeline instead of patching the previous one: all models now share the official SemEval-2016 train/test split, one prompt template, one decoding configuration and one parser, and every experiment was re-run. The new results changed the paper’s main conclusion. Similarity-based retrieval did not improve aspect-term sentiment classification for any of the six open models; the paper is now framed around this controlled negative result. The table below lists each comment, our response and where the change appears in the revised manuscript."),
      new Table({
        width: { size: W.reduce((a, b) => a + b), type: WidthType.DXA }, columnWidths: W,
        rows: [new TableRow({ tableHeader: true, children: ["Comment", "Response", "Location"].map((t, i) => cell(t, W[i], true)) }),
          ...items.map(r => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, W[i], false)) }))],
      }),
      p("", { after: 120 }),
      p("Remaining limitations, stated in Section VI: one dataset, domain and language; one prompt template; k ≤ 8; models up to 7.6B parameters; and only a partial evaluation of the commercial model (zero-shot on 286 test instances), because of API quotas."),
    ],
  }],
});
Packer.toBuffer(doc).then(b => { fs.writeFileSync("Response-to-Reviewer.docx", b); console.log("ok", b.length); });
