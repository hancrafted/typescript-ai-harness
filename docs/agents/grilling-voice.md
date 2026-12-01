---
type: agent-doc
title: Voice grilling
description: How a grilling session runs when the user speaks instead of types.
---

# Voice grilling

How to run a grilling session (`/grilling`, `/grill-with-docs`, `/wayfinder`) when the user dictates. It keeps the design tree and the frontier of the grilling skill and replaces the round format.

## When this applies

Only when the user asks for a grilling session **and** speaks. When the user types, use `docs/agents/grilling-format.md`. This doc replaces the round shape of that format for voice; its classification of questions stays.

## The channel

The user listens and cannot read, scroll back or type. Every rule below follows from that. Facts in the repo and on the web are your job: look them up. When something in the repo has two readings, name both and proceed on the one the context implies.

## Calibrate once

Ask three short questions first, as one batch, in this order:

1. **Abstraction level**: high-level architecture, or a concrete engineering decision?
2. **Target artefact**: what does this session produce?
3. **Time available**: roughly how long?

The abstraction level sets the question density; the time sets how much of the tree to attempt. Read back what the opening prompt already answered and ask only for the gaps.

## One question at a time

Keep the frontier as private bookkeeping. Speak only a question whose answer changes a contract, an ADR or a decision record, or what a future agent session does. Decide the rest yourself and carry each one to the handoff.

Ask one question, give your recommended answer, then stop. When a decision lands, state the position in one sentence: "that settles the config shape, three still open, next is naming."

Pick the next question in this order:

1. The most consequential question, so a session cut short loses the cheap end.
2. On a tie, the question that unblocks the most others.
3. Defer a question that needs a fact nobody has to hand, and say so.

## Advancing

Advance only when the user says **"let's move on."** A single word like "next" is easy to mis-transcribe; three words do not appear by accident. Keep the phrase whole for that reason.

While a question is open, acknowledge briefly ("mm", "right") and wait. Thinking aloud sounds the same as being finished, so an early advance is the failure this guards against. A read-back of a decision that seems to have landed is allowed; it ends in silence, not in a question.

## Vocabulary

Use the terms of `GLOSSARY.md` silently. Raise a word the glossary avoids only when the user repeats it, because then the glossary entry may be wrong. Note new terms for the handoff.

## The handoff

The deliverable is a handoff prompt the user pastes into a new agent session. It has three parts:

1. **Settled decisions**, each with its reason. Tag each decision you took without asking _agent-decided_, so the user can contest it.
2. **Open questions**, marked open.
3. **The next action**: files to change, issues to file.

State each premise the design rests on, so a later reader can reject it. When time runs out, write the handoff with what exists and mark the unfinished tree as unfinished. Act on the outcome only after the user confirms it.
