import React, { useEffect, useRef, useState } from "react";
import { Building2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, EmptyState, Input, Skeleton, toast } from "@biometric/ui";
import { COMPANY_FIELD_LIMITS, COMPANY_LOGO_TYPES, type CompanyDetails, type CompanyProfile } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { companyApi } from "../services/company.service";
import { tr } from "@/i18n";

const FIELDS: { key: keyof CompanyDetails; label: string; placeholder?: string; wide?: boolean }[] = [
  { key: "name", label: "Company name", wide: true },
  { key: "address", label: "Address", placeholder: "Building, street, area", wide: true },
  { key: "city", label: "City" },
  { key: "country", label: "Country" },
  { key: "phone", label: "Phone", placeholder: "+971 4 123 4567" },
  { key: "email", label: "Email", placeholder: "info@company.com" },
  { key: "website", label: "Website", placeholder: "www.company.com", wide: true },
];

const toForm = (p: CompanyProfile): Record<keyof CompanyDetails, string> => ({
  name: p.name,
  address: p.address ?? "",
  city: p.city ?? "",
  country: p.country ?? "",
  phone: p.phone ?? "",
  email: p.email ?? "",
  website: p.website ?? "",
});

/** Company admin: the name, contact details and logo that appear on reports and emails. */
export const CompanyProfileView: React.FC = () => {
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ["organization", "profile"], queryFn: companyApi.get });
  const [form, setForm] = useState<Record<keyof CompanyDetails, string> | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile.data) setForm(toForm(profile.data));
  }, [profile.data]);

  const saved = (data: CompanyProfile, message: string) => {
    queryClient.setQueryData(["organization", "profile"], data);
    toast.success(message);
  };
  const failed = (fallback: string) => (err: unknown) => toast.error(errorMessage(err, fallback));
  const save = useMutation({
    mutationFn: companyApi.save,
    onSuccess: (d) => saved(d, tr("Company profile saved.")),
    onError: failed(tr("Could not save the company profile.")),
  });
  const upload = useMutation({
    mutationFn: companyApi.uploadLogo,
    onSuccess: (d) => saved(d, tr("Logo saved.")),
    onError: failed(tr("Could not save the logo.")),
  });
  const remove = useMutation({
    mutationFn: companyApi.removeLogo,
    onSuccess: (d) => saved(d, tr("Logo removed.")),
    onError: failed(tr("Could not remove the logo.")),
  });

  if (profile.isError) {
    return (
      <Card>
        <EmptyState
          icon={Building2}
          title={tr("Could not load the company profile")}
          description={tr("Check your connection and try again.")}
          action={<Button size="sm" variant="outline" onClick={() => void profile.refetch()}>{tr("Try again")}</Button>}
        />
      </Card>
    );
  }
  if (!profile.data || !form) return <Skeleton className="h-96 max-w-3xl rounded-3xl" />;

  const changed = JSON.stringify(form) !== JSON.stringify(toForm(profile.data));
  const logoUrl = profile.data.logoUpdatedAt ? companyApi.logoUrl(profile.data.logoUpdatedAt) : null;

  return (
    <Card className="max-w-3xl space-y-6 p-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
          {logoUrl ? (
            <img src={logoUrl} alt={tr("Company logo")} className="h-full w-full object-contain p-1" />
          ) : (
            <Building2 className="h-8 w-8 text-ink-3" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">{tr("Logo")}</h2>
          <p className="mt-0.5 text-xs text-ink-2">{tr("PNG or JPEG, up to 1 MB. Printed on PDF reports.")}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" type="button" isLoading={upload.isPending} onClick={() => fileInput.current?.click()}>
              {logoUrl ? tr("Change logo") : tr("Upload logo")}
            </Button>
            {logoUrl && (
              <Button size="sm" variant="ghost" type="button" disabled={remove.isPending} onClick={() => remove.mutate()}>
                {tr("Remove")}
              </Button>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            aria-label={tr("Company logo file")}
            accept={COMPANY_LOGO_TYPES.join(",")}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload.mutate(file);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(form);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.key} className={f.wide ? "sm:col-span-2" : undefined}>
              <Input
                id={`company-${f.key}`}
                label={tr(f.label)}
                placeholder={f.placeholder && tr(f.placeholder)}
                required={f.key === "name"}
                maxLength={COMPANY_FIELD_LIMITS[f.key]}
                value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="sm" disabled={!changed || !form.name.trim()} isLoading={save.isPending}>
            {tr("Save changes")}
          </Button>
        </div>
      </form>
    </Card>
  );
};
