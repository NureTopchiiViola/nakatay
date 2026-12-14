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

- **Feature Preconditions:** Target car model/trim exists; `userA` has a `completed` order and a `COMPLETED` test drive plus an incomplete record (`new` / `PENDING`).
- **Bugs:** None found.

| ID | Test Case | Steps | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| `TC-REV-01` | Create review from completed order | As `userA`, open car page → **Залишити відгук** → pick rating, completed `Замовлення #<id>`, and comment → **Опублікувати**. | `201 Created`; review appears with **Замовлення** badge, author, date, rating, and comment; average rating updates. | Pass |
| `TC-REV-02` | Create review from completed test drive | As `userA`, open car page → **Залишити відгук** → pick rating, completed `Тест-драйв #<id>`, and comment → **Опублікувати**. | `201 Created`; review appears with **Тест-драйв** badge and persists after reload. | Pass |
| `TC-REV-03` | Public visibility for guests/users | Open car page logged out (or as another user) and scroll to **Відгуки та оцінки**. | Reviews, count, average rating (`X.X / 5`), badges, dates, stars, and comments render publicly. | Pass |
| `TC-REV-04` | Block UI submission without completed record | As user with only non-completed orders/test drives, click **Залишити відгук**. | Hint shown instead of source selector; **Опублікувати** is disabled. | Pass |
| `TC-REV-05` | Reject incomplete order/test drive via API | Send `POST` review with `new` order or `PENDING` test drive ID as `userA`. | Rejected with `409 Conflict` (incomplete order/test drive). | Pass |
| `TC-REV-06` | Prevent duplicate review per order/test drive | Submit a second review for an already-reviewed `orderId` or `testDriveId`. | Rejected with `409 Conflict` (already reviewed). | Pass |
| `TC-REV-07` | Validate empty and >5000-char comments | Submit blank/whitespace comment (UI) and >5000-char comment (API/form). | Blank blocked on client; >5000 chars rejected (`400 Bad Request`). | Pass |
| `TC-REV-08` | Reject unauthenticated review submission | Open modal or send `POST` review without `Authorization` token. | Blocked in UI; API returns `401` or `403`. | Pass |

---

## Admin View of All Test-Drive Bookings & Role-Based Access Control

- **Feature Preconditions:** Database contains test-drive bookings from at least two users (`userA`, `userB`); accounts exist for `ADMIN` and `USER` roles; deployed backend includes `findAllForAdmin()` and status update endpoint.
- **Bugs:** None found.

| ID | Test Case | Steps | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| `TC-TD-CREATE-01` | Create a test-drive booking | As authenticated user on `/test-drive?carId=<id>`, select a valid future slot, enter contact name/phone, accept terms, and click **Підтвердити запис**. | `POST /api/test-drives` returns `201 Created` with booking details (`status: "PENDING"`). | Pass |
| `TC-TD-ADMIN-01` | Admin views all test-drive bookings across all clients | As `ADMIN`, open `/admin` → **Тест-драйви** tab and inspect `GET /api/test-drives`. | `200 OK`; all bookings across users render in the table with ID, creation date, trim, scheduled time, client contact info, and status selector. | Pass |
| `TC-TD-ADMIN-02` | Admin sorts the test-drive list | On `/admin` → **Тест-драйви**, switch sort selector between **Спочатку старі** and **Спочатку нові**. | Table rows immediately reorder according to creation timestamp. | Pass |
| `TC-TD-ADMIN-03` | Admin updates a test-drive booking status | As `ADMIN`, change a booking's status dropdown from `PENDING` to `CONFIRMED` (`Підтверджено`) and reload `/admin`. | `PUT /api/test-drives/{id}/status` returns `200 OK`; updated status persists after reload. | Pass |
| `TC-TD-ACL-04` | Regular user (`USER`) sees only their own bookings via API | Send `GET /api/test-drives` with `userA`'s Bearer token while bookings exist for both `userA` and `userB`. | `200 OK` containing only `userA`'s bookings; `userB`'s bookings are excluded. | Pass |
| `TC-TD-ACL-05` | Regular user cannot update test-drive status via API | Send `PUT /api/test-drives/{id}/status` with `{"status": "CONFIRMED"}` using `userA`'s Bearer token. | Rejected with `403 Forbidden`; booking status remains unchanged. | Pass |
| `TC-TD-ACL-06` | Unauthenticated requests to list or update test drives are rejected | Call `GET /api/test-drives` and `PUT /api/test-drives/1/status` without an `Authorization` token. | Both requests fail with `401 Unauthorized` (or `403 Forbidden`); no data is exposed or modified. | Pass |