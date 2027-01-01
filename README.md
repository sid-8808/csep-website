# Chiripal Squash Excellence Programme: website design preview

A clickable, static design preview of the CSEP website. Open `index.html` in a browser; it needs no build step and no server.

## Pages

| File | Page |
|---|---|
| `index.html` | Home: hero, impact stats, upcoming competitions, the four pillars, Champions, news (pop-ups), Instagram, Centre of Excellence interest form, partners, contact form |
| `competitions.html` | Competition calendar, 2025–26 season stats, past results, event hub (Overview / Entries / Draws / Results) |
| `champions.html` | Champions squad with filters, athlete profiles (SRFI rankings, Oct 2026), apply-for-selection form |
| `clinics.html` | Clinic sign-up, High Performance Camp, clinic gallery |

## Status

- **Design preview only.** Forms show a confirmation but do not send or store anything.
- Text in `[BRACKETS]` is a placeholder still to be confirmed.
- SRFI rankings and Instagram posts are a snapshot from October 2026; the production build should pull them automatically.
- Partner logos are cropped from the impact report; replace them with official files before launch.
- Fonts load from Google Fonts (Barlow Condensed as a stand-in for Proxima Nova Extra Condensed, and DM Sans).

## Production build (next phase)

Next.js with a headless CMS, so the team can update competitions, results, news and athletes. Form submissions go to email or a CRM, and SRFI rankings and Instagram sync automatically.

## News page (`news.html`)

Squash news in short: CSEP, Indian and world squash, with filters at the top.
Stories live in `news-data.js`. A scheduled task refreshes it every morning at about 8am IST,
pushes to `main`, and Vercel redeploys the site.

- Add stories: `python3 tools/update_news.py new-items.json` (checks length, links, images; skips duplicates)
- Take a story down: `python3 tools/update_news.py --remove <id>` (the id is in `news-data.js`)
- House rules: one card per story, headline + summary of 60 words or fewer + a visual (CSEP photo or a stat infographic). Facts only, no opinions or hype; the helper rejects opinion words. Tapping the bottom of a card opens the original story.
  Only CSEP's own photos from `assets/` are used; other stories get a brand block.

### "From CSEP" cards
`promo-data.js` holds CSEP's own full-screen cards (Apply for selection, clinics, partnership,
Centre of Excellence). One appears after every 8th story. Only cards with `"approved": true` go live;
preview drafts at `news.html?preview=promos`. Each card links to a page that opens the right form:
`champions.html?open=apply`, `index.html?open=partner`, `index.html?open=coe`, `index.html?open=contact`.
