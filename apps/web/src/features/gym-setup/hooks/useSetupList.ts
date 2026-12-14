import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { gymSetupApi, type SetupListKey } from "../services/gym-setup.service";
import { tr } from "@/i18n";

export const gymSetupKeys = {
  all: ["gym-setup"] as const,
  list: (key: SetupListKey) => ["gym-setup", key] as const,
};

/** A short list with add, change and delete, as the setup screens use it. */
export interface CrudApi<Item, Input> {
  list: () => Promise<Item[]>;
  create: (input: Input) => Promise<{ message: string }>;
  update: (id: string, input: Input) => Promise<{ message: string }>;
  remove: (id: string) => Promise<{ message: string }>;
}

/**
 * Rows of one short list, and save and delete with toasts. A change refreshes every query
 * under `refreshKey`, since related lists show each other's counts.
 */
export function useCrudList<Item, Input>(queryKey: readonly unknown[], refreshKey: readonly unknown[], api: CrudApi<Item, Input>, enabled = true) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey, queryFn: api.list, enabled });
  const refresh = () => queryClient.invalidateQueries({ queryKey: refreshKey });

  const save = useMutation({
    mutationFn: ({ id, input }: { id: string | null; input: Input }) => (id ? api.update(id, input) : api.create(input)),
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

type Api<K extends SetupListKey> = (typeof gymSetupApi)[K];
type ItemOf<K extends SetupListKey> = Awaited<ReturnType<Api<K>["list"]>>[number];
type InputOf<K extends SetupListKey> = Parameters<Api<K>["create"]>[0];

/** One gym setup list: plans, plan groups, payment methods or discounts. */
export function useSetupList<K extends SetupListKey>(key: K, enabled = true) {
  return useCrudList<ItemOf<K>, InputOf<K>>(gymSetupKeys.list(key), gymSetupKeys.all, gymSetupApi[key] as unknown as CrudApi<ItemOf<K>, InputOf<K>>, enabled);
}
