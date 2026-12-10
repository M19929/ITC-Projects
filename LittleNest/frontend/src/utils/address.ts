import type { Address, NewAddressInput, User } from "@/types";

/** A stored address (Identity API shape) plus its display fields. */
export function toAddress(
  a: NewAddressInput & { id: string; isUsedByOrder?: boolean },
  index: number,
  user: Pick<User, "name" | "phone"> | null,
): Address {
  return {
    ...a,
    label: index === 0 ? "Home" : `Address ${index + 1}`,
    recipient: user?.name ?? "LittleNest parent",
    line1: `${a.buildingNumber} ${a.street}${a.apartmentNumber ? `, Apt ${a.apartmentNumber}` : ""}`,
    phone: user?.phone ?? "",
    isDefault: index === 0,
  };
}
