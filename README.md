# Switch Ports • 0.3.0

Scheduled release metadata for the Switch Ports Android prototype. No games, binaries or cover files are served. Node.js 24+, no installed packages required.

## Operation

- The main branch workflow runs at 00:17, 06:17, 12:17 and 18:17 UTC and accepts manual runs. GitHub may delay scheduled jobs.
- Run `node --test test.cjs` and `node sync.cjs` locally. The latter queries public APIs and may hit anonymous quotas. For repeat runs, copy the last valid releases.json into previous.json. Never commit credentials.
- Enable Pages with GitHub Actions as source. Run Switch Ports from Actions. The Pages URL plus /releases.json is the read-only endpoint. Only public/ is deployed.
- To restore, dispatch the workflow with a full commit ID from snapshots. It must belong to that branch and pass validation. The next regular scan resumes updates. A failed deployment can leave snapshots ahead of Pages, so check the deployed timestamp and Actions result.

## Contract

Schema 1. updatedAt is UTC. entries contains overrides keyed by catalog ID. Merge only with the matching reviewed baseline. status covers each monitored ID, including repo, selected version, change and health. Hide downloads marked removed. Unknown health means unverified, not confirmed removal. Monitor-only records have no automatic selection. report summarizes source checks, not on-device compatibility.

Only the reviewed project, version progression, exact package names, Switch platform markers and nonempty binary HTTP responses qualify. Ambiguous releases require manual review. These checks do not test execution on hardware. Source failures keep the previous selection. More than one third failed sources stops publication. Files from untrusted releases are never executed.

The baseline is exported from the adjacent Portoteca project via node export-backend.cjs. Review changes before committing. If the baseline overtakes an override, explicitly migrate the snapshot before publishing. The Android 0.2.1 build does not yet consume this endpoint.

## Remote catalog for Android 0.4.2

Edit editorial.json by catalog ID. Send only changed English fields for bundled entries. Title, author, origin, genre, description, original (file requirements), computer, extra, steps, requiresOriginal, added (YYYY-MM-DD), featured and cover are supported. Removing an override restores the local field on the next launch. Use an image from the project repository on raw.githubusercontent.com pinned to a full commit SHA with permission to display it. Artwork stays at the author's URL.

New single-file GitHub ports also need source with repo (owner/name), version (numeric release tag), asset (exact filename), and all mandatory fields in catalog-schema.js. Do not duplicate them in sources.json. Review rights, source and guide before publishing. The first scan requires explicit Switch 1 release evidence and a reachable binary. Keep IDs stable. Existing release overrides remain in snapshot history. Run node --test test.cjs before dispatching the workflow. No automated hardware testing is performed.
