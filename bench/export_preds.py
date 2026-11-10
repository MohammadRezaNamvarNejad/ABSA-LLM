"""Print every prediction file as a compact string (one char per test item) plus meta."""
import glob, json, os
BENCH = "/content/drive/MyDrive/ABSA Projects/New Code/bench"
ids = [json.loads(l)["id"] for l in open(f"{BENCH}/prepared/test.jsonl")]
code = {"positive": "p", "negative": "n", "neutral": "u", "invalid": "x"}
out = {"preds": {}, "meta": {}}
for d in sorted(glob.glob(f"{BENCH}/results/*")):
    m = os.path.basename(d)
    if os.path.exists(f"{d}/meta.json"):
        out["meta"][m] = json.load(open(f"{d}/meta.json"))
    for f in sorted(glob.glob(f"{d}/*.jsonl")):
        rows = {}
        for l in open(f):
            r = json.loads(l)
            rows[r["id"]] = r
        if len(rows) < len(ids):
            continue
        c = os.path.basename(f)[:-6]
        out["preds"][f"{m}/{c}"] = "".join(code[rows[i]["pred"]] for i in ids)
s = json.dumps(out, separators=(",", ":"))
print("BEGIN" + s.replace("/", "|") + "END")
