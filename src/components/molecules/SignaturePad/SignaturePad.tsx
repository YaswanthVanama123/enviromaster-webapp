import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faUpload, faTrashCan, faBookmark } from "@fortawesome/free-solid-svg-icons";
import { Button } from "../../atoms/Button";
import { Input } from "../../atoms/Input";
import {
  trimSignature,
  prepareUploadedSignature,
  renderTypedSignature,
} from "../../../utils/signatureImage";
import { signatureApi, type SavedSignature } from "../../../backendservice/api/signatureApi";

export type SignatureDraftMethod = "draw" | "type" | "upload" | "saved";

export interface SignatureDraft {
  method: SignatureDraftMethod;
  dataUrl: string | null;
  uploadDataUrl: string | null;
  savedImageDataUrl: string | null;
  typedName: string;
  typedFontFamily: string;
}

export const SIGNATURE_FONTS: { id: string; family: string }[] = [
  { id: "script", family: '"Brush Script MT", "Segoe Script", "Bradley Hand", cursive' },
  { id: "roundhand", family: '"Snell Roundhand", "Apple Chancery", "Palatino Linotype", cursive' },
  { id: "handwriting", family: '"Lucida Handwriting", "Segoe Print", "Comic Sans MS", cursive' },
];

export function createSignatureDraft(defaultName = ""): SignatureDraft {
  return {
    method: "type",
    dataUrl: null,
    uploadDataUrl: null,
    savedImageDataUrl: null,
    typedName: defaultName,
    typedFontFamily: SIGNATURE_FONTS[0].family,
  };
}

export function isSignatureDraftComplete(draft: SignatureDraft): boolean {
  if (draft.method === "draw") return !!draft.dataUrl;
  if (draft.method === "upload") return !!draft.uploadDataUrl;
  if (draft.method === "saved") return !!draft.savedImageDataUrl;
  return draft.typedName.trim().length > 0;
}

export function signatureDraftImage(draft: SignatureDraft): string | undefined {
  if (draft.method === "draw") return draft.dataUrl ?? undefined;
  if (draft.method === "upload") return draft.uploadDataUrl ?? undefined;
  if (draft.method === "saved") return draft.savedImageDataUrl ?? undefined;
  return renderTypedSignature(draft.typedName, draft.typedFontFamily) ?? undefined;
}

export interface SignaturePadProps {
  value: SignatureDraft;
  onChange: (draft: SignatureDraft) => void;
  disabled?: boolean;
  /** Hides the internal "Saved" browse tab — use when the surrounding page
   * already has its own saved-signatures library UI, so the two don't show
   * a confusing duplicate "Saved Signatures" label side by side. */
  hideSavedTab?: boolean;
  /** Called right after a new signature is successfully saved to the library. */
  onSaved?: (signature: SavedSignature) => void;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  value,
  onChange,
  disabled = false,
  hideSavedTab = false,
  onSaved,
}) => {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [saveLabel, setSaveLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (hideSavedTab) return;
    let cancelled = false;
    setSavedLoading(true);
    signatureApi
      .listSaved()
      .then((signatures) => {
        if (!cancelled) setSavedSignatures(signatures);
      })
      .catch((err) => {
        if (!cancelled) {
          setSavedError(err instanceof Error ? err.message : t("signatures.pad.savedLoadFailed"));
        }
      })
      .finally(() => {
        if (!cancelled) setSavedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t, hideSavedTab]);

  const canSaveCurrent =
    value.method !== "saved" && isSignatureDraftComplete(value);

  const saveCurrentSignature = async () => {
    const image = signatureDraftImage(value);
    const label = saveLabel.trim();
    if (!image || !label) return;
    setSaving(true);
    setSaveError(null);
    try {
      const created = await signatureApi.createSaved({
        label,
        method: value.method === "saved" ? "draw" : value.method,
        signatureImage: image,
        typedName: value.method === "type" ? value.typedName.trim() : undefined,
        typedFontFamily: value.method === "type" ? value.typedFontFamily : undefined,
      });
      setSavedSignatures((prev) => [created, ...prev]);
      setSaveLabel("");
      onSaved?.(created);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t("signatures.pad.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const useSavedSignature = (signature: SavedSignature) => {
    onChange({ ...value, method: "saved", savedImageDataUrl: signature.imageDataUrl });
  };

  const deleteSavedSignature = async (id: string) => {
    try {
      await signatureApi.deleteSaved(id);
      setSavedSignatures((prev) => prev.filter((signature) => signature.id !== id));
    } catch (err) {
      setSavedError(err instanceof Error ? err.message : t("signatures.pad.savedDeleteFailed"));
    }
  };

  const prepareContext = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const ratio = window.devicePixelRatio || 1;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111827";
    return ctx;
  }, []);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const ratio = window.devicePixelRatio || 1;
    const nextWidth = Math.round(rect.width * ratio);
    const nextHeight = Math.round(rect.height * ratio);
    if (canvas.width === nextWidth && canvas.height === nextHeight) return;
    canvas.width = nextWidth;
    canvas.height = nextHeight;
    prepareContext();
    setHasInk(false);
  }, [prepareContext]);

  useEffect(() => {
    if (value.method !== "draw") return;
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [value.method, resizeCanvas]);

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const ctx = prepareContext();
    if (!ctx) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const { x, y } = pointFromEvent(event);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y + 0.01);
    ctx.stroke();
    setHasInk(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || disabled) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = pointFromEvent(event);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const commitDrawing = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange({ ...value, method: "draw", dataUrl: trimSignature(canvas) });
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    commitDrawing();
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    prepareContext();
    setHasInk(false);
    onChange({ ...value, dataUrl: null });
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await prepareUploadedSignature(file);
      onChange({ ...value, method: "upload", uploadDataUrl: dataUrl });
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : t("signatures.pad.uploadFailed")
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const selectMethod = (method: SignatureDraftMethod) => {
    if (method === value.method) return;
    onChange({ ...value, method });
  };

  const tabs: { key: SignatureDraftMethod; label: string }[] = [
    { key: "type", label: t("signatures.pad.typeTab") },
    ...(hideSavedTab ? [] : [{ key: "saved" as SignatureDraftMethod, label: t("signatures.pad.savedTab") }]),
    { key: "upload", label: t("signatures.pad.uploadTab") },
    { key: "draw", label: t("signatures.pad.drawTab") },
  ];

  return (
    <div className="em-sigpad">
      <div className="em-sigpad__tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={value.method === tab.key}
            className={`em-sigpad__tab ${
              value.method === tab.key ? "em-sigpad__tab--active" : ""
            }`}
            onClick={() => selectMethod(tab.key)}
            disabled={disabled}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {value.method === "draw" && (
        <div className="em-sigpad__panel">
          <div className="em-sigpad__canvas-wrap">
            <canvas
              ref={canvasRef}
              className="em-sigpad__canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />
            {!hasInk && (
              <span className="em-sigpad__placeholder">{t("signatures.pad.drawHint")}</span>
            )}
            <span className="em-sigpad__baseline" aria-hidden="true" />
          </div>
          <div className="em-sigpad__actions">
            <Button variant="ghost" size="sm" onClick={clearCanvas} disabled={disabled || !hasInk}>
              {t("signatures.pad.clear")}
            </Button>
          </div>
        </div>
      )}

      {value.method === "type" && (
        <div className="em-sigpad__panel">
          <Input
            value={value.typedName}
            onChange={(event) => onChange({ ...value, typedName: event.target.value })}
            placeholder={t("signatures.pad.typePlaceholder")}
            disabled={disabled}
            autoFocus
          />
          <div className="em-sigpad__fonts">
            {SIGNATURE_FONTS.map((font) => (
              <button
                key={font.id}
                type="button"
                className={`em-sigpad__font ${
                  value.typedFontFamily === font.family ? "em-sigpad__font--active" : ""
                }`}
                style={{ fontFamily: font.family }}
                onClick={() => onChange({ ...value, typedFontFamily: font.family })}
                disabled={disabled}
              >
                {value.typedName.trim() || t("signatures.pad.fontSample")}
              </button>
            ))}
          </div>
          <div className="em-sigpad__preview" style={{ fontFamily: value.typedFontFamily }}>
            {value.typedName.trim() || t("signatures.pad.typePlaceholder")}
          </div>
        </div>
      )}

      {value.method === "upload" && (
        <div className="em-sigpad__panel">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="em-sigpad__file"
            id="signature-upload-input"
            disabled={disabled || uploading}
            onChange={(event) => handleFile(event.target.files?.[0])}
          />

          {value.uploadDataUrl ? (
            <div className="em-sigpad__canvas-wrap em-sigpad__canvas-wrap--preview">
              <img
                src={value.uploadDataUrl}
                alt={t("signatures.pad.uploadPreviewAlt")}
                className="em-sigpad__upload-preview"
              />
              <span className="em-sigpad__baseline" aria-hidden="true" />
            </div>
          ) : (
            <label htmlFor="signature-upload-input" className="em-sigpad__dropzone">
              <FontAwesomeIcon icon={faUpload} className="em-sigpad__dropzone-icon" />
              <span className="em-sigpad__dropzone-title">
                {uploading ? t("signatures.pad.uploadWorking") : t("signatures.pad.uploadCta")}
              </span>
              <span className="em-sigpad__dropzone-hint">{t("signatures.pad.uploadHint")}</span>
            </label>
          )}

          {uploadError && <p className="em-sigpad__error">{uploadError}</p>}

          <div className="em-sigpad__actions">
            {value.uploadDataUrl && (
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<FontAwesomeIcon icon={faTrashCan} />}
                onClick={() => onChange({ ...value, uploadDataUrl: null })}
                disabled={disabled || uploading}
              >
                {t("signatures.pad.uploadReplace")}
              </Button>
            )}
          </div>
        </div>
      )}

      {!hideSavedTab && value.method === "saved" && (
        <div className="em-sigpad__panel">
          {savedLoading && (
            <p className="em-sigpad__hint">{t("signatures.pad.savedLoading")}</p>
          )}
          {savedError && <p className="em-sigpad__error">{savedError}</p>}
          {!savedLoading && savedSignatures.length === 0 && (
            <p className="em-sigpad__hint">{t("signatures.pad.savedEmpty")}</p>
          )}
          {savedSignatures.length > 0 && (
            <div className="em-sigpad__saved-grid">
              {savedSignatures.map((signature) => (
                <div
                  key={signature.id}
                  className={`em-sigpad__saved-item ${
                    value.savedImageDataUrl === signature.imageDataUrl
                      ? "em-sigpad__saved-item--active"
                      : ""
                  }`}
                >
                  <button
                    type="button"
                    className="em-sigpad__saved-thumb"
                    onClick={() => useSavedSignature(signature)}
                    disabled={disabled}
                  >
                    <img src={signature.imageDataUrl} alt={signature.label} />
                  </button>
                  <div className="em-sigpad__saved-meta">
                    <span className="em-sigpad__saved-label">{signature.label}</span>
                    <button
                      type="button"
                      className="em-sigpad__saved-delete"
                      onClick={() => deleteSavedSignature(signature.id)}
                      disabled={disabled}
                      aria-label={t("signatures.pad.savedDelete")}
                    >
                      <FontAwesomeIcon icon={faTrashCan} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {canSaveCurrent && (
        <div className="em-sigpad__save-row">
          <Input
            value={saveLabel}
            onChange={(event) => setSaveLabel(event.target.value)}
            placeholder={t("signatures.pad.saveLabelPlaceholder")}
            disabled={disabled || saving}
          />
          <Button
            variant="primary"
            size="sm"
            leftIcon={<FontAwesomeIcon icon={faBookmark} />}
            onClick={saveCurrentSignature}
            loading={saving}
            disabled={disabled || saving || !saveLabel.trim()}
          >
            {t("signatures.pad.saveButton")}
          </Button>
        </div>
      )}
      {saveError && <p className="em-sigpad__error">{saveError}</p>}
    </div>
  );
};
