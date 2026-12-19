import "dotenv/config";
import bcrypt from "bcrypt";
import { PrismaClient, type Role, type RateUnit } from "@prisma/client";
import { z } from "zod";
const db = new PrismaClient();
const date = (day: number, hour = 3) => new Date(Date.UTC(2026, 6, day, hour));
let sequence = 0;
const stamp = (day = 1) => ({
  id: "a611f100-0000-4000-8000-" + String(++sequence).padStart(12, "0"),
  createdAt: date(day),
  updatedAt: date(day),
});
const names = [
  "Asha",
  "Vikram",
  "Kavita",
  "Rohit",
  "Ishaan",
  "Meera",
  "Gopal",
  "Anita",
  "Dinesh",
  "Leela",
];
const villages = [
  "Rau",
  "Simrol",
  "Depalpur",
  "Sanwer",
  "Hatod",
  "Tihi",
  "Tillor Khurd",
  "Manglia",
];
const services: [string, RateUnit, number][] = [
  ["Tractor + Rotavator", "HOUR", 1000],
  ["Seed Drill", "ACRE", 900],
  ["Combine Harvester", "ACRE", 2000],
  ["Small Tools", "DAY", 300],
  ["Straw Reaper", "ACRE", 750],
];
async function seed() {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.ALLOW_DEMO_SEED !== "true"
  )
    throw new Error("Explicit development seed opt-in required");
  const passwordHash = await bcrypt.hash(
    z.string().min(12).max(72).parse(process.env.DEMO_PASSWORD),
    12,
  );
  await db.$transaction(
    async (tx) => {
      if (
        await tx.systemSetting.findUnique({ where: { key: "demo.seed.v1" } })
      ) {
        console.log("Demo data already present. No changes.");
        return;
      }
      if (await tx.user.count())
        throw new Error("Seed requires an empty development database");
      async function account(role: Role, name: string, alias: string) {
        return tx.user.create({
          data: {
            ...stamp(),
            role,
            name,
            email: alias + "@demo.test",
            passwordHash,
          },
        });
      }
      const owner = await account("OWNER", "Nisha Verma", "owner");
      const dispatcher = await account(
        "DISPATCHER",
        "Amit Joshi",
        "dispatcher1",
      );
      await account("DISPATCHER", "Riya Soni", "dispatcher2");
      const operators = [];
      for (let i = 0; i < 10; i++) {
        const user = await account(
          "OPERATOR",
          names[i] + " Patel",
          "operator" + (i + 1),
        );
        const operator = await tx.operator.create({
          data: { ...stamp(), userId: user.id, hourlyWage: 120 + i * 5 },
        });
        operators.push(operator);
        await tx.operatorAvailability.create({
          data: {
            ...stamp(),
            operatorId: operator.id,
            startsAt: date(10, 1),
            endsAt: date(10, 13),
          },
        });
      }
      const mechanic = await account("MECHANIC", "Dev Singh", "mechanic1");
      const second = await account("MECHANIC", "Tara Rao", "mechanic2");
      const district = await tx.district.create({
        data: { ...stamp(), name: "Indore" },
      });
      const conversion = await tx.landConversionRule.create({
        data: {
          ...stamp(),
          districtId: district.id,
          unit: "BIGHA",
          acresPerUnit: "0.625",
          validFrom: date(1),
        },
      });
      const locations = [];
      for (const name of villages)
        locations.push(
          await tx.village.create({
            data: { ...stamp(), name, districtId: district.id },
          }),
        );
      await tx.villageTravelTime.create({
        data: {
          ...stamp(),
          originId: locations[0].id,
          destinationId: locations[1].id,
          minutes: 35,
        },
      });
      for (const [o, d, min] of [
        [0, 2, 45],
        [0, 3, 40],
        [1, 2, 55],
        [2, 3, 30],
        [3, 4, 25],
        [4, 5, 35],
        [5, 6, 40],
        [6, 7, 30],
      ] as const) {
        await tx.villageTravelTime.create({
          data: {
            ...stamp(),
            originId: locations[o].id,
            destinationId: locations[d].id,
            minutes: min,
          },
        });
      }
      const soybean = await tx.crop.create({
        data: { ...stamp(), name: "Soybean" },
      });
      const maize = await tx.crop.create({
        data: { ...stamp(), name: "Maize" },
      });
      const season = await tx.season.create({
        data: {
          ...stamp(),
          name: "Kharif 2026",
          startsAt: date(-30),
          endsAt: date(145),
        },
      });
      await tx.weatherRule.create({
        data: {
          ...stamp(),
          cropId: soybean.id,
          thresholdMm: 100,
          windowDays: 7,
        },
      });
      for (const [index, mm] of [78, 108, 42].entries())
        await tx.rainfallRecord.create({
          data: {
            ...stamp(index + 1),
            villageId: locations[index === 2 ? 1 : 0].id,
            millimeters: mm,
            measuredAt: date(index + 1),
            recordedById: dispatcher.id,
          },
        });
      const rentals = [];
      for (const [name, unit, amount] of services) {
        const rental = await tx.rentalService.create({
          data: { ...stamp(), name, unit },
        });
        rentals.push(rental);
        await tx.rentalRate.create({
          data: {
            ...stamp(),
            serviceId: rental.id,
            amount,
            validFrom: date(1),
            illustrative: name === "Straw Reaper",
          },
        });
      }
      const groups = [];
      for (const name of [
        "Rau Growers",
        "Simrol Cooperative",
        "Sanwer Collective",
      ]) {
        const group = await tx.farmerGroup.create({
          data: { ...stamp(), name },
        });
        groups.push(group);
        await tx.groupRate.create({
          data: {
            ...stamp(),
            groupId: group.id,
            serviceId: rentals[1].id,
            unit: "ACRE",
            rate: 850,
            validFrom: date(1),
          },
        });
      }
      const farmers = [],
        fields = [];
      for (let i = 0; i < 30; i++) {
        const name =
          names[i % 10] +
          " " +
          ["Chouhan", "Yadav", "Sharma"][Math.floor(i / 10)];
        const user =
          i < 3 ? await account("FARMER", name, "farmer" + (i + 1)) : undefined;
        const farmer = await tx.farmer.create({
          data: {
            ...stamp(),
            name,
            phone: "00000000" + String(i + 1).padStart(2, "0"),
            villageId: locations[i % 8].id,
            userId: user?.id,
            demo: true,
          },
        });
        farmers.push(farmer);
        if (i < 15)
          await tx.farmerGroupMember.create({
            data: {
              ...stamp(),
              farmerId: farmer.id,
              groupId: groups[i % 3].id,
            },
          });
        for (let n = 0; n < (i < 8 ? 2 : 1); n++) {
          const bigha = i % 2 === 0;
          const field = await tx.field.create({
            data: {
              ...stamp(),
              name: farmer.name.split(" ")[0] + (n ? " South" : " North"),
              farmerId: farmer.id,
              villageId: farmer.villageId,
              seasonId: season.id,
              cropId: n ? maize.id : soybean.id,
              area: 4 + (i % 6),
              unit: bigha ? "BIGHA" : "ACRE",
              conversionId: bigha ? conversion.id : null,
            },
          });
          if (!n) fields.push(field);
        }
        if (i < 6)
          await tx.enquiry.create({
            data: {
              ...stamp(i + 1),
              farmerId: farmer.id,
              contactName: name,
              phone: farmer.phone,
              source: (["CALL", "MISSED_CALL", "WHATSAPP_VOICE"] as const)[
                i % 3
              ],
              receivedAt: date(i + 1),
              capturedById: dispatcher.id,
              status: i < 2 ? "PROCESSED" : "PENDING",
              notes: "Demo enquiry · soybean sowing",
            },
          });
      }
      const equipment = [],
        types = [];
      for (const [i, type] of [
        "Tractor",
        "Seed Drill",
        "Combine Harvester",
        "Straw Reaper",
        "Rotavator",
      ].entries()) {
        const category = await tx.equipmentType.create({
          data: {
            ...stamp(),
            name: type,
            serviceId: rentals[[0, 1, 2, 4, 0][i]].id,
          },
        });
        types.push(category);
        for (let n = 0; n < [8, 5, 2, 2, 3][i]; n++) {
          const index: number = equipment.length;
          equipment.push(
            await tx.equipment.create({
              data: {
                ...stamp(),
                name: type + " " + String(n + 1).padStart(2, "0"),
                typeId: category.id,
                registration: "DEMO-MP-" + (100 + index),
                engineHours: index === 7 ? 545 : 200 + index * 7,
                status:
                  index === 7
                    ? "MAINTENANCE"
                    : index === 6
                      ? "BREAKDOWN"
                      : [2, 17].includes(index)
                        ? "RESERVED"
                        : "AVAILABLE",
                isAttachment: i === 4,
              },
            }),
          );
        }
      }
      for (const machine of equipment.slice(0, 8))
        for (const attachment of equipment.slice(17))
          await tx.equipmentCompatibility.create({
            data: {
              ...stamp(),
              machineId: machine.id,
              attachmentId: attachment.id,
            },
          });
      const jobs = [];
      for (let i = 0; i < 20; i++) {
        const completed = i < 2,
          scheduled = i === 2,
          rescheduleReq = i === 12,
          requested = i === 10 || i === 11,
          queued = (i >= 3 && i <= 9) || i >= 13;
        const serviceIdx = i < 12 ? 0 : i % 3;
        const booking = await tx.booking.create({
          data: {
            ...stamp(Math.min(i + 1, 9)),
            fieldId: fields[i].id,
            serviceId: rentals[serviceIdx].id,
            requestedDate: completed
              ? date(i + 3, 3)
              : scheduled
                ? date(10, 3)
                : i === 3
                  ? date(8, 7)
                  : date(10 + (i % 4), 4 + (i % 6)),
            estimatedArea: 2 + (i % 4),
            estimatedDuration: i < 3 ? 3 : 2 + (i % 3),
            status: completed
              ? "COMPLETED"
              : scheduled
                ? "SCHEDULED"
                : rescheduleReq
                  ? "RESCHEDULE_REQUIRED"
                  : requested
                    ? "REQUESTED"
                    : queued
                      ? "QUEUED"
                      : "REQUESTED",
            appliedRentalRate:
              i < 3 || i >= 12 ? services[serviceIdx][2] : null,
            reason: rescheduleReq
              ? "Heavy rainfall (108 mm) in Rau — review soil moisture before rescheduling"
              : i === 5
                ? "Phone-assisted request · urgent sowing window"
                : i >= 16 && serviceIdx === 0
                  ? "Attachment required"
                  : null,
          },
        });
        await tx.bookingStatusHistory.create({
          data: {
            ...stamp(Math.min(i + 1, 9)),
            actorId: dispatcher.id,
            status: booking.status,
            bookingId: booking.id,
          },
        });
        if (queued || rescheduleReq) {
          const urgency = i === 3 ? 5 : i === 5 ? 5 : 1 + (i % 4);
          const weatherReady = !rescheduleReq && i !== 8;
          const waitDays = Math.max(0, 10 - Math.min(i + 1, 9));
          const waitingScore = Math.min(100, Math.round((waitDays / 7) * 100));
          const urgencyScore = Math.round((urgency / 5) * 100);
          const timeWindowScore = weatherReady ? 80 : 28;
          const priority = Math.round(
            waitingScore * 0.5 + urgencyScore * 0.3 + timeWindowScore * 0.2,
          );
          await tx.queueEntry.create({
            data: {
              ...stamp(Math.min(i + 1, 9)),
              bookingId: booking.id,
              requestedAt: date(Math.min(i + 1, 9)),
              urgency,
              priority,
              weatherReady,
              estimatedMinutes: 60 * (1 + (i % 4)),
            },
          });
        }
        if (i >= 3) continue;
        const scheduledStart = booking.requestedDate;
        const scheduledEnd = new Date(
          scheduledStart.getTime() +
            Number(booking.estimatedDuration) * 60 * 60 * 1000,
        );
        const allocation = await tx.resourceAllocation.create({
          data: {
            ...stamp(),
            bookingId: booking.id,
            equipmentId: equipment[i].id,
            operatorId: operators[i === 2 ? 0 : i].id,
            attachmentId: equipment[17].id,
            scheduledStart,
            scheduledEnd,
            status: completed ? "RELEASED" : "ACTIVE",
          },
        });
        const job = await tx.job.create({
          data: {
            ...stamp(),
            allocationId: allocation.id,
            status: completed ? "COMPLETED" : "ASSIGNED",
            ...(completed
              ? {
                  startMeter: 180,
                  endMeter: 183,
                  actualArea: 2,
                  startedAt: allocation.scheduledStart,
                  finishedAt: allocation.scheduledEnd,
                }
              : {}),
          },
        });
        jobs.push(job);
        if (!completed) continue;
        await tx.farmerConfirmation.create({
          data: {
            ...stamp(),
            jobId: job.id,
            confirmedAt: allocation.scheduledEnd,
            method: "DEMO_VERBAL",
          },
        });
        await tx.fuelLog.create({
          data: {
            ...stamp(),
            jobId: job.id,
            equipmentId: equipment[i].id,
            liters: 12,
            cost: 1080,
            filledAt: allocation.scheduledEnd,
          },
        });
        const invoice = await tx.invoice.create({
          data: {
            ...stamp(i + 4),
            number: "DEMO-00" + (i + 1),
            issueKey: "job-" + job.id,
            farmerId: farmers[i].id,
            status: i ? "ISSUED" : "PARTIALLY_PAID",
            issuedAt: date(i + 4),
            dueAt: date(125),
          },
        });
        await tx.invoiceLine.create({
          data: {
            ...stamp(),
            invoiceId: invoice.id,
            description: rentals[0].name,
            quantity: 3,
            unitPrice: 1000,
            jobId: job.id,
          },
        });
        await tx.creditArrangement.create({
          data: {
            ...stamp(),
            invoiceId: invoice.id,
            dueAt: date(125),
            notes: "Harvest credit",
          },
        });
        if (!i) {
          const payment = await tx.payment.create({
            data: {
              ...stamp(6),
              farmerId: farmers[i].id,
              idempotencyKey: "demo-receipt-1",
              amount: 1200,
              paidAt: date(6),
              method: "UPI",
              status: "POSTED",
            },
          });
          await tx.paymentAllocation.create({
            data: {
              ...stamp(),
              invoiceId: invoice.id,
              paymentId: payment.id,
              amount: 1200,
            },
          });
        }
        const payroll = await tx.payrollRecord.create({
          data: {
            ...stamp(),
            operatorId: operators[i].id,
            startsAt: date(1),
            endsAt: date(31),
            hourlyWage: operators[i].hourlyWage,
          },
        });
        await tx.operatorTimesheet.create({
          data: {
            ...stamp(),
            operatorId: operators[i].id,
            hours: 3,
            jobId: job.id,
            payrollId: payroll.id,
          },
        });
      }
      const rule = await tx.maintenanceRule.create({
        data: {
          ...stamp(),
          typeId: types[0].id,
          intervalHours: 250,
          description: "Engine oil and filters",
        },
      });
      const overdue = await tx.maintenanceRecord.create({
        data: {
          ...stamp(),
          equipmentId: equipment[7].id,
          ruleId: rule.id,
          dueHours: 500,
          status: "ASSIGNED",
        },
      });
      await tx.repairTask.create({
        data: {
          ...stamp(),
          mechanicId: second.id,
          maintenanceId: overdue.id,
          status: "ASSIGNED",
        },
      });
      const breakdown = await tx.breakdown.create({
        data: {
          ...stamp(),
          equipmentId: equipment[6].id,
          reportedById: operators[0].userId,
          reason: "Hydraulic hose leak",
          reportedAt: date(6),
          status: "ASSIGNED",
        },
      });
      await tx.repairTask.create({
        data: {
          ...stamp(),
          mechanicId: mechanic.id,
          breakdownId: breakdown.id,
          status: "ASSIGNED",
        },
      });
      for (const [i, name] of [
        "Hydraulic hose",
        "Oil filter",
        "Drive belt",
        "Bearing",
      ].entries()) {
        const part = await tx.sparePart.create({
          data: { ...stamp(), name, sku: "SP-00" + i, minimumStock: 3 },
        });
        await tx.partCompatibility.create({
          data: { ...stamp(), partId: part.id, typeId: types[0].id },
        });
        await tx.stockMovement.create({
          data: {
            ...stamp(),
            partId: part.id,
            quantity: i * 4 + 1,
            kind: "RECEIPT",
            unitCost: 250,
            actorId: owner.id,
          },
        });
      }
      for (let i = 0; i < 6; i++) {
        const tool = await tx.tool.create({
          data: {
            ...stamp(),
            name: i % 2 ? "Water pump" : "Battery sprayer",
            code: "TL-0" + i,
            serviceId: rentals[3].id,
            status: i < 2 ? "RENTED" : "AVAILABLE",
          },
        });
        if (i >= 2) continue;
        const rental = await tx.toolRental.create({
          data: {
            ...stamp(),
            farmerId: farmers[i].id,
            toolId: tool.id,
            dailyRate: 300,
            lateDailyRate: 50,
            checkedOutAt: date(1),
            dueAt: date(i ? 3 : 12),
            status: i ? "OVERDUE" : "ACTIVE",
          },
        });
        await tx.toolConditionRecord.create({
          data: {
            ...stamp(),
            rentalId: rental.id,
            stage: "OUT",
            condition: "Good",
          },
        });
        await tx.deposit.create({
          data: { ...stamp(), rentalId: rental.id, amount: 1000 },
        });
      }
      await tx.subsidyClaim.create({
        data: {
          ...stamp(),
          equipmentId: equipment[13].id,
          kind: "HARVESTER",
          percentage: 40,
          amount: 800000,
          status: "UNDER_REVIEW",
          documentKeys: [],
        },
      });
      const loan = await tx.loan.create({
        data: {
          ...stamp(),
          equipmentId: equipment[13].id,
          principal: 1200000,
          lender: "Demo Cooperative",
        },
      });
      await tx.loanInstallment.create({
        data: { ...stamp(), loanId: loan.id, amount: 25000, dueAt: date(31) },
      });
      await tx.notification.create({
        data: {
          ...stamp(),
          userId: owner.id,
          title: "Service overdue",
          message: "Tractor 08 has passed 500 engine hours.",
        },
      });
      await tx.notificationTemplate.create({
        data: {
          ...stamp(),
          key: "request.received",
          language: "hi",
          body: "नमस्ते {name} जी, आपका अनुरोध दर्ज हुआ है।",
        },
      });
      for (const [key, value, description] of [
        [
          "tax.machineHirePercent",
          0,
          "Problem scenario only. Review tax applicability before real use.",
        ],
        ["tool.deposit", 1000, "Standard refundable deposit in INR"],
        ["tool.lateDailyRate", 50, "Illustrative daily charge in INR"],
        ["subsidy.harvesterPercent", 40, "Default scenario percentage"],
        [
          "queue.weights",
          { waiting: 0.5, urgency: 0.3, timeWindow: 0.2 },
          "AgriQueue priority weights (sum normalized automatically)",
        ],
        [
          "queue.waitCapDays",
          7,
          "Maximum waiting days before waiting score reaches 100",
        ],
        [
          "queue.starvationDays",
          5,
          "Days waited before starvation protection boost activates",
        ],
        [
          "schedule.defaultTravelMinutes",
          30,
          "Default inter-village travel buffer when no explicit route exists",
        ],
        [
          "weather.defaultThresholdMm",
          100,
          "Default rainfall review threshold (mm) when a crop has no custom rule",
        ],
        [
          "demo.seed.v1",
          true,
          "Fictional data. Wage, service, straw reaper and land conversion values are illustrative.",
        ],
      ] as const)
        await tx.systemSetting.create({
          data: { ...stamp(), key, value, description },
        });
      console.log(
        "Prepared demo records",
        farmers.length,
        "farmers",
        equipment.length,
        "assets",
        jobs.length,
        "jobs",
      );
    },
    { timeout: 60000 },
  );
}
try {
  await seed();
} finally {
  await db.$disconnect();
}
