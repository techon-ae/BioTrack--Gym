import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import {
  devicesApi,
  type DeviceItem,
  type DevicePayload,
} from "../services/devices.service";
import type { DeviceSecretReveal } from "../components/DeviceSecretModal";
import { useDevicesLive } from "./useDevicesLive";
import type { BranchItem } from "../../organization/services/organization.service";
import { tr } from "@/i18n";

export const devicesKeys = {
  all: ["devices"] as const,
};

const EMPTY_DEVICE: DevicePayload = {
  name: "",
  serialNumber: "",
  ipAddress: "",
  branchId: "",
  deviceType: "BOTH",
  connectionMode: "PUSH",
  brand: "ZKTECO",
  devicePassword: "",
  port: 4370,
  importUsers: true,
};

interface UseDevicesOptions {
  /** Only fetch when the user may manage devices. */
  enabled: boolean;
  /** Branch Admins can only manage their own branch ("" = unrestricted). */
  /** Branches where devices may be added or changed (null = all). */
  writableBranchIds: string[] | null;
  branches: BranchItem[];
  /** Header branch filter ("ALL" or a branch name/id) and its resolved branch id. */
  selectedBranch: string;
  activeBranchId: string | null;
  searchQuery: string;
}

/**
 * Everything the Devices screen needs: the cached device list, the filtered view,
 * the add/edit form and the delete confirmation. Server state lives in TanStack
 * Query; only the modal/form state is local.
 */
export function useDevices({
  enabled,
  writableBranchIds,
  branches,
  selectedBranch,
  activeBranchId,
  searchQuery,
}: UseDevicesOptions) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: devicesKeys.all,
    queryFn: devicesApi.getDevices,
    enabled,
    // Online / offline is judged from "last seen", which moves every 20 seconds.
    refetchInterval: enabled ? 10_000 : false,
  });

  useDevicesLive(enabled, devicesKeys.all);

  useEffect(() => {
    if (query.error) toast.error(errorMessage(query.error, tr("Failed to load devices.")));
  }, [query.error]);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<DevicePayload>(EMPTY_DEVICE);
  const [deletingDevice, setDeletingDevice] = useState<DeviceItem | null>(null);
  const [secretReveal, setSecretReveal] = useState<DeviceSecretReveal | null>(null);

  const saveMutation = useMutation({
    mutationFn: (payload: DevicePayload): Promise<{ message: string; device: DeviceItem; secret?: string }> =>
      editingId ? devicesApi.updateDevice(editingId, payload) : devicesApi.createDevice(payload),
    onSuccess: (res) => {
      toast.success(res.message);
      setIsFormOpen(false);
      if (res.secret) {
        setSecretReveal({
          deviceName: res.device.name,
          serialNumber: res.device.serialNumber,
          secret: res.secret,
        });
      }
      queryClient.invalidateQueries({ queryKey: devicesKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to save device."))),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => devicesApi.deleteDevice(id),
    onSuccess: (res) => {
      toast.info(res.message);
      setDeletingDevice(null);
      queryClient.invalidateQueries({ queryKey: devicesKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to delete device."))),
  });

  const rotateMutation = useMutation({
    mutationFn: (device: DeviceItem) =>
      devicesApi.rotateSecret(device.id).then((res) => ({ res, device })),
    onSuccess: ({ res, device }) => {
      toast.success(res.message);
      setSecretReveal({
        deviceName: device.name,
        serialNumber: device.serialNumber,
        secret: res.secret,
      });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to issue a new secret."))),
  });

  const allDevices = useMemo(() => query.data ?? [], [query.data]);

  const devices = useMemo(() => {
    let list = allDevices;
    if (selectedBranch !== "ALL" && activeBranchId) {
      list = list.filter((d) => d.branchId === activeBranchId);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.serialNumber.toLowerCase().includes(q) ||
          (d.ipAddress || "").toLowerCase().includes(q) ||
          d.branchName.toLowerCase().includes(q),
      );
    }
    return list;
  }, [allDevices, selectedBranch, activeBranchId, searchQuery]);

  const formBranches = useMemo(
    () => (writableBranchIds ? branches.filter((b) => writableBranchIds.includes(b.id)) : branches),
    [branches, writableBranchIds],
  );

  // A person who can add to only one active branch gets it picked already.
  const openBranches = formBranches.filter((b) => b.isActive);
  const onlyBranch = openBranches.length === 1 ? openBranches[0] : null;

  const openCreate = () => {
    setEditingId(null);
    setFormData({
      ...EMPTY_DEVICE,
      branchId: onlyBranch?.id ?? (writableBranchIds?.length === 1 ? writableBranchIds[0] : activeBranchId || ""),
    });
    setIsFormOpen(true);
  };

  const openEdit = (d: DeviceItem) => {
    setEditingId(d.id);
    setFormData({
      name: d.name,
      serialNumber: d.serialNumber,
      ipAddress: d.ipAddress || "",
      branchId: d.branchId,
      deviceType: d.deviceType,
      connectionMode: d.connectionMode,
      brand: d.protocol?.startsWith("TIMMY") ? "TIMMY" : "ZKTECO",
      devicePassword: "",
      port: d.port,
      importUsers: d.importUsers ?? true,
      areaId: d.areaId ?? "",
    });
    setIsFormOpen(true);
  };

  const submitForm = (e: FormEvent) => {
    e.preventDefault();
    if (
      !formData.name.trim() ||
      !formData.serialNumber.trim() ||
      !formData.branchId
    ) {
      toast.error(tr("Device name, serial number and branch are required."));
      return;
    }
    if (formData.connectionMode === "PULL" && !formData.ipAddress?.trim()) {
      toast.error(tr("A device the server reads needs its IP address."));
      return;
    }
    saveMutation.mutate({
      ...formData,
      name: formData.name.trim(),
      serialNumber: formData.serialNumber.trim(),
      ipAddress: formData.ipAddress?.trim() ?? "",
    });
  };

  const confirmDelete = () => {
    if (deletingDevice) deleteMutation.mutate(deletingDevice.id);
  };

  return {
    /** Devices after the branch and search filters. */
    devices,
    /** Every device, before any filter (sidebar badge). */
    allDevices,
    isLoading: query.isLoading,
    openCreate,
    openEdit,
    requestDelete: setDeletingDevice,
    /** Issues a new secret for a device (shown once in <DeviceSecretModal />). */
    rotateSecret: (device: DeviceItem) => rotateMutation.mutate(device),
    /** Props for <DeviceSecretModal />. */
    secretModal: { reveal: secretReveal, onClose: () => setSecretReveal(null) },
    /** Props for <DeviceFormModal />. */
    formModal: {
      open: isFormOpen,
      onOpenChange: setIsFormOpen,
      mode: editingId ? ("edit" as const) : ("create" as const),
      deviceData: formData,
      onDataChange: setFormData,
      branchesList: formBranches,
      onSubmit: submitForm,
      isLoading: saveMutation.isPending,
    },
    /** Props for <DeleteDeviceModal />. */
    deleteModal: {
      open: !!deletingDevice,
      onOpenChange: (open: boolean) => {
        if (!open) setDeletingDevice(null);
      },
      device: deletingDevice,
      onConfirm: confirmDelete,
      isLoading: deleteMutation.isPending,
    },
  };
}
