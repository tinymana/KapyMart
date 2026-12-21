// Everything on the Capy Mart shelves, and the characters who shop there.
// Produce uses real grocery PLU codes (the 4-digit numbers on produce stickers).

export type ProductId =
  | 'bananas'
  | 'apples'
  | 'orange'
  | 'lemon'
  | 'lime'
  | 'avocado'
  | 'pineapple'
  | 'mango'
  | 'watermelon'
  | 'dragonfruit'
  | 'coconut'
  | 'kiwi'
  | 'grapes'
  | 'tomatoes'
  | 'carrots'
  | 'corn'
  | 'milk'
  | 'juice'
  | 'strawberries'
  | 'rolls'
  | 'eggs'
  | 'cereal'
  | 'cheese'
  | 'yogurt'
  | 'cookies'
  | 'chips'
  | 'icecream'
  | 'soup'
  | 'honey'
  | 'water';

export interface Produce {
  id: ProductId;
  kind: 'produce';
  name: string;
  /** One of something, for "How many?" ("lime" / "limes"). */
  one: string;
  many: string;
  plu: string;
  /** Sold by the pound on Cashier and Head Cashier levels, or per piece. */
  unit: 'lb' | 'each';
  /** Price in cents: per pound or per piece. */
  price: number;
  /** Whole-dollar price per piece on the Little Helper level. */
  easy: number;
  /** Typical weight range in hundredths of a pound (for "lb" items). */
  weight?: [number, number];
}

export interface Packaged {
  id: ProductId;
  kind: 'packaged';
  name: string;
  price: number;
  easy: number;
  /** Shown under the barcode (UPC-A style, purely decorative). */
  upc: string;
}

export type Product = Produce | Packaged;

export const PRODUCTS: Product[] = [
  { id: 'bananas', kind: 'produce', name: 'Bananas', one: 'bunch', many: 'bunches', plu: '4011', unit: 'lb', price: 69, easy: 2, weight: [180, 320] },
  { id: 'apples', kind: 'produce', name: 'Gala Apples', one: 'apple', many: 'apples', plu: '4133', unit: 'lb', price: 199, easy: 1, weight: [90, 220] },
  { id: 'grapes', kind: 'produce', name: 'Red Grapes', one: 'bag', many: 'bags', plu: '4023', unit: 'lb', price: 249, easy: 3, weight: [140, 260] },
  { id: 'tomatoes', kind: 'produce', name: 'Tomatoes', one: 'tomato', many: 'tomatoes', plu: '4664', unit: 'lb', price: 179, easy: 1, weight: [60, 160] },
  { id: 'carrots', kind: 'produce', name: 'Carrots', one: 'bunch', many: 'bunches', plu: '4562', unit: 'lb', price: 99, easy: 1, weight: [80, 200] },
  { id: 'orange', kind: 'produce', name: 'Navel Orange', one: 'orange', many: 'oranges', plu: '4012', unit: 'each', price: 129, easy: 1 },
  { id: 'lemon', kind: 'produce', name: 'Lemon', one: 'lemon', many: 'lemons', plu: '4053', unit: 'each', price: 79, easy: 1 },
  { id: 'lime', kind: 'produce', name: 'Lime', one: 'lime', many: 'limes', plu: '4048', unit: 'each', price: 50, easy: 1 },
  { id: 'avocado', kind: 'produce', name: 'Avocado', one: 'avocado', many: 'avocados', plu: '4046', unit: 'each', price: 149, easy: 2 },
  { id: 'pineapple', kind: 'produce', name: 'Pineapple', one: 'pineapple', many: 'pineapples', plu: '4430', unit: 'each', price: 399, easy: 4 },
  { id: 'mango', kind: 'produce', name: 'Mango', one: 'mango', many: 'mangos', plu: '4959', unit: 'each', price: 179, easy: 2 },
  { id: 'watermelon', kind: 'produce', name: 'Watermelon', one: 'watermelon', many: 'watermelons', plu: '4032', unit: 'each', price: 599, easy: 6 },
  { id: 'dragonfruit', kind: 'produce', name: 'Dragon Fruit', one: 'dragon fruit', many: 'dragon fruits', plu: '3040', unit: 'each', price: 349, easy: 3 },
  { id: 'coconut', kind: 'produce', name: 'Coconut', one: 'coconut', many: 'coconuts', plu: '4261', unit: 'each', price: 249, easy: 3 },
  { id: 'kiwi', kind: 'produce', name: 'Kiwi', one: 'kiwi', many: 'kiwis', plu: '4030', unit: 'each', price: 59, easy: 1 },
  { id: 'corn', kind: 'produce', name: 'Sweet Corn', one: 'ear', many: 'ears', plu: '4078', unit: 'each', price: 79, easy: 1 },
  { id: 'milk', kind: 'packaged', name: 'Milk', price: 389, easy: 4, upc: '0 41220 87420 3' },
  { id: 'juice', kind: 'packaged', name: 'Orange Juice', price: 449, easy: 4, upc: '0 48500 20206 5' },
  { id: 'strawberries', kind: 'packaged', name: 'Strawberries', price: 399, easy: 4, upc: '0 33383 65220 2' },
  { id: 'rolls', kind: 'packaged', name: 'Dinner Rolls', price: 329, easy: 3, upc: '0 72250 01108 4' },
  { id: 'eggs', kind: 'packaged', name: 'Eggs', price: 459, easy: 5, upc: '0 40000 12345 6' },
  { id: 'cereal', kind: 'packaged', name: 'Capy Crunch', price: 479, easy: 5, upc: '0 16000 27566 1' },
  { id: 'cheese', kind: 'packaged', name: 'Cheese', price: 349, easy: 3, upc: '0 21000 61560 8' },
  { id: 'yogurt', kind: 'packaged', name: 'Mango Yogurt', price: 119, easy: 1, upc: '0 70470 00321 9' },
  { id: 'cookies', kind: 'packaged', name: 'Cookies', price: 399, easy: 4, upc: '0 44000 03223 0' },
  { id: 'chips', kind: 'packaged', name: 'Banana Chips', price: 279, easy: 3, upc: '0 28400 09009 7' },
  { id: 'icecream', kind: 'packaged', name: 'Coconut Ice Cream', price: 549, easy: 5, upc: '0 77567 25412 3' },
  { id: 'soup', kind: 'packaged', name: 'Tomato Soup', price: 189, easy: 2, upc: '0 51000 01251 8' },
  { id: 'honey', kind: 'packaged', name: 'Honey', price: 699, easy: 6, upc: '0 13300 00045 2' },
  { id: 'water', kind: 'packaged', name: 'Spring Water', price: 99, easy: 1, upc: '0 75720 00058 6' },
];

export const PRODUCT: Record<ProductId, Product> = Object.fromEntries(PRODUCTS.map((p) => [p.id, p])) as Record<
  ProductId,
  Product
>;

export const PRODUCE = PRODUCTS.filter((p): p is Produce => p.kind === 'produce');
export const PACKAGED = PRODUCTS.filter((p): p is Packaged => p.kind === 'packaged');

export function produceByPlu(code: string): Produce | undefined {
  return PRODUCE.find((p) => p.plu === code);
}

// --- Characters --------------------------------------------------------------

export type CharacterId = 'capy' | 'hibi' | 'pip' | 'coco' | 'sunny' | 'dottie' | 'shelly' | 'bunbun';

export interface Character {
  id: CharacterId;
  name: string;
  blurb: string;
  /** Ring colour when this character is a player. */
  color: string;
}

export const CHARACTERS: Character[] = [
  { id: 'capy', name: 'Capy', blurb: 'Fastest scanner on the island. Never takes the shades off.', color: '#ff4f5e' },
  { id: 'hibi', name: 'Hibi', blurb: 'Loves fruit, flowers and a full cart.', color: '#ff4fa3' },
  { id: 'pip', name: 'Pip', blurb: 'Stocks the shelves and knows every code by heart.', color: '#2f7bff' },
  { id: 'coco', name: 'Coco', blurb: 'Straw hat, big basket, never in a hurry.', color: '#2fbf9a' },
  { id: 'sunny', name: 'Sunny', blurb: 'Shades on, snacks in. Always buys chips.', color: '#ffd23f' },
  { id: 'dottie', name: 'Dottie', blurb: 'Duck. Always first in line.', color: '#ff8a1f' },
  { id: 'shelly', name: 'Shelly', blurb: 'Turtle. Counts her coins very carefully.', color: '#3cb862' },
  { id: 'bunbun', name: 'Bun-Bun', blurb: 'Bunny. Hop-hop, check me out!', color: '#9a5cff' },
];

export const CHARACTER: Record<CharacterId, Character> = Object.fromEntries(CHARACTERS.map((c) => [c.id, c])) as Record<
  CharacterId,
  Character
>;

export function isCharacterId(v: unknown): v is CharacterId {
  return typeof v === 'string' && v in CHARACTER;
}
