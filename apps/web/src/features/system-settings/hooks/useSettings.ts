import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { tr } from "@/i18n";
import { settingsApi } from "../services/settings.service";
import type { SystemSettings, SystemSettingsInput, WhatsAppSettings, WhatsAppSettingsInput } from "../services/settings.types";

const SYSTEM_KEY = ["settings", "system"] as const;
const WHATSAPP_KEY = ["settings", "whatsapp"] as const;

export function useSystemSettings() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: SYSTEM_KEY, queryFn: settingsApi.getSystem });
  const save = useMutation({
    mutationFn: (input: SystemSettingsInput) => settingsApi.saveSystem(input),
    onSuccess: (data: SystemSettings) => {
      client.setQueryData(SYSTEM_KEY, data);
      toast.success(tr("Settings saved."));
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not save the settings."))),
  });
  return { settings: query.data, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch, save };
}

export function useWhatsAppSettings() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: WHATSAPP_KEY, queryFn: settingsApi.getWhatsApp });
  const save = useMutation({
    mutationFn: (input: WhatsAppSettingsInput) => settingsApi.saveWhatsApp(input),
    onSuccess: (data: WhatsAppSettings) => {
      client.setQueryData(WHATSAPP_KEY, data);
      toast.success(tr("WhatsApp settings saved."));
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not save the WhatsApp settings."))),
  });
  return { settings: query.data, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch, save };
}

/** A copy of the saved settings to edit; it follows a new save and reports whether it differs. */
export function useDraft<T>(saved: T | undefined) {
  const [draft, setDraft] = useState<T | undefined>(saved);
  useEffect(() => setDraft(saved), [saved]);
  const changed = draft !== undefined && saved !== undefined && JSON.stringify(draft) !== JSON.stringify(saved);
  return { draft, setDraft, changed, reset: () => setDraft(saved) };
}
