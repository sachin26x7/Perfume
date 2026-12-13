export type FragranceProduct = {
  id: string;
  name: string;
  descriptor: string;
  collection: string;
  family: string;
  size: number;
  price: number;
  color: string;
  image: string;
  description: string;
  notes: {
    top: string;
    heart: string;
    base: string;
  };
};

export const products: FragranceProduct[] = [
  {
    id: "noir",
    name: "Noir",
    descriptor: "A study in shadow.",
    collection: "The Midnight Collection",
    family: "Amber · Woody",
    size: 50,
    price: 185,
    color: "#241a17",
    image:
      "https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=1000&q=85",
    description:
      "A quiet intensity, made for the hours that belong only to you. Smoked woods settle into skin-warm amber, leaving a trace that feels entirely your own.",
    notes: {
      top: "Black pepper, bergamot",
      heart: "Orris, dark rose",
      base: "Oud, amber, skin musk",
    },
  },
  {
    id: "aurel",
    name: "Aurel",
    descriptor: "Light, made tangible.",
    collection: "The Golden Essence",
    family: "Citrus · Warm",
    size: 50,
    price: 210,
    color: "#8f6c3e",
    image:
      "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=1000&q=85",
    description:
      "The first light of morning, captured in a bottle. Sunlit citrus and golden woods meet in a composition that is warm, lucid and quietly radiant.",
    notes: {
      top: "Bergamot, mandarin",
      heart: "Neroli, saffron",
      base: "Vanilla, blond woods",
    },
  },
  {
    id: "elara",
    name: "Elara",
    descriptor: "Petals after rain.",
    collection: "The Floral Edit",
    family: "Floral · Soft",
    size: 50,
    price: 175,
    color: "#b69e89",
    image:
      "https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=1000&q=85",
    description:
      "An intimate bouquet at the edge of dawn. Luminous jasmine opens into velvety rose and settles into a delicate, modern embrace of white musk.",
    notes: {
      top: "Pear, pink pepper",
      heart: "Jasmine, rose absolute",
      base: "White musk, cedar",
    },
  },
  {
    id: "oud-royale",
    name: "Oud Royale",
    descriptor: "The art of presence.",
    collection: "The Signature Collection",
    family: "Oud · Spiced",
    size: 75,
    price: 265,
    color: "#513b27",
    image:
      "https://images.unsplash.com/photo-1615634260167-c8cdede054de?auto=format&fit=crop&w=1000&q=85",
    description:
      "A generous, slow-burning expression of oud. Spiced resin and precious woods are softened by rose and a whisper of vanilla.",
    notes: {
      top: "Cardamom, plum",
      heart: "Bulgarian rose, incense",
      base: "Oud, labdanum, vanilla",
    },
  },
];
