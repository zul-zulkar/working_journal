/** Downscale to max 1280px JPEG in the browser (Vercel caps bodies at ~4.5 MB). */
export function compressImage(file: File): Promise<Blob> {
  return new Promise((resolve) => {
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1280;
        let w = img.width;
        let h = img.height;
        if (w > max || h > max) {
          const r = Math.min(max / w, max / h);
          w = Math.round(w * r);
          h = Math.round(h * r);
        }
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext("2d");
        if (!ctx) return resolve(file);
        ctx.drawImage(img, 0, 0, w, h);
        cv.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.72);
      };
      img.onerror = () => resolve(file);
      img.src = rd.result as string;
    };
    rd.onerror = () => resolve(file);
    rd.readAsDataURL(file);
  });
}
