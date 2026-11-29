# Homepage release feed

The homepage reads successful main-branch GitHub Pages workflow runs, then the commits reachable from the latest published SHA. It groups recognized user-facing changes, filters repetitive maintenance commits and displays up to twelve categories. For every new user-facing feature include a commit message trailer:

`Release-Note: Feature title | User-facing description | dashboard.html?view=Health`

Use a same-site destination. Do not include personal information or secrets. Unrecognized commits without a trailer are omitted. Public GitHub API failures retain the bundled highlights. Refresh on page load and every five minutes while visible. No credentials are exposed.
