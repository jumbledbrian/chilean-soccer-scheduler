CHILEAN SOCCER SCHEDULER

A ten-club integer programming classroom prototype based on Alarcón et al. (2017):
https://doi.org/10.1287/inte.2016.0861

The public app URL will be shown by the successful GitHub Pages deployment.
This repository contains chilean-soccer-scheduler-source.zip: the complete app, binary solver,
reproducible data generator, frozen real inputs, source links and verification.
Download and extract that ZIP; the included README.txt explains every file.

Open locally:
  python3 preview.py
Then open the printed localhost URL in your browser. The solver runs in a browser
Web Worker using bundled HiGHS WebAssembly. No extra Python packages or license.

The GitHub Actions workflow verifies the source ZIP checksum, extracts it, checks
that all app assets match the reviewed dashboard, verifies baseline logic and
saved browser decisions, and publishes build/dist/ to GitHub Pages. No API keys
or account credentials are part of the project.

Model: binary host/visitor/round decisions for 10 teams and 9 rounds; maximize
synthetic late-match attractiveness minus a penalty for team home/away breaks.
Manager controls include rivalry round, break penalty, venue rules and requests.
Real club names, reference localities, geographic points and selected rivalries
retain direct source links. Strengths, scheduling requests and policy thresholds
are clearly labeled synthetic. Source data seed 6460; baseline draw seed 6462.

The six-team in-app validation check has a proven optimum of 49 (F=50, four breaks,
penalty .25). The fixed canonical-draw baseline remains unchanged across what-ifs.
A time-limited incumbent is never labeled as a proven optimum.

Limitations: illustrative league rather than a real season; locality-based travel
proxy, outside the objective; synthetic strengths and attractiveness weights.
No claim to reproduce the paper's production requirements or economic impact.

Retain this repository and Pages deployment until class grades are posted.
