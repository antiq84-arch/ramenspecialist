# RamenSpecialist raamadvies — independent audit

Audit the prototype without changing code or merging branches.

## Files

- `prototypes/raamadvies/index.html`: complete self-contained form, styling, conditional questions, result rules and educational copy. Local fonts and favicon are in its assets directory.
- `docs/raamadvies/questions.json`: main questions and answer options, extracted from this exact prototype.
- Conditional questions: `follow()` in HTML.
- Recommendation logic and result copy: `result()` in HTML.
- Form navigation/persistence: `render()`, `save()`; uses sessionStorage, no backend or AI.

Serve the repository with a static HTTP server and open `/prototypes/raamadvies/`. Code review is possible without a browser. Label browser behavior as untested if you only inspect source.

## Objective

Help Belgian homeowners with no window knowledge understand their needs and discuss an offer. 12 main questions, conditional fields, plain Dutch explanations. Not a price calculator or final engineering specification. Existing usability testing found questions understandable but explanations too technical.

## Audit scope

1. Review each question, options, conditional fields, duplicates, missing information and unknown answers.
2. Trace which answers actually change recommendations. Flag collected data unused in the conclusion, stale hidden answers, contradictory selections and unsupported conclusions.
3. Check technical claims: profile installation depth versus wall thickness, glazing, acoustic performance, safety glass, seals, warm edge, ventilation, Ug/Uw/EPC.
4. Review whether the result says what to choose, why, where to spend and where to save in ordinary language.
5. Test validation, back navigation, changes to prior answers, persistence, keyboard access and mobile layout if tools allow.
6. Verify current Belgian subsidy/regulatory statements with official sources. Do not invent eligibility or promised savings.

Positioning to assess critically: 70 mm budget starting point; 76 mm balance; 82 mm mainly newbuild or comprehensive insulation renovation, never an absolute technical restriction. Millimetres alone do not establish window performance. Do not apply PVC depth categories to wood, aluminium or steel. Triple glazing is not automatically acoustic glazing. Tempered and laminated glass are not universally interchangeable. Replacing windows does not guarantee removal of mould/condensation.

## Scenarios

- Partial replacement, low budget, no insulation works.
- Comprehensive renovation and insulation, thermal comfort priority.
- Busy road affecting only some rooms.
- Summer overheating, shutters or screens.
- Condensation, unknown ventilation.
- Wood and aluminium requests.
- Rental property.
- Mostly unknown answers.

## Output (Ukrainian analysis, Dutch customer copy)

- Concise verdict: strengths and release blockers.
- Table: problem / exact evidence / customer consequence / proposed fix / priority.
- Revised 12 questions, choices and conditional fields, preserving good existing decisions.
- Simpler Dutch educational copy.
- Three short example conclusions.
- Rules requiring professional agreement.

Separate observed facts, source-code findings, assumptions and behavior not tested. No edits, publishing or merging without subsequent instruction.
