import type { Prisma } from "@prisma/client";
import { HttpError } from "../../utils/http.js";
import { id } from "@agriflow/shared";
import { profileInput, type ProfileInput } from "./fleet.validation.js";

// Fleet-owned per-asset configuration. Only this adapter knows the storage key.
const prefix = "fleet.asset.v1.";
const config = profileInput.extend({ equipmentId: id });
export type AssetProfile = ProfileInput & { code: string };
export type Profiles = Map<string, AssetProfile>;

export async function readProfiles(
  tx: Prisma.TransactionClient,
): Promise<Profiles> {
  const settings = await tx.systemSetting.findMany({
    where: { key: { startsWith: prefix } },
    select: { key: true, value: true },
  });
  const profiles: Profiles = new Map();
  for (const setting of settings) {
    const parsed = config.safeParse(setting.value);
    if (!parsed.success || profiles.has(parsed.data.equipmentId))
      throw new HttpError(
        409,
        "INVALID_FLEET_SETTING",
        "An equipment profile is invalid or duplicated. Ask the owner to review the Fleet settings.",
      );
    const { equipmentId, ...values } = parsed.data;
    profiles.set(equipmentId, {
      ...values,
      code: setting.key.slice(prefix.length),
    });
  }
  return profiles;
}

export async function saveProfile(
  tx: Prisma.TransactionClient,
  equipmentId: string,
  code: string,
  profile: ProfileInput,
  exists: boolean,
) {
  const key = prefix + code;
  const value = config.parse({ ...profile, equipmentId });
  if (exists) {
    await tx.systemSetting.update({ where: { key }, data: { value } });
  } else {
    await tx.systemSetting.create({
      data: {
        key,
        value,
        description:
          "Fleet specifications, maintenance and rental configuration",
      },
    });
  }
}
