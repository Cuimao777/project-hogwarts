# Life at Hogwarts and its creatures

Reference for simulation, animation and creature builders. Refs as in `layout-facts.md`; chapter numbers checked against the novel text. **Sim:** = suggested implementation. `[FB]` = *Fantastic Beasts and Where to Find Them* (2001 companion book).

---

# Part 1: School life

## Population
- Seven year groups, ages 11-18, four houses. The novels speak of "hundreds" of students (PS 7, PoA 9); at least a hundred carriages meet the train (PoA 5). Harry's dorm holds five boys (PS 7).
- JKR once estimated about 1000 students in an interview, which matches SPEC 10. **Sim:** scale dorms and class groups up, or run parallel classes.
- Staff: roughly a dozen to fifteen teachers, a matron, librarian, caretaker, gamekeeper, flying instructor. At least 100 house-elves (GoF 21). About 20 ghosts (PS 7).
- Dress: black work robes, pointed hats (PS 5). House-coloured Quidditch robes (PS 11).

## Daily timetable
Canon anchors:
- Timetables handed out at breakfast on the first day (CoS 6, OotP 12).
- Lessons start at 9:00; afternoon lessons at 13:00 (PoA 16). A double lesson is about 90 minutes (OotP 12).
- Structure: lesson, mid-morning break, lesson, lunch, afternoon lessons (HBP 9, OotP 12). Example Monday: History of Magic, double Potions, Divination, double DADA (OotP 12).
- Bells mark start and end (CoS 6, GoF 13). Students queue outside classrooms (GoF 14).
- Classes are often shared by two houses (PS 8, CoS 6). Sixth-years have free periods (HBP 9).
- Herbology three times a week; Astronomy at midnight on Wednesdays for first-years (PS 8). Flying at 15:30 (PS 9).
- Walks are long: ten minutes from the Great Hall to North Tower (PoA 6).
- Break is spent in the courtyard, or indoors in bad weather (PS 11, OotP 18).
- Dinner is available before 17:00 (OotP 13). Evening events at 19:00-20:00 (PS 10, CoS 11, OotP 18).
- Quidditch practice three to five evenings a week (PS 10, PoA 12).
- Library closes 20:00 (GoF 26). Fifth-years may be in corridors until 21:00 (OotP 18).

**Sim schedule (weekdays):**
| Time | Activity | Crowd hotspots |
|---|---|---|
| 06:30-07:30 | Wake; early fliers | Dorms, pitch |
| 07:30-08:50 | Breakfast, owl post ~08:00 | Great Hall, stairs down |
| 09:00-10:30 | Lessons 1 | Classrooms, greenhouses |
| 10:30-10:50 | Break | Courtyard, corridors |
| 10:50-12:20 | Lessons 2 | Classrooms |
| 12:20-13:20 | Lunch | Great Hall, lawns |
| 13:20-15:30 | Lessons 3 | Classrooms, forest edge |
| 15:30-17:30 | Free time, clubs, flying | Grounds, lake, library |
| 17:30-19:00 | Dinner | Great Hall |
| 19:00-21:00 | Homework, practice, detentions | Library, pitch, common rooms |
| 21:00-23:00 | Curfew; common rooms | Common rooms |
| 23:00-06:30 | Sleep; patrols; Astronomy | Dorms, Astronomy Tower |

Weekends: lie-ins, homework, matches at 11:00 on Saturdays (PS 11), walks by the lake.

## School calendar
| When | Event | Ref |
|---|---|---|
| 1 Sept | Train leaves 11:00, arrives after dark; Sorting and start-of-term feast | PS 6-7 |
| 2nd week Sept | Quidditch trials | PS 7 |
| Oct onward | Hogsmeade weekends, third year and up, with permission | PoA 8, OotP 16 |
| 31 Oct | Hallowe'en feast | PS 10 |
| Nov | First Quidditch match | PS 11 |
| Mid-Dec | List taken of students staying; most go home for ~2 weeks | PS 12 |
| 25 Dec | Presents at bed foot; Christmas feast | PS 12 |
| Jan | Apparition lessons for sixth-years | HBP 17 |
| Feb-Mar | Second round of matches | PS 13, PoA 13 |
| Easter | Holidays, mostly revision; second-years choose electives | CoS 14 |
| Spring | Quidditch final | PoA 15 |
| June | Exams; O.W.L.s over two weeks, theory mornings, practicals afternoons | PoA 16, OotP 31 |
| Late June | End-of-term feast, House Cup; train home | PS 17, PoA 22 |

## Feasts and decorations
- **Start of term:** Sorting Hat on a four-legged stool. Roast meats, potatoes, Yorkshire pudding, vegetables, gravy; then ice cream, pies, treacle tart, eclairs, trifle (PS 7). Pumpkin juice is the staple drink (GoF 12).
- **Hallowe'en:** a thousand live bats, candlelit pumpkins (PS 10); pumpkins big enough for three men (CoS 8); floating orange streamers; ghosts perform formation gliding (PoA 8).
- **Christmas:** twelve towering firs with icicles or candles; holly and mistletoe festoons (PS 12). Warm, dry enchanted snow (CoS 12). Lights inside armour (PoA 11). Everlasting icicles on banisters, armour singing carols (GoF 22). Garlands on banisters, mistletoe bunches in corridors (HBP 15). Turkeys, crackers that bang like cannon (PS 12).
- **One-offs:** Valentine's pink flowers and heart confetti (CoS 13); Yule Ball with silver frost walls and a fairy-lit rose garden outside (GoF 23).
- **End of term:** hall dressed in the winning house's colours (PS 17).
- **Everyday breakfast:** porridge, kippers, toast, eggs, bacon (CoS 6).

## Owl post
- About a hundred owls stream in at breakfast, circle until they find the owner, drop letters and parcels in laps (PS 8). They enter by the upper windows, shedding rain in wet weather (OotP 12).
- Heavy parcels need teams: six screech owls carry a broom (PS 10).
- Newspaper owls wait to be paid (OotP 12). Howlers are red letters that shout and burn up (CoS 6).
- Owls accept toast and nibble ears (PS 8). Gales blow them off course and ruffle feathers (GoF 27).
- Students send post from the Owlery using school owls (GoF 28).

## Rules, curfew, patrols
- No magic in corridors between classes (PS 7). Forest forbidden (PS 7). Astronomy Tower out of bounds except for classes (PS 15).
- Curfew: corridors empty in the last fifteen minutes before it (HBP 25). Being out of bed after hours costs house points (PS 15).
- Caretaker Filch prowls with a lamp; his cat Mrs Norris patrols alone and fetches him within minutes (PS 8).
- Prefects: a boy and a girl per house from fifth year (OotP 10); they patrol in shifts (OotP 21).
- In emergencies teachers, prefects and ghosts patrol in pairs (CoS 14) and curfew moves to 18:00.
- **Sim:** 2-4 patrollers at night with lanterns; 1-3% of students sneaking out via shortcuts.

---

# Part 2: Inhabitants of the castle

## Ghosts
- Pearly white, slightly transparent (PS 7); shine misty silver and give faint light in the dark (PS 7, PoA 9).
- Glide through walls, doors, tables and people. Passing through one feels like an icy shower (CoS 8). They cannot eat or easily touch things.
- They are imprints of dead wizards who feared moving on (OotP 38).
- House ghosts: Nearly Headless Nick (Gryffindor; ruff, doublet, plumed hat, helpful); Fat Friar (Hufflepuff; cheerful monk); Bloody Baron (Slytherin; gaunt, staring, silver bloodstains, chains); Grey Lady (Ravenclaw; tall, long-haired, aloof) (PS 7, CoS 8, DH 31). Also Moaning Myrtle in a bathroom (CoS 9) and Professor Binns, who enters through the blackboard (CoS 9).
- **Sim:** drift at 0.5-1 m/s, ignore collision, idle in conversation groups, attend feasts. Desaturated silver, 30-50% opacity, faint cool light.

## Portraits
- Subjects move, sleep, snore, talk and visit other frames in the same building (PS 8, PoA 6). An absent subject leaves an empty background (PS 9).
- They whisper and point at passers-by (PS 7), follow with their eyes (OotP 37), feign sleep to eavesdrop (OotP 22), scold runners (OotP 32).
- News travels frame to frame faster than walking (GoF 17). A guide can run ahead through successive paintings (PoA 6).
- Crowding: visitors squeeze in and hosts make room (OotP 28). They can travel to another portrait of themselves elsewhere (DH 12).
- Subjects include knights, ladies in crinolines, card players, fruit bowls, landscapes (PoA 6, PoA 8, GoF 21, OotP 28). Tapestry figures also move (OotP 18).
- **Sim:** each portrait a small state machine (sleep / idle / watch / chat / visit). Keep a persistent home frame; cap visitors per frame at 3-4.

## Armour and statues
- Harry suspects the armour walks (PS 8). Suits laugh wheezily (GoF 12), creak their helmets round to watch (OotP 29, DH 29), normally squeak when moving (GoF 15).
- Easily knocked over with a huge crash (PS 9).
- Animated en masse by "Piertotum Locomotor" to defend the school (DH 30).
- Statues and gargoyles can talk or move: the headmaster's gargoyle, staff-room gargoyles (OotP 17), a muttering bust (OotP 32).
- **Sim:** mostly still; occasional head turn toward a passer-by, weight shift, visor twitch. Rare night relocation.

## Poltergeist mischief
Peeves is the model; SPEC asks for original characters, so reuse the behaviour.
- Small man with wicked dark eyes and wide mouth; solid and colourful, unlike ghosts; loud clothes, orange bow tie, belled hat (PS 7, CoS 8, GoF 12). Can turn invisible (PS 8).
- Floats cross-legged or upside down, swoops, cackles.
- Pranks: drops wastepaper baskets, pulls rugs, pelts chalk (PS 8); writes on blackboards (PS 9); loosens carpets (PS 16); jams keyholes with gum (PoA 7); water balloons (GoF 12); topples vases and busts (GoF 15, OotP 14); juggles torches, snuffs candles (OotP 30).
- Only the Bloody Baron really controls him (PS 7).
- **Sim:** one agent, picks a target in a busy corridor every few minutes; props reset later by staff.

## Stairs
- 142 staircases of every kind; some reroute on Fridays; some have a vanishing step (PS 8). Many trick steps swallow a leg (GoF 12). One swivelling staircase (OotP 32).
- Experienced students jump trick steps automatically; newcomers get stuck and are hauled out (GoF 12). Students complain when diverted (OotP 32).
- **Sim:** treat each movable stair as a nav-link with states. Experienced NPCs skip trick steps; first-years fail 10-20% of the time.

## House-elves
- Small, bat-eared, tennis-ball eyes (CoS 2); wear crest-stamped tea towels (GoF 21). Work at night out of sight (HBP 18) and can Apparate within the castle.

---

# Part 3: Creatures

Sizes marked ~ are suggestions.

## Owls
- Breeds named: snowy, tawny, barn, screech, eagle, brown, grey (PS 1, PS 5, PS 9, PS 10). Tiny hyperactive scops-type (PoA 22).
- Hundreds roost in the Owlery by day (GoF 15); hunt at night and return at dawn (OotP 14). A few circle the tower in daytime.
- Intelligent and emotive: dignified, offended, affectionate; hold out a leg for letters.
- **Sim mix:** tawny 35%, barn 25%, brown/grey 20%, eagle 8%, snowy 5%, small 7%. Wingspans 0.6-1.8 m. Silent flight, deep slow beats, glides, head-stable.

## Mundane animals in SPEC 11
| Animal | Canon | Sim |
|---|---|---|
| Crows | Ravens used in Charms class (OotP 18) | Rooks/ravens over towers and forest edge |
| Bats | Live bats at Hallowe'en (PS 10) | Emerge from towers and harbour at dusk |
| Cats | Allowed pet (PS 5); Mrs Norris, scrawny, dust-coloured, lamp-like eyes (PS 8); Crookshanks, huge ginger, squash-faced (PoA 4) | Wander corridors, sleep by fires |
| Rabbits | Incidental only | Lawn edges at dawn and dusk |
| Deer | Live in the forest (OotP 30) | Red/roe deer herds in clearings |
| Fish | Small silver fish in the lake (GoF 26) | Shoals in shallows and weed |
| Fireflies | Not mentioned. Living fairies serve as lights (GoF 23) | Use as fairies or summer glow-worms by the lake |

## Giant squid
- Lives in the lake. Gentle: basks in warm shallows while students tickle its tentacles (PS 16); drifts across the surface (PoA 16); waves tentacles lazily (PoA 22); pushes a fallen first-year back into his boat (GoF 12); swims alongside students (OotP 38).
- No size or colour given. **Sim:** 15-25 m, muted reddish brown; mostly deep, surfacing on warm days.

## Merpeople (GoF 26)
- Greyish skin, long wild dark-green hair (purplish in HBP 30), yellow eyes, broken teeth, pebble ropes, powerful silver fish tails, spears.
- Village deep in the lake: crude algae-stained stone dwellings, weed gardens, pet grindylows on stakes, a square with a giant crude statue.
- Song is beautiful underwater and screeching above (GoF 25). Proud, territorial. Sing below the surface at funerals (HBP 30).
- Lake bed for context: visibility ~3 m, black weed forests, mud plains with stones, green weed meadows (GoF 26).

## Grindylows
- Small, sickly green water demons with sharp little horns, pointed teeth, long spindly brittle fingers (PoA 8, GoF 26).
- Lurk in weed, grab swimmers in groups. **Sim:** ~0.6-1 m.

## Hippogriffs (PoA 6)
- Hindquarters of a horse; forelegs, wings and head of a giant eagle. Steel-coloured beak, brilliant orange eyes, 15 cm talons.
- Coats: stormy grey, bronze, pinkish roan, chestnut, inky black; feather blends smoothly into hair. Wings ~12 ft (3.7 m) each.
- Proud. Approach with eye contact, no blinking, bow and wait. A returned bow grants trust; insults provoke attack.
- Eat ferrets (PoA 14). Fly with heavy wingbeats. Kept in a paddock by the forest.

## Thestrals
- Skeletal black horses with reptilian look, dragonish heads, white pupil-less eyes, vast leathery bat wings (OotP 10).
- Visible only to those who have seen and accepted death (OotP 21).
- Carnivorous, drawn by blood; eerie shrieking call; superb navigation; pull the carriages. A herd lives in the forest (OotP 21).
- **Sim:** stand very still in gloom; glide more than flap.

## Unicorns
- Adults pure white, bright enough to make snow look grey; golden hooves (GoF 24). Slender, pearly mane; silver blood (PS 15).
- Foals pure gold; silver at about two; horn at about four; white at about seven (GoF 26).
- Shy, hard to catch, prefer women (GoF 24). **Sim:** rare, deep forest and moonlit clearings; flee from groups.

## Centaurs
- Human torso on horse body. Chestnut with red beard; black-bodied and wild-looking; palomino with white-blond hair (PS 15).
- Carry longbows and quivers; herd of about fifty (OotP 30, OotP 33).
- Proud, aloof, read the stars, speak cryptically, resent servitude. **Sim:** small bands in deep forest; watch, then withdraw.

## Acromantulas (CoS 15)
- Giant spiders: cart-horse sized, eight eyes, black and hairy, clicking pincers. The patriarch is elephant-sized, greying, blind with milky eyes.
- Speak. Colony in a steep hollow around a misty domed web. `[FB]` Leg span up to 15 ft (4.5 m).
- Spiders flee a basilisk (CoS 16). **Sim:** restrict to one deep-forest zone; web density rises toward it.

## Other creatures for the deep forest and grounds
| Creature | Look and behaviour | Ref |
|---|---|---|
| Werewolf | Transforms at full moon. Rumoured in the forest | PS 15, PoA 20 |
| Troll | 12 ft, granite-grey, lumpy, tiny head, club | PS 10 |
| Giant | Grawp ~16 ft; uproots trees | OotP 30 |
| Dementor | Tall, hooded, gliding; cold and darkness spread; groups of 100 | PoA 5, PoA 20 |
| Bowtruckle | Like a living twig, eats woodlice; guards wand trees `[FB]` | OotP 15 |
| Niffler | Fluffy black, long snout, spade paws, seeks shiny things | GoF 28 |
| Pixie | 20 cm, electric blue, shrill, chaotic | CoS 6 |
| Gnome | Small, leathery, potato-like bald head; garden pest | CoS 3 |
| Flobberworm | Utterly inert worm | PoA 8 |
| Basilisk | Vast poison-green serpent; in the Chamber only | CoS 17 |
| Three-headed dog | Fills a corridor; sleeps to music | PS 9, PS 16 |
| Phoenix | Swan-sized, crimson and gold | CoS 17 |
| Boarhound | Hagrid's huge black, cowardly Fang | PS 8 |
| Patronus | Silver, glowing animal form | PoA 21 |

**Sim density:** keep magical creatures rare. One sighting every several minutes of exploration feels truer than a zoo.
