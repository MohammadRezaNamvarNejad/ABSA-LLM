import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
rows=[l.strip().split(";") for l in open("summary.txt")]
d={(r[0],r[1]):r for r in rows}
models=["gemma-2-2b","llama-3.2-3b","phi-3-mini","gemma-3-4b","qwen2.5-7b","mistral-7b"]
names={"gemma-2-2b":"Gemma-2-2B","llama-3.2-3b":"Llama-3.2-3B","phi-3-mini":"Phi-3-mini","gemma-3-4b":"Gemma-3-4B","qwen2.5-7b":"Qwen2.5-7B","mistral-7b":"Mistral-7B"}
ks=[0,1,2,3,5,8]
plt.rcParams.update({"font.family":"Times New Roman","font.size":9})
fig,axes=plt.subplots(1,2,figsize=(7.0,2.9))
mk=["o","s","^","D","v","P"]
for ax,idx,lab in ((axes[0],2,"Accuracy (%)"),(axes[1],5,"Macro-F1 (%)")):
    for m,mm in zip(models,mk):
        ys=[float(d[(m,"zero_shot" if k==0 else f"rag_k{k}")][idx])*100 for k in ks]
        ax.plot(range(len(ks)),ys,marker=mm,ms=4,lw=1.2,label=names[m])
    ax.set_xticks(range(len(ks))); ax.set_xticklabels(["0","1","2","3","5","8"])
    ax.set_xlabel("retrieved demonstrations k (0 = zero-shot)"); ax.set_ylabel(lab); ax.grid(alpha=.3)
h,l=axes[0].get_legend_handles_labels(); fig.legend(h,l,loc="lower center",ncol=6,fontsize=7.5,frameon=False)
fig.tight_layout(rect=(0,0.08,1,1)); fig.savefig("k_ablation.png",dpi=300)
