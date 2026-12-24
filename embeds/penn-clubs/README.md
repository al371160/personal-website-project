# Penn Clubs embed

The real Penn Clubs admin UI, running on placeholder data, for the Penn Labs case study.

It shows `admin-ui/8b-question-builder`, which contains the rest of the admin UI stack.

To rebuild after the Penn Clubs code changes, check out the branch to show (with its
`node_modules` installed) and run:

```bash
node embeds/penn-clubs/build.mjs ../penn-clubs-master/frontend
```

To build a branch without checking it out, export it and borrow the installed packages:

```bash
mkdir -p /tmp/clubs && git -C ../penn-clubs-master archive admin-ui/8b-question-builder frontend | tar -x -C /tmp/clubs
ln -s "$(cd ../penn-clubs-master && pwd)/frontend/node_modules" /tmp/clubs/frontend/node_modules
node embeds/penn-clubs/build.mjs /tmp/clubs/frontend
```

The output in `public/embeds/penn-clubs` is committed, so the site itself doesn't need
Penn Clubs. Add `?tab=member`, `?tab=events` and so on to open another tab.

- `data.ts`: the placeholder club, members, events and applications
- `shims/api.ts`: an in-memory API; edits last until reload
- `shims/applications.ts`: the part of it behind the question builder, following the
  server's rules. Google Forms import adds a sample form, and Sheets export is off
- `shims/`: also replaces the Next.js router and turns off analytics and Sentry
- The `*-before.webp` files in the output are the old pages rendered from `master` as of
  December 2026, and the `*-poster.webp` files are the redesign, shown
  against them in the Penn Labs before/after sliders. The build
  leaves them alone, so recapture the posters if the first screen changes.
