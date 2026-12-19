# Verification report · APORIA v0.1.0

The test suite checks three distinct questions. Does the app react correctly to input? Does the language draft produce the expected formulas on known examples? Does the solver correctly evaluate those formulas?

## Results

| Check | Result | Interpretation |
|---|---:|---|
| Node tests | 26 passed | 13 logic, language and CLI tests plus 13 component tests |
| Reference tests | 3 passed | Assignment evaluation, satisfiability, minimal supports |
| Translation fixtures | 24 matched | 16 sentence cases, 2 symbolic inputs and 6 expected rejections |
| Generated arguments | 512 checked | 197 invalid, 98 valid with consistent premises, 217 with inconsistent premises |
| Generated truth assignments | 5,618 checked | No disagreement with the reference evaluator |

The translation fixtures are a small authored regression set. They were used during development. They cannot establish an accuracy rate for arbitrary prose. The randomized tests exercise formal logic only.

## Reproduce

The local run used Node.js 25.5.0, TypeScript 6.0.3, React 17.0.2, jsdom 25.0.1, Python 3.13, pytest 8.4.2 and SymPy 1.14.0. Build tools were available locally. Use the setup commands in the [README](../README.md) for a separate development environment.

```sh
npm test
python3 -m pytest -qs tests/test_reference.py
node scripts/aporia.cjs --json 'P -> Q, Q |- P'
```

The last command returns a single counterexample with P false and Q true. Adding `Q -> P` gives a valid inference whose sufficient premise numbers are 2 and 3. To examine a vacuous case, try `A, B, !A |- R`. Premises 1 and 3 are incompatible. No assignment makes all three true.

## Reference method

[The Python generator](../tests/test_reference.py) uses seed 300041. Each case has 1–6 premises and one conclusion. A term generator of depth at most three samples four proposition symbols, truth constants, negation, conjunction, disjunction, implication and equivalence. It constructs the input text and SymPy expression together, without using the application's parser for the reference expression.

1. The reference enumerates assignments independently and verifies that the returned table covers each assignment exactly once. It checks every premise value, the conclusion and the witness flag.
2. A SymPy satisfiability check on the conjunction of the premises determines consistency. Conjoining the negated conclusion determines whether a counterexample exists.
3. For a returned sufficient set or conflicting subset, the reference checks the claimed property and removes each remaining member in turn. Each removal must destroy the property. This establishes inclusion-minimality. A different set may have fewer members.

Constants and small formulas intentionally yield many inconsistent sets. The split above is a property of this generator. It says nothing about the prevalence of invalid reasoning in human writing.

## UI coverage and release checks

The isolated [component tests](../tests/components.test.cjs) mount the actual compiled React bundle. They cover truth switches, counterexample search, filtering and selecting rows, formula edits and validation, the converse experiment, text review, bookmark storage and failure, switching languages, pointer events, zoom, preserving the map across views and Markdown export.

The fixture simulates layout dimensions, the dialog API and browser storage. It cannot establish visual correctness. The run did not exercise a real browser, a clean online dependency installation, a Docker runtime or hosted GitHub Actions. Before a public release, check the downloaded HTML at mobile and desktop widths, keyboard focus, graph dragging, local-file storage behavior and the downloaded report in the target browsers.
