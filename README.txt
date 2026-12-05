CHILEAN SOCCER SCHEDULER

This is a reproducible classroom adaptation of Alarcón et al. (2017),
Operations Research Transforms the Scheduling of Chilean Soccer Leagues and
South American World Cup Qualifiers, Interfaces 47(1):52–69.
https://doi.org/10.1287/inte.2016.0861

START LOCALLY
If cloning the GitHub repository, first run:
  python3 bootstrap_solver.py
This restores highs@1.15.4 from its official npm archive and verifies both the
package integrity and the exact tested vendor-file hashes. The complete code ZIP
already includes that runtime. Then run:
  python3 preview.py
Open the printed browser URL. No extra Python packages or solver license are needed.
The browser runs the included HiGHS WebAssembly solver, not a chatbot or cached
answer. Serve over HTTP; do not open index.html directly using file://.

REGENERATE DATA
  python3 generate_data.py --seed 6460 --output regenerated
The original frozen data are in dist/data; real inputs in inputs/. The generator
uses only Python's standard library. All nine generated files reproduce exactly.

MODEL AND DATA
10 clubs, 9 rounds, one meeting per pair. Binary host/visitor/round decisions;
mandatory format and selected venue rules. Maximize declared synthetic late-round
attractiveness minus lambda times team breaks. All individually admissible H/A
patterns are included in an equivalent extended formulation; a valid B>=n-2
inequality strengthens the relaxation. Optional closures and rivalry pins are hard.
A separate constructive warm start explores 400 seeded club-to-slot draws (starting
seed 6463) and cyclic round rotations. It is checked against every selected rule.
The full IP still runs without fixing patterns or fixtures, and the displayed
seed-6462 baseline is never changed. A better compatible prior solution is used
instead when available. This implementation choice improves short-browser runs.
Real club identities and reference geography are sourced; strengths, requests,
round calendar and policy thresholds are synthetic. GeoNames CC BY 4.0 attribution
and the solver MIT license are retained. Follow Model & sources in the app or
read dist/DATA-SOURCES.txt and dist/inputs/sources.json for direct links and scopes.

VERIFY
  node tests/core-checks.mjs
  node tests/ui-evidence-check.mjs
  node tests/deployment-assets.mjs
  python3 tests/audit.py
The evidence folder preserves actual browser calculations and independent checks.
The six-team in-app check has a proven optimum of 49: F=50, four breaks, lambda=.25.
A time-limited valid incumbent is labeled with its remaining optimality gap.
The default solve budget is 60 seconds, as requested; 15 and 30 seconds remain
selectable. Computation runs on the visitor's computer in either local or hosted
use. This is an application solve budget, not a GitHub Pages server timeout.

BASELINE
Fixed seed-6462 club-to-slot draw on a circle template with the declared home/away
convention. This represents the kind of prior method described on paper p.55,
not an actual historical fixture list. It has F=19.4525 and eight breaks, but
violates endpoint rules for two teams. The baseline stays fixed across what-ifs.
When it violates selected policies, it is a descriptive reference, not a feasible
competing solution. The optimizer need not improve every separate metric.

DEMO
Show the template, solve defaults, then pin COLO/UCHI to round 2 and solve again.
Show the actual fixture decision, component metrics, selected-rule compliance,
and solver status/gap. Use Verify model for the known-answer check.

LIMITS
Illustrative league, not a real common division/season. Geographic proxy points,
not stadium coordinates or road distances. Travel is a secondary evaluated
measure and is not optimized. Ratings and attractiveness weights do not predict
attendance, money, final standings or which games decide the title. Time-limited
solutions may vary with hardware and prior compatible warm starts.

HOSTING
The complete static application is in dist/. It needs only static HTTPS hosting,
including correct WebAssembly MIME type application/wasm and module JavaScript.
The GitHub Actions workflow restores the pinned solver, runs checks and publishes
dist/. The verified deployment URL and commit are recorded in the deployment handoff.
Keep the public deployment available until grades are posted; no deletion or
expiry schedule is configured by this project.

Presentation slides are a separate deliverable; this package contains the code,
data generator, sources and model/verification evidence.
