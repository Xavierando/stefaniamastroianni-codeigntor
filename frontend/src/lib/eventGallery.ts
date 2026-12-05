import type { EventImage } from "@/types";

/** Foto mostrate nella griglia quando sono 6 o piu; le altre dietro "+N". */
export const GALLERY_GRID_VISIBLE = 6;

export type GalleryVariant = "single" | "pair" | "feature" | "grid";

export function galleryLayout(count: number): { variant: GalleryVariant; visible: number; hidden: number } {
  if (count <= 1) return { variant: "single", visible: count, hidden: 0 };
  if (count === 2) return { variant: "pair", visible: 2, hidden: 0 };
  if (count <= 5) return { variant: "feature", visible: count, hidden: 0 };
  return { variant: "grid", visible: GALLERY_GRID_VISIBLE, hidden: count - GALLERY_GRID_VISIBLE };
}

/** Testo alternativo: quello dell'admin, altrimenti "{titolo}, foto {n}". */
export function galleryAlt(image: EventImage, title: string, index: number): string {
  const alt = image.alt?.trim();
  return alt ? alt : `${title}, foto ${index + 1}`;
}
