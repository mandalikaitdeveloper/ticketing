import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

export function PhotoViewerDialog({ name, url, failed, onRetry, onClose }: {
    name: string; url?: string; failed: boolean; onRetry: () => void; onClose: () => void;
}) {
    const [imageState, setImageState] = useState<"loading" | "ready" | "failed">("loading");
    const broken = failed || imageState === "failed";
    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="sm:max-w-3xl">
                <DialogHeader>
                    <DialogTitle className="break-all">{name}</DialogTitle>
                    <DialogDescription className="sr-only">Pratinjau lampiran foto</DialogDescription>
                </DialogHeader>
                {broken ? (
                    <div className="space-y-2">
                        <p role="alert">Foto tidak dapat dimuat. Tautan mungkin sudah habis.</p>
                        <Button type="button" variant="outline" onClick={() => { setImageState("loading"); onRetry(); }}>Coba Lagi</Button>
                    </div>
                ) : (
                    <>
                        {imageState === "loading" && <Skeleton className="h-56 w-full" />}
                        {url && <img src={url} alt={name} referrerPolicy="no-referrer"
                            className={imageState === "loading" ? "sr-only" : "mx-auto max-h-[65vh] max-w-full object-contain"}
                            onLoad={() => setImageState("ready")} onError={() => setImageState("failed")} />}
                    </>
                )}
                <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Tutup</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
