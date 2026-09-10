"use client";

import type { MediaUploadQuery } from "@jewellery/contracts";
import { useState } from "react";

import { deleteAdminMedia, uploadAdminMedia } from "../../lib/admin-api-client";

type MediaUploadFieldProps = Readonly<{
  allowDelete?: boolean;
  context: MediaUploadQuery["context"];
  disabled?: boolean;
  label: string;
  onUploaded: (url: string, replacedUrl?: string) => void;
}>;

export function MediaUploadField({ allowDelete = true, context, disabled = false, label, onUploaded }: MediaUploadFieldProps) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [asset, setAsset] = useState<Readonly<{ id: string; url: string }>>();

  return (
    <div className="media-upload-field">
      <label>
        {label}
        <input
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled || working}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file === undefined) return;
            setWorking(true);
            setError(undefined);
            void uploadAdminMedia(file, context)
              .then((uploaded) => {
                setAsset({ id: uploaded.mediaAssetId, url: uploaded.url });
                onUploaded(uploaded.url);
              })
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Image upload failed."))
              .finally(() => setWorking(false));
          }}
          type="file"
        />
      </label>
      {asset === undefined || !allowDelete ? null : (
        <button
          disabled={disabled || working}
          onClick={() => {
            setWorking(true);
            void deleteAdminMedia(asset.id)
              .then(() => {
                setAsset(undefined);
                onUploaded("", asset.url);
              })
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Image deletion failed."))
              .finally(() => setWorking(false));
          }}
          type="button"
        >
          Delete uploaded asset
        </button>
      )}
      {working ? <span aria-live="polite">Working...</span> : null}
      {error === undefined ? null : <span role="alert">{error}</span>}
    </div>
  );
}
