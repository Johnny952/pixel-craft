/** Room taken by the rulers (left and top) and by the column of view buttons (right). */
const EDGE = { left: 36, top: 26, right: 60, bottom: 4 };

/** Where and how big to draw `content` so that all of it shows inside `box`. */
export function fitView(
  box: { width: number; height: number },
  content: { width: number; height: number },
) {
  const width = box.width - EDGE.left - EDGE.right;
  const height = box.height - EDGE.top - EDGE.bottom;
  const scale = Math.max(0, Math.min(width / content.width, height / content.height));
  return {
    x: EDGE.left + (width - content.width * scale) / 2,
    y: EDGE.top + (height - content.height * scale) / 2,
    scale,
  };
}
