import { ApiClientError } from "@/lib/api";
import { isHttpUrl } from "@/lib/safe-url";

export function safeAttachmentUrl(raw: string, pageProtocol = window.location.protocol): string {
    if (!isHttpUrl(raw)) throw new ApiClientError(502, "Tautan unduhan lampiran tidak aman.");
    const url = new URL(raw);
    if (url.username || url.password || (url.protocol !== "https:" && pageProtocol !== "http:")) {
        throw new ApiClientError(502, "Tautan unduhan lampiran tidak aman.");
    }
    return url.href;
}

export function downloadAttachment(url: string, name: string) {
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.rel = "noopener noreferrer";
    link.referrerPolicy = "no-referrer";
    link.click();
}
