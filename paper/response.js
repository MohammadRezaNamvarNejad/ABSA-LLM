// Point-by-point response to the supervisor's second review.
const fs = require("fs");
const path = require("path");
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType, WidthType,
  BorderStyle, ShadingType, VerticalAlign } = require("docx");

const FONT = "Times New Roman";
const p = (text, o = {}) => new Paragraph({
  children: [new TextRun({ text, font: FONT, size: o.size || 22, bold: o.bold, italics: o.italics })],
  alignment: o.align || AlignmentType.JUSTIFIED, spacing: { after: o.after ?? 120 },
});
const h = text => p(text, { bold: true, size: 24, after: 80, align: AlignmentType.LEFT });
const LINE = { style: BorderStyle.SINGLE, size: 4, color: "999999" };
const cell = (text, w, head) => new TableCell({
  width: { size: w, type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 100, right: 100 },
  verticalAlign: VerticalAlign.TOP, borders: { top: LINE, bottom: LINE, left: LINE, right: LINE },
  shading: head ? { type: ShadingType.CLEAR, fill: "D9E2F3", color: "auto" } : undefined,
  children: text.split("\n").map(t => new Paragraph({ children: [new TextRun({ text: t, font: FONT, size: 19, bold: head })], spacing: { after: 40 } })),
});
const W = [2400, 5300, 1326];
const grid = items => new Table({
  width: { size: W.reduce((a, b) => a + b), type: WidthType.DXA }, columnWidths: W,
  rows: [new TableRow({ tableHeader: true, children: ["Comment", "Response", "Location"].map((t, i) => cell(t, W[i], true)) }),
    ...items.map(r => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, W[i], false)) }))],
});

const general = [
  ["Title: state that the study concerns retrieval of labelled demonstrations for ICL, not RAG.",
   "New title: “Does Similarity-Based Retrieval of Labelled Demonstrations Improve In-Context Aspect-Based Sentiment Classification? A Controlled Evaluation with Quantized Small Language Models”.",
   "Title"],
  ["Formal hypotheses H1–H3.",
   "The Introduction now derives three claims from the literature (C1–C3) and states them as hypotheses: H1 retrieval (k = 3) improves over zero-shot; H2 retrieval beats random (five seeds, length-matched) and fixed demonstrations; H3 more retrieved demonstrations do not necessarily improve accuracy. Two secondary hypotheses (H4 class-balanced selection, H5 robustness to the template) cover the usual explanations for failure. Each hypothesis maps to pre-declared paired comparisons (Section III-E).",
   "I; III-E"],
  ["Comparison table of prior work (task, model type, selection, #demos, random control, fixed control, statistics).",
   "Table I has exactly these columns and covers Liu et al. (KATE), Rubin et al., Zhang et al., Bai et al., Šmíd et al., Wang et al. (LREC-COLING 2024), FaiMA (LREC-COLING 2024), Mathebula et al. and this work. Entries were checked against the papers; SimRP is discussed in the text but left out of the table because its demonstration counts and controls could not be verified from the published version.",
   "Table I"],
  ["Related Work should be analytical rather than descriptive.",
   "Related Work was reorganized around the questions the hypotheses ask: what demonstrations contribute (the Liu/Rubin vs. Min tension and how it can be reconciled), what is already known about LLMs for ABSA, and the three recurring limitations of ABSA retrieval studies (extraction tasks, unmatched single random draws, no paired tests).",
   "II"],
  ["Results: link more strongly to the claims of the Introduction.",
   "Results are now structured by hypothesis (V-A H1 … V-E H5), and each subsection ends with an explicit verdict on the corresponding claim C1–C3. Discussion VI-A restates the verdicts.",
   "V; VI-A"],
  ["Discussion: relate results more deeply to prior work.",
   "New subsection VI-B relates the findings to Min et al., Liu et al., Rubin et al., the ABSA retrieval studies, Zhang et al. and Bai et al., and contrasts the observed mechanism with the biases described by Zhao et al. and with “lost in the middle”.",
   "VI-B"],
  ["Separate Limitations section.",
   "Section VII Limitations is now separate, with seven itemized limitations (task and data, models, retrievers, statistical power, prompting, coverage of the second domain, hardware).",
   "VII"],
  ["Reference 20 (“deep natural networks”): check the title.",
   "We checked the published version (IEEE Access, vol. 12, pp. 60943–60959, 2024, doi 10.1109/ACCESS.2024.3386969). The title as published is indeed “Comparative analysis of deep natural networks and large language models for aspect-based sentiment analysis”. We keep the published title verbatim, as required for citation, and added the DOI so the entry can be verified.",
   "Ref. list"],
  ["Consistent terminology: retrieval-based demonstration selection, RAG, ICL.",
   "A terminology paragraph in the Introduction defines the three terms. “RAG” is now used only in the sense of Lewis et al.; the studied method is called retrieval-based demonstration selection (or “retrieval”) throughout text, tables and figures.",
   "I"],
  ["Framing: the contribution is empirical.",
   "The contribution paragraph states that the contribution is empirical and that no new method is proposed; the abstract and conclusion use the same framing.",
   "Abstract; I; VIII"],
];

const weak = [
  ["1. Single dataset: add Laptop or another domain.",
   "Added SemEval-2014 laptops (official split, 2328 train / 638 test, 169 neutral test items). The H1–H3 conclusions are the same on both domains; laptops also have lower zero-shot accuracy, which rules out a pure ceiling explanation.",
   "IV-A; Tables II, IV, V"],
  ["2. Random with one seed: use 5–10 seeds with mean, SD and CI.",
   "Random demonstrations are now run with five seeds (42, 1–4) on both datasets. Table VII reports mean, SD, t-based 95% CI, range and the retrieval accuracy. The seed SD is 0.3–0.5 points on restaurants and 0.4–0.9 points on laptops; retrieval lies inside or below the seed interval for most models and above it for only a few, with differences of the size of the seed spread.",
   "V-B; Table VII; Fig. 2"],
  ["3. Prompt-length control: length-matched random condition.",
   "New condition: for each query, the random triple whose length is closest to that of the retrieved top-3 (best of 300 draws). Retrieval is never significantly better than it.",
   "III-B; V-B; Table V"],
  ["4. Embedding model: specialized SBERT, sentiment embedding, cross-encoder, hybrid.",
   "Added BGE-base-en-v1.5, a sentiment-tuned encoder (twitter-roberta-base-sentiment-latest), a cross-encoder re-ranker (ms-marco-MiniLM-L-6-v2 over the top 20) and a hybrid cosine + aspect-overlap score. All are evaluated on both datasets. None is significantly better than the MiniLM baseline for any model; the only significant difference is a decrease (BGE, Phi-3-mini, laptops, −2.4 points). Better encoders raise the label agreement of the demonstrations (restaurants 73.8% to 85.4%, laptops 58.1% to 71.5%) without raising accuracy (Spearman ρ between label agreement and mean accuracy = −0.30 and −0.53).",
   "III-B; V-D; Table VIII; Fig. 3"],
  ["5. Label-aware selection: class-balanced, label-aware, diversity-aware, per-class-capped.",
   "Added class-balanced selection (nearest example of each class, i.e., label-aware with a per-class cap of one) and diversity-aware MMR selection, on both datasets. Class-balanced is tested as hypothesis H4; it is never significantly better than retrieval after correction.",
   "III-B; V-D"],
  ["6. Neutral class: per-class F1 CIs, stratified bootstrap, sensitivity analysis.",
   "Table VI gives per-class P, R and F1 with neutral-F1 intervals; macro-F1 intervals use a class-stratified bootstrap; a sensitivity analysis reports how much one additional correct neutral prediction changes neutral F1 (1.4–6.4 points on restaurants, 0.5–1.2 on laptops). The text states that restaurant neutral differences must not be interpreted on their own.",
   "III-E; V-F; Table VI"],
  ["7. Train/test overlap: same aspect and label? Rerun without it and compare.",
   "Each dataset has exactly one duplicated sentence; in both cases aspect and label are identical and the duplicate is the top-1 retrieved neighbour. All scores are also computed without it; accuracy changes by at most 0.1 points and no conclusion changes.",
   "IV-A; V-H"],
  ["8. Deep error analysis and causal reasoning (embedding quality, class imbalance, prior knowledge, semantic interference, order).",
   "New Section V-G tests each candidate cause with data (Table X). Key finding: even when all three retrieved demonstrations carry the correct label, retrieval is less accurate than zero-shot for five of six models, so the harm comes from interference rather than from wrong labels. Order (reversed demonstrations) has no significant effect on either dataset.",
   "V-G; Table X; VI-B"],
  ["9. Public release of code and data.",
   "Code, splits, all demonstration selections, every model output and the analysis scripts are in a repository (Data and Code Availability). The repository is currently private and will be made public upon publication.",
   "Data and Code Availability"],
];

const other = [
  ["Gemma-3: fp16 vs fp32 compute — effect on performance and memory.",
   "fp16 compute gives empty outputs for Gemma-3-4B (overflow), so it was run with fp32 compute; its latency (261 ms/instance zero-shot) and peak memory (5.25 GB) are reported. A bf16-compute variant was added on both datasets (Table XI): it gives 99.2–100% identical predictions with no significant difference, and lowers peak memory from 5.25 to 3.57 GB, but is 62% slower on the T4, which has no native bf16 support. The choice of fp32 compute therefore does not affect any reported accuracy.",
   "IV-B; V-I; Table XI"],
  ["Quantization: test on 2–3 more models.",
   "Unquantized fp16 runs were added for Gemma-2-2B and Phi-3-mini in addition to Llama-3.2-3B, on both datasets, with paired McNemar tests and paired CIs against NF4 (Table XI). NF4 used 58–71% less weight memory. Accuracy differences between fp16 and NF4 are model-specific and range from −2.8 to +2.4 points: NF4 is more accurate for Llama-3.2-3B in all four comparisons and less accurate for Gemma-2-2B in three of four, while Phi-3-mini shows no significant difference. The two versions agree on 93.5–99.0% of predictions, and the effect of retrieval relative to zero-shot has the same sign in both precisions for all eight model–dataset pairs, so quantization does not affect the conclusions.",
   "V-I; Table XI"],
  ["Environment: Transformers, bitsandbytes, PyTorch, CUDA versions, checkpoints, batch/padding, latency method.",
   "Section IV-B lists Python 3.13, PyTorch 2.14.1, CUDA 13.0, cuDNN 9.28, Transformers 5.22.1, bitsandbytes 0.50.2, Accelerate 1.15.0, batch size 8 with left padding, and the latency definition (generate call only, CUDA-synchronized, excluding tokenization and retrieval). Table III gives each checkpoint with its Hugging Face revision hash.",
   "IV-B; Table III"],
  ["Per-class metrics: report P and R, not only F1.",
   "Table VI reports precision, recall and F1 for each class, for zero-shot and retrieval, on both datasets.",
   "Table VI"],
  ["Statistics: define the Holm family; paired CI for the accuracy difference.",
   "Section III-E defines one confirmatory family of seven planned comparisons per model and dataset (H1–H5) and three exploratory families corrected separately. Every comparison reports Δaccuracy with a paired bootstrap 95% CI (Table V) and Δmacro-F1 with its paired CI (released files).",
   "III-E; Table V"],
  ["Prompt templates: test different templates.",
   "Added template B (multi-turn chat, compact instruction, demonstrations as user/assistant turns) for zero-shot, retrieval and random demonstrations on both domains (Table IX). We report one exception openly: on laptops, retrieval improves Mistral-7B over zero-shot under template B by 5.3 points (Holm p = 0.005), because its template-B zero-shot prompt recognizes only 14% of neutral items. Random demonstrations under the same template improve it even more (+6.7 points, Holm p < 0.001), and retrieval is not better than random (−1.4 points, p = 0.39), so the gain comes from having demonstrations, not from their similarity (Section V-E). Under template B, retrieval is never significantly better than random demonstrations for any model on either dataset. The template itself matters more than retrieval for some models.",
   "III-C; V-E; Table IX"],
];

const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: 22 } } } },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    children: [
      p("Response to Review Comments (Second Round)", { size: 32, bold: true, align: AlignmentType.CENTER, after: 60 }),
      p("“Does Similarity-Based Retrieval of Labelled Demonstrations Improve In-Context Aspect-Based Sentiment Classification? A Controlled Evaluation with Quantized Small Language Models”", { italics: true, align: AlignmentType.CENTER, after: 240 }),
      p("We thank the reviewer for the detailed and constructive comments. All of them were addressed. We added a second domain, five random seeds, a length-matched control, four alternative retrievers, label- and diversity-aware selection, a second prompt template, a demonstration-order control, fp16 runs for further models and a bf16 variant of Gemma-3, and we rewrote the statistical analysis around pre-declared hypotheses and Holm families. The main conclusion of the previous version holds and is now considerably better supported. The tables below list each comment, our response and the location of the change. Section, table and figure numbers refer to the revised manuscript."),
      h("A. General comments"), grid(general), p("", { after: 120 }),
      h("B. Weaknesses"), grid(weak), p("", { after: 120 }),
      h("C. Technical details"), grid(other), p("", { after: 120 }),
    ],
  }],
});
Packer.toBuffer(doc).then(b => { fs.writeFileSync(path.join(__dirname, "Response-to-Reviewer.docx"), b); console.log("ok", b.length); });
