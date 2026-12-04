# Ball Battles

Two balls with weapons bounce around a box until one of them is out of HP. One fight a day, the same for everyone in the subreddit. When today's fight ends, the book opens on tomorrow's, and your ticket pays out when you watch that fight.

Built for Reddit's Devvit Game of the Day hackathon. It runs as a Devvit Web app (interactive post + server + Redis), and there's also a standalone build that runs entirely in the browser for testing.

## How a day works

- At 00:00 UTC the app posts that day's fight and pins it. The matchup comes from the date.
- The daily matchup is selected from deterministic weapon pairs that demonstrate a reliable knockout rate within 50 seconds at base stats. The server then simulates up to 2,000 seeded tries in batches of 500, keeps knockouts that finish inside the hard 50-second cap, and selects the most exciting one. The per-install secret still determines the candidate seeds and winner; pair qualification does not expose the daily outcome.
