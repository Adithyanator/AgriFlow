# AgriFlow delivery plan

Dharti Agri Rentals handles about 1,200 farmers across 40 villages near Indore. Three developers have 24 hours. Staff own the enquiry, allocation, execution and collection process. Farmer access is secondary. There is no marketplace or Odoo deployment requirement.

| Window  | Team checkpoint                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------- |
| 0–2 h   | Clone, seed and check the five accounts. Agree on handoff DTOs and review the shared migration. |
| 2–8 h   | Build P0 slices around an assisted enquiry, booking, resource reservation, job and bill.        |
| 8–14 h  | Connect the four transaction ports. Exercise retries and record-level permission failures.      |
| 14–19 h | Add rain, breakdown, equipment and harvest-credit paths. Prioritize one complete demonstration. |
| 19–22 h | Integrate P1 work, test mobile execution and review telemetry from actual records.              |
| 22–24 h | Freeze contracts, rehearse with an isolated seed and document unfinished features.              |

P0 protects the main workflow, P1 covers disruptions and supporting operations, P2 covers extensions. See [traceability](REQUIREMENTS_MATRIX.md), [team ownership](TEAM_OWNERSHIP.md) and [demo](DEMO_SCENARIO.md). The initialization delivers foundations and selected reads. Future workflow diagrams define intended behaviour.
