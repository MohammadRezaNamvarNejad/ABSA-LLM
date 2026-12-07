// Point-by-point response to the supervisor's fourth review (H5, RQ3, Table 5).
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

const items = [
  ["1. H5: there is no direct test that the conclusion does not depend on the template. Add the interaction test (Retrieval − Zero-shot)_B − (Retrieval − Zero-shot)_A, or treat H5 as exploratory and avoid “H5 supported”.",
   "The direct interaction test was added (bench/interactions.py). For every model and dataset, the per-item difference-in-differences (Retrieval − Zero-shot)_B − (Retrieval − Zero-shot)_A is computed on the same test items; the 95% CI and p value come from a paired item bootstrap (5000 resamples), with Holm correction over the six models of a dataset. Because the test was added after the results were known, it is labelled exploratory.\nResult: the interaction is significant for three of twelve combinations: Qwen2.5-7B on restaurants (−7.0 points, 95% CI [−9.5, −4.5]), Llama-3.2-3B on laptops (+7.7, [+4.1, +11.4]) and Mistral-7B on laptops (+5.6, [+2.2, +8.9]); for two of them the direction of the retrieval effect changes with the template. The paper now states “H5 is therefore not supported”; the phrase “H5 is supported” was removed everywhere. What remains true under both templates is stated separately and more narrowly: in the planned tests retrieval is never significantly better than random demonstrations of the same template, and its only significant gain over zero-shot is matched by random demonstrations.\nThe interaction (with CI and Holm p) is a new last column of Table 9; the H5 definition in Sect. 1 now names the interaction test, and the Abstract, Discussion and Conclusion were updated.",
   "Sect. 1, 3.5, 5.5, 6.1, 7; Table 9; Abstract"],
  ["2. RQ3: state it more cautiously; either test the differences between effects directly, or write “patterns appear to differ” and mark it as exploratory.",
   "Both were done. Sect. 3.5 now explains that a significant result for one model and a non-significant one for another is not a test of their difference, and describes the direct tests (exploratory): (a) between models, a permutation test of equal k = 8 vs. k = 1 effects across the six models and all fifteen pairwise differences (paired bootstrap, Holm); (b) between datasets, the difference of the effect for the same model (independent bootstrap, Holm over six models).\nResult: equal effects across models are rejected on both datasets (restaurants p = 0.005, laptops p < 0.001); after Holm, 2 of 15 model pairs differ on restaurants and 6 of 15 on laptops. Between datasets no difference remains significant (smallest Holm p = 0.13). Sect. 5.3 (new title “…Differ Between Models and Datasets?”) now says that the effect of k “appears to differ between models, with direct statistical support, whereas a dependence on the dataset is not demonstrated”, and the section is marked exploratory. The earlier phrase “model- and dataset-specific” was removed from the results, Discussion and Conclusion.",
   "Sect. 3.5, 5.3, 6.1, 7; Abstract"],
  ["3. Table V (now Table 5): regenerate it from the script output, check all values and directions against the Results, and if possible provide the output or the script as a supplement.",
   "A new script, bench/table5.py, rebuilds the table directly from the raw test outputs (analysis*/tests.csv). It (1) writes bench/tables/table5_confirmatory.csv with all 84 cells at full precision (Δ, 95% CI, discordant counts, exact McNemar p, Holm p, significance flag and the cell text as printed); (2) checks every row (Δ = (a-only − b-only)/n, the CI is ordered and contains Δ); and (3) reads Table 5 from the final .docx and compares every cell with the regenerated text. Result: 84 of 84 cells identical, 0 consistency problems. The direction of every difference (first condition minus second) was compared with the Results text; one inconsistent phrase in the Conclusion (“worse for others” against the pooled seeds) was corrected to “significantly worse for one”.\nThe table note states how the table was produced and names Supplementary File S1 (table5_confirmatory.csv); the Data availability statement mentions both the file and the script.",
   "Table 5 and note; Declarations; bench/table5.py"],
];

const doc = new Document({
  styles: { default: { document: { run: { font: FONT, size: 22 } } } },
  sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1418, right: 1418 } } }, children: [
    p("Response to the Supervisor’s Comments (Fourth Round)", { bold: true, size: 30, align: AlignmentType.CENTER, after: 80 }),
    p("Manuscript: “A Controlled Evaluation of Retrieval-Based In-Context Learning for Aspect-Term Sentiment Classification”", { italics: true, align: AlignmentType.CENTER, after: 240 }),
    p("All three comments were implemented by adding direct tests rather than only rewording. One conclusion changed: the direct interaction test shows that the retrieval effect depends on the template for three model–dataset combinations, so H5 is now reported as not supported. Section, table and figure numbers refer to the revised manuscript."),
    grid(items),
    p("", { after: 120 }),
    h("New files"),
    p("bench/interactions.py and its output bench/analysis_interactions.txt (template × retrieval interaction; tests of differences of the k effect between models and datasets); bench/table5.py and its output bench/tables/table5_confirmatory.csv (Supplementary File S1). The manuscript build reads these outputs directly, so every number in the text and tables comes from the scripts."),
  ] }],
});
Packer.toBuffer(doc).then(b => { fs.writeFileSync(path.join(__dirname, "Response-to-Supervisor-Round4.docx"), b); console.log("written", b.length); });
