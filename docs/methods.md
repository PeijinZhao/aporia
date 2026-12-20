# How the debugger works

[Playground](../README.md) · [中文说明](../README.zh-CN.md) · [Engine source](../src/logic.ts) · [Verification](verification.md)

## One argument, four outcomes

Let M contain every assignment satisfying all premises. Let F contain the members of M for which the conclusion is false. The order below matters when M is empty.

| Condition | Relation | Meaning |
|---|---|---|
| M is empty | `inconsistent` | The premises have no common model. Classical validity is vacuous. |
| M is nonempty and F is empty | `entailed` | The premises force the conclusion. |
| M is nonempty and F equals M | `refuted` | The premises force the negated conclusion. |
| F is a nonempty proper subset of M | `open` | Both outcomes occur under the same premises. |

The Boolean `valid` field means F is empty. The `relation` field distinguishes vacuous validity from entailment with consistent premises. Named fallacies are syntactic hints applied after checking validity.

In **The ship of Theseus**, P denotes uninterrupted use, Q denotes survival of at least one original plank and R denotes identity. The observations P and ¬Q leave both values of R open. Adding P → R forces R. Adding R → Q to the observations instead forces ¬R. Both rules together leave no model.

## Which premises do the work?

Each world gets a mask S, with bit i set if premise i holds. Two histograms count worlds by S, one for all worlds and one for worlds with a false conclusion. A selection T of enabled premises holds exactly when S contains T.

Sum each histogram over supersets with the Boolean lattice zeta transform. For each bit, add the count with that bit set into the corresponding entry without it. After the first pass over worlds, the transform takes O(m · 2^m) operations and O(2^m) space for m premises. With six premises there are 64 entries. Counts for any selection, including the empty selection, are available by one lookup.

A group is inclusion-minimal when it has the required property and deleting any single member destroys the property. With consistent premises and a valid inference we seek groups admitting zero counterexamples. For conflicting premises we seek groups admitting zero models. We also enumerate every minimal deletion that restores consistency. Each property is monotone in the relevant direction, so testing single removals suffices. Minimal groups can have different sizes.

For `P, P → Q, Q ∴ Q`, both {3} and {1, 2} suffice. The second route can explain why Q holds even if we doubt the direct assertion. A tautology has the empty group as its sole minimal support.

The lab keeps the original vocabulary fixed when comparing selections. Opening a variant drops unused variables and projects the displayed witness or model onto the remaining vocabulary. The CLI numbers premises from 1. Array indices in the engine start at 0.

## Which world is closest?

APORIA encodes the first named proposition in the most significant bit of the row index. A set bit means false. Counting unequal bits between two row indices gives the Hamming distance. When the current world satisfies all premises, the search scans the models with the opposite conclusion and chooses one with the fewest changes. If a premise fails, the target becomes the nearest premise model. Ties go to the earliest table row. If no target exists the UI explains why.

The two axes of the Worlds view use reflected binary Gray code. Moving one tile horizontally or vertically changes one proposition. The closest-world search checks all eligible assignments because a flat grid cannot display every one-bit neighbor in a high-dimensional cube.

The evaluation trace visits the syntax tree from leaves to root. It lists repeated subexpressions once and shows the input values of each connective. It describes the selected assignment. A validity judgment requires the entire table.

## What could close a gap?

For an open argument with room for another premise, the hypothesis search considers conjunctions of one to three distinct literals over variables absent from the conclusion. It projects true-conclusion models and counterexamples onto each candidate variable set. It keeps patterns seen in at least one true-conclusion model and in no counterexample. It drops candidates containing a sufficient proper subpattern and prefers shorter candidates, then those preserving more models.

For `P → Q, R → Q ∴ Q`, P and R each suffice. When a conclusion is already ruled out, adding premises can only remove worlds. No consistent extension can then establish the conclusion.

For affirming the consequent or denying the antecedent, the converse of the matching conditional is a separate candidate. It must also eliminate all counterexamples and preserve at least one model. The interface shows up to four suggestions and asks for review. An assumption can be sufficient and still be factually false or philosophically implausible.

## Portable cases

The JSON format `aporia.case/1` stores a title, premises, conclusion, labels and the selected assignment. Files are limited to 96 KiB. The importer validates the schema, parses every formula, checks that the assignment covers exactly the variables of the argument, and recomputes the verdict. External bookmark identities are discarded.

CSV contains formulas and numeric truth values for the full table, independent of pagination. A Markdown report records the selected world, counterexamples where available, minimal sets, and all assignments. No network service participates in the checks.

## How statement links work

The [text parser](../src/language.ts) assigns a letter to each distinct clause in reading order, even when a conditional reverses that order. It records the original wording, sentence position and polarity. Explicit negatives in the supported grammar, such as “it isn't raining” or “并非如此：灯亮着”, can reuse an affirmative label with a negation sign.

The [candidate rules](../src/alignment.ts) compare each new label with earlier ones. They test a limited set of particles, negative expressions, pronouns, active and passive constructions and word pairs. Shorter comparison strings never replace the saved sentences. A word pair like “dry” and “wet” can suggest a question without establishing a logical complement.

For any flagged label, [the editor](../src/bindings.tsx) waits for a choice before displaying the inference status. The reader can keep a label independent or identify it with an earlier proposition or its negation. Other labels can be compared manually. References always point backwards. This prevents cycles and lets the editor resolve signed references in a single pass. For instance, if Q means ¬P and R means ¬Q, R reduces to P.

Changing an answer replays substitutions on the original syntax trees. A fresh model check runs on the resulting formulas. The automatic checks cover controlled patterns only. Pronoun resolution, synonyms, temporal scope and references to the same event all require human judgment. Quantified sentences such as “Every original plank has been replaced” require a manual interpretation.

The portable case format stays at `aporia.case/1`. It saves the resulting formulas, descriptions, labels and assignment. When reopening an argument, the editor can reconstruct the comparison controls if the stored sentences still parse and replay to exactly the stored formulas, wording and labels. Manual edits and new assumptions may prevent this reconstruction. The saved formulas remain editable in that case.

## Typesetting the cover

The [frontispiece](aporia.tex) shows the first example. The columns are the two premises followed by the conclusion. In row three, P is false and Q is true. Both premises are true, so that row refutes the inference.

The PNG is included in the repository. To regenerate it from the repository root with TeX Live and Ghostscript, run the following commands.

```sh
mkdir -p .cache
pdflatex -no-shell-escape -halt-on-error -output-directory=.cache docs/aporia.tex
gs -q -dSAFER -dBATCH -dNOPAUSE -sDEVICE=png16m -dTextAlphaBits=4 -dGraphicsAlphaBits=4 -r180 -sOutputFile=docs/aporia.png .cache/aporia.pdf
```

The offline application computes its own header row from the current assignment. It needs no TeX installation.
