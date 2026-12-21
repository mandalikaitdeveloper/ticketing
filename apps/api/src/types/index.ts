export type RequestUser = {
    id: string;
    role: string;
    perms: string[];
    email: string;
    is_system: boolean;
    fid?: string;
};

export type ApiResponse<T> =
    | { success: true; data: T }
    | { success: false; message: string; code: string };

export type { PaginatedResponse } from "@ticketing/shared";
