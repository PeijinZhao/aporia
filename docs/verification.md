# Verification report · APORIA v0.3.0

The tests separate three questions. Does the UI follow the selected argument and assignment? Do known language patterns produce the intended formulas? Does the mathematical engine correctly evaluate the formulas it receives?

## Results

| Check | Result | Scope |
|---|---:|---|
| Node tests | 66 passed | 14 parser, language and CLI tests, 10 exploration tests, 8 alignment tests, 34 component tests |
| Browser smoke tests | 4 passed | Playwright Chromium 161: file loading, editing, persistence, exports, dragging and narrow layout |
| Python reference tests | 6 passed | Truth functions, satisfiability, proof support, premise selections, nearest worlds and hypotheses |
| Translation fixtures | 48 matched | 31 prose cases, 4 symbolic inputs and 13 expected rejections |
| Generated arguments | 2,048 | 762 invalid, 384 valid with consistent premises, 902 with inconsistent premises |
| Truth assignments | 22,296 | Every returned row checked against independently constructed SymPy expressions |
| Premise selections | 43,684 | All subsets, including the empty selection |
| Signed hypotheses | 3,584 | Direct enumeration over eligible atoms and both truth values |

The fixture and generation counts describe work inside the tests. They do not count as additional tests. The [translation fixtures](../tests/translation.json) were used during development. They cannot establish a general accuracy rate on unseen arguments. The randomized tests evaluate formal logic only.

## Statement link review

The [26 bilingual fixtures](../tests/bilingual.json) preserve the displayed wording of 13 arguments from v0.2, with a conclusion marker added. In the original audit, 11 retained their formula structure, 3 changed structure without changing the four-way verdict, 7 changed the verdict and 5 were rejected.

| v0.3 input | Direct match | Match with annotated decisions | Explicitly declined |
| --- | ---: | ---: | ---: |
| Chinese | 5 | 7 | 1 |
| English | 9 | 3 | 1 |
| Total | 14 | 10 | 2 |

The [alignment suite](../tests/alignment.test.cjs) normalizes atom names by first occurrence and compares the ordered formula trees. It checks which clauses require a decision and supplies the answers in the fixture. The [component suite](../tests/components.test.cjs) independently enters the same 26 texts in the compiled editor. It checks that unresolved choices prevent acceptance, then selects the annotated answers and checks the displayed inference.

The ten reviewed matches depend on those supplied answers. Both versions of the ship example include quantification and trigger an explicit refusal. Readers can open the preset formulas separately. These examples guided development and cannot measure general translation accuracy or the quality of decisions by real readers.

## Reproduce

The local run used Node.js 25.5.0, TypeScript 6.0.3, React 17.0.2, jsdom 25.0.1, Playwright 1.66.1 with Chromium 161.0.8219.4, Python 3.13, pytest 8.4.2 and SymPy 1.14.0. The dependencies were available locally. See the [README](../README.md) for installation steps.

```sh
npm test
npx playwright install chromium
npm run test:browser
python3 -m pytest -qs tests/test_reference.py
node scripts/aporia.cjs --json 'P -> Q, Q |- P'
node scripts/aporia.cjs --json 'P, !P, Q, !Q |- R'
```

The first CLI case has a single counterexample with P false and Q true. Adding Q → P makes premises 2 and 3 sufficient. The second case has two disjoint conflicts, {1, 2} and {3, 4}. Each of the four minimal repairs removes a member of each conflict.

## Reference method

[The Python generator](../tests/test_reference.py) uses seed 300041. Each case has 1–6 premises and one conclusion. A generator of depth at most three samples four proposition symbols, truth constants, negation, conjunction, disjunction, implication and equivalence. It constructs the input text and SymPy expression together so that the reference does not depend on APORIA's parser.

1. Enumerate every assignment and check that the returned table covers each one exactly once. Compare all premise values, the conclusion and the counterexample flag.
2. Ask SymPy whether the premises are jointly satisfiable and whether they can hold together with the negation of the conclusion.
3. Check the first reported proof support or conflict with SymPy. Removing any member must destroy the property.
4. Enumerate each subset of premise indices and filter the verified rows directly. Compare model counts, counterexample counts, all four outcomes, all minimal supports or conflicts, and all minimal consistency repairs.
5. For each selected assignment, count differing truth values directly. Verify that the engine chooses the closest eligible world and resolves ties by table order.
6. Exhaustively check conjunctions of up to three signed literals over variables absent from the conclusion. Compare the complete collection of minimal eligible hypotheses and their surviving model counts.

The generator deliberately includes constants and small formulas. Its proportion of inconsistent arguments says nothing about their prevalence in ordinary writing.

## Truth table size

For `A | B, C | D, E | F, G | H, I | J, A -> J |- D & I`, ten proposition letters generate 1,024 assignments. A table row contains 19 data cells. The [component test](../tests/components.test.cjs) also verifies that a filtered CSV export preserves every world.

| Metric | v0.1 | v0.3 |
|---|---:|---:|
| Assignments evaluated | 1,024 | 1,024 |
| Table rows mounted at once | 1,024 | 48 |
| Data cells mounted at once | 19,456 | 912 |

Pagination reduces the mounted data cell count by 95.3% in this case. This measurement describes DOM size. It does not measure browser rendering speed or total memory use.

## Interface coverage and limitations

The DOM tests mount the compiled React bundle. They exercise assignment changes, graph dragging and keyboard movement, filtering and pagination, undo and redo, the assumption editor, stored cases, invalid imports, bilingual switching, exports, Gray-code navigation, and all four outcomes of the ship experiment.

The DOM fixture simulates layout dimensions, dialogs and storage. The Playwright smoke suite instead opens the built page from a `file://` URL in headless Chromium and uses real layout, pointer events and downloads. Four tests check the initial counterexample and dialog keyboard path; edit, undo and redo, a bookmark reload and the language preference; the full CSV export while the table is filtered, the Markdown report and a JSON round trip; pointer dragging, arrow-key nudging, full screen and a 390 px viewport without horizontal overflow. It also fails on page errors, console errors or any non-local request.

Other browsers, real clipboard permissions, screen readers, touch input, Docker and hosted GitHub Actions were outside this run.
