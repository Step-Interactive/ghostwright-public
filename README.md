# Ghostwright public documents

[Ghostwright](https://step-interactive.github.io/ghostwright-public/) serves desktop update metadata, Markdown for the app, and HTML for readers. GitHub Pages publishes the root of `main` over HTTPS. The committed files are the deployment. The `.nojekyll` file keeps Markdown available as written.

## Desktop integration

Resolve every feed path against the **feed URL**, including the `/ghostwright-public/` prefix. Fetch over HTTPS and decode as UTF-8. The app can render Markdown without loading the website or running scripts.

- [legal.json](https://step-interactive.github.io/ghostwright-public/legal.json) has independent `privacy`, `terms` and `notices` entries. Each has a `lastUpdated` revision date (YYYY-MM-DD), a dated `markdown` path for in-app display and a dated `page` for the browser. Compare both the date and the Markdown path with the last revision shown for that document. A later revision on the same day changes the path while keeping the date. Fetch and display the matching Markdown before recording the new date and path. Resolve links between documents against the Markdown URL so they stay within that revision.
- [releases.json](https://step-interactive.github.io/ghostwright-public/releases.json) is an empty object until a build is confirmed. A missing channel or platform means no update. When present, `beta.windows` and/or `beta.macos` give exact SemVer versions. Compare only the installed platform using prerelease-aware ordering. For a newer version, display `beta.markdown` and offer `beta.releaseNotes` as the browser link.
- On an offline request, invalid response or missing document, keep the last good copy and retry later. Treat the content as data. Disable raw HTML and automatic external resources in the app. Restrict automatic fetches to this Pages project. Open external links only on user action.

The current Markdown URLs are [PRIVACY.md](PRIVACY.md), [TERMS.md](TERMS.md) and [LEGAL.md](LEGAL.md). Their web pages are [Privacy Policy](https://step-interactive.github.io/ghostwright-public/privacy.html), [Terms of Service](https://step-interactive.github.io/ghostwright-public/terms.html) and [Legal Notices](https://step-interactive.github.io/ghostwright-public/legal.html).

## Revise a document

1. Copy the three Markdown files from the latest snapshot into a new directory. Use `legal/YYYY-MM-DD/` for the first publication of a UTC day, then append consecutive two-digit suffixes for further revisions that day (`legal/YYYY-MM-DD-02/`, `legal/YYYY-MM-DD-03/` and so on). Keep the filenames and case so each snapshot's relative links remain valid.
2. Replace only the changed documents with approved text. Keep the title and date format from the original files. The date on line three must match the calendar date of the new directory for changed files. Leave unchanged files identical.
3. Build and check below. The build creates root copies, dated and current HTML, the [archive](https://step-interactive.github.io/ghostwright-public/legal/) and the feed. Unchanged documents retain their previous feed entries. Keep all earlier snapshots intact.

## Publish a beta

1. Verify the signed installer, exact version and supported platforms. Confirm an invited tester can download it through Polar before announcing it.
2. Add `release-notes/<version>.md` with the changes. Start sections at heading level two. Keep older notes.
3. Set `releases.json` to an object with one `beta` object. Add only the verified `windows` and/or `macos` version fields, plus `markdown` set to `release-notes/<version>.md` and `releaseNotes` set to `release-notes/<version>.html`. Both platforms must share one version and notes. Coordinate a new client format before publishing divergent builds.
4. Build and publish the notes and feed together. Keep installers, access links, credentials, personal data and manuscripts out of this repository.

## Build and verify

Use Node.js 24 with the two development dependencies listed in `package.json` available to Node. The following commands run locally without fetching dependencies.

```sh
node tools/build.cjs
node tools/build.cjs --check
node --test tools/build.test.cjs
git diff --check
git status --short
```

Edit `tools/home.html`, `tools/layout.html`, `assets/site.css` or `help.md` for site changes. Review generated files and links under the project path at mobile and desktop widths. Commit sources and outputs together, then push to `main`. Check the Pages deployment for that commit. Verify both feed URLs return JSON over HTTPS, and compare each linked Markdown response with the approved file. Verify the release versions against Polar.

Gentium Book Plus is bundled under the [SIL Open Font License](assets/GentiumBookPlus-OFL.txt).
