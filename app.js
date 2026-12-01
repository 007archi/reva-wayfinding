// REVA Wayfinding App v2 — clickable prototype of Figma page "App v2 (iOS)".
// Geometry is taken 1:1 from the Figma frames (393 × 852).
const A = (f) => `assets/${f}`;
const px = (n) => `${n}px`;

// Two audiences, one app: visitors (default link, opened from the gate QR) get live GPS and no developer bar;
// "?dev" adds the bar (screen arrows, Location picker) and starts a simulated walk for demos.
const PARAMS = new URLSearchParams(location.search);
const DEV = PARAMS.has('dev');
const FROM_GATE = PARAMS.get('src') === 'gate';
document.body.classList.toggle('dev', DEV);

// Visitor consent, remembered on this phone only (localStorage, never sent anywhere).
// location / camera: true = the visitor tapped Allow, false = declined or blocked; done = permission screen finished.
const CONSENT_KEY = 'reva-consent-v1';
const consent = (() => { try { return JSON.parse(localStorage.getItem(CONSENT_KEY)) || {}; } catch { return {}; } })();
const saveConsent = () => {
  try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ ...consent, at: new Date().toISOString().slice(0, 10) })); }
  catch { /* private browsing: the visitor is simply asked again next time */ }
};

/* ---------- shared components ---------- */

const statusBar = (light = false) => {
  const s = light ? '-light' : '';
  return `<div class="statusbar${light ? ' light' : ''}" aria-hidden="true">
    <div class="time">9:41</div><div class="island"></div>
    <img class="abs" src="${A(`sig${s}.svg`)}" style="left:293px;top:21px;width:18px;height:12px" alt="">
    <img class="abs" src="${A(`wifi${s}.svg`)}" style="left:316px;top:20.5px;width:16px;height:12px" alt="">
    <img class="abs" src="${A(`batt${s}.svg`)}" style="left:337px;top:20px;width:27px;height:13px" alt="">
  </div><div class="home" aria-hidden="true"></div>`;
};

// Visitors have no developer status line, so GPS problems are told inside the app, in plain words.
const gpsNote = () => {
  if (DEV || state.onboarding) return '';
  if (live.mode === 'figma') return '<button class="gpsnote" data-consent="open">Location is off, so this is a preview. Tap to turn it on.</button>';
  if (live.mode !== 'gps') return '';
  const msg = live.err === 'denied' ? 'Location is off. Allow location access for this page to see where you are.'
    : live.err ? 'Can’t find your location right now. The route is still shown.'
      : !live.fix ? 'Finding your location…'
        : !onCampus(live.fix) ? 'You’re away from REVA campus, so this is a preview of the route.' : '';
  return msg ? `<div class="gpsnote" role="status">${msg}</div>` : '';
};

// First-open permission screen (visitors only). Nothing is requested until the visitor taps Allow on a row;
// that tap is also what lets iPhones grant the compass.
const consentScreen = () => {
  if (!state.onboarding) return '';
  const locState = consent.location !== true ? null
    : live.err === 'denied' ? ['blocked', 'Blocked · allow location for this site in your browser settings']
      : live.fix ? ['ok', 'Allowed'] : ['wait', 'Asking your phone…'];
  const camState = consent.camera === true ? ['ok', 'Allowed']
    : consent.camera === false ? ['blocked', 'Blocked · allow the camera for this site in your browser settings'] : null;
  const row = (key, icon, title, why, st) => `
    <div class="row card consent-row">
      <span class="tile tint"><img src="${A(icon)}" width="20" height="20" alt=""></span>
      <span class="text"><span class="t17 semi">${title}</span><span class="t13 sec">${why}</span>
        ${st ? `<span class="t13 semi st-${st[0]}">${st[1]}</span>` : ''}</span>
      ${st ? '' : `<button class="allow" data-consent="${key}">Allow</button>`}
    </div>`;
  return `<div class="consent" role="dialog" aria-modal="true" aria-labelledby="consent-title">
    <span class="t13 semi blue">REVA WAYFINDING</span>
    <h1 class="t28 bold" id="consent-title">Before we start</h1>
    <p class="t15 sec">Two permissions make the live directions work. You can change them any time in your browser settings.</p>
    ${row('location', 'location.svg', 'Location', 'Shows where you are on the campus map and guides you turn by turn. Used only while this page is open.', locState)}
    ${row('camera', 'viewfinder.svg', 'Camera', 'Only for the AR view, to show arrows over what you see. Nothing is recorded or uploaded.', camState)}
    <p class="t13 sec">Your location and camera image stay on your phone. <a href="privacy.html" target="_blank" rel="noopener">Read the privacy policy</a></p>
    <div class="consent-actions">
      <button class="btn filled" data-consent="continue">${consent.location === true ? 'Continue' : 'Continue without location'}</button>
    </div>
  </div>`;
};

const listRow = (title, sub, go, attrs = '') => `
  <${go ? `button class="row" data-go="${go}" ${attrs}` : 'div class="row"'}>
    <span class="tile"><img src="${A('building.svg')}" width="20" height="20" alt=""></span>
    <span class="text"><span class="t17">${title}</span><span class="t13 sec">${sub}</span></span>
    <img src="${A('chevron.svg')}" width="8" height="14" alt="">
  </${go ? 'button' : 'div'}>`;

// state: done | current | todo
const stopRow = (i, state, title, sub) => {
  const titleCls = state === 'current' ? 'semi' : state === 'done' ? 'sec' : '';
  return `<div class="row stop">
    <span class="tile ${state}"><span>${i}</span></span>
    <span class="text"><span class="t17 ${titleCls}">${title}</span><span class="t13 sec">${sub}</span></span>
    <span class="check ${state}" aria-label="${state === 'done' ? 'Done' : state === 'current' ? 'Current step' : 'Not yet'}">
      ${state === 'done' ? `<img src="${A('check.svg')}" width="14" height="14" alt="">` : ''}
    </span>
  </div>`;
};

const button = (label, go, plain = false) =>
  `<button class="btn ${plain ? 'plain' : 'filled'}"${go ? ` data-go="${go}"` : ''}>${label}</button>`;

const sheet = (top, h, bg = 'var(--bg)') =>
  `<div class="sheet" style="top:${px(top)};height:${px(h)};background:${bg}"></div>`;

const osm = (left, top) => `<div class="osm" style="left:${px(left)};top:${px(top)}">© OpenStreetMap contributors</div>`;

const locate = (left, top) =>
  `<button class="locate" style="left:${px(left)};top:${px(top)}" aria-label="Show my location"><img src="${A('location.svg')}" width="18" height="18" alt=""></button>`;

const puck = (file, left, top, size, inner, rot) => inner
  ? `<div class="abs" style="left:${px(left)};top:${px(top)};width:${px(size)};height:${px(size)};display:flex;align-items:center;justify-content:center">
       <img src="${A(file)}" style="width:${px(inner)};height:${px(inner)};transform:rotate(${rot}deg)" alt=""></div>`
  : `<img class="abs" src="${A(file)}" style="left:${px(left)};top:${px(top)};width:${px(size)};height:${px(size)}" alt="">`;

const destPin = (left, top, size, border, glyph) =>
  `<div class="pin" style="left:${px(left)};top:${px(top)};width:${px(size)};height:${px(size)};border-radius:${px(size / 2)};border-width:${px(border)}">
     <img src="${A(glyph)}" style="width:${px(size / 2)};height:${px(size / 2)}" alt=""></div>`;

// Campus iso map: one base layout (544 × 401 at scale 1), reused at each screen's zoom.
const CAMPUS_LABELS = [
  ['Admin Block', 390.8, 78.83], ['Science Block', 429.42, 114.14],
  ['Swami Vivekananda Block', 298.03, 103.99], ['Library', 359.35, 138.16],
  ['Staff Quarters', 449.32, 142.87], ['Main Block', 136.02, 190.37],
  ['Sewage Treatment Plant', 414.36, 261.05],
];
// The Figma drawing is a mirror image of the real campus, so the art is flipped (scaleX -1) and every
// HTML overlay is placed at MAP_W - x. All coordinates in this file stay in the original Figma px.
const MAP_W = 544;
// Real-world point → on-screen campus px at scale 1 (fitted, then flipped).
const llToMap = ([lat, lon]) => { const p = enToPx(toEN(lat, lon)); return { x: MAP_W - p.x, y: p.y }; };
// Route drawn from the real OSM route, in the Figma style (white casing + blue line, scaled with the map).
const routeSvg = () => `<svg class="abs" viewBox="0 0 ${MAP_W} 401" style="inset:0;width:100%;height:100%;overflow:visible" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="${ROUTE_LL.map((ll) => { const p = llToMap(ll); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ')}" stroke="#fff" stroke-width="11"/>
    <polyline points="${ROUTE_LL.map((ll) => { const p = llToMap(ll); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ')}" stroke="#007AFF" stroke-width="6.5"/></svg>`;
// Campus offset that centres the whole route in a w × h viewport.
const routeFrame = (s, w, h) => {
  const ps = ROUTE_LL.map(llToMap), xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
  return { left: w / 2 - ((Math.min(...xs) + Math.max(...xs)) / 2) * s, top: h / 2 - ((Math.min(...ys) + Math.max(...ys)) / 2) * s };
};
const campusMap = ({ left, top, s, base, route, pin, extra = '' }) => {
  // x, y in on-screen (already flipped) campus px.
  const at = (text, { x, y }, size, style = '') =>
    `<p class="maplabel" style="left:${px(x * s)};top:${px(y * s)};font-size:${px(size * s)};${style}">${text}</p>`;
  const smv = llToMap(SMV_LL), gate = llToMap(GATE_LL), door = llToMap(ENTRANCE_LL);
  return `<div class="campus" style="left:${px(left)};top:${px(top)};width:${px(MAP_W * s)};height:${px(401 * s)}" aria-hidden="true">
    <img class="flip" src="${A(base)}" alt="">
    ${CAMPUS_LABELS.map(([t, x, y]) => at(t, { x: MAP_W - x, y }, 10)).join('')}
    ${route ? routeSvg() : ''}
    ${at('Sir M Visvesvaraya Block', { x: smv.x, y: smv.y + 4 }, 11, 'color:var(--blue)')}
    ${at('Main gate', { x: gate.x, y: gate.y + 8 }, 11, 'color:#000')}
    ${route ? destPin((door.x - 16) * s, (door.y - 30) * s, 32 * s, 2.5 * s, pin) : ''}
    ${extra}
  </div>`;
};

/* ---------- indoor: every floor of the School of Architecture ---------- */

// ROOMS comes from rooms.js, generated by mapping/build_rooms.py from the architects' DWG (2014, mm; north = +X).
// Room code = floor (B = basement, 0 = ground, 1–4) + room number, numbered outward from the lift (entrance on the ground floor).
// Every floor is shifted onto the third-floor sheet's coordinates; assets/floor{B,0..4}.svg share this window, north-up at 7.2 px/m.
const FLOOR = { k: 0.0072, left: 38, top: 98, westY: -158000, northX: 425000 };
const fp = ([x, y]) => ({ x: FLOOR.left + (FLOOR.westY - y) * FLOOR.k, y: FLOOR.top + (FLOOR.northX - x) * FLOOR.k });
const FLOOR_NAME = { B: 'Basement', 0: 'Ground floor', 1: 'First floor', 2: 'Second floor', 3: 'Third floor', 4: 'Fourth floor' };
const FLOOR_ORDER = ['B', '0', '1', '2', '3', '4'];
const lower = (f) => FLOOR_NAME[f].toLowerCase();
const pathM = (r) => r.slice(1).reduce((m, p, i) => m + Math.hypot(p[0] - r[i][0], p[1] - r[i][1]), 0) / 1000;
// Fixed parts of the building, the same on every floor (third-floor grid)
const BUILDING_LABELS = [['Courtyard', 413800, -179700], ['Lift', 407100, -196300], ['Lobby', 412900, -196500],
  ['Stair 1', 414000, -164300], ['Stair 3', 418000, -197500]];
const room = (code) => ROOMS.find((r) => r.code === code);
const dest = () => room(state.dest) || ROOMS[0];
const roomRoute = (d) => (d.floor === '0' ? d.walk : d[state.avoidStairs ? 'lift' : 'stairs']);

// Outdoor steps, then the floor and the room the visitor picked
const routeSteps = (d = dest()) => [
  ['Gate', 'Passed security and reception'],
  ['Campus spine', 'Landmark: C V Raman Block'],
  ['Sir M Visvesvaraya Block', 'Board lists School of Architecture'],
  [FLOOR_NAME[d.floor], d.floor === '0' ? 'Through the entrance lobby' : 'Lift or Staircase-3 from the lobby'],
  [`Room ${d.code}`, d.name],
];

/* ---------- live location: GPS ↔ campus map ---------- */

// Affine fit of 7 OpenStreetMap building centroids to the Figma map labels (max error 6 px ≈ 7 m).
// Input is local metres (E, N) around GEO.lat0/lon0; output is campus-map px at scale 1.
// Note the fit contains a reflection: the Figma campus drawing is a mirror image of the real site.
const GEO = { lat0: 13.1155, lon0: 77.6355, a: 0.70377, b: 0.46305, c: -0.72265, d: 0.38685, tx: 306.35531, ty: 181.45892 };
const M_PER_DEG_LAT = 110574, M_PER_DEG_LON = 111320 * Math.cos(GEO.lat0 * Math.PI / 180);
const toEN = (lat, lon) => ({ e: (lon - GEO.lon0) * M_PER_DEG_LON, n: (lat - GEO.lat0) * M_PER_DEG_LAT });
const enToPx = ({ e, n }) => ({ x: e * GEO.a + n * GEO.c + GEO.tx, y: e * GEO.b + n * GEO.d + GEO.ty });
const pxToEN = ({ x, y }) => {
  const det = GEO.a * GEO.d - GEO.b * GEO.c, X = x - GEO.tx, Y = y - GEO.ty;
  return { e: (X * GEO.d - Y * GEO.c) / det, n: (Y * GEO.a - X * GEO.b) / det };
};
// Compass heading (° clockwise from true north) → on-screen rotation of the puck's cone.
const headingToScreen = (h) => {
  const r = h * Math.PI / 180, e = Math.sin(r), n = Math.cos(r);
  const sx = e * GEO.a + n * GEO.c, sy = e * GEO.b + n * GEO.d;
  return Math.atan2(sx, -sy) * 180 / Math.PI;
};

// Real walking route, gate → Sir M Visvesvaraya Block, along OpenStreetMap paths (checked against the user's markup).
// The Figma route line ended at the wrong building (≈ 230 m east), so it is no longer used.
const ROUTE_LL = [
  [13.1172639, 77.6340286], // Bellahalli Main Road at the entrance (OSM node 7106084428)
  [13.1172538, 77.6344386], // main gate (node 3669882341)
  [13.1172628, 77.6346087], // service road past the canteen (way 362726444 / 362726446)
  [13.1172283, 77.6346854],
  [13.1172358, 77.6348528], // corner: turn south (node 3669882343)
  [13.1168103, 77.6348499], // service road beside Main Block (way 362726442)
  [13.1160594, 77.6348799],
  [13.1154900, 77.6349100], // School of Architecture entrance on the east face, as marked by the user on site (≈18 m south of the block's middle)
];
const ROUTE_EN = ROUTE_LL.map(([lat, lon]) => toEN(lat, lon));
const GATE_LL = [13.1172538, 77.6344386];
const SMV_LL = [13.11565, 77.63467]; // centre of OSM relation 19873116's outline (name label only)
const ENTRANCE_LL = ROUTE_LL.at(-1); // destination pin = where the route ends, at the entrance
const CUM = ROUTE_EN.reduce((acc, p, i) => (i ? [...acc, acc[i - 1] + Math.hypot(p.e - ROUTE_EN[i - 1].e, p.n - ROUTE_EN[i - 1].n)] : [0]), []);
const ROUTE_M = CUM[CUM.length - 1];
const bearing = (p, q) => (Math.atan2(q.e - p.e, q.n - p.n) * 180 / Math.PI + 360) % 360;

// Nearest point on the route → how far along it you are, and how far off it.
function project(p) {
  let best = { off: Infinity, along: 0, seg: 0 };
  for (let i = 0; i < ROUTE_EN.length - 1; i++) {
    const a = ROUTE_EN[i], b = ROUTE_EN[i + 1], len = CUM[i + 1] - CUM[i];
    const t = Math.max(0, Math.min(1, ((p.e - a.e) * (b.e - a.e) + (p.n - a.n) * (b.n - a.n)) / (len * len)));
    const off = Math.hypot(p.e - (a.e + t * (b.e - a.e)), p.n - (a.n + t * (b.n - a.n)));
    if (off < best.off) best = { off, along: CUM[i] + t * len, seg: i };
  }
  return best;
}
const pointAt = (along) => {
  const i = Math.max(0, CUM.findIndex((c) => c >= along) - 1), a = ROUTE_EN[i], b = ROUTE_EN[i + 1];
  const t = (along - CUM[i]) / (CUM[i + 1] - CUM[i]);
  return { e: a.e + t * (b.e - a.e), n: a.n + t * (b.n - a.n), heading: bearing(a, b) };
};

// Next real turn (> 35°) ahead of `along`: distance to it and which way (in real-world terms, so the mirroring can't flip it).
function nextTurn(along) {
  for (let i = 1; i < ROUTE_EN.length - 1; i++) {
    if (CUM[i] <= along) continue;
    let d = bearing(ROUTE_EN[i], ROUTE_EN[i + 1]) - bearing(ROUTE_EN[i - 1], ROUTE_EN[i]);
    d = ((d + 540) % 360) - 180;
    if (Math.abs(d) > 35) return { dist: CUM[i] - along, dir: d > 0 ? 'right' : 'left' };
  }
  return { dist: ROUTE_M - along, dir: 'arrive' };
}

// Self-check: OSM Library centroid lands on the Figma "Library" label; px → metres → px round-trips; route starts at the gate.
{
  const lib = enToPx(toEN(13.11463, 77.635293)), rt = enToPx(pxToEN({ x: 100, y: 200 }));
  console.assert(Math.hypot(lib.x - 359.35, lib.y - 138.16) < 8, 'GEO fit drifted', lib);
  console.assert(Math.hypot(rt.x - 100, rt.y - 200) < 1e-6, 'pxToEN is not the inverse of enToPx', rt);
  console.assert(project(ROUTE_EN[0]).along === 0 && Math.abs(project(ROUTE_EN.at(-1)).along - ROUTE_M) < 1e-6, 'route projection broken');
  // After the x → MAP_W - x flip, (E, N) → screen must have a normal map's handedness (negative determinant with y down).
  console.assert((-GEO.a) * GEO.d - GEO.b * (-GEO.c) < 0, 'campus map is still mirrored');
}

const LANDMARKS = [...CAMPUS_LABELS.map(([name, x, y]) => ({ name, ...pxToEN({ x, y }) })),
  { name: 'Main gate', ...toEN(...GATE_LL) }, { name: 'Sir M Visvesvaraya Block', ...toEN(...SMV_LL) }];

// REVA University boundary box from OpenStreetMap (way 353766456), in metres, padded 100 m for the gates and road edge.
const CAMPUS_BOX = (() => { const sw = toEN(13.113359, 77.6341566), ne = toEN(13.1177243, 77.637601);
  return { e0: sw.e - 100, n0: sw.n - 100, e1: ne.e + 100, n1: ne.n + 100 }; })();
const onCampus = (p) => p.e >= CAMPUS_BOX.e0 && p.e <= CAMPUS_BOX.e1 && p.n >= CAMPUS_BOX.n0 && p.n <= CAMPUS_BOX.n1;
const kmFromCampus = (p) => Math.hypot(Math.max(CAMPUS_BOX.e0 - p.e, 0, p.e - CAMPUS_BOX.e1), Math.max(CAMPUS_BOX.n0 - p.n, 0, p.n - CAMPUS_BOX.n1)) / 1000;

// mode: 'figma' (static design) | 'sim' (walks the route at 1.4 m/s) | 'gps'
const live = { mode: 'sim', fix: null, heading: null, acc: null, status: '' };

// Where each frame shows the user without GPS, in metres along the route: at the gate, or partway on the route and AR frames.
const DESIGN_AT = { route: 130, ar: 130 };

// Everything a screen needs to draw the user: the live fix when there is one on campus, else the design spot.
/* GPS clean-up: drop weak readings, smooth the rest, show the user on the route when they are close to it. */
const GPS_MAX_ACC = 25; // m: readings worse than this are ignored once a better one exists
const SNAP_M = 15;      // m: within this distance of the route, draw the user on the route
// m²/s: how much the position may change per second. Tuned on simulated walks (±12 m GPS noise): 36 gave the
// lowest error; 2.25 (a slow walker) made the dot trail ~7 m behind, and no smoothing left 13–14 m jumps.
const WALK_VAR = 36;
// One-variable Kalman filter per axis: blend the new reading with the last estimate by their accuracies.
function smoothFix(prev, z, acc, dt) {
  if (!prev) return { e: z.e, n: z.n, var: acc * acc };
  const p = prev.var + WALK_VAR * dt, k = p / (p + acc * acc);
  return { e: prev.e + k * (z.e - prev.e), n: prev.n + k * (z.n - prev.n), var: (1 - k) * p };
}
const snapToRoute = (fix) => { const pr = project(fix); return pr.off <= SNAP_M ? pointAt(pr.along) : fix; };

// Self-check: a 30 m jump from a ±25 m reading moves a settled (±5 m) estimate only a little; repeats tighten it;
// a point 10 m beside the route is drawn on it, one 40 m away is left where it is.
{
  const settled = { e: 0, n: 0, var: 25 };
  console.assert(smoothFix(settled, { e: 30, n: 0 }, 25, 1).e < 5, 'GPS smoothing lets a weak reading jump the dot');
  console.assert(smoothFix(settled, { e: 0, n: 0 }, 5, 1).var < 25, 'GPS smoothing does not gain confidence from repeats');
  const p = pointAt(150), q = pointAt(152), len = Math.hypot(q.e - p.e, q.n - p.n);
  const side = (m) => ({ e: p.e - (q.n - p.n) / len * m, n: p.n + (q.e - p.e) / len * m }); // m metres to the left of the route
  console.assert(project(snapToRoute(side(10))).off < 0.01, 'a reading 10 m from the route is not snapped onto it');
  console.assert(project(snapToRoute(side(40))).off > 39, 'a reading 40 m from the route was wrongly snapped');
}

function where() {
  const gps = live.mode !== 'figma' && live.fix && onCampus(live.fix);
  const fix = gps ? snapToRoute(live.fix) : pointAt(DESIGN_AT[SCREENS[state.screen].id] ?? CUM[1]); // default: at the gate (route vertex 1)
  const pr = project(fix);
  const near = LANDMARKS.map((l) => ({ ...l, d: Math.hypot(l.e - fix.e, l.n - fix.n) })).sort((a, b) => a.d - b.d)[0];
  const step = pr.along < CUM[1] + 10 ? 1 : pr.along < ROUTE_M - 25 ? 2 : 3; // step 1 until 10 m past the gate
  const heading = gps && live.heading != null ? live.heading : pointAt(Math.min(pr.along, ROUTE_M - 0.1)).heading;
  const p = enToPx(fix);
  // Mirror to match the flipped art: x → MAP_W - x, and the cone's screen angle flips sign.
  return { px: { x: MAP_W - p.x, y: p.y }, rot: -headingToScreen(heading), along: pr.along, left: ROUTE_M - pr.along, step, near, turn: nextTurn(pr.along), fix, heading };
}
// Camera-view guidance: where the route goes relative to where the phone points.
// shortcut: assumes a ~60° horizontal camera field of view; real phones vary (≈ 55–70°), fine for steering cues.
const CAM_HALF_FOV = 30;
function arGuide(w) {
  const ahead = pointAt(Math.min(w.along + 15, ROUTE_M - 0.01)); // aim 15 m ahead on the route
  const target = w.left < 15 ? ROUTE_EN.at(-1) : ahead;
  const rel = ((bearing(w.fix, target) - w.heading + 540) % 360) - 180; // −180…180, + = to your right
  const onScreen = Math.abs(rel) <= CAM_HALF_FOV;
  const x = onScreen ? 196.5 + (rel / CAM_HALF_FOV) * 150 : rel > 0 ? 347 : 46; // bubble centre; pinned to an edge when off-screen
  const label = w.left < 8 ? 'You’ve arrived' : Math.abs(rel) > 120 ? 'Turn around' : !onScreen ? `Turn ${rel > 0 ? 'right' : 'left'}`
    : w.turn.dist < 30 && w.turn.dir !== 'arrive' ? `Turn ${w.turn.dir} in ${fmtM(w.turn.dist)}` : `in ${fmtM(w.turn.dir === 'arrive' ? w.left : w.turn.dist)}`;
  return { rel, x, arrowRot: rel - 90, label };
}
const fmtM = (m) => (m < 10 ? `${Math.max(1, Math.round(m))} m` : `${Math.round(m / 10) * 10} m`);

// Self-check for the camera arrow: facing along the route → straight ahead; facing back → "Turn around".
{
  const p = pointAt(30), w = { along: 30, left: ROUTE_M - 30, turn: nextTurn(30), fix: p };
  console.assert(Math.abs(arGuide({ ...w, heading: p.heading }).rel) < 10, 'AR arrow not straight ahead when facing the route');
  console.assert(arGuide({ ...w, heading: (p.heading + 180) % 360 }).label === 'Turn around', 'AR arrow misses facing backwards');
  console.assert(arGuide({ ...w, heading: (p.heading + 90) % 360 }).label === 'Turn left', 'AR arrow wrong side when facing right of the route');
}

// Puck inside the campus layer, so it pans with the map.
const livePuck = (w, s, size, file) =>
  `<div class="abs" style="left:${px(w.px.x * s - size / 2)};top:${px(w.px.y * s - size / 2)};width:${px(size)};height:${px(size)}">
     <img src="${A(file)}" style="width:100%;height:100%;transform:rotate(${w.rot}deg)" alt="Your location"></div>`;
// Campus offset that keeps the puck at the design's on-screen spot (follow mode).
const follow = (w, s, at) => ({ left: at[0] - w.px.x * s, top: at[1] - w.px.y * s });

/* ---------- screens ---------- */

const SCREENS = [
  { id: 'gate', name: 'Gate QR · You are here', live: true, html: (w = where(), o = follow(w, 1, [300, 200])) => `
    <div class="map" style="height:372px">
      ${campusMap({ ...o, s: 1, base: 'map01.svg', extra: livePuck(w, 1, 101.848, 'puck.svg') })}
      <div class="abs card col g1" style="left:282px;top:124px;transform:translateX(-100%);padding:8px 12px;box-shadow:0 2px 10px rgba(0,0,0,.15)">
        <span class="t15 semi nowrap">You are here</span><span class="t13 sec nowrap">${w.near.d < 30 ? w.near.name : `${fmtM(w.near.d)} from ${w.near.name}`}</span></div>
      ${osm(8, 318)}${locate(333, 286)}
    </div>
    ${FROM_GATE || DEV ? `<div class="pill t15 semi white-t" style="left:16px;top:62px;padding:8px 14px 8px 12px;background:var(--blue);box-shadow:0 2px 10px rgba(0,0,0,.2)">
      <img src="${A('qrcode.svg')}" width="20" height="20" alt="">Opened from the Gate QR board</div>` : ''}
    ${sheet(352, 500)}
    <div class="stack" style="top:376px">
      <div class="col g2 nowrap"><span class="t13 sec">${!w || w.near.d < 30 ? 'You are at' : `You are ${fmtM(w.near.d)} from`}</span><span class="t28 bold">${w ? w.near.name : 'Main gate'}</span>
        <span class="t15 sec">Security gate · REVA University</span></div>
      <button class="search" data-go="search"><img src="${A('magnifier.svg')}" width="17" height="17" alt=""><span class="t17 sec">Room code, school or office</span></button>
      <div class="segmented" role="group" aria-label="Search by">
        ${['Room code', 'School', 'Office', 'Venue'].map((t, i) => `<button aria-pressed="${i === 0}">${t}</button>`).join('')}
      </div>
      <p class="t13 sec nowrap">Where do you need to go? · Popular from the gate</p>
      <div class="group">
        ${listRow('School of Architecture', 'Sir M Visvesvaraya Block', 'place')}
        ${listRow('Administration', 'Admin Block')}
        ${listRow('Library', 'REVA University Library')}
      </div>
      <p class="t13 sec nowrap">Visiting for a jury? Open the link your host sent.</p>
    </div>` },

  { id: 'search', name: 'Search room code', html: () => `
    <h1 class="abs t34 bold" style="left:16px;top:96px;line-height:normal">Find a place</h1>
    <label class="abs search" style="left:16px;top:146px;width:293px">
      <img src="${A('magnifier.svg')}" width="17" height="17" alt=""><span class="t17" id="query" aria-label="Search query">${state.query}</span></label>
    <button class="abs linkbtn" style="left:321px;top:153px" data-go="gate">Cancel</button>
    <p class="abs t13 sec" style="left:32px;top:202px">ROOMS</p>
    <div id="results" class="abs" style="left:16px;top:224px">${results()}</div>
    <div class="keypad">${keypad()}</div>` },

  { id: 'place', name: 'Place card', live: true, html: (w = where(), d = dest()) => `
    <div class="map" style="height:392px">
      ${campusMap({ ...routeFrame(0.95, 393, 360), s: 0.95, base: 'map03.svg', route: true, pin: 'pin03.svg', extra: livePuck(w, 0.95, 57.6, 'puck03.svg') })}
      ${osm(8, 338)}
    </div>
    ${sheet(372, 480)}
    <div class="stack" style="top:396px">
      <div class="col g2 nowrap"><span class="t28 bold">Room ${d.code}</span><span class="t15 sec">${d.name} · ${FLOOR_NAME[d.floor]}</span></div>
      <div class="group nowrap">
        ${[['Room', d.name], ['Floor', FLOOR_NAME[d.floor]], ['Block', 'Sir M Visvesvaraya Block'], ['From', `${w.near.name} (you are here)`]]
          .map(([k, v]) => `<div class="kv"><span>${k}</span><span class="sec">${v}</span></div>`).join('')}
      </div>
      <p class="t13 sec nowrap">School of Architecture · ${FLOOR_NAME[d.floor]} · landmarks on the way</p>
      ${button('Start route', 'route')}
      ${button('Share this route', null, true)}
    </div>` },

  { id: 'route', name: 'Route · gate to block', live: true, html: (w = where(), o = follow(w, 1.6, [136.4, 278.3])) => `
    <div class="map" style="height:852px">
      ${campusMap({ ...o, s: 1.6, base: 'map04.svg', route: true, pin: 'pin04.svg', extra: livePuck(w, 1.6, 128.743, 'puck04.svg') })}
      ${osm(8, 364)}${locate(333, 264)}
      <button class="pill t15 semi blue tap" data-go="ar" style="left:247px;top:318px;gap:6px;padding:12px 14px 12px 12px;background:#fff;border:0;font-family:inherit;box-shadow:0 2px 10px rgba(0,0,0,.15)">
        <img src="${A('viewfinder.svg')}" width="20" height="20" alt="">View in AR</button>
    </div>
    <div class="abs card" style="left:8px;top:58px;display:flex;gap:12px;padding:14px;border-radius:18px;box-shadow:0 4px 20px rgba(0,0,0,.15)">
      <span class="tile" style="width:48px;height:48px;border-radius:12px"><img src="${A('arrow.svg')}" width="30" height="30" alt=""
        style="transform:rotate(${w && w.turn.dist < 30 ? { right: 0, left: 180, arrive: -90 }[w.turn.dir] : -90}deg)"></span>
      <div class="col g2" style="width:287px"><span class="t13 semi blue">Step ${w ? w.step : 2} of 4${w ? ` · ${fmtM(w.left)} to go` : ''}</span>
        <span class="t20 bold">${w && w.turn.dist < 30 && w.turn.dir !== 'arrive' ? `Turn ${w.turn.dir} in ${fmtM(w.turn.dist)}`
          : ['Walk in through the gate', 'Walk along the campus spine', 'You’ve reached the block'][(w ? w.step : 2) - 1]}</span>
        <span class="t15 sec">Landmark: C V Raman Block. Blocks here carry people’s names; yours is Sir M Visvesvaraya Block.</span></div>
    </div>
    ${sheet(400, 452)}
    <div class="stack" style="top:422px">
      <h2 class="t22 bold">To room ${dest().code}</h2>
      <div class="group">${routeSteps().map(([t, s], i) => stopRow(i + 1, i + 1 < w.step ? 'done' : i + 1 === w.step ? 'current' : 'todo', t, s)).join('')}</div>
      ${button('I’m at the block', 'block')}
    </div>` },

  { id: 'ar', name: 'AR view · campus spine', light: true, white: true, live: true, html: (w = where(), o = follow(w, 2.2, [196.5, 100]), g = arGuide(w)) => `
    ${cam.state === 'live'
      ? '<div id="camslot" class="abs" style="left:0;top:0;width:393px;height:560px;background:#000"></div>'
      : `<div class="abs arfallback">
      <!-- sample photo is left out of the public build (unblurred faces); without it the gradient shows -->
      ${window.noArPhoto ? '' : `<img class="abs" src="${A('ar-feed.jpg')}" style="inset:0;width:100%;height:100%;object-fit:cover" alt="Sample photo of the campus walkway"
        onerror="window.noArPhoto = true; this.parentElement.replaceChildren()">
      <div class="blur" style="left:210px;top:276px;width:48px;height:54px;border-radius:20px"></div>
      <div class="blur" style="left:120px;top:286px;width:40px;height:46px;border-radius:16px"></div>`}</div>
    ${cam.state === 'ask' ? '<button class="abs camnote" data-consent="camera-ar">Turn on camera for AR</button>'
      : CAM_NOTE[cam.state] ? `<div class="abs camnote">${CAM_NOTE[cam.state]}</div>` : ''}`}
    ${[[174, 518, 44, '-9.09% -13.64% -18.18%'], [177.76, 461, 34, '-11.76% -17.65% -23.53%'], [180.34, 418.5, 27, '-14.81% -22.22% -29.63%'],
       [182.64, 386.5, 21, '-19.05% -28.57% -38.1%'], [184.62, 363, 16, '-25% -37.5% -50%'], [186.26, 347, 12, '-33.33% -50% -66.67%']]
      // trail bends from your feet (nearest dot, centred) toward the bubble (farthest dot)
      .map(([l, t, s, inset], i) => `<div class="abs" style="left:${px(l + (g.x - 196.5) * (i / 5))};top:${px(t)};width:${px(s)};height:${px(s)}">
        <img class="abs" src="${A(`trail${i}.svg`)}" style="inset:${inset};width:auto;height:auto" alt=""></div>`).join('')}
    <div class="abs t16 semi nowrap" style="left:${px(Math.min(303, Math.max(90, g.x)))};top:296px;transform:translateX(-50%);padding:7px 14px;border-radius:100px;background:#fff;font-size:16px;filter:drop-shadow(0 2px 5px rgba(0,0,0,.15))">${g.label}</div>
    <div class="abs" style="left:${px(g.x - 32)};top:222px;width:64px;height:64px;border-radius:32px;background:rgba(0,122,255,.92);border:2px solid rgba(255,255,255,.9);display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 4px 8px rgba(0,0,0,.25))">
      <img src="${A('arrow05.svg')}" width="30" height="30" alt="${g.label}" style="transform:rotate(${g.arrowRot}deg)"></div>
    ${cam.state === 'live' && isFlat() ? '<div class="abs flathint">Hold your phone up to see the route</div>' : ''}
    <button class="glass" style="left:16px;top:60px" data-go="route" aria-label="Close AR"><img src="${A('xmark.svg')}" width="12" height="12" alt=""></button>
    <div class="map" style="top:520px;height:332px;border-radius:24px 24px 0 0;box-shadow:0 -2px 16px rgba(0,0,0,.15)">
      ${campusMap({ ...o, s: 2.2, base: 'map05.svg', route: true, pin: 'pin05.svg', extra: livePuck(w, 2.2, 128.743, 'puck05.svg') })}
      ${osm(8, 162)}
    </div>
    ${sheet(712, 140, '#fff')}
    <div class="abs" style="left:16px;top:726px">${stopRow(w.step, 'current', ...routeSteps()[w.step - 1])}</div>` },

  { id: 'block', name: 'At the block', html: (d = dest()) => `
    <div class="stack g10" style="top:96px;gap:10px">
      <span class="t13 semi blue">Step 3 of 4</span>
      <h1 class="t34 bold" style="line-height:normal">You’ve reached the block</h1>
      <div class="card col" style="gap:8px;padding:14px 16px 16px;width:361px">
        <span class="t17 semi">Sir M Visvesvaraya Block</span><span class="t13 sec">Schools in this block</span>
        <div style="display:flex;flex-wrap:wrap;gap:8px;width:329px">
          <span class="chip on">Architecture</span><span class="chip">Civil</span><span class="chip">CIT</span><span class="chip">Mechanical</span></div>
      </div>
      <p class="t13 sec">FLOORS · LIFT TO EVERY FLOOR</p>
      <div class="group compact">
        ${[...FLOOR_ORDER].reverse().map((f) => { // top floor first, like a lobby directory board
          const rs = ROOMS.filter((r) => r.floor === f);
          return listRow(FLOOR_NAME[f], `Rooms ${rs[0].code}–${rs.at(-1).code}${f === d.floor ? ` · room ${d.code} is here` : ''}`, 'search', `data-floor="${f}"`);
        }).join('')}
      </div>
    </div>
    <div class="abs" style="left:16px;top:752px;width:361px">${button(`Go to room ${d.code}`, 'floor')}</div>` },

  { id: 'floor', name: 'Floor guide · indoor leg', html: (d = dest(), r = roomRoute(d), pts = r.map(fp), at = fp(d.at), ground = d.floor === '0') => `
    <div class="map" style="height:420px;background:#eef0f3">
      <img class="abs" src="${A(`floor${d.floor}.svg`)}" style="left:${px(FLOOR.left)};top:${px(FLOOR.top)};width:316.8px;height:288px" alt="${FLOOR_NAME[d.floor]} plan of the School of Architecture">
      <svg class="abs" viewBox="0 0 393 420" style="inset:0;width:393px;height:420px;overflow:visible" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" stroke="#fff" stroke-width="7"/>
        <polyline points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" stroke="#007AFF" stroke-width="4"/>
      </svg>
      ${BUILDING_LABELS.map(([t, x, y]) => { const p = fp([x, y]); return `<p class="maplabel" style="left:${px(p.x)};top:${px(p.y - 6)};font-size:9px">${t}</p>`; }).join('')}
      ${ROOMS.filter((o) => o.floor === d.floor && o !== d).map((o) => { const p = fp(o.at); return `<p class="maplabel" style="left:${px(p.x)};top:${px(p.y - 6)};font-size:9px;color:#3c3c43">${o.code}</p>`; }).join('')}
      <p class="maplabel" style="left:${px(at.x)};top:${px(at.y + 2)};font-size:10px;color:var(--blue);line-height:1.1">${d.code}<br>${d.name}</p>
      ${destPin(at.x - 13, at.y - 26, 26, 2.5, 'pin07.svg')}
      <div class="abs" style="left:${px(pts[0].x - 29.76)};top:${px(pts[0].y - 29.76)};width:59.52px;height:59.52px">
        <img src="${A('puck07.svg')}" style="width:100%;height:100%;transform:rotate(${Math.atan2(pts[1].x - pts[0].x, pts[0].y - pts[1].y) * 180 / Math.PI}deg)" alt="You are here"></div>
      <div class="pill t13 med" style="left:16px;top:62px;padding:6px 12px;background:#fff;color:rgba(60,60,67,.8);box-shadow:0 2px 8px rgba(0,0,0,.12)">
        ${FLOOR_NAME[d.floor]} · School of Architecture plans (2014)</div>
    </div>
    ${sheet(392, 460)}
    <div class="stack" style="top:416px">
      <div class="col g2 nowrap"><span class="t28 bold">Room ${d.code}</span><span class="t15 sec">${d.name} · ${FLOOR_NAME[d.floor]} · Step 4 of 4</span></div>
      ${ground ? '' : `<div class="row card" style="padding:12px 16px">
        <span class="tile"><img src="${A('stairs.svg')}" width="20" height="20" alt=""></span>
        <span class="text nowrap"><span class="t17">Avoid stairs</span><span class="t13 sec">Step-free: lift route</span></span>
        <button class="switch" data-toggle="stairs" role="switch" aria-checked="${state.avoidStairs}" aria-label="Avoid stairs">
          ${state.avoidStairs ? `<img class="abs" src="${A('toggle-on.svg')}" style="inset:-9.68% -11.76% -29.03% 0;width:auto;height:auto" alt="">` : '<span class="knob"></span>'}</button>
      </div>`}
      <div class="group">
        ${stopRow(1, 'current', ground ? 'Enter the lobby' : state.avoidStairs ? `Lift to the ${lower(d.floor)}` : `Staircase-3 to the ${lower(d.floor)}`,
          ground ? 'From the east entrance' : 'From the entrance lobby')}
        ${stopRow(2, 'todo', 'Follow the corridor', `About ${Math.round(pathM(r) / 5) * 5} m from the ${ground ? 'entrance' : state.avoidStairs ? 'lift' : 'stairs'}`)}
        ${stopRow(3, 'todo', `Room ${d.code}`, d.name)}
      </div>
      ${button('I’m at the room', 'arrived')}
    </div>` },

  { id: 'arrived', name: 'Arrived', html: (d = dest()) => `
    <button class="abs linkbtn" style="left:330px;top:62px">Share</button>
    <div class="abs" style="left:160.5px;top:96px;width:72px;height:72px;border-radius:36px;background:var(--green);display:flex;align-items:center;justify-content:center">
      <img src="${A('check-lg.svg')}" width="42" height="42" alt=""></div>
    <div class="stack" style="top:182px;gap:10px;align-items:center;text-align:center">
      <h1 class="t28 bold" style="width:361px">You’re at room ${d.code}</h1>
      <p class="t15 sec" style="width:361px">${d.name} · ${FLOOR_NAME[d.floor]}<br>School of Architecture · Sir M Visvesvaraya Block</p>
      <div class="card nowrap" style="display:flex;padding:12px 0;width:361px">
        ${[['4', 'steps'], ['3', 'landmarks'], [`≈ ${fmtM(ROUTE_M + pathM(roomRoute(d)))}`, 'on the plan']].map(([n, l]) =>
          `<div class="col" style="flex:1;align-items:center"><span class="t22 bold">${n}</span><span class="t13 sec">${l}</span></div>`).join('')}
      </div>
      <div class="group" style="text-align:left">
        ${routeSteps(d).map(([t, s], i) => stopRow(i + 1, 'done', t, i === 4 ? 'You are here' : s)).join('')}
      </div>
      ${button('Done', 'gate')}
      ${button('Find another place', 'search', true)}
    </div>` },
];

/* ---------- search screen behaviour ---------- */

// dest: the room being guided to (default 307, Class Room 1 on the third floor)
// onboarding: the permission screen shows on a visitor's first open (never in ?dev)
const state = { screen: 0, query: '307', dest: '307', avoidStairs: true, onboarding: !DEV && !consent.done };
const HOW_CODES = 'Room code = floor, then room number: B = basement, 0 = ground, 1–4 = upper floors. 307 is the third floor, room 7.';
const MAX_RESULTS = 5;

function results() {
  const note = (t) => `<p class="t13 sec" style="margin-top:11px;padding:0 16px;width:361px">${t}</p>`;
  if (!state.query) return note(`Type a room code. ${HOW_CODES}`);
  const hits = ROOMS.filter((r) => r.code.startsWith(state.query));
  if (!hits.length) return `<p class="t15 sec" style="padding:0 16px">No room codes start with “${state.query}”.</p>${note(HOW_CODES)}`;
  return `<div class="group">${hits.slice(0, MAX_RESULTS).map((r) =>
    listRow(`${r.code} · ${r.name}`, `${FLOOR_NAME[r.floor]} · School of Architecture`, 'place', `data-room="${r.code}"`)).join('')}</div>
    ${note(hits.length > MAX_RESULTS ? `${hits.length - MAX_RESULTS} more on this floor. Type the next digit.` : hits.length < 4 ? HOW_CODES : '')}`;
}

function keypad() {
  const keys = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['B', 'BASEMENT'], ['0', 'GROUND'], ['⌫', 'del']];
  return keys.map((k, i) => {
    const pos = `left:${px([4.5, 134.5, 264.5][i % 3])};top:${px([6, 59, 112, 165][Math.floor(i / 3)])}`;
    if (!k) return `<span class="key bare" style="${pos}"></span>`;
    if (k[1] === 'del') return `<button class="key bare" style="${pos}" data-key="del" aria-label="Delete"><span style="font-size:22px">⌫</span></button>`;
    return `<button class="key" style="${pos}" data-key="${k[0]}"><span class="n">${k[0]}</span>${k[1] ? `<span class="l">${k[1]}</span>` : ''}</button>`;
  }).join('');
}

function typeKey(k) {
  state.query = k === 'del' ? state.query.slice(0, -1) : (state.query + k).slice(0, 3); // codes are 3 characters
  document.getElementById('query').textContent = state.query;
  document.getElementById('results').innerHTML = results();
}

/* ---------- navigation ---------- */

const phone = document.getElementById('phone');
// On a phone, scale the fixed 393 px design to the screen width (CSS zoom keeps layout and taps in step).
const fitPhone = () => { phone.style.zoom = innerWidth <= 500 ? String(innerWidth / 393) : ''; };
fitPhone(); addEventListener('resize', fitPhone);

function show(i, quiet = false) {
  state.screen = Math.max(0, Math.min(SCREENS.length - 1, i));
  const s = SCREENS[state.screen];
  phone.innerHTML = `<section class="screen${s.white ? ' white' : ''}${quiet ? ' quiet' : ''}" aria-label="${s.name}">${s.html()}${statusBar(s.light)}${gpsNote()}${consentScreen()}</section>`;
  // Re-insert the one live <video> in the same task, so the redraw doesn't pause the stream.
  phone.querySelector('#camslot')?.appendChild(camVideo);
  if (s.id === 'ar') startCamera(); else stopCamera();
  document.getElementById('screen-num').textContent = String(state.screen + 1).padStart(2, '0');
  document.getElementById('screen-name').textContent = s.name;
  document.getElementById('prev').disabled = state.screen === 0;
  document.getElementById('next').disabled = state.screen === SCREENS.length - 1;
  location.hash = s.id;
}

const go = (id) => show(SCREENS.findIndex((s) => s.id === id));

phone.addEventListener('click', (e) => {
  const key = e.target.closest('[data-key]');
  if (key) return typeKey(key.dataset.key);
  if (e.target.closest('[data-toggle="stairs"]')) { state.avoidStairs = !state.avoidStairs; return show(state.screen, true); }
  const ask = e.target.closest('[data-consent]'); // permission screen, preview note, AR camera button
  if (ask) {
    const k = ask.dataset.consent;
    if (k === 'location') { consent.location = true; saveConsent(); setMode('gps'); } // the browser asks now
    else if (k === 'camera') return askCamera();
    else if (k === 'continue') { state.onboarding = false; consent.done = true; saveConsent(); }
    else if (k === 'open') state.onboarding = true;
    else if (k === 'camera-ar') { consent.camera = true; saveConsent(); cam.state = 'off'; return startCamera(); }
    return show(state.screen, true);
  }
  const picked = e.target.closest('[data-room]'); // a search result: guide to this room (then data-go opens its place card)
  if (picked) { state.dest = picked.dataset.room; state.query = picked.dataset.room; }
  const floorRow = e.target.closest('[data-floor]'); // a floor on the block screen: search that floor's rooms
  if (floorRow) state.query = floorRow.dataset.floor;
  const seg = e.target.closest('.segmented button');
  if (seg) return seg.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === seg));
  const target = e.target.closest('[data-go]');
  if (target) go(target.dataset.go);
});
document.getElementById('prev').onclick = () => show(state.screen - 1);
document.getElementById('next').onclick = () => show(state.screen + 1);
document.addEventListener('keydown', (e) => {
  if (!DEV) return; // screen-by-screen stepping is a demo tool
  if (e.key === 'ArrowRight') show(state.screen + 1);
  if (e.key === 'ArrowLeft') show(state.screen - 1);
});

/* ---------- camera (AR screen only) ---------- */

// state: off | starting | live | denied | unavailable. The feed stays on the phone: nothing is recorded or sent.
const cam = { state: 'off', stream: null };
const CAM_NOTE = { starting: 'Starting camera…', denied: 'Camera permission denied', unavailable: 'No camera available' };
const camVideo = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true });
camVideo.setAttribute('playsinline', ''); // iOS Safari needs the attribute, not just the property
camVideo.className = 'camfeed';

// Permission screen: ask for the camera once, then switch it straight off. AR turns it on again later.
async function askCamera() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    s.getTracks().forEach((t) => t.stop());
    consent.camera = true;
  } catch { consent.camera = false; } // refused, or no camera / no API
  saveConsent();
  show(state.screen, true);
}

async function startCamera() {
  if (cam.state !== 'off') return; // already live/starting, or failed once this session (reload to retry)
  if (!DEV && consent.camera !== true) { cam.state = 'ask'; return show(state.screen, true); } // visitor hasn't allowed it: offer a button
  if (!navigator.mediaDevices?.getUserMedia) { cam.state = 'unavailable'; return show(state.screen, true); }
  cam.state = 'starting';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    if (cam.state !== 'starting') { stream.getTracks().forEach((t) => t.stop()); return; } // left the screen while asking
    cam.stream = stream; camVideo.srcObject = stream; cam.state = 'live';
    await camVideo.play().catch(() => {});
  } catch (err) {
    if (cam.state !== 'starting') return;
    cam.state = err.name === 'NotAllowedError' || err.name === 'SecurityError' ? 'denied' : 'unavailable';
  }
  if (SCREENS[state.screen].id === 'ar') show(state.screen, true);
}

function stopCamera() {
  cam.stream?.getTracks().forEach((t) => t.stop());
  cam.stream = null; camVideo.srcObject = null;
  if (cam.state === 'live' || cam.state === 'starting') cam.state = 'off';
}

// Phone lying flat (pitch under 30°) → ask the user to raise it. Only known when the motion sensors report.
const isFlat = () => live.mode === 'gps' && live.pitch != null && live.pitch < 30;

/* ---------- location sources ---------- */

// Redraw only map screens, without the fade, whenever the position or heading changes.
const onMove = () => {
  document.getElementById('loc-status').textContent = live.status;
  if (SCREENS[state.screen].live) show(state.screen, true);
};

let simTimer = null, gpsWatch = null;
function startSim() {
  let along = 0;
  simTimer = setInterval(() => {
    along = (along + 1.4 * 2) % ROUTE_M; // 1.4 m/s walking pace, 2× speed so a lap takes ~3 min
    const p = pointAt(along);
    live.fix = { e: p.e, n: p.n }; live.heading = p.heading;
    live.status = `Simulated walk · ${fmtM(along)} of ${fmtM(ROUTE_M)}`;
    onMove();
  }, 1000);
}

function onCompass(e) {
  // iOS gives a true compass heading; Android gives alpha (counter-clockwise) on the absolute event.
  const h = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null);
  if (live.mode !== 'gps') return;
  if (e.beta != null) { const wasFlat = isFlat(); live.pitch = Math.abs(e.beta); if (isFlat() !== wasFlat) onMove(); }
  if (h == null) return;
  const next = (h + (screen.orientation?.angle || 0)) % 360;
  if (live.heading != null && Math.abs(((next - live.heading + 540) % 360) - 180) < 3) return; // compass fires ~60×/s; redraw on ≥3° only
  live.heading = next;
  onMove();
}

async function enableCompass() {
  try {
    if (typeof DeviceOrientationEvent?.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return;
  } catch { return; } // no tap yet (iOS): the first-tap listener asks again
  addEventListener('deviceorientationabsolute', onCompass);
  addEventListener('deviceorientation', onCompass);
}

async function startGps() {
  if (!navigator.geolocation) { live.err = 'error'; live.status = 'This browser has no GPS access'; return onMove(); }
  live.status = 'Waiting for GPS…'; onMove();
  // iOS grants the compass only from a tap. The dev picker change is one; visitors start without a tap, so ask again
  // on their first tap. Until then (or if refused) heading comes from the GPS course while walking.
  enableCompass();
  addEventListener('pointerdown', enableCompass, { once: true });
  gpsWatch = navigator.geolocation.watchPosition((pos) => {
    const { latitude, longitude, accuracy, heading, speed } = pos.coords;
    const raw = toEN(latitude, longitude);
    if (accuracy > GPS_MAX_ACC && live.fix) { // a weak reading after a good one: keep the last position
      live.status = `Weak GPS reading (±${Math.round(accuracy)} m) ignored · showing last position`;
      return onMove();
    }
    live.kf = smoothFix(live.kf, raw, accuracy, live.t == null ? 0 : (pos.timestamp - live.t) / 1000);
    live.t = pos.timestamp;
    live.fix = { e: live.kf.e, n: live.kf.n }; live.acc = Math.sqrt(live.kf.var);
    if (heading != null && !Number.isNaN(heading) && speed > 0.5) live.heading = heading; // course over ground while walking
    live.status = onCampus(live.fix)
      ? `Live GPS ±${Math.round(accuracy)} m · smoothed ±${Math.round(live.acc)} m · raw ${Math.round(project(raw).off)} m from route`
      : `GPS ±${Math.round(accuracy)} m · you're ${kmFromCampus(live.fix).toFixed(1)} km from campus, showing the design layout`;
    onMove();
  }, (err) => {
    live.err = err.code === 1 ? 'denied' : 'error';
    live.status = err.code === 1 ? 'Location permission denied' : `GPS error: ${err.message}`; onMove();
  },
  { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }); // maximumAge 0: never reuse a cached, older position
}

function setMode(mode) {
  clearInterval(simTimer); if (gpsWatch != null) navigator.geolocation.clearWatch(gpsWatch);
  removeEventListener('deviceorientationabsolute', onCompass); removeEventListener('deviceorientation', onCompass);
  Object.assign(live, { mode, fix: null, heading: null, acc: null, pitch: null, kf: null, t: null, err: null, status: mode === 'figma' ? 'No GPS · you’re shown where each Figma frame puts you' : '' });
  if (mode === 'sim') startSim(); else if (mode === 'gps') startGps(); else onMove();
}
document.getElementById('loc').addEventListener('change', (e) => setMode(e.target.value));

go(location.hash.slice(1) || 'gate'); // unknown hash → findIndex -1 → clamped to screen 0
// Visitors: GPS starts only if they allowed it before; otherwise a preview until they tap Allow.
setMode(PARAMS.get('loc') || (DEV ? 'sim' : consent.location === true ? 'gps' : 'figma'));
document.getElementById('loc').value = live.mode;
