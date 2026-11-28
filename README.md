# Peptide Tracker

- Site: https://pepsjay.github.io/
- Add / manage entries: https://pepsjay.github.io/admin.html

Each entry gets its own page and a short QR link like `https://pepsjay.github.io/?k3x9`.
Public batch metadata lives in `data/peptides.json`; vial and ordinary photographs live in `images/`. Testing report URLs and files are now stored in Supabase in a member-restricted table and a private Storage bucket. The admin form requires member sign-in and a GitHub administrator token to manage reports.

## Connecting the form (once per device)
1. Make a fine-grained token: GitHub Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token.
   - Repository access: Only select repositories > `pepsjay.github.io`
   - Repository permissions > Contents: Read and write
2. Open the admin page, expand Connection settings, paste the token, tap Test connection, then Save settings.

## Vial labels
Print the vial label about 12–15 mm wide on the flattest part of a 3 ml vial. The 4-character code under the QR can also be typed into the site's search box.

The master inventory is publicly reachable by direct URL but requests search-engine exclusion. Historical commits and old deployment snapshots may still contain previously published reports. Do not commit confidential documents to this repository.

Seller website and contact details are stored in a separate member-restricted Supabase table. They are no longer included in the public inventory JSON. Manufacturer/seller names are also private; contact platform names remain public. Previously published copies may still be accessible through historical commits or old deployments.

Batch numbers are member-restricted and stored alongside private seller details. Public cards and detail pages show a sign-in prompt instead of the batch number.

## Home landing page
The approved 45-second launch film is displayed as a muted full-viewport overlay on the first direct Home visit per tab (unless reduced motion is requested), then docks into the inline player. Close or Escape dismisses it. The player reassembles the original byte-verified MP4 from same-origin versioned binary parts. Recent Updates uses the public inventory creation timestamps, newest first, and refreshes every minute while visible and on return to the page. QR links and explicit inventory/calculator routes skip the intro.
