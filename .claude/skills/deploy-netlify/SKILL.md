---
name: deploy-netlify
description: Ships the latest coffee-jots code to the live site at coffee-jots.netlify.app. Use this skill whenever the user asks to deploy, ship, publish, push live, update the live app/site, or make Netlify match what's in the project — even if they phrase it casually ("make it live", "update the app", "get this on netlify", "why isn't the site updated"). Do NOT reach for a plain `git push` as the way to update the live site in this repo — read this skill first, it explains why that's a dead end here and what to do instead.
---

# Deploying coffee-jots to Netlify

## The one thing to know before doing anything else

**Updating the live site does not require GitHub.** `coffee-jots.netlify.app` gets
updated by running the Netlify CLI directly from this project folder — it builds
locally and uploads the result straight to Netlify. Pushing to GitHub is a
separate, optional thing (see the aside at the bottom) that has nothing to do
with whether the live site is current.

This matters because the obvious-seeming move — `git push origin main` — has
been a real dead end in this environment: GitHub no longer accepts a plain
password for git over HTTPS, and setting up a token with the exact right
repo/permission scopes is fiddly enough that it ate an entire session before.
Don't lead with it. Lead with Netlify directly.

## Routine update (do this almost every time)

If the project has already been linked to Netlify on this machine before —
check for a `.netlify/` folder in the project root — the whole job is one
command, run from the project root:

```bash
npx netlify-cli deploy --prod
```

That builds the app (via `npm run build`, per `netlify.toml`) and uploads
`dist/` straight to the live URL. No login, no linking, nothing else needed.
Watch the output for `Deploy is live!` and a `Production deploy is live` box
with the URL in it — that's success.

Then **verify it actually shipped** (see the Verification section below)
before telling the user it's done — a "Deploy is live!" message confirms the
upload succeeded, not that the bundle actually contains what you think it
does.

## First-time setup on a new machine (only if `.netlify/` doesn't exist yet)

Walk the user through this one command at a time. Assume they may not be
comfortable with a terminal — tell them exactly what to click, and reassure
them about the parts that look broken but aren't (see Gotchas below).

**1. Go to the project folder:**
```bash
cd ~/Projects/coffee-jots
```

**2. Log in to Netlify:**
```bash
npx netlify-cli login
```
This may ask to install `netlify-cli` temporarily — say yes (`y`). It then
opens a browser tab; the user clicks **Authorize** there. If it asks about
moving the auth token to the OS keychain, say yes — that's the more secure
option and means they won't be asked to log in again on this machine.

**Never suggest a global install** (`npm install -g netlify-cli`) — on a
typical Mac this fails with an `EACCES` permission error because global npm
installs often aren't writable by the current user. `npx netlify-cli ...`
sidesteps that entirely by running a temporary local copy instead, and is the
right way to invoke every command in this skill, not just this first one.

**3. Link the folder to the existing site:**
```bash
npx netlify-cli link
```
This is an arrow-key menu, not a typing prompt — tell the user to use the Up
and Down arrow keys to move the `❯` pointer, then press Enter. They should
pick **"Use current git remote origin"** (it detects this repo's GitHub URL
and matches it to the existing Netlify site). If that option isn't offered or
doesn't find anything, fall back to **"Search by full or partial project
name"** and search `coffee-jots`. Either way, the goal is linking to the
*existing* site — if it ever offers to create a new site, that's the wrong
branch, back out.

**4. Deploy:**
```bash
npx netlify-cli deploy --prod
```

## Known failure mode: "Unauthorized" / "session has expired"

`netlify link` or `netlify status` can fail right after a successful login
with something like:
```
JSONHTTPError: Unauthorized
```
or
```
Error: Your session has expired. Please try to re-authenticate by running
`netlify logout` and `netlify login`.
```
This isn't a sign anything is configured wrong — the CLI's own stored session
can just go stale. The fix is exactly what it suggests:
```bash
npx netlify-cli logout
npx netlify-cli login
```
Then retry whichever command failed (usually `link`). This fixed it
immediately the one time it came up — don't go looking for a deeper cause
before trying this first.

## Verification: prove the new code actually went out

"Deploy is live!" in the terminal means the upload succeeded, not that the
bundle you expected is what's actually being served (a stale CDN cache, a
build that silently used old source, etc. are all things this would miss).
Confirm it directly:

```
1. Fetch https://coffee-jots.netlify.app/ and find the hashed script tag,
   e.g. assets/index-XXXXXXXX.js, in the HTML.
2. Fetch that exact JS file with cache busting (fetch(url, {cache: 'no-store'})).
3. Search its text for something you know is only in the latest source —
   a label or string added in the most recent commits (e.g. a feature name,
   a recently-added UI string). If you know the previous bundle's hash,
   confirm this one is different too.
```
A browser tool's `javascript_tool` (or equivalent fetch-from-page capability)
is the natural way to do this — do it from a real browser context hitting
the live URL, not a dev server. Report back concretely: the bundle hash, and
which marker string you found or didn't find — not just "looks deployed."

Minified production builds can rename internal function/variable names, so if
you're checking for something to confirm a change shipped, prefer a
user-facing string (button text, a label) over an internal function name —
the former survives minification, the latter often doesn't and a miss there
doesn't mean the deploy failed.

## Gotchas worth saying out loud to the user

- **Terminal password and token prompts show nothing while you type or
  paste** — no dots, no asterisks, no cursor movement. That is normal, not a
  sign that pasting failed. Paste (or type) and press Enter; trust that it
  registered.
- **If the user has old `git push` commands sitting in this chat from a
  previous troubleshooting attempt, tell them not to click "Run" on them.**
  A stale Run click re-executes that old command in a fresh terminal tab,
  which looks like fresh progress but is actually the same dead end repeating.
  Always have them type into a Terminal window they opened themselves.
- If a command is clearly still running and waiting on input (e.g. sitting at
  a `Username for 'https://github.com':` prompt), have the user press
  `Ctrl+C` to cancel it before moving on to a different command.

## Aside: pushing to GitHub too

Getting the live site updated never requires this — skip it unless the user
specifically asks to also get the commits onto GitHub (e.g. they want the
repo itself in sync, not just the live app). If they do want it:

1. It needs a GitHub **fine-grained personal access token**
   (github.com/settings/personal-access-tokens/new), with:
   - **Repository access**: "Only select repositories" → this one repo
     specifically (must actually be selected from the dropdown, not just
     typed into the search box)
   - **Permissions → Repository permissions → Contents**: "Read and write"
     (this exact permission is what's missing when `git push` fails with a
     `403` / "Permission ... denied" — not an invalid token, a correctly-
     generated token with the wrong scope)
2. Once generated, one-off push without wrestling with git's interactive
   credential prompt (which has its own paste issues):
   ```bash
   git push https://<github-username>:<TOKEN>@github.com/<owner>/<repo>.git main
   ```
   Tell the user explicitly not to paste that exact line (with their real
   token in it) back into chat — only the output below it.
3. Treat any token that does end up visible in chat as compromised — have the
   user revoke it (same token settings page, Delete) and generate a fresh one
   rather than trying to keep using it.
