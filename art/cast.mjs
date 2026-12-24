export const title = 'SHRINKS: Group Therapy - Shrink Wrapped Edition';
export const bio = 'Eleven crypto degens and the therapist they converted. Group Therapy on Ink.';
export const tagline = 'They said we needed a shrink. Now they ask us how to buy Bitcoin.';

// key, archetype, degen type, character, signature, speech, relative draw weight
export const cast = [
  ['frank', 'Foil Hat Frank', 'Bitcoin OG', 'Raccoon', 'Tinfoil hat', 'Bitcoin', 10],
  ['nonna', 'Nonna Nonfungible', 'NFT collector', 'Human', 'Cat-eye glasses', 'Framed pixel heart', 9],
  ['hank', 'Hashrate Hank', 'Home miner', 'Beaver', "Miner's helmet", 'Bitcoin pickaxe', 9],
  ['gwei', 'Gwei Grease', 'Gas watcher', 'Human', 'Spark plug', 'Ethereum', 9],
  ['minty', 'Minty Fresh', 'One-of-one artist', 'Ghost', 'Spray can', 'Pixel skull', 8],
  ['rug', 'Reverend Rug', 'Memecoin preacher', 'Vulture', 'Chrome microphone', 'Rolled rug', 8],
  ['bea', 'Bridge Boss Bea', 'Chain hopper', 'Human', 'Biker shades', 'Bridge', 10],
  ['walt', 'Cold Wallet Walt', 'Self-custody purist', 'Penguin', 'Frozen key', 'Frost lock', 9],
  ['floor', 'The Floor Sweeper', 'NFT bargain hunter', 'Skeleton', 'Broom', 'Heart, skull and cat', 8],
  ['mona', 'Mona Mint', 'PFP maximalist', 'Cat', 'Hand mirror', 'Pixel cat', 10],
  ['larry', 'Lawn Guy Larry', 'Sat stacker', 'Human', 'Ear defenders', 'Sprouting Bitcoin', 7],
  ['doc', 'Dr. Inkwell', 'The converted shrink', 'Octopus', 'Fountain pen', 'Ink-dipped Bitcoin', 5]
].map(([key, name, type, species, signature, speech, weight]) =>
  ({key, name, type, species, signature, speech, weight}));

export const weights = {
  Background: {'Lilac radio': 24, 'Pool party': 20, 'Midnight': 13, 'Violet rays': 17, 'Bubblegum': 12, 'Newsprint': 10, 'Mint fizz': 4},
  Couch: {'Royal velvet': 49, 'Ultraviolet': 23, 'Lavender vinyl': 18, 'Blackberry': 10},
  Clothing: {'Hoodie': 25, 'Varsity': 19, 'Striped tee': 19, 'Satin lapels': 15, 'Lab coat': 10, 'Track jacket': 12},
  Colorway: {'Ink': 26, 'Ice': 18, 'Lemon': 9, 'Berry': 12, 'Plum': 23, 'Seafoam': 12},
  Eyewear: {'Bare eyes': 52, 'Round readers': 19, 'Night shift': 12, 'Monocle': 9, 'Pixel shades': 8},
  Expression: {'Side-eye': 34, 'Wide awake': 27, 'Raised brow': 23, 'Blissed out': 16},
  Balloon: {'Classic': 61, 'Cloud': 22, 'Burst': 17},
  Accent: {'Sparkles': 31, 'Lightning': 21, 'Love': 17, 'Sweat': 20, 'Eureka': 11},
  Pose: {'Listening': 41, 'Leaning in': 36, 'Double take': 23}
};

