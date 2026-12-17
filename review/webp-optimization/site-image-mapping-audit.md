# PH – Amaken | Site Image Mapping Audit

Branch: `webp-media-optimization`
Audit scope: image folders and current public page mapping only.
No public page, gallery, original image, or production setting was changed by this audit.

## Existing page mapping found in `public/assets/js/app.js`

The current Ibrahim Matar session registry contains these image-folder rules:
- `flamingo` -> `public/images/sessions/flamingo/` (45 numbered gallery images; session hero uses `01.webp`)
- `rehana` -> `public/images/sessions/rehana/` (36 numbered gallery images; hero uses `11.webp`)
- `wazir` -> `public/images/sessions/villa-wazir/` (51 numbered gallery images; hero uses `01.webp`)
- Other existing sessions use their session ID as the folder and currently expect numbered `.webp` files.
- The place profile helper `placeCover()` expects `/images/sessions/<folder>/01.webp`.
- The current gallery renderer constructs numbered filenames (`01.webp`, `02.webp`, etc.) from a hard-coded photo count.

## Newly imported image folders: confirmed inventory

| Folder | Original image count | WebP files created by optimization | Existing page mapping |
|---|---:|---:|---|
| `locations/flamingo` | 51 | 51 | Not referenced by current page gallery helper |
| `sessions/moshir-tantawy` | 32 | 32 | Session record exists but is deliberately excluded from local gallery |
| `sessions/loaloa-hotel` | 7 | 7 | No matching session record found in current registry |
| `sessions/al-azhar-park` | 12 | 6 | No matching session record found in current registry; 6 originals correctly retained because WebP was larger |

## Important mapping gaps / safeguards

1. `flamingo` already exists as a 45-image session gallery under `sessions/flamingo`. The separate 51-image `locations/flamingo` import must not overwrite or be silently merged into that existing session. Confirm whether it is a separate location gallery or a separate source set first.
2. `mosheer` is present in the session registry but `hasLocalGallery()` explicitly excludes it. The newly imported 32 files are in `sessions/moshir-tantawy`, but there is no verified current gallery mapping for them.
3. `loaloa-hotel` and `al-azhar-park` are not currently registered as public sessions in the inspected session array. Their folders alone do not create public pages.
4. The current gallery renderer expects sequential numbered WebP names. The imported folders use original camera filenames plus matching WebP names. A new manifest-driven gallery or explicit file list is required; do not generate numbered paths that do not exist.
5. The place directory currently has no record for Loaloa Hotel or Al-Azhar Park in the inspected static registry. Do not invent addresses, coordinates, photographer attribution, booking numbers, or publish status.
6. Existing Rehana, Ibrahim Matar and other gallery files remain unchanged. The separate `hero-image-review` change is inherited in this branch; it has not been merged or published.

## Safe next steps

- Confirm ownership/attribution and publication status for each imported set.
- Add explicit image manifests for the confirmed new galleries, using the exact filenames already present.
- Add place/session records only when names, relationships, address/map data, photographer, and contact details are verified.
- Keep the existing galleries intact and use a separate review branch/PR for page changes.
- Run a build and test each new page on mobile before any merge or Cloudflare deployment.

## Current release status

- Conversion workflow completed successfully in the previous step.
- This audit itself does not change public site code or image references.
- No merge to `main`; no Cloudflare deployment; no live-site test performed.
