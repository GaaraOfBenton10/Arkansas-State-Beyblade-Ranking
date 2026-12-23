# Arkansas State Beyblade Ranking

Public rankings website for Arkansas State Beyblade tournaments.

**Live site:** https://gaaraofbenton10.github.io/Arkansas-State-Beyblade-Ranking/

The site is plain HTML and JavaScript. It reads one file, `data/rankings.json`,
which the **ArkansasBeyRank** Windows app creates. There is nothing to build or install.

## Updating the rankings

### Option A: one click from the app (recommended)

Set this up once:

1. Make a GitHub token: open https://github.com/settings/personal-access-tokens/new
   - Token name: `ArkansasBeyRank`
   - Expiration: pick the longest you're comfortable with (you'll repeat these steps when it expires)
   - Repository access: **Only select repositories** > `Arkansas-State-Beyblade-Ranking`
   - Permissions > Repository permissions > **Contents: Read and write**
   - Click **Generate token** and copy it.
2. In the app, open the **Settings** tab and fill in:
   - Token: the token you just copied
   - Owner: `GaaraOfBenton10`
   - Repository: `Arkansas-State-Beyblade-Ranking`
   - Branch: `main`
   - File path: `data/rankings.json`
3. Click **Test GitHub access**, then **Save settings**.

After that, every update is:

1. Import your tournaments in the app as usual.
2. Click **Push to GitHub**.
3. Wait about a minute and refresh the website.

### Option B: upload the file by hand

1. In the app, click **Export JSON...** and save the file as `rankings.json`.
2. Open https://github.com/GaaraOfBenton10/Arkansas-State-Beyblade-Ranking/tree/main/data
3. Click **Add file** > **Upload files**, drag in `rankings.json`, and click **Commit changes**.
   (It replaces the old file.)
4. Wait about a minute and refresh the website.

## Pages on the site

- **Rankings**: rank, player, placement points, events played. Search by name or alias.
- **Player page**: rank, placement points, Swiss wins, tiebreak, Elo, peak Elo, match and game record, all-time wins, losses and win % against every opponent,
  sweeps, every tournament (marking which of the best 12 count), Elo chart, and every match (collapsed).
- **RVBA Clubs**: club rankings (rank, tier, points, members) and free agents. Each club has a page with
  its members, points per event and every member result. A second tab explains club points, tiers and tiebreakers.
  Clubs appear once the app (1.11.1 or newer) pushes the rankings.
- **Events**: every tournament in the season, with placements, points and matches.
- **How it works**: the points and tiebreak rules, built from the settings in the data file.

Older seasons appear in a season picker when the file has more than one.

Until the first real `data/rankings.json` is published, the site says "coming soon".
Add `?sample` to the address to preview it with made-up players (`data/sample.json`).

## Android app

The `android/` folder holds the **Beyblade Ranks** app for Android 8 and newer. It shows this same website,
saved on the phone so it also works without internet. Each time it opens, and when you tap **Refresh**, it downloads
the newest `main` branch from GitHub. New rankings and website changes both show up in the app without a new version.

- Build: `KEYSTORE=... KEYSTORE_PASS=... android/build.sh` (the script lists what it needs).
- Test: `gradle -p android/test test`, after a build.
- Raise `VERSION_NAME` and `VERSION_CODE` in `android/build.sh` for every release, and always sign with the same key.
  Never commit the key: this repository is public.
- Release: replace `downloads/BeybladeRanks.apk` with the new APK, keeping that file name.

## Files

- `index.html`, `assets/app.js`, `assets/style.css`: the website
- `data/rankings.json`: the published rankings (written by the app)
- `data/sample.json`: made-up example data for previews
- `android/`: the Android app
- `DATA_FORMAT.md`: the JSON format the app publishes

## Editing the site files

Browsers keep `assets/app.js` and `assets/style.css` for a few minutes. When you change either one,
bump the `?v=...` number after them in `index.html` so visitors get the new version right away.

## Android app download

The website's **Get the app** page links to `downloads/BeybladeRanks.apk`. To publish a new app version,
replace that file with the new APK under the same name (on GitHub: open the `downloads` folder,
**Add file** > **Upload files**, drop in the new APK renamed to `BeybladeRanks.apk`, **Commit changes**).
The link never changes. The page is hidden inside the Android app itself.
