# Personal Dashboard

A set of small, self-contained HTML apps that share a menu.

## Deploy your own copy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FRowanThistlebrooke%2FYTdashh1)

One click → Vercel signs you in, copies the repo to your GitHub, and deploys it. ~30 seconds to a live URL.

## How to use

Open any `.html` file directly in your browser — no build step, no install.

| File | What it is |
|---|---|
| [index.html](index.html) | Home: Needs You, top three, tasks, schedule, monthly goals, water and stack |
| [calendar.html](calendar.html) | Week and month calendar |
| [study.html](study.html), [study.js](study.js) | Exam countdowns, study tasks and updates from the LPC professor |
| [goals.html](goals.html) | Monthly goals by category |
| [notes.html](notes.html) | Notes and checklists |
| [vision.html](vision.html) | Vision Board (opened from the photo on Home) |
| [health.html](health.html) | Supplement / daily stack tracker |
| [po-water.html](po-water.html) | Water intake tracker |
| [gym.html](gym.html) | Progressive overload gym tracker |
| [fitplan.js](fitplan.js), [fitness.js](fitness.js) | Training plan at the top of Fitness, also shown on Calendar and Home |
| [food.html](food.html) | Calories and protein left today, recipes and meal prep |
| [finance.html](finance.html) | Finances |
| [theme.css](theme.css) | Shared colours, fonts and cards |
| [shell.js](shell.js) | Shared menu |
| [planner.js](planner.js) | Tasks, events, goals and notes data |
| [calendar-feed.js](calendar-feed.js), [api/calendar.js](api/calendar.js) | Shows events from an iPhone, Google or Outlook calendar link (read-only) |
| [auth.js](auth.js), [sync.js](sync.js) | Sign-in and sync between devices |
| [supabase-setup.sql](supabase-setup.sql) | Database setup: limits all data to one account |

Everything is saved in the browser. Signing in also syncs it between devices through Supabase.

## Building from scratch

[BUILD_DASHBOARD.md](BUILD_DASHBOARD.md) is the prompt used for the original home page, before the redesign.
