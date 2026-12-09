// Les deux habillages de Mello, pour l'essai A/B : « signal » (le nôtre) et « moby » (copie de Moby, provisoire).
export type Da = "signal" | "moby";
export const DA_COOKIE = "mello_da";
export const daOf = (v: string | undefined | null): Da => (v === "signal" ? "signal" : "moby");
export const MODEL_COOKIE = "mello_model";
