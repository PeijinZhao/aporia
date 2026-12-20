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
COUNT = 2048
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
const {analyze,contrast,hypotheses}=require('./.cache/logic.js')
const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'))
const output=input.map(parts=>{
  const a=analyze(parts.slice(0,-1),parts.at(-1))
  return {names:a.names,valid:a.valid,inconsistent:a.inconsistent,core:a.core,rows:a.rows,
    relation:a.relation,subsets:a.subsets,repairs:a.repairs,cores:a.cores,
    neighbors:a.rows.map(r=>contrast(a,r).other?.i??null),hypotheses:hypotheses(a)}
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


def relation(matches):
    if not matches:
        return "inconsistent"
    if all(r["result"] for r in matches):
        return "entailed"
    if not any(r["result"] for r in matches):
        return "refuted"
    return "open"


def minimal(groups):
    return {group for group in groups if not any(s < group for s in groups)}


def test_selection_index_and_all_minimal_sets(corpus):
    """Directly filter SymPy-checked rows. No histogram or transform here."""
    count = 0
    for strings, _, node in corpus:
        rows = node["rows"]
        full = frozenset(range(len(strings)-1))
        expected = relation([r for r in rows if r["holds"]])
        assert node["relation"] == expected
        matching, repairs = set(), set()
        assert len(node["subsets"]) == 2**len(full)
        for width in range(len(full)+1):
            for group in itertools.combinations(sorted(full), width):
                found = [r for r in rows if all(r["truth"][i] for i in group)]
                mask = sum(2**i for i in group)
                entry = node["subsets"][mask]
                assert entry["mask"] == mask
                assert entry["models"] == len(found), strings
                assert entry["counters"] == sum(not r["result"] for r in found)
                assert entry["relation"] == relation(found)
                if expected in {"inconsistent", "entailed"} and entry["relation"] == expected:
                    matching.add(frozenset(group))
                if expected == "inconsistent" and found:
                    repairs.add(full.difference(group))
                count += 1
        for expected_sets, key in [(matching, "cores"), (repairs, "repairs")]:
            actual = [frozenset(s) for s in node[key]]
            assert len(actual) == len(set(actual))
            assert set(actual) == minimal(expected_sets), (strings, key)
            assert [len(s) for s in actual] == sorted(map(len, actual))
    print(f"Compared {count} premise selections, including the empty set.")


def test_closest_world(corpus):
    """Count unequal truth values directly, without relying on row bit order."""
    for strings, _, node in corpus:
        models = [r for r in node["rows"] if r["holds"]]
        for row, neighbor in zip(node["rows"], node["neighbors"], strict=True):
            eligible = [m for m in models if not row["holds"] or m["result"] != row["result"]]
            if not eligible:
                assert neighbor is None
                continue
            best = min(eligible, key=lambda m: (
                sum(m["world"][k] != row["world"][k] for k in node["names"]), m["i"]))
            assert neighbor == best["i"], (strings, row)


def test_bounded_hypotheses(corpus):
    """Exhaust the signed conjunctions in the declared hypothesis language."""
    checked = 0
    for strings, _, node in corpus:
        if node["relation"] != "open" or len(strings) == 7:
            assert not node["hypotheses"]
            continue
        conclusion = strings[-1].replace("TRUE", "").replace("FALSE", "")
        atoms = [k for k in node["names"] if k not in conclusion]
        sufficient = {}
        for width in range(1, min(3, len(atoms))+1):
            for keys in itertools.combinations(atoms, width):
                for values in itertools.product([True, False], repeat=width):
                    literals = frozenset(zip(keys, values))
                    found = [r for r in node["rows"] if r["holds"] and
                             all(r["world"][k] == truth for k, truth in literals)]
                    if found and all(r["result"] for r in found):
                        sufficient[literals] = len(found)
                    checked += 1
        expected = {s: sufficient[s] for s in minimal(sufficient)}
        actual = {}
        for item in node["hypotheses"]:
            parts = item["formula"].split(" ∧ ")
            literals = frozenset((s.lstrip("¬"), not s.startswith("¬")) for s in parts)
            assert len(literals) == item["width"]
            assert literals not in actual
            actual[literals] = item["kept"]
        assert actual == expected, strings
    print(f"Enumerated {checked} signed hypotheses.")
