"""Danh sách tài nguyên của game Cánh Cỏ. Nhân vật và máy bay là thiết kế riêng, không lấy từ game mẫu."""

STYLE = "Stylized 3D animated movie toy render, smooth rounded chunky shapes, glossy painted surfaces, vivid saturated colors, soft even studio light, plain pure white background, no text, no shadow on the ground"
PLANE_PROMPT = "Three-quarter front view from slightly above of a single small chubby toy propeller airplane, whole object centered and fully visible, thick short wings, open empty round cockpit hole on top of the fuselage, no pilot, no people, no propeller blades, no landing gear"
PILOT_PROMPT = "Full body front view of one cute chibi {} pilot character standing in a perfect symmetrical T-pose, arms stretched straight out horizontally to both sides, legs slightly apart, big head, short body, friendly smile, looking at the camera, {}, whole body centered and fully visible"
PLANES = {
    "frog": "airplane shaped like a lotus pod: body wrapped in fresh green lily pad leaves with light veins, wings are two round green lily pads, small pink lotus flower on the tail, cream belly",
    "fox": "airplane shaped like an autumn maple leaf: orange-red maple leaf wings with golden veins, slim warm orange wooden body with cream stripe, bushy leaf shaped tail",
    "cat": "airplane shaped like a red and white koi carp fish: big round friendly fish eyes on the sides, golden fin wings, red and white scale pattern, flowing red fish tail",
    "rabbit": "airplane made of a big orange carrot: pointed nose, carved grooves, green carrot leaves as the tail, cream colored rounded wings with orange tips",
    "owl": "airplane shaped like a crescent moon night glider: deep purple and indigo body with small golden painted stars, wide rounded violet wings with gold trim, golden moon emblem tail",
    "hedgehog": "heavy airplane shaped like a glossy brown chestnut: shiny dark brown nut body, spiky green chestnut husk collar at the back, sturdy short wooden wings with brass rivets",
    "duck": "airplane folded from yellow and white origami paper like a paper boat: crisp folded planes, sunny yellow body, white folded wings with a blue stripe",
    "panda": "airplane built from green bamboo tubes: teal green bamboo log body with node rings, woven bamboo mat wings tied with red rope, two bamboo leaves on the tail",
}
PILOTS = {
    "frog": (
        "green frog",
        "wearing a yellow raincoat vest and brown aviator goggles on the forehead",
    ),
    "fox": (
        "orange fox",
        "wearing a dark green scarf and brown leather flight jacket, goggles on the forehead",
    ),
    "cat": (
        "grey tabby cat",
        "wearing a red flight suit and white scarf, round goggles on the forehead",
    ),
    "rabbit": ("white rabbit with long upright ears", "wearing an orange overall and green scarf"),
    "owl": (
        "purple owl with big yellow eyes",
        "wings as arms, wearing a dark blue captain coat with gold buttons",
    ),
    "hedgehog": ("brown hedgehog", "wearing a tan explorer vest and brass goggles on the forehead"),
    "duck": (
        "yellow duckling",
        "wings as arms, wearing a puffy mint green life vest over a bare fluffy belly, and a round red knitted beanie with swimming goggles on the forehead",
    ),
    "panda": ("black and white panda", "wearing a teal kung fu style jacket and red scarf"),
}
# tên: (mô tả, số mặt của lưới)
PROPS = {
    "mushroom": (
        "a cluster of three red toadstool mushrooms with cream spots, one tall in the middle and two short, thick cream stems, tiny grass tuft at the base",
        9000,
    ),
    "pot": (
        "a terracotta flower pot with a cream painted stripe and a lush green succulent plant growing out of the top",
        7000,
    ),
    "can": (
        "a teal enamel garden watering can with a big round handle, long spout and a small white painted daisy",
        9000,
    ),
    "snail": (
        "a friendly garden snail with a big golden brown spiral shell, olive body and two eye stalks",
        9000,
    ),
    "bush": (
        "rounded topiary garden bush made of five smooth fused puffy green lobes like a green cloud, bright fresh leaf green with lighter lime tops, soft matte clay surface, no individual leaves",
        7000,
    ),
    "gift": (
        "a cube shaped wooden toy gift crate, orange wood frame, cream panels each with one big orange question mark, small rope bow on top",
        4000,
    ),
}
RGBA_PROMPT = "This is an RGBA image with transparency. {} The image has alpha channel and the background is transparent."
ICON_PROMPT = "A single glossy 3D cartoon game item icon: {}, thick dark brown outline, vivid colors, centered."
# tên: (mô tả, rộng, cao)
IMAGES = {
    "title": (
        "Cinematic key art for a cheerful children's flying race game. Low camera inside a giant sunny garden, tall grass blades framing the sides, a huge red toadstool on the right and daisies. In the center a green frog pilot with goggles flies a chubby airplane made of lily pads toward the viewer; behind on the left a fox pilot in an orange maple leaf airplane, on the right a grey cat pilot in a red and white koi carp airplane. Blue sky, fluffy clouds, dandelion seeds, warm sunlight, 3D animated movie quality, empty calm grass area at the bottom, no text",
        1536,
        864,
    ),
    "track_garden": (
        "Aerial three-quarter view of a giant sunny backyard garden as a toy airplane race course: tall tulips and daisies, a hollow log tunnel, red toadstools, a blue lily pond, terracotta pots, white wooden picket fence, 3D animated movie style, vivid colors, no text",
        1024,
        768,
    ),
    "track_night": (
        "Aerial three-quarter view of a giant backyard garden at night as a toy airplane race course: glowing paper lanterns, hundreds of fireflies, blue purple moonlight, a dark lily pond with reflections, a hollow log tunnel lit warm inside, 3D animated movie style, no text",
        1024,
        768,
    ),
    "cloud1": (
        RGBA_PROMPT.format(
            "One big fluffy white cumulus cloud with a flat bottom, stylized soft painted 3D animation look, light blue shading."
        ),
        1024,
        640,
    ),
    "cloud2": (
        RGBA_PROMPT.format(
            "One wide low fluffy white cloud with three rounded puffs, stylized soft painted 3D animation look, light blue shading."
        ),
        1024,
        512,
    ),
    "cloud3": (
        RGBA_PROMPT.format(
            "One tall towering fluffy white cumulus cloud, stylized soft painted 3D animation look, light blue shading."
        ),
        768,
        768,
    ),
    "item_honey": (
        RGBA_PROMPT.format(
            ICON_PROMPT.format(
                "a round honey jar overflowing with golden honey and a wooden dipper"
            )
        ),
        512,
        512,
    ),
    "item_chestnut": (
        RGBA_PROMPT.format(
            ICON_PROMPT.format("three shiny brown chestnuts with small rocket flames")
        ),
        512,
        512,
    ),
    "item_bubble": (
        RGBA_PROMPT.format(
            ICON_PROMPT.format("a big shiny rainbow soap bubble with a small shield emblem inside")
        ),
        512,
        512,
    ),
    "item_pollen": (
        RGBA_PROMPT.format(ICON_PROMPT.format("a yellow flower bomb puffing golden pollen dust")),
        512,
        512,
    ),
    "item_wind": (
        RGBA_PROMPT.format(
            ICON_PROMPT.format("a mint green swirling whirlwind tornado with small leaves")
        ),
        512,
        512,
    ),
    "item_star": (
        RGBA_PROMPT.format(ICON_PROMPT.format("a golden winner trophy cup with a star")),
        512,
        512,
    ),
    "bark": (
        "Seamless tileable texture of stylized hand painted brown tree bark, vertical ridges, warm brown, flat even lighting, no shadows, top-down texture, fills the entire frame",
        1024,
        1024,
    ),
}
# tên: (mô tả, giây, nhịp mỗi phút, giọng)
MUSIC = {
    "menu": (
        "cheerful whimsical children's game menu music, ukulele, glockenspiel, pizzicato strings, light hand percussion, warm sunny garden morning, playful, instrumental, loopable",
        60,
        104,
        "C major",
    ),
    "race": (
        "energetic upbeat arcade kart racing game music, funky slap bass, bright brass stabs, fast drums, marimba, whistling hook, joyful playful adventure, instrumental, loopable, high quality mix",
        100,
        160,
        "D major",
    ),
}
# tên: (mô tả, giây)
SOUNDS = {
    "star": ("bright magical coin pickup chime, short single sparkle", 1),
    "box": ("cartoon gift box pop open with sparkles, short", 1.2),
    "fire": ("tiny toy cannon pop, single short pew shot", 0.6),
    "boost": ("cartoon rocket boost whoosh, airy powerful swoosh", 1.8),
    "hit": ("cartoon comedic impact bonk with spring boing", 1.4),
    "bonk": ("soft wooden thud, single hit", 0.6),
    "pop": ("soap bubble pop, single short", 0.5),
    "ring": ("magical rising chime whoosh through a hoop", 1.4),
    "roll": ("quick airplane barrel roll whoosh swish", 0.9),
    "skill": ("epic cartoon power up charge and release, sparkling", 2.2),
    "win": ("short cheerful victory fanfare brass with crowd cheer", 4),
    "lap": ("short triumphant bell ding ding", 1.2),
}
