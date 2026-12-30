# Papertrail

- Submitted by: `SANKALP BANSAL`
- Video Link:
- Live Project Link:

## 1. How do I run the app?

You need Node.js 22.12 or newer (22 or 24). After cloning, run these inside the project folder:

```bash
npm ci
npm test
npm run dev
```

- `npm ci` installs everything.
- `npm test` runs all the tests on temporary databases.
- `npm run dev` creates the SQLite database, loads the 12 sample orders and starts the app.
- Open the address shown in the terminal, usually http://localhost:3000.
- **Try the customer page:** use `PT-1003` and `mei.tanaka@example.com`.
- **Change today's date:** edit `DEFAULT_TODAY` in `lib/business-date.ts`, or set the `TODAY` environment variable. It is 11 January 2027 by default.
- **If you see a blank "Schema engine error":** your shell may have `RUST_LOG=warn` set. Clear it (`Remove-Item Env:RUST_LOG` in PowerShell, `unset RUST_LOG` in Bash) and try again.

## 2. Features

**For the operations team**

- See every order with its stage, due date and whether it is late or at risk.
- Filter by stage or deadline, and search by reference.
- Move an order to its next stage, put it on hold, resume it or reject it.
- See who changed an order, what changed and when.
- Click "Today's priorities" to see what to work on first.
- Get a warning when an order looks like a duplicate.

**For customers**

- Enter an order reference and email to see where the order is.
- See the reason and what to fix if the order is waiting for them.
- See the reason if the order was rejected.
- Never see staff names, internal hold reasons or duplicate warnings.

## 3. My Choices

**Two types of hold reason.** The brief says a hold needs a reason, but not whether the customer should see it. Some reasons are our own problem, while others need the customer to fix something. So staff must choose a type. An **internal** reason stays hidden, and the customer just sees the stage the order was at. For a **customer needs to act** reason, the customer sees the hold and the reason, plus the date to fix it by if the order wasn't already late. Sample holds have no type, so I treat them as internal.

**Duplicate orders.** PT-1007 and PT-1008 have the same customer and service, and the brief doesn't say if that is a mistake. I call an order a possible duplicate when the service, email and name all match an earlier order. Ordering again is fine if the earlier order was already delivered, or was rejected. I only show staff a warning and don't delete anything, because a customer may really need two.

**UUID for order identity.** The reference (like PT-1001) looks like a natural ID, but customers know it and it is easy to guess. So each order has a separate, random UUID that the app uses internally, and the reference is only for people to read and search. This also keeps an order linked to its history if its reference is ever corrected. A UUID is only harder to guess. It does not replace a login.

**Rejected state.** The brief has no ending for an order that cannot be completed, so it would stay on hold or late forever. I added a final Rejected state. Staff can reject an order with their name and a reason. An order is also rejected automatically if the customer doesn't fix a problem by the due date, unless it was already late when it was put on hold. The customer sees the reason in both cases.

**Smaller choices**

- A hold does not pause the due date.
- The customer's "needed by" date does not change the due date, but it can move an order up in Today's priorities.
- PT-1009 is on hold without a reason, so staff see "Reason unavailable". Every new hold needs a reason.
- If two people change the same order at once, only the first change is saved. The second person is asked to check the order again.

## 4. Tech Stack

- **Language:** TypeScript
- **Pages and API:** Next.js and React
- **Database:** SQLite with Prisma
- **Styling:** CSS Modules
- **Tests:** Vitest

## 5. Part 2 Explanation

"Today's priorities" sorts the orders and shows 10 per page, so page one is her list for the day.

**How it picks**

- The deadline is the due date, or the customer's "needed by" date if that is earlier.
- The order is: due today, overdue, coming up, on hold, then closed.
- Due today comes first because those orders can still be on time. Overdue orders have already missed their date.
- On hold comes later because nobody can move those orders yet.
- Ties go to the earliest deadline, then the order received first.

```mermaid
flowchart TD
    ready{"Ready to work on?"}
    ready -- Yes --> today{"Deadline today?"}
    ready -- No --> hold{"On hold?"}

    today -- Yes --> p1["1. Due today"]
    today -- No --> passed{"Deadline passed?"}
    passed -- Yes --> p2["2. Overdue"]
    passed -- No --> p3["3. Coming up"]

    hold -- Yes --> p4["4. On hold"]
    hold -- "No, delivered or rejected" --> p5["5. Closed"]

    p1 & p2 & p3 & p4 & p5 --> tie{"Same deadline as another order in this group?"}
    tie -- No --> earliest["Earliest deadline first"]
    tie -- Yes --> received["Order received first"]
```

**Where it picks badly**

- It doesn't know how much work is left. An order due today that only needs handing over ranks above one due tomorrow that still needs every step. The second one may then be late.
- On a day with 10 orders due today, a very late order would not make the list.

**What I would ask her first**

- How long does each stage usually take?
- Is one very late order worse than several slightly late ones?
- Is the "needed by" date a promise or just a wish?

## 6. New Tools
### 6.1 What was new to me?

- **Prisma.** It lets TypeScript code work with a database without writing most of the SQL by hand.

### 6.2 How did I learn it?

- I had used SQLAlchemy in Python, so I already knew why a tool like this is useful.
- I learned Prisma by matching each part to what I knew: the schema file is like SQLAlchemy models, and Prisma Migrate is like Alembic.
- Then I learned by using it here: I started with a simple order table, and changed it with migrations as my ideas changed.
- The most useful part was transactions. An order change and its history entry are saved together, or not at all.

### 6.3 One thing that confused me

- **Migrations: how to change a table without losing the data already in it.**
- Changing the schema file was easy. But when I moved orders from the reference to a UUID, existing orders needed new IDs and their history had to stay linked to them.
- SQLite cannot change a table's primary key directly. The migration has to create a new table, copy the rows across and then replace the old one.
- What made it clear: a migration is just a SQL file, so it can be edited to copy the data too. There are tests that upgrade an old database and check that nothing is lost.

## 7. AI Usage
### 7.1 What did it do?

- **Codex** was the architect. It researched options, broke the work into tasks and reviewed the code.
- **Claude Code** was the engineer. It wrote the code, the tests and the UI.
- They worked together through shared notes on tasks, decisions and progress.
- **I** planned the project, researched design ideas, discussed options with the AI and made the final decisions.
- **I** also came up with the solutions where the brief was unclear, like hold types, duplicates and rejection.

### 7.2 What did I check?

- I used the app myself and sent back corrections until each screen worked the way I wanted.
- I questioned things that looked wrong, like the list showing 11 orders instead of 12.
- I asked for proof that the sample data comes from `orders.json` and is not hard-coded.
- I had a separate AI agent, which didn't know our decisions, look for edge cases and write tests for them.

### 7.3 One thing it got wrong/I changed

- The AI used the order reference as the order's ID in the database. Customers know the reference, so I changed the ID to a UUID.
- It also gave every history event its own UUID. I replaced that with a composite key: the order ID plus a sequence number (1, 2, 3...). An event only makes sense inside its order, and the number also shows the order of changes.

## 8. Future Prospects
### 8.1 What is unfinished?

- **User management:** there is no login. Staff type their name, and anyone with the link can open the staff pages.
- **Order scaling:** the list loads every order at once. This is fine for 40 orders, but not for thousands.
- **New orders:** they only come from `orders.json`. There is no order form.
- **Rejection:** staff cannot undo one made by mistake.
- **Customer reply:** customers can see what to fix, but cannot reply or upload a file in the app.

### 8.2 What would I do next?

- Add staff accounts and roles, and record the logged-in user in the history.
- Load orders page by page from the server, and move to PostgreSQL if many people use the app at once.
- Add an order form that checks for duplicates before saving.
- Let customers upload a corrected document.
- Let a manager undo a rejection.

### 8.3 Roughly how long did I spend?

- About 7 to 9 hours.
