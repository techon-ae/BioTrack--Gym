import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ScanFace } from "lucide-react-native";
import { faceConsentText, type FaceClockInfo } from "@biometric/shared";
import { api, errorMessage } from "@/lib/api";
import { colors } from "@/theme";
import { Button, ListCard, Notice, Row, Sheet, T } from "./ui";

/** Shown to someone who agreed to the face check, so they can read it again or withdraw. */
export const FaceAgreement: React.FC = () => {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const status = useQuery({ queryKey: ["clock"], queryFn: () => api<{ face?: FaceClockInfo }>("/punches/mine/clock") });
  const withdraw = useMutation({
    mutationFn: () => api<FaceClockInfo>("/face/mine/consent", { method: "PUT", body: { agree: false } }),
    onSuccess: async () => {
      setOpen(false);
      await client.invalidateQueries({ queryKey: ["clock"] });
    },
  });
  const face = status.data?.face;
  if (!face?.consented) return null;

  return (
    <>
      <ListCard>
        <Row icon={ScanFace} title="Face check" subtitle="You agreed to it. Read or withdraw" onPress={() => setOpen(true)} />
      </ListCard>
      <Sheet visible={open} title="Face check" onClose={() => setOpen(false)}>
        <T color={colors.ink2}>{faceConsentText(face.selfieDays)}</T>
        <Notice message={withdraw.error ? errorMessage(withdraw.error) : null} />
        <Button label="Withdraw my agreement" variant="danger" loading={withdraw.isPending} onPress={() => withdraw.mutate()} />
        <Button label="Keep it" variant="outline" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
};
