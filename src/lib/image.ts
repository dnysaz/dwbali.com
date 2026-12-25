// Kompres gambar di browser sebelum diunggah.
// Batas file asli 512 KB, hasil akhir WebP maksimal 96 KB.

export const MAX_UPLOAD_BYTES = 512 * 1024;
export const MAX_RESULT_BYTES = 96 * 1024;

export interface CompressedImage {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gambar tidak dapat dibaca.'));
    };
    img.src = url;
  });
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/webp', quality);
  });
}

async function compressWithCrop(file: File, aspect: number, sizes: number[]): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran gambar maksimal 512 KB.');
  }

  const img = await loadImage(file);
  const qualities = [0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.42];

  let blob: Blob | null = null;
  let usedSize = sizes[0];

  outer: for (const size of sizes) {
    usedSize = size;
    const width = size;
    const height = Math.round(size / aspect);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser tidak mendukung pemrosesan gambar.');

    const sourceAspect = img.width / img.height;
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;
    if (sourceAspect > aspect) {
      sw = img.height * aspect;
      sx = (img.width - sw) / 2;
    } else if (sourceAspect < aspect) {
      sh = img.width / aspect;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);

    for (const quality of qualities) {
      blob = await canvasToWebp(canvas, quality);
      if (blob && blob.size <= MAX_RESULT_BYTES) break outer;
    }
  }

  if (!blob) {
    throw new Error('Gagal mengompres gambar.');
  }

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    width: usedSize,
    height: Math.round(usedSize / aspect),
  };
}

export function compressAvatar(file: File): Promise<CompressedImage> {
  return compressWithCrop(file, 1, [256, 192, 128]);
}

export function compressThumbnail(file: File): Promise<CompressedImage> {
  return compressWithCrop(file, 16 / 9, [720, 540, 400]);
}

// Cover produk digital: rasio 4:3 sesuai kartu produk.
export function compressProduct(file: File): Promise<CompressedImage> {
  return compressWithCrop(file, 4 / 3, [800, 640, 480]);
}
