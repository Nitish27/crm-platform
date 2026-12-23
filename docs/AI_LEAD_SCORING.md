# AI lead scoring

Open a New, Attempting, Connected, or Qualified lead and choose **Generate score**. The lead details show the score, its date, the outcome counts used, and the factors that raised or lowered it. The Leads directory shows each saved score. If the lead changes, choose **Refresh score** to evaluate its current details. Closed leads retain their previous score for reference.

Each workspace needs at least five leads converted through the CRM and five marked Disqualified. The scoring panel shows the available counts while the workspace builds its history.

## How scoring works

The API fits a Bernoulli naive Bayes model on demand from up to the 250 most recently updated leads in each outcome. It uses four yes/no signals from the current lead and the historical profiles.

- Email or phone is recorded.
- Company name is recorded.
- Job title is recorded.
- Lead source is recorded.

The score compares how often each signal appeared with converted and disqualified leads. The model adds smoothing for sparse observations and gives the two outcomes equal starting weight. A score near 50 means the signals provide little evidence in either direction. Use the score as a relative priority signal. Historical data quality, profile changes, and correlated signals affect the result.

The computation runs inside the CRM API using the current workspace's data. Field contents, names, and attributes from other workspaces are excluded from the model. The saved snapshot contains its model version, score, lead revision, outcome counts, and signal explanations. A safe audit entry records scoring changes. Repeating a request with identical results reuses the saved snapshot.

## Access and local setup

Members with `leads.read` can view scores and readiness. Generating or refreshing a score also requires `leads.update`. The API validates the lead revision and writes the score and audit entry together. Scoring leaves the lead's status, owner, and last-edited timestamp as they were.

Run `pnpm db:migrate` to add the scoring table and history index on an existing database. Create and close sample leads in an isolated local workspace to try scoring. The model uses PostgreSQL data and needs no provider configuration.
