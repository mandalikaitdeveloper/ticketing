import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RequestTargetDefaultDTO, ResponseTargetDefaultDTO } from "@ticketing/shared/ticket/target-default/target-default.schema";
import { useSetAtom } from "jotai";
import { ApiClientError } from "@/lib/api";
import { notificationAtom } from "@/shared/store";
import { TARGET_SUGGESTION_KEY } from "../ticket.queries";
import { targetDefaultQueries } from "./target-default.queries";
import * as service from "./target-default.service";

export const useTargetDefaults = () => useQuery(targetDefaultQueries.detail());

export function useFormTargetDefaults() {
    const client = useQueryClient();
    const notify = useSetAtom(notificationAtom);
    return useMutation<ResponseTargetDefaultDTO, ApiClientError, RequestTargetDefaultDTO>({
        mutationFn: (body) => service.save(body),
        throwOnError: (error) => error.status === 403,
        onSuccess: (values) => {
            client.setQueryData(targetDefaultQueries.detail().queryKey, values);
            void client.invalidateQueries({ queryKey: TARGET_SUGGESTION_KEY });
            notify({ title: "Target Bawaan", message: "Target bawaan disimpan" });
        },
    });
}
