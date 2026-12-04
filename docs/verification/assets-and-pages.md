# Assets and pages to make before submitting

| Item | Why | State | Notes |
| --- | --- | --- | --- |
| Icon inside the plugin, named in `plugin.json` `icon` | Manifest reference: directory listing field | Done on `directory-prep` | `plugins/backdrops/icon.png`, 512 x 512 PNG, RGB, `"icon": "./icon.png"`. No published size or format spec for plugin icons; square PNG, 512 px, is a safe guess. Consider a version that reads at small sizes (the wordmark's B and lime cursor, like `favicon.png` on the site). |
| Privacy policy page (https) | `privacyPolicyUrl`; Policy 3.A; Data handling step | Copy written, not live | https://backdrop.dev/privacy. Copy in `site-pages.md`. Needs the site deploy. |
| Support page (https) | `supportUrl`; Policy 3.B | Copy written, not live | https://backdrop.dev/support. Copy in `site-pages.md`. Needs the site deploy. |
| Security contact | Directory Terms: "a mechanism for receiving reports of security vulnerabilities" | Done on `directory-prep` | `SECURITY.md` at the repo root: admin@backdrop.dev, reply within five working days (director to confirm that promise). |
| Docs page (https) | `documentationUrl`; Policy 3.C | Copy written, not live | https://backdrop.dev/docs. Copy in `site-pages.md`; the plugin README covers the same. |
| Terms of service page (https) | `termsOfServiceUrl` | Optional | The MIT licence covers use of the code. A terms page only if the director wants one for the site. |
| Working homepage | `homepage` shown on the listing | Missing | https://backdrop.dev returns 404: nothing deployed. Deploying costs money and needs the director's go. |
| Domain proof for backdrop.dev | Organization Verified request | Missing | Likely a DNS TXT record from claude.ai identity settings, added in Cloudflare. Method not documented for the directory; check in the portal. |
| Contact mailbox that works | Compliance step contact | Have | admin@backdrop.dev on Proton. Send a test mail first. |
| Three use cases | Policy 3.E | Drafted | `portal-answers.md`. |
| Screenshots | Not asked for plugins | Not needed | Screenshot specs exist only for MCP Apps (PNG, 1000 px wide or more, 3 to 5). The README previews already show each theme. |
| Repo files at root: `PRIVACY.md`, `SUPPORT.md` | Fallback if the site is not deployed in time | Not made | The director chose backdrop.dev pages. |
