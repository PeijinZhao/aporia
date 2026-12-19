![APORIA. A debugger for human reasoning.](docs/aporia.png)

[中文说明](README.zh-CN.md) · [Verification report](docs/verification.md) · [Logic engine](src/logic.ts)

**Could your premises all be true while your conclusion is false?** APORIA lets you find that world, change it, and inspect the exact inference that failed.

Download the repository, unzip it, and open [index.html](index.html) in a modern browser. The file includes the interface, dependencies, examples, and solver. It runs offline without an account or API key.

## Try breaking an argument

> If Socrates is intelligent, he questions authority. Socrates questions authority. Therefore, Socrates is intelligent.

Let **P** mean “Socrates is intelligent” and **Q** mean “Socrates questions authority.”

| P | Q | Premise 1 · P → Q | Premise 2 · Q | Conclusion · P | What happens |
|:--:|:--:|:--:|:--:|:--:|---|
| T | T | T | T | T | The conclusion happens to hold. |
| T | F | F | F | T | A premise fails. |
| **F** | **T** | **T** | **T** | **F** | **Counterexample** |
| F | F | T | F | F | A premise fails. |

1. Set **P** to True. Both premises and the conclusion now hold. The argument remains invalid because the third row still exists.
2. Select **Find counterexample**. The map returns to the third row. Socrates might simply question authority out of habit.
3. Choose **Try assuming Q → P**. Inspect the extra premise before applying it. The result is now valid, but would you defend the claim that everyone who questions authority is intelligent? APORIA tests only the named instance.
4. Select **Inspect proof**. The second premise and the new assumption suffice. The original conditional plays no role in this proof.

This is the fallacy of affirming the consequent. A valid alternative using the original rule is `P → Q, P ∴ Q`.

## What the playground does

- Click a node to edit its formula and wording. Drag it to reposition it. Zoom, pan, reset, or expand the map.
- Switch to **Truth table** and select a row to inspect its truth values. Filter for worlds satisfying all premises.
- For a valid inference, inspect one inclusion-minimal set of sufficient premises. If the premises are inconsistent, inspect a conflicting subset instead.
- Choose from seven bilingual examples, explicitly bookmark a case in browser storage or export a Markdown report with the complete table.
- Choose **New argument → From text** to propose formulas from simple English or Chinese sentences. Every draft passes through a review step.

### Input

Paste `P -> Q, Q |- P` or `P → Q, Q ∴ P` into **From text**, or enter one formula at a time. Supported operators in decreasing precedence follow.

| Operator | Keyboard forms | Meaning |
|---|---|---|
| ¬ | `!` `~` `NOT` | Negation |
| ∧ | `&` `&&` `^` `AND` | Conjunction |
| ∨ | `\|` `\|\|` `OR` | Inclusive disjunction |
| → | `->` `=>` `IMPLIES` | Material implication |
| ↔ | `<->` `<=>` `IFF` | Equivalence |

Implication associates to the right. Parenthesize chains of equivalences. Identifiers are case-insensitive Latin letters followed by letters, digits or underscores. Constants are `TRUE`, `FALSE`, `⊤`, and `⊥`.

For short prose, use one statement per sentence. Repeat the exact wording of a proposition. A supported example is “If it rains, then the garden is wet. It rains. Therefore, the garden is wet.” Other inputs appear in [the example corpus](tests/translation.json).

### Trust boundary

The [language module](src/language.ts) uses a small set of explicit patterns. It can misread negation, paraphrases, pronouns or scope. A restricted “someone … they …” template can use a named instance supplied by the other sentences. This is an interpretation that must be reviewed. The checker does not reason over quantifiers.

The [formal engine](src/logic.ts) takes only formulas. It tokenizes them, builds syntax trees, and enumerates every truth assignment. A counterexample satisfies all premises and the negated conclusion. An empty set of premise models produces a separate inconsistency warning. Pattern recognition labels a few standard forms **after** validity is known.

Limits are 1–6 premises, one conclusion, 10 proposition letters or names, and 180 characters or 96 tokens per formula, whichever comes first. At most 1,024 rows are generated. Validity is relative to the formalization. Factual accuracy and the acceptability of added assumptions remain human judgments.

## Develop and test

Use Node.js 20 or later. The optional reference tests use Python 3.13, pytest and SymPy.

```sh
npm install --ignore-scripts
npm test
node scripts/aporia.cjs 'P -> Q, Q |- P'
node scripts/aporia.cjs --json 'P -> Q, Q, Q -> P |- P'
```

`npm test` rebuilds the standalone page, runs the logic tests and mounts the bundled React application in an isolated DOM fixture. Use `npm run build` to rebuild after a change. Keep the generated `index.html` synchronized with the source.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-test.txt
.venv/bin/python -m pytest -qs tests/test_reference.py
```

The reference suite constructs each test as both a formula string and an independent SymPy expression. It checks every table cell, counterexample existence, consistency and minimal proof support. See [results and limits](docs/verification.md).

| Component | Location |
|---|---|
| TypeScript parser, evaluator, countermodels | [src/logic.ts](src/logic.ts) |
| Controlled-language drafts and examples | [src/language.ts](src/language.ts) |
| React workspace and formula editor | [src/app.tsx](src/app.tsx), [src/editor.tsx](src/editor.tsx) |
| Interactive SVG edges and truth table | [src/map.tsx](src/map.tsx) |
| Diagnosis and hypothetical premises | [src/analysis.tsx](src/analysis.tsx) |
| Offline build and command line | [scripts](scripts) |
| Automated checks | [CI workflow](.github/workflows/ci.yml) |

## Run as a static site

Serve the built `index.html` by itself. The optional container serves the same file.

```sh
docker build -t aporia .
docker run --rm -p 127.0.0.1:8080:80 aporia
```

Bookmarks use the current browser's local storage. Browser settings and the local file location can affect persistence. Export a report for a portable copy. The application contains no analytics or remote model calls.

## Research direction

A useful next experiment would keep the verifier fixed and compare several translators on held-out minimal pairs involving negation, conditionals and quantifier scope. Score atom alignment, formula equivalence and final validity separately. Two incorrect translations can easily yield the same verdict.

The current release covers propositional logic. Open-ended NLP, predicate logic, dialectical generation and cross-document belief tracking are outside v0.1.

## License status

MIT is proposed for the original code. Final license selection is pending. Bundled third-party notices are in [THIRD-PARTY.txt](THIRD-PARTY.txt).
