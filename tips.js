(function (global) {
  'use strict';

  const SEEN_KEY = 'espresso_bar_seen_tips_v1';

  /**
   * 48 distinct, conversational barista learning tips grounded in specialty
   * espresso science (Barista Hustle / James Hoffmann) and Ninja Luxe Cafe
   * ES501 mechanics. Zero em dashes. Designed to teach without repeating.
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
      text: 'Quickly wiping the portafilter dry before switching from a morning blend to evening decaf prevents residual oils from muddying the next taste.' }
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

  function beanTags(bean) {
    const tags = new Set();
    if (!bean) return tags;
    if (bean.decaf) tags.add('decaf');
    if (bean.frozen) tags.add('frozen');
    if (String(bean.roast || '').toLowerCase() === 'light') tags.add('light');
    if (String(bean.roast || '').toLowerCase() === 'dark') tags.add('dark');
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

  function selectTip(bean, currentId, advanceSeen) {
    let seen = loadSeen();
    let pool = TIPS_BANK.filter(t => !seen.includes(t.id) && t.id !== currentId);
    if (pool.length === 0) {
      seen = currentId ? [currentId] : [];
      pool = TIPS_BANK.filter(t => t.id !== currentId);
    }

    const wanted = beanTags(bean);
    const matched = pool.filter(t => t.tags.some(tag => wanted.has(tag)));
    const source = (matched.length > 0 && Math.random() < 0.65) ? matched : pool;
    const chosen = source[Math.floor(Math.random() * source.length)] || TIPS_BANK[0];

    if (advanceSeen) {
      if (!seen.includes(chosen.id)) seen.push(chosen.id);
      if (seen.length >= TIPS_BANK.length) seen = [chosen.id];
      saveSeen(seen);
    }
    return chosen;
  }

  let activeTip = null;

  function currentTipForBean(bean) {
    if (!activeTip) activeTip = selectTip(bean, null, true);
    return activeTip;
  }

  function nextTipForBean(bean) {
    const prevId = activeTip ? activeTip.id : null;
    activeTip = selectTip(bean, prevId, true);
    return activeTip;
  }

  function resetSeenTips() {
    activeTip = null;
    saveSeen([]);
  }

  function seenCount() {
    return loadSeen().length;
  }

  global.EspressoTips = {
    TIPS_BANK,
    currentTipForBean,
    nextTipForBean,
    selectTip,
    resetSeenTips,
    seenCount
  };
})(window);
