# Zero to Three

Software jobs in India that ask for three years of experience or less.

![The list, with a ruler on which you set your years](docs/screenshot.png)

On most job sites, “0–3 years” is a filter that somebody filled in by hand, or did not. This list reads the postings themselves. Each job shows the sentence that says how many years the company wants, so you can check it at a glance.

On 1 January 2027 it read 987 software openings in India at 156 companies. 151 asked for three years or less, and 38 did not say.

## What you can do with it

- Move the red mark to your own years. Every job below is drawn to the same scale.
- Pick the skills you work with and put the best matches first.
- Press “I applied” to keep a job with its date and stage, even after the posting is gone. You can download these as a spreadsheet.
- Look under “New” for what was added since your last visit.

Everything you mark stays in your browser. There are no accounts.

## Run it

Needs Node 22.15 or newer. There is nothing to install.

```
npm start
```

This reads the career pages, which takes about half a minute, and shows the list at http://localhost:4303.

## How it works

1. `src/boards.ts` reads the public, documented job boards behind the career pages: Greenhouse, Lever, Ashby and SmartRecruiters. None of them needs a key.
2. `src/understand.ts` finds the years. It skips numbers about something else (“founded 12 years ago”, “4 years vesting”), takes the total and not the part (“10+ years, including 5+ in DevOps”), and ignores what is only nice to have.
3. `src/collect.ts` keeps the jobs that fit and remembers when each was first seen. It also writes an RSS feed and a short post about what is new.
4. `.github/workflows/publish.yml` does this every morning and publishes the page with GitHub Pages.

If a board does not answer, its jobs of the day before stay. If a third of the boards do not answer, nothing is published.

## What it gets wrong

- It is a set of rules, not a person. On 1 January 2027, 170 postings that had not been used to write the rules were compared with their text. Of 100 that the list showed, 99 had the right number of years. Of 70 left out for asking too much, 69 were left out rightly. The two mistakes are fixed and have tests, but others will turn up.
- It only knows companies that use one of the four boards. Large employers with their own systems are missing.
- Roles for staff, leads, managers and architects are left out, whatever number the text names.
- A job that names no number is listed as “Does not say”, unless its title is a senior one.
- Postings that have been up for more than three years are left out.

## Add companies

Write names into a file, separated by spaces or lines, as they appear in the address of a career page:

```
npm run discover names.txt
```

It tries each name on the four boards and adds those that hire in India to `data/companies.json`.

## Publish your own

Push the repository to GitHub, then choose “GitHub Actions” under Settings → Pages. GitHub stops scheduled runs in a repository without changes for 60 days, and sends a mail first.

`npm test` runs the tests. `npm install && npm run test:browser` uses the page in Chrome.

MIT licence.
