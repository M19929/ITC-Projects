import type { NewAddressInput } from "@/types";

/** The demo parent's saved addresses (mock backend). */
export const SEED_ADDRESSES: (NewAddressInput & { id: string })[] = [
  { id: "a_home", street: "El-Bahr St.", buildingNumber: "12", city: "Tanta", postalCode: "31511" },
  { id: "a_family", street: "Smouha Square", buildingNumber: "45", apartmentNumber: "3", city: "Alexandria" },
];
