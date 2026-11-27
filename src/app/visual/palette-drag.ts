export const PALETTE_MIME = 'application/x-portfolio-component';
export interface PaletteDrag {
  type: string;
  token: string;
  size?: number;
}
interface PaletteBoundary {
  id: string;
  top: number;
  bottom: number;
}

// Coordinates are in the canvas document, so iframe zoom needs no conversion.
export function palettePlacement(blocks: PaletteBoundary[], y: number, emptyTop: number) {
  const index = blocks.findIndex(block => y < (block.top + block.bottom) / 2);
  return index < 0
    ? { beforeId: null, top: blocks.at(-1)?.bottom ?? emptyTop }
    : { beforeId: blocks[index].id, top: blocks[index].top };
}
