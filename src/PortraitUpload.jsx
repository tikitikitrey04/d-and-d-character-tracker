import React, { useRef, useState } from "react";

export default function PortraitUpload({ value, onChange }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      setError("Choose a JPG, PNG, or WebP photo up to 10 MB.");
      return;
    }
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (
        !image.width ||
        !image.height ||
        image.width * image.height > 40000000
      )
        throw Error();
      const scale = Math.min(1, 768 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.82);
      if (data.length > 600000) throw Error();
      onChange(data);
    } catch {
      setError(
        "This photo couldn't be loaded. Try a smaller JPG, PNG, or WebP image.",
      );
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }
  return (
    <div className="portrait-upload">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Character photo"
        onChange={upload}
        hidden
      />
      <button
        className="secondary small"
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? "Preparing photo…" : value ? "Replace photo" : "Upload photo"}
      </button>
      {value && (
        <button
          className="secondary small"
          type="button"
          disabled={busy}
          onClick={() => {
            setError("");
            onChange("");
          }}
        >
          Remove photo
        </button>
      )}
      <small>JPG, PNG, or WebP · up to 10 MB</small>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
