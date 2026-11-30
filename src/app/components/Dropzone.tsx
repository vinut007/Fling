import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { bytes } from "../lib/format";
import { BRAND } from "../lib/brand";

interface Props {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
}

export default function Dropzone({ onFiles, disabled, label = "Drop files here", compact }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState(false);

  const take = (list: FileList | null) => {
    if (!list || disabled) return;
    const files = Array.from(list);
    if (files.length) onFiles(files);
  };

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setActive(false);
    take(e.dataTransfer.files);
  };

  return (
    <div
      className={`drop ${active ? "is-active" : ""} ${compact ? "drop--compact" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setActive(true);
      }}
      onDragLeave={() => setActive(false)}
      onDrop={drop}
      onClick={() => !disabled && input.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") input.current?.click();
      }}
      aria-label={label}
    >
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="drop__glyph" aria-hidden="true">
        â–¸
      </div>
      <div className="drop__label">{label}</div>
      <div className="drop__sub">or click to browse</div>
      {!compact && (
        <div className="drop__meta">
          <span className="tag">{bytes(BRAND.maxBytes)} max</span>
          <span className="tag">No account</span>
          <span className="tag">7-day link</span>
        </div>
      )}
    </div>
  );
}

