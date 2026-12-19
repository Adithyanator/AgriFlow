# Page hierarchy

The router discovers feature routes through import.meta.glob. The landing path / redirects by role. Module links use the sidebar and related subpages use tabs, table links or page search. Dynamic segments take the relevant record UUID. Loading, empty and error states are shared.

```mermaid
flowchart LR
root[AgriFlow] --> system[403 · 404 · Unexpected error · Loading]
root --> F0["auth"]
F0 --> P0["/login · Login"]
F0 --> P1["/profile · My Profile"]
root --> F1["users"]
F1 --> P2["/admin/users · User Management"]
root --> F2["bookings"]
F2 --> P3["/bookings · Booking Management"]
F2 --> P4["/bookings/new · Create Booking"]
F2 --> P5["/bookings/:id · Booking Details"]
F2 --> P6["/queue · AgriQueue"]
root --> F3["scheduling"]
F3 --> P7["/schedule · Scheduling Calendar"]
F3 --> P8["/availability · Operator Availability"]
root --> F4["weather"]
F4 --> P9["/weather · RainSync"]
root --> F5["notifications"]
F5 --> P10["/notifications · Notification Centre"]
root --> F6["settings"]
F6 --> P11["/settings · System Settings"]
root --> F7["requests"]
F7 --> P12["/requests · Request Inbox"]
root --> F8["farmers"]
F8 --> P13["/farmers · Farmer Directory"]
F8 --> P14["/farmers/new · Register Farmer"]
F8 --> P15["/farmers/:id · Farmer Profile"]
root --> F9["fields"]
F9 --> P16["/fields · Field Management"]
root --> F10["groups"]
F10 --> P17["/groups · Farmer Groups"]
root --> F11["jobs"]
F11 --> P18["/jobs · All Field Jobs"]
F11 --> P19["/jobs/:id · Field Job Details"]
F11 --> P20["/operator · Operator Dashboard"]
F11 --> P21["/operator/jobs · My Assigned Jobs"]
F11 --> P22["/operator/jobs/:id · Mobile Job Execution"]
F11 --> P23["/operator/history · Completed Jobs"]
root --> F12["fuel"]
F12 --> P24["/fuel · Fuel Management"]
root --> F13["farmer-portal"]
F13 --> P25["/farmer · Farmer Dashboard"]
F13 --> P26["/farmer/bookings · My Bookings"]
F13 --> P27["/farmer/fields · My Fields"]
F13 --> P28["/farmer/invoices · My Bills"]
F13 --> P29["/farmer/payments · My Payments"]
root --> F14["dashboard"]
F14 --> P30["/dashboard · Business Overview"]
root --> F15["fleet"]
F15 --> P31["/fleet · Equipment Fleet"]
F15 --> P32["/fleet/:id · Machine Details"]
root --> F16["maintenance"]
F16 --> P33["/maintenance · Maintenance Schedule"]
F16 --> P34["/mechanic · Mechanic Dashboard"]
F16 --> P35["/mechanic/tasks/:id · Repair Task Details"]
root --> F17["breakdowns"]
F17 --> P36["/breakdowns · Breakdown Management"]
root --> F18["inventory"]
F18 --> P37["/inventory · Spare Parts Inventory"]
root --> F19["tools"]
F19 --> P38["/tools · Tool Inventory"]
F19 --> P39["/tools/rentals · Tool Rentals"]
F19 --> P40["/tools/checkout · Tool Checkout"]
F19 --> P41["/tools/returns · Tool Returns"]
F19 --> P42["/tools/overdue · Overdue Rentals"]
root --> F20["finance"]
F20 --> P43["/finance · Finance Overview"]
F20 --> P44["/finance/invoices · Invoices"]
F20 --> P45["/finance/invoices/:id · Invoice Details"]
F20 --> P46["/finance/payments · Payment Management"]
F20 --> P47["/finance/khata · Digital Khata"]
F20 --> P48["/finance/deposits · Deposits and Refunds"]
root --> F21["payroll"]
F21 --> P49["/payroll · Operator Wages"]
root --> F22["subsidies"]
F22 --> P50["/subsidies · Subsidy Claims and Loans"]
root --> F23["reports"]
F23 --> P51["/reports · Business Reports"]
F23 --> P52["/reports/machines · Machine Profitability"]
F23 --> P53["/reports/villages · Village-wise Dues"]
F23 --> P54["/reports/utilization · Equipment Utilization"]
```

| Path                  | Page                     | Access                                        | Visible fields                                                                                                                   | Member |
| --------------------- | ------------------------ | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------ |
| /login                | Login                    | Public                                        | Email, Password                                                                                                                  | 1      |
| /profile              | My Profile               | OWNER, DISPATCHER, OPERATOR, MECHANIC, FARMER | Name, Email, Role                                                                                                                | 1      |
| /admin/users          | User Management          | OWNER                                         | Name, Email, Role, Access                                                                                                        | 1      |
| /bookings             | Booking Management       | OWNER, DISPATCHER                             | Farmer, Service, Requested date, Status                                                                                          | 1      |
| /bookings/new         | Create Booking           | OWNER, DISPATCHER                             | Farmer, Field, Service, Requested date, Estimated acres, Duration (hours), Group rate                                            | 1      |
| /bookings/:id         | Booking Details          | OWNER, DISPATCHER                             | Farmer, Field, Service, Group, Rate, Requested date, Area, Duration, Status                                                      | 1      |
| /queue                | AgriQueue                | OWNER, DISPATCHER                             | Farmer, Requested at, Urgency, Weather, Wait, Priority, Override reason                                                          | 1      |
| /schedule             | Scheduling Calendar      | OWNER, DISPATCHER                             | Machine, Attachment, Operator, Start, End, Status                                                                                | 1      |
| /availability         | Operator Availability    | OWNER, DISPATCHER                             | Operator, Start, End, Availability                                                                                               | 1      |
| /weather              | RainSync                 | OWNER, DISPATCHER                             | Village, Rainfall, Measured at, Recorded by                                                                                      | 1      |
| /notifications        | Notification Centre      | OWNER, DISPATCHER, OPERATOR, MECHANIC, FARMER | Subject, Message, Received, Status                                                                                               | 1      |
| /settings             | System Settings          | OWNER                                         | Setting, Value, Description                                                                                                      | 1      |
| /requests             | Request Inbox            | OWNER, DISPATCHER                             | Contact, Phone, Source, Received, Status                                                                                         | 2      |
| /farmers              | Farmer Directory         | OWNER, DISPATCHER                             | Farmer, Phone, Village, District                                                                                                 | 2      |
| /farmers/new          | Register Farmer          | OWNER, DISPATCHER                             | Name, Phone, Village, District                                                                                                   | 2      |
| /farmers/:id          | Farmer Profile           | OWNER, DISPATCHER                             | Farmer, Phone, Village, District, Groups, Fields, Bookings, Outstanding                                                          | 2      |
| /fields               | Field Management         | OWNER, DISPATCHER                             | Field, Farmer, Village, Crop, Season, Area, Acres                                                                                | 2      |
| /groups               | Farmer Groups            | OWNER, DISPATCHER                             | Group, Members, Agreed rates                                                                                                     | 2      |
| /jobs                 | All Field Jobs           | OWNER, DISPATCHER                             | Farmer, Field, Machine, Operator, Start, Status                                                                                  | 2      |
| /jobs/:id             | Field Job Details        | OWNER, DISPATCHER                             | Farmer, Field, Machine, Attachment, Operator, Start, Start meter, End meter, Area, Downtime, Diesel, Photo, Confirmation, Status | 2      |
| /operator             | Operator Dashboard       | OPERATOR                                      | Farmer, Field, Machine, Start, Status                                                                                            | 2      |
| /operator/jobs        | My Assigned Jobs         | OPERATOR                                      | Farmer, Field, Machine, Start, Status                                                                                            | 2      |
| /operator/jobs/:id    | Mobile Job Execution     | OPERATOR                                      | Farmer, Field, Machine, Attachment, Start, Start meter, End meter, Area, Downtime, Diesel, Photo, Confirmation, Status           | 2      |
| /operator/history     | Completed Jobs           | OPERATOR                                      | Farmer, Machine, Start, Area, Status                                                                                             | 2      |
| /fuel                 | Fuel Management          | OWNER, OPERATOR                               | Machine, Operator, Litres, Cost, Date                                                                                            | 2      |
| /farmer               | Farmer Dashboard         | FARMER                                        | Bill, Due, Outstanding, Status                                                                                                   | 2      |
| /farmer/bookings      | My Bookings              | FARMER                                        | Field, Service, Requested date, Status                                                                                           | 2      |
| /farmer/fields        | My Fields                | FARMER                                        | Field, Village, Crop, Season, Area, Acres                                                                                        | 2      |
| /farmer/invoices      | My Bills                 | FARMER                                        | Bill, Total, Outstanding, Due, Status                                                                                            | 2      |
| /farmer/payments      | My Payments              | FARMER                                        | Date, Method, Amount, Status                                                                                                     | 2      |
| /dashboard            | Business Overview        | OWNER                                         | Revenue, Collected, Outstanding, Active bookings, Available, Unavailable, Service alerts                                         | 3      |
| /fleet                | Equipment Fleet          | OWNER, DISPATCHER, MECHANIC                   | Machine, Registration, Type, Engine hours, Status                                                                                | 3      |
| /fleet/:id            | Machine Details          | OWNER, DISPATCHER, MECHANIC                   | Machine, Registration, Type, Engine hours, Attachments, Service history, Rates, Revenue, Costs, Status                           | 3      |
| /maintenance          | Maintenance Schedule     | OWNER, MECHANIC                               | Machine, Engine hours, Due hours, Mechanic, Status                                                                               | 3      |
| /mechanic             | Mechanic Dashboard       | MECHANIC                                      | Machine, Reason, Due hours, Status                                                                                               | 3      |
| /mechanic/tasks/:id   | Repair Task Details      | MECHANIC                                      | Machine, Reason, Due hours, Parts, Service history, Status                                                                       | 3      |
| /breakdowns           | Breakdown Management     | OWNER, DISPATCHER, OPERATOR, MECHANIC         | Machine, Reason, Reported, Mechanic, Status                                                                                      | 3      |
| /inventory            | Spare Parts Inventory    | OWNER, MECHANIC                               | Part, SKU, Stock, Minimum, Compatible, Status                                                                                    | 3      |
| /tools                | Tool Inventory           | OWNER, DISPATCHER                             | Tool, Code, Status                                                                                                               | 3      |
| /tools/rentals        | Tool Rentals             | OWNER, DISPATCHER                             | Tool, Holder, Due, Deposit, Status                                                                                               | 3      |
| /tools/checkout       | Tool Checkout            | OWNER, DISPATCHER                             | Tool, Farmer, Checkout condition, Expected return, Deposit                                                                       | 3      |
| /tools/returns        | Tool Returns             | OWNER, DISPATCHER                             | Rental, Return condition, Late days, Late charges, Damage, Refund                                                                | 3      |
| /tools/overdue        | Overdue Rentals          | OWNER, DISPATCHER                             | Tool, Holder, Due, Deposit, Status                                                                                               | 3      |
| /finance              | Finance Overview         | OWNER                                         | Bill, Farmer, Total, Outstanding, Due, Status                                                                                    | 3      |
| /finance/invoices     | Invoices                 | OWNER                                         | Bill, Farmer, Total, Outstanding, Due, Status                                                                                    | 3      |
| /finance/invoices/:id | Invoice Details          | OWNER                                         | Bill, Farmer, Lines, Total, Outstanding, Due, Status                                                                             | 3      |
| /finance/payments     | Payment Management       | OWNER                                         | Farmer, Date, Method, Amount, Status                                                                                             | 3      |
| /finance/khata        | Digital Khata            | OWNER                                         | Farmer, Bill, Due, Outstanding, Credit, Status                                                                                   | 3      |
| /finance/deposits     | Deposits and Refunds     | OWNER                                         | Tool, Holder, Deposit, Damage, Refund, Status                                                                                    | 3      |
| /payroll              | Operator Wages           | OWNER                                         | Operator, Hours, Hourly wage, Status                                                                                             | 3      |
| /subsidies            | Subsidy Claims and Loans | OWNER                                         | Machine, Percentage, Claim, Documents, Loan EMI, Status                                                                          | 3      |
| /reports              | Business Reports         | OWNER                                         | Report, Scope                                                                                                                    | 3      |
| /reports/machines     | Machine Profitability    | OWNER                                         | Machine, Revenue, Running costs, Contribution                                                                                    | 3      |
| /reports/villages     | Village-wise Dues        | OWNER                                         | Village, Farmers, Outstanding                                                                                                    | 3      |
| /reports/utilization  | Equipment Utilization    | OWNER                                         | Machine, Operating hours, Available hours, Utilization                                                                           | 3      |

System routes are /403, /404 (wildcard), /error and the router error boundary. Anonymous users go to /login.
