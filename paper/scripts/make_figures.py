"""Figures for the IEEE paper, from model/outputs/{analysis.json, ablation.csv}.

    cd model && uv run python ../paper/scripts/make_figures.py

rmse_lead.png        RMSE against lead day on the common test days (persistence defined),
                     mean over three seeds with a +-1 sd band
data_efficiency.png  day-1 RMSE against the share of SJCET training months, mean +- sd over seeds
"""
import json
import pathlib

import matplotlib
import pandas as pd

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUTS = ROOT / "model" / "outputs"
FIG = ROOT / "paper" / "figures"
INK, MUTED, GRID = "#2B2B2B", "#6B6B6B", "#E4E0D8"
PAL = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300"]
plt.rcParams.update({"font.family": "serif", "font.size": 10, "axes.edgecolor": MUTED,
                     "axes.labelcolor": INK, "xtick.color": MUTED, "ytick.color": MUTED})
SERIES = [  # analysis key, ablation name, label, colour, marker, line style
    ("s123", "GNN, Region → Stations → SJCET (1→2→3)", "GNN 1→2→3", PAL[0], "o", "-"),
    ("s13", "GNN, Region → SJCET (1→3)", "GNN 1→3", PAL[1], "s", "-"),
    ("scratch", "GNN, SJCET only (no pretraining)", "GNN scratch", PAL[2], "^", "-"),
    ("xgboost", "xgboost", "XGBoost", PAL[3], "D", "--"),
    ("climatology", "climatology", "Climatology", PAL[4], "v", "--"),
    ("persistence", None, "Persistence", PAL[5], "P", "--"),
]


def style(ax):
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    ax.yaxis.grid(True, color=GRID, lw=0.6)
    ax.set_axisbelow(True)


def legend(fig, axs, ncol, bottom):
    h, lab = axs[0].get_legend_handles_labels()
    fig.legend(h, lab, loc="lower center", ncol=ncol, frameon=False, fontsize=8.5, bbox_to_anchor=(0.5, -0.01))
    fig.tight_layout(rect=(0, bottom, 1, 1))


sc = pd.DataFrame(json.loads((OUTS / "analysis.json").read_text())["scores"])
sc = sc[sc.days == "common"]
fig, axs = plt.subplots(1, 2, figsize=(7.8, 3.4), dpi=200, sharey=True)
for ax, var, title in zip(axs, ("tmax", "tmin"), ("Maximum temperature", "Minimum temperature")):
    for key, _, lab, c, mk, ls in SERIES:
        g = sc[(sc.model == key) & (sc["var"] == var)].sort_values("lead")
        ax.plot(g.lead, g.rmse, color=c, marker=mk, ls=ls, lw=2, ms=6, label=lab)
        if g.n_seeds.iloc[0] > 1:
            ax.fill_between(g.lead, g.rmse - g.rmse_sd, g.rmse + g.rmse_sd, color=c, alpha=0.15, lw=0)
    ax.set_title(title, fontsize=10, color=INK)
    ax.set_xlabel("Lead day")
    ax.set_xticks(range(1, 7))
    style(ax)
axs[0].set_ylabel("RMSE (°C)")
legend(fig, axs, 6, 0.07)
fig.savefig(FIG / "rmse_lead.png")
plt.close(fig)

a = pd.read_csv(OUTS / "ablation.csv")
a = a[a.lead == 1]
fig, axs = plt.subplots(1, 2, figsize=(7.8, 3.4), dpi=200, sharey=True)
for ax, var, title in zip(axs, ("tmax_rmse", "tmin_rmse"), ("Maximum temperature", "Minimum temperature")):
    for _, name, lab, c, mk, ls in SERIES[:5]:
        g = a[a.model == name].groupby("local_fraction")[var].agg(["mean", "std"]).fillna(0)
        ax.errorbar(g.index * 100, g["mean"], yerr=g["std"], color=c, marker=mk, ls=ls, lw=2, ms=6,
                    capsize=3, label=lab)
    ax.set_xscale("log")
    ax.set_xticks([10, 25, 50, 100])
    ax.set_xticklabels(["10%", "25%", "50%", "100%"])
    ax.set_xlabel("Share of SJCET training months")
    ax.set_title(title, fontsize=10, color=INK)
    style(ax)
axs[0].set_ylim(0.6, 5)  # cuts off the +-3.49 bar of the scratch model at 10% (stated in the caption)
axs[0].set_ylabel("Day-1 RMSE (°C)")
legend(fig, axs, 5, 0.08)
fig.savefig(FIG / "data_efficiency.png")
plt.close(fig)
print("wrote", FIG / "rmse_lead.png", FIG / "data_efficiency.png")
