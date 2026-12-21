# Frontend security evidence — ticket assignment queue

Skill: frontend-security-review
Scope: ticket detail route, apps/web/src/features/ticket/components (queue, assignment, detail, section navigation, history) and apps/web/src/features/ticket/reply
Findings: None.
Remediation: Not needed.
Re-review: The tab and classification changes retain the existing read and action guards.
Status: PASS

## FE self-review

- FS01. The route and sidebar still require ticket read-all. Each direct action checks the session key and the row's allowed actions.
- FS01. Rejection and closure retain separate permissions. The API routes still validate the request and enforce their permission keys.
- FS03. React renders ticket and staff text. The focus lookup compares internal action IDs and ticket numbers.
- FD04. The compact controls update the same search parameters as the desktop controls. Staff selection uses the staff ID.
- FF07. The original form keeps the version, validation and pending guards. The browser sent one simulated assignment during a resize.
- The change leaves credentials, redirects, file handling, API contracts and dependencies unchanged.

## Compact filter follow-up

- FS01 and FS09. The assignment route and API still require ticket read-all. The staff query still runs only for the assigned view.
- FS03 and FS11. React renders the staff label as text. A missing option shows a generic label. Only the staff ID enters the URL.
- FD04. The labels use the current query and existing staff options. A browser check confirmed that reload preserves both filters and reset clears them.
- FS01 and FS09. The empty PIC picker retries the existing staff query. It excludes the current PIC and never submits a ticket.
- FS03 and FS11. The resize observer only scrolls a focused input inside the form. It reads no input value and disconnects on unmount.
- FD04. The compact request type select uses the same enum and URL patch as the other filters. No API or permission change.

- FS01. Both filter layouts use the staff source selected by `useTicketStaffOptions`. Only directory readers query people.
- FS09. Assignment users without directory access use the assignee list. Other viewers can clear a shared filter without fetching names.

## Queue selects and detail navigation

- FD04. Both layouts use the same select options and query updates. The unassigned view retains its status limits and omits staff and priority.
- FS01. The count reads the same paged reply query as the thread. The ticket and reply routes retain their read permission checks.
- FS03 and FS11. The section links use three fixed fragments. No ticket content becomes a selector, URL fragment or raw HTML.
- FS09. The timeline keeps the original history fields and server order. No mutation, permission, token, redirect or attachment behavior changed.

## Ticket detail tabs and classification

- FS01. The route keeps the three read keys. The classification button checks both `change_type` and `ticketReclassify` while the detail is current.
- FS03 and FS11. Only the three known tabs can render. An unknown fragment opens Deskripsi. The URL contains no draft text or file data.
- FD04. Reply and history pagination keep the selected tab. The history query runs when its panel opens.
- FF07. Changing tabs retains the reply form on the same ticket. The route keys the detail by ticket number to isolate drafts.

## Assignment editor

- FS01. The queue and detail require the assignment permission and an allowed action. The editor offers a replacement only with `reassign`.
- FF07. A transfer validates the replacement against the staff options and sends one versioned request. Other edits omit `assignee_id`.
- FS09. Both actions retain the existing API checks. The editor uses the existing staff query and does not change the session.
