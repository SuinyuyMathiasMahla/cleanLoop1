# Report and task state machines

UML state machines for the two lifecycles, as the code behaves today and as the new
report flow needs them. GitHub renders the diagrams. Transition labels read
`trigger [guard] / effect`.

## Report

### Today

```mermaid
stateDiagram-v2
    [*] --> pending: POST /reports or /reports/guest / ReportCreated
    pending --> assigned: automatic assignment [crew within 25 km] / create task, notify crew
    pending --> assigned: admin creates a task with this report
    assigned --> pending: admin deletes the task / skip its crew lead next time
    assigned --> in_progress: crew starts the task
    in_progress --> resolved: crew lead completes the task / notify reporter
    assigned --> resolved: crew lead completes the task / notify reporter
    assigned --> pending: task cancelled / skip its crew lead next time
    in_progress --> pending: task cancelled or deleted / skip its crew lead next time
    pending --> pending: SLA sweep every minute [no crew in range] / alert admins, once a day
    resolved --> pending: admin reopens [reason given] / free it from the finished task
    resolved --> [*]
```

Problems this shows:

- Fixed in SCRUM-45: `in_progress` was never set when the crew started the task, so citizens see `assigned`
  until the report is resolved.
- Fixed in #59: the admin override skipped every rule. `PATCH /reports/{id}/status` now only
  reopens a resolved report, with a reason, and answers 409 to anything else.
- Fixed in SCRUM-46: cancelling a task (`status = cancelled`) left its reports `assigned`. Only
  deleting the task returns them to `pending`.

### Target (new report flow)

```mermaid
stateDiagram-v2
    [*] --> awaiting_media: POST /v2/reports / return upload links and tracking code
    awaiting_media --> submitted: POST submit [every file in S3, right type and size] / queue, ReportSubmitted
    awaiting_media --> expired: 24 h without submit / delete uploads

    submitted --> rejected: pipeline, moderation fails / notify reporter
    submitted --> duplicate: pipeline, open report within 50 m in 72 h / link to parent
    submitted --> pending: pipeline, accepted / analyse images, set priority

    pending --> assigned: TaskAssigned (automatic or admin)
    assigned --> in_progress: crew starts the task
    in_progress --> resolved: crew lead completes the task [evidence, attendance] / notify reporter
    assigned --> pending: task cancelled or deleted
    in_progress --> pending: task cancelled or deleted
    resolved --> pending: admin reopens [reason given] / new task needed

    rejected --> [*]
    duplicate --> pending: admin separates it / own task needed
    pending --> duplicate: joins an older report / link to parent
    assigned --> duplicate: admin merges two places / its task is cancelled
    duplicate --> [*]
    expired --> [*]
    resolved --> [*]
```

Rules:

- `submitted` lasts while the processing pipeline runs (moderation, geocoding, duplicate
  check, image analysis). The parent report's priority rises one level at 3 duplicates
  (`sitePriority`), worked out when it is read.
- Only the rows above are allowed. The status endpoint rejects anything else with 409,
  so the admin override becomes "reopen" and "reject" with a reason, not a free choice.
- Report status follows its task: the task service changes the report in the same
  transaction as the task.
- A duplicate keeps its own record and points at the parent with `parentReportId`; its
  reporter is notified when the parent is resolved. Built ahead of the pipeline: a report
  is linked when it is sent (`findSite` in `backend/lambda/reports/rules.ts`), or when the
  person says "me too". The apps never see `duplicate`: a repeat shows its parent's status.
- An admin may separate a duplicate grouped by mistake, which makes it `pending`.
- Two people reporting a place in the same instant can miss each other, so a new report is
  checked once more before a crew is sent (`findOlderSite`) and joins the older one.
- An admin may merge two open reports (`planMerge`). The one whose crew is further along
  stays, else the older; it cannot be done with a crew at work on both.
- Every change appends `{status, at, by}` to the report's history, which feeds the public
  tracking page.

## Task

### Today

```mermaid
stateDiagram-v2
    [*] --> assigned: admin POST /tasks, or automatic assignment / notify crew
    assigned --> in_progress: crew on the task
    in_progress --> completed: crew lead [1+ evidence photo, attendance for every companion] / resolve reports, notify their reporters
    assigned --> completed: crew lead [same guards]
    assigned --> cancelled: admin [reason] / reports to pending
    in_progress --> cancelled: admin [reason] / reports to pending
    completed --> [*]
    cancelled --> [*]
    note right of assigned
        PATCH /tasks/{id}/status allows only these steps, for admins too.
        DELETE /tasks/{id} removes the task and returns its unfinished reports to pending.
    end note
```

Problems this shows:

- Fixed in SCRUM-44: nothing creates a `scheduled` task, but the daily reminder looked only for `scheduled`
  and `in_progress` tasks, so tasks in `assigned` (all of them, at first) never get a
  reminder.
- Fixed in #59: an admin could complete a task without evidence, which resolved its reports,
  and could move a finished task back.
- Fixed in SCRUM-46: `cancelled` did not release the reports.

### Target

```mermaid
stateDiagram-v2
    [*] --> assigned: TaskAssigned / notify crew (push, SMS if offline)
    assigned --> in_progress: crew starts / report to in_progress
    in_progress --> completed: crew lead [evidence, attendance] / reports to resolved
    assigned --> cancelled: admin [reason] / reports to pending
    in_progress --> cancelled: admin [reason] / reports to pending
    assigned --> assigned: admin reassigns crew / notify old and new crew
    completed --> [*]
    cancelled --> [*]
```

Rules:

- `scheduled` is dropped: `scheduledAt` already says when work is planned, and the
  reminder uses `dueAt`.
- Overdue is a flag, not a state: the SLA watchdog (`backend/lambda/sla-watchdog`, every
  minute since SCRUM-63) sets `overdueAt` on active tasks past `dueAt` and alerts the crew
  and admins once. It also sets `slaEscalatedAt` on reports still `pending` after the
  assignment SLA in `backend/config/sla.json` (60 minutes until S14 makes it editable)
  and alerts admins once.
- Admins complete a task only through the same evidence rules, or cancel it.
- Cancelling needs a reason. `backend/lambda/tasks/rules.ts` holds these rules with their
  tests. The code also lets the lead complete an `assigned` task that nobody marked started.
- Deleting a task is kept for mistakes made within a few minutes; afterwards, cancel.
