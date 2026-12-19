"""Differential tests against SymPy. No Python code is used by the app.

Construct a string and a SymPy expression together so the reference never
parses the TypeScript output. Compare whole tables as well as SAT verdicts.
"""
from __future__ import annotations

import itertools
import json
from pathlib import Path
from random import Random
import subprocess

import pytest
from sympy import And, Equivalent, Implies, Not, Or, Symbol, false, true
from sympy.logic.inference import satisfiable

ROOT = Path(__file__).resolve().parents[1]
COUNT = 512
SEED = 300_041
CONNECTIVES = [(" ∧ ", And), (" | ", Or), (" -> ", Implies), (" ↔ ", Equivalent)]


def phrase(rng, depth):
    if depth == 0 or rng.random() < 0.29:
        token = rng.choice(["A", "B", "C", "D", "A", "B", "C", "TRUE", "FALSE"])
        return token, {"TRUE": true, "FALSE": false}.get(token, Symbol(token))
    if rng.random() < 0.22:
        text, expr = phrase(rng, depth - 1)
        return f"¬({text})", Not(expr)
    op, combine = rng.choice(CONNECTIVES)
    left, p = phrase(rng, depth - 1)
    right, q = phrase(rng, depth - 1)
    return f"({left}{op}{right})", combine(p, q)


@pytest.fixture(scope="module")
def corpus():
    rng = Random(SEED)
    sample = []
    for _ in range(COUNT):
        exprs = [phrase(rng, rng.randint(1, 3)) for _ in range(rng.randint(2, 7))]
        sample.append(list(zip(*exprs)))
    program = """
const {analyze}=require('./.cache/logic.js')
const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
const output=input.map(parts=>{
  const a=analyze(parts.slice(0,-1),parts.at(-1))
  return {names:a.names,valid:a.valid,inconsistent:a.inconsistent,core:a.core,rows:a.rows}
})
process.stdout.write(JSON.stringify(output))
"""
    result = subprocess.run(
        ["node", "-e", program],
        input=json.dumps([texts for texts, _ in sample]),
        text=True, capture_output=True, cwd=ROOT, check=False,
    )
    assert result.returncode == 0, result.stderr
    rows = json.loads(result.stdout)
    assert len(rows) == COUNT
    return [(strings, exprs, node) for (strings, exprs), node in zip(sample, rows)]


def test_all_assignments(corpus):
    total = 0
    for parts, exprs, node in corpus:
        names = {c for s in parts for c in s.replace("FALSE", "").replace("TRUE", "") if c in "ABCD"}
        assert names == set(node["names"]), parts
        ordered = sorted(names)
        worlds = set(itertools.product([True, False], repeat=len(names)))
        assert len(node["rows"]) == len(worlds)
        for row in node["rows"]:
            world = row["world"]
            values = tuple(world[v] for v in ordered)
            worlds.remove(values)
            mapping = {Symbol(v): value for v, value in world.items()}
            truth = [bool(x.xreplace(mapping)) for x in exprs]
            assert row["truth"] == truth[:-1], (parts, world)
            assert row["result"] == truth[-1], (parts, world)
            assert row["holds"] == all(truth[:-1])
            assert row["counter"] == (all(truth[:-1]) and not truth[-1])
            total += 1
        assert not worlds
    print(f"Checked {total} assignments for {COUNT} generated arguments.")


def test_counterexample_existence(corpus):
    invalid, inconsistent = 0, 0
    for parts, exprs, node in corpus:
        premises = And(*exprs[:-1])
        witness = satisfiable(And(premises, Not(exprs[-1])))
        models = satisfiable(premises)
        assert node["valid"] == (witness is False), parts
        assert node["inconsistent"] == (models is False), parts
        invalid += int(witness is not False)
        inconsistent += int(models is False)
    print(f"{invalid} invalid, {COUNT-invalid-inconsistent} nonvacuously valid, {inconsistent} inconsistent.")


def test_support_is_inclusion_minimal(corpus):
    for parts, exprs, node in corpus:
        if not node["valid"]:
            continue
        core = [exprs[i] for i in node["core"]]
        violating = true if node["inconsistent"] else Not(exprs[-1])
        assert satisfiable(And(*core, violating)) is False, parts
        for i in range(len(core)):
            smaller = core[:i] + core[i+1:]
            assert satisfiable(And(*smaller, violating)) is not False, parts
