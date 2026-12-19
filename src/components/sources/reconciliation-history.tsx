/**
 * ReconciliationHistory — a sheet listing all past reconciliations for one source.
 *
 * Shows date, previous balance → entered balance, difference (with sign and colour),
 * and any note attached to the reconciliation. Opens from the source card in the
 * Sources screen.
 */
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { AppIcon } from "@/components/ui/app-icon";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ModalFormScaffold } from "@/components/ui/modal-sheet";
import { SectionHeader } from "@/components/ui/section-header";
import { ErrorCard, LoadingCard } from "@/components/ui/state-cards";
import { Spacing } from "@/constants/theme";
import { usePrivacy } from "@/contexts/privacy-context";
import { useDatabase } from "@/database/database-provider";
import {
  createReconciliationRepository,
  type Reconciliation,
} from "@/database/repositories/reconciliations";
import { useTheme } from "@/hooks/use-theme";
import { formatIsoDateMedium } from "@/lib/date";
import { MASKED_AMOUNT } from "@/lib/money";

import { ThemedText } from "../themed-text";

type ReconciliationHistoryProps = {
  sourceId: string;
  sourceName: string;
  currencyCode: string;
  onClose: () => void;
};

export function ReconciliationHistory({
  sourceId,
  sourceName,
  currencyCode,
  onClose,
}: ReconciliationHistoryProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount, formatSignedAmount } = usePrivacy();
  const client = useDatabase();
  const repository = useMemo(() => createReconciliationRepository(client), [client]);

  const [records, setRecords] = useState<Reconciliation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    repository
      .list(sourceId)
      .then((list) => {
        if (!active) return;
        setRecords(list);
        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoadError(
          cause instanceof Error
            ? cause.message
            : "Unable to load reconciliation history.",
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
    // repository is recreated only when client changes; sourceId is stable per open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId]);

  return (
    <ModalFormScaffold
      title="Reconciliation history"
      subtitle={sourceName}
      keyboardAvoiding={false}
      onClose={onClose}>
      {/* ── Loading / error ── */}
      {isLoading ? (
        <LoadingCard message="Loading history…" />
      ) : loadError ? (
        <ErrorCard message={loadError} />
      ) : (
        <>
          <SectionHeader
            title="Past reconciliations"
            subtitle={`${records.length} record${records.length === 1 ? "" : "s"}`}
          />

          {records.length === 0 ? (
            <EmptyState
              title="No reconciliations yet"
              description="Balance updates and cash counts for this source will appear here."
            />
          ) : (
            <Card style={styles.listCard}>
              {records.map((rec, index) => {
                const diff = rec.differenceMinor;
                const diffColor =
                  diff > 0
                    ? "positive"
                    : diff < 0
                      ? "destructive"
                      : "textSecondary";
                const diffSign = diff > 0 ? "+" : diff < 0 ? "−" : "";
                const isLast = index === records.length - 1;

                return (
                  <View
                    key={rec.id}
                    style={[
                      styles.row,
                      !isLast && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: theme.border,
                      },
                    ]}
                  >
                    {/* Left: date + balances + note */}
                    <View style={styles.rowLeft}>
                      <ThemedText type="smallBold">
                        {formatIsoDateMedium(rec.createdAt)}
                      </ThemedText>

                      <View style={styles.balanceRow}>
                        <ThemedText
                          type="small"
                          themeColor="textSecondary"
                          style={styles.tabularAmount}
                          accessibilityLabel={
                            isPrivacyEnabled ? "Amount hidden" : undefined
                          }
                        >
                          {formatAmount(
                            rec.previousBalanceMinor,
                            currencyCode,
                          )}
                        </ThemedText>
                        <AppIcon name="arrow-right" size={14} colorKey="textSecondary" />
                        <ThemedText
                          type="small"
                          style={styles.tabularAmount}
                          accessibilityLabel={
                            isPrivacyEnabled ? "Amount hidden" : undefined
                          }
                        >
                          {formatAmount(
                            rec.enteredBalanceMinor,
                            currencyCode,
                          )}
                        </ThemedText>
                      </View>

                      {rec.reason ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          {rec.reason}
                        </ThemedText>
                      ) : null}
                    </View>

                    {/* Right: difference */}
                    <View style={styles.diffCol}>
                      <ThemedText
                        type="smallBold"
                        themeColor={diffColor}
                        style={styles.tabularAmount}
                        accessibilityLabel={
                          isPrivacyEnabled ? "Amount hidden" : undefined
                        }
                      >
                        {isPrivacyEnabled
                          ? MASKED_AMOUNT
                          : diff === 0
                            ? "No change"
                            : formatSignedAmount(
                                Math.abs(diff),
                                currencyCode,
                                diffSign,
                              )}
                      </ThemedText>
                      {diff !== 0 && (
                        <ThemedText type="small" themeColor="textSecondary">
                          {diff > 0 ? "credited" : "debited"}
                        </ThemedText>
                      )}
                    </View>
                  </View>
                );
              })}
            </Card>
          )}
        </>
      )}
    </ModalFormScaffold>
  );
}

const styles = StyleSheet.create({
  listCard: { padding: 0, gap: 0, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.three,
    padding: Spacing.three,
  },
  rowLeft: { flex: 1, gap: Spacing.one },
  balanceRow: { flexDirection: "row", alignItems: "center", gap: Spacing.one + 2 },
  diffCol: { alignItems: "flex-end", gap: Spacing.half },
  tabularAmount: { fontVariant: ["tabular-nums"] },
});
