![APORIA. A debugger for human reasoning. With P false and Q true, both P → Q and Q hold while P fails.](docs/aporia.png)

**[Download the offline playground](https://github.com/PeijinZhao/aporia/raw/refs/heads/main/index.html)** · [中文说明](README.zh-CN.md) · [Algorithms](docs/methods.md) · [Verification report](docs/verification.md)

**Could every premise be true while the conclusion is false?** The highlighted row above gives one example. APORIA checks every assignment for a propositional argument. Change a truth value, inspect a formula or switch off an assumption to see what follows.

Open the downloaded [index.html](index.html) in a modern browser. All 13 bilingual examples, the interface and the logic engine fit in one file. No account, server, model download or API key is required.

## Does a change in wording change the argument?

Choose **New argument → From text → Try a wording change → Review formulas** in v0.3.

> If Ada opens the gate, the bell rings. The gate is opened by Ada. Therefore, the bell rings.

APORIA asks whether “Ada opens the gate” (P) and “The gate is opened by Ada” (R) refer to the same event. Try both readings before you commit to one.

| Choice | Formalization | What happens |
| --- | --- | --- |
| Keep R | `P → Q, R ∴ Q` | P and Q can both be false while R is true. |
| Same as P | `P → Q, P ∴ Q` | The conclusion follows by modus ponens. |

Select **Use formulas** to inspect the result. **Review statement links** lets you revise a decision. For an actual negation, choose **Negation of**. If two statements could both be false, they cannot be each other's negation.

The local rules flag some changes in voice, pronouns, negation and wording. You decide which statements share a meaning. The [bilingual checks](docs/verification.md#statement-link-review) record which examples need that decision. Open the [LaTeX source](docs/aporia.tex) to see how the cover was typeset.

## One ship, four answers

Choose **Examples → The ship of Theseus → Premise lab**. A ship stayed in service while its planks were gradually replaced. None of the original planks remain. Is it still the same ship?

Leave observations **1** and **2** enabled. Switch the two philosophical assumptions on and off.

| 3 · Continuous use is sufficient | 4 · An original plank is necessary | What follows from the selected premises? |
|:---:|:---:|---|
| On | On | The assumptions conflict given these observations. No world satisfies all four premises. |
| On | Off | It must be the same ship. |
| Off | On | It cannot be the same ship. |
| Off | Off | Both answers fit the observations. |

The facts stayed fixed. Which criterion of identity would you defend? The checker can show the price of each commitment. Choosing a criterion is a philosophical judgment.

## Find a counterexample in 30 seconds

> If Socrates is intelligent, he questions authority. Socrates questions authority. Therefore, Socrates is intelligent.

Let **P** mean “Socrates is intelligent” and **Q** mean “Socrates questions authority.” The argument is `P → Q, Q ∴ P`.

| P | Q | Premise 1 · P → Q | Premise 2 · Q | Conclusion · P | Result |
|:--:|:--:|:--:|:--:|:--:|---|
| T | T | T | T | T | The conclusion holds here. |
| T | F | F | F | T | A premise fails. |
| **F** | **T** | **T** | **T** | **F** | **Counterexample** |
| F | F | T | F | F | A premise fails. |

1. In **Socrates and authority**, set **P** to True. The conclusion holds here. Row 3 still makes the inference invalid.
2. Select **Find counterexample** to return to row 3. Socrates might question authority simply out of habit.
3. Choose **Try the converse** and review `Q → P`. Applying this assumption makes the inference valid. Is the extra premise defensible?
4. Select **Inspect proof**. Premises 2 and 3 suffice. The first conditional plays no role in this proof.

This is the fallacy of affirming the consequent. A valid alternative using the original rule is `P → Q, P ∴ Q`.

## Explore an argument

| Tool | Try this |
|---|---|
| **Argument map** · 1 | Click a node to edit it. Drag it or focus it and use the arrow keys. Hover over a proposition in the truth controls to highlight its occurrences. |
| **Worlds** · 2 | Open **Two switches in sync**. The nearest world reversing the conclusion requires two flips. Adjacent tiles differ by one truth value. |
| **Truth table** · 3 | Filter by outcome and select a row. CSV exports all assignments even when filtering or paging. |
| **Trace values** | Follow a formula from atoms to its final truth value in the selected world. |
| **Premise lab** · L | Try **Two paths to identity**. Each pair of premises proves the conclusion independently. Try **Two incompatible accounts** to inspect conflicts and minimal repairs. |
| **Hypotheses** | Try **The missing observation**. Inspect a proposed extra premise that excludes all counterexamples and keeps at least one model. |
| **Save JSON / Open JSON** | Move an editable case between browsers. **Export analysis** creates a Markdown report with the full truth table. |

Press **?** for controls. Undo and redo retain up to 32 argument snapshots, including the selected world. Changing truth values alone does not consume undo slots. Bookmarks and the language preference use browser storage. Browser settings and the local file location can affect persistence.

## Write an argument

Use **New argument → From text** for `P -> Q, Q |- P`, `P → Q, Q ∴ P` or short English and Chinese arguments. Review each draft before applying it. You can also edit each formula directly.

Try the minimal pair “I read **if** I write” and “I read **only if** I write.” With P for reading and Q for writing, the first gives `Q → P` and the second gives `P → Q`. Repeat the same wording for each proposition. See the [48 regression fixtures](tests/translation.json) for negation, unless, explicit compound conditions, symbolic inputs and expected rejections.

| Operator in decreasing precedence | Keyboard forms | Meaning |
|---|---|---|
| ¬ | `!` `~` `NOT` | Negation |
| ∧ | `&` `&&` `^` `AND` | Conjunction |
| ∨ | `\|` `\|\|` `OR` | Inclusive disjunction |
| → | `->` `=>` `IMPLIES` | Material implication |
| ↔ | `<->` `<=>` `IFF` | Equivalence |

Implication associates to the right. Parenthesize chains of equivalences. Identifiers are case-insensitive Latin letters followed by letters, digits or underscores. Constants are `TRUE`, `FALSE`, `⊤` and `⊥`.

### What is verified?

The [language module](src/language.ts) proposes a formalization using explicit patterns. Paraphrases, pronouns and negation scope can change the meaning. The limited “someone … they …” pattern requires a matching named instance. Only that instance is checked. Open-ended text analysis and predicate logic are outside this release.

The [formal engine](src/logic.ts) reads only the formulas, constructs syntax trees and enumerates every assignment. A counterexample satisfies all premises and the negated conclusion. Inconsistent premises receive a separate warning. Pattern names are hints applied after evaluation. Factual truth and the reasonableness of assumptions remain open to human scrutiny.

Limits are 1–6 premises, one conclusion, 10 distinct propositions and 180 characters or 96 tokens per formula. Up to 1,024 rows are computed. At most 48 rows appear on a table page. The [algorithm notes](docs/methods.md) describe the premise index, minimal sets, nearest worlds and bounded hypothesis search.

## Develop and test

Use Node.js 20 or later. The offline page is already built. For source changes, run the following commands in the repository root.

```sh
npm install --ignore-scripts
npm test
node scripts/aporia.cjs 'P -> Q, Q |- P'
node scripts/aporia.cjs --json 'P, !Q, P -> R, R -> Q |- R'
```

`npm test` rebuilds the page, tests the engine and mounts the compiled React application in an isolated DOM fixture. Use `npm run build` for a build alone. Keep the generated page synchronized with the source.

The browser smoke test opens the built page from a `file://` URL in Chromium through Playwright. Install that browser once, then run:

```sh
npx playwright install chromium
npm run test:browser
```

It covers editing, persistence across a reload, exports, pointer dragging and a narrow viewport. The CI workflow runs both suites.

The independent reference suite uses Python 3.13, pytest and SymPy. Run it after building the TypeScript modules.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-test.txt
.venv/bin/python -m pytest -qs tests/test_reference.py
```

Use `npm run release` to rebuild, run the Node tests and generate the standalone HTML and source ZIP in `dist/`. Packaging uses Python 3's standard library. The SymPy checks run separately.

| Component | Location |
|---|---|
| TypeScript parser, evaluator and model search | [src/logic.ts](src/logic.ts) |
| Controlled language and examples | [src/language.ts](src/language.ts) |
| Statement matching and review | [src/alignment.ts](src/alignment.ts), [src/bindings.tsx](src/bindings.tsx) |
| React workspace and editor | [src/app.tsx](src/app.tsx), [src/editor.tsx](src/editor.tsx) |
| Worlds, premise lab and evaluation traces | [src/explore.tsx](src/explore.tsx) |
| Interactive graph and paginated table | [src/map.tsx](src/map.tsx) |
| Explanations and evidence | [src/analysis.tsx](src/analysis.tsx) |
| Local data and file formats | [src/storage.ts](src/storage.ts) |
| Build, command line and packaging | [scripts](scripts) |
| Automated checks | [CI workflow](.github/workflows/ci.yml) |

## Run as a static site

Serve the built HTML by itself or run the optional container.

```sh
docker build -t aporia .
docker run --rm -p 127.0.0.1:8080:80 aporia
```

## Research direction

Can translators preserve logical structure across minimal pairs involving negation and conditional direction? A useful experiment would keep the verifier fixed, use unseen examples and score atom alignment, formula equivalence and final validity separately. Two wrong translations can give the same verdict.

## License

The original code is released under the MIT License. See [LICENSE](LICENSE). Bundled third-party notices are in [THIRD-PARTY.txt](THIRD-PARTY.txt).
