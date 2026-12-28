// KarPage Stack: what is between two units. One machined foot, one soft gap shadow, the same under every chassis.
// The unit plates still carry their photographed feet below the chassis edge, so each plate is clipped at that edge
// and this layer is drawn in the opening: inside the unit's own host, behind its plate, above the unit underneath.
// The SL-M5 uses the same feet and gap; its feetless front plates leave the space under the chassis open.

const FOOT_X = [187, 1642]; // foot centres on the 1836 px chassis
// SL-M5 feet stood at these centres (junction.md: plate columns 396.5 and 3240.5, 2 plate px = 1 stage px)
const SL_FOOT_X = [198.25, 1620.25];
// chassis: underside of the faceplate, stage px from the top of the unit. cheeks: underside of the left and right wood cheek.
// plate: path tail of the unit's plate images. Update a row if a rebuilt plate moves its bottom edge.
const EDGE = {
  'vt-m5': { chassis: 662.5, cheeks: [662.5, 662.5], plate: '' },
  'st-m5': { chassis: 408.5, cheeks: [408.5, 413], plate: 'units/radio/plate/' },
  'ge-m5': { chassis: 503.5, cheeks: [503.5, 508], plate: 'units/eq/plate/' },
  'ta-m5': { chassis: 844.6, cheeks: [846, 846], plate: 'units/amp/plate/' },
  'tc-m5': { chassis: 623.5, cheeks: [623.5, 628], plate: 'units/cassette/plate/' },
  'sl-m5': { chassis: 808.5, cheeks: [808.5, 808.5], plate: 'units/turntable/plate/front-', feet: SL_FOOT_X }, // chassis bottom edge: plate row 1617
};

// Everything above the chassis edge, with the cheeks' rounded lower corners; the old feet and their black gap fall outside.
function outline({ chassis: c, cheeks: [l, r] }) {
  const R = 4;
  return `path("M0 0H1836V${r - R}Q1836 ${r} ${1836 - R} ${r}H${1779 + R}Q1779 ${r} 1779 ${Math.min(r - R, c)}V${c}H62V${c - 2}H58.5Q58 ${l} ${58 - R} ${l}H${1 + R}Q1 ${l} 1 ${l - R}L0 ${l - R}Z")`;
}

const div = cls => { const e = document.createElement('div'); e.className = cls; return e; };
const lit = cls => { const e = div(cls); e.append(div('day'), div('night')); return e; };

function platesOf(host, tail) {
  const roots = [host, ...[host, ...host.querySelectorAll('*')].map(e => e.shadowRoot).filter(Boolean)];
  if (!tail) return [...host.querySelectorAll('.vt-plate')]; // the VT-M5 is a crop of the room photograph
  return roots.flatMap(r => [...r.querySelectorAll('img')]).filter(i => ['day', 'night'].some(l => (i.dataset.plate || i.getAttribute('src') || '').endsWith('/' + tail + l + '.webp')));
}

/** hosts: id -> unit element. Returns seat(order, shelfY), to call after the units' tops are set. */
export function mountJunctions(hosts) {
  const layers = {};
  for (const [id, edge] of Object.entries(EDGE)) {
    const j = layers[id] = div('junction');
    j.setAttribute('aria-hidden', 'true');
    j.append(lit('shade'), ...(edge.feet || FOOT_X).map(x => { const f = lit('kp-foot'); f.style.left = x + 'px'; return f; }));
    j.style.top = edge.chassis + 'px';
    hosts[id].prepend(j);
  }
  const top = id => parseFloat(hosts[id].style.top);
  return (order, shelfY) => order.forEach((id, i) => {
    const edge = EDGE[id], j = layers[id];
    if (!edge) return;
    for (const img of platesOf(hosts[id], edge.plate)) img.style.clipPath = outline(edge);
    j.dataset.on = i ? 'unit' : 'shelf';
    j.style.height = (i ? top(order[i - 1]) : shelfY) - top(id) - edge.chassis + 'px'; // the foot stands on the bottom of this box
  });
}
