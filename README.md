# Papertrail

- Submitted by: `SANKALP BANSAL`
- Video Link:
- Live Project Link:

## 1. How do I run the app?

**Troubleshooting.** If setup or the tests stop with a blank "Schema engine error", check whether your shell sets `RUST_LOG=warn`. Prisma can then fail to create a new SQLite file. Clear it for that shell (`Remove-Item Env:RUST_LOG` in PowerShell, `unset RUST_LOG` in Bash) and run the command again.

## 2. Features

## 3. My Choices

**Order identity.** Customers use their order reference and email. Each order has a UUIDv4 that links it to its history. Keep sample references fixed because the seed restores missing references. History events are numbered separately for each order, starting at 1. A lastEventSequence counter on the order tracks the numbering. It is separate from the version, which only detects two people changing the same order at once. A change and its event are saved together, so a failed change never uses up a number.

## 4. Tech Stack

## 5. Part 2 Explanation

## 6. New Tools
### 6.1 What was new to me?
### 6.2 How did I learn it?
### 6.3 One thing that confused me

## 7. AI Usage
### 7.1 What did it do?
### 7.2 What did I check?
### 7.3 One thing it got wrong/I changed

## 8. Future Prospects
### 8.1 What is unfinished?
### 8.2 What would I do next?
### 8.3 Roughly how long did I spend?
