# Backdrop registry

Themes and Motes for [Backdrop](https://backdrop.dev), shared by the people who made them.

- `motes/<handle>/<slug>.mote`: a Mote, a small pixel companion. Pictures only. See `spec/mote-format.md`.
- `themes/<handle>/<theme-id>.json`: a pointer to a theme in its maker's own repo, pinned to one commit.
- `makers/<handle>.json`: optional, a line about you and your site.
- `plugins/backdrop/`: Backdrop's own theme plugin, installed from this repo by a relative path. Maintainers only.
- `index.json` and `.claude-plugin/marketplace.json`: written by a bot after each merge. Do not edit them.

`<handle>` is your GitHub login. A pull request may only change files under its author's handle.

## Install themes

```
/plugin marketplace add Basaltlabs-app/backdrop
/plugin install <theme-id>@backdrop
```

Then run `/<theme-id>` in Claude Code to turn the theme on.

Backdrop's own themes come as one plugin that lives in this repo, `plugins/backdrop/`:

```
/plugin install backdrop@backdrop
/backdrop koi
```

`/backdrop list` names its themes; see `plugins/backdrop/README.md`.

## Publish

Open a pull request that adds your file. A check runs on it, then a person looks at it. Merged means published.
[CONTRIBUTING.md](CONTRIBUTING.md) has the rules for every pull request.

To make a theme, start from the [theme template](https://github.com/Basaltlabs-app/backdrop-theme-template) and
follow [Creating a theme](docs/creating-a-theme.md): how a theme is built, the rules, previewing, checking and
opening the pull request.

Themes run with your permissions in Claude Code. The rules for themes are checked in review: a scan for anything
beyond drawing, and a person who looks at the result. Read a theme's code if you want to be sure.

## Check a file yourself

```
node scripts/validate-mote.mjs my.mote
node scripts/check-themes.mjs --dir path/to/your-theme
```

The theme check needs git and the Claude Code CLI. Needs Node 22 or later. No install step: the scripts use Node's built-ins only. `npm test` runs the tests.
