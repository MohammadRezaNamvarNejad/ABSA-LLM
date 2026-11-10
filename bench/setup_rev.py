"""Colab setup for the revision: copy uploaded files to Drive, install deps, build both datasets."""
import glob
import os
import shutil
import subprocess
import sys

BENCH = "/content/drive/MyDrive/ABSA Projects/New Code/bench"
DATA = os.path.join(os.path.dirname(BENCH), "data")
os.makedirs(os.path.join(DATA, "lap14"), exist_ok=True)
for f in glob.glob("/content/*.py"):
    if not f.endswith("setup_rev.py"):
        shutil.copy(f, BENCH)
for f in glob.glob("/content/ABSA16_*.xml"):
    shutil.copy(f, DATA)
for f in glob.glob("/content/Laptops_*.seg"):
    shutil.copy(f, os.path.join(DATA, "lap14"))
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", "bitsandbytes", "accelerate",
                "faiss-cpu", "sentence-transformers"], check=True)
os.chdir(BENCH)
for ds in ("rest16", "lap14"):
    print("=== prepare", ds, flush=True)
    subprocess.run([sys.executable, "prepare_data.py", "--dataset", ds], check=True)
print(os.listdir(BENCH))
