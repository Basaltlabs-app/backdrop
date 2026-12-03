<!-- One Mote, one theme entry, or your makers file per pull request is easiest to review. -->

What this adds:

- [ ] A Mote: `motes/<your login>/<name>.mote`, checked with `node scripts/validate-mote.mjs`
- [ ] A theme: `themes/<your login>/<theme-id>.json`, pointing at a public repo and a full commit id
- [ ] A line about me: `makers/<your login>.json`

For a theme ([Creating a theme](https://github.com/Basaltlabs-app/backdrop/blob/main/docs/creating-a-theme.md)):

- [ ] The repo is public and the commit is on a branch or tag of it.
- [ ] `preview.png` (16:10, at most 1 MB) is at the root of the repo at that commit and shows the theme as it looks.
- [ ] The theme id is the same in the file name, `command`, the `name` in `plugin.json` and the `command.run` matcher.
- [ ] `claude plugin validate` and `node scripts/check-themes.mjs --dir <your theme>` pass.
- [ ] For an update: `version` in `plugin.json` is bumped.

What it looks like, in a line:

- [ ] It is my own work, or I have the right to share it.

This pull request is public on GitHub. CI checks the rules, then a person looks at the result. Merged means published.
