import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { emblemUnitOutline, type FactionEmblem } from "./factionEmblems";

export function createEmblemGeometry(
  emblem: FactionEmblem,
  size: number,
  cx: number,
  cy: number,
  cz: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape(
    emblemUnitOutline(emblem).map(([x, y]) => new THREE.Vector2(x, y))
  );
  const flat = new THREE.ShapeGeometry(shape).scale(size, size, 1);
  const front = flat.clone().translate(cx, cy, cz);
  const back = flat.clone().rotateY(Math.PI).translate(cx, cy, -cz);
  flat.dispose();
  const merged = mergeGeometries([front, back]);
  front.dispose();
  back.dispose();
  if (!merged) throw new Error(`emblem ${emblem} geometry failed to merge`);
  return merged;
}
