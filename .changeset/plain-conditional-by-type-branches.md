---
"groqd": patch
---

Fix `conditionalByType` dropping fields from branches that use a plain projection (no runtime validation) when another branch uses runtime validation. Previously, as soon as any branch had a parser, the conditional parser returned an empty object for branches without one, discarding the fields that GROQ had already selected. Plain branches are now passed through unchanged. Fixes #400.
