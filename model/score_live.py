"""Compare models on data none of them was trained on (called by refresh.py).

    WX_PROC=processed_live WX_OUTS=outputs_live uv run python score_live.py --out scores.json \\
        champion=<regional.pt>,<local.pt> candidate=<regional.pt>,<local.pt>

regional   the stage-2 model on the check months (config `live`): loss on the Kerala grid and the NOAA
           stations, and RMSE there of max and min temperature averaged over the 6 lead days
local      the stage-3 model at SJCET, its own inputs hidden, as in a live forecast today.
           Scored on 2014 and the register readings in the check months (2017-2020, and any
           later ones). 2014 alone is not enough: it is atypical, and favours models that run cold. The test years 2015-2016 and
           2021-2022 are not used here.
Lower is better everywhere.
"""
import argparse
import json

import numpy as np
import torch
from torch_geometric.utils import k_hop_subgraph

from train import days_for, issue_days, live_split, stage_setup
from train import predict as run_model
from wx import H, K, NOUT, OUTS, Data, WeatherGNN, load_weights, loss_fn


def load(path):
    ck = torch.load(path)
    m = WeatherGNN(ck["in_dim"], hidden=ck["args"]["hidden"], layers=ck["args"]["layers"], gate=ck["args"].get("gate", False))
    load_weights(m, ck["model"])
    return m, ck["args"]["layers"]


def score(path, D, ts, vis, w, bs=16):
    """Loss (as in training) and max/min RMSE at the weighted station and Kerala nodes."""
    model, _ = load(path)
    wt, sel = torch.from_numpy(w), w >= 1
    loss, se, n = [], np.zeros(2), np.zeros(2)
    for i in range(0, len(ts), bs):
        t = ts[i:i + bs]
        _, y, m = D.batch(t, vis)
        leads = t[:, None] + np.arange(1, H + 1)[None]
        p = torch.from_numpy(run_model(model, D, t, vis, D.edge_index, D.edge_attr, bs=bs))
        B = len(t)
        loss.append((float(loss_fn(p.view(B * D.N, H * NOUT), y.view(B * D.N, H * NOUT), m.view(B * D.N, H * NOUT), wt.repeat(B))), B))
        for v in (0, 1):  # tmax, tmin
            j = D.ti[v]
            e = (p[..., v].numpy().transpose(0, 2, 1) - D.Xn[leads][..., j]) * D.std[j]
            ok = D.mask[leads][..., j] & sel[None, None]
            se[v] += (e[ok] ** 2).sum()
            n[v] += ok.sum()
    a = np.array(loss)
    rmse = np.sqrt(se / np.maximum(n, 1))
    return {"loss": round(float((a[:, 0] * a[:, 1]).sum() / a[:, 1].sum()), 5),
            "tmax_rmse": round(float(rmse[0]), 3), "tmin_rmse": round(float(rmse[1]), 3), "days": len(ts)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("models", nargs="+")
    a = ap.parse_args()
    torch.set_num_threads(8)
    models = {k: v.split(",") for k, v in (m.split("=", 1) for m in a.models)}
    D = Data()
    _, check = live_split(D)
    vis, w, _, _ = stage_setup(D, 2, 1.0, 0)
    days = days_for(D, None, vis, w, ts=issue_days(D, check))
    out = {k: {"regional": score(reg, D, days, vis, w)} for k, (reg, _) in models.items()}

    layers = load(next(iter(models.values()))[1])[1]
    sub, ei, _, emask = k_hop_subgraph(D.local, layers, D.edge_index, relabel_nodes=True, num_nodes=D.N)
    D.restrict(sub.numpy(), ei, D.edge_attr[emask])
    vis3, w3, _, _ = stage_setup(D, 3, 1.0, 0, live=True)
    days = np.union1d(days_for(D, "val", vis3, w3), days_for(D, None, vis3, w3, ts=issue_days(D, check)))
    batch = D.batch  # hide SJCET's inputs but keep its targets

    def hidden(ts, v):
        x, y, m = batch(ts, v)
        nv = D.V * K
        x[:, D.local, :2 * nv] = 0
        return x, y, m
    D.batch = hidden
    for k, (_, loc) in models.items():
        out[k]["local"] = score(loc, D, days, vis3, w3)
    (OUTS / a.out).write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
