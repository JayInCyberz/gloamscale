/** A picture as Windows gives it: four bytes a dot, blue first */
export interface ImageData {
  width: number;
  height: number;
  data: Uint8Array;
}
