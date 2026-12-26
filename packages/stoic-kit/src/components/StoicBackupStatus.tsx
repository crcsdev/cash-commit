// Linha de status do backup no perfil (trava contra backup
// recusado em silencio): logado, sempre mostra uma destas —
// "Backup salvo as HH:MM", "Backup falhando desde DD/MM" com
// motivo simples e botao Tentar de novo, pendente/salvando,
// conflito de outro aparelho, ou que ainda nao salvou neste
// aparelho. Le a instancia de sync registrada pelo app
// (createStoicData/useStoicData); app sem backup nao mostra nada.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  deriveStoicBackupDisplay,
  parseStoicBackupStatusRecord,
  type StoicBackupStatusRecord,
} from "../backupStatusLogic";
import {
  getStoicDataForApp,
  stoicBackupStatusKey,
  subscribeStoicDataRegistry,
  type StoicDataState,
} from "../data";
import { kitTranslate, stoicLocale } from "../i18n";
import { useStoic } from "../provider";
import { useStoicTheme } from "../theme";
import { StoicButton } from "./StoicButton";

const REASON_KEYS = {
  offline: "sem conexao",
  quota: "cota cheia",
  rejected: "servidor recusou",
  unknown: "motivo desconhecido",
} as const;

export function StoicBackupStatus() {
  const { client, language, signedIn } = useStoic();
  const { colors, spacing, fontFamily } = useStoicTheme();
  const appId = client.config.appId;
  const t = (pt: string, vars?: Record<string, string>) =>
    kitTranslate(language, pt, vars);
  const [retrying, setRetrying] = useState(false);
  const [persisted, setPersisted] =
    useState<StoicBackupStatusRecord | null>(null);

  const data = useSyncExternalStore(
    subscribeStoicDataRegistry,
    () => getStoicDataForApp(appId),
    () => getStoicDataForApp(appId),
  );
  const state: StoicDataState<unknown> | null = useSyncExternalStore(
    data ? data.subscribe : () => () => {},
    data ? data.getState : () => null,
    data ? data.getState : () => null,
  );

  useEffect(() => {
    if (data) {
      void data.refresh();
      return;
    }
    // Sem instancia viva (app ainda nao criou o sync): mostra o
    // registro guardado, se existir. Sem registro, sem linha.
    let alive = true;
    AsyncStorage.getItem(stoicBackupStatusKey(appId))
      .then((raw) => {
        if (alive && raw) setPersisted(parseStoicBackupStatusRecord(raw));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data, appId]);

  if (!signedIn) return null;

  const lastSyncedAt = state?.lastSyncedAt ?? persisted?.lastSuccessAt ?? null;
  const failingSince = state?.failingSince ?? persisted?.failingSince ?? null;
  const failureReason =
    state?.failureReason ?? persisted?.failureReason ?? null;
  if (!data && !persisted) return null;

  const kind = deriveStoicBackupDisplay({
    status: state?.status ?? (failingSince ? "error" : "idle"),
    lastSyncedAt,
    pendingSince: state?.pendingSince ?? null,
    failingSince,
    failureReason,
    hasConflict: state?.conflict != null,
  });

  const locale = stoicLocale(language);
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(iso));
  const dayMonth = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "2-digit",
    }).format(new Date(iso));
  const isToday = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  };

  let line: string;
  let alert = false;
  switch (kind) {
    case "ok":
      line =
        lastSyncedAt && isToday(lastSyncedAt)
          ? t("Backup salvo as {time}", { time: time(lastSyncedAt) })
          : t("Backup salvo em {date} as {time}", {
              date: lastSyncedAt ? dayMonth(lastSyncedAt) : "",
              time: lastSyncedAt ? time(lastSyncedAt) : "",
            });
      break;
    case "failing":
      alert = true;
      line = t("Backup falhando desde {date} ({reason})", {
        date: failingSince ? dayMonth(failingSince) : "",
        reason: t(REASON_KEYS[failureReason ?? "unknown"]),
      });
      break;
    case "pending":
      line = t("Backup pendente, salvando em breve...");
      break;
    case "saving":
      line = t("Salvando backup...");
      break;
    case "conflict":
      alert = true;
      line = t("Backup pausado: ha uma versao mais nova em outro aparelho.");
      break;
    default:
      line = t("Backup ainda nao foi salvo neste aparelho.");
  }

  const showRetry =
    data !== null && (kind === "failing" || kind === "never" || kind === "pending");

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.row}>
        <View
          style={[
            styles.dot,
            {
              backgroundColor: alert
                ? colors.danger
                : kind === "ok"
                  ? colors.text
                  : colors.textSecondary,
              borderColor: colors.border,
            },
          ]}
        />
        <Text
          accessibilityRole={alert ? "alert" : undefined}
          accessibilityLiveRegion="polite"
          style={{
            color: alert ? colors.danger : colors.text,
            fontFamily,
            fontSize: 14,
            flex: 1,
          }}
        >
          {line}
        </Text>
      </View>
      {showRetry ? (
        <StoicButton
          title={t(retrying ? "Tentando..." : "Tentar de novo")}
          variant="secondary"
          loading={retrying}
          disabled={retrying}
          accessibilityLabel={t("Tentar de novo")}
          onPress={async () => {
            if (!data || retrying) return;
            setRetrying(true);
            try {
              await data.retryBackup();
            } finally {
              setRetrying(false);
            }
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 24 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    alignSelf: "center",
  },
});
