"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ImageUp, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { removeLogoAction, setLogoAction } from "../actions";

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/**
 * Upload / replace / remove the workspace logo (admins only — Storage RLS enforces it).
 * Files go straight from the browser to the private "org-logos" bucket under the
 * organization's folder, then the server action records the path.
 */
export function LogoUploader({
  organizationId,
  currentUrl,
  organizationName,
}: {
  organizationId: string;
  currentUrl: string | null;
  organizationName: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentUrl);
  const [busy, setBusy] = useState(false);
  const [removing, startRemove] = useTransition();
  const [dragging, setDragging] = useState(false);

  const upload = async (file: File) => {
    const ext = TYPES[file.type];
    if (!ext) return void toast.error("Use a PNG, JPG or WebP image.");
    if (file.size > MAX_BYTES) return void toast.error("That image is over 2 MB. Please use a smaller file.");

    setBusy(true);
    const localPreview = URL.createObjectURL(file);
    setPreview(localPreview);
    try {
      const path = `${organizationId}/logo-${Date.now()}.${ext}`;
      const supabase = createClient();
      const { error } = await supabase.storage
        .from("org-logos")
        .upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false });
      if (error) throw new Error(error.message);

      const result = await setLogoAction(path);
      if (!result.ok) throw new Error(result.message);
      toast.success(result.message);
      router.refresh();
    } catch (err) {
      console.error("Logo upload failed", err);
      toast.error(err instanceof Error && err.message ? err.message : "Couldn't upload the logo. Try again.");
      setPreview(currentUrl);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = () =>
    startRemove(async () => {
      const result = await removeLogoAction();
      if (!result.ok) return void toast.error(result.message);
      toast.success(result.message);
      setPreview(null);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) void upload(file);
        }}
        disabled={busy}
        aria-label={preview ? "Replace logo" : "Upload logo"}
        className={cn(
          "relative grid h-24 w-full place-items-center overflow-hidden rounded-xl border-2 border-dashed bg-muted/30 transition-colors hover:border-primary hover:bg-primary/5 sm:w-48",
          dragging && "border-primary bg-primary/5"
        )}
      >
        {preview ? (
          <Image src={preview} alt={`${organizationName} logo`} width={160} height={64} unoptimized className="max-h-16 w-auto max-w-[160px] object-contain" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
            <ImageUp className="size-6" />
            Drop or click to upload
          </span>
        )}
        {busy ? (
          <span className="absolute inset-0 grid place-items-center bg-background/70">
            <Loader2 className="size-5 animate-spin" />
          </span>
        ) : null}
      </button>

      <div className="space-y-2 text-sm">
        <p className="text-muted-foreground">PNG, JPG or WebP, up to 2 MB. A square or wide logo with a transparent background looks best.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="lg" onClick={() => inputRef.current?.click()} disabled={busy}>
            <ImageUp /> {preview ? "Replace logo" : "Upload logo"}
          </Button>
          {preview && currentUrl ? (
            <Button type="button" variant="ghost" size="lg" onClick={remove} disabled={busy || removing}>
              {removing ? <Loader2 className="animate-spin" /> : <Trash2 />} Remove
            </Button>
          ) : null}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
