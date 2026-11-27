# Peptide Tracker

- Site: https://pepsjay.github.io/
- Add / manage entries: https://pepsjay.github.io/admin.html

Each entry gets its own page and a short QR link like `https://pepsjay.github.io/?k3x9`.
Data lives in `data/peptides.json`, photos in `images/`, uploaded reports in `reports/`.

## Connecting the form (once per device)
1. Make a fine-grained token: GitHub Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token.
   - Repository access: Only select repositories > `pepsjay.github.io`
   - Repository permissions > Contents: Read and write
2. Open the admin page, expand Connection settings, paste the token, tap Test connection, then Save settings.

## Vial labels
Print the vial label about 12–15 mm wide on the flattest part of a 3 ml vial. The 4-character code under the QR can also be typed into the site's search box.

This repository and site are public.
