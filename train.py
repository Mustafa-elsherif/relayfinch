"""Fit candidates on CUDA. Node evaluates the actual exported inference code."""
import csv
import json
import os
import subprocess
from pathlib import Path

os.environ["CUBLAS_WORKSPACE_CONFIG"] = ":4096:8"
import torch
from torch import nn

torch.use_deterministic_algorithms(True)
if not torch.cuda.is_available():
    raise RuntimeError("CUDA-enabled PyTorch and NVIDIA GPU required")
device = torch.device("cuda")
print(torch.__version__, torch.cuda.get_device_name(), torch.ones(1, device=device).device)


def read(name):
    with open(f"study/data/{name}.csv", newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


rows = read("messages")
groups = read("message_groups")
assert len(rows) == len(groups) == len({r["message"].lower().strip() for r in rows}) == 60
for row, group in zip(rows, groups, strict=True):
    assert row["id"] == group["id"] and row["message"].strip()
    row.update(group)
    row["label"] = int(row["label"])
    if group["group_id"] in ("S04", "S11", "S14", "L03", "L09", "L14"):
        assert row["split"] == "train"
        row["split"] = "validation"
assert len({(r["group_id"], r["split"], r["label"]) for r in rows}) == 30
for split, size in (("train", 28), ("validation", 12), ("test", 20)):
    for label in (0, 1):
        assert sum(r["split"] == split and r["label"] == label for r in rows) == size // 2


def run(script, payload):
    return subprocess.run(["node", f"scripts/{script}.js"], input=json.dumps(payload),
                          text=True, capture_output=True, check=True).stdout


features = json.loads(run("vectorize", rows))
x = torch.tensor(features["data"], dtype=torch.float32, device=device)
y = torch.tensor([[r["label"]] for r in rows], dtype=torch.float32, device=device)
train, valid = [torch.tensor([r["split"] == s for r in rows], device=device)
                for s in ("train", "validation")]


def fit(name, domain, bag, hidden=0):
    torch.manual_seed(42)
    data = x[:, 0 if domain else 6:None if bag else 6]
    n = data.size(1)
    layers = ([nn.Linear(n, hidden), nn.Tanh(), nn.Linear(hidden, 1)]
              if hidden else [nn.Linear(n, 1)])
    model = nn.Sequential(*layers).to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.04, weight_decay=0.015)
    loss = nn.BCEWithLogitsLoss()
    best, checkpoint = float("inf"), None
    for epoch in range(200):
        optimizer.zero_grad()
        loss(model(data[train]), y[train]).backward()
        optimizer.step()
        with torch.no_grad():
            value = loss(model(data[valid]), y[valid]).item()
        if value < best - 0.0001:
            best = value
            checkpoint = dict(name=name, epoch=epoch + 1, domain=domain,
                              terms=features["terms"] if bag else [],
                              layers=[dict(weight=l.weight.tolist(), bias=l.bias.tolist())
                                      for l in layers if isinstance(l, nn.Linear)])
        if epoch + 1 - checkpoint["epoch"] >= 20:
            break
    print(name, checkpoint["epoch"], round(best, 4))
    return checkpoint


models = [fit("TF-IDF", False, True), fit("Signals", True, False),
          fit("Hybrid", True, True), fit("Hybrid MLP", True, True, 8)]
print(run("evaluate", dict(rows=rows, models=models)))
