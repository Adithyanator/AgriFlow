import { Prisma } from "@prisma/client";
import { EquipmentStatus, type Account, type Role } from "@agriflow/shared";
import type { z } from "zod";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";
import { readProfiles, saveProfile, type Profiles } from "./fleet.profile.js";
import {
  assetRef,
  defaultRate,
  equipmentSelect,
  present,
  refFields,
  serviceRates,
} from "./fleet.mapper.js";
import type {
  CreateInput,
  EditInput,
  ProfileInput,
  fleetQuery,
  retireInput,
  statusInput,
  newType,
  meterInput,
} from "./fleet.validation.js";

type Tx = Prisma.TransactionClient;
type Filters = z.infer<typeof fleetQuery>;
type Asset = Prisma.EquipmentGetPayload<{
  select: ReturnType<typeof equipmentSelect>;
}>;
const conflict = (message: string) => new HttpError(409, "CONFLICT", message);
const invalid = (message: string) =>
  new HttpError(400, "VALIDATION_ERROR", message);
const serializable = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
};
function lookup(
  filters: Filters,
  profiles: Profiles,
): Prisma.EquipmentWhereInput {
  const { status, typeId, isAttachment, q } = filters;
  const matchingCodes = [...profiles.entries()]
    .filter(([, p]) => p.code.toUpperCase().includes(q.toUpperCase()))
    .map(([id]) => id);
  const search = {
    contains: q.replace(/[\\_%]/g, "\\$&"),
    mode: "insensitive" as const,
  };
  return {
    status: status || undefined,
    typeId,
    isAttachment:
      isAttachment === undefined ? undefined : isAttachment === "true",
    ...(q
      ? {
          OR: [
            { registration: search },
            { name: search },
            { type: { name: search } },
            { id: { in: matchingCodes } },
          ],
        }
      : {}),
  };
}

export async function list(actor: Account, filters: Filters) {
  return db.$transaction(
    async (tx) => {
      const profiles = await readProfiles(tx);
      const where = lookup(filters, profiles);
      const { sort, order, page, limit } = filters;
      const total = await tx.equipment.count({ where });
      const assets = await tx.equipment.findMany({
        where,
        select: equipmentSelect(),
        orderBy: [{ [sort === "title" ? "name" : sort]: order }, { id: order }],
        skip: (page - 1) * limit,
        take: limit,
      });
      return {
        data: assets.map((e) => present(e, profiles, actor.role)),
        meta: { total, page, limit, statuses: Object.values(EquipmentStatus) },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
async function getAsset(tx: Tx, id: string) {
  const asset = await tx.equipment.findUnique({
    where: { id },
    select: equipmentSelect(),
  });
  if (!asset) throw new HttpError(404, "NOT_FOUND", "Equipment not found.");
  return asset;
}
async function detail(tx: Tx, id: string, role: Role) {
  return present(await getAsset(tx, id), await readProfiles(tx), role);
}
export const get = (id: string, actor: Account) =>
  db.$transaction((tx) => detail(tx, id, actor.role), {
    isolationLevel: "RepeatableRead",
  });

export async function summary() {
  const counts = await db.equipment.groupBy({ by: ["status"], _count: true });
  const n = (status: Asset["status"]) =>
    counts.find((c) => c.status === status)?._count ?? 0;
  return {
    total: counts.reduce((sum, c) => sum + c._count, 0),
    available: n("AVAILABLE"),
    assigned: n("RESERVED") + n("IN_USE"),
    unavailable: n("BREAKDOWN") + n("MAINTENANCE") + n("RETIRED"),
    retired: n("RETIRED"),
  };
}

export async function catalog(actor: Account) {
  const [types, assets, profiles, services] = await Promise.all([
    db.equipmentType.findMany({
      select: {
        id: true,
        name: true,
        serviceId: true,
        service: serviceRates(),
      },
      orderBy: { name: "asc" },
    }),
    db.equipment.findMany({ select: refFields, orderBy: { name: "asc" } }),
    readProfiles(db),
    db.rentalService.findMany({
      where: { unit: { in: ["HOUR", "ACRE"] } },
      select: { id: true, name: true, unit: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return {
    types: types.map(({ service, ...type }) => ({
      ...type,
      ...(actor.role !== "MECHANIC" ? { rate: defaultRate(service) } : {}),
    })),
    assets: assets.map((a) => assetRef(a, profiles)),
    services,
  };
}
async function audit(
  tx: Tx,
  actor: Account,
  id: string,
  action: string,
  reason?: string,
  payload?: Prisma.InputJsonObject,
) {
  await tx.auditLog.create({
    data: {
      entity: action === "TYPE_CREATED" ? "EquipmentType" : "Equipment",
      entityId: id,
      actorId: actor.id,
      action,
      reason,
      payload,
    },
  });
}
export async function createType(
  input: z.infer<typeof newType>,
  actor: Account,
) {
  return db.$transaction(async (tx) => {
    if (
      await tx.equipmentType.findFirst({
        where: { name: { equals: input.name, mode: "insensitive" } },
      })
    )
      throw conflict("This equipment type already exists.");
    if (
      input.serviceId &&
      !(await tx.rentalService.findFirst({
        where: { id: input.serviceId, unit: { in: ["HOUR", "ACRE"] } },
      }))
    )
      throw invalid("Select an hourly or per-acre service.");
    const type = await tx.equipmentType.create({
      data: input,
      select: { id: true, name: true, serviceId: true },
    });
    await audit(tx, actor, type.id, "TYPE_CREATED");
    return type;
  }, serializable);
}

function validateMeter(isAttachment: boolean, input: CreateInput | EditInput) {
  if (isAttachment) {
    if (
      input.engineHours !== null ||
      input.lastServiceHours !== null ||
      input.intervalHours !== null
    )
      throw invalid("Attachments do not take engine readings.");
    return;
  }
  if (input.engineHours === null)
    throw invalid("A powered machine needs a meter reading.");
  const current = new Prisma.Decimal(input.engineHours);
  if (input.lastServiceHours && current.lt(input.lastServiceHours))
    throw invalid("Last service cannot exceed the meter.");
}

async function checkMeterChange(tx: Tx, asset: Asset, reading: string | null) {
  if (reading === null || asset.engineHours.eq(reading)) return;
  if (asset.engineHours.gt(reading))
    throw conflict("Engine hours cannot decrease.");
  const started = await tx.job.findFirst({
    where: {
      allocation: { equipmentId: asset.id },
      startMeter: { not: null },
      status: { not: "COMPLETED" },
    },
    select: { id: true },
  });
  if (started)
    throw conflict("Finish the open job before changing its machine meter.");
}

async function syncCompatibility(tx: Tx, asset: Asset, ids: string[]) {
  const before = asset.isAttachment
    ? asset.equipmentCompatibility_attachment.map((c) => c.machine.id)
    : asset.equipmentCompatibility_machine.map((c) => c.attachment.id);
  const add = ids.filter((id) => !before.includes(id));
  const remove = before.filter((id) => !ids.includes(id));
  if (!add.length && !remove.length) return;
  if (ids.includes(asset.id)) throw invalid("Self-attachment is not allowed.");
  if (add.length) {
    const valid = await tx.equipment.count({
      where: {
        id: { in: add },
        isAttachment: !asset.isAttachment,
        status: { not: "RETIRED" },
      },
    });
    if (valid !== add.length)
      throw invalid("Choose non-retired equipment of the opposite category.");
  }
  const pair = (id: string) =>
    asset.isAttachment
      ? { machineId: id, attachmentId: asset.id }
      : { machineId: asset.id, attachmentId: id };
  if (remove.length) {
    const used = await tx.resourceAllocation.findFirst({
      where: {
        status: "ACTIVE",
        OR: remove.map((id) => ({
          equipmentId: pair(id).machineId,
          attachmentId: pair(id).attachmentId,
        })),
      },
    });
    if (used)
      throw conflict("Release the assignment before unlinking this pair.");
    await tx.equipmentCompatibility.deleteMany({
      where: { OR: remove.map(pair) },
    });
  }
  if (add.length)
    await tx.equipmentCompatibility.createMany({ data: add.map(pair) });
  // Invalidate stale forms on the opposite end of each changed link.
  await tx.equipment.updateMany({
    where: { id: { in: [...add, ...remove] } },
    data: { updatedAt: new Date() },
  });
}

function profileOf(v: CreateInput | EditInput): ProfileInput {
  const { specifications, intervalHours, lastServiceHours, rate } = v;
  return { specifications, intervalHours, lastServiceHours, rate };
}
export async function create(input: CreateInput, actor: Account) {
  validateMeter(input.isAttachment, input);
  return db.$transaction(async (tx) => {
    const registration = input.registration || input.code;
    const profiles = await readProfiles(tx);
    if (
      [...profiles.values()].some((p) =>
        [registration, input.code].includes(p.code.toUpperCase()),
      ) ||
      (await tx.equipment.findFirst({
        where: {
          registration: { in: [registration, input.code], mode: "insensitive" },
        },
      }))
    )
      throw conflict("Equipment code or registration already in use.");
    if (!(await tx.equipmentType.findUnique({ where: { id: input.typeId } })))
      throw invalid("Unknown equipment type.");
    const created = await tx.equipment.create({
      data: {
        name: input.name,
        registration,
        typeId: input.typeId,
        isAttachment: input.isAttachment,
        engineHours: input.engineHours ?? 0,
      },
      select: equipmentSelect(),
    });
    await saveProfile(tx, created.id, input.code, profileOf(input), false);
    await syncCompatibility(tx, created, input.compatibleIds);
    await audit(tx, actor, created.id, "REGISTERED", undefined, {
      code: input.code,
      engineHours: input.engineHours,
    });
    return detail(tx, created.id, actor.role);
  }, serializable);
}

async function lockAsset(tx: Tx, id: string, updatedAt: string) {
  await tx.$queryRaw`SELECT id FROM "Equipment" WHERE id=${id}::uuid FOR UPDATE`;
  const item = await getAsset(tx, id);
  if (item.updatedAt.getTime() !== Date.parse(updatedAt))
    throw conflict("Equipment changed. Refresh before saving.");
  if (item.status === "RETIRED")
    throw conflict("Retired equipment cannot be modified.");
  return item;
}

export async function edit(id: string, input: EditInput, actor: Account) {
  return db.$transaction(async (tx) => {
    const asset = await lockAsset(tx, id, input.updatedAt);
    if (!asset.isAttachment)
      await checkMeterChange(tx, asset, input.engineHours);
    validateMeter(asset.isAttachment, input);
    const profiles = await readProfiles(tx);
    const previous = profiles.get(id);
    await syncCompatibility(tx, asset, input.compatibleIds);
    await saveProfile(
      tx,
      id,
      previous?.code ?? asset.registration,
      profileOf(input),
      !!previous,
    );
    await tx.equipment.update({
      where: { id },
      data: {
        name: input.name,
        engineHours: input.engineHours ?? undefined,
        updatedAt: new Date(),
      },
    });
    await audit(tx, actor, id, "UPDATED", undefined, {
      previousMeter: asset.engineHours.toFixed(),
      currentMeter: input.engineHours,
      compatibleIds: input.compatibleIds,
    });
    return detail(tx, id, actor.role);
  }, serializable);
}

type StatusChange =
  | z.infer<typeof statusInput>
  | (z.infer<typeof retireInput> & { status: "RETIRED" });

async function verifyReturn(tx: Tx, asset: Asset) {
  const id = asset.id;
  if (!["BREAKDOWN", "MAINTENANCE"].includes(asset.status))
    throw conflict("Only offline equipment can return to service.");
  const openIssue = await tx.equipment.findFirst({
    where: {
      id,
      OR: [
        {
          breakdown_equipment: {
            some: {
              OR: [
                { status: { not: "RESOLVED" } },
                { repairTask_breakdown: { some: { status: { not: "DONE" } } } },
              ],
            },
          },
        },
        {
          maintenanceRecord_equipment: {
            some: {
              OR: [
                { status: { not: "DONE" } },
                {
                  repairTask_maintenance: { some: { status: { not: "DONE" } } },
                },
              ],
            },
          },
        },
      ],
    },
    select: { id: true },
  });
  if (openIssue)
    throw conflict(
      "Resolve all open service and repair records before returning equipment to service.",
    );
}

export async function changeStatus(
  id: string,
  input: StatusChange,
  actor: Account,
) {
  return db.$transaction(async (tx) => {
    const asset = await lockAsset(tx, id, input.updatedAt);
    const next = input.status;
    if (next === "RETIRED") {
      if (!["AVAILABLE", "MAINTENANCE"].includes(asset.status))
        throw conflict(
          "Only available or maintenance equipment may be retired.",
        );
    } else if (next === "AVAILABLE") {
      await verifyReturn(tx, asset);
    } else if (asset.status !== "AVAILABLE") {
      throw conflict("Only idle equipment can be taken offline here.");
    }
    const obligations = await tx.resourceAllocation.findFirst({
      select: { id: true },
      where: {
        AND: [
          { OR: [{ equipmentId: id }, { attachmentId: id }] },
          {
            OR: [
              { status: "ACTIVE" },
              { job_allocation: { is: { status: { not: "COMPLETED" } } } },
            ],
          },
        ],
      },
    });
    if (obligations)
      throw conflict(
        "Release allocations and finish outstanding jobs before changing this status.",
      );
    await tx.equipment.update({ where: { id }, data: { status: next } });
    await audit(
      tx,
      actor,
      id,
      next === "RETIRED" ? "RETIRED" : "STATUS_CHANGED",
      input.reason,
      {
        previous: asset.status,
        current: next,
        verified: next === "AVAILABLE" && input.verified,
      },
    );
    return detail(tx, id, actor.role);
  }, serializable);
}

export async function updateMeter(
  id: string,
  input: z.infer<typeof meterInput>,
  actor: Account,
) {
  return db.$transaction(async (tx) => {
    const item = await lockAsset(tx, id, input.updatedAt);
    if (item.isAttachment)
      throw invalid("This attachment has no engine meter.");
    await checkMeterChange(tx, item, input.engineHours);
    if (item.engineHours.eq(input.engineHours))
      return detail(tx, id, actor.role);
    await tx.equipment.update({
      where: { id },
      data: { engineHours: input.engineHours },
    });
    await audit(tx, actor, id, "METER_RECORDED", undefined, {
      previous: item.engineHours.toFixed(),
      current: input.engineHours,
    });
    return detail(tx, id, actor.role);
  }, serializable);
}
