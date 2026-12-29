"""Shared pieces: data loading/normalisation, day sampling, the GNN, loss and metrics.

WX_PROC / WX_OUTS (environment, relative to model/) switch the dataset and output folders,
e.g. WX_PROC=processed_v2 WX_OUTS=outputs_v2 for the register-v2 experiments (improve.sh).
"""
import json
import os
import pathlib

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import yaml
from torch_geometric.nn import GATv2Conv

HERE = pathlib.Path(__file__).resolve().parent
CFG = yaml.safe_load((HERE / "config.yaml").read_text())
PROC, OUTS = HERE / os.environ.get("WX_PROC", "processed"), HERE / os.environ.get("WX_OUTS", "outputs")

K = 7                                  # input window (days)
TARGETS = ["tmax", "tmin", "rain", "tmean", "td"]  # regression targets; + rain occurrence (>= RAIN_THR mm)
NAMES = ["tmax_c", "tmin_c", "rain", "tmean_c", "td_c"]
NREG = len(TARGETS)                    # per lead day: [:NREG] regression, [NREG] rain logit
NOUT = NREG + 1                        # outputs per lead day
H = int(CFG.get("horizon", 1))         # lead days t+1 .. t+H; the decoder emits H * NOUT values per node
RAIN = TARGETS.index("rain")
RAIN_THR = 2.5                         # IMD rainy-day threshold
DEFAULT_RUN = "s123_f1.0_s0"           # model behind the app; keep in step with frontend/api/paths.py


class Data:
    """Normalised arrays + node metadata, shared by every stage."""

    def __init__(self):
        d = np.load(PROC / "dataset.npz", allow_pickle=True)
        X = d["X"]
        self.vars = list(d["vars"])
        self.dates = pd.to_datetime(d["dates"])
        self.nodes = pd.read_csv(PROC / "nodes.csv", dtype={"id": str}, keep_default_na=False)
        g = torch.load(PROC / "graph.pt")
        self.edge_index, self.edge_attr = g["edge_index"], g["edge_attr"]
        self.T, self.N, self.V = X.shape
        self.local = int(np.flatnonzero(self.nodes.id == CFG["local"]["node_id"])[0])
        self.is_power = (self.nodes.kind == "power").to_numpy()
        self.is_fine = (self.nodes.region == "fine").to_numpy() | (self.nodes.region == "sjcet").to_numpy()
        self.is_station = self.nodes.kind.isin(["gsod", "sjcet"]).to_numpy()

        ri = self.vars.index("rain")
        self.rain_raw = X[:, :, ri].copy()
        X[:, :, ri] = np.log1p(np.clip(X[:, :, ri], 0, None))
        self.mask = ~np.isnan(X)
        norm_f = PROC / "norm.json"
        if norm_f.exists():
            n = json.loads(norm_f.read_text())
        else:  # stage-1 training years, reanalysis nodes only; reused by every stage
            tr = self.split_days("train")
            sub = X[tr][:, self.is_power]
            n = {"mean": np.nanmean(sub, axis=(0, 1)).tolist(), "std": np.nanstd(sub, axis=(0, 1)).tolist()}
            norm_f.write_text(json.dumps(n))
        self.mean, self.std = np.array(n["mean"], np.float32), np.array(n["std"], np.float32)
        self.Xn = np.nan_to_num((X - self.mean) / self.std).astype(np.float32)
        del X
        self.ti = [self.vars.index(v) for v in TARGETS]

        nd = self.nodes
        self.static = np.stack([(nd.lat - 20) / 10, (nd.lon - 83) / 10, pd.to_numeric(nd.elev, errors="coerce").fillna(0) / 1000,
                                self.is_power, self.is_station], 1).astype(np.float32)
        doy = self.dates.dayofyear.to_numpy()
        self.doy = np.stack([np.sin(2 * np.pi * doy / 365.25), np.cos(2 * np.pi * doy / 365.25)], 1).astype(np.float32)
        self.in_dim = 2 * K * self.V + self.static.shape[1] + 2
        self.fill = None  # [367, V] normalised day-of-year climatology of the local node (set_local_clim)

    def set_local_clim(self, visible, halfwidth=15, min_n=5):
        """Day-of-year climatology of the local node from its *visible training* observations
        (normalised, rain as log1p), smoothed over +-halfwidth days. Once set, batch() feeds it in
        place of the local node's missing inputs; the mask channel still says "missing"."""
        a, b = (pd.Timestamp(s) for s in CFG["splits"]["train"])
        in_train = np.asarray((self.dates >= a) & (self.dates <= b))
        n = self.local
        ok = self.mask[:, n] & (visible[:, n] & in_train)[:, None]                 # [T, V]
        doy = np.asarray(self.dates.dayofyear)
        clim = np.zeros((367, self.V), np.float32)
        for d in range(1, 367):
            near = np.minimum(np.abs(doy - d), 366 - np.abs(doy - d)) <= halfwidth
            for v in range(self.V):
                sel = near & ok[:, v]
                if sel.sum() >= min_n:
                    clim[d, v] = self.Xn[sel, n, v].mean()
        self.fill = clim
        return int(ok.any(1).sum())

    def restrict(self, sub, edge_index, edge_attr):
        """Keep only nodes `sub` (e.g. the local station's k-hop neighbourhood) with a relabelled graph."""
        sub = np.asarray(sub)
        self.Xn, self.mask, self.rain_raw = self.Xn[:, sub], self.mask[:, sub], self.rain_raw[:, sub]
        self.static = self.static[sub]
        self.is_power, self.is_fine, self.is_station = self.is_power[sub], self.is_fine[sub], self.is_station[sub]
        self.nodes = self.nodes.iloc[sub].reset_index(drop=True)
        self.local = int(np.flatnonzero(sub == self.local)[0])
        self.N = len(sub)
        self.edge_index, self.edge_attr = edge_index, edge_attr

    def split_days(self, split):
        """Indices t ("today") whose window and all H lead days lie inside the split period."""
        a, b = (pd.Timestamp(s) for s in CFG["splits"][split])
        t = np.arange(K - 1, self.T - H)
        return t[(self.dates[t - K + 1] >= a) & (self.dates[t + H] <= b)]

    def batch(self, ts, visible):
        """Inputs/targets for days ts. visible: bool [T, N], which observations exist for this stage."""
        ts = np.asarray(ts)
        win = ts[:, None] + np.arange(-K + 1, 1)[None]                    # [B, K]
        vis = visible[win][..., None]                                       # [B, K, N, 1]
        x = self.Xn[win] * vis
        m = (self.mask[win] & vis).astype(np.float32)
        if self.fill is not None:  # local node: missing inputs -> its day-of-year climatology
            n = self.local
            cl = self.fill[np.asarray(self.dates.dayofyear)[win]]                 # [B, K, V]
            x[:, :, n, :] = np.where(m[:, :, n, :] > 0, x[:, :, n, :], cl)
        B = len(ts)
        x = x.transpose(0, 2, 1, 3).reshape(B, self.N, K * self.V)
        m = m.transpose(0, 2, 1, 3).reshape(B, self.N, K * self.V)
        st = np.broadcast_to(self.static, (B, self.N, self.static.shape[1]))
        dy = np.broadcast_to(self.doy[ts + 1][:, None], (B, self.N, 2))
        feats = np.concatenate([x, m, st, dy], -1)

        nxt = ts[:, None] + np.arange(1, H + 1)[None]                    # [B, H] lead days
        vis_y = visible[nxt][..., None]                                     # [B, H, N, 1]
        y = self.Xn[nxt][..., self.ti]
        rain = self.rain_raw[nxt]
        occ = (np.nan_to_num(rain) >= RAIN_THR).astype(np.float32)[..., None]
        y = np.concatenate([y, occ], -1)                                    # [B, H, N, NOUT]
        ym = self.mask[nxt][..., self.ti]
        ym = np.concatenate([ym, ym[..., RAIN:RAIN + 1]], -1) & vis_y
        flat = lambda a: a.transpose(0, 2, 1, 3).reshape(B, self.N, H * NOUT)  # node-major, then lead day
        f = lambda a: torch.from_numpy(np.ascontiguousarray(a, dtype=np.float32))
        return f(feats), f(flat(y)), f(flat(ym))

    def persist(self, ts, visible):
        """Persistence for the gated output (WeatherGNN gate=True): each node's latest visible
        reading of every regression target inside the input window (normalised), repeated for the
        H lead days, and a flag where one exists. Rain gets no persistence (flag 0).
        Returns base, has: [B, N, H * NREG] tensors."""
        ts = np.asarray(ts)
        B = len(ts)
        base = np.zeros((B, self.N, NREG), np.float32)
        has = np.zeros((B, self.N, NREG), np.float32)
        for k in range(K - 1, -1, -1):                                    # oldest first: later days overwrite
            t = ts - k
            ok = self.mask[t][..., self.ti] & visible[t][..., None]       # [B, N, NREG]
            base = np.where(ok, self.Xn[t][..., self.ti], base)
            has = np.maximum(has, ok)
        has[..., RAIN] = 0
        rep = lambda a: torch.from_numpy(np.ascontiguousarray(np.tile(a, (1, 1, H)), dtype=np.float32))
        return rep(base), rep(has)

    def denorm(self, y):
        """[..., NREG] normalised targets -> physical units (degC, mm for rain)."""
        out = y * self.std[self.ti] + self.mean[self.ti]
        out[..., RAIN] = np.clip(np.expm1(out[..., RAIN]), 0, None)
        return out


class WeatherGNN(nn.Module):
    """gate=True adds a persistence gate: for each lead day and regression target the output is
    blended towards the node's latest reading, pred + g * (base - pred), with g = sigmoid(Linear(h))
    learned per node and day and forced to 0 where there is no reading (and for rain)."""

    def __init__(self, in_dim, edge_dim=4, hidden=128, layers=4, heads=4, dropout=0.1, gate=False):
        super().__init__()
        self.use_gate = gate
        if gate:
            self.gate = nn.Linear(hidden, H * NREG)
            nn.init.zeros_(self.gate.weight)
            nn.init.zeros_(self.gate.bias)   # g = 0.5 at the start: halfway between model and persistence
        self.enc = nn.Sequential(nn.Linear(in_dim, hidden), nn.GELU(), nn.Linear(hidden, hidden))
        self.convs = nn.ModuleList(
            GATv2Conv(hidden, hidden // heads, heads=heads, edge_dim=edge_dim) for _ in range(layers))
        self.norms = nn.ModuleList(nn.LayerNorm(hidden) for _ in range(layers))
        self.ffs = nn.ModuleList(
            nn.Sequential(nn.LayerNorm(hidden), nn.Linear(hidden, 2 * hidden), nn.GELU(),
                          nn.Linear(2 * hidden, hidden)) for _ in range(layers))
        self.drop = nn.Dropout(dropout)
        self.dec = nn.Sequential(nn.Linear(hidden, hidden), nn.GELU(), nn.Linear(hidden, H * NOUT))

    def forward(self, x, edge_index, edge_attr, base=None, has=None):
        h = self.enc(x)
        for conv, norm, ff in zip(self.convs, self.norms, self.ffs):
            h = h + self.drop(conv(norm(h), edge_index, edge_attr))
            h = h + self.drop(ff(h))
        out = self.dec(h)  # [:, H * NOUT]; block d = lead day d+1: [:NREG] regression (normalised), [NREG] rain logit
        if self.use_gate and base is not None:
            out = out.view(-1, H, NOUT)
            reg = out[..., :NREG]
            g = torch.sigmoid(self.gate(h)).view(-1, H, NREG) * has.view(-1, H, NREG)
            reg = reg + g * (base.view(-1, H, NREG) - reg)
            out = torch.cat([reg, out[..., NREG:]], -1).view(-1, H * NOUT)
        return out


def load_weights(model, state):
    """Load a checkpoint, also one with a different output head: older runs predicted fewer
    targets (tmax/tmin/rain only) and/or fewer lead days. The old lead-1 block initialises every
    lead-day block (a warm start); targets the old head lacks keep their fresh init."""
    own = model.state_dict()
    for k in ("dec.2.weight", "dec.2.bias"):
        old = state[k]
        if old.shape[0] == own[k].shape[0]:
            continue
        per_old = NOUT if old.shape[0] % NOUT == 0 else old.shape[0]   # outputs per lead day in the checkpoint
        n_old = per_old - 1                                               # its regression targets
        new = own[k].clone()
        for d in range(H):
            o = d * NOUT
            new[o:o + n_old] = old[:n_old]
            new[o + NREG] = old[n_old]                                   # rain logit
        state = {**state, k: new}
    missing, unexpected = model.load_state_dict(state, strict=False)
    if unexpected or any(not k.startswith("gate.") for k in missing):  # only a new gate may be absent
        raise RuntimeError(f"checkpoint mismatch: missing {missing}, unexpected {unexpected}")


def batch_graph(edge_index, edge_attr, B, N):
    E = edge_index.size(1)
    offs = (torch.arange(B) * N).repeat_interleave(E)
    return edge_index.repeat(1, B) + offs, edge_attr.repeat(B, 1)


def loss_fn(pred, y, m, w, rain_pos_weight=2.0):
    """pred/y/m: [B*N, H*NOUT]; w: [B*N] per-node weight. Masked, weighted MSE + BCE,
    pooled over lead days (each lead day counts equally)."""
    pred, y, m = (a.reshape(-1, NOUT) for a in (pred, y, m))
    w = w.repeat_interleave(H)[:, None]
    r = slice(0, NREG)
    reg = ((pred[:, r] - y[:, r]) ** 2 * m[:, r] * w).sum() / (m[:, r] * w).sum().clamp(min=1)
    bce = nn.functional.binary_cross_entropy_with_logits(
        pred[:, NREG], y[:, NREG], pos_weight=torch.tensor(rain_pos_weight), reduction="none")
    cls = (bce * m[:, NREG] * w[:, 0]).sum() / (m[:, NREG] * w[:, 0]).sum().clamp(min=1)
    return reg + 0.5 * cls


def rh_from(t, td):
    """Relative humidity (%) from air temperature and dewpoint (degC), Magnus formula."""
    e = lambda x: 6.112 * np.exp(17.62 * x / (243.12 + x))
    return np.clip(100 * e(td) / e(t), 0, 100)


def metrics(pred, obs, rain_prob=None):
    """pred/obs: [n, NREG] physical units (NaN = missing), columns in TARGETS order.
    Relative humidity is derived from the tmean and td columns, never predicted directly."""
    pred, obs = np.asarray(pred, float), np.asarray(obs, float)
    cols = {name: j for j, name in enumerate(NAMES[: pred.shape[1]])}
    if "tmean_c" in cols and "td_c" in cols:
        pred = np.column_stack([pred, rh_from(pred[:, cols["tmean_c"]], pred[:, cols["td_c"]])])
        obs = np.column_stack([obs, rh_from(obs[:, cols["tmean_c"]], obs[:, cols["td_c"]])])
        cols["rh_pct"] = pred.shape[1] - 1
    out = {}
    for name, j in cols.items():
        ok = ~np.isnan(obs[:, j]) & ~np.isnan(pred[:, j])
        p, o = pred[ok, j], obs[ok, j]
        if len(o) == 0:
            continue
        e = p - o
        r = {"n": int(len(o)), "rmse": float(np.sqrt((e ** 2).mean())), "mae": float(np.abs(e).mean()),
             "bias": float(e.mean()), "r2": float(1 - (e ** 2).sum() / ((o - o.mean()) ** 2).sum())}
        if name == "rain":
            po = rain_prob[ok] >= 0.5 if rain_prob is not None else p >= RAIN_THR
            oo = o >= RAIN_THR
            r["hit_rate"] = float((po & oo).sum() / max(oo.sum(), 1))
            r["false_alarm"] = float((po & ~oo).sum() / max(po.sum(), 1))
            r["accuracy"] = float((po == oo).mean())
            if rain_prob is not None:
                r["brier"] = float(((rain_prob[ok] - oo) ** 2).mean())
        else:
            r["mape"] = float(np.abs(e / o).mean() * 100)
        out[name] = r
    return out
