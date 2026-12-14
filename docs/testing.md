# Testing Log

## Environment & Global Preconditions
- **Frontend:** React + TypeScript (`http://localhost:5173`)
- **Backend:** Spring Boot (`https://nakatay-backend-api-a91c65d785b6.herokuapp.com` / `http://localhost:8080`)
- **Test Accounts & Roles:**
  - `ADMIN` account (`localStorage.userRole = ADMIN`) for status updates and admin management tabs.
  - `USER` account(s) (`userA`, `userB`) with existing bookings/orders in both active and completed states.
  - Guest / unauthenticated session (no `accessToken`).
- **Database State:** Catalog contains at least one active car model with trims (`carModelId` / `carTrimId`).

## Bug Report Template

```markdown
### Bug: [Short summary of the defect]
- **ID:** `BUG-XX-01`
- **Severity / Priority:** High / Medium / Low
- **Environment:** Frontend `<localhost:5173>`, Backend `<Heroku / localhost:8080>`, Browser `<Firefox / Chrome>`, Role `<ADMIN / Guest USER>`
- **Related Test Case:** `TC-XX-01`

#### Steps to Reproduce
1. ...
2. ...
3. ...

#### Actual Result
- Describe what actually happened (include HTTP status code and response message from DevTools → Network).

#### Expected Result
- Describe the expected behavior defined in the test case.

#### Evidence
- Attach screenshot or JSON payload from DevTools → Network.

## Reviews After Completed Order / Test Drive & Public Display

- **Preconditions:** Car model/trim exists; `userA` has a `completed` order and/or `COMPLETED` test drive plus an incomplete booking; guest session available.
- **Bugs:** None found.

| ID | Test Case | Steps | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| `TC-REV-01` | Create review from completed order | As `userA`, open car page → **Залишити відгук** → pick rating, completed `Замовлення #<id>`, and comment → **Опублікувати**. | `201 Created`; review appears with **Замовлення** badge, author, date, rating, and comment; average rating updates. | Pass |
| `TC-REV-02` | Create review from completed test drive | As `userA`, open car page → **Залишити відгук** → pick rating, completed `Тест-драйв #<id>`, and comment → **Опублікувати**. | `201 Created`; review appears with **Тест-драйв** badge and persists after reload. | Blocked [1] |
| `TC-REV-03` | Public visibility for guests/users | Open car page logged out (or as another user) and scroll to **Відгуки та оцінки**. | Reviews, count, average rating (`X.X / 5`), badges, dates, stars, and comments render publicly. | Pass |
| `TC-REV-04` | Block UI submission without completed record | As user with only non-completed orders/test drives, click **Залишити відгук**. | Hint shown instead of source selector; **Опублікувати** is disabled. | Pass |
| `TC-REV-05` | Reject incomplete order/test drive via API | Send `POST` review with `new` order or `PENDING` test drive ID as `userA`. | Rejected with `409 Conflict` (incomplete order/test drive). | Pass |
| `TC-REV-06` | Prevent duplicate review per order/test drive | Submit a second review for an already-reviewed `orderId` or `testDriveId`. | Rejected with `409 Conflict` (already reviewed). | Pass |
| `TC-REV-07` | Validate empty and >5000-char comments | Submit blank/whitespace comment (UI) and >5000-char comment (API/form). | Blank blocked on client; >5000 chars rejected (`400 Bad Request`). | Pass |
| `TC-REV-08` | Reject unauthenticated review submission | Open modal or send `POST` review without `Authorization` token. | Blocked in UI; API returns `401` or `403`. | Pass |

[1] Pending backend deployment of admin test-drive visibility (`findAllForAdmin()`) to mark a test drive as `COMPLETED`.