// Point-by-point response to the supervisor's third review (pre-submission comments).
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
const W = [2300, 5500, 1270];
const grid = items => new Table({
  width: { size: W.reduce((a, b) => a + b), type: WidthType.DXA }, columnWidths: W,
  rows: [new TableRow({ tableHeader: true, children: ["Comment", "Change made", "Location"].map((t, i) => cell(t, W[i], true)) }),
    ...items.map(r => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, W[i], false)) }))],
});

const major = [
  ["A1. Title: more precise and concise; the study is about ATSC, not ABSA in general.",
   "New title (the first of the suggested titles): “A Controlled Evaluation of Retrieval-Based In-Context Learning for Aspect-Term Sentiment Classification”. ATSC is used consistently in the abstract, keywords and text.",
   "Title"],
  ["A2. H3 is hard to falsify; rewrite it or present it as exploratory.",
   "H3 is replaced by an exploratory research question, RQ3: “Does the effect of the number of in-context demonstrations on accuracy vary with the model and the dataset?” Sect. 5.3 answers exactly this question. The k = 8 vs. k = 1 test stays in the confirmatory Holm family as originally declared (so that the correction of the other tests is not relaxed after the fact), but it is labelled “RQ3 (exploratory)” in Table 5 and interpreted descriptively.",
   "Sect. 1, 3.5, 5.3; Table 5"],
  ["A3. Random baseline: explain why seed 42 is the basis of the test and compare retrieval with the distribution of all seeds.",
   "Sect. 3.5 explains that seed 42 was the random condition of the original design and therefore the pre-declared comparator. A new analysis compares retrieval with all five seeds pooled: per-item correctness averaged over seeds, CI and p from a two-level bootstrap over items and seeds (5000 resamples), Holm over the six models; each seed is also tested separately (Table 6). Result: retrieval is significantly better than the pooled seeds only for Phi-3-mini on laptops (+1.9 points, 95% CI [+0.7, +3.3], Holm p = 0.017) and significantly worse for Mistral-7B on laptops (−3.0 points, Holm p = 0.020). The Phi-3 advantage is smaller against the length-matched control and gives no gain over zero-shot. The text no longer says that retrieval is “never better than random”; claims are stated per comparison.",
   "Sect. 3.5, 5.2; Table 6; Abstract"],
  ["A4. Non-significance is not absence of effect; consider equivalence / non-inferiority with a pre-specified margin.",
   "All wording of the type “retrieval adds no information” was replaced by statements such as “no evidence of a benefit in the tested settings”. A bounded-effect analysis was added (Table 7): 90% paired bootstrap CIs are compared with a margin δ = 2 accuracy points (TOST; Schuirmann 1987, Lakens 2017). A gain of ≥ 2 points over zero-shot is rejected for 11 of 12 model–dataset combinations, and over the pooled random seeds for 9 of 12; strict equivalence within ±2 can be shown only for a few comparisons, and the text says so. The paper states openly that the margin was fixed in this revision before the analysis and was not pre-registered.",
   "Sect. 3.5, 5.1, 5.2, 6.4; Table 7"],
  ["A5. “Interference”: lower accuracy on the all-correct subset is consistent with interference but does not prove it.",
   "Rephrased throughout as “consistent with interference”. The subset analysis now reports McNemar tests (retrieval is less accurate than zero-shot on this subset for 11 of 12 combinations, p < 0.05 uncorrected for 6) and explains its limits: the subset is defined by the retrieval outcome, its items may differ in difficulty, the tests are uncorrected, and a causal test would require replacing demonstrations while holding their labels fixed. The Discussion calls it a possible, not established, mechanism, and it is listed under Limitations.",
   "Sect. 5.7, 6.2, 6.4; Table 11"],
  ["A6. Template B differs in several respects; do not attribute its effect to one factor.",
   "Sect. 3.3 states that the templates differ in instruction wording, turn structure and the presentation of demonstrations, which were not varied separately; Sect. 5.5 and the Limitations describe the result as the effect of the alternative template as a whole.",
   "Sect. 3.3, 5.5, 6.4"],
  ["A7. Justify the Holm families; make confirmatory vs. exploratory consistent.",
   "Sect. 3.5 now explains how the families were fixed (in the analysis code, before the revision runs), why they are defined per model and dataset (each statistical statement concerns one model on one dataset; general conclusions come from the pattern across the 12 combinations), and lists all exploratory families, including when each was added. As a check, a single Holm correction over all 84 confirmatory tests is reported: two of the three significant decreases of H1 remain significant. Every table and section now marks results as confirmatory or exploratory.",
   "Sect. 3.5, 5.1; Tables 5, 6, 9"],
  ["A8. Retrieval-quality claims: label agreement ≠ better retrieval; correlation over few strategies.",
   "The paragraph is now titled “Label agreement and accuracy (descriptive)”. It states that label agreement is only one property of a demonstration set, that the Spearman correlations are computed over ten non-independent strategies and are descriptive with little power, and that the pattern “suggests, without establishing” that retrieval quality is not the limiting factor. The claim “retrieval quality is not the bottleneck” was removed.",
   "Sect. 5.4; Fig. 3"],
  ["A9. Make code and data available to reviewers at submission.",
   "The Data and code availability statement points to the repository without the phrase “to be made public upon publication”. It contains the code, preprocessed splits, all demonstration selections, raw outputs of every model and condition, analysis scripts and environment records. Action needed before submission: the repository must be made public (or shared with the editor).",
   "Declarations"],
  ["A10. Re-check Table V (now Table 5) against the raw data.",
   "A new script (bench/robustness.py) checks every paired test automatically: the point estimate lies inside its CI, equals (a-only − b-only)/n, the CI bounds are ordered, and no p < 0.01 has a CI spanning zero. All tests on both datasets pass; the build stops if a check fails. The table now shows Δ, the CI and the Holm p on separate lines, the header states “first condition minus second”, and every comparison names both conditions.",
   "Table 5; bench/robustness.py"],
];
const minor = [
  ["B1. Use “retrieval-based demonstration selection / retrieval-based ICL” instead of RAG.",
   "RAG is now used only in the terminology paragraph (for Lewis et al.) and for the Mathebula et al. entry in Table 1, whose method is RAG. The text explains that code identifiers keep the prefix rag_ for historical reasons.",
   "Sect. 1; Table 1"],
  ["B2. The 8 GB GPU claim is too general.",
   "Replaced by measured values: in the tested configuration (T4, batch 8), the peak memory allocated by the NF4 models over all conditions of both datasets was at most 7.7 GB (Gemma-3-4B with fp32 computation, k = 8, laptops); five of six models stayed below 7 GB. The text adds that fitting on a specific 8 GB GPU also depends on unreported overhead, batch size and context length. (The earlier statement covered restaurants only and was therefore too optimistic.)",
   "Sect. 5.10, 6.3"],
  ["B3. Document preprocessing in full.",
   "Sect. 4.1 now gives the exact source files of both datasets and the three steps for restaurants with counts (NULL targets removed 627 / 209; duplicate-category opinions merged 106 / 25; spans with conflicting polarities removed 29 / 11; no “conflict” labels in the release), and the handling of the laptop release (ABSA-PyTorch .seg files, conflict labels already removed, no NULL targets, repeated terms kept).",
   "Sect. 4.1; Table 2"],
  ["B4. Limit the scope of generalization.",
   "Conclusion, Practical implications and Limitations explicitly restrict the findings to English ATSC, the two domains and the six instruction-tuned 2–8B models, and warn against generalizing to other ABSA tasks, languages or model families.",
   "Sect. 6.3, 6.4, 7"],
  ["B5. Final editorial and technical check (notation, CI/p format, references, software versions).",
   "H1, H2, RQ3, H4, H5 and C1–C3 are used consistently; CIs are always [lower, upper], p values have two decimals (three below 0.1) or “< 0.001”. Software versions were compared with the stored environment files: the Accelerate version was corrected to 1.16.0 (1.15.0 for one run); the Python version is now given exactly (3.13.16). References were re-numbered in order of first citation; two references for the equivalence test were added.",
   "Whole paper"],
  ["Format: author name and affiliation; short abstract in third person; layout of figures without empty spaces; structure as in the supervisor’s paper.",
   "Author name corrected to “Behrooz Masoumi” (corresponding author) with the new affiliation “Department of Computer Engineering and Information Technology, Qa.C., Islamic Azad University, Qazvin, Iran”. The abstract was shortened to about 210 words, and the whole paper was rewritten in the third person (no “we/our”). The layout follows the structure of the Springer article that was sent (numbered sections 1–7, Table/Fig. captions in Springer style, Acknowledgements and Declarations before the references), in a single-column manuscript format; figures and tables were placed and sized so that no page is left with a large empty area.",
   "Front matter; whole paper"],
];

const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: 22 } } } },
  sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1418, right: 1418 } } }, children: [
    p("Response to the Supervisor’s Comments (Third Round)", { bold: true, size: 30, align: AlignmentType.CENTER, after: 80 }),
    p("Manuscript: “A Controlled Evaluation of Retrieval-Based In-Context Learning for Aspect-Term Sentiment Classification”", { italics: true, align: AlignmentType.CENTER, after: 240 }),
    p("Every comment was implemented. Two corrections came out of the new checks and are reported explicitly: (1) compared with all five random seeds, retrieval is better than random for one model on one dataset, so the earlier statement “retrieval is never better than random” was withdrawn; (2) the earlier memory statement covered only the restaurant runs, whereas the maximum over both datasets is 7.7 GB. Section, table and figure numbers refer to the revised manuscript."),
    h("A. Major revisions"),
    grid(major),
    p("", { after: 120 }),
    h("B. Additional revisions"),
    grid(minor),
    p("", { after: 120 }),
    h("New files"),
    p("bench/robustness.py (pooled-seed comparison, bounded-effect analysis, consistency check of the paired tests, subset tests, peak-memory summary) and its outputs bench/analysis*/robust.txt; paper/build.js was rewritten for the new layout and text."),
  ] }],
});
Packer.toBuffer(doc).then(b => { fs.writeFileSync(path.join(__dirname, "Response-to-Supervisor-Round3.docx"), b); console.log("written", b.length); });
