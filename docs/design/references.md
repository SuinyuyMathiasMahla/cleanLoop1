# Design references (SCRUM-58)

What the Scrum Master picked as references for the CleanLoop redesign. Later design
work reads this file before proposing anything, so the redesign follows these choices
rather than generic defaults.

## 1. What we like

### Directions picked (from six deliberately different sketches)

- **Volcanic editorial**: very large type, high contrast, laterite red.
- **Rainforest organic**: soft organic shapes, warm earth colours.
- **Field signage**: blunt, high-visibility, readable in direct sunlight.

Not picked: playful chunky (game-like), quiet premium (muted and airy), civic poster
(flat geometric blocks).

### Apps

Google's own apps on a Pixel 7: how everything comes together as one system (Material 3
Expressive as Google ships it). Tactile, modern skeuomorphic interfaces, with some bento
layout. The goal is a balance of all three.

Android 17 and its system Google apps are the benchmark for feel: visual effects on every
tap, haptics and rich animation, and with all that the UX is still excellent. Expressive
effects must never cost clarity or speed; they should make the next step more obvious.

### Image

Pinterest: "Soft 3D components" (https://pin.it/2NeOwfdSp). What it shows:

- Bento tiles of different sizes, raised off the page by soft, matte depth: a single
  gentle shadow and a lighter top edge, no hard outlines.
- A muted sage and grey-green ground, with terracotta and sand as the warm accents, and
  cream for the lighter surfaces.
- Layered landscape and contour shapes (mountains, waves) used as both data and
  decoration. This connects directly to Mount Cameroon above Buea.
- Clay- or paper-like textures, pill toggles, round dials and 3D charts that look as if
  you could press them.

### What we take from it

| From                 | Keep                                                                          |
| -------------------- | ----------------------------------------------------------------------------- |
| Volcanic editorial   | Big, confident headlines; laterite terracotta as a key colour                 |
| Rainforest organic   | Sage and forest greens; organic shapes from the M3 Expressive shape library   |
| Field signage        | Actions and statuses that are unmistakable outdoors, in sunlight, at a glance |
| Pixel / Google apps  | One coherent system: M3 Expressive tokens, motion springs, shape morphing     |
| Android 17           | Tap effects, haptics and animation everywhere, with no loss of usability      |
| Tactile / skeuomorph | Surfaces with matte depth that look pressable; buttons that physically react  |
| Bento                | Home and dashboard screens built from tiles of mixed sizes                    |
| Pinterest image      | Contour lines as a motif (Mount Cameroon); sage, terracotta, sand and cream   |

### Corrections after round one (Scrum Master's review)

(Colour rule 2 below is superseded by the three-colour rule in section 5.)

Round one (three directions) was rejected: none was truly tactile, and each mixed too
many colours. Two rules now override anything above:

1. **Tactile, modern skeuomorphism is the core of the look, not a seasoning.** Surfaces
   are rendered as physical material: raised modules with a lit top edge and a cast
   shadow, recessed wells for inputs, tracks and readouts, convex keys that sink when
   pressed, knobs, indicator lights, and engraved detail. Bento arranges these modules.
   Flat cards with one soft shadow are not enough.
2. **One material colour plus one accent.** Each theme is one base material in its own
   tones (light to dark) plus a single accent for the main action, lit indicators and the
   active state. A semantic error red appears only in actual error states. Statuses are
   told apart by light, position, shape and label, not by extra hues.

Round two (one tactile "field instrument" direction in three material pairings) was
also rejected. Back to the drawing board: no more directions until the references
pin down what "tactile and modern skeuomorphic" means here.

Still true: text and actions meet WCAG AA and read clearly in sunlight. On low-end
phones, depth uses static gradients and shadows only: no blur filters, no backdrop
effects, no animated shadows. Contour detail is a light vector shape, never an image.

## 2. What we would call generic

### Marked as generic (from eight common patterns)

- **Admin template dashboard**: a row of four coloured stat tiles, a line chart, then a
  table. The admin portal must not open like this.
- **Endless card rows**: dot or icon, a line of text, a chevron, repeated down the screen.
  Lists need hierarchy, grouping and varied tile sizes instead.
- **The current CleanLoop look**: forest-green header, white cards, dark tab bar, leaf
  logo. The Scrum Master wants a complete refactor of both clients, not a reskin.

Not marked: stock Material, the eco cliche, gradient glass, flat people illustrations,
grey neumorphism. These are not endorsed either; they simply were not called out.

### Rule that follows (generic)

A screen that keeps any structure of today's CleanLoop screens just because it exists,
or that opens on the admin-template or card-row patterns above, fails review.

## 3. Buea itself

24 openly licensed photos from Wikimedia Commons, chosen for what CleanLoop's users see
every day: the mountain, the weather, the streets, the markets, and the waste and floods
after rain. The colours below were sampled from the photos themselves (six-cluster
k-means on each image), not picked by eye. Only colours and observations are taken from
these photos; none of them is copied into the apps. If a photo is ever used, credit its
author under its licence.

### What the photos show

- **Most of Buea is muted.** Mist and low cloud over Fako, olive savanna, black lava
  fields and wet brown earth fill nearly every frame. The saturated colours are small and
  sharp: tea-estate green, the yellow taxis, the red of Bakossi regalia, a blue sky after
  rain.
- **This matches the brief.** A muted, tactile base (mist, olive, lava, earth) with a few
  signage-bright accents (taxi yellow, regalia red, tea green) gives the soft-3D bento
  look from reference 1 and the field-signage clarity together.
- **The real conditions of use:** rain, flooded roads, potholes, mud, bright overcast
  glare, people outdoors and on the move. Reports are made standing in the street, often
  in the rain.
- **Mount Cameroon is everywhere.** It is the backdrop of most views, its lava flows
  have visible ridges, and its contours suit a motif drawn as a light vector shape.

### Sampled colour families

| Family         | Sampled hex                   | Where it comes from                     |
| -------------- | ----------------------------- | --------------------------------------- |
| Basalt (lava)  | `#2B282B` `#4A4544` `#726A64` | 1999 lava flow, old lava fields         |
| Fako mist      | `#DDE1EA` `#B7C5D3` `#A5B3BE` | Cloudy roads, Bongo Square mornings     |
| Savanna moss   | `#3E452A` `#595C3C` `#777459` | Grassland and savanna on the mountain   |
| Tole tea       | `#1A500C` `#4B8E22` `#74B357` | Fresh tea leaves at Tole Tea Estate     |
| Laterite earth | `#4A372E` `#893E11` `#B89977` | Market ground, roads after a downpour   |
| Taxi yellow    | `#DAAE39`                     | The yellow taxis on every street        |
| Regalia red    | `#D5142F`                     | Bakossi parade, South West culture fest |
| Atlantic blue  | `#028CDA`                     | Clear sky over Buea after rain          |

These families are a pool to choose from, not a palette to use all at once: a theme
takes one family as its material and one other colour as its accent (see the
corrections in section 1). Basalt replaces pure black, and mist replaces neutral grey
and white.

### Photo sources (Wikimedia Commons)

| #   | File                                                               | Licence       | Author                     |
| --- | ------------------------------------------------------------------ | ------------- | -------------------------- |
| 1   | Savanna on Mt Cameroon.jpg                                         | CC BY-SA 3.0  | Amcaja                     |
| 2   | Volcanic sand on Mount Cameroon.JPG                                | CC BY-SA 3.0  | Amcaja                     |
| 3   | A community market in Buea.jpg                                     | Public domain | Sodeit                     |
| 4   | Lava Flow from Mt Cameroon 1999 eruption (21562945615).jpg         | CC BY-SA 2.0  | Bernard Dupont             |
| 5   | Cloudy-Buea-road.jpg                                               | CC BY-SA 4.0  | Gueleu Sylvie Farida       |
| 6   | Tropical rain forest Mount Cameroon.jpg                            | CC BY-SA 4.0  | Atabong Armstrong          |
| 7   | View of Buea from Mt Cameroon.jpg                                  | CC BY-SA 4.0  | Josephine Lifanje          |
| 8   | Hot sunny day in Buea.jpg                                          | CC BY-SA 4.0  | BabyBen98                  |
| 9   | A rainy day in Buea.jpg                                            | CC BY-SA 4.0  | BabyBen98                  |
| 10  | Gloomy morning weather in buea around Bongo Square Buea.jpg        | CC BY-SA 4.0  | BabyBen98                  |
| 11  | Governors street after a heavy downpour in Buea. 01.jpg            | CC BY-SA 4.0  | Adesolive                  |
| 12  | Consequences of rainfall in Buea south-west Region of Cameroon.jpg | CC BY-SA 4.0  | Dera11329                  |
| 13  | Mount Cameroon (ASTER).jpg                                         | Public domain | NASA/METI/AIST, ASTER team |
| 14  | Buea in the morning.jpg                                            | CC BY-SA 4.0  | JayManSnaps                |
| 15  | Empty Central Market.jpg                                           | CC BY-SA 4.0  | Nkwi Cyril                 |
| 16  | Fresh tea leaves at Tole Tea Estate.jpg                            | CC BY-SA 4.0  | Adesolive                  |
| 17  | Bakossi Parade at the South West Festival of Culture 01.jpg        | CC BY-SA 4.0  | Black Lyn                  |
| 18  | Chief in yellow.jpg                                                | CC BY-SA 4.0  | Adesolive                  |
| 19  | Le Mont Cameroun majestueux vu depuis Buea.jpg                     | CC BY 4.0     | Baker landry               |
| 20  | UB Junction Molyko.jpg                                             | CC BY-SA 4.0  | Adesolive                  |
| 21  | Mt. Cameroon old lava flows.jpg                                    | CC BY-SA 3.0  | Amcaja                     |
| 22  | Great Soppo Buea.jpg                                               | CC0           | Adesolive                  |
| 23  | Farmers Harvest Display at the South West Festival of Culture.jpg  | CC BY-SA 4.0  | Adesolive                  |
| 24  | Aerial view of St Luke Street in Buea Cameroon.jpg                 | CC BY-SA 4.0  | Etappe                     |

Each file is at `https://commons.wikimedia.org/wiki/File:<name>`.

## 4. Style board (round three)

After both rounds were rejected, the Scrum Master asked for a wide range of non-generic
UI styles, not only tactile ones, to react to until the right ones turn up. 47 shots
from Dribbble across 24 styles, two per style where possible. Each link opens the
designer's own page; nothing is copied. Picks and rejections go here once given.

| #   | Style                 | Shot                                                                                                                                                                   |
| --- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Neo-brutalism         | [Neo brutalism mobile app concept](https://dribbble.com/shots/25484234-Neo-brutalism-mobile-app-concept)                                                               |
| 2   | Neo-brutalism         | [Neo Brutalism SaaS Dashboard App](https://dribbble.com/shots/21523865-Neo-Brutalism-SaaS-Dashboard-App)                                                               |
| 3   | Swiss editorial       | [Swiss style dark/white dashboard](https://dribbble.com/shots/2165050-Swiss-style-dark-white-dashboard)                                                                |
| 4   | Swiss editorial       | [Swiss style white dashboard](https://dribbble.com/shots/2165494-Swiss-style-white-dashboard)                                                                          |
| 5   | Editorial magazine    | [Fashion App Onboarding UI/UX - Streetwear and Editorial Mobile App](https://dribbble.com/shots/27775262-Fashion-App-Onboarding-UI-UX-Streetwear-Editorial-Mobile-App) |
| 6   | Editorial magazine    | [Bloglife - Editorial Blog Reader and Publishing Mobile App](https://dribbble.com/shots/27895662-Bloglife-Editorial-Blog-Reader-Publishing-Mobile-App)                 |
| 7   | Retro-futurism        | [Safe Place: UI for the End of the World](https://dribbble.com/shots/27771147-Safe-Place-UI-for-the-End-of-the-World)                                                  |
| 8   | Retro-futurism        | [Web Design and Development and 3D - Skate Shop](https://dribbble.com/shots/27901636-Web-Design-Development-3D-Skate-Shop)                                             |
| 9   | Y2K                   | [Static FM: Y2K Retro Desktop Radio UI](https://dribbble.com/shots/27880691-Static-FM-Y2K-Retro-Desktop-Radio-UI)                                                      |
| 10  | Y2K                   | [Dashboard UI Interior Design - RoomSketch](https://dribbble.com/shots/27040128-Dashboard-UI-Interior-Design-RoomSketch)                                               |
| 11  | Liquid glass          | [Liquid glass Sleep and Meditation mobile app UI design](https://dribbble.com/shots/27597049-Liquid-glass-Sleep-Meditation-mobile-app-UI-design)                       |
| 12  | Liquid glass          | [Liquid Glass UI Modal Window](https://dribbble.com/shots/26536796-Liquid-Glass-UI-Modal-Window)                                                                       |
| 13  | Claymorphism          | [Claymorphism Kids Learning Mobile App UI/UX Design](https://dribbble.com/shots/27571529-Claymorphism-Kids-Learning-Mobile-App-UI-UX-Design)                           |
| 14  | Claymorphism          | [Bible Mobile App Screen](https://dribbble.com/shots/27732411-Bible-Mobile-App-Screen)                                                                                 |
| 15  | Bento                 | [Bento Grid Mobile App](https://dribbble.com/shots/24496740-Bento-Grid-Mobile-App)                                                                                     |
| 16  | Bento                 | [Bento Grid Productivity Dashboard Mobile App UI/UX Design](https://dribbble.com/shots/27571512-Bento-Grid-Productivity-Dashboard-Mobile-App-UI-UX-Design)             |
| 17  | Dot matrix            | [New Nothing OS 4.0 Concept](https://dribbble.com/shots/25627970-New-Nothing-OS-4-0-Concept)                                                                           |
| 18  | Dot matrix            | [Wrist-first Smartwatch OS: Glance, Reply and Controls UI](https://dribbble.com/shots/27898786-Wrist-first-Smartwatch-OS-Glance-Reply-Controls-UI)                     |
| 19  | Terminal              | [Terminal UI Portfolio (web concept)](https://dribbble.com/shots/27272226-Terminal-UI-Portfolio-web-concept)                                                           |
| 20  | Terminal              | [Dashboard Terminal](https://dribbble.com/shots/26767482-Dashboard-Terminal)                                                                                           |
| 21  | Hand-drawn            | [Petask - Pet Care Super App](https://dribbble.com/shots/27881260-Peta-k-Pet-Care-Super-App)                                                                           |
| 22  | Hand-drawn            | [Mobile App UX Sketching - Health Tracker UI Concept](https://dribbble.com/shots/27644022-Mobile-App-UX-Sketching-Health-Tracker-UI-Concept)                           |
| 23  | Paper collage         | [Collage App UI - Social Media and Photo Journal Concept](https://dribbble.com/shots/27353812-Collage-App-UI-Social-Media-Photo-Journal-Concept)                       |
| 24  | Paper collage         | [Social Media Profile Concept](https://dribbble.com/shots/27021735-Social-Media-Profile-Concept)                                                                       |
| 25  | Kinetic type          | [Agency - Typography App Concept](https://dribbble.com/shots/15710485-Agency-Typography-App-Concept)                                                                   |
| 26  | Pixel art             | [Zyrobyte - Web3 - UX Highlight Homepage](https://dribbble.com/shots/27436356-Zyrobyte-Web3-UX-Highlight-Homepage)                                                     |
| 27  | Pixel art             | [Zyrobyte - Web3 Infrastructure Platform - Pricing](https://dribbble.com/shots/27399956-Zyrobyte-Web3-Infrastructure-Platform-Pricing)                                 |
| 28  | Monochrome            | [World Time Mobile App UI](https://dribbble.com/shots/26376023-World-Time-Mobile-App-UI)                                                                               |
| 29  | Monochrome            | [Driver Dispatch Mobile App for Fleet Operations](https://dribbble.com/shots/27367489-Driver-Dispatch-Mobile-App-for-Fleet-Operations)                                 |
| 30  | Skeuomorphism         | [Skeuomorphism App](https://dribbble.com/shots/9032589-Skeuomorphism-App)                                                                                              |
| 31  | Skeuomorphism         | [Music App Design - Skeuomorphism](https://dribbble.com/shots/14108808-Music-App-Design-Skeuomorphism)                                                                 |
| 32  | Risograph             | [Recall - Flashcard App UI](https://dribbble.com/shots/27663241-Recall-Flashcard-App-UI)                                                                               |
| 33  | Risograph             | [Cu and Co Website](https://dribbble.com/shots/6723780-Cu-Co-Website)                                                                                                  |
| 34  | Maximalist            | [Website Design For Hair Salon](https://dribbble.com/shots/27017620-Website-Design-For-Hair-Salon)                                                                     |
| 35  | Maximalist            | [Hair Salon Website Design](https://dribbble.com/shots/27017617-Hair-Salon-Website-Design)                                                                             |
| 36  | Organic shapes        | [Smart Organic Vegetable Shopping mobile App](https://dribbble.com/shots/27595331-Smart-Organic-Vegetable-Shopping-mobile-App)                                         |
| 37  | Organic shapes        | [Organic Food and Farmer Marketplace - Mobile App Concept](https://dribbble.com/shots/27760157--Organic-Food-Farmer-Marketplace-Mobile-App-Concept)                    |
| 38  | Material 3 Expressive | [Mobile App Concept, Reservations, Material 3 Expressive, Dark](https://dribbble.com/shots/25913316-Mobile-App-Concept-Reservations-Material-3-Expressive-Dark)        |
| 39  | Material 3 Expressive | [Mobile App Concept, Reservations, Material 3 Expressive](https://dribbble.com/shots/25913303-Mobile-App-Concept-Reservations-Material-3-Expressive)                   |
| 40  | Isometric 3D          | [Argus 3D mobile app design onboarding animation](https://dribbble.com/shots/25385063-Argus-3D-mobile-app-design-onboarding-animation)                                 |
| 41  | Isometric 3D          | [3D Mobile App](https://dribbble.com/shots/27703147-3D-Mobile-App)                                                                                                     |
| 42  | HUD                   | [Senro PRO - AR Glasses Companion App UI Design](https://dribbble.com/shots/27793130-Senro-PRO-AR-Glasses-Companion-App-UI-Design)                                     |
| 43  | HUD                   | [Tennis Training and Live Match Streaming Mobile App UI Animation](https://dribbble.com/shots/27842493-Tennis-Training-Live-Match-Streaming-Mobile-App-UI-Animation)   |
| 44  | Illustrated           | [Padel Sports App UI Design - Modern Onboarding and Login flow](https://dribbble.com/shots/26831335-Padel-Sports-App-UI-Design-Modern-Onboarding-Login-flow)           |
| 45  | Illustrated           | [Tarot Reading Mobile App UI/UX Design](https://dribbble.com/shots/27667144-Tarot-Reading-Mobile-App-UI-UX-Design)                                                     |
| 46  | Big type              | [Velto - Running Website](https://dribbble.com/shots/27678443-Velto-Running-Website)                                                                                   |
| 47  | Big type              | [Belikan - Ecommerce App](https://dribbble.com/shots/27787839-Belikan-Ecommerce-App)                                                                                   |

### Pinterest board (from the Scrum Master's own account)

Numbered with a P so they don't clash with the Dribbble numbers above. Searches
leaned towards what suits CleanLoop's users: civic and public-service apps, African
product design, map-led flows, signage, high contrast and big touch targets, next to
the bolder styles. P38 is the original soft-3D pin from reference 1.

| #   | Style                         | Pin                                                |
| --- | ----------------------------- | -------------------------------------------------- |
| P1  | Civic and city apps           | https://www.pinterest.com/pin/387731849196503786/  |
| P2  | Civic and city apps           | https://www.pinterest.com/pin/933230354041471590/  |
| P3  | Neo-brutalism                 | https://www.pinterest.com/pin/946811521680804224/  |
| P4  | Neo-brutalism                 | https://www.pinterest.com/pin/262968065732296317/  |
| P5  | Neo-brutalism                 | https://www.pinterest.com/pin/489344315783264771/  |
| P6  | Dot matrix                    | https://www.pinterest.com/pin/410531322309646233/  |
| P7  | Dot matrix                    | https://www.pinterest.com/pin/1131740581424885097/ |
| P8  | Swiss grid                    | https://www.pinterest.com/pin/1100989440188808511/ |
| P9  | Swiss grid                    | https://www.pinterest.com/pin/656540451928713079/  |
| P10 | Swiss grid                    | https://www.pinterest.com/pin/786863366192912852/  |
| P11 | Editorial big type            | https://www.pinterest.com/pin/241927811228990403/  |
| P12 | Editorial big type            | https://www.pinterest.com/pin/252342385363825571/  |
| P13 | Editorial big type            | https://www.pinterest.com/pin/590182726219405875/  |
| P14 | Signage and wayfinding        | https://www.pinterest.com/pin/443745369559082680/  |
| P15 | Signage and wayfinding        | https://www.pinterest.com/pin/453667362472825709/  |
| P16 | Signage and wayfinding        | https://www.pinterest.com/pin/443745369553836704/  |
| P17 | Map-led                       | https://www.pinterest.com/pin/658792251788731073/  |
| P18 | Map-led                       | https://www.pinterest.com/pin/1024991196433278397/ |
| P19 | Map-led                       | https://www.pinterest.com/pin/720083427974862015/  |
| P20 | Illustrated and local         | https://www.pinterest.com/pin/574701602460046407/  |
| P21 | Illustrated and local         | https://www.pinterest.com/pin/665477282480551180/  |
| P22 | Illustrated and local         | https://www.pinterest.com/pin/65372632079290520/   |
| P23 | Risograph print               | https://www.pinterest.com/pin/616782111515486367/  |
| P24 | Risograph print               | https://www.pinterest.com/pin/785455991232335675/  |
| P25 | Risograph print               | https://www.pinterest.com/pin/4594656915699685760/ |
| P26 | High contrast and big targets | https://www.pinterest.com/pin/881157483366234556/  |
| P27 | High contrast and big targets | https://www.pinterest.com/pin/1109644795741998592/ |
| P28 | High contrast and big targets | https://www.pinterest.com/pin/1096837684270547032/ |
| P29 | Collage                       | https://www.pinterest.com/pin/607000856072877384/  |
| P30 | Collage                       | https://www.pinterest.com/pin/1134625699845199535/ |
| P31 | Collage                       | https://www.pinterest.com/pin/1049620256931924564/ |
| P32 | Retro-futurism                | https://www.pinterest.com/pin/996280748848236003/  |
| P33 | Retro-futurism                | https://www.pinterest.com/pin/599119556726435406/  |
| P34 | Retro-futurism                | https://www.pinterest.com/pin/1138284874608888864/ |
| P35 | Bento                         | https://www.pinterest.com/pin/393713192443120670/  |
| P36 | Bento                         | https://www.pinterest.com/pin/883972233114151512/  |
| P37 | Bento                         | https://www.pinterest.com/pin/580823683232333714/  |
| P38 | Tactile and skeuomorphic      | https://www.pinterest.com/pin/1148277236264535217/ |
| P39 | Tactile and skeuomorphic      | https://www.pinterest.com/pin/807059195777019306/  |
| P40 | Tactile and skeuomorphic      | https://www.pinterest.com/pin/274297433603175697/  |
| P41 | Dark utility                  | https://www.pinterest.com/pin/577586720963295420/  |
| P42 | Dark utility                  | https://www.pinterest.com/pin/565835140687520821/  |
| P43 | Dark utility                  | https://www.pinterest.com/pin/1108378158348742758/ |
| P44 | Public service                | https://www.pinterest.com/pin/1032661389582439101/ |
| P45 | Public service                | https://www.pinterest.com/pin/562950022183865477/  |
| P46 | Public service                | https://www.pinterest.com/pin/483574078764639814/  |

## 5. Picks from the boards, and the colour rule

### Colour rule (Scrum Master, overrides every earlier colour note)

At most three colours. Two primaries and one secondary:

- **Primary 1 is white or black**, depending on the theme (white in light, black in dark).
- **Primary 2** is the brand colour.
- **Secondary** is one supporting colour.

Everything else (text, surfaces, borders, disabled, statuses) is a shade of those three.
No extra hues. Statuses are told apart by shade, icon and label.

### Picks

| Pick | What it is                                         | What I see                                                                                                                                                                                                                                                                                                  |
| ---- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 14   | Dribbble, "Bible Mobile App Screen" (claymorphism) | Warm dark brown ground, cream cards, one amber accent. Serif headlines and a personal greeting with a short note. Pill-shaped day chips holding a round date. Cards scroll sideways, some tilted slightly. Photo cards with a dark fade and a serif title. Calm and warm. Already a three-colour palette.   |
| 47   | Dribbble, "Belikan - Ecommerce App" (big type)     | White ground, black pill buttons, red brand used sparingly (logo, badges, the active nav pill). Photo-led cards with large radii. A floating pill nav bar whose active item grows into a labelled pill. The camera search screen frames the subject with corner brackets. Three colours: white, black, red. |
| P10  | Pinterest, schedule app (Swiss grid)               | Warm off-white ground, charcoal for emphasis (selected date, hero card, add button), a sage tint for the highlighted item. Big bold name in the greeting. A hero card with a misty mountain photo and progress ("3 / 5"). Handwritten notes ("Small steps, big results"). Thin dividers, a clean timeline.  |
| P27  | Pinterest, launcher setup (high contrast)          | Pure black and white. Chunky raised tiles with soft 3D edges, a raised analogue clock, pill buttons with a round arrow key. A photo framed inside a widget. A bento of widgets. Very high contrast.                                                                                                         |
| P38  | Pinterest, soft-3D components (reference 1)        | Bento tiles raised with matte depth, sage-grey ground with terracotta and sand, layered mountain shapes.                                                                                                                                                                                                    |

### What they share

- **Two or three colours each:** a light or dark base, a near-black or deep tone, and one
  accent. This fits the colour rule exactly.
- **Real photos carry the content:** landscapes, products, people. For CleanLoop that means
  report photos, and Mount Cameroon as the hero (P10's misty mountain is close to Fako).
- **A warm, personal voice:** a big greeting with the person's name, a short human note
  (handwriting in P10, serif in 14).
- **Pills everywhere:** pill buttons, pill chips, and a pill nav whose active item expands.
- **Chunky, touchable tiles in a bento,** with soft depth on the main controls (P27, P38),
  not on everything.
- **Cards that scroll sideways** for collections (14, 47, P10).
- **Strong type contrast:** bold names and headings against light secondary text.
- **Corner brackets framing the camera subject** (47), a natural fit for reporting waste.

### Fit for CleanLoop's users

Large pill targets, high-contrast black and white, and photo-led cards suit outdoor use and
mixed literacy. Watch-outs: keep photos small and cached on slow data, give handwriting only
to decoration and never to information, and keep sideways scrolling to one row per screen
with a visible "See all".

### Chosen colours

The Scrum Master confirmed the read of the five picks and chose **white, Fako forest and
sage**:

| Role      | Light theme           | Dark theme                                     |
| --------- | --------------------- | ---------------------------------------------- |
| Primary 1 | White `#FFFFFF`       | Black `#000000`                                |
| Primary 2 | Fako forest `#1E3527` | Fako forest, lighter shades for text and lines |
| Secondary | Sage `#A7B9A0`        | Sage `#A7B9A0`                                 |

To keep this from sliding back into today's generic green look: white (or black) dominates.
Forest is used as ink, pills and chunky controls, never as large header slabs. Sage is a
tint for highlights and selected states, and photos carry most of the colour on screen.

## 6. Elements, one at a time

Built with the official Material 3 web components (`@material/web` 2.4.1), Google Sans Flex,
Material Symbols Rounded and real Buea photos, each shown in light and dark.

### Element 1: the "Report waste" control (chosen: A, mountain card)

Three options were shown: A, mountain card; B, a viewfinder key; C, a wide report pill in the
navigation bar. The Scrum Master chose **A**:

- A photo of Mount Cameroon from Buea (about 75 KB, cached) fills a card with rounded corners
  and a forest scrim. The question "Seen waste nearby?" is written on it, and a short
  handwritten note ("under a minute") is the only decoration.
- A Material 3 filled button, "Report waste", with a camera icon, 60 px tall, pill-shaped. It
  morphs to a tighter corner when pressed, with a ripple and a 16 ms vibration.
- Next to it, a white filled icon button (56 px) to report from a photo already taken.
- It sits under a personal greeting ("Good morning, Enow", with the area and the weather), with
  the Material 3 navigation bar below.

### Element 2: your reports under the card (chosen: A, live tracker)

Three options were shown: A, a live tracker; B, a sideways photo strip with status pills; C, a
timeline without photos. The Scrum Master chose **A**:

- Only the report still in progress gets a card (surface-container-low, 24 px corners): a
  52 px photo, the place in bold, and the status with how long ago ("Crew on site · 6 min ago").
- A four-step bar under it: Sent, Crew, On site, Cleaned. Done steps are forest, the current
  step is sage with a soft pulse (effects curve), steps to come are a pale shade. The current
  step's word is bold. French fits: Envoyé, Équipe, Sur place, Nettoyé.
- Finished reports shrink to one line: a tick, "4 cleaned this month", and "See all".
- The whole card is one press target with a ripple and an 8 ms vibration.

### Element 3: the top of the home screen (chosen: B, connection state)

Three options were shown: A, a big greeting with an EN/FR segmented button; B, the greeting with
a round profile initial and an offline strip; C, a compact one-line greeting with chips. The
Scrum Master chose **B**:

- The big greeting stays ("Good morning," / name / area and weather), with a 44 px round
  initial on the right (sage in light, forest in dark) that opens the profile. Language lives
  in the profile.
- When the data drops, a calm strip (surface-container, 20 px corners, cloud-off icon) says
  "No connection. 1 report saved. It sends by itself when you are back online." It takes the
  tracker's place until the connection returns; the "cleaned this month" line stays. No alarm
  colour: the state is told by icon and words.
- Because the initial opens the profile, **Profile leaves the navigation**, and the navigation
  becomes **a floating pill** on every screen (Scrum Master's call). Tabs left: Home, Reports,
  Alerts.

### Element 4: the floating pill navigation (chosen: C with A's expanding tab)

Three options were shown: A, an expanding pill; B, a labelled pill; C, a pill with a separate
camera key. The Scrum Master asked for C with A's expanding behaviour:

- A floating pill (white with a fine outline in light, surface-container-high in dark,
  elevation 3) holding Home, Reports and Alerts, with a round 64 px camera key beside it, so
  reporting is one tap away on every screen.
- The tab you are on opens into a forest pill with its name (fast spatial spring); the others
  are icons only. Alerts carries a count badge.
- Room is tight on a 320 px screen: French tab names must stay short ("Rapports", not
  "Signalements").

### Icons, type and header (Scrum Master's calls)

- **Icons: Solar** (480 Design, CC BY 4.0, so the apps credit it on an About screen). Linear
  for resting, bold duotone for the active tab, bold for the camera and photo actions.
  Material Symbols, Phosphor, Hugeicons and Lucide were tried and set aside.
- **Font: Google Sans Flex** everywhere, Google's open version of Product Sans (Product Sans
  itself is proprietary and cannot ship). Serif pairings (Instrument Serif, Gloock, DM Serif
  Display) and the Caveat handwritten note were tried and dropped.
- **Labels are light, not bold:** button and tab labels sit around weight 500, not 700.
- **The greeting is replaced by the app's name**, as WhatsApp does: mark and wordmark on the
  left, the profile initial on the right. The area and weather move onto the hero photo as a
  small white label with a pin.
- **Hero line: two weights.** "Seen waste" light (300) and "nearby?" heavy (about 820), 42 px,
  tight spacing, display optical size, with "Report it in under a minute." under it. A
  stronger dark fade sits on the photo so the light half stays clear.

Next: the logo and wordmark (the current mark is a placeholder; the repository has none).

## 7. What makes an icon (Pinterest study, for the CleanLoop logo)

The first three logo directions (Fako ridge, two-tone loop, cl monogram) were rejected as
generic. Before drawing again, 429 pins were collected from the Scrum Master's Pinterest across
seven searches (app icon design, logo mark symbol design, app logo brand identity, logo
construction grid, eco brand identity logo, monogram lettermark logo) and 50 were kept as a
study board, I1 to I50. Pin links are `https://www.pinterest.com/pin/<id>/`.

| Group                      | Pins                                                                                                                                                                                                                                             | Pin ids                                                                                                                                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App icons that own a shape | I1 WhatsApp, I2 Pinterest, I3 Instagram, I4 Framer, I5 App Store, I6 Photos, I7 Gemini, I8 and I9 black glass, I10 green S                                                                                                                       | 673921531775760046, 673921531781459682, 1089730441272610998, 1145532855388649809, 694539573778133216, 1115133557749423079, 1096696946793427368, 637189047324724685, 746260600791306362, 560205641147188292                                                                                  |
| Dark and green app icons   | I11 glowing G, I12 Move, I13 layered strokes, I14 wave, I15 orb                                                                                                                                                                                  | 1143844005386263483, 1083819466607900681, 691372980315166747, 895020125944257038, 305752262208291235                                                                                                                                                                                        |
| Icons with character       | I16 blob, I17 duck, I18 folder face, I19 Bea Bank bee, I20 3D f                                                                                                                                                                                  | 1131036893953206624, 1128011037945690278, 1128011037952522041, 1129418412827972690, 878764946035308237                                                                                                                                                                                      |
| Marks built on one idea    | I21 classics (Target, Shell, McDonald's, Playboy, WWF, Starbucks), I22 leaf in a circle, I23 pinwheel, I24 four-way knot, I25 four blobs, I26 drop, I27 bird, I28 MORE, I29 m, I30 K, I31 sparkle, I32 asterisk, I33 person pin, I34 orange icon | 811844270334976799, 777785798147631090, 591871576060378525, 1050886894309043509, 464152305363052359, 985936543435619880, 1035898351783082015, 933300722808171117, 524387950367991895, 1110067008165045343, 1132303531356958251, 603200943880919920, 647814727636206637, 1100848702693950266 |
| Wordmarks with one tweak   | I35 fuse, I36 robo                                                                                                                                                                                                                               | 886646245389139302, 1088111959994738967                                                                                                                                                                                                                                                     |
| Construction grids         | I37 Apple, I38 Twitter, I39 Toyota, I40 Messenger, I41 Switch, I42 pine stripes, I43 field stripes, I44 Habitat                                                                                                                                  | 205406432994334307, 292663675785246260, 927108273273972486, 52424783158153529, 661395895257135210, 629378116718931650, 1140536674422339314, 905223593877088432                                                                                                                              |
| Eco clichés to avoid       | I45 recycling arrows, I46 "ECO" leaf, I47 eco leaf, I48 sprout in hands, I49 leaf hand, I50 nature badge                                                                                                                                         | 925278685972262825, 1140044093214718201, 1085086103940698814, 1097189527988280048, 582019951868649783, 907545762438799981                                                                                                                                                                   |

### What the strong ones share

1. **One idea, one silhouette.** WhatsApp is a speech bubble with a phone, Pinterest a P that is
   also a pin, Instagram a camera. Each reads as a solid shape at 16 px, even blurred.
2. **Solid shapes, not outlines.** Nearly every strong mark is filled (I21 to I34). Thin outline
   marks look like the UI icons around them. This is why the three rejected directions felt like
   app icons from a set, not a logo.
3. **Negative space does the clever part.** I22 is a leaf cut out of a circle, I23 a pinwheel of
   gaps, I24 a knot made of four shapes. The second meaning appears in the gaps, not added on.
4. **Built on a grid of circles and fixed radii** (I37 to I44): consistent curves, optical
   balance, and the same corner radius as the container.
5. **The app icon is mark plus container.** One bold background (WhatsApp green, Pinterest red,
   Framer blue), the mark filling about 60 to 66 percent of the tile inside the safe area, often
   with soft depth or glass (I5 to I9), as Android 16 and iOS 26 icons now do.
6. **The wordmark is a typeface with one deliberate tweak** (I35 fuse, I36 robo, I28 MORE): one
   joined pair, one cut, one swapped letter. Not a weight change alone.
7. **Ownable, not category.** Leaves, sprouts, hands and recycling arrows (I45 to I50) appear on
   hundreds of eco brands and say nothing about this one. A mark should come from the name or
   what the app does.
8. **Character helps a public app.** I16 to I19 show friendly, slightly 3D icons people remember;
   useful for a city service used by all ages.

### For CleanLoop

A filled, single-silhouette mark from the name or the action (a loop, a report, a pin, a bin
lid, a photo frame), with the second meaning in negative space, drawn on a circle grid, placed in
a forest or sage tile with soft depth, and a Google Sans Flex wordmark with one deliberate
custom detail. No leaves, sprouts, hands or recycling arrows.

### Logo, round two (chosen for now: B, four steps, one loop)

Three filled directions were drawn from the study: A, a map pin with a C cut from its head; B,
the tracker's four steps bent into a ring of four pills; C, a thick c gathering a dot. The Scrum
Master chose **B for now**, with the icon to be revisited later:

- Four round-capped pills on one 11.5-unit circle (stroke 7 on a 48 grid), gaps of about 14
  degrees, one pill lit (white in the app icon, sage on white) as the current step; the rest
  sage, or forest on white.
- App icon: forest gradient tile (#2A4634 to #16281D), 13-unit corners, a fine white edge at 12
  percent, soft shadow; the same tile in light and dark.
- Wordmark: "cleanloop" in Google Sans Flex, light "clean" (360) and firmer "loop" (620), with
  the two o's drawn as one pair of overlapping rings.
- Still open: refine the icon itself (Scrum Master: "we'll fix the icon issue later").

### The citizen home screen, settled

Top to bottom: app bar (four-step mark, cleanloop wordmark, profile initial); the mountain card
(Fako photo, place label, "Seen waste / nearby?" in two weights, "Report it in under a minute.",
Report waste button and photo button); the live tracker for the report in progress, or the
offline strip; the floating pill (Home, Reports, Alerts) with the camera key. Solar icons,
Google Sans Flex, white or black with forest and sage.

### The citizen home, fuller, and first load (agreed)

- **Under the tracker:** a two-tile bento (forest tile "4 of your 5 reports cleaned" with the
  ring mark; light tile "23 cleanups in Molyko this week" with a crew icon), then "Cleaned near
  you": one sideways row of before and after photo cards from the existing community feed
  (place, ward, when, likes, comments) with "See all". The home scrolls under the floating pill.
- **First open:** forest splash (black in dark) with the four-step ring lighting one pill after
  another above the wordmark.
- **First load, no reports:** the mountain card, then "How a report travels" (the four steps
  with Solar icons and short capitals) in the tracker's place, then the community feed.
- **First load, quiet area:** the feed becomes "No cleanups near Molyko yet. Your report could
  be the first one crews clean here." with the ring mark.
- **Slow data:** the mountain card shows at once (bundled photo); the tracker and feed shimmer
  as placeholders with "Slow connection. Your reports will appear as soon as they arrive." No
  centred spinner.

Next screen: Report waste, built part by part.

### Report waste, part 1: the camera (chosen: A, full-screen viewfinder)

The live camera fills the phone (today's app accepts live photos only, so every report is real
and GPS-tagged). White corner brackets (5 px, 24 px corners) frame the waste with "Fit the waste
inside the frame" under them. Top: a **back chevron** in a frosted circle to return (Scrum
Master's change, instead of a close cross), a pulsing LIVE label, and flash on the right. The
tagged place floats under it in a frosted pill ("Molyko junction, tagged"). Bottom: a 78 px
shutter, white ring with a sage centre that morphs and vibrates (20 ms) when pressed.

Open question: the home's photo button (report from a saved photo) conflicts with live-only
reporting; drop it or allow gallery photos with a map pin.

### Report waste, part 2: what did you find? (chosen: C, photo above, question below)

The photo takes the top 300 px with rounded lower corners, the back chevron and a Retake chip
on it, and the tagged place at its foot. Below: the three-step bar (Photo done, Type current,
Send to come) with short capitals, the question in the home hero's two weights ("What did" light,
"you find?" heavy), two large tiles (Overflowing bin, "Full, spilling or broken"; Dumped waste,
"Rubbish left on the ground") with Solar icons in round badges, and a Next button. The chosen
tile turns forest with a tick (sage in dark). All icons are Solar: trash-bin-trash and bag-5
(bold), alt-arrow-left and undo-left-round (linear), map-point (bold).

### Report waste, part 3: send (chosen: C, "Ready to send?", with the photo on top)

Same frame as part 2: the photo on top (about 210 px, rounded lower corners, back chevron and
Retake on it), the three-step bar on Send, "Ready / to send?" in the two weights, the type and
place as tags (the type tag can be tapped to change it), a dashed "Add a note" row marked
optional that opens a Material 3 text field only when wanted, the line "Crews are told as soon
as you send. You can follow it on Home.", and Send report (Solar paper plane).
Approved as shown (Scrum Master): no summary card, since the photo is on top; finished steps on
the bar are a darker green (#4F6255) in dark, matching the tracker.

### Report waste, part 4: after sending (chosen: C, stamp on the photo, plus Report something else)

The photo stays full screen; a 88 px sage disc with a tick springs onto it (fast spatial
spring). A sheet rises with "Report sent." in the two weights, "Crews in Molyko have been told.
Follow each step here or on Home.", the four-step bar lit on Sent, a Back to home button, and a
text button "Report something else" with the camera icon, which reopens the camera.

**No connection, whichever screen:** a white disc with Solar's cloud-cross icon and "Saved, not
lost." with "No connection right now. Your report is safe on this phone and sends by itself
when you are back online." Home then shows the agreed offline strip.

The Report waste flow is settled: camera (part 1), type (part 2), send (part 3), sent or saved
(part 4).

### Your reports, part 1: the list (chosen: B, grouped, with A and C as switchable views)

**B is the default view:** reports grouped into In progress and Cleaned with counts, the newest
active report as a large photo card with its mini four-step bar, the others as rows, and cleaned
reports as before and after pairs. Mine and Community stay as a Material 3 segmented button.

People can switch to **A, a list with mini trackers** (photo, place, short type, time, status,
mini bar; filter chips All, Sent, Crew, On site, Cleaned) or **C, a photo grid** (two columns,
status pill with icon and word, place and time on a dark fade; same filter chips). Filter chips
appear only in A and C, since B's groups already sort by status. Statuses everywhere use the
tracker's words, not Pending, Assigned, In progress, Resolved.

## 8. Research: how to present one report (the report detail page)

Six detail designs were rejected (round 1: photo then timeline, before and after slider, photo
with sheet; round 2: bento, logo ring as tracker, WhatsApp-Status style). Before drawing again,
268 references were collected (243 Pinterest pins across five searches: order tracking app ui,
delivery status screen, ticket detail status, civic report app, progress timeline detail; 25
Dribbble shots for order and delivery tracking) and 41 kept as board R1 to R41. Pinterest links
are `https://www.pinterest.com/pin/<id>/`; R41 is `https://dribbble.com/shots/<id>`. R13 and R14
turned out to repeat R12 and R11.

| Group                                   | Refs                                                                                                           | Ids                                                                                                                                         |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Status said in one sentence, big, first | R1 Preparing your order, R2 Heading to you, R3 Delivery in progress, R4 Delivered. On time., R5 Order no. 1150 | 1018306165728066879, 962785226583483507, 523684262956410636, 1108378158347261691, 447545281733546776                                        |
| Map-led tracking                        | R6 Out for delivery, R7 and R11 map with step list, R10 Order picked up                                        | 1104507877384702582, 1117033513853683428, 1117033513853683537, 473229873350788937                                                           |
| A person, not a system                  | R8 and R9 "I'm Ravinder, your delivery partner", R39 courier card                                              | 728457308523296364, 1104507877387809988, 617274692721497306                                                                                 |
| Timeline with a time per step           | R12, R15, R16, R17, R18, R38, R40                                                                              | 1146377280180543914, 1100637596450932166, 48695239715617421, 1040190845209071908, 873768765205324785, 50735933288552525, 841891724128394778 |
| Journey as a path                       | R19, R20 winding road, R21 "Your Ascent" up a mountain, R22, R23 milestones                                    | 500321839870561014, 4598949389679348864, 888335095307634811, 12596073936406211, 942096815793160163                                          |
| Compact horizontal steppers             | R24, R25, R26, R27                                                                                             | 823173638185856732, 1098878377857051647, 366832332130573365, 280489883039605492                                                             |
| Ticket or pass with a reference code    | R28, R29, R30, R31                                                                                             | 490892428132539573, 1109785533260409467, 1012817403714726143, 593560425919973268                                                            |
| Civic and complaint apps                | R32 complaint app, R33 green report app, R34, R41 HelloGov order status                                        | 987062443305239004, 519743613260942556, 1071082723896453488, 26363608                                                                       |
| One number leads                        | R35 70 percent, R36 4-week streak                                                                              | 219691288068987091, 657103401911709091                                                                                                      |
| Stacked status cards                    | R37 order progress cards                                                                                       | 774408098479672728                                                                                                                          |

Known patterns from real apps, from general knowledge rather than fresh screenshots: Uber and
Bolt lead with an ETA sentence over a live map and a driver card; Glovo and Jumia lead with a
status headline and a short stepper above the order summary; FixMyStreet shows the photo, a
small map, the state (open, investigating, fixed) and a dated list of updates, with "get
updates"; SeeClickFix adds acknowledgements and a comment thread; Google's Pixel apps put
status in a chip and details in a bottom sheet.

### What each answers first

- **Delivery apps (R1 to R6, R10):** "Where is it and when?" A sentence and a time come first,
  the stepper second, everything else below or in a sheet.
- **Timelines (R12, R15 to R18, R38):** "What has happened?" Good as history, weak as the first
  answer: the current state hides in the middle of a list.
- **A named person (R8, R9, R39):** "Who is on it?" Builds trust fast.
- **Tickets (R28 to R31):** "Can I prove or look this up?" A short reference code, easy to read
  out or share.
- **Civic apps (R32, R33, R41):** usually forms and lists; few answer anything first.

### Principles for CleanLoop's report page

The questions a citizen has, in order: (1) Is anyone dealing with it, and where is it now?
(2) How long has it been, and is that normal? (3) Is this my report: the photo and place?
(4) Do I need to do anything? (usually no). (5) Proof once cleaned. (6) What neighbours say.

1. **Lead with one sentence of status** at headline size (R1 to R5), in the two weights:
   "Crew is on site". Not a list, not a ring, not a story.
2. **Right under it, the same four-step tracker as Home**, horizontal with icons (R1 to R3,
   R24 to R26), so the page and the Home card read as one thing.
3. **Time, honestly:** "39 min since you reported" from createdAt. No ETA and no "most bins
   are cleaned within 2 hours" unless the backend adds typical times (needs new data: flag).
4. **The photo confirms, it does not dominate** while the report is open; once cleaned, the
   crew's photo leads as the proof.
5. **Name the crew when the data allows** (R8, R9). The report has assignedTaskId; showing a
   crew or team name needs the task's crew from the tasks API (check, do not invent).
6. **History is secondary:** the dated steps go below or behind "See every step" (R12, R15),
   not first.
7. **A short report code** like a ticket (R28 to R31), from reportId, for sharing, for guests
   who check status by code (the guest status page exists), and for reading out on a call.
8. **Leave out what is merely fashionable for us:** live maps (waste does not move, and maps
   cost data; offer Open in Maps instead), journey illustrations (R19 to R23), heavy 3D,
   confetti.
9. **Social comes last:** likes and comments under everything else.

### Picks from the board (Scrum Master: "pick for me") and the data check

Picked: R1 to R4 (status as one big sentence), R24 to R26 (compact stepper), R5, R35 and R36
(one number leads), R28 to R31 (a pass with a reference code), R12 and R15 (history, kept
secondary). Set aside: maps (R6, R7, R10), journey paths (R19 to R23).

Data check against the code: a report stores createdAt, updatedAt and completedAt only, so per
step times for Crew and On site need a status history from the backend. Tasks carry a
crewRoster with names, a crew lead and a dueAt, but the citizen report response does not
include them; showing the crew's name or an expected time needs the report API to return them.
A short report code (for example CL-7Q4K) needs the backend to issue one.

Three directions were drawn: A, headline first; B, a ticket with a code; C, time first. Each
has an in-progress and a cleaned state.

### Your reports, part 2: one report (chosen: A, headline first)

Traced to R1 to R4 (status as one big sentence) and R24 to R26 (compact stepper):

- A slim bar: back chevron, and the report reference on the right.
- **In progress:** "Crew is / on site" at 36 px in the two weights; "Updated 9:41 · you reported
  39 min ago" (from updatedAt and createdAt); the Home tracker with a Solar icon and word under
  each step; the photo as a small confirming card (type, place and ward, the reporter's note).
- **Cleaned:** "Cleaned. / Thank you."; "Cleaned in 1 h 12 min · today 10:14" (completedAt minus
  createdAt); the tracker complete; the crew's after photo leads, with the citizen's photo as a
  small "Before" inset.
- Then Open in Maps (no live map), "See every step" (expands to the stored times only), and
  likes and comments last.

Backend follow-ups this design can use later, not required now: a status history (times for
Crew and On site), the crew lead's name and the task's dueAt in the report response, and a short
report code.

## 9. Research: the admin portal's first screen

The portal today: Dashboard (where reports stand, crew performance, a live map, recent
reports), Reports, Tasks (create a task from reports, crew lead, scheduled and due times),
Task records, Crew, Crew statistics, Notifications. The example screen for SCRUM-58 is the
**Dashboard**, the first thing an admin sees. Section 2 already marks the "admin template
dashboard" as generic, so the research looked at operations and dispatch consoles rather than
admin templates.

Chrome refused to open sites during this study (a safety-category check), so Pinterest was not
used; 164 Dribbble shots were collected in the built-in browser across seven searches (dispatch
dashboard, operations dashboard, field service management, fleet management dashboard, ticket
management, smart city dashboard, bento dashboard, kanban board web). Some shots were animated
and did not load. 36 were kept as board A1 to A36; links are
`https://dribbble.com/shots/<id>` with the ids below.

| Group                               | Refs                                                                                             | Shot ids                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Dispatch: queue beside a map        | A1 home repair dispatch, A2, A3 Portline, A4, A5 to A8 fleet                                     | 26258628, 27673962, 27831479, 25055087, 27351999, 27210450, 26871737, 27766361 |
| Photo-led operations                | A9 healthcare ops (landscape hero), A10 renewable plant, A11 farm, A12 parking with place photos | 27615149, 27900954, 27848540, 26074065                                         |
| Forest sidebar, warm and photo-rich | A13, A14 restaurant POS                                                                          | 27609402, 27609453                                                             |
| Ticket queues and inboxes           | A15 to A20 (tables, a conversation beside the queue, create ticket)                              | 27140017, 27462207, 26737435, 27632504, 27007928, 23199239                     |
| Status as columns                   | A21 to A25 kanban boards                                                                         | 25817216, 27843588, 27805188, 27446925, 26900205                               |
| Few big numbers, bento              | A26 to A30                                                                                       | 27844788, 25765472, 24302906, 26256581, 24967219                               |
| Civic and city                      | A31 smart city, A32, A33 traffic                                                                 | 27149564, 27143000, 27137793                                                   |
| Generic to avoid                    | A34 and A35 dark sci-fi city and globe, A36 wall of donut charts                                 | 27090113, 23289382, 27024174                                                   |

### What an admin needs first, in order

(1) What needs me now: new reports nobody has picked up, and tasks past their due time.
(2) Where they are: ward and place. (3) Who can take them: crews and leads. (4) Is work getting
done today: cleaned today, with the crew's photos to check. (5) Trends, last.

### Principles for the portal

1. **Lead with a "needs you now" queue, not charts** (A15 to A20): new and unassigned reports,
   and overdue tasks (tasks have dueAt), each with one action (create a task, assign a crew).
2. **Queue beside a map on the wide screen** (A1 to A8): the map supports the list and never
   replaces it; office screens and connections can carry it.
3. **The same four steps as the citizen tracker** (A21 to A25): Sent, Crew, On site, Cleaned as
   columns or filters, so staff and citizens speak the same words.
4. **A few honest numbers** (A26 to A30): new today, waiting for a crew, overdue, cleaned today;
   by ward when useful. Every number opens its list.
5. **Report photos in the queue** (A9 to A14): staff judge a heap faster from a photo than from
   a description; the crew's after photos make checking cleaned work quick.
6. **The same app as the phone:** three colours, Google Sans Flex with two-weight headings,
   Solar icons, Material 3 web components, a forest navigation rail (A13, A14), logo B.
7. **Avoid:** dark sci-fi city views and globes, 3D cities, walls of donut charts (A34 to A36).

### Picks from the board (Scrum Master: "pick for me")

Picked: A1 to A3 (queue beside a map), A13 and A14 (forest rail, warm and photo-rich), A15 to
A20 (ticket queues with detail and actions), A21 to A25 (status as columns), A26 to A30 (a few
big numbers). Set aside: A34 to A36.

Three Dashboard directions were drawn, each with a forest navigation rail, "Today in Buea" in
the two weights, Solar icons and logo B: A, dispatch (four numbers, the "Needs you now" queue
beside the map); B, a board with the four steps as columns (Sent, Crew, On site, Cleaned) and
ward filters; C, triage (queue, the selected report, and a panel to create the task with a crew
and a due time).

### Admin Dashboard (chosen: B, the board)

Traced to A21 to A25 (status as columns), A13 and A14 (forest rail), A9 to A14 (photos):

- A forest navigation rail (84 px; sage pill on the active item): logo B, Today, Reports, Tasks,
  Crews, Insights, Alerts, and the admin's initial at the foot.
- "Today in / Buea" in the two weights, a date and live line ("8 crews out · last update 2 min
  ago"), and a search field for reports, places and crews.
- Ward filter chips (Material 3 filter chips): All wards, Molyko, Soppo, Bonduma, Buea Town, and
  Past due only.
- Four columns, the citizen's four steps: Sent, Crew, On site, Cleaned, each with a Solar icon,
  its count and a step-coloured bar. Cards carry the report photo, place and ward:
  - Sent: wait time and a Create task button (filled for the longest wait).
  - Crew and On site: the crew and its due time or arrival; past-due cards are outlined and
    marked with a warning icon and "40 min past due".
  - Cleaned: before and after photos side by side, "Check the crew's photos" or "Checked".
- Data: report status, ward, createdAt and photos; task crew, crewLead, dueAt and evidence
  photos. All exist today. The "Checked" state for cleaned work needs a field to record an
  admin's check (flag).

## 10. Research: the citizen Alerts screen

Today: alerts grouped by day (Today, then dates), unread shown by a bolder title, a tinted card
and a dot, a "Read all" button, and an empty state. A notification has a type (task_assigned,
task_updated, report_new, report_resolved, task_overdue, general), a title, a body, read,
reportId or taskId, and createdAt. Citizens mainly receive updates about their own reports,
"cleaned" notices, and general messages.

Chrome still refused to open sites, so 109 Dribbble shots were collected in the built-in
browser (notification screen, notifications mobile app, activity feed app, notification
center, inbox mobile app, push notification ui). Many results were the same shot repeated.
38 were kept as board N1 to N38; links are `https://dribbble.com/shots/<id>`.

| Group                                   | Refs                                              | Shot ids                                                             |
| --------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| Grouped lists by day or source          | N1, N3, N5, N6, N7, N12, N24                      | 27652937, 27723615, 26412100, 27790389, 26284391, 25451183, 26300984 |
| Media in the alert (photo, map, avatar) | N4, N10, N11, N17, N19                            | 26184150, 26283297, 26137224, 27389586, 26758925                     |
| Banner and card alerts that stand apart | N8, N9, N30, N31, N32                             | 26934096, 25648768, 24783468, 24739137, 26330592                     |
| Calm, warm, few items                   | N13, N15, N27, N29                                | 26440920, 27732986, 25445651, 23932607                               |
| Threads per subject and inbox layouts   | N18, N20, N22, N25, N28, N34                      | 25069814, 26230521, 26152656, 25310021, 23799334, 27452312           |
| Preferences and notification centres    | N21, N35                                          | 26578304, 27042597                                                   |
| Too loud for us                         | N36 purple lock screen, N37 poster type, N38 neon | 27357795, 26982631, 27758006                                         |

### What a citizen wants from Alerts, in order

(1) Did anything happen to my reports? (2) Was something cleaned, and can I see it?
(3) Is there news from the city that affects me? (4) Can I stop alerts I do not want?

### Principles for Alerts

1. **One row per report, not per message** (N18, N20, N25): several updates about the same report
   fold into one row showing its latest step and the mini tracker; tapping opens the report page.
2. **"Cleaned" is the reward:** the row carries the crew's after photo (N4, N10, N19).
3. **City messages stand apart** as a card, never mixed into the report rows (N8, N9, N30).
4. **Today and Earlier** stay, with unread shown by weight, a dot and a pale shade, never by an
   extra colour; "Read all" stays as a pill.
5. **Calm by default** (N13, N15, N27): no red badges, no shouting type; counts only on the
   navigation's Alerts tab.
6. **Preferences are one tap away** (N21, N35), but choosing which alerts to receive needs the
   backend to store preferences (flag).
7. **A quiet empty state** that points back to reporting.

### Picks from the board (Scrum Master: "pick for me")

Picked: N18, N20, N25 (one thread per subject), N4, N10, N19 (media in the alert), N8, N9 (city
messages apart), N13, N15, N27 (calm), N21, N35 (preferences). Set aside: N36 to N38.

Three Alerts directions were drawn, each with "Your alerts" in the two weights, a Read all pill
and a settings button: A, one row per report (city card on top, Today and Earlier, mini
tracker, cleaned rows open with before and after); B, photo cards first (the newest cleaned
report as a large before-and-after card, then compact step rows); C, a calm digest ("Since
yesterday, one cleaned" with three counts, then single-line rows, no photos).

### Chosen: B, photo cards first

The newest cleaned report leads as a large before-and-after card, with the headline in the two
weights ("Great Soppo market / is clean"), the crew and the neighbours' thanks. The Buea Council
message follows as a forest card. Each step update after it is a compact row with a Solar icon,
the step, the place and the time.

To keep B light on slow data: only the lead card shows photos; when more than one report is
cleaned, the older ones become compact rows with a small thumbnail. Photos load as low-quality
previews first, and on a slow connection the card shows its text with "Tap to load photos".

Data check: before and after come from photoUrl and evidencePhotoUrls, the crew from the task's
crewRoster, thanks from likeCount; step rows from notifications (type, reportId, createdAt).
Backend gaps, unchanged: a crew name such as "Crew 4" in the citizen response, and stored
notification preferences for the settings button.

## 11. Research: the citizen Profile screen

Today: a centred avatar with initials, the name and a Citizen badge, a row of three counts
(reports, in progress, resolved), an Account details card (email, phone, account type) with an
Edit button that opens a name and phone sheet, Sign out, and a footer line. `/profile` returns
userId, email, name, phone and role; PATCH `/profile` takes name and phone. The app has no
French yet: dates are formatted by locale, but every string is English.

117 Dribbble shots were collected in the built-in browser (profile screen app, user profile
mobile, account settings app, impact profile app, profile settings mobile, volunteer app
profile, achievements badges app, language settings app). Desktop layouts, adverts, sport,
food, travel and dating shots were dropped; 42 were kept as board P1 to P42. Links are
`https://dribbble.com/shots/<id>`.

| Group                             | Refs                                                          | Answers first                                 |
| --------------------------------- | ------------------------------------------------------------- | --------------------------------------------- |
| Centred identity with a stats row | P1, P4, P8, P11, P16, P20, P21, P41                           | who am I here, and how much have I done       |
| Photo-led identity                | P5, P17, P27, P40                                             | who is this person (a portrait fills the top) |
| Settings as short grouped lists   | P7, P9, P12, P13, P14, P15, P19, P22, P23, P24, P28, P39, P42 | where do I change things                      |
| Edit forms and language           | P2, P10, P25, P29                                             | how do I fix my details or language           |
| Impact, badges and streaks        | P6, P26, P30, P31, P32, P33, P35, P36, P37, P38               | what has my effort added up to                |
| Illustrated or gamified           | P3, P18, P34                                                  | is this fun                                   |

Shot ids: P1 26534106, P2 25225929, P3 26598016, P4 27668539, P5 27302330, P6 24123737, P7 27338474, P8 26098752, P9 25044339, P10 27774370, P11 26283223, P12 26546501, P13 27789031, P14 27789030, P15 26561229, P16 27288809, P17 27551268, P18 25976685, P19 25372011, P20 26532779, P21 26390827, P22 25645345, P23 25656716, P24 20039363, P25 18067159, P26 26498766, P27 26230174, P28 27472921, P29 26781674, P30 24683923, P31 24738835, P32 27425494, P33 21950460, P34 26908807, P35 25292600, P36 26605419, P37 26624646, P38 24721505, P39 27932221, P40 23923174, P41 27853365, P42 26328082.

### What a Buea citizen asks of this screen

1. Has my reporting mattered? (counts of sent and cleaned, the wards they covered)
2. Can I use it in French? (one switch, high up, no hunting)
3. Are my details right? (name and phone, which the crew or council may use)
4. How do I get help, and what happens to my photos? (trust and privacy)
5. How do I leave? (sign out, and later delete my account)

### Principles

1. **Impact before account.** The top of the screen says what the person has done for Buea,
   from real counts, in the two weights ("12 reports, / 9 cleaned"). Account fields come later.
2. **A small identity.** Initials in a sage circle, the name, and "Reporting since March 2026"
   from the first report's createdAt. No photo upload: it costs data and adds privacy risk.
3. **Language near the top.** English and Fran�ais as a two-option switch, one tap, saved on
   the phone. The screen redraws in place.
4. **Few short lists.** Three groups at most (You, App, Help), each row 56 dp high with a Solar
   icon, a plain label and its current value on the right.
5. **Edit in a sheet, two fields.** Name and phone only, with the phone format shown as hint.
6. **Recognition without games.** Milestones from real events (first report, first cleaned,
   ten reports, a new ward) as quiet marks. No points or streaks: a streak punishes people who
   lose data for days.
7. **Trust in reach.** "How a report travels" (the first-load explainer), photo privacy, and
   contact the council, all one tap away.
8. **A quiet exit.** Sign out sits at the bottom as a text row; delete account waits for the
   backend.

### Data check

Available today: name, email, phone and role from `/profile`; total, cleaned and open counts,
wards covered and the first report's date from the citizen's reports. Gaps to flag, not
invent: a delete-account endpoint, stored notification preferences (shared with Alerts), a
stored language so pushes can arrive in French (alerts are written on the backend in English),
and a home ward (it could be inferred as the ward reported most).

### Picks from the board (Scrum Master: "pick for me")

Picked: P1, P8, P16, P41 (compact identity with counts), P29 (language near the top), P13,
P15, P22, P39 (short grouped lists), P25 (edit sheet), P32, P35, P37 (quiet, dated
recognition with real photos). Set aside: P3, P18, P34 (too playful), P5, P17, P27 (portrait
first: needs photo upload), P30, P31 (points and streaks).

Three Profile directions were drawn (artifact: https://claude.ai/artifact/Qg5nh8pghbQSD8PBiuvXqm),
each opening from the Home avatar with a back chevron and no tab bar, each working in English
and French, each with the name and phone edit sheet: A, impact card (identity row, a forest
card "12 reports, / 9 cleaned" with wards, a wide English / Français switch, then You, App and
Help lists and Sign out); B, what you helped clean (three counts, the person's cleaned reports
as before-and-after pairs, dated milestones "Along the way", a small EN / FR pill in the top
bar); C, calm settings (compact identity card, one impact sentence and three marks, language
as the first App row). Text contrast was checked at 4.5:1 or more in both themes.

### Chosen: A, impact card

Profile opens from the Home avatar with a back chevron and no tab bar. A small identity row
(initials in a sage circle, the name, "Reporting since March 2026") leads into a forest card
that says "12 reports, / 9 cleaned" in the two weights, a line on what is still on its way, and
the wards covered. English and Français sit right below as one wide switch; the screen redraws
in place. Then three short lists: You (name, phone, email; name and phone open the edit
sheet), App (alerts, theme, save data) and Help (how a report travels, photos and privacy,
contact Buea Council), and a quiet Sign out outlined button with the version line.

Data check: counts, wards and the first report's date come from the citizen's reports; name,
email and phone from `/profile`. The language is saved on the phone. Backend gaps, unchanged:
stored alert preferences, a stored language for French pushes, and a delete-account endpoint.

## 12. Design language: PayPal's, in our three colours

On 2026-12-03 the Scrum Master asked to keep the colour theme and move from Material 3
Expressive to PayPal's design language. Read from paypal.com (computed styles), the PayPal app
screenshots on the App Store, and the 2024 Pentagram rebrand coverage:

| PayPal does                                                                             | Measured or seen                                               | CleanLoop takes it as                                           |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------- |
| Geometric display face (PayPal Pro, a Futura-like cut of LL Supreme), heavy             | headings weight 900, letter-spacing about -3%, line-height 1.1 | Jost (open, Futura-like), 800, -3.5%; PayPal Pro is proprietary |
| Text face for body                                                                      | PayPal Pro Text, 16 to 20 px, -1.5% tracking                   | Jost 400, 16 px, -1%                                            |
| Pill buttons, black primary                                                             | 48 px high, radius 999, 16 px bold, black on white             | 52 px pills, forest with white text (sage with black in dark)   |
| Tinted secondary button                                                                 | 8% blue tint, black text                                       | 8% forest tint (14% sage in dark)                               |
| Cards                                                                                   | radius 24 px, flat, no borders or shadows                      | radius 24 px on a pale sage-grey surface; hero 32 px            |
| Deep blue hero cards with white type                                                    | full-bleed colour, huge type                                   | the Fako photo card and forest tiles                            |
| One big number leads                                                                    | "$50" heavy and centred                                        | "4/5" and "23" in 60 px heavy                                   |
| Plans with a thin progress bar                                                          | "3 of 4 paid", next payment on the right                       | the tracker: "Step 3 of 4", "Next: Cleaned"                     |
| Floating white pill nav, icon over label, selected in a grey circle, separate round key | Home, Send, Me plus a QR circle                                | Home, Reports, Alerts plus the round camera key                 |
| Thin outline icons                                                                      |                                                                | Solar linear stays                                              |
| Black and white, little colour                                                          | yellow dropped in 2024                                         | white or black by theme, forest and sage only                   |

What changes from before: the two-weight headings give way to one heavy weight, M3 ripples
give way to a press scale with a light state layer (haptics stay), and Material web components
are no longer used. The colours, photos, logo B, Solar icons, the four-step tracker and every
page decision above stay.

The citizen home was redrawn first as a standalone page with no frame around it: slim header
(logo, theme switch for system, light and dark that never flashes, avatar), the photo hero
"Seen waste nearby?" with a white Report waste pill and a round saved-photo button, the tracker
as a plan card, two impact numbers, "Cleaned near you", and the floating nav. On screens 720 px
and wider it becomes two columns. A fresh account sees "How a report travels" with "Report your
first"; a quiet area sees an invitation instead of the feed. Strings exist in English and
French. Checked at 375x667, 390x844, 412x915, 344x882, 540x720, 768x1024, 820x1180, 853x1280,
1024x1366 and 1366x768: no sideways overflow, Report waste above the fold everywhere, text
contrast 4.5:1 or more in both themes.

## 7. Patterns from popular apps

The Scrum Master asked for a redesign of every page built on the habits people already have
from the apps they use daily. The look (sections 5 and 6) stays; what changes is how pages
work. A pattern is used only where it answers a real question on that page, and it has to
hold up on a cheap phone with slow data, in English and French.

| Pattern                                              | Seen in             | In CleanLoop                                                                                             |
| ---------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| Round photos with a ring, in a row at the top        | Instagram, WhatsApp | My reports on Home. The ring is the four steps, so progress shows without opening anything               |
| One live card: what, where, what comes next          | Uber                | The chosen report, the crew's current task, the citizen's tracking page                                  |
| Posts: place, photo, status                          | Instagram, Facebook | Reports around the city, with before and after photos once cleaned                                       |
| Filter chips above a list, one tap                   | WhatsApp, Spotify   | Home feed, reports, tasks, alerts and the portal's lists                                                 |
| Tabs by the thumb, main action always there          | WhatsApp, Instagram | The floating pill and camera key, on every main page                                                     |
| Show it now, send it in the background               | Instagram, WhatsApp | Read alerts, a finished task; a photo starts uploading while the note is typed; sent, waiting and failed |
| A list of conversations: unread first, latest line   | WhatsApp            | Alerts grouped by report, each opening that report                                                       |
| A thread with updates in order                       | WhatsApp            | A report's page: steps, times and crew photos in one timeline                                            |
| Now playing: a slim bar that stays while you move on | Spotify             | The crew's task under way, above the tabs on pages other than Home                                       |
| Library: search, sort, pin, list or grid             | Spotify             | My reports                                                                                               |
| A yearly look back                                   | Spotify             | Your impact, on Profile                                                                                  |

Likes and comments were tried and removed (this replaces every earlier mention of them): a
heart told nobody anything, no one at the council read the comments, and public comments need
someone to moderate them in several languages. A detail that helps the crew goes in the
report's note.

Left out on purpose: endless scrolling and autoplay (data cost), disappearing content,
follower counts and streaks (nothing here should reward reporting more than is true), and
actions reachable only by a hidden gesture such as a double tap or a swipe.

Order of work: citizen Home first and on its own, then the rest in one go: new
report, my reports, report page, alerts, profile; guest home, tracking, sign in and sign up;
crew home, tasks, task page, record; then the portal, starting with the board.

### Font and icons for these patterns

These replace Jost and Solar in both apps, wherever earlier sections name them.

- **Figtree** (SIL Open Font License): round and plain like the lettering of Spotify and
  Instagram, and easier to read than Jost at 12 to 14 px, French accents included.
- **MingCute** (Apache 2.0): a 2 px rounded line with a filled partner for the selected
  state, the way Instagram and WhatsApp mark the open tab. The refuse sack is our own.

### Language and theme menus

One plain icon each, from the same set as every other icon, and each opens a small dropdown
with the current choice ticked. The theme icon shows the choice: sun, moon or device.

- Languages are listed under their own names and without flags: English and French are both
  Cameroon's own, and a British or French flag would say otherwise.
- Before sign-in both sit in the header, since a new user needs their language first. After
  sign-in the language moves to Profile and the theme stays in the header.
- Drawn pictures (the mountain by day and night, speech bubbles) were tried and dropped: they
  clashed with the line icons around them.

### Citizen Home

Top to bottom it answers: report something, what happened to mine, what is around me.

- The mountain card shrinks to a strip once someone has reported before. A new account still
  gets the full card and the four steps explained.
- First sign-in: tap a step to read what happens, on the same ring reports get later. The
  city's real reports follow, so the page is never blank.
- Empty screens and sections get a drawn scene: Buea under the mountain, with the four-step
  ring as the sun, unlit when nothing is reported and full when all is clean; blank report
  cards on Reports. A filter with no match keeps the short form.
- My reports stay in the row until cleaned and for seven days after.
- The feed leaves out reports already followed above and shows three posts at a time, so
  photos load only when asked for.

### The other pages

Rebuilt in one go after Home. Where these differ from sections 7 to 11 above, these hold.

- **New report** is one page after the camera: the photo, two kinds to choose from, tap-on
  details, a note, Send. The photo uploads as soon as a kind is chosen. The "Ready to send?"
  step and the stamp are gone; the last page shows the four steps instead.
- **Reports** is a library: search from six reports up, filters with counts, sort, list or
  photos (remembered). It replaces the grouped view.
- **One report** and guest tracking read as a thread: each step with its time, the citizen's
  note under the first and more cleanup photos under the last.
- **Alerts** are conversations: one per report (per task for crew) and one for the council,
  unread first. Clearing read alerts asks before it deletes.
- **Profile** leads with what the person's reports have led to. A usual cleaning time shows
  only from three cleaned reports, and a crew's on-time share only from three finished tasks.
- **Guests** find the reports they sent from this phone on the first screen.
- **Crew** pages turn around one task: a card on Home, a short checklist, one key at the
  bottom that starts the task and then finishes it. A bar over the tabs leads back to the task
  under way. Citizens get no such bar: Home, Reports and Alerts already say the same.
- **Figures on phones** are one full-width line or summary, never a row of narrow tiles: on
  the first try "100%" broke over three lines.
- **Portal** lists are separate row cards. When the columns do not fit the space, each row
  stacks into a card that names its values, so nothing is cut off or scrolls sideways.
- No page greets: sign in says "Sign in".

Sources: [WhatsApp's 2024 design update](https://www.meta.com/design-at-meta/blog/whatsapp-user-interface-update/),
[Spotify's Your Library](https://newsroom.spotify.com/2021-04-29/listeners-can-explore-their-spotify-collections-faster-and-easier-with-a-new-your-library-2/),
[Uber's live trip status](https://www.uber.com/blog/live-activity-on-ios/),
[Instagram on perceived speed](https://highscalability.com/3-secrets-to-lightning-fast-mobile-design-at-instagram/).
The other rows come from knowing the apps, not from a published source.
