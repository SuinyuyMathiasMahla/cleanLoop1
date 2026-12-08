# Jira to GitHub Issues

On 2026-12-08 the team moved task tracking from Jira (project `SCRUM`) to GitHub Issues.
Every item that was still open moved across; each issue's text starts with
"Migrated from Jira SCRUM-NN". Items already done stay in the Jira project as a
read-only record, so older documents that cite a `SCRUM-NN` key for finished work (for
example SCRUM-38, SCRUM-44 to SCRUM-46, SCRUM-59 to SCRUM-62) point there.

How Jira mapped to GitHub:

| Jira                                | GitHub                                      |
| ----------------------------------- | ------------------------------------------- |
| Epic                                | Issue labelled `epic`, listing its children |
| Story, task, sub-task               | Issue labelled `story` or `task`            |
| Release labels R1 to R4             | Milestones Release 1 to Release 4           |
| Requirement labels (FR-, BR-, NFR-) | Listed at the top of the issue text         |
| In Progress                         | Label `in progress`                         |
| To Do, In Review, Done              | Open issue, open pull request, closed issue |

| Jira key | GitHub issue | Title                                                                          |
| -------- | ------------ | ------------------------------------------------------------------------------ |
| SCRUM-4  | #24          | E1 Foundation                                                                  |
| SCRUM-5  | #25          | E2 Accounts and access                                                         |
| SCRUM-6  | #26          | E3 Report submission                                                           |
| SCRUM-7  | #27          | E4 Processing pipeline                                                         |
| SCRUM-8  | #28          | E5 Crew field work                                                             |
| SCRUM-9  | #29          | E6 Admin console                                                               |
| SCRUM-10 | #30          | E7 Notifications                                                               |
| SCRUM-11 | #31          | E8 Engagement                                                                  |
| SCRUM-12 | #32          | E9 Statistics                                                                  |
| SCRUM-13 | #33          | E10 AI vision and review                                                       |
| SCRUM-14 | #34          | E11 Hotspots and analytics                                                     |
| SCRUM-15 | #36          | E12 AI assistant                                                               |
| SCRUM-16 | #37          | E13 Crew and vehicle allocation                                                |
| SCRUM-17 | #38          | S1 Report waste with photos                                                    |
| SCRUM-18 | #39          | S2 Save a report offline and send it later                                     |
| SCRUM-19 | #40          | S3 Set the report location by hand                                             |
| SCRUM-20 | #41          | S4 Follow a report with its tracking code                                      |
| SCRUM-21 | #42          | S5 Switch between French and English                                           |
| SCRUM-22 | #43          | S6 Group repeat reports of one site                                            |
| SCRUM-23 | #44          | S7 Set each report's priority from its photos                                  |
| SCRUM-24 | #45          | S8 Assign new tasks automatically                                              |
| SCRUM-25 | #46          | S9 See my group's tasks by priority                                            |
| SCRUM-26 | #47          | S10 Check in at the task site                                                  |
| SCRUM-27 | #48          | S11 Close a task with an after photo                                           |
| SCRUM-28 | #49          | S12 Tell the reporter when the site is assigned and cleaned                    |
| SCRUM-29 | #50          | S13 See and reassign reports and tasks                                         |
| SCRUM-30 | #52          | S14 Manage crews, groups, zones and SLAs                                       |
| SCRUM-31 | #53          | S15 Sign in with a one-time code or with email and password                    |
| SCRUM-34 | #54          | Start Meta Business verification for WhatsApp messaging                        |
| SCRUM-35 | #55          | Compare Rekognition and Nova Lite on 100 to 200 local waste photos             |
| SCRUM-39 | #56          | Close the open Sprint 0 decisions                                              |
| SCRUM-41 | #57          | Turn on branch protection for main on GitHub                                   |
| SCRUM-43 | #58          | Remove the API routes that have no handler                                     |
| SCRUM-47 | #59          | Enforce report and task transitions on admin status changes                    |
| SCRUM-48 | #60          | Store user roles in one spelling and add a role index                          |
| SCRUM-50 | #61          | Show a citizen's real report totals on Home and Profile                        |
| SCRUM-56 | #62          | S10b Confirm crew attendance as crew lead                                      |
| SCRUM-57 | #63          | Admin report details show coordinates in the Ward field instead of a ward name |
| SCRUM-58 | #64          | Redesign the mobile app and admin portal interface (UI and UX)                 |
| SCRUM-63 | #65          | Add the per-minute SLA watchdog                                                |
| SCRUM-64 | #66          | Switch the API to API Gateway HTTP API with the Cognito JWT authorizer         |
| SCRUM-65 | #67          | Check empty, error and offline states for a fresh account in both apps         |
| SCRUM-66 | #68          | Add the backend fields the redesigned screens need                             |
| SCRUM-67 | #69          | Add unit tests for the crew statistics rule in the admin portal                |
| SCRUM-68 | #70          | Keep reports made without signal and send them when the phone reconnects       |
| SCRUM-69 | #71          | Check the report flow's camera step on a real Android phone                    |
| SCRUM-70 | #72          | Revisit the app icon and logo                                                  |
