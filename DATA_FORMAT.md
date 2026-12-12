# Public data file format (`rankings.json`)

The Windows app publishes one JSON file to the GitHub repo (default path
`data/rankings.json`). The website and the Android app only **read** this file;
they never need to compute Elo themselves.

Public URL patterns once the repo is public:

- Raw file: `https://raw.githubusercontent.com/<owner>/<repo>/<branch>/data/rankings.json`
- From GitHub Pages in the same repo: `./data/rankings.json` (relative fetch)

Encoding is UTF-8. Dates are `YYYY-MM-DD`. Timestamps are ISO 8601 UTC (`2026-12-10T08:30:00Z`).
Ratings are rounded to 1 decimal place; rating changes to 2 decimal places.

## Versioning

| Field | Meaning |
|---|---|
| `schema` | Always `"arkansas-beyblade-ranking"`. Readers should check it. |
| `schema_version` | Integer, currently **1**. |

Rules:

- **Adding** a new field is *not* a breaking change and does not bump the version. Readers must ignore unknown fields.
- **Removing, renaming or changing the meaning/type** of a field bumps `schema_version`.
- Readers should refuse (or show "please update the app") when `schema_version` is higher than the highest version they understand.

## Top level

```jsonc
{
  "schema": "arkansas-beyblade-ranking",
  "schema_version": 1,
  "generated_at": "2026-12-10T08:30:00Z",
  "generator": "ArkansasBeyRank Windows 1.0.0",
  "league": { "name": "Arkansas State Beyblade Ranking" },
  "current_season_id": "2026",        // season to show by default (may be null)
  "elo_config": { ... },              // the rules used, see below
  "players": [ Player, ... ],         // everyone who appears in any season
  "seasons": [ Season, ... ]          // newest season is not guaranteed first; sort by start_date
}
```

### Player

```jsonc
{ "id": "alice", "name": "Alice", "aliases": ["alice_bey", "Alice S"] }
```

`id` is stable across seasons and renames. Always link to players by `id`, display `name`.
`aliases` are other names the person has entered tournaments under.

### Season

```jsonc
{
  "id": "2026",
  "name": "2026 Season",
  "start_date": "2026-01-01",
  "end_date": "2026-12-31",
  "standings": [ Standing, ... ],   // sorted by rank (points, then the tiebreakers below)
  "events":    [ Event, ... ]       // sorted oldest first
}
```

Every season is a full reset: all players start at `elo_config.initial_rating`.

### Standing (a player's line in a season)

```jsonc
{
  "rank": 1,                   // ranking position = by placement points
  "player_id": "alice",
  "points": 245.0,             // season placement points (the ranking score)
  "swiss_wins": 14,            // 1st tiebreaker
  "tiebreak": null,            // "H2H 2-1" / "Elo" when tied on points and Swiss wins
  "rating": 612.4,             // Elo
  "elo_rank": 3,               // position if sorted by Elo
  "peak_rating": 630.0,
  "matches": 14, "wins": 11, "losses": 3,
  "games_won": 23, "games_lost": 9,
  "sweeps": 8,                 // matches won 2-0
  "events": 4,                 // events attended this season
  "best_finish": 1,            // best placement this season (null if unknown)
  "history": [                 // one entry per event attended, oldest first
    { "event_id": "ev-1a2b3c4d5e", "date": "2026-03-01", "placement": 2, "points": 90.0, "counts_for_points": true, "swiss_wins": 4,
      "rating_before": 500.0, "rating_after": 534.2 }
  ]
}
```

`history` is enough to draw a rating-over-time chart.

### Event

```jsonc
{
  "id": "ev-1a2b3c4d5e",
  "name": "AR Bey Weekly #4",
  "date": "2026-05-01",
  "num_players": 18,
  "source": { "type": "challonge", "id": "13579246", "url": "https://challonge.com/abc123",
              "tournament_type": "double elimination" },
  "points_tier": "Average", "points_tier_first": 225.0,
  "points_multiplier": 1.12, "points_top_avg_rating": 560.0,
  "multiplier": 1.31,          // Elo K multiplier applied at this event
  "size_factor": 1.25,
  "strength_factor": 1.05,
  "placements": [ { "player_id": "alice", "placement": 1, "points": 125.0 }, ... ],
  "matches": [
    {
      "round": 1,                       // Challonge round (negative = losers bracket)
      "player1_id": "alice", "player2_id": "bob",
      "player1_games": 2, "player2_games": 1,   // null if no score was reported
      "winner_id": "alice",
      "counted": true,                  // false = did not affect Elo (forfeit, unscored + skip policy)
      "player1_change": 9.87, "player2_change": -9.87
    }
  ]
}
```

Matches are listed in the order they were processed for Elo.

### elo_config

```jsonc
{
  "initial_rating": 500,
  "rating_floor": 100,
  "k_provisional": 40, "provisional_matches": 10, "k_established": 32,
  "close_win_score": 0.75, "close_loss_score": 0.25,
  "min_winner_gain": 2,
  "size_brackets": [[64, 1.75], [32, 1.5], [16, 1.25], [8, 1.0], [0, 1.0]],
  "strength_top_n": 8, "strength_divisor": 1000, "strength_min": 0.8, "strength_max": 1.3,
  "multiplier_cap": 2.0,
  "unscored_match_policy": "2-0",
  "points_tiers": [["Minimum", 3], ["Small", 8], ["Average", 17], ["Above Average", 25], ["Large", 33],
                   ["X Large", 41], ["XXL", 71], ["Holy Moly", 101], ["Holy Shit", 151]],
  "points_min_tier_first": 100, "points_tier_ratio": 1.25,
  "points_curve": [[1, 1.0], [2, 0.9], [4, 0.7], [8, 0.55], [16, 0.4], [32, 0.28], [64, 0.18], [100000, 0.1]],
  "points_elo_top_n": 8, "points_elo_divisor": 500, "points_elo_min": 0.8, "points_elo_max": 1.5,
  "points_best_n": 12
}
```

Included so the site can show an "How the rankings work" page that matches what was actually used.

## Placement points (the ranking)

The Rankings order is by **season placement points**. For each event:

1. **Size tier** by number of players. Each tier's 1st place is worth 1.25x the tier below:

   | Tier | Players | 1st place base |
   |---|---|---|
   | Minimum | 3-7 | 100.0 |
   | Small | 8-16 | 125.0 |
   | Average | 17-24 | 156.2 |
   | Above Average | 25-32 | 195.3 |
   | Large | 33-40 | 244.1 |
   | X Large | 41-70 | 305.2 |
   | XXL | 71-100 | 381.5 |
   | Holy Moly | 101-150 | 476.8 |
   | Holy Shit | 151+ | 596.0 |

2. **Placement share** of that base: 1st 100%, 2nd 90%, 3rd 80% (= 1/1.25, so winning a tier equals
   3rd place one tier up), 4th 70%, 5th-8th 55%, 9th-16th 40%, 17th-32nd 28%, 33rd-64th 18%, lower 10%.
3. **Elo multiplier** = `1 + (average pre-event Elo of the 8 highest-rated attendees - starting Elo) / 500`,
   clamped to 0.8-1.5. The Minimum tier always uses 1.0.

`points = base x share x Elo multiplier`, rounded to 0.1. A player's season points = sum of their **best 12** event
results (`points_best_n`; 0 = all). Every event is still listed; `history[].counts_for_points` says which count.

**Tiebreakers** (players with equal points), in order:

1. `swiss_wins`: Swiss wins in the same best-12 events (all wins in a Swiss tournament, or group-stage wins
   in a two-stage tournament; elimination-only events add 0).
2. Head-to-head win % among the players still tied, combined against all of them (no games = 50%).
3. Elo.

Each standing has `swiss_wins` and `tiebreak` (`"H2H 2-1"`, `"Elo"`, or null when not tied). Each event in the file carries `points_tier`, `points_tier_first`, `points_multiplier` and
`points_top_avg_rating`, and each placement carries its `points`.

Elo is still computed and published for every player as a skill rating.

## Elo rules (v1)

Everyone starts each season at `initial_rating` (500).

1. Events are processed in date order; matches inside an event in the order they were played.
2. `expected = 1 / (1 + 10^((opp - you) / 400))`.
3. Match score: 2-0 gives winner 1.0, loser 0.0. 2-1 gives winner `close_win_score` (0.75), loser `close_loss_score` (0.25).
4. `K` = `k_provisional` for a player's first `provisional_matches` matches of the season, then `k_established`.
5. `K_eff = K * event multiplier`, where multiplier = size factor * strength factor, capped at `multiplier_cap`.
   - Size factor: 8-15 players 1.0, 16-31 1.25, 32-63 1.5, 64+ 1.75 (under 8: 1.0).
   - Strength factor = `1 + (average pre-event rating of the top 8 finishers - initial_rating) / 1000`, clamped to 0.8-1.3.
6. `change = K_eff * (score - expected)`. The match winner always gains at least `min_winner_gain` (+2).
   Nobody drops below `rating_floor` (100).
   This makes the system intentionally non-zero-sum.
7. Consequences: a 0-2 loss always loses rating; a 1-2 loss gains a little only against someone roughly 190+ points higher.
