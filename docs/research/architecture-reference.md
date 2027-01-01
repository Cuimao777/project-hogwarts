# Architecture reference for procedural modelling

Practical Gothic, British castle and Scottish tower-house knowledge. Units are metres. Ranges are typical working values for modelling; named-building figures are approximate published dimensions.

**Scale rule:** when enlarging buildings for epic scale, keep human-scale modules fixed (stone courses 0.2-0.4, steps 0.17, doors 2.2-3, merlons ~1, slates 0.3-0.5). Add more bays and stages. Scaling the modules up makes buildings look like toys.

---

## 1. Periods and how to use them

Hogwarts was founded c. 990, before real stone castles or Gothic existed in Britain. Treat the styles as successive building campaigns.

| Period | Dates | Signature | Use at Hogwarts |
|---|---|---|---|
| Romanesque / Norman | 1066-1190 | Round arches, massive walls, small deep windows, chevron ornament, cushion capitals | Oldest core, undercrofts, dungeons |
| Early English Gothic | 1190-1275 | Lancets, plate tracery, dogtooth, stiff-leaf capitals, Purbeck shafts | Great Hall, chapter-like round rooms |
| Geometric Decorated | 1250-1310 | Bar tracery of circles and foils | Hall windows, library |
| Curvilinear Decorated | 1310-1360 | Ogees, flowing tracery, ballflower, lierne vaults | Headmaster's tower, showpiece fronts |
| Perpendicular | 1360-1530 | Vertical grids, four-centred arches, fan vaults, flat lead roofs | Later ranges, cloister court |
| Scottish tower house | 1400-1660 | Tall plain harled masses erupting into turrets and crowsteps | Residential towers, outer wings |
| Scots Baronial revival | 1840-1900 | Same vocabulary, busier and larger | Sparingly, for silhouette |

Assign each building one primary period plus one or two later alterations (inserted window, raised storey, blocked door, added stair turret).

---

## 2. Pointed arch geometry

Two-centred arch, span `s`, radius `r`, springing points at x=0 and x=s. Left arc centred at `(r, 0)`, right arc at `(s-r, 0)`.
Rise `h = sqrt(r² - (r - s/2)²)`. For a target rise: `r = ((s/2)² + h²) / s`.

| Type | r | h/s | Era |
|---|---|---|---|
| Semicircular | 0.5s | 0.50 | Norman |
| Drop / obtuse | 0.6-0.8s | 0.56-0.74 | Late Gothic, doors |
| Equilateral | 1.0s | 0.866 | Early English, Decorated |
| Lancet | 1.2-2.0s | 0.97-1.32 | Early English |

- **Four-centred (Tudor):** small-radius haunch arcs (r1 ≈ 0.15-0.25s) from the springing, then large-radius arcs (r2 ≈ 1-1.5s) whose centres lie below the springline on the line through the haunch centre. h/s ≈ 0.25-0.4.
- **Ogee:** convex lower arc flowing into a concave upper arc meeting in a point. Decorative; niches, small heads, tracery.
- **Segmental, trefoiled, shouldered (Caernarvon)** heads suit small castle doors.
- Voussoirs: radial joints, 0.25-0.6 deep. Moulded arches step back in 2-5 orders of 0.1-0.25 each.
- Keep extrados concentric with intrados (same centres, r + thickness).

## 3. Windows and tracery

**Members:** light width 0.4-0.9; mullion 0.10-0.20 wide, 0.2-0.4 deep; major mullions thicker than minor. Profile is a chamfered or hollow-chamfered bar, often with a roll on the face. Tracery sits in 2-3 recessed planes. A hood mould projects above the arch and ends in carved label stops.

| Type | Period | Recipe |
|---|---|---|
| Norman | 1066-1190 | Single round-headed slit 0.3-0.8 wide, deep internal splay; paired lights in belfries |
| Lancet | 1190-1250 | Tall narrow light, h:w 5-10; groups of 2, 3, 5, 7 stepping up to the centre |
| Plate | 1200-1260 | Two lancets with a circle or quatrefoil punched through the flat stone above |
| Y-tracery | 1250-1300 | One mullion forking into two arcs of the same radius as the main arch |
| Geometric bar | 1250-1310 | Pairs of lights under a foiled circle; nest recursively for 4 or 6 lights |
| Intersecting | 1290-1320 | Every mullion continues as arcs of radius = main arc, forming a lattice |
| Reticulated | 1315-1360 | Net of ogee teardrops; repeat a pointed-oval cell on a diagonal grid |
| Curvilinear / flowing | 1315-1360 | S-curves forming daggers and mouchettes (curved teardrops), mirrored or rotating |
| Perpendicular | 1360-1530 | Mullions run straight to the head; horizontal transoms every 2-4 m; small panel lights doubled above each main light; often a four-centred head |
| Scottish domestic | 1500-1700 | Plain rectangular, 0.6-1.0 x 1.0-1.8, chamfered or roll-moulded surround, no mullion |

- **Cusps and foils:** trefoil, quatrefoil, cinquefoil from overlapping circles; cusp points sharp. Circle in a geometric head has diameter ≈ 0.45-0.55 of window width.
- **Glazing:** diamond quarries ~0.10 x 0.15 or rectangles in lead cames; iron saddle bars every 0.4-0.6. Old glass is slightly wavy and greenish. Stained glass reads dark from outside by day.
- **Domestic medieval:** two-light mullioned window with transom, 1.2-2 x 1.5-3, often with window seats inside.

## 4. Rose windows

- Rare in Britain; a French form. Diameter 7-13 on cathedrals (Lincoln's rose windows ~7.5; Notre-Dame ~13); 3-6 suits a hall.
- **Wheel** (early): 8-12 spokes with round arches at the rim.
- **Plate rose:** ring of punched circles (Lincoln Dean's Eye, c. 1220).
- **Rayonnant:** 12, 16 or 24 spokes; central oculus 0.15-0.2 D; concentric rings at ~0.5 and 0.8 R; each petal a small lancet with cusped head; spandrels pierced.
- **Flowing:** two leaf-like halves of mouchettes (Lincoln Bishop's Eye, c. 1330).
- Depth of tracery 0.3-0.6; set inside a moulded circular or square frame.

## 5. Vaults

| Type | Period | Construction |
|---|---|---|
| Barrel | Norman; Scottish basements to 1700 | Semicircular or pointed extrusion; span 3-8 |
| Groin | Norman | Intersection of two barrels, no ribs |
| Quadripartite rib | 1100-1300 | Transverse + diagonal + wall ribs per bay |
| Sexpartite | 1170-1220 | Extra transverse rib splitting each bay in six |
| Tierceron | 1220-1350 | Extra ribs from springer to a longitudinal ridge rib |
| Lierne / stellar | 1310-1400 | Short ribs not touching springers, forming stars and nets |
| Fan | 1350-1540 | Inverted concave conoids of equal-curvature ribs; flat spandrels or pendants |

- Cathedral nave: span 10-13, height 20-32 (Durham ~12 x 22; Salisbury ~25 high; Westminster ~31). English height:span ≈ 2-2.5. Bay length 5-7.5.
- Corridor or cloister: span 3-4.5, height 4-6. Undercroft: 4-6 bays, 3-5 high, on short piers.
- Ribs 0.15-0.35 wide, projecting 0.15-0.3 below the web. Bosses 0.3-0.8 at intersections. Web panels show coursed stone or plaster.
- To keep a level crown over a rectangular bay, use the same rise for all ribs and solve each radius.
- Springers start from shafts or corbels at 0.4-0.6 of total height.

**Timber alternative for halls:** open oak roofs. Crown-post, arch-braced or hammerbeam (Westminster Hall ~21 span). Trusses every 3-5 m on stone corbels; pitch 45-55°.

## 6. Buttresses, pinnacles, spires

- **Wall buttress:** width 0.6-1.5, projection 0.5-2.5, stepping in 2-4 stages with sloped weathered offsets. Place at every bay line. Norman pilaster buttresses project only 0.15-0.3.
- **Flying buttress:** flyer is a half or quarter arch under a straight sloping top (30-50°), 0.4-0.8 thick, spanning 4-10 across an aisle. Meets the wall at about 0.6-0.8 of the vault rise zone. Outer pier 1.5-3 deep, rising above the flyer and weighted by a pinnacle. Only needed on tall vaulted halls.
- **Pinnacle:** square or octagonal shaft with gablets and a spirelet; total 2-6; spirelet ≈ 50-60% of height.
- **Spire:** octagonal stone or lead-clad timber; height 2.5-4x base width. Broach spire uses triangular squinches at the corners. Lucarnes (gabled openings) on faces. Salisbury 123 total.
- **Crown spire** (Scottish): open arches meeting under a pinnacle (St Giles' Edinburgh, King's College Aberdeen).

## 7. Carved detail

- **Crockets:** hooked leaf knobs up gable, pinnacle and spire edges. Spacing 0.3-0.6, size 0.1-0.3, curling upward; a larger finial on top.
- **Gargoyles:** water spouts projecting 0.6-1.5 from the gutter line, channel on the back, slight downward tilt. Grotesques are the non-spouting cousins. One per bay or pair of bays.
- **Corbel tables:** small blocks or heads every 0.4-0.8 under eaves.
- **Capitals:** cushion (Norman), stiff-leaf (Early English), naturalistic leaf (Decorated), plain moulded octagonal (Perpendicular).
- **String courses:** 0.1-0.2 moulded bands at floor and sill lines; essential for breaking up tall walls.
- **Ornament bands:** chevron, dogtooth, ballflower at 0.1-0.2 repeat.

## 8. Castle elements

| Element | Typical size |
|---|---|
| Curtain wall | 2-3.5 thick, 8-12 high; battered plinth at base |
| Wall walk | 1-2 wide |
| Parapet | 0.4-0.6 thick, 1.8-2.2 total |
| Merlon / crenel | merlon 1.2-2.5 wide, 0.8-1.2 above crenel; crenel 0.6-1.0 wide, sill ~1.0 above walk |
| Drum tower | 8-15 diameter, 15-30 high, walls 2.5-4 |
| Keep | 15-30 square, 20-35 high |
| Arrow loop | 0.05-0.1 x 1-2 slit, wide internal embrasure; cross or fishtail ends |
| Gate arch | 3-4 wide, 4-5.5 high; portcullis groove 0.15-0.2 |
| Great hall | 20-40 x 8-14 (Bolton, Kenilworth ~27 x 14); dais at one end, screens passage at the other |
| Spiral stair (newel) | 1.5-3 diameter; rise 0.17-0.22; 12-16 steps per turn; newel 0.15-0.3; usually clockwise going up |
| Fireplace | opening 1.5-4 wide, 1.2-2 high, hood above |

- **Machicolations:** parapet pushed out 0.4-0.8 on corbels of 3-4 stepped courses, spaced 0.6-1.0, with slots between. Often only over gates. Scottish versions are frequently decorative continuous corbelling.
- **Hoarding:** temporary timber gallery on beams; leave putlog holes as a trace.

## 9. Scottish tower house and Baronial

- **Plans:** rectangle, L (wing at one end), Z (towers at opposite corners). Main block 10-20 x 7-12; 4-7 storeys; 15-30 high. Walls 1.2-3, up to ~4.
- **Massing:** sheer, nearly blank lower two-thirds with small scattered openings; all exuberance concentrated at the wall head.
- **Vertical order:** vaulted basement stores, hall on first floor, chambers above, garret in the roof. Entrance in the re-entrant angle with a stair turret.
- **Bartizan:** corbelled corner turret, 1.5-3.5 diameter, 1-2 storeys, projecting about half to two-thirds of its width. Sits on 4-8 oversailing corbel courses forming an inverted cone 1-2.5 tall.
- **Conical turret roof:** pitch 60-75°, height 1.5-3x diameter, often with a flared bell-cast eave; small slates; lead or iron finial 0.5-1.5. Candle-snuffer and ogee caps also occur.
- **Square caphouse** corbelled out on top of a round tower is a distinctively Scottish move.
- **Crow-stepped gable:** 5-12 steps per side, each 0.25-0.45 high and deep, standing 0.2-0.4 above the slates; flat or slightly weathered tops; chunky skewputt at the foot; chimney on the apex.
- **Roof:** 45-55°, gabled; dormers with pedimented or crow-stepped heads breaking the eaves.
- **Chimneys:** tall rectangular stacks on gable ends, 1-2.5 x 0.7-1, coped, with clay cans.
- **Finish:** harling (rough lime render) in off-white, ochre, pink or grey over rubble, with crisp dressed margins 0.15-0.25 around openings.
- **Details:** cable and rope mouldings, heraldic panels over doors, shot-holes, wrought-iron yetts, sundials.

## 10. Masonry

| Bond | Pattern | Block size |
|---|---|---|
| Ashlar | Finely cut, staggered joints, 3-6 mm joints | 0.5-1.0 x 0.25-0.4 |
| Coursed squared rubble | Roughly squared blocks in courses | 0.3-0.8 x 0.15-0.35 |
| Snecked rubble | Mixed heights locked by small square snecks; no continuous joints | 0.2-0.7 |
| Random rubble | Irregular stones, wide lime joints, pinnings | 0.1-0.6 |
| Norman | Near-cubic blocks, thicker joints | 0.2-0.4 |

- Joints in rubble 10-30 mm, lime mortar paler than stone. Recess 5-15 mm for shadow.
- Quoins: alternating long/short dressed stones 0.5-0.8 long at corners. Openings always get dressed surrounds.
- Larger stones low down. Per-block colour variation ±5-10% value with slight hue drift; avoid checkerboard contrast.
- Stones: honey sandstone (Durham), red sandstone (Glamis, Caerlaverock), grey-buff gritstone, pink/grey granite, dark whinstone with pale dressings.
- **Repairs:** cleaner, sharper patches; blocked openings with ghost outlines; straight vertical joints where ranges abut; iron ties.

## 11. Roofing

**Scottish slate**
- Small, thick (8-16 mm), random widths, 200-450 long. Laid in diminishing courses: longest at eaves, shortest at ridge. Exposure ≈ (length - 75 mm)/2.
- Pitch ~40-55°. Colours: blue-black (Ballachulish, with a sheen when wet), blue-grey (Easdale, pyrite glints), green-grey, purple-grey.
- Ridges in stone, zinc or lead; mortar-filleted or lead skews at gables. Slight sag along the ridge and uneven individual slates sell realism.

**Stone flags:** 20-40 mm thick, 300-900 long, heavier look, 30-45°.

**Lead**
- For low pitches (1-10°) behind parapets, and for spires, domes and flashings.
- Bays 0.5-0.7 wide separated by rounded wood-cored rolls ~50 mm; cross drips 50-60 mm every 1.5-2.5. On steep pitches use horizontal laps or diagonal rolls.
- Matt pale grey with white streaking. Copper alternative weathers to verdigris.

**Other:** clay peg tiles and thatch for outbuildings.

## 12. Weathering patterns

Drive these from geometry buffers: cavity, exposure, up-facing, height, flow distance.
- **Run-off streaks:** vertical dark streaks 0.5-5 long below sills, string courses, gargoyles and parapet joints. Exposed faces wash lighter; sheltered soffits collect dark crust.
- **Rising damp:** darker, greener band 0.3-1.5 above ground.
- **Moss:** up-facing and north-facing damp ledges, roof eaves, wall bases, joints.
- **Lichen:** pale green-grey rosettes and orange Xanthoria spots on exposed copings and sunny stone.
- **Algae:** green-black film in persistent flow paths.
- **Erosion:** rounded arrises, pitted or honeycombed soft sandstone, delaminating faces; crisp dressed stone survives longer than rubble infill.
- **Cracks:** diagonal from window corners and settlement points, following joints.
- **Soot:** above chimneys, torches and hearths.
- **Wear:** dished treads in the centre of stairs, polished hand zones, worn thresholds.
- **Metal runoff:** green below copper, orange below iron.
- **Ivy:** climbs from the base in branching patches, avoiding openings irregularly.
- **Wet response:** darken albedo 20-40%, drop roughness; porous stone darkens most.

## 13. Reference buildings

| Building | What to learn |
|---|---|
| **Durham Cathedral** (1093-1133; ~143 long, tower ~66) | Sits on a wooded cliff above a river loop. Huge cylindrical piers with incised chevrons and spirals; early pointed rib vault; later Gothic additions on a Norman body. Best model for the ancient core. |
| **Alnwick Castle** (from 1096; 14th c.; 1850s) | Sprawling enclosures following terrain; clustered semi-octagonal towers around a keep; stone figures on the battlements; later palatial interiors. |
| **Glamis Castle** (15th c. core, raised 1600s) | L-plan tower ~22 x 12 with walls up to ~4 thick, crowned by a thicket of conical turrets; lower symmetrical wings. Accretion around one tall heart. |
| **Craigievar Castle** (1626) | Seven storeys, pink harl, plain shaft bursting into turrets and corbelled balustrades. |
| **Castle Fraser** (1575-1636) | Z-plan; round tower ~8.5 diameter, ~23 high; square upper stage on round base. |
| **Eilean Donan** (13th c.; rebuilt 1912-32) | Rubble mass growing out of a loch island; arched stone bridge approach; compact, rugged silhouette. |
| **Caerlaverock** (late 13th c.) | Triangular moated plan, twin-drum gatehouse ~15.5 to machicolations. |
| **Bodiam** (1385) | Round corner towers and square mid-wall towers reflected in water. |
| **Edinburgh Castle / Stirling** | Buildings fitted to a volcanic crag; walls continue the cliff line. |
| **Salisbury** (1220-1330) | Lancet groups, consistent Early English language, 123 m spire. |
| **Lincoln** (from 1192) | Hilltop command; two contrasting roses; tierceron vaults. |
| **Elgin Cathedral** (from 1224) | Scottish Gothic in the north-east; twin west towers, octagonal chapter house. |
| **Melrose Abbey** (14th-15th c. work) | Red sandstone curvilinear tracery and rich carving in Scotland. |
| **King's College Chapel** (1446-1515; 88 x 12 x 24) | Single tall vessel, deep buttresses, fan vault, corner turrets. Model for a great hall. |
| **Mont-Saint-Michel** | Stacked abbey on a rock; vertical layering from crypt to spire. |

## 14. Generator checklist
1. Every wall has thickness; every opening has a reveal of at least 0.3.
2. Buttresses, bays, windows and roof trusses share one structural grid.
3. Roofs resolve into ridges, valleys and gutters that could drain.
4. Silhouette has three scales: masses (20-100), towers and gables (5-20), pinnacles and chimneys (1-5).
5. Break symmetry with additions; keep local symmetry within a single campaign.
6. Ground every tower into rock or slope with a plinth or batter.
