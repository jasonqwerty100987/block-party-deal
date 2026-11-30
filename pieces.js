// Orthographic projection of the two table pieces. Camera azimuth is relative to the front facade.
export function piece(kind, angle = 0) {
  const hotel = kind === 'hotel';
  const degrees = Number.isFinite(angle) ? ((angle % 360) + 360) % 360 : 0;
  const radians = (34 + degrees) * Math.PI / 180;
  const sin = Math.sin(radians), cos = Math.cos(radians);
  const ink = hotel ? '#744836' : '#35534b';
  const colors = hotel ? ['#c76e53', '#e59a78', '#ae5443', '#d68160', '#f3b18a']
                       : ['#559481', '#94c4a1', '#367665', '#68a68c', '#a6d1a1'];
  const width = hotel ? 16 : 12, depth = hotel ? 10.5 : 11;
  const eaves = hotel ? 27 : 18;
  const shapes = [];
  function point([x,y,z]) {
    return [(40 + (x*cos-y*sin)*1.48).toFixed(2),
            (55 + ((x*sin+y*cos)*.43-z*.903)*1.48).toFixed(2)].join(',');
  }
  function face(vertices, fill, stroke = ink, weight = .58) {
    shapes.push('<polygon points="'+vertices.map(point).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+weight+'"/>');
  }
  function ring(w,d,z,cut) {
    return [[-w+cut,-d], [w-cut,-d], [w,-d+cut], [w,d-cut], [w-cut,d], [-w+cut,d], [-w,d-cut], [-w,-d+cut]]
      .map(([x,y])=>[x,y,z]);
  }
  function loft(lower, upper, palette) {
    for (let i=0; i<lower.length; i++) {
      const j=(i+1)%lower.length, a=lower[i], b=lower[j];
      const dx=b[0]-a[0], dy=b[1]-a[1];
      const facing=(dy*sin-dx*cos)/Math.hypot(dx,dy);
      if (facing > -.001) face([a,b,upper[j],upper[i]], facing > .73 ? palette[0] : palette[1]);
    }
    face(upper,palette[2]);
  }
  const base = ring(width+3,depth+3,1,2.2);
  const lip = ring(width+2.8,depth+2.8,2.6,2.1);
  loft(base,lip,['#9b8e69','#7b7662','#dfcba2']);
  loft(lip,ring(width+2,depth+2,3.3,1.6),['#d1b98b','#b8aa87','#e7d9b8']);

  // Each facade carries its own windows, so hidden walls never bleed through as the piece turns.
  function facade(front, sign) {
    const facing=(front ? cos : sin)*sign;
    if (facing < .00001) return;
    const span=front ? width : depth;
    const at=(u,z)=>front ? [u,sign*depth,z] : [sign*width,u,z];
    const slab=(u0,u1,z0,z1,fill,stroke=ink,w=.45)=>face([at(u0,z0),at(u1,z0),at(u1,z1),at(u0,z1)],fill,stroke,w);
    const outline=[at(-span,3.3),at(span,3.3),at(span,eaves)];
    if (!hotel && front) outline.push(at(0,eaves+11));
    outline.push(at(-span,eaves));
    face(outline, facing>.72 ? colors[1] : colors[0]);
    slab(-span,span,3.4,4.6,colors[2]);
    const count=front&&hotel ? 4 : 2;
    const rows=hotel ? [9.5,18.5] : [9.4];
    for (const z of rows) for (let i=0; i<count; i++) {
      const x=(i+.5)*2*span/count-span;
      slab(x-1.5,x+1.5,z,z+4.1,'#415b56');
      slab(x-1.05,x+.4,z+1.8,z+3.55,'#f6d798','none');
    }
    if (front&&sign===1) {
      slab(-2.1,2.1,4.4,11.9,colors[2]);
      slab(-1.2,1.2,7,11,'#f4dca5');
      if (hotel) slab(-4.2,4.2,12.6,14,'#e6bb79');
    }
    if (!hotel && front) slab(-1.25,1.25,eaves+1.3,eaves+3.7,colors[2]);
    if (hotel) slab(-span,span,15.2,16.1,colors[4],colors[2],.28);
  }
  for (const sign of [-1,1]) {facade(false,sign);facade(true,sign);}
  if (hotel) {
    const cornice = ring(width+1.2,depth+1.2,eaves,1.1);
    loft(cornice,ring(width+1.2,depth+1.2,eaves+1.3,1.1),[colors[2],ink,colors[4]]);
    loft(ring(width+1,depth+1,eaves+1.3,1),ring(width-2.5,depth-2.5,eaves+5,1),[colors[3],colors[2],colors[4]]);
    loft(ring(5,3.2,eaves+5,.4),ring(4.4,2.6,eaves+6.2,.4),[colors[2],ink,colors[3]]);
  } else {
    const x=width+1.4, y=depth+1.3, ridge=eaves+11.4, edge=eaves-.55;
    for (const sign of [-1,1]) {
      // A roof facing away can still be seen from above at a shallow yaw.
      const visible=sign*sin*(ridge-edge)/x*.903 + .43;
      if (visible > 0) face([[sign*x,-y,edge],[sign*x,y,edge],[0,y,ridge],[0,-y,ridge]],sign*sin > 0 ? colors[3] : colors[2]);
    }
    shapes.push('<polyline points="'+[point([0,-y,ridge]),point([0,y,ridge])].join(' ')+'" fill="none" stroke="'+colors[4]+'" stroke-width="1"/>');
  }
  return '<svg viewBox="0 0 80 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" stroke-linejoin="round"><ellipse cx="41" cy="56" rx="26" ry="8" fill="#313b2e" opacity=".13"/>'+shapes.join('')+'</svg>';
}
