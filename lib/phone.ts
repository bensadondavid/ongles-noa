export const supportedPhoneCountries = ["IL", "FR"] as const;

export type SupportedPhoneCountry = (typeof supportedPhoneCountries)[number];

const callingCodes: Record<SupportedPhoneCountry, string> = {
  IL: "972",
  FR: "33",
};

export function normalizePhoneNumber(
  phone: string,
  phoneCountry: SupportedPhoneCountry,
) {
  let normalized = phone.trim().replace(/^whatsapp:/i, "");
  normalized = normalized.replace(/[\s().-]/g, "");

  if (normalized.startsWith("00")) {
    normalized = normalized.slice(2);
  } else if (normalized.startsWith("+")) {
    normalized = normalized.slice(1);
  } else {
    normalized = normalized.replace(/^0/, "");
    normalized = `${callingCodes[phoneCountry]}${normalized}`;
  }

  if (!/^[1-9]\d{6,14}$/.test(normalized)) {
    throw new Error(
      "Le numéro de téléphone doit être au format international E.164",
    );
  }

  return `+${normalized}`;
}

// Store exactly the number covered by consent, independently of the profile.
export function normalizeWaitlistPhone(value: string) {
  const compact = value.replace(/[\s().-]/g, "");
  const digits = compact.startsWith("00")
    ? compact.slice(2)
    : compact.startsWith("+")
      ? compact.slice(1)
      : /^0[2-9]\d{7,8}$/.test(compact)
        ? "972" + compact.slice(1)
        : compact;
  if (
    !/^[1-9]\d{7,14}$/.test(digits) ||
    (digits.startsWith("972") &&
      !/^972(?:[57]\d{8}|[23489]\d{7})$/.test(digits)) ||
    (digits.startsWith("33") && !/^33[1-9]\d{8}$/.test(digits)) ||
    !/^(?:\+|00|972|33|0[2-9])/.test(compact)
  )
    throw new Error("Invalid WhatsApp number");
  return digits;
}
