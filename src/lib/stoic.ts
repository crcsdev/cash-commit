// Conta STOIC via stoic-kit (copia em packages/stoic-kit, fonte da
// verdade no repo STOIC; atualize com `npm run sync:stoic-kit`).
// appId "cash-commit": o feedback e o data.json do sync moram na
// pasta cash-commit da conta do usuario no servidor.
import type { StoicConfigInput } from "stoic-kit";

export const stoicConfig: StoicConfigInput = {
  apiUrl: "https://stoic.crcs.pro/api",
  appId: "cash-commit",
  storageKeys: {
    token: "@cash-commit/stoic_token",
    username: "@cash-commit/stoic_username",
    themePreference: "@cash-commit/theme_preference",
  },
};
