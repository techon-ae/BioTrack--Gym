import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { gymSetupApi, type SetupListKey } from "../services/gym-setup.service";
import { tr } from "@/i18n";

export const gymSetupKeys = {
  all: ["gym-setup"] as const,
  list: (key: SetupListKey) => ["gym-setup", key] as const,
};

type Api<K extends SetupListKey> = (typeof gymSetupApi)[K];
type ItemOf<K extends SetupListKey> = Awaited<ReturnType<Api<K>["list"]>>[number];
type InputOf<K extends SetupListKey> = Parameters<Api<K>["create"]>[0];

/**
 * One setup list (plans, plan groups, payment methods or discounts): the rows, and save and
 * delete with toasts. Any change refreshes every setup list, since they show each other's counts.
 */
export function useSetupList<K extends SetupListKey>(key: K, enabled = true) {
  const queryClient = useQueryClient();
  const api = gymSetupApi[key] as unknown as {
    list: () => Promise<ItemOf<K>[]>;
    create: (input: InputOf<K>) => Promise<{ message: string }>;
    update: (id: string, input: InputOf<K>) => Promise<{ message: string }>;
    remove: (id: string) => Promise<{ message: string }>;
  };
  const query = useQuery({ queryKey: gymSetupKeys.list(key), queryFn: api.list, enabled });
  const refresh = () => queryClient.invalidateQueries({ queryKey: gymSetupKeys.all });

  const save = useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: InputOf<K> }) => (id ? api.update(id, input) : api.create(input)),
    onSuccess: (res) => {
      toast.success(res.message);
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not save."))),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.remove(id),
    onSuccess: (res) => {
      toast.success(res.message);
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not delete."))),
  });

  return { items: query.data ?? [], isLoading: query.isLoading, save, remove };
}
