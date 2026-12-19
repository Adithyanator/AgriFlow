import { Prisma } from "@prisma/client";
import type { Role } from "@agriflow/shared";
import { row } from "../../lib/resources.js";
import { serviceReadiness } from "./fleet.maintenance.js";
import type { Profiles } from "./fleet.profile.js";

export const refFields = {
  id: true,
  registration: true,
  name: true,
  status: true,
  isAttachment: true,
} as const;
export const serviceRates = () => ({
  select: {
    unit: true,
    rentalRate_service: {
      where: { validFrom: { lte: new Date() } },
      orderBy: { validFrom: "desc" as const },
      take: 1,
      select: { amount: true },
    },
  },
});
export function equipmentSelect() {
  return {
    ...refFields,
    createdAt: true,
    updatedAt: true,
    typeId: true,
    engineHours: true,
    type: {
      select: {
        name: true,
        serviceId: true,
        service: serviceRates(),
        maintenanceRule_type: {
          select: { intervalHours: true },
          orderBy: { intervalHours: "asc" },
        },
      },
    },
    equipmentCompatibility_machine: {
      select: { attachment: { select: refFields } },
    },
    equipmentCompatibility_attachment: {
      select: { machine: { select: refFields } },
    },
    maintenanceRecord_equipment: {
      select: {
        status: true,
        dueHours: true,
        performedHours: true,
        rule: { select: { intervalHours: true, description: true } },
      },
      orderBy: { dueHours: "asc" },
    },
  } satisfies Prisma.EquipmentSelect;
}

type Asset = Prisma.EquipmentGetPayload<{
  select: ReturnType<typeof equipmentSelect>;
}>;
type Ref = Prisma.EquipmentGetPayload<{ select: typeof refFields }>;
export const assetRef = (asset: Ref, profiles: Profiles) => ({
  id: asset.id,
  code: profiles.get(asset.id)?.code ?? asset.registration,
  name: asset.name,
  status: asset.status,
  isAttachment: asset.isAttachment,
});

export function defaultRate(service: Asset["type"]["service"]) {
  const amount = service?.rentalRate_service[0]?.amount;
  if (!service || service.unit === "DAY" || !amount) return null;
  return { amount: amount.toFixed(2), unit: service.unit };
}

export function present(asset: Asset, profiles: Profiles, role: Role) {
  const profile = profiles.get(asset.id);
  const compatible = asset.isAttachment
    ? asset.equipmentCompatibility_attachment.map((v) =>
        assetRef(v.machine, profiles),
      )
    : asset.equipmentCompatibility_machine.map((v) =>
        assetRef(v.attachment, profiles),
      );
  const records = asset.maintenanceRecord_equipment;
  const open = records.find((r) => r.status !== "DONE");
  const lastDone = records
    .filter((r) => r.status === "DONE" && r.performedHours)
    .map((r) => r.performedHours!)
    .sort((a, b) => b.comparedTo(a))[0];
  const baseline = profile?.lastServiceHours
    ? new Prisma.Decimal(profile.lastServiceHours)
    : null;
  const last =
    lastDone && baseline
      ? Prisma.Decimal.max(lastDone, baseline)
      : (lastDone ?? baseline);
  const configured = profile?.intervalHours
    ? new Prisma.Decimal(profile.intervalHours)
    : null;
  const interval =
    configured ??
    open?.rule.intervalHours ??
    asset.type.maintenanceRule_type[0]?.intervalHours ??
    null;
  const current = asset.isAttachment ? null : asset.engineHours;
  const maintenance = serviceReadiness({
    current,
    interval: current ? interval : null,
    last: current ? last : null,
    openDue: current ? (open?.dueHours ?? null) : null,
  });
  const rate =
    role === "MECHANIC"
      ? null
      : (profile?.rate ?? defaultRate(asset.type.service));
  const ref = assetRef(asset, profiles);
  const base = row(asset, asset.name, asset.status, {
    Code: ref.code,
    Machine: asset.name,
    Registration: asset.registration,
    Type: asset.type.name,
    "Engine hours": current?.toFixed(),
    Attachments: compatible.map((c) => c.name).join(", "),
    "Service history": records
      .map(
        (r) =>
          r.rule.description + " · " + r.status + " · " + r.dueHours + " h",
      )
      .join(", "),
    ...(rate
      ? { Rates: "₹" + rate.amount + " / " + rate.unit.toLowerCase() }
      : {}),
  });
  return {
    ...base,
    ...ref,
    registration: asset.registration,
    typeId: asset.typeId,
    typeName: asset.type.name,
    serviceId: asset.type.serviceId,
    updatedAt: asset.updatedAt.toISOString(),
    configuredIntervalHours: profile?.intervalHours ?? null,
    configuredLastServiceHours: profile?.lastServiceHours ?? null,
    specifications: profile?.specifications ?? "",
    compatible,
    maintenance,
    engineHours: current?.toFixed() ?? null,
    ...(role !== "MECHANIC"
      ? {
          rate,
          rateSource: profile?.rate ? "EQUIPMENT" : rate ? "SERVICE" : null,
        }
      : {}),
  };
}
