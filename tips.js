(function (global) {
  'use strict';

  const SEEN_KEY = 'espresso_bar_seen_tips_v1';

  /**
   * 96 distinct, hobbyist-level espresso insights grounded in specialty coffee
   * science, terroir, botany, processing, decaf chemistry, and Ninja Luxe Cafe
   * ES501 mechanics. Zero em dashes. Non-repeating cycle via localStorage.
   */
  const TIPS_BANK = [
    // Stopping early & late (8)
    { id: 'y1', topic: 'Stopping early', tags: ['bitter', 'woody', 'decaf'],
      text: 'Cutting a shot 2 to 4 g early leaves the bitter, woody tail-end compounds out of your cup while keeping the syrupy sweetness.' },
    { id: 'y2', topic: 'Stopping late', tags: ['sour', 'light'],
      text: 'If a shot tastes sharp or lemony, letting it run a few grams longer gives the water time to pull out more balancing sugars.' },
    { id: 'y3', topic: 'Yield vs. grind', tags: ['sour', 'bitter'],
      text: 'Flow speed looked right but the taste was off? Nudge yield first: pull a little longer for sour, stop a little earlier for bitter.' },
    { id: 'y4', topic: 'Why the tail bites', tags: ['woody', 'bitter'],
      text: 'The first half of an espresso carries acids and heavy oils; the last few grams turn thin, dry, and papery if you run past the sweet spot.' },
    { id: 'y5', topic: 'The 1:2 baseline', tags: ['general'],
      text: 'Starting at 18 g in and 36 g out (a 1:2 ratio) gives a balanced middle ground before deciding whether to stretch or shorten the cup.' },
    { id: 'y6', topic: 'Ristretto zone', tags: ['decaf', 'woody', 'dark'],
      text: 'Shorter pulls like 28 to 30 g from 18 g (around 1:1.6) soften dark-roast and decaf harshness and bring out chocolatey richness.' },
    { id: 'y7', topic: 'Lungo clarity', tags: ['light', 'sour'],
      text: 'Dense light roasts often shine around 1:2.5 to 1:3 (45 to 52 g out). Extra water unlocks floral sweetness that tight ratios trap.' },
    { id: 'y8', topic: 'Stop on the number', tags: ['general'],
      text: 'Stopping a gram or two before your target accounts for drips still falling from the spout after the pump shuts off.' },

    // Sour vs. bitter (8)
    { id: 't1', topic: 'Sour taste clue', tags: ['sour'],
      text: 'Sourness hits the front and sides of your tongue right away and makes your mouth pucker. It usually means the coffee was under-extracted.' },
    { id: 't2', topic: 'Bitter taste clue', tags: ['bitter', 'woody'],
      text: 'Bitterness lingers at the back of your throat and leaves your tongue feeling dry. That points to over-extraction, so back off yield, temp, or grind.' },
    { id: 't3', topic: 'Sour AND bitter', tags: ['channeled', 'sour', 'bitter'],
      text: 'Tasting sharp acidity and harsh bitterness in the same sip usually means channeling: water carved a fast lane through one spot in the puck.' },
    { id: 't4', topic: 'Bright vs. sour', tags: ['light', 'sour'],
      text: 'Pleasant acidity tastes juicy, like green apple or berry, and fades cleanly. Unpleasant sourness tastes salty, grassy, or vinegar-sharp.' },
    { id: 't5', topic: 'Stir before sipping', tags: ['general'],
      text: 'Espresso pours in layers: sweet and syrupy on the bottom, thinner and bitter on top. Give it a quick stir with a spoon before judging.' },
    { id: 't6', topic: 'Dry finish', tags: ['woody', 'bitter'],
      text: 'If the aftertaste feels chalky or like over-steeped black tea, that is astringency. Try stopping 3 to 4 g earlier or dropping brew temp.' },
    { id: 't7', topic: 'Hollow sweetness', tags: ['thin', 'light'],
      text: 'A balanced cup that still tastes watery usually wants a slightly tighter ratio or one click finer on the grind dial to thicken the body.' },
    { id: 't8', topic: 'Cooling reveals truth', tags: ['general'],
      text: 'Piping hot espresso hides flaws. Take one sip warm and another 30 seconds later; true sweetness and balance pop as it cools.' },

    // Grind & flow (7)
    { id: 'g1', topic: 'One click at a time', tags: ['general'],
      text: 'Small moves win on stepped grinders. One click finer or coarser shifts flow by several seconds, so pull a test shot before moving again.' },
    { id: 'g2', topic: 'Beans speed up with age', tags: ['general'],
      text: 'As coffee rests and loses CO2 over days, the puck offers less resistance. If a dialed shot suddenly runs faster, drop one click finer.' },
    { id: 'g3', topic: 'Too fine backfires', tags: ['channeled', 'sour'],
      text: 'Grinding too fine can choke the puck and crack it open, letting water jet through one gap. The shot comes out fast and paradoxically sour.' },
    { id: 'g4', topic: 'Taste first, clock second', tags: ['general'],
      text: 'A 25 to 30 second window is just a signpost. If a 23 second decaf or a 32 second light roast tastes sweet and syrupy, keep it!' },
    { id: 'g5', topic: 'Fast + sour fix', tags: ['sour'],
      text: 'When a shot gushes out early and tastes sharp, the water did not stay in contact with the coffee long enough. One click finer slows it down.' },
    { id: 'g6', topic: 'Slow + bitter fix', tags: ['bitter', 'woody'],
      text: 'If espresso crawls out as dark drips past 35 seconds and tastes ashy, the water lingered too long. Open the grind one click coarser.' },
    { id: 'g7', topic: 'Purge after switching', tags: ['general'],
      text: 'When jumping from dial 12 down to 7, a gram or two of old grounds can hide in the chute. Switching beans cleanly gives a truer first shot.' },

    // Brew temp (6)
    { id: 'b1', topic: 'Temp bridges dial clicks', tags: ['sour', 'bitter'],
      text: 'Caught between two grind clicks where one is slightly sour and the next is bitter? Hold the closer dial and use brew temp for the fine nudge.' },
    { id: 'b2', topic: 'Light roasts love heat', tags: ['light', 'sour'],
      text: 'Lightly roasted, high-altitude beans are dense and hard to dissolve. High brew temp boosts extraction so they taste floral instead of tart.' },
    { id: 'b3', topic: 'Cooler water for decaf', tags: ['decaf', 'woody'],
      text: 'Decaf and darker roasts give up their solubles easily. Low brew temp keeps woody and roasty notes calm while preserving sweetness.' },
    { id: 'b4', topic: 'ES501 temp menu', tags: ['general'],
      text: 'On the Ninja Luxe Cafe, brew temperature lives in the settings menu (_h06) as Low, Med, or High. It is a quieter knob than changing grind.' },
    { id: 'b5', topic: 'Heat lifts sweetness', tags: ['sour', 'frozen'],
      text: 'Cold beans pull a bit of heat out of the brew water right at contact. Bumping temp up one step can smooth out sharpness on frozen doses.' },
    { id: 'b6', topic: 'Lower temp for harshness', tags: ['bitter', 'woody'],
      text: 'If your shot timing looks right around 27 seconds yet the finish tastes roasty or bitter, lowering temp to Low often cleans it up immediately.' },

    // ES501 Strength (5)
    { id: 's1', topic: 'Strength changes ratio', tags: ['general'],
      text: 'On the Ninja ES501, the strength dots change how much water runs through the puck, not how much coffee is dosed. Higher dots mean a shorter, punchier pull.' },
    { id: 's2', topic: 'Highest = tightest (~1:2)', tags: ['decaf', 'woody', 'general'],
      text: 'Three dots (Highest) aims for roughly a 1:2 ratio around 36 g from 18 g. That is the sweet spot for most medium blends and decafs.' },
    { id: 's3', topic: 'Middle = longer (~1:2.5)', tags: ['light', 'sour'],
      text: 'Two dots (Middle) pushes more water through, around 45 to 51 g out. Light Ethiopian and washed single origins often blossom here.' },
    { id: 's4', topic: 'Lowest = mellow lungo', tags: ['light', 'general'],
      text: 'One dot (Lowest) runs the longest, lightest pull. Save it for milder espresso-lungo cups when regular ratios feel too intense.' },
    { id: 's5', topic: 'Match dots to roast', tags: ['light', 'dark', 'decaf'],
      text: 'Darker and decaf coffees extract fast and prefer tighter ratios (Highest). Lighter roasts need more water (Middle) to open up their sweetness.' },

    // Decaf & frozen (7)
    { id: 'f1', topic: 'Decaf grinds finer', tags: ['decaf'],
      text: 'Decaffeination breaks down bean structure, so grounds flow faster under pressure. Expect decaf to sit 2 to 4 clicks finer than regular coffee.' },
    { id: 'f2', topic: 'Decaf ages quicker', tags: ['decaf'],
      text: 'Decaf degasses faster than regular beans and loses puck resistance sooner. Do not be surprised if you creep down one click finer as the bag finishes.' },
    { id: 'f3', topic: 'Frozen beans grind cleaner', tags: ['frozen'],
      text: 'Cold beans are brittle and shatter more uniformly with fewer fines. That cleaner grind lets water move faster, sometimes calling for one click finer.' },
    { id: 'f4', topic: 'Guard against condensation', tags: ['frozen'],
      text: 'Opening a frozen bag straight into warm kitchen air pulls moisture onto the beans, which clumps the chute. Let sealed tubes warm before opening.' },
    { id: 'f5', topic: 'Freezer pauses aging', tags: ['frozen'],
      text: 'Freezing beans about 4 days off roast locks in aroma for weeks. Once thawed, age starts ticking again from day 4 onward.' },
    { id: 'f6', topic: 'First decaf pull tip', tags: ['decaf'],
      text: 'If a new decaf tastes woody on the very first pull, drop temp to Low and trim yield toward 28 to 30 g before making big grind jumps.' },
    { id: 'f7', topic: 'Fresh beans need rest', tags: ['general'],
      text: 'Very fresh beans (under 5 to 7 days off roast) hold extra CO2 that repels water and tastes fizzy or sharp. Rest improves sweetness fast.' },

    // Puck prep & craft (7)
    { id: 'p1', topic: 'Puck screen bonus', tags: ['channeled', 'general'],
      text: 'A stainless puck screen spreads incoming water evenly across the coffee bed, reducing channeling and keeping your shower screen spotless.' },
    { id: 'p2', topic: 'Level before tamping', tags: ['channeled'],
      text: 'A tilted or clumpy mound creates thin weak spots where water races through. A quick tap or stir to level the bed beats heavy tamping force.' },
    { id: 'p3', topic: 'One variable at a time', tags: ['general'],
      text: 'When dialing in a new bag, change just one knob per pull (grind, temp, or yield). Otherwise it is hard to know which tweak actually saved the cup.' },
    { id: 'p4', topic: 'Warm your cup', tags: ['general'],
      text: 'An icy ceramic cup steals 5 to 8 degrees from a small espresso right away, making acidity feel sharper. A quick hot rinse smooths the first sip.' },
    { id: 'p5', topic: 'Check the wet puck', tags: ['channeled'],
      text: 'Tiny pinholes or a cracked trench in the spent puck after pulling are classic clues that water channeled down one weak path.' },
    { id: 'p6', topic: 'Keep the dial note honest', tags: ['dialed', 'general'],
      text: 'Even a 5/5 locked-in recipe will drift as weather and bean age shift. Logging small 1-click updates keeps future bags starting closer.' },
    { id: 'p7', topic: 'Rinse between beans', tags: ['general'],
      text: 'Quickly wiping the portafilter dry before switching from a morning blend to evening decaf prevents residual oils from muddying the next taste.' },

    // Origins & Terroir (22) - hobbyist depth
    { id: 'o1', topic: 'Ethiopia: Yirgacheffe vs. Guji', tags: ['ethiopia', 'washed', 'natural', 'light', 'high-alt'],
      text: 'Yirgacheffe washed lots lean into bergamot and jasmine via cooler high-elevation maturation, while neighboring Guji often pushes denser peach, black tea, and stone-fruit structure.' },
    { id: 'o2', topic: 'Ethiopia: Sidama landraces', tags: ['ethiopia', 'light', 'high-alt'],
      text: 'Ethiopian landrace ("heirloom") lots blend dozens of genetically distinct trees with uneven bean sizes, which produces bimodal fines in the grinder and calls for slightly coarser dials or longer ratios.' },
    { id: 'o3', topic: 'Kenya: Double-washed clarity', tags: ['kenya', 'washed', 'light', 'high-alt'],
      text: 'Classic Kenyan washing ferments twice with a clean-water soak (often up to 72 hours), stabilizing organic acids and intensifying the signature blackcurrant and grapefruit sparkle.' },
    { id: 'o4', topic: 'Kenya: Phosphoric brightness', tags: ['kenya', 'washed', 'light'],
      text: 'Unlike the malic or citric bite of most Central Americans, high-altitude Kenyan lots carry notable phosphoric acid, which feels sparkling and sweet rather than sharp when extracted around 1:2.5.' },
    { id: 'o5', topic: 'Guatemala: Antigua vs. Huehue', tags: ['guatemala', 'washed', 'high-alt'],
      text: 'Antigua volcanic pumice retains moisture and drives cocoa and spice, whereas Huehuetenango sits on non-volcanic limestone catching warm Mexican air, pushing ripening past 2,000 m with brighter orchard fruit.' },
    { id: 'o6', topic: 'Guatemala: High-density beans', tags: ['guatemala', 'high-alt', 'washed'],
      text: 'Strictly Hard Bean (SHB) Guatemalans grown above 1,350 m develop tight cell walls; if a dial-in tastes hollow rather than sour, bumping brew temp up unlocks bound sweetness faster than grinding finer.' },
    { id: 'o7', topic: 'Colombia: Huila microclimates', tags: ['colombia', 'washed', 'high-alt'],
      text: 'Andean valleys let Huila harvest twice a year with crisp temperature swings between sun and mist, yielding balanced panela sweetness and red-apple acidity that adapts smoothly to 1:2 espresso.' },
    { id: 'o8', topic: 'Colombia: Nariño vs. Cauca', tags: ['colombia', 'washed', 'high-alt'],
      text: 'Near the equator in Nariño, warm canyon drafts let coffee thrive above 2,200 m with intense citric sweetness; neighboring Cauca benefits from the Popayán plateau for silky body and caramel balance.' },
    { id: 'o9', topic: 'Peru: Cajamarca & Amazonas', tags: ['peru', 'washed', 'high-alt'],
      text: 'Northern Peruvian smallholder lots are predominantly shade-grown and organic by tradition, yielding clean almond, poached-pear, and milk-chocolate profiles that reward gentle Med-temp extractions.' },
    { id: 'o10', topic: 'Peru: Late-harvest seasonality', tags: ['peru', 'washed', 'blend'],
      text: 'Peru harvests primarily from May through September, so fresh-crop arrivals land in late autumn and hold sweet, low-astringency solubility well through winter compared to older Central American lots.' },
    { id: 'o11', topic: 'Uganda: Rwenzori vs. Elgon', tags: ['uganda', 'washed', 'natural', 'blend'],
      text: 'Specialty Ugandan Arabica splits between volcanic Mount Elgon (Bugisu, cocoa and spiced plum) and the glacier-fed Rwenzori range (juicy fig and darker berry), both bringing plush crema structure to blends.' },
    { id: 'o12', topic: 'Uganda: Blend anchor effect', tags: ['uganda', 'blend', 'peru'],
      text: 'Pairing high-grown Peruvian sweetness with dense Ugandan Arabica creates a wider sweet spot on the dial: the Ugandan body buffers acidity while keeping the finish clean at 1:1.9 to 1:2.1.' },
    { id: 'o13', topic: 'Brazil: Cerrado Mineiro', tags: ['brazil', 'natural', 'blend'],
      text: 'Predictable dry harvests and lower elevations (800 to 1,200 m) make Cerrado Mineiro naturals softer and more porous than high-altitude African beans, so they dissolve rapidly and prefer slightly coarser grinds.' },
    { id: 'o14', topic: 'Brazil: Sul de Minas solubility', tags: ['brazil', 'natural', 'blend'],
      text: 'Sul de Minas pulped naturals pack high lipid and sucrose levels with muted acidity; pushing past 1:2.2 or High temp quickly pulls papery bitterness, so tight ratios shine brightest.' },
    { id: 'o15', topic: 'Costa Rica: Tarrazu honey', tags: ['costa rica', 'honey', 'washed', 'high-alt'],
      text: 'Costa Rica micro-mills pioneered color-coded honey tiers (yellow, red, black) to dial in body without the wildness of full naturals, making Tarrazu lots forgiving on espresso around 1:2.2.' },
    { id: 'o16', topic: 'Panama: Boquete cloud forest', tags: ['panama', 'washed', 'gesha', 'high-alt'],
      text: 'Barú volcano micro-lots sit under constant bajareque mist that slows cherry ripening to a crawl, concentrating aromatic terpene precursors that vanish if roasted past light-medium or brewed with excess heat.' },
    { id: 'o17', topic: 'Rwanda: Red-soil Bourbon', tags: ['rwanda', 'washed', 'bourbon', 'high-alt'],
      text: 'Iron-rich volcanic soils and high-elevation Red Bourbon give washed Rwandan lots a crisp blood-orange and black-tea snap; keep puck prep careful since potato-defect screening is rigorous but fines run high.' },
    { id: 'o18', topic: 'Sumatra: Wet-hulled body', tags: ['sumatra', 'natural', 'dark'],
      text: 'Sumatran Giling Basah removes parchment while beans are still soft (~30 to 35% moisture), warping bean geometry and boosting woody, herbal, low-acid viscosity that thrives at Low temp and shorter pulls.' },
    { id: 'o19', topic: 'Yemen: Terraced dry heirlooms', tags: ['yemen', 'natural', 'high-alt'],
      text: 'Arid mountain terraces force Yemeni cherries to dry rapidly on stone rooftops, concentrating dried-date, cardamom, and dark-cocoa aromatics inside tiny, irregular seeds that produce noticeable fines.' },
    { id: 'o20', topic: 'Burundi: High-altitude spice', tags: ['burundi', 'washed', 'bourbon', 'high-alt'],
      text: 'Like Rwanda, Burundi farms mostly Bourbon above 1,600 m, often adding a slightly wilder baking-spice and dried-hibiscus finish that opens dramatically with a 1:2.4 ratio and High temp.' },
    { id: 'o21', topic: 'El Salvador: Volcanic Pacamara', tags: ['el salvador', 'washed', 'honey', 'pacamara'],
      text: 'Salvadoran volcanic loams balance soft acidity with nougat sweetness; when pulling giant Pacamara lots, expect faster initial flow and grind a click finer than Caturra at the same roast.' },
    { id: 'o22', topic: 'Honduras & Chiapas balance', tags: ['honduras', 'mexico', 'washed'],
      text: 'High-grown Marcala (Honduras) and Chiapas (Mexico) lots bridge Central American brightness and nutty comfort, delivering forgiving crema and sweet chocolate finishes that hold up brilliantly in milk drinks.' },

    // Varietals & Botany (10)
    { id: 'v1', topic: 'Bourbon vs. Typica lineage', tags: ['bourbon', 'washed', 'general'],
      text: 'Bourbon yields rounder, caramel-sweet cups than its cousin Typica, which trades yield for silky tea-like elegance. Most modern specialty cultivars in Latin America descend from one of these two lines.' },
    { id: 'v2', topic: 'Pink Bourbon genetics', tags: ['bourbon', 'colombia', 'high-alt'],
      text: 'DNA testing overturned the old myth that Pink Bourbon is just a Red/Yellow Bourbon cross; it carries distinct Ethiopian landrace ancestry, explaining its unexpected jasmine, guava, and citrus lift.' },
    { id: 'v3', topic: 'Gesha aromatic chemistry', tags: ['gesha', 'panama', 'colombia', 'light'],
      text: 'Gesha expresses unusually high concentrations of linalool and geraniol terpenes, the same volatiles behind bergamot and honeysuckle. Pulling it tighter than 1:2.3 often mutes those delicate aromatics.' },
    { id: 'v4', topic: 'SL28 & SL34 origin', tags: ['kenya', 'high-alt', 'washed'],
      text: 'Selected in 1930s Kenya by Scott Agricultural Labs for drought tolerance rather than cup score, SL28 (Bourbon lineage) and SL34 (French Mission) accidentally became gold standards for intense blackcurrant sweetness.' },
    { id: 'v5', topic: 'Pacamara bean physics', tags: ['pacamara', 'el salvador', 'high-alt'],
      text: 'Pacamara crosses giant Maragogipe with compact Pacas. Its huge seed develops slightly unevenly during roasting and shatters into a distinct particle spread, often benefiting from 10+ days of post-roast rest.' },
    { id: 'v6', topic: 'Caturra & Catuai sugar', tags: ['colombia', 'guatemala', 'costa rica', 'brazil'],
      text: 'Natural dwarf mutations of Bourbon and Mundo Novo, Caturra and Catuai produce dense cherries with reliable Brix sugar levels, giving predictable chocolate-and-citrus balance across Latin American blends.' },
    { id: 'v7', topic: 'Maragogipe elephant beans', tags: ['mexico', 'el salvador', 'washed'],
      text: 'First found in Bahia, Brazil, Maragogipe beans are roughly twice the size of typical Arabica, producing lighter, floral cups that need slightly finer grinding to match standard puck resistance.' },
    { id: 'v8', topic: 'Laurina low-caffeine biology', tags: ['bourbon', 'decaf', 'light'],
      text: 'Also called Bourbon Pointu, Laurina naturally contains roughly half the caffeine of normal Arabica without any decaffeination solvent, keeping delicate pear and rose notes intact with lower bitterness.' },
    { id: 'v9', topic: 'Sidra hybrid lift', tags: ['colombia', 'ethiopia', 'light'],
      text: 'Common in Ecuador and Colombia, Sidra merges Bourbon and Ethiopian landrace traits for syrupy body plus bright raspberry aromatics. It bridges traditional espresso sweetness and modern floral clarity.' },
    { id: 'v10', topic: 'Robusta chemistry in blends', tags: ['blend', 'dark', 'uganda'],
      text: 'Fine Robusta packs roughly twice the caffeine and higher chlorogenic acid than Arabica alongside fewer lipids, which stabilizes thick tiger-striped crema at the expense of sharper, grainier bitterness.' },

    // Processing & Fermentation (10)
    { id: 'r1', topic: 'Washed enzymatic clarity', tags: ['washed', 'high-alt'],
      text: 'Submerged fermentation activates natural enzymes inside coffee mucilage to loosen sugars cleanly without infusing heavy fruit esters. The result highlights soil, altitude, and varietal over mill technique.' },
    { id: 'r2', topic: 'Natural process structure', tags: ['natural', 'ethiopia', 'brazil'],
      text: 'Drying whole cherries on raised beds infuses volatile esters into the seed while creating slightly more brittle cell walls. Expect naturals to generate extra fines and degas a little faster than washed lots.' },
    { id: 'r3', topic: 'Honey mucilage spectrum', tags: ['honey', 'costa rica'],
      text: 'White and yellow honeys dry quickly with little mucilage left, staying clean and floral; red and black honeys shade-dry longer under sticky pectin, building jammy body and lower perceived acidity.' },
    { id: 'r4', topic: 'Pulped natural vs. honey', tags: ['brazil', 'honey'],
      text: 'Brazil popularized pulped natural processing to save water and boost sweetness without risking full-natural over-fermentation, producing that classic hazelnut-cream espresso base with minimal astringency.' },
    { id: 'r5', topic: 'Anaerobic maceration', tags: ['anaerobic', 'colombia', 'costa rica'],
      text: 'Sealing cherries in oxygen-free tanks shifts microbes toward lactic and acetic pathways, creating cinnamon, boozy cherry, or yogurt-like notes. Lower density means faster extraction, so try cooler water first.' },
    { id: 'r6', topic: 'Carbonic maceration', tags: ['anaerobic', 'light'],
      text: 'Borrowed from Beaujolais winemaking, carbonic maceration pressurizes intact cherries with CO2 to ferment inside the skin before pulping, creating silky, bubblegum-sweet aromatics that shine around 1:2.2.' },
    { id: 'r7', topic: 'Thermal shock washing', tags: ['colombia', 'anaerobic', 'washed'],
      text: 'Some Colombian producers follow fermentation with alternating hot and cold water baths to open pores, infuse aromatics, and snap them shut. These lots often taste wildly fragrant yet extract unusually fast.' },
    { id: 'r8', topic: 'Giling Basah moisture', tags: ['sumatra', 'dark'],
      text: 'Hulling Sumatran coffee at 30 to 35% moisture instead of 11% cuts drying time in humid forests and gives the raw seed its distinctive blue-green tint, flattened ends, and signature earthy, syrupy cup.' },
    { id: 'r9', topic: 'Yeast & koji inoculation', tags: ['anaerobic', 'colombia'],
      text: 'Controlled inoculations with wine yeast or koji fungi skyrocket ester formation and bean solubility. If a heavily processed bag tastes boozy or cloying, pull shorter or drop brew temp to Low.' },
    { id: 'r10', topic: 'Shade vs. sun maturation', tags: ['high-alt', 'peru', 'guatemala', 'washed'],
      text: 'Under forest canopy, cherries absorb cooler light and ripen weeks slower than full-sun crops. That extra hang time stacks sucrose and organic acids, yielding cleaner sweetness after roasting.' },

    // Decaf Chemistry & Behavior (6)
    { id: 'd1', topic: 'Sugarcane EA decaf', tags: ['decaf', 'colombia', 'sugar cane'],
      text: 'Colombian sugarcane decaf uses ethyl acetate fermented from molasses to bind caffeine selectively. Residual sweet esters often survive roasting, giving noticeably fruitier cups than conventional decafs.' },
    { id: 'd2', topic: 'Swiss Water osmosis', tags: ['decaf', 'swiss water'],
      text: 'Swiss Water diffuses caffeine out using Green Coffee Extract already saturated with flavor compounds, stripping caffeine through activated carbon while preserving solubles without external solvents.' },
    { id: 'd3', topic: 'Mountain Water process', tags: ['decaf', 'mexico'],
      text: 'Mexico uses glacial meltwater from Pico de Orizaba in a closed-loop osmotic bath similar to Swiss Water. It yields smooth chocolate-and-nut profiles that dial well at tighter 1:1.6 to 1:1.8 ratios.' },
    { id: 'd4', topic: 'Supercritical CO2 decaf', tags: ['decaf'],
      text: 'Liquid CO2 pressurized above its critical point dissolves caffeine selectively without disturbing most sucrose and aromatic precursors. It is common in European blends and resists papery aging well.' },
    { id: 'd5', topic: 'Why decaf pulls faster', tags: ['decaf'],
      text: 'Every decaffeination process steams, swells, and re-dries green beans, fracturing internal cell structure. Roasted decaf looks darker than its drop temp and sheds extra fines, needing finer grind settings.' },
    { id: 'd6', topic: 'EA vs. Swiss Water temp', tags: ['decaf', 'sugar cane', 'swiss water'],
      text: 'Colombian sugarcane EA lots often tolerate Med brew temp if pulled tight around 28 to 30 g, whereas Swiss and Mountain Water lots usually taste cleanest and least woody at Low temp.' }
  ];

  function loadSeen() {
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    return [];
  }

  function saveSeen(arr) {
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(arr));
    } catch (e) {}
  }

  const ORIGIN_KEYWORDS = [
    'ethiopia', 'yirgacheffe', 'guji', 'sidama', 'shilicho',
    'kenya', 'guatemala', 'antigua', 'huehuetenango',
    'colombia', 'huila', 'narino', 'nariño', 'cauca',
    'peru', 'uganda', 'brazil', 'costa rica', 'panama',
    'rwanda', 'sumatra', 'yemen', 'burundi', 'el salvador',
    'honduras', 'mexico', 'chiapas',
    'washed', 'natural', 'honey', 'blend', 'anaerobic',
    'bourbon', 'gesha', 'geisha', 'pacamara',
    'sugar cane', 'sugarcane', 'swiss water'
  ];

  function beanTags(bean) {
    const tags = new Set();
    if (!bean) return tags;
    if (bean.decaf) tags.add('decaf');
    if (bean.frozen) tags.add('frozen');
    if (String(bean.roast || '').toLowerCase() === 'light') tags.add('light');
    if (String(bean.roast || '').toLowerCase() === 'dark') tags.add('dark');
    if (String(bean.density || '').toLowerCase() === 'high-alt') tags.add('high-alt');
    if (bean.process) tags.add(String(bean.process).toLowerCase());

    const hay = [bean.name, bean.subtitle, bean.process, bean.density, bean.notes]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    ORIGIN_KEYWORDS.forEach(kw => {
      if (hay.includes(kw)) {
        if (kw === 'shilicho' || kw === 'yirgacheffe' || kw === 'guji' || kw === 'sidama') tags.add('ethiopia');
        else if (kw === 'antigua' || kw === 'huehuetenango') tags.add('guatemala');
        else if (kw === 'huila' || kw === 'narino' || kw === 'nariño' || kw === 'cauca') tags.add('colombia');
        else if (kw === 'chiapas') tags.add('mexico');
        else if (kw === 'geisha') tags.add('gesha');
        else if (kw === 'sugarcane') tags.add('sugar cane');
        else tags.add(kw);
      }
    });

    const ls = bean.lastShot;
    if (ls) {
      if (ls.tasteLevel <= 2) tags.add('sour');
      if (ls.tasteLevel >= 4) tags.add('bitter');
      if (ls.verdict === 5) tags.add('dialed');
      if (Array.isArray(ls.tags)) {
        ls.tags.forEach(t => tags.add(String(t).toLowerCase()));
      }
    }
    return tags;
  }

  const FAULT_TAGS = new Set(['channeled', 'woody', 'sour', 'bitter', 'harsh', 'thin']);
  const GENERIC_TAGS = new Set(['washed', 'natural', 'honey', 'blend', 'light', 'dark', 'high-alt', 'frozen', 'dialed']);

  function scoreTip(tip, wanted) {
    if (!tip || !Array.isArray(tip.tags)) return 0;
    let score = 0;
    tip.tags.forEach(raw => {
      const tag = String(raw).toLowerCase();
      if (!wanted.has(tag)) return;
      if (FAULT_TAGS.has(tag)) score += 3;
      else if (GENERIC_TAGS.has(tag)) score += 1;
      else score += 2;
    });
    return score;
  }

  function selectTip(bean, currentId, advanceSeen) {
    let seen = loadSeen();
    let pool = TIPS_BANK.filter(t => !seen.includes(t.id) && t.id !== currentId);
    if (pool.length === 0) {
      seen = currentId ? [currentId] : [];
      pool = TIPS_BANK.filter(t => t.id !== currentId);
    }

    const wanted = beanTags(bean);
    const scored = pool.map(t => ({ tip: t, score: scoreTip(t, wanted) }));
    const maxScore = scored.reduce((m, item) => Math.max(m, item.score), 0);
    let source = pool;
    if (maxScore > 0 && Math.random() < 0.8) {
      source = scored.filter(item => item.score >= Math.max(1, maxScore - 1)).map(item => item.tip);
    }
    const chosen = source[Math.floor(Math.random() * source.length)] || TIPS_BANK[0];

    if (advanceSeen) {
      if (!seen.includes(chosen.id)) seen.push(chosen.id);
      if (seen.length >= TIPS_BANK.length) seen = [chosen.id];
      saveSeen(seen);
    }
    return chosen;
  }

  function tipCategory(tip) {
    const id = String((tip && tip.id) || '');
    const ch = id.charAt(0).toLowerCase();
    if (ch === 'o') return 'Origin';
    if (ch === 'v') return 'Varietal';
    if (ch === 'r') return 'Process';
    if (ch === 'd') return 'Decaf';
    return 'Dial-in';
  }

  let activeTip = null;
  let activeTipBeanId = null;
  let tipHistory = [];

  function currentTipForBean(bean) {
    const nextBeanId = bean ? bean.id : null;
    if (!activeTip || (nextBeanId && activeTipBeanId && nextBeanId !== activeTipBeanId)) {
      if (activeTip) tipHistory.push(activeTip);
      if (tipHistory.length > 30) tipHistory.shift();
      activeTip = selectTip(bean, activeTip ? activeTip.id : null, true);
      activeTipBeanId = nextBeanId;
    } else if (!activeTipBeanId && nextBeanId) {
      activeTipBeanId = nextBeanId;
    }
    return activeTip;
  }

  function nextTipForBean(bean) {
    const prevId = activeTip ? activeTip.id : null;
    if (activeTip) tipHistory.push(activeTip);
    if (tipHistory.length > 30) tipHistory.shift();
    activeTip = selectTip(bean, prevId, true);
    activeTipBeanId = bean ? bean.id : null;
    return activeTip;
  }

  function prevTip() {
    if (tipHistory.length === 0) return activeTip;
    activeTip = tipHistory.pop();
    return activeTip;
  }

  function canPrevTip() {
    return tipHistory.length > 0;
  }

  function resetSeenTips() {
    activeTip = null;
    activeTipBeanId = null;
    tipHistory = [];
    saveSeen([]);
  }

  function seenCount() {
    return loadSeen().length;
  }

  function totalCount() {
    return TIPS_BANK.length;
  }

  global.EspressoTips = {
    TIPS_BANK,
    tipCategory,
    currentTipForBean,
    nextTipForBean,
    prevTip,
    canPrevTip,
    selectTip,
    resetSeenTips,
    seenCount,
    totalCount
  };
})(window);
