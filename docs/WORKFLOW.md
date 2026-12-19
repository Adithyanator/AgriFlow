# Target workflows

These are acceptance paths for the team. The [matrix](REQUIREMENTS_MATRIX.md) distinguishes delivered reads and working captures from planned commands. Every cross-module write uses the shared service ports and one transaction.

## Farmer enquiry to payment

```mermaid
flowchart TD
S0["Call or voice note"] --> S1["Manual request"] --> S2["Match farmer"] --> S3["Select field and service"] --> S4["Confirm booking"] --> S5["Assign resources"] --> S6["Verify job"] --> S7["Issue bill"] --> S8["Collect or defer"] --> S9["Close dues"]
```

## Booking and scheduling

```mermaid
flowchart TD
S0["Validate field and rate"] --> S1["Queue by original request"] --> S2["Check weather and travel"] --> S3["Match compatible machine and operator"] --> S4["Reserve in transaction"] --> S5["Assign job"] --> S6["Notify staff"]
```

## Rain disruption

```mermaid
flowchart TD
S0["Record village rain"] --> S1["Compare crop rule and window"] --> S2["Identify affected fields"] --> S3["Mark reschedule required"] --> S4["Release slots"] --> S5["Keep original priority"] --> S6["Confirm replacement"]
```

## Breakdown and reallocation

```mermaid
flowchart TD
S0["Report failure"] --> S1["Block equipment"] --> S2["Find intersecting slots"] --> S3["Release and audit"] --> S4["Flag affected bookings"] --> S5["Offer alternate compatible asset"] --> S6["Confirm new allocation"]
```

## Operator field execution

```mermaid
flowchart TD
S0["Assigned job"] --> S1["Capture start meter"] --> S2["Work"] --> S3["Pause and resume with downtime"] --> S4["Log diesel and area"] --> S5["End meter and photo"] --> S6["Farmer confirmation"] --> S7["Verified completion"]
```

## Tool checkout to refund

```mermaid
flowchart TD
S0["Available tag"] --> S1["Check condition and holder"] --> S2["Hold deposit"] --> S3["Set due date"] --> S4["Inspect return"] --> S5["Review late days and damage"] --> S6["Approve refund or deduction"] --> S7["Settle rental"]
```

## Maintenance and spare parts

```mermaid
flowchart TD
S0["Meter reaches interval"] --> S1["Assign mechanic"] --> S2["Check service history"] --> S3["Reserve compatible parts"] --> S4["Record consumption and repair"] --> S5["Verify safety"] --> S6["Release machine"]
```

## Invoice and harvest credit

```mermaid
flowchart TD
S0["Verified jobs"] --> S1["Unique usage lines"] --> S2["Issue invoice"] --> S3["Allocate cash or UPI"] --> S4["Recalculate dues"] --> S5["Agree harvest date"] --> S6["Remind farmer"] --> S7["Post final receipt"]
```

## Harvest to straw reaper

```mermaid
flowchart TD
S0["Verify harvester job"] --> S1["Offer follow-up with consent"] --> S2["Check existing enquiry"] --> S3["Confirm configurable reaper rate"] --> S4["Create linked field request"] --> S5["Queue once"]
```

## Exceptions and recovery

- Capture an unidentified caller before registration. Generate Hindi acknowledgement text manually. Never advertise delivery without a messaging provider.
- An old request retains its original timestamp after rain or breakdown. Explain urgency, field readiness and wait time, require an override reason and flag entries that exceed the configured wait limit.
- Reject a conflicting reservation and reload options. Never leave an assigned job without the matching committed slot.
- Record non-billable stops separately and require farmer confirmation. One verified completion must feed usage billing, maintenance and wages only once.
- Declining the straw reaper offer ends the follow-up. Capture consent before a separate enquiry.
- A full receipt closes the credit path. A partial receipt leaves a visible due date and amount. Keep deposit deductions reviewable before settlement.
