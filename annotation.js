const scene = document.getElementById('scene');
const ns = 'http://www.w3.org/2000/svg';
function shape(name, values) {
  const element = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(values)) element.setAttribute(key, String(value));
  scene.appendChild(element);
  return element;
}
function draw(items) {
  scene.replaceChildren();
  for (const item of items) {
    const color = item.color === 'red' ? 'red' : 'blue';
    if (item.kind === 'rectangle' || item.kind === 'highlight') shape('rect', { ...item.bounds, class: item.kind === 'highlight' ? 'highlight' : color, 'stroke-width': 2 });
    if (item.kind === 'circle') shape('circle', { cx: item.center.x, cy: item.center.y, r: item.radius, class: color, 'stroke-width': 2 });
    if (item.kind === 'arrow') {
      shape('line', { x1: item.from.x, y1: item.from.y, x2: item.to.x, y2: item.to.y, class: color, 'stroke-width': 3 });
      const angle = Math.atan2(item.to.y - item.from.y, item.to.x - item.from.x);
      const points = [item.to, { x: item.to.x - 13 * Math.cos(angle - 0.5), y: item.to.y - 13 * Math.sin(angle - 0.5) }, { x: item.to.x - 13 * Math.cos(angle + 0.5), y: item.to.y - 13 * Math.sin(angle + 0.5) }];
      shape('polyline', { points: points.map(point => `${point.x},${point.y}`).join(' '), class: color, 'stroke-width': 3 });
    }
    if (item.kind === 'label') {
      const width = Math.min(340, Math.max(80, item.text.length * 8 + 20));
      shape('rect', { x: item.at.x, y: item.at.y, width, height: 34, rx: 4, class: 'label' });
      const label = shape('text', { x: item.at.x + 10, y: item.at.y + 22, class: 'labelText' });
      label.textContent = item.text;
    }
  }
}
window.annotation.subscribe(draw);
