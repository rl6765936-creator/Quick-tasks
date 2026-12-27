# Quick Tasks: an AI planner that has to ask first

[עברית](README.he.md) · ![tests](https://github.com/rl6765936-creator/Quick-tasks/actions/workflows/tests.yml/badge.svg)

A weekly task board (Hebrew, right-to-left) with an AI assistant built around **human in the loop**.
The model can propose adding, changing or deleting tasks. It cannot do any of them. Only a person's decision changes the board, and the server enforces that.

![Demo](docs/demo.gif)

[One-minute video](docs/demo.mp4). It was recorded in demo mode: the model's replies are scripted, everything else is the real code.

## Try it without an API key

```bash
pip install -r requirements.txt
cd frontend && npm ci && npm run build && cd ..
python server.py --demo        # http://127.0.0.1:8011
```

Ask it `תסדר לי את מחר` ("organize tomorrow for me"), reject the first proposal with a reason that contains a time, then ask for `סידורים לשבת` ("errands on Shabbat") and watch a guardrail stop it.

## How the loop works

```mermaid
flowchart LR
    U([Person asks]) --> M[Model<br/>structured output]
    M -->|requests only| G{Guardrails<br/>in code}
    G -->|breaks a rule| B[Blocked + logged]
    G -->|ok| P[Pending proposal<br/>before / after / why]
    P --> H{Person decides}
    H -->|approve| X[Board changes]
    H -->|edit, then approve| X
    H -->|reject + reason| M
    X -->|undo| P2[Board restored]
    H -.-> L[(Decision log)]
    B -.-> L
    P2 -.-> L
```

| What the person sees | |
|---|---|
| Before, after and the reason for every change | <img src="docs/proposals.png" width="360" alt="Three proposals: move, delete and add, each with before and after"> |
| A guardrail stopping a request the model went along with | <img src="docs/guardrail.png" width="360" alt="A proposal blocked because it falls on Shabbat"> |

![Decision log](docs/decision-log.png)

## Design decisions

| Risk | What the code does |
|---|---|
| The model acts on its own | The model endpoint only stores proposals. Tasks change in `approve` and `undo`, which only a user action calls. |
| Approving something that is no longer true | An approval is valid only for what was shown. If the task changed meanwhile, it is refused and the proposal expires. |
| A double click runs twice | Each proposal is decided once. Eight parallel approvals produce one task (tested). |
| Destructive actions | A delete needs a second confirmation, checked on the server, and is never part of "approve all". |
| Prompt rules get ignored | Past dates, Shabbat hours and unknown task ids are checked in code, not only requested in the prompt. |
| Rejection teaches nothing | The reason goes back to the model for a revised proposal, and recent reasons are included in later chats. |
| No accountability | Proposal, decision, reason and final values are saved in the same write as the board, so the two cannot disagree. |
| A mistake was approved | Undo restores the previous task, and refuses if someone edited it since. |

**Why no LangChain or LangGraph?** Each turn is one model call followed by a decision. The state to persist is a list of proposals, and a small explicit state machine ([`proposals.py`](proposals.py)) covers it. I would reach for LangGraph's `interrupt` and checkpoints once a flow has several model steps that must pause in the middle and resume.

**Known limits.** It is a single-user local app: JSON storage, one process lock, no login. Several users would need a database, authentication and a record of who approved what.

## Where to look

| File | |
|---|---|
| [`proposals.py`](proposals.py) | Proposal lifecycle, guardrail hook, undo. No web or AI imports. |
| [`server.py`](server.py) | FastAPI endpoints, prompt, storage |
| [`ProposalCard.tsx`](frontend/src/components/ProposalCard.tsx) | Before / after, approve, edit, reject |
| [`tests/test_human_in_the_loop.py`](tests/test_human_in_the_loop.py) | The guarantees above, as tests |

**Stack:** Python, FastAPI, Pydantic, OpenAI API · React 19, TypeScript, Vite, Tailwind 4 · pytest, GitHub Actions

## Tests

```bash
pip install -r requirements-dev.txt && python -m pytest
cd frontend && node --experimental-strip-types --test tests/dates.test.ts   # Node 22+
```

The tests replace the model, so they need no key and no network.

## Also in the app

Homework that lands on the day before the next lesson, exam revision planning, sound alerts that keep working when the browser is closed (Windows), daily backups, and quiet hours on Shabbat. Setup on Windows is in the [Hebrew guide](README.he.md).
